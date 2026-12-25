use serde::{Deserialize, Serialize};
#[cfg(feature = "ts")]
use ts_rs::TS;

/// The 10 primary recruitment email categories required by the system.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
pub enum RecruitmentCategory {
    Assessments,
    Interviews,
    Screening,
    Acknowledgement,
    #[serde(rename = "Background Verification")]
    BackgroundVerification,
    Rejection,
    #[serde(rename = "Offer Letter")]
    OfferLetter,
    Onboarding,
    #[serde(rename = "Application Received")]
    ApplicationReceived,
    Other,
}

impl RecruitmentCategory {
    pub const ALL: [Self; 10] = [
        Self::Assessments,
        Self::Interviews,
        Self::Screening,
        Self::Acknowledgement,
        Self::BackgroundVerification,
        Self::Rejection,
        Self::OfferLetter,
        Self::Onboarding,
        Self::ApplicationReceived,
        Self::Other,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Assessments => "Assessments",
            Self::Interviews => "Interviews",
            Self::Screening => "Screening",
            Self::Acknowledgement => "Acknowledgement",
            Self::BackgroundVerification => "Background Verification",
            Self::Rejection => "Rejection",
            Self::OfferLetter => "Offer Letter",
            Self::Onboarding => "Onboarding",
            Self::ApplicationReceived => "Application Received",
            Self::Other => "Other",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        let trimmed = raw.trim().to_ascii_lowercase();
        match trimmed.as_str() {
            "assessments" | "assessment" | "coding test" | "online test" => Some(Self::Assessments),
            "interviews" | "interview" => Some(Self::Interviews),
            "screening" | "shortlisted" | "shortlist" => Some(Self::Screening),
            "acknowledgement" | "acknowledgment" | "ack" => Some(Self::Acknowledgement),
            "background verification" | "bgv" | "verification" => Some(Self::BackgroundVerification),
            "rejection" | "rejections" | "rejected" => Some(Self::Rejection),
            "offer letter" | "offer letters" | "offer" => Some(Self::OfferLetter),
            "onboarding" => Some(Self::Onboarding),
            "application received" | "application" => Some(Self::ApplicationReceived),
            "other" => Some(Self::Other),
            _ => None,
        }
    }

    pub const fn color_token(self) -> &'static str {
        match self {
            Self::Assessments => "purple",
            Self::Interviews => "blue",
            Self::Screening => "cyan",
            Self::Acknowledgement => "emerald",
            Self::BackgroundVerification => "amber",
            Self::Rejection => "rose",
            Self::OfferLetter => "green",
            Self::Onboarding => "teal",
            Self::ApplicationReceived => "indigo",
            Self::Other => "gray",
        }
    }
}

/// Candidate recruitment progress statuses.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
pub enum CandidateStatus {
    #[serde(rename = "Application Received")]
    ApplicationReceived,
    Screening,
    #[serde(rename = "Assessment Pending")]
    AssessmentPending,
    #[serde(rename = "Assessment Completed")]
    AssessmentCompleted,
    #[serde(rename = "Interview Scheduled")]
    InterviewScheduled,
    #[serde(rename = "Interview Completed")]
    InterviewCompleted,
    #[serde(rename = "BGV Pending")]
    BgvPending,
    #[serde(rename = "BGV Completed")]
    BgvCompleted,
    #[serde(rename = "Offer Released")]
    OfferReleased,
    Onboarding,
    Rejected,
    #[serde(rename = "On Hold")]
    OnHold,
}

impl CandidateStatus {
    pub const ALL: [Self; 12] = [
        Self::ApplicationReceived,
        Self::Screening,
        Self::AssessmentPending,
        Self::AssessmentCompleted,
        Self::InterviewScheduled,
        Self::InterviewCompleted,
        Self::BgvPending,
        Self::BgvCompleted,
        Self::OfferReleased,
        Self::Onboarding,
        Self::Rejected,
        Self::OnHold,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            Self::ApplicationReceived => "Application Received",
            Self::Screening => "Screening",
            Self::AssessmentPending => "Assessment Pending",
            Self::AssessmentCompleted => "Assessment Completed",
            Self::InterviewScheduled => "Interview Scheduled",
            Self::InterviewCompleted => "Interview Completed",
            Self::BgvPending => "BGV Pending",
            Self::BgvCompleted => "BGV Completed",
            Self::OfferReleased => "Offer Released",
            Self::Onboarding => "Onboarding",
            Self::Rejected => "Rejected",
            Self::OnHold => "On Hold",
        }
    }

    pub fn parse(raw: &str) -> Option<Self> {
        let lower = raw.trim().to_ascii_lowercase();
        Self::ALL
            .into_iter()
            .find(|s| s.as_str().to_ascii_lowercase() == lower)
    }
}

/// Synchronization feedback status for accounts and email actions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "snake_case")]
pub enum EmailSyncState {
    Syncing,
    Synced,
    Pending,
    Failed,
    ReauthRequired,
}

impl EmailSyncState {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Syncing => "syncing",
            Self::Synced => "synced",
            Self::Pending => "pending",
            Self::Failed => "failed",
            Self::ReauthRequired => "reauth_required",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentClassification {
    pub email_id: String,
    pub account_id: String,
    pub primary_category: String,
    pub secondary_tags: Vec<String>,
    pub confidence: f64,
    pub method: String,
    pub reasoning: String,
    pub priority: String,
    pub is_manual_override: bool,
    pub model_version: String,
    pub classified_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct ClassificationHistoryEntry {
    pub id: String,
    pub email_id: String,
    pub previous_category: Option<String>,
    pub new_category: String,
    pub confidence: f64,
    pub method: String,
    pub changed_by: String,
    pub reason: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct Candidate {
    pub id: String,
    pub full_name: String,
    pub normalized_email: String,
    pub email: String,
    pub phone: Option<String>,
    pub current_company_id: Option<String>,
    pub current_company_name: Option<String>,
    pub notes_summary: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateApplication {
    pub id: String,
    pub candidate_id: String,
    pub company_id: Option<String>,
    pub company_name: String,
    pub job_role: String,
    pub job_id: String,
    pub status: String,
    pub suggested_status: Option<String>,
    pub suggested_status_email_id: Option<String>,
    pub suggested_status_confidence: Option<f64>,
    pub next_action: String,
    pub account_id: Option<String>,
    pub latest_email_id: Option<String>,
    pub latest_category: String,
    pub last_received_at: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateListRow {
    pub candidate_id: String,
    pub application_id: Option<String>,
    pub candidate_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub company: String,
    pub job_role: String,
    pub job_id: String,
    pub latest_category: String,
    pub account_id: Option<String>,
    pub account_email: Option<String>,
    pub last_received_at: i64,
    pub status: String,
    pub suggested_status: Option<String>,
    pub next_action: String,
    pub unread_count: i64,
    pub total_emails: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateFilterQuery {
    pub search: Option<String>,
    pub category: Option<String>,
    pub status: Option<String>,
    pub account_id: Option<String>,
    pub company: Option<String>,
    pub job_role: Option<String>,
    pub job_id: Option<String>,
    pub date_from: Option<i64>,
    pub date_to: Option<i64>,
    pub unread_only: Option<bool>,
    pub sort_by: Option<String>,
    pub limit: Option<i32>,
    pub offset: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidatePage {
    pub items: Vec<CandidateListRow>,
    pub total: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateTimelineEntry {
    pub email_id: String,
    pub thread_id: String,
    pub account_id: String,
    pub account_email: String,
    pub timestamp: i64,
    pub category: String,
    pub confidence: f64,
    pub subject: String,
    pub snippet: String,
    pub sender: String,
    pub sender_email: String,
    pub is_read: bool,
    pub is_starred: bool,
    pub has_attachments: bool,
    pub application_id: Option<String>,
    pub job_role: Option<String>,
    pub company_name: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateNote {
    pub id: String,
    pub candidate_id: String,
    pub application_id: Option<String>,
    pub author: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct StatusHistoryEntry {
    pub id: String,
    pub candidate_id: String,
    pub application_id: Option<String>,
    pub previous_status: Option<String>,
    pub new_status: String,
    pub source_email_id: Option<String>,
    pub changed_by: String,
    pub note: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateAttachmentItem {
    pub id: String,
    pub email_id: String,
    pub account_id: String,
    pub email_subject: String,
    pub email_timestamp: i64,
    pub filename: String,
    pub mime_type: String,
    pub file_size: i64,
    pub file_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateProfile {
    pub candidate: Candidate,
    pub applications: Vec<CandidateApplication>,
    pub timeline: Vec<CandidateTimelineEntry>,
    pub notes: Vec<CandidateNote>,
    pub status_history: Vec<StatusHistoryEntry>,
    pub attachments: Vec<CandidateAttachmentItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CategoryEmailPreview {
    pub email_id: String,
    pub account_id: String,
    pub account_email: String,
    pub subject: String,
    pub sender_email: String,
    pub candidate_id: Option<String>,
    pub candidate_name: Option<String>,
    pub company_name: Option<String>,
    pub timestamp: i64,
    pub is_read: bool,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CategorySummaryCard {
    pub category: String,
    pub color_token: String,
    pub email_count: i64,
    pub candidate_count: i64,
    pub unread_count: i64,
    pub latest_emails: Vec<CategoryEmailPreview>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentSearchQuery {
    pub query: Option<String>,
    pub date_from: Option<i64>,
    pub date_to: Option<i64>,
    pub account_id: Option<String>,
    pub category: Option<String>,
    pub categories: Option<Vec<String>>,
    pub company: Option<String>,
    pub candidate_id: Option<String>,
    pub job_role: Option<String>,
    pub job_id: Option<String>,
    pub recruitment_stage: Option<String>,
    pub candidate_status: Option<String>,
    pub read_state: Option<String>,
    pub priority: Option<String>,
    pub has_attachment: Option<bool>,
    pub min_confidence: Option<f64>,
    pub sender: Option<String>,
    pub recipient: Option<String>,
    pub subject: Option<String>,
    pub starred_only: Option<bool>,
    pub limit: Option<i32>,
    pub offset: Option<i32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentEmailItem {
    pub email_id: String,
    pub thread_id: String,
    pub account_id: String,
    pub account_email: String,
    pub subject: String,
    pub sender: String,
    pub sender_email: String,
    pub recipients: Vec<String>,
    pub cc: Vec<String>,
    pub snippet: String,
    pub timestamp: i64,
    pub is_read: bool,
    pub is_starred: bool,
    pub is_important: bool,
    pub mailbox: String,
    pub has_attachments: bool,
    pub primary_category: String,
    pub secondary_tags: Vec<String>,
    pub confidence: f64,
    pub priority: String,
    pub sync_status: String,
    pub candidate_id: Option<String>,
    pub candidate_name: Option<String>,
    pub application_id: Option<String>,
    pub company_name: Option<String>,
    pub job_role: Option<String>,
    pub job_id: Option<String>,
    pub candidate_status: Option<String>,
    pub gmail_labels: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentSearchPage {
    pub items: Vec<RecruitmentEmailItem>,
    pub total: i64,
    pub has_more: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentAnalytics {
    pub total_emails: i64,
    pub total_candidates: i64,
    pub total_applications: i64,
    pub pending_assessments: i64,
    pub upcoming_interviews: i64,
    pub pending_bgv: i64,
    pub by_category: Vec<CategorySummaryCard>,
    pub by_stage: Vec<NameCountStat>,
    pub by_account: Vec<AccountVolumeStat>,
    pub by_company: Vec<NameCountStat>,
    pub daily_volume: Vec<TimeBucketStat>,
    pub weekly_volume: Vec<TimeBucketStat>,
    pub recent_activity: Vec<RecentRecruitmentActivity>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct NameCountStat {
    pub name: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct AccountVolumeStat {
    pub account_id: String,
    pub account_email: String,
    pub email_count: i64,
    pub unread_count: i64,
    pub candidate_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct TimeBucketStat {
    pub bucket: String,
    pub count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecentRecruitmentActivity {
    pub email_id: String,
    pub account_id: String,
    pub account_email: String,
    pub category: String,
    pub subject: String,
    pub candidate_id: Option<String>,
    pub candidate_name: Option<String>,
    pub company_name: Option<String>,
    pub timestamp: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct GmailLabelInfo {
    pub account_id: String,
    pub label_id: String,
    pub name: String,
    pub label_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct AccountHealthSummary {
    pub account_id: String,
    pub email: String,
    pub name: String,
    pub provider: String,
    pub enabled: bool,
    pub connection_status: String,
    pub sync_status: String,
    pub last_sync_at: Option<i64>,
    pub last_error: Option<String>,
    pub total_emails: i64,
    pub unread_emails: i64,
    pub candidate_count: i64,
    pub pending_sync_actions: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct SyncLogEntry {
    pub id: String,
    pub account_id: String,
    pub status: String,
    pub emails_synced: i64,
    pub emails_classified: i64,
    pub candidates_updated: i64,
    pub error_message: Option<String>,
    pub started_at: i64,
    pub finished_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub id: String,
    pub account_id: Option<String>,
    pub actor: String,
    pub action: String,
    pub target_type: String,
    pub target_id: String,
    pub details_json: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentSettings {
    pub auto_classify_on_sync: bool,
    pub auto_extract_candidates: bool,
    pub confidence_threshold: f64,
    pub sync_recruitment_labels_to_gmail: bool,
    pub gmail_pubsub_topic: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct EmailNote {
    pub id: String,
    pub email_id: String,
    pub author: String,
    pub content: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct RecruitmentSearchSuggestion {
    pub kind: String,
    pub label: String,
    pub value: String,
    pub subtitle: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct EmailRecruitmentDetail {
    pub email_id: String,
    pub account_id: String,
    pub classification: Option<RecruitmentClassification>,
    pub classification_history: Vec<ClassificationHistoryEntry>,
    pub candidate: Option<Candidate>,
    pub application: Option<CandidateApplication>,
    pub is_important: bool,
    pub sync_status: String,
    pub last_sync_error: Option<String>,
    pub gmail_labels: Vec<GmailLabelInfo>,
    pub notes: Vec<EmailNote>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateInput {
    pub full_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub company_name: Option<String>,
    pub job_role: Option<String>,
    pub job_id: Option<String>,
    pub status: Option<String>,
    pub next_action: Option<String>,
    pub account_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(TS), ts(export, export_to = "../src/types/generated/"))]
#[serde(rename_all = "camelCase")]
pub struct CandidateExportResult {
    pub filename: String,
    pub mime_type: String,
    pub base64_data: String,
    pub row_count: usize,
}
