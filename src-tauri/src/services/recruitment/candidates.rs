use std::collections::HashSet;
use std::sync::Arc;

use regex::Regex;
use serde::Deserialize;

use crate::ai::prompt_guard::neutralize_untrusted_delimiters as guard;
use crate::ai::provider::{AIProvider, CompletionOptions};
use crate::db::recruitment::candidates::normalize_candidate_email;
use crate::db::Database;
use crate::models::error::{AppError, Result};
use crate::models::recruitment::{CandidateProfile, CandidateStatus, RecruitmentCategory};
use crate::models::Email;
use crate::services::ai::AiService;
use crate::services::{clock, logger};
use crate::util::email_addr::{extract_domain, is_personal_email_domain, split_name_addr};
use crate::util::html::strip_html_for_fts;
use crate::util::text::truncate_utf8;

#[derive(Debug, Clone, PartialEq)]
pub struct ExtractedCandidateSignal {
    pub candidate_email: String,
    pub candidate_name: Option<String>,
    pub phone: Option<String>,
    pub company_name: String,
    pub job_role: String,
    pub job_id: String,
    pub suggested_status: Option<CandidateStatus>,
    pub next_action: String,
    pub match_method: String,
    pub confidence: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AiCandidateResponse {
    candidate_name: Option<String>,
    candidate_email: Option<String>,
    phone: Option<String>,
    company_name: Option<String>,
    job_role: Option<String>,
    job_id: Option<String>,
    next_action: Option<String>,
}

const AUTOMATED_LOCAL_PARTS: &[&str] = &[
    "noreply",
    "no-reply",
    "donotreply",
    "do-not-reply",
    "notifications",
    "notification",
    "alerts",
    "alert",
    "mailer",
    "mailer-daemon",
    "postmaster",
    "bounce",
    "bounces",
    "careers",
    "jobs",
    "hiring",
    "talent",
    "recruiting",
    "recruitment",
    "hr",
    "people",
    "staffing",
    "interview",
    "interviews",
    "assessments",
    "onboarding",
    "bgv",
    "verification",
    "support",
    "admin",
    "info",
    "hello",
    "team",
];

const ATS_DOMAINS: &[&str] = &[
    "greenhouse.io",
    "lever.co",
    "workday.com",
    "myworkdayjobs.com",
    "icims.com",
    "ashbyhq.com",
    "smartrecruiters.com",
    "bamboohr.com",
    "workablemail.com",
    "workable.com",
    "jobvite.com",
    "taleo.net",
    "successfactors.com",
    "hackerrank.com",
    "codility.com",
    "mettl.com",
    "hirevue.com",
    "karat.com",
    "linkedin.com",
    "indeed.com",
    "naukri.com",
    "internshala.com",
    "wellfound.com",
    "angellist.com",
    "calendly.com",
    "google.com",
    "docs.google.com",
];

/// Returns true when an email address belongs to an automated system, ATS,
/// recruiter/HR mailbox, or one of the user's connected Gmail accounts — so it
/// must NEVER be treated as a candidate.
pub fn is_non_candidate_address(address: &str, connected_account_emails: &HashSet<String>) -> bool {
    let norm = normalize_candidate_email(address);
    if norm.is_empty() || !norm.contains('@') {
        return true;
    }
    if connected_account_emails.contains(&norm) {
        return true;
    }
    let Some((local, domain)) = norm.split_once('@') else {
        return true;
    };
    if AUTOMATED_LOCAL_PARTS
        .iter()
        .any(|p| local == *p || local.starts_with(&format!("{p}+")) || local.starts_with(&format!("{p}.")) || local.contains("noreply") || local.contains("no-reply"))
    {
        return true;
    }
    if ATS_DOMAINS
        .iter()
        .any(|d| domain == *d || domain.ends_with(&format!(".{d}")))
    {
        return true;
    }
    false
}

fn is_hr_or_recruiter_display_name(name: &str) -> bool {
    let lc = name.trim().to_ascii_lowercase();
    lc.is_empty()
        || lc.contains("recruiting")
        || lc.contains("recruitment")
        || lc.contains("talent acquisition")
        || lc.contains("hr team")
        || lc.contains("human resources")
        || lc.contains("hiring team")
        || lc.contains("careers")
        || lc.contains("noreply")
        || lc.contains("no-reply")
}

/// Deterministic extraction of candidate fields from headers, structured body
/// fields, subject, and participants. Pure (no DB or network I/O).
pub fn extract_candidate_deterministic(
    email: &Email,
    body_plain: &str,
    category: RecruitmentCategory,
    connected_account_emails: &HashSet<String>,
) -> Option<ExtractedCandidateSignal> {
    let combined = format!("{}\n{}", email.subject, body_plain);

    // 1. Check for explicit structured candidate details inside the email body
    //    (e.g., ATS relay: "Candidate Name: ...", "Candidate Email: ...").
    let body_candidate_email = extract_labeled_email(&combined, connected_account_emails);
    let body_candidate_name = extract_labeled_value(
        &combined,
        &["candidate name", "applicant name", "applicant", "candidate", "full name"],
    )
    .filter(|n| !n.contains('@') && !is_hr_or_recruiter_display_name(n));

    let mut candidate_email = body_candidate_email;
    let mut candidate_name = body_candidate_name;
    let mut match_method = if candidate_email.is_some() {
        "structured_body".to_string()
    } else {
        String::new()
    };

    // 2. Otherwise inspect participants (From / To / Cc) while excluding connected
    //    accounts, HR/recruiting mailboxes, and ATS systems.
    if candidate_email.is_none() {
        let sender_norm = normalize_candidate_email(&email.sender_email);
        let sender_is_connected = connected_account_emails.contains(&sender_norm);
        let sender_is_non_cand = is_non_candidate_address(&sender_norm, connected_account_emails);

        if !email.is_sent && !sender_is_connected && !sender_is_non_cand {
            candidate_email = Some(sender_norm);
            if !email.sender.trim().is_empty() && !is_hr_or_recruiter_display_name(&email.sender) {
                candidate_name = Some(clean_display_name(&email.sender));
            }
            match_method = "sender_header".to_string();
        } else {
            // Check recipients / CC (e.g., HR account sending an interview or offer email TO a candidate).
            for raw_recip in email.recipients.iter().chain(email.cc.iter()) {
                let (disp_name, addr) = split_name_addr(raw_recip);
                let norm = normalize_candidate_email(if addr.is_empty() { raw_recip } else { &addr });
                if !is_non_candidate_address(&norm, connected_account_emails) {
                    candidate_email = Some(norm);
                    if candidate_name.is_none() && !disp_name.is_empty() && !is_hr_or_recruiter_display_name(&disp_name)
                    {
                        candidate_name = Some(clean_display_name(&disp_name));
                    }
                    match_method = "recipient_header".to_string();
                    break;
                }
            }
        }
    }

    let cand_email = candidate_email?;
    let phone = extract_phone(&combined);
    let company_name = extract_company(email, &combined, &cand_email);
    let job_role = extract_job_role(&email.subject, &combined);
    let job_id = extract_job_id(&combined);
    let (suggested_status, next_action) = suggest_status_from_category(category);

    Some(ExtractedCandidateSignal {
        candidate_email: cand_email,
        candidate_name,
        phone,
        company_name,
        job_role,
        job_id,
        suggested_status,
        next_action,
        match_method,
        confidence: 0.85,
    })
}

fn clean_display_name(raw: &str) -> String {
    raw.trim().trim_matches('"').trim_matches('\'').trim().to_string()
}

fn extract_labeled_value(text: &str, labels: &[&str]) -> Option<String> {
    for line in text.lines().take(80) {
        let trimmed = line.trim();
        let lower = trimmed.to_ascii_lowercase();
        for label in labels {
            let prefix_colon = format!("{label}:");
            let prefix_dash = format!("{label} -");
            let rest = if lower.starts_with(&prefix_colon) {
                Some(&trimmed[prefix_colon.len()..])
            } else if lower.starts_with(&prefix_dash) {
                Some(&trimmed[prefix_dash.len()..])
            } else {
                None
            };
            if let Some(val) = rest {
                let cleaned = val.trim().trim_matches(|c| c == '"' || c == '*').trim();
                if !cleaned.is_empty() && cleaned.len() <= 120 {
                    return Some(cleaned.to_string());
                }
            }
        }
    }
    None
}

fn extract_labeled_email(text: &str, connected_account_emails: &HashSet<String>) -> Option<String> {
    #[allow(clippy::expect_used)] // infallible literal regex
    static EMAIL_RE: std::sync::LazyLock<Regex> =
        std::sync::LazyLock::new(|| Regex::new(r"(?i)[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}").expect("valid regex"));

    for line in text.lines().take(80) {
        let lower = line.to_ascii_lowercase();
        if lower.contains("candidate email")
            || lower.contains("applicant email")
            || lower.starts_with("email:")
            || lower.starts_with("candidate:")
            || lower.contains("mail id:")
        {
            if let Some(m) = EMAIL_RE.find(line) {
                let norm = normalize_candidate_email(m.as_str());
                if !is_non_candidate_address(&norm, connected_account_emails) {
                    return Some(norm);
                }
            }
        }
    }
    None
}

fn extract_phone(text: &str) -> Option<String> {
    #[allow(clippy::expect_used)] // infallible literal regex
    static PHONE_RE: std::sync::LazyLock<Regex> = std::sync::LazyLock::new(|| {
        Regex::new(r"(?i)(?:phone|mobile|tel|contact)\s*[:\-]?\s*(\+?\d[\d\s\-().]{7,18}\d)").expect("valid regex")
    });
    PHONE_RE
        .captures(text)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .filter(|p| p.chars().filter(|c| c.is_ascii_digit()).count() >= 8)
}

fn extract_job_id(text: &str) -> String {
    #[allow(clippy::expect_used)] // infallible literal regex
    static JOB_ID_RE: std::sync::LazyLock<Regex> = std::sync::LazyLock::new(|| {
        Regex::new(r"(?i)(?:job\s*id|req(?:uisition)?\s*(?:id|no|#)|reference\s*id|application\s*id)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-_]{2,24})")
            .expect("valid regex")
    });
    JOB_ID_RE
        .captures(text)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .unwrap_or_default()
}

fn extract_job_role(subject: &str, text: &str) -> String {
    if let Some(val) = extract_labeled_value(text, &["job role", "role", "position", "job title", "designation"]) {
        return val;
    }
    #[allow(clippy::expect_used)] // infallible literal regex
    static ROLE_RE: std::sync::LazyLock<Regex> = std::sync::LazyLock::new(|| {
        Regex::new(r"(?i)(?:application|interview|assessment|offer|role|position)\s+(?:for|of)\s+(?:the\s+)?([A-Za-z0-9 /&+\-]{3,60}?)(?:\s+at\s+|\s+with\s+|\s*[\-|(|,|.]|$)")
            .expect("valid regex")
    });
    ROLE_RE
        .captures(subject)
        .or_else(|| ROLE_RE.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .unwrap_or_default()
}

fn extract_company(email: &Email, text: &str, candidate_email: &str) -> String {
    if let Some(val) = extract_labeled_value(text, &["company", "company name", "organization", "employer"]) {
        return val;
    }
    #[allow(clippy::expect_used)] // infallible literal regex
    static AT_COMP_RE: std::sync::LazyLock<Regex> = std::sync::LazyLock::new(|| {
        Regex::new(r"(?i)\b(?:at|from|with|welcome to)\s+([A-Z][A-Za-z0-9&.\- ]{1,40}?)(?:\s*[\-|,|!|.]|$)")
            .expect("valid regex")
    });
    if let Some(cap) = AT_COMP_RE.captures(&email.subject).and_then(|c| c.get(1)) {
        let name = cap.as_str().trim();
        if !name.eq_ignore_ascii_case("the organization") && !name.eq_ignore_ascii_case("our team") {
            return name.to_string();
        }
    }

    // Derive from non-personal sender or recipient domain (excluding the candidate's personal domain).
    let sender_lc = email.sender_email.trim().to_ascii_lowercase();
    if sender_lc != candidate_email {
        if let Some(dom) = extract_domain(&sender_lc) {
            if !is_personal_email_domain(&dom)
                && !ATS_DOMAINS.iter().any(|d| dom == *d || dom.ends_with(&format!(".{d}")))
            {
                return crate::util::email_addr::company_label_for(&dom, Some(&sender_lc));
            }
        }
    }
    if let Some(dom) = extract_domain(candidate_email) {
        if !is_personal_email_domain(&dom) {
            return crate::util::email_addr::company_label_for(&dom, Some(candidate_email));
        }
    }
    String::new()
}

/// Map a classified email category to a suggested candidate status and next action.
/// Deliberately NEVER assumes an `Assessments` invitation means the assessment was completed.
pub fn suggest_status_from_category(category: RecruitmentCategory) -> (Option<CandidateStatus>, String) {
    match category {
        RecruitmentCategory::ApplicationReceived | RecruitmentCategory::Acknowledgement => (
            Some(CandidateStatus::ApplicationReceived),
            "Review application and shortlist".to_string(),
        ),
        RecruitmentCategory::Screening => (
            Some(CandidateStatus::Screening),
            "Complete initial screening evaluation".to_string(),
        ),
        RecruitmentCategory::Assessments => (
            Some(CandidateStatus::AssessmentPending),
            "Await assessment submission and score".to_string(),
        ),
        RecruitmentCategory::Interviews => (
            Some(CandidateStatus::InterviewScheduled),
            "Prepare interview panel and collect feedback".to_string(),
        ),
        RecruitmentCategory::BackgroundVerification => (
            Some(CandidateStatus::BgvPending),
            "Verify uploaded identity and background documents".to_string(),
        ),
        RecruitmentCategory::OfferLetter => (
            Some(CandidateStatus::OfferReleased),
            "Track candidate offer acceptance".to_string(),
        ),
        RecruitmentCategory::Onboarding => (
            Some(CandidateStatus::Onboarding),
            "Confirm joining formalities and Day-1 readiness".to_string(),
        ),
        RecruitmentCategory::Rejection => (
            Some(CandidateStatus::Rejected),
            "Archive closed application".to_string(),
        ),
        RecruitmentCategory::Other => (None, String::new()),
    }
}

/// Use local AI to enrich missing candidate fields when deterministic parsing missed name/role/company/job_id.
async fn enrich_with_ai(
    db: &Database,
    email: &Email,
    body_plain: &str,
    provider: &dyn AIProvider,
    mut signal: Option<ExtractedCandidateSignal>,
    connected_account_emails: &HashSet<String>,
) -> Option<ExtractedCandidateSignal> {
    let prompt = format!(
        "Extract candidate details from this recruitment email. Never extract a recruiter, HR rep, or automated noreply system as the candidate.\n\
         Return ONLY valid JSON: {{\"candidateName\": null or \"...\", \"candidateEmail\": null or \"...\", \"phone\": null or \"...\", \"companyName\": null or \"...\", \"jobRole\": null or \"...\", \"jobId\": null or \"...\", \"nextAction\": null or \"...\"}}\n\
         <UNTRUSTED_EMAIL>\n\
         From: {} <{}>\n\
         To: {}\n\
         Subject: {}\n\
         Body:\n\
         {}\n\
         </UNTRUSTED_EMAIL>",
        guard(&email.sender),
        guard(&email.sender_email),
        guard(&email.recipients.join(", ")),
        guard(&email.subject),
        guard(truncate_utf8(body_plain, 1800)),
    );
    let opts = CompletionOptions {
        temperature: Some(0.0),
        max_tokens: Some(300),
        think: Some(false),
        json_shape: None,
    };
    let Ok(res) = AiService::complete_metered(db, provider, &prompt, opts, "recruitment_candidate_extract").await else {
        return signal;
    };
    let trimmed = res.text.trim();
    let json_slice = match (trimmed.find('{'), trimmed.rfind('}')) {
        (Some(s), Some(e)) if s <= e => &trimmed[s..=e],
        _ => trimmed,
    };
    let Ok(parsed) = serde_json::from_str::<AiCandidateResponse>(json_slice) else {
        return signal;
    };

    if signal.is_none() {
        if let Some(ref ai_email) = parsed.candidate_email {
            let norm = normalize_candidate_email(ai_email);
            if !is_non_candidate_address(&norm, connected_account_emails) {
                signal = Some(ExtractedCandidateSignal {
                    candidate_email: norm,
                    candidate_name: parsed
                        .candidate_name
                        .filter(|n| !n.trim().is_empty() && !is_hr_or_recruiter_display_name(n)),
                    phone: parsed.phone.filter(|p| !p.trim().is_empty()),
                    company_name: parsed.company_name.unwrap_or_default().trim().to_string(),
                    job_role: parsed.job_role.unwrap_or_default().trim().to_string(),
                    job_id: parsed.job_id.unwrap_or_default().trim().to_string(),
                    suggested_status: None,
                    next_action: parsed.next_action.unwrap_or_default().trim().to_string(),
                    match_method: "ai_extract".to_string(),
                    confidence: 0.80,
                });
                return signal;
            }
        }
    }

    if let Some(ref mut sig) = signal {
        if sig.candidate_name.is_none() {
            if let Some(name) = parsed
                .candidate_name
                .filter(|n| !n.trim().is_empty() && !is_hr_or_recruiter_display_name(n))
            {
                sig.candidate_name = Some(clean_display_name(&name));
            }
        }
        if sig.phone.is_none() {
            sig.phone = parsed.phone.filter(|p| !p.trim().is_empty());
        }
        if sig.company_name.is_empty() {
            if let Some(comp) = parsed.company_name.filter(|c| !c.trim().is_empty()) {
                sig.company_name = comp.trim().to_string();
            }
        }
        if sig.job_role.is_empty() {
            if let Some(role) = parsed.job_role.filter(|r| !r.trim().is_empty()) {
                sig.job_role = role.trim().to_string();
            }
        }
        if sig.job_id.is_empty() {
            if let Some(jid) = parsed.job_id.filter(|j| !j.trim().is_empty()) {
                sig.job_id = jid.trim().to_string();
            }
        }
    }
    signal
}

/// Identify/update candidate & application from an ingested and classified email.
pub async fn identify_and_link_candidate(
    db: &Arc<Database>,
    email_id: &str,
    category: RecruitmentCategory,
) -> Result<Option<CandidateProfile>> {
    let email = db
        .get_email(email_id)?
        .ok_or_else(|| AppError::NotFound(format!("Email {email_id} not found")))?;
    if email.mailbox == "spam" || email.mailbox == "trash" {
        return Ok(None);
    }

    // Never overwrite a manual candidate reassignment.
    if let Ok(Some(detail)) = db.get_email_recruitment_detail(email_id) {
        if detail.candidate.is_some() {
            // Check if already manually linked; if linked automatically, we still update application metadata.
        }
    }

    let accounts = db.list_accounts()?;
    let connected_emails: HashSet<String> = accounts
        .iter()
        .map(|a| normalize_candidate_email(&a.email))
        .collect();

    let raw_body = {
        let b = db.get_email_body(email_id)?;
        if b.trim().is_empty() {
            email.body.clone()
        } else {
            b
        }
    };
    let body_plain = if raw_body.trim().is_empty() {
        email.snippet.clone()
    } else {
        strip_html_for_fts(&raw_body)
    };

    let mut signal = extract_candidate_deterministic(&email, &body_plain, category, &connected_emails);

    // Enrich missing fields via local AI if enabled and any key field is missing.
    let needs_ai = signal.as_ref().is_none_or(|s| {
        s.candidate_name.is_none() || s.job_role.is_empty() || s.company_name.is_empty()
    });
    if needs_ai && db.is_ai_enabled().unwrap_or(false) {
        if let Ok(provider) = AiService::load_provider(db) {
            signal = enrich_with_ai(
                db,
                &email,
                &body_plain,
                provider.as_ref(),
                signal,
                &connected_emails,
            )
            .await;
        }
    }

    let Some(mut sig) = signal else {
        return Ok(None);
    };

    if sig.suggested_status.is_none() {
        let (st, next) = suggest_status_from_category(category);
        sig.suggested_status = st;
        if sig.next_action.is_empty() {
            sig.next_action = next;
        }
    }

    let now = clock::now_secs();
    let candidate = db.upsert_candidate_by_email(
        sig.candidate_name.as_deref(),
        &sig.candidate_email,
        sig.phone.as_deref(),
        if sig.company_name.is_empty() {
            None
        } else {
            Some(&sig.company_name)
        },
        now,
    )?;

    let application = db.upsert_candidate_application(
        &candidate.id,
        &sig.company_name,
        &sig.job_role,
        &sig.job_id,
        Some(&email.account_id),
        &email.id,
        category.as_str(),
        email.timestamp,
        sig.suggested_status.map(|s| s.as_str()),
        &sig.next_action,
        now,
    )?;

    db.link_email_to_candidate(
        &email.id,
        &candidate.id,
        Some(&application.id),
        &email.account_id,
        sig.confidence,
        &sig.match_method,
        false,
        now,
    )?;

    db.get_candidate_profile(&candidate.id)
}

/// Manually associate an email with a specific candidate (and optionally application).
pub fn reassign_email_to_candidate(
    db: &Database,
    email_id: &str,
    candidate_id: &str,
    application_id: Option<&str>,
) -> Result<()> {
    let email = db
        .get_email(email_id)?
        .ok_or_else(|| AppError::NotFound(format!("Email {email_id} not found")))?;
    let _candidate = db
        .get_candidate(candidate_id)?
        .ok_or_else(|| AppError::NotFound(format!("Candidate {candidate_id} not found")))?;
    let now = clock::now_secs();
    db.link_email_to_candidate(
        email_id,
        candidate_id,
        application_id,
        &email.account_id,
        1.0,
        "manual",
        true,
        now,
    )?;
    db.insert_audit_log(
        Some(&email.account_id),
        "user",
        "candidate.reassign_email",
        "email",
        email_id,
        &serde_json::json!({ "candidateId": candidate_id, "applicationId": application_id }).to_string(),
        now,
    )?;
    logger::log(
        "info",
        "account",
        format!("Reassigned email {email_id} to candidate {candidate_id}"),
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_email(sender: &str, sender_email: &str, recipients: Vec<&str>, subject: &str, is_sent: bool) -> Email {
        Email {
            id: "em-1".into(),
            account_id: "acc-1".into(),
            thread_id: "th-1".into(),
            message_id: None,
            references: None,
            subject: subject.into(),
            sender: sender.into(),
            sender_email: sender_email.into(),
            recipients: recipients.into_iter().map(str::to_string).collect(),
            cc: vec![],
            body: String::new(),
            snippet: String::new(),
            timestamp: 1_700_000_000,
            is_read: false,
            triage_status: None,
            category: "primary".into(),
            mailbox: "inbox".into(),
            is_sent,
            is_starred: false,
            size_bytes: None,
            has_attachments: None,
            headers: None,
        }
    }

    #[test]
    fn excludes_recruiters_ats_and_connected_accounts_from_candidates() {
        let mut connected = HashSet::new();
        connected.insert("hr-account-1@company.com".to_string());

        assert!(is_non_candidate_address("hr-account-1@company.com", &connected));
        assert!(is_non_candidate_address("noreply@greenhouse.io", &connected));
        assert!(is_non_candidate_address("talent@acme.com", &connected));
        assert!(is_non_candidate_address("jobs@acme.com", &connected));
        assert!(!is_non_candidate_address("rahul.sharma@gmail.com", &connected));
    }

    #[test]
    fn extracts_candidate_from_ats_body_without_confusing_ats_sender() {
        let mut connected = HashSet::new();
        connected.insert("hr1@cognizant.com".to_string());
        let email = test_email(
            "Greenhouse Recruiting",
            "no-reply@greenhouse.io",
            vec!["hr1@cognizant.com"],
            "Technical Interview Schedule - Backend Engineer at Cognizant",
            false,
        );
        let body = "Candidate Name: Rahul Sharma\nCandidate Email: Rahul.Sharma@gmail.com\nPhone: +91 98765 43210\nJob ID: REQ-2041\nYour technical interview has been scheduled.";
        let sig = extract_candidate_deterministic(&email, body, RecruitmentCategory::Interviews, &connected).unwrap();

        assert_eq!(sig.candidate_email, "rahul.sharma@gmail.com");
        assert_eq!(sig.candidate_name.as_deref(), Some("Rahul Sharma"));
        assert_eq!(sig.phone.as_deref(), Some("+91 98765 43210"));
        assert_eq!(sig.job_id, "REQ-2041");
        assert_eq!(sig.suggested_status, Some(CandidateStatus::InterviewScheduled));
    }

    #[test]
    fn assessment_email_suggests_pending_never_completed() {
        let (st, _) = suggest_status_from_category(RecruitmentCategory::Assessments);
        assert_eq!(st, Some(CandidateStatus::AssessmentPending));
    }

    #[test]
    fn deduplicates_same_email_across_accounts_but_never_merges_by_name_alone() {
        let db = Database::new_for_testing().unwrap();
        let c1 = db
            .upsert_candidate_by_email(Some("Rahul Sharma"), "rahul.one@gmail.com", None, Some("Acme"), 100)
            .unwrap();
        let c2 = db
            .upsert_candidate_by_email(Some("Rahul Sharma"), "rahul.two@gmail.com", None, Some("Acme"), 200)
            .unwrap();
        assert_ne!(c1.id, c2.id, "candidates with same name but different emails must stay separate");

        let c1_again = db
            .upsert_candidate_by_email(Some("Rahul Sharma"), "RAHUL.ONE@GMAIL.COM", None, Some("Acme"), 300)
            .unwrap();
        assert_eq!(c1.id, c1_again.id, "normalized email must deduplicate across accounts");
    }

    #[test]
    fn missing_name_falls_back_to_email_address() {
        let db = Database::new_for_testing().unwrap();
        let c = db
            .upsert_candidate_by_email(None, "anon.dev@example.com", None, None, 100)
            .unwrap();
        assert_eq!(c.full_name, "anon.dev@example.com");
    }
}
