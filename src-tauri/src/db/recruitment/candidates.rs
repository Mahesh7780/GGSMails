use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use crate::db::Database;
use crate::models::error::{AppError, Result};
use crate::models::recruitment::{
    Candidate, CandidateApplication, CandidateAttachmentItem, CandidateFilterQuery, CandidateInput,
    CandidateListRow, CandidateNote, CandidatePage, CandidateProfile, CandidateStatus,
    CandidateTimelineEntry, StatusHistoryEntry,
};

pub fn normalize_candidate_email(raw: &str) -> String {
    let (_, addr) = crate::util::email_addr::split_name_addr(raw);
    let candidate = if addr.is_empty() { raw } else { &addr };
    candidate.trim().to_ascii_lowercase()
}

pub fn normalize_company_name(raw: &str) -> String {
    raw.trim()
        .to_ascii_lowercase()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

impl Database {
    pub fn upsert_company(&self, name: &str, domain: Option<&str>, now: i64) -> Result<Option<String>> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Ok(None);
        }
        let norm = normalize_company_name(trimmed);
        let mut conn = self.connection();
        let tx = conn.transaction()?;
        let existing: Option<String> = tx
            .query_row(
                "SELECT id FROM companies WHERE normalized_name = ?1 LIMIT 1",
                params![norm],
                |r| r.get(0),
            )
            .optional()?;
        let id = if let Some(id) = existing {
            if let Some(d) = domain.filter(|s| !s.trim().is_empty()) {
                tx.execute(
                    "UPDATE companies SET domain = COALESCE(NULLIF(domain, ''), ?1), updated_at = ?2 WHERE id = ?3",
                    params![d.trim().to_ascii_lowercase(), now, id],
                )?;
            }
            id
        } else {
            let id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO companies (id, name, normalized_name, domain, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    id,
                    trimmed,
                    norm,
                    domain.map(|d| d.trim().to_ascii_lowercase()),
                    now,
                    now
                ],
            )?;
            id
        };
        tx.commit()?;
        Ok(Some(id))
    }

    /// Find or create a candidate keyed by normalized email address.
    /// Never merges candidates by name alone. Follows `merged_into_candidate_id`
    /// if the matched email was previously merged into another record.
    pub fn upsert_candidate_by_email(
        &self,
        full_name: Option<&str>,
        email: &str,
        phone: Option<&str>,
        company_name: Option<&str>,
        now: i64,
    ) -> Result<Candidate> {
        let norm_email = normalize_candidate_email(email);
        if norm_email.is_empty() || !norm_email.contains('@') {
            return Err(AppError::InvalidInput(format!(
                "Invalid candidate email address: {email}"
            )));
        }

        let display_name = full_name
            .map(str::trim)
            .filter(|n| !n.is_empty() && !n.eq_ignore_ascii_case(&norm_email))
            .map(str::to_string)
            .unwrap_or_else(|| norm_email.clone());

        let company_id = if let Some(c) = company_name.filter(|s| !s.trim().is_empty()) {
            self.upsert_company(c, None, now)?
        } else {
            None
        };

        let mut conn = self.connection();
        let tx = conn.transaction()?;

        let existing: Option<(String, String, Option<String>, Option<String>)> = tx
            .query_row(
                "SELECT id, full_name, phone, merged_into_candidate_id
                 FROM candidates
                 WHERE normalized_email = ?1",
                params![norm_email],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?;

        let target_id = if let Some((id, existing_name, existing_phone, merged_into)) = existing {
            let resolved_id = merged_into.unwrap_or(id);
            let should_upgrade_name = (existing_name.trim().is_empty()
                || existing_name.eq_ignore_ascii_case(&norm_email)
                || existing_name.contains('@'))
                && !display_name.contains('@');

            if should_upgrade_name {
                tx.execute(
                    "UPDATE candidates SET full_name = ?1, updated_at = ?2 WHERE id = ?3",
                    params![display_name, now, resolved_id],
                )?;
            }
            if existing_phone.is_none() {
                if let Some(p) = phone.map(str::trim).filter(|p| !p.is_empty()) {
                    tx.execute(
                        "UPDATE candidates SET phone = ?1, updated_at = ?2 WHERE id = ?3",
                        params![p, now, resolved_id],
                    )?;
                }
            }
            if let Some(comp_name) = company_name.map(str::trim).filter(|s| !s.is_empty()) {
                tx.execute(
                    "UPDATE candidates
                     SET current_company_id = COALESCE(current_company_id, ?1),
                         current_company_name = COALESCE(NULLIF(current_company_name, ''), ?2),
                         updated_at = ?3
                     WHERE id = ?4",
                    params![company_id, comp_name, now, resolved_id],
                )?;
            }
            resolved_id
        } else {
            let id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO candidates (
                    id, full_name, normalized_email, email, phone,
                    current_company_id, current_company_name, notes_summary,
                    merged_into_candidate_id, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '', NULL, ?8, ?9)",
                params![
                    id,
                    display_name,
                    norm_email,
                    email.trim(),
                    phone.map(str::trim).filter(|p| !p.is_empty()),
                    company_id,
                    company_name.map(str::trim).filter(|s| !s.is_empty()),
                    now,
                    now,
                ],
            )?;
            id
        };

        tx.commit()?;
        drop(conn);
        self.get_candidate(&target_id)?
            .ok_or_else(|| AppError::NotFound(format!("Candidate {target_id} missing after upsert")))
    }

    pub fn get_candidate(&self, candidate_id: &str) -> Result<Option<Candidate>> {
        let conn = self.reader();
        let row = conn
            .query_row(
                "SELECT id, full_name, normalized_email, email, phone,
                        current_company_id, current_company_name, notes_summary,
                        created_at, updated_at
                 FROM candidates
                 WHERE id = ?1",
                params![candidate_id],
                |r| {
                    Ok(Candidate {
                        id: r.get(0)?,
                        full_name: r.get(1)?,
                        normalized_email: r.get(2)?,
                        email: r.get(3)?,
                        phone: r.get(4)?,
                        current_company_id: r.get(5)?,
                        current_company_name: r.get(6)?,
                        notes_summary: r.get(7)?,
                        created_at: r.get(8)?,
                        updated_at: r.get(9)?,
                    })
                },
            )
            .optional()?;
        Ok(row)
    }

    /// Upsert a distinct job application for a candidate. Multiple job roles/companies/job IDs
    /// for the same candidate remain separate rows.
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_candidate_application(
        &self,
        candidate_id: &str,
        company_name: &str,
        job_role: &str,
        job_id: &str,
        account_id: Option<&str>,
        email_id: &str,
        category: &str,
        email_timestamp: i64,
        suggested_status: Option<&str>,
        next_action: &str,
        now: i64,
    ) -> Result<CandidateApplication> {
        let company_clean = company_name.trim();
        let role_clean = job_role.trim();
        let job_id_clean = job_id.trim();
        let company_id = if !company_clean.is_empty() {
            self.upsert_company(company_clean, None, now)?
        } else {
            None
        };

        let mut conn = self.connection();
        let tx = conn.transaction()?;

        // Match existing application:
        // 1) Exact job_id match for this candidate (when job_id is non-empty).
        // 2) Same (company_name, job_role) case-insensitively.
        // 3) Single fallback generic application when both company and role are empty.
        let existing_id: Option<String> = if !job_id_clean.is_empty() {
            tx.query_row(
                "SELECT id FROM candidate_applications
                 WHERE candidate_id = ?1 AND lower(job_id) = lower(?2)
                 LIMIT 1",
                params![candidate_id, job_id_clean],
                |r| r.get(0),
            )
            .optional()?
        } else if !company_clean.is_empty() || !role_clean.is_empty() {
            tx.query_row(
                "SELECT id FROM candidate_applications
                 WHERE candidate_id = ?1
                   AND lower(company_name) = lower(?2)
                   AND lower(job_role) = lower(?3)
                 LIMIT 1",
                params![candidate_id, company_clean, role_clean],
                |r| r.get(0),
            )
            .optional()?
        } else {
            tx.query_row(
                "SELECT id FROM candidate_applications
                 WHERE candidate_id = ?1
                 ORDER BY last_received_at DESC
                 LIMIT 1",
                params![candidate_id],
                |r| r.get(0),
            )
            .optional()?
        };

        let app_id = if let Some(id) = existing_id {
            let current_last: i64 = tx.query_row(
                "SELECT last_received_at FROM candidate_applications WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )?;
            if email_timestamp >= current_last {
                tx.execute(
                    "UPDATE candidate_applications
                     SET company_id = COALESCE(company_id, ?1),
                         company_name = CASE WHEN company_name = '' THEN ?2 ELSE company_name END,
                         job_role = CASE WHEN job_role = '' THEN ?3 ELSE job_role END,
                         job_id = CASE WHEN job_id = '' THEN ?4 ELSE job_id END,
                         account_id = COALESCE(?5, account_id),
                         latest_email_id = ?6,
                         latest_category = ?7,
                         last_received_at = ?8,
                         suggested_status = COALESCE(?9, suggested_status),
                         suggested_status_email_id = CASE WHEN ?9 IS NOT NULL THEN ?6 ELSE suggested_status_email_id END,
                         next_action = CASE WHEN ?10 <> '' THEN ?10 ELSE next_action END,
                         updated_at = ?11
                     WHERE id = ?12",
                    params![
                        company_id,
                        company_clean,
                        role_clean,
                        job_id_clean,
                        account_id,
                        email_id,
                        category,
                        email_timestamp,
                        suggested_status,
                        next_action,
                        now,
                        id,
                    ],
                )?;
            }
            id
        } else {
            let id = Uuid::new_v4().to_string();
            let initial_status = suggested_status
                .and_then(CandidateStatus::parse)
                .unwrap_or(CandidateStatus::ApplicationReceived)
                .as_str()
                .to_string();
            tx.execute(
                "INSERT INTO candidate_applications (
                    id, candidate_id, company_id, company_name, job_role, job_id,
                    status, suggested_status, suggested_status_email_id,
                    suggested_status_confidence, next_action, account_id,
                    latest_email_id, latest_category, last_received_at, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
                params![
                    id,
                    candidate_id,
                    company_id,
                    company_clean,
                    role_clean,
                    job_id_clean,
                    initial_status,
                    suggested_status,
                    suggested_status.map(|_| email_id),
                    suggested_status.map(|_| 0.75_f64),
                    next_action,
                    account_id,
                    email_id,
                    category,
                    email_timestamp,
                    now,
                    now,
                ],
            )?;
            tx.execute(
                "INSERT INTO candidate_status_history (
                    id, candidate_id, application_id, previous_status, new_status,
                    source_email_id, changed_by, note, created_at
                 ) VALUES (?1, ?2, ?3, NULL, ?4, ?5, 'ai', 'Initial application detected from email', ?6)",
                params![
                    Uuid::new_v4().to_string(),
                    candidate_id,
                    id,
                    initial_status,
                    email_id,
                    now,
                ],
            )?;
            id
        };

        tx.commit()?;
        drop(conn);
        self.get_candidate_application(&app_id)?
            .ok_or_else(|| AppError::NotFound(format!("Application {app_id} missing")))
    }

    pub fn get_candidate_application(&self, application_id: &str) -> Result<Option<CandidateApplication>> {
        let conn = self.reader();
        let row = conn
            .query_row(
                "SELECT id, candidate_id, company_id, company_name, job_role, job_id,
                        status, suggested_status, suggested_status_email_id,
                        suggested_status_confidence, next_action, account_id,
                        latest_email_id, latest_category, last_received_at,
                        created_at, updated_at
                 FROM candidate_applications
                 WHERE id = ?1",
                params![application_id],
                map_application_row,
            )
            .optional()?;
        Ok(row)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn link_email_to_candidate(
        &self,
        email_id: &str,
        candidate_id: &str,
        application_id: Option<&str>,
        account_id: &str,
        match_confidence: f64,
        match_method: &str,
        is_manual: bool,
        now: i64,
    ) -> Result<()> {
        let conn = self.connection();
        conn.execute(
            "INSERT INTO candidate_email_links (
                email_id, candidate_id, application_id, account_id,
                match_confidence, match_method, is_manual, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(email_id) DO UPDATE SET
                candidate_id = excluded.candidate_id,
                application_id = excluded.application_id,
                match_confidence = excluded.match_confidence,
                match_method = excluded.match_method,
                is_manual = excluded.is_manual",
            params![
                email_id,
                candidate_id,
                application_id,
                account_id,
                match_confidence.clamp(0.0, 1.0),
                match_method,
                if is_manual { 1 } else { 0 },
                now,
            ],
        )?;
        Ok(())
    }

    pub fn create_manual_candidate(&self, input: &CandidateInput, now: i64) -> Result<CandidateProfile> {
        let candidate = self.upsert_candidate_by_email(
            Some(&input.full_name),
            &input.email,
            input.phone.as_deref(),
            input.company_name.as_deref(),
            now,
        )?;
        let status = input
            .status
            .as_deref()
            .and_then(CandidateStatus::parse)
            .unwrap_or(CandidateStatus::ApplicationReceived)
            .as_str()
            .to_string();
        let company = input.company_name.clone().unwrap_or_default();
        let company_id = if !company.trim().is_empty() {
            self.upsert_company(&company, None, now)?
        } else {
            None
        };
        let app_id = Uuid::new_v4().to_string();
        let mut conn = self.connection();
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO candidate_applications (
                id, candidate_id, company_id, company_name, job_role, job_id,
                status, next_action, account_id, latest_category, last_received_at,
                created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'Application Received', ?10, ?11, ?12)",
            params![
                app_id,
                candidate.id,
                company_id,
                company.trim(),
                input.job_role.as_deref().unwrap_or("").trim(),
                input.job_id.as_deref().unwrap_or("").trim(),
                status,
                input.next_action.as_deref().unwrap_or("").trim(),
                input.account_id,
                now,
                now,
                now,
            ],
        )?;
        tx.execute(
            "INSERT INTO candidate_status_history (
                id, candidate_id, application_id, previous_status, new_status,
                source_email_id, changed_by, note, created_at
             ) VALUES (?1, ?2, ?3, NULL, ?4, NULL, 'user', 'Manually created candidate record', ?5)",
            params![Uuid::new_v4().to_string(), candidate.id, app_id, status, now],
        )?;
        tx.commit()?;
        drop(conn);
        self.insert_audit_log(
            input.account_id.as_deref(),
            "user",
            "candidate.create",
            "candidate",
            &candidate.id,
            &serde_json::json!({ "email": candidate.normalized_email }).to_string(),
            now,
        )?;
        self.get_candidate_profile(&candidate.id)?
            .ok_or_else(|| AppError::NotFound(format!("Candidate {} not found", candidate.id)))
    }

    pub fn update_candidate(&self, candidate_id: &str, input: &CandidateInput, now: i64) -> Result<CandidateProfile> {
        let norm_email = normalize_candidate_email(&input.email);
        if norm_email.is_empty() || !norm_email.contains('@') {
            return Err(AppError::InvalidInput("Valid email address is required".into()));
        }
        let company_name = input.company_name.as_deref().unwrap_or("").trim();
        let company_id = if !company_name.is_empty() {
            self.upsert_company(company_name, None, now)?
        } else {
            None
        };
        let conn = self.connection();
        let changed = conn.execute(
            "UPDATE candidates
             SET full_name = ?1,
                 normalized_email = ?2,
                 email = ?3,
                 phone = ?4,
                 current_company_id = ?5,
                 current_company_name = ?6,
                 updated_at = ?7
             WHERE id = ?8",
            params![
                input.full_name.trim(),
                norm_email,
                input.email.trim(),
                input.phone.as_deref().map(str::trim).filter(|s| !s.is_empty()),
                company_id,
                if company_name.is_empty() { None } else { Some(company_name) },
                now,
                candidate_id,
            ],
        )?;
        if changed == 0 {
            return Err(AppError::NotFound(format!("Candidate {candidate_id} not found")));
        }
        drop(conn);
        self.insert_audit_log(
            input.account_id.as_deref(),
            "user",
            "candidate.update",
            "candidate",
            candidate_id,
            "{}",
            now,
        )?;
        self.get_candidate_profile(candidate_id)?
            .ok_or_else(|| AppError::NotFound(format!("Candidate {candidate_id} not found")))
    }

    pub fn update_application_status(
        &self,
        application_id: &str,
        new_status: &str,
        source_email_id: Option<&str>,
        changed_by: &str,
        note: &str,
        next_action: Option<&str>,
        now: i64,
    ) -> Result<CandidateApplication> {
        let parsed = CandidateStatus::parse(new_status)
            .ok_or_else(|| AppError::InvalidInput(format!("Unknown candidate status: {new_status}")))?
            .as_str()
            .to_string();

        let mut conn = self.connection();
        let tx = conn.transaction()?;
        let row: Option<(String, String)> = tx
            .query_row(
                "SELECT candidate_id, status FROM candidate_applications WHERE id = ?1",
                params![application_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        let (candidate_id, prev_status) =
            row.ok_or_else(|| AppError::NotFound(format!("Application {application_id} not found")))?;

        tx.execute(
            "UPDATE candidate_applications
             SET status = ?1,
                 next_action = COALESCE(?2, next_action),
                 updated_at = ?3
             WHERE id = ?4",
            params![parsed, next_action, now, application_id],
        )?;
        tx.execute(
            "INSERT INTO candidate_status_history (
                id, candidate_id, application_id, previous_status, new_status,
                source_email_id, changed_by, note, created_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                Uuid::new_v4().to_string(),
                candidate_id,
                application_id,
                prev_status,
                parsed,
                source_email_id,
                changed_by,
                note,
                now,
            ],
        )?;
        tx.commit()?;
        drop(conn);
        self.insert_audit_log(
            None,
            changed_by,
            "candidate.status_change",
            "candidate_application",
            application_id,
            &serde_json::json!({ "from": prev_status, "to": parsed }).to_string(),
            now,
        )?;
        self.get_candidate_application(application_id)?
            .ok_or_else(|| AppError::NotFound(format!("Application {application_id} missing")))
    }

    pub fn add_candidate_note(
        &self,
        candidate_id: &str,
        application_id: Option<&str>,
        author: &str,
        content: &str,
        now: i64,
    ) -> Result<CandidateNote> {
        let trimmed = content.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("Note content cannot be empty".into()));
        }
        let id = Uuid::new_v4().to_string();
        let conn = self.connection();
        conn.execute(
            "INSERT INTO candidate_notes (id, candidate_id, application_id, author, content, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![id, candidate_id, application_id, author, trimmed, now, now],
        )?;
        Ok(CandidateNote {
            id,
            candidate_id: candidate_id.to_string(),
            application_id: application_id.map(str::to_string),
            author: author.to_string(),
            content: trimmed.to_string(),
            created_at: now,
            updated_at: now,
        })
    }

    pub fn delete_candidate_note(&self, note_id: &str) -> Result<()> {
        let conn = self.connection();
        conn.execute("DELETE FROM candidate_notes WHERE id = ?1", params![note_id])?;
        Ok(())
    }

    /// Manually merge `source_candidate_id` into `target_candidate_id`.
    /// All applications, email links, notes, and status history are reassigned in one transaction.
    pub fn merge_candidates(&self, source_id: &str, target_id: &str, now: i64) -> Result<CandidateProfile> {
        if source_id == target_id {
            return Err(AppError::InvalidInput("Cannot merge a candidate into itself".into()));
        }
        let mut conn = self.connection();
        let tx = conn.transaction()?;

        let exists_src: Option<String> = tx
            .query_row("SELECT id FROM candidates WHERE id = ?1", params![source_id], |r| r.get(0))
            .optional()?;
        let exists_tgt: Option<String> = tx
            .query_row("SELECT id FROM candidates WHERE id = ?1", params![target_id], |r| r.get(0))
            .optional()?;
        if exists_src.is_none() || exists_tgt.is_none() {
            return Err(AppError::NotFound("Source or target candidate not found".into()));
        }

        tx.execute(
            "UPDATE candidate_applications SET candidate_id = ?1, updated_at = ?2 WHERE candidate_id = ?3",
            params![target_id, now, source_id],
        )?;
        tx.execute(
            "UPDATE candidate_email_links SET candidate_id = ?1, is_manual = 1 WHERE candidate_id = ?2",
            params![target_id, source_id],
        )?;
        tx.execute(
            "UPDATE candidate_notes SET candidate_id = ?1, updated_at = ?2 WHERE candidate_id = ?3",
            params![target_id, now, source_id],
        )?;
        tx.execute(
            "UPDATE candidate_status_history SET candidate_id = ?1 WHERE candidate_id = ?2",
            params![target_id, source_id],
        )?;
        tx.execute(
            "UPDATE candidates SET merged_into_candidate_id = ?1, updated_at = ?2 WHERE id = ?3",
            params![target_id, now, source_id],
        )?;
        tx.commit()?;
        drop(conn);

        self.insert_audit_log(
            None,
            "user",
            "candidate.merge",
            "candidate",
            target_id,
            &serde_json::json!({ "mergedSourceId": source_id }).to_string(),
            now,
        )?;
        self.get_candidate_profile(target_id)?
            .ok_or_else(|| AppError::NotFound(format!("Candidate {target_id} not found")))
    }

    /// Split an application (and its linked emails) into a separate candidate record.
    pub fn split_candidate_application(
        &self,
        application_id: &str,
        new_name: &str,
        new_email: &str,
        now: i64,
    ) -> Result<CandidateProfile> {
        let norm_email = normalize_candidate_email(new_email);
        if norm_email.is_empty() || !norm_email.contains('@') {
            return Err(AppError::InvalidInput("Valid email address required to separate candidate".into()));
        }
        let app = self
            .get_candidate_application(application_id)?
            .ok_or_else(|| AppError::NotFound(format!("Application {application_id} not found")))?;

        let new_cand_id = Uuid::new_v4().to_string();
        let display_name = if new_name.trim().is_empty() {
            norm_email.clone()
        } else {
            new_name.trim().to_string()
        };

        let mut conn = self.connection();
        let tx = conn.transaction()?;

        // Check if target email already belongs to another candidate; if so move there, else create new.
        let existing_id: Option<String> = tx
            .query_row(
                "SELECT id FROM candidates WHERE normalized_email = ?1 AND merged_into_candidate_id IS NULL",
                params![norm_email],
                |r| r.get(0),
            )
            .optional()?;
        let dest_id = if let Some(eid) = existing_id {
            eid
        } else {
            tx.execute(
                "INSERT INTO candidates (
                    id, full_name, normalized_email, email, phone,
                    current_company_id, current_company_name, notes_summary,
                    merged_into_candidate_id, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6, '', NULL, ?7, ?8)",
                params![
                    new_cand_id,
                    display_name,
                    norm_email,
                    new_email.trim(),
                    app.company_id,
                    if app.company_name.is_empty() { None } else { Some(app.company_name.as_str()) },
                    now,
                    now,
                ],
            )?;
            new_cand_id
        };

        tx.execute(
            "UPDATE candidate_applications SET candidate_id = ?1, updated_at = ?2 WHERE id = ?3",
            params![dest_id, now, application_id],
        )?;
        tx.execute(
            "UPDATE candidate_email_links SET candidate_id = ?1, is_manual = 1 WHERE application_id = ?2",
            params![dest_id, application_id],
        )?;
        tx.execute(
            "UPDATE candidate_status_history SET candidate_id = ?1 WHERE application_id = ?2",
            params![dest_id, application_id],
        )?;
        tx.commit()?;
        drop(conn);

        self.insert_audit_log(
            None,
            "user",
            "candidate.split",
            "candidate",
            &dest_id,
            &serde_json::json!({ "applicationId": application_id, "previousCandidateId": app.candidate_id })
                .to_string(),
            now,
        )?;
        self.get_candidate_profile(&dest_id)?
            .ok_or_else(|| AppError::NotFound(format!("Candidate {dest_id} not found")))
    }

    pub fn get_candidate_profile(&self, candidate_id: &str) -> Result<Option<CandidateProfile>> {
        let Some(candidate) = self.get_candidate(candidate_id)? else {
            return Ok(None);
        };
        let conn = self.reader();

        let mut app_stmt = conn.prepare(
            "SELECT id, candidate_id, company_id, company_name, job_role, job_id,
                    status, suggested_status, suggested_status_email_id,
                    suggested_status_confidence, next_action, account_id,
                    latest_email_id, latest_category, last_received_at,
                    created_at, updated_at
             FROM candidate_applications
             WHERE candidate_id = ?1
             ORDER BY last_received_at DESC, updated_at DESC",
        )?;
        let applications = app_stmt
            .query_map(params![candidate_id], map_application_row)?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut tl_stmt = conn.prepare(
            "SELECT e.id, e.thread_id, e.account_id, COALESCE(a.email, ''),
                    e.timestamp, COALESCE(rc.primary_category, 'Other'),
                    COALESCE(rc.confidence, 0.0), e.subject, e.snippet,
                    e.sender, e.sender_email, e.is_read, e.is_starred,
                    EXISTS(SELECT 1 FROM email_attachment_meta m WHERE m.email_id = e.id),
                    cel.application_id, ca.job_role, ca.company_name
             FROM candidate_email_links cel
             JOIN emails e ON e.id = cel.email_id
             LEFT JOIN accounts a ON a.id = e.account_id
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
             WHERE cel.candidate_id = ?1
               AND e.is_deleted = 0
             ORDER BY e.timestamp ASC, e.id ASC",
        )?;
        let timeline = tl_stmt
            .query_map(params![candidate_id], |r| {
                Ok(CandidateTimelineEntry {
                    email_id: r.get(0)?,
                    thread_id: r.get(1)?,
                    account_id: r.get(2)?,
                    account_email: r.get(3)?,
                    timestamp: r.get(4)?,
                    category: r.get(5)?,
                    confidence: r.get(6)?,
                    subject: r.get(7)?,
                    snippet: r.get(8)?,
                    sender: r.get(9)?,
                    sender_email: r.get(10)?,
                    is_read: r.get::<_, i64>(11)? != 0,
                    is_starred: r.get::<_, i64>(12)? != 0,
                    has_attachments: r.get::<_, i64>(13)? != 0,
                    application_id: r.get(14)?,
                    job_role: r.get(15)?,
                    company_name: r.get(16)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut note_stmt = conn.prepare(
            "SELECT id, candidate_id, application_id, author, content, created_at, updated_at
             FROM candidate_notes
             WHERE candidate_id = ?1
             ORDER BY created_at DESC",
        )?;
        let notes = note_stmt
            .query_map(params![candidate_id], |r| {
                Ok(CandidateNote {
                    id: r.get(0)?,
                    candidate_id: r.get(1)?,
                    application_id: r.get(2)?,
                    author: r.get(3)?,
                    content: r.get(4)?,
                    created_at: r.get(5)?,
                    updated_at: r.get(6)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut hist_stmt = conn.prepare(
            "SELECT id, candidate_id, application_id, previous_status, new_status,
                    source_email_id, changed_by, note, created_at
             FROM candidate_status_history
             WHERE candidate_id = ?1
             ORDER BY created_at DESC",
        )?;
        let status_history = hist_stmt
            .query_map(params![candidate_id], |r| {
                Ok(StatusHistoryEntry {
                    id: r.get(0)?,
                    candidate_id: r.get(1)?,
                    application_id: r.get(2)?,
                    previous_status: r.get(3)?,
                    new_status: r.get(4)?,
                    source_email_id: r.get(5)?,
                    changed_by: r.get(6)?,
                    note: r.get(7)?,
                    created_at: r.get(8)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut att_stmt = conn.prepare(
            "SELECT m.id, e.id, e.account_id, e.subject, e.timestamp,
                    m.filename, m.mime_type, m.file_size, m.file_path
             FROM candidate_email_links cel
             JOIN emails e ON e.id = cel.email_id
             JOIN email_attachment_meta m ON m.email_id = e.id
             WHERE cel.candidate_id = ?1 AND e.is_deleted = 0
             ORDER BY e.timestamp DESC, m.filename ASC",
        )?;
        let attachments = att_stmt
            .query_map(params![candidate_id], |r| {
                Ok(CandidateAttachmentItem {
                    id: r.get(0)?,
                    email_id: r.get(1)?,
                    account_id: r.get(2)?,
                    email_subject: r.get(3)?,
                    email_timestamp: r.get(4)?,
                    filename: r.get(5)?,
                    mime_type: r.get(6)?,
                    file_size: r.get(7)?,
                    file_path: r.get(8)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        Ok(Some(CandidateProfile {
            candidate,
            applications,
            timeline,
            notes,
            status_history,
            attachments,
        }))
    }

    pub fn list_candidates(&self, query: &CandidateFilterQuery) -> Result<CandidatePage> {
        let conn = self.reader();
        let mut conditions = vec!["c.merged_into_candidate_id IS NULL".to_string()];
        let mut binds: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        let mut idx = 1usize;

        if let Some(cat) = query.category.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("COALESCE(ca.latest_category, 'Other') = ?{idx}"));
            binds.push(Box::new(cat.trim().to_string()));
            idx += 1;
        }
        if let Some(status) = query.status.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("COALESCE(ca.status, 'Application Received') = ?{idx}"));
            binds.push(Box::new(status.trim().to_string()));
            idx += 1;
        }
        if let Some(acc) = query.account_id.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!(
                "(ca.account_id = ?{idx} OR EXISTS(SELECT 1 FROM candidate_email_links cel2 WHERE cel2.candidate_id = c.id AND cel2.account_id = ?{idx}))"
            ));
            binds.push(Box::new(acc.trim().to_string()));
            idx += 1;
        }
        if let Some(company) = query.company.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!(
                "lower(COALESCE(NULLIF(ca.company_name, ''), c.current_company_name, '')) LIKE lower(?{idx})"
            ));
            binds.push(Box::new(format!("%{}%", company.trim())));
            idx += 1;
        }
        if let Some(role) = query.job_role.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("lower(COALESCE(ca.job_role, '')) LIKE lower(?{idx})"));
            binds.push(Box::new(format!("%{}%", role.trim())));
            idx += 1;
        }
        if let Some(jid) = query.job_id.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("lower(COALESCE(ca.job_id, '')) LIKE lower(?{idx})"));
            binds.push(Box::new(format!("%{}%", jid.trim())));
            idx += 1;
        }
        if let Some(from_ts) = query.date_from {
            conditions.push(format!("COALESCE(ca.last_received_at, c.updated_at) >= ?{idx}"));
            binds.push(Box::new(from_ts));
            idx += 1;
        }
        if let Some(to_ts) = query.date_to {
            conditions.push(format!("COALESCE(ca.last_received_at, c.updated_at) <= ?{idx}"));
            binds.push(Box::new(to_ts));
            idx += 1;
        }
        if query.unread_only.unwrap_or(false) {
            conditions.push(
                "EXISTS(
                    SELECT 1 FROM candidate_email_links cel3
                    JOIN emails e3 ON e3.id = cel3.email_id
                    WHERE cel3.candidate_id = c.id AND e3.is_deleted = 0 AND e3.is_read = 0
                )"
                .to_string(),
            );
        }
        if let Some(search) = query.search.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let like = format!("%{search}%");
            let fts_terms: Vec<String> = search
                .split(|ch: char| !ch.is_alphanumeric())
                .filter(|t| t.len() >= 2)
                .map(|t| format!("\"{t}\"*"))
                .collect();
            let p_like = idx;
            binds.push(Box::new(like));
            idx += 1;
            if !fts_terms.is_empty() {
                let p_fts = idx;
                binds.push(Box::new(fts_terms.join(" ")));
                idx += 1;
                conditions.push(format!(
                    "(c.full_name LIKE ?{p_like} COLLATE NOCASE
                      OR c.normalized_email LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.company_name, c.current_company_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_role, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_id, '') LIKE ?{p_like} COLLATE NOCASE
                      OR EXISTS(
                          SELECT 1 FROM candidate_email_links cel_s
                          JOIN emails_fts fts ON fts.email_id = cel_s.email_id
                          WHERE cel_s.candidate_id = c.id AND emails_fts MATCH ?{p_fts}
                      ))"
                ));
            } else {
                conditions.push(format!(
                    "(c.full_name LIKE ?{p_like} COLLATE NOCASE
                      OR c.normalized_email LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.company_name, c.current_company_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_role, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_id, '') LIKE ?{p_like} COLLATE NOCASE)"
                ));
            }
        }

        let where_clause = conditions.join(" AND ");
        let order_clause = match query.sort_by.as_deref() {
            Some("oldest") => "COALESCE(ca.last_received_at, c.created_at) ASC, c.id ASC",
            Some("updated") => "COALESCE(ca.updated_at, c.updated_at) DESC, c.id DESC",
            _ => "COALESCE(ca.last_received_at, c.updated_at) DESC, c.id DESC",
        };

        let count_sql = format!(
            "SELECT COUNT(*)
             FROM candidates c
             LEFT JOIN candidate_applications ca ON ca.candidate_id = c.id
             WHERE {where_clause}"
        );
        let bind_refs: Vec<&dyn rusqlite::ToSql> = binds.iter().map(|b| b.as_ref()).collect();
        let total: i64 = conn.query_row(&count_sql, bind_refs.as_slice(), |r| r.get(0))?;

        let limit = query.limit.unwrap_or(50).clamp(1, 500);
        let offset = query.offset.unwrap_or(0).max(0);
        let lim_idx = idx;
        let off_idx = idx + 1;
        binds.push(Box::new(limit));
        binds.push(Box::new(offset));
        let all_refs: Vec<&dyn rusqlite::ToSql> = binds.iter().map(|b| b.as_ref()).collect();

        let list_sql = format!(
            "SELECT c.id,
                    ca.id,
                    c.full_name,
                    c.email,
                    c.phone,
                    COALESCE(NULLIF(ca.company_name, ''), c.current_company_name, ''),
                    COALESCE(ca.job_role, ''),
                    COALESCE(ca.job_id, ''),
                    COALESCE(ca.latest_category, 'Other'),
                    ca.account_id,
                    a.email,
                    COALESCE(ca.last_received_at, c.updated_at),
                    COALESCE(ca.status, 'Application Received'),
                    ca.suggested_status,
                    COALESCE(ca.next_action, ''),
                    (SELECT COUNT(*) FROM candidate_email_links cel_u
                     JOIN emails e_u ON e_u.id = cel_u.email_id
                     WHERE cel_u.candidate_id = c.id AND e_u.is_deleted = 0 AND e_u.is_read = 0),
                    (SELECT COUNT(*) FROM candidate_email_links cel_t
                     JOIN emails e_t ON e_t.id = cel_t.email_id
                     WHERE cel_t.candidate_id = c.id AND e_t.is_deleted = 0),
                    COALESCE(ca.updated_at, c.updated_at)
             FROM candidates c
             LEFT JOIN candidate_applications ca ON ca.candidate_id = c.id
             LEFT JOIN accounts a ON a.id = ca.account_id
             WHERE {where_clause}
             ORDER BY {order_clause}
             LIMIT ?{lim_idx} OFFSET ?{off_idx}"
        );
        let mut stmt = conn.prepare(&list_sql)?;
        let items = stmt
            .query_map(all_refs.as_slice(), |r| {
                Ok(CandidateListRow {
                    candidate_id: r.get(0)?,
                    application_id: r.get(1)?,
                    candidate_name: r.get(2)?,
                    email: r.get(3)?,
                    phone: r.get(4)?,
                    company: r.get(5)?,
                    job_role: r.get(6)?,
                    job_id: r.get(7)?,
                    latest_category: r.get(8)?,
                    account_id: r.get(9)?,
                    account_email: r.get(10)?,
                    last_received_at: r.get(11)?,
                    status: r.get(12)?,
                    suggested_status: r.get(13)?,
                    next_action: r.get(14)?,
                    unread_count: r.get(15)?,
                    total_emails: r.get(16)?,
                    updated_at: r.get(17)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let has_more = (offset as i64) + (items.len() as i64) < total;
        Ok(CandidatePage { items, total, has_more })
    }
}

fn map_application_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<CandidateApplication> {
    Ok(CandidateApplication {
        id: r.get(0)?,
        candidate_id: r.get(1)?,
        company_id: r.get(2)?,
        company_name: r.get(3)?,
        job_role: r.get(4)?,
        job_id: r.get(5)?,
        status: r.get(6)?,
        suggested_status: r.get(7)?,
        suggested_status_email_id: r.get(8)?,
        suggested_status_confidence: r.get(9)?,
        next_action: r.get(10)?,
        account_id: r.get(11)?,
        latest_email_id: r.get(12)?,
        latest_category: r.get(13)?,
        last_received_at: r.get(14)?,
        created_at: r.get(15)?,
        updated_at: r.get(16)?,
    })
}
