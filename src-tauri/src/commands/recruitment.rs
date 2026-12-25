use tauri::{AppHandle, State};

use crate::commands::run_blocking;
use crate::models::error::{AppError, Result};
use crate::models::recruitment::{
    AccountHealthSummary, AuditLogEntry, CandidateApplication, CandidateExportResult,
    CandidateFilterQuery, CandidateInput, CandidateNote, CandidatePage, CandidateProfile,
    CategorySummaryCard, EmailNote, EmailRecruitmentDetail, GmailLabelInfo, RecruitmentAnalytics,
    RecruitmentClassification, RecruitmentSearchPage, RecruitmentSearchQuery,
    RecruitmentSearchSuggestion, RecruitmentSettings, SyncLogEntry,
};
use crate::services;
use crate::services::clock;
use crate::AppState;

// ── Settings & Reclassification ──────────────────────────────────────────────

#[tauri::command]
pub async fn get_recruitment_settings(state: State<'_, AppState>) -> Result<RecruitmentSettings> {
    let db = state.db.clone();
    run_blocking(move || services::recruitment::get_settings(&db)).await
}

#[tauri::command]
pub async fn set_recruitment_settings(
    state: State<'_, AppState>,
    settings: RecruitmentSettings,
) -> Result<()> {
    let db = state.db.clone();
    run_blocking(move || services::recruitment::save_settings(&db, &settings)).await
}

#[tauri::command]
pub async fn classify_recruitment_email(
    app: AppHandle,
    state: State<'_, AppState>,
    email_id: String,
) -> Result<RecruitmentClassification> {
    let app_data_dir = state.app_data_dir.clone();
    services::recruitment::classifier::classify_and_store_email(
        &state.db,
        &email_id,
        Some(&app_data_dir),
        Some(app),
    )
    .await
}

#[tauri::command]
pub async fn correct_recruitment_category(
    app: AppHandle,
    state: State<'_, AppState>,
    email_id: String,
    category: String,
    reason: Option<String>,
) -> Result<RecruitmentClassification> {
    services::recruitment::classifier::correct_email_category(
        &state.db,
        &email_id,
        &category,
        reason.as_deref().unwrap_or(""),
        Some(app),
    )
    .await
}

#[tauri::command]
pub async fn reclassify_recruitment_emails(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: Option<String>,
    preserve_manual: Option<bool>,
) -> Result<()> {
    let db = state.db.clone();
    let app_data_dir = state.app_data_dir.clone();
    let preserve = preserve_manual.unwrap_or(true);
    let label = format!(
        "recruitment:reclassify:{}",
        account_id.as_deref().unwrap_or("all")
    );
    state
        .ai_background
        .submit_named(&label, async move {
            match services::recruitment::classifier::reclassify_emails(
                &db,
                account_id.as_deref(),
                preserve,
                Some(&app_data_dir),
                Some(app),
            )
            .await
            {
                Ok(n) => services::logger::log(
                    "success",
                    "classification",
                    format!("Reclassified {n} recruitment email(s)"),
                ),
                Err(e) => services::logger::log(
                    "error",
                    "classification",
                    format!("Recruitment reclassification failed: {e}"),
                ),
            }
        })
        .await;
    Ok(())
}

#[tauri::command]
pub async fn process_recruitment_sync_backlog(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: Option<String>,
) -> Result<()> {
    let db = state.db.clone();
    let app_data_dir = state.app_data_dir.clone();
    let label = format!(
        "recruitment:backlog:{}",
        account_id.as_deref().unwrap_or("all")
    );
    state
        .ai_background
        .submit_named(&label, async move {
            let ids: Vec<String> = match account_id {
                Some(id) => vec![id],
                None => db
                    .list_accounts()
                    .unwrap_or_default()
                    .into_iter()
                    .filter(|a| a.enabled)
                    .map(|a| a.id)
                    .collect(),
            };
            for aid in ids {
                if let Err(e) = services::recruitment::pipeline::process_account_recruitment(
                    &db,
                    &aid,
                    Some(&app_data_dir),
                    Some(app.clone()),
                )
                .await
                {
                    services::logger::log(
                        "error",
                        "classification",
                        format!("Recruitment pipeline failed for {aid}: {e}"),
                    );
                }
            }
        })
        .await;
    Ok(())
}

// ── Category Dashboard, Global Search & Analytics ────────────────────────────

#[tauri::command]
pub async fn get_recruitment_category_cards(
    state: State<'_, AppState>,
    account_id: Option<String>,
) -> Result<Vec<CategorySummaryCard>> {
    let db = state.db.clone();
    run_blocking(move || db.get_recruitment_category_cards(account_id.as_deref())).await
}

#[tauri::command]
pub async fn search_recruitment_emails(
    state: State<'_, AppState>,
    query: RecruitmentSearchQuery,
) -> Result<RecruitmentSearchPage> {
    let db = state.db.clone();
    run_blocking(move || db.search_recruitment_emails(&query)).await
}

#[tauri::command]
pub async fn get_recruitment_analytics(
    state: State<'_, AppState>,
    account_id: Option<String>,
) -> Result<RecruitmentAnalytics> {
    let db = state.db.clone();
    run_blocking(move || db.get_recruitment_analytics(account_id.as_deref())).await
}

#[tauri::command]
pub async fn get_email_recruitment_detail(
    state: State<'_, AppState>,
    email_id: String,
) -> Result<Option<EmailRecruitmentDetail>> {
    let db = state.db.clone();
    run_blocking(move || db.get_email_recruitment_detail(&email_id)).await
}

// ── Candidate Management & Export ────────────────────────────────────────────

#[tauri::command]
pub async fn list_recruitment_candidates(
    state: State<'_, AppState>,
    query: CandidateFilterQuery,
) -> Result<CandidatePage> {
    let db = state.db.clone();
    run_blocking(move || db.list_candidates(&query)).await
}

#[tauri::command]
pub async fn get_candidate_profile(
    state: State<'_, AppState>,
    candidate_id: String,
) -> Result<Option<CandidateProfile>> {
    let db = state.db.clone();
    run_blocking(move || db.get_candidate_profile(&candidate_id)).await
}

#[tauri::command]
pub async fn create_recruitment_candidate(
    state: State<'_, AppState>,
    input: CandidateInput,
) -> Result<CandidateProfile> {
    let db = state.db.clone();
    run_blocking(move || db.create_manual_candidate(&input, clock::now_secs())).await
}

#[tauri::command]
pub async fn update_recruitment_candidate(
    state: State<'_, AppState>,
    candidate_id: String,
    input: CandidateInput,
) -> Result<CandidateProfile> {
    let db = state.db.clone();
    run_blocking(move || db.update_candidate(&candidate_id, &input, clock::now_secs())).await
}

#[tauri::command]
pub async fn update_candidate_application_status(
    state: State<'_, AppState>,
    application_id: String,
    new_status: String,
    source_email_id: Option<String>,
    note: Option<String>,
    next_action: Option<String>,
) -> Result<CandidateApplication> {
    let db = state.db.clone();
    run_blocking(move || {
        db.update_application_status(
            &application_id,
            &new_status,
            source_email_id.as_deref(),
            "user",
            note.as_deref().unwrap_or(""),
            next_action.as_deref(),
            clock::now_secs(),
        )
    })
    .await
}

#[tauri::command]
pub async fn add_candidate_note(
    state: State<'_, AppState>,
    candidate_id: String,
    application_id: Option<String>,
    content: String,
) -> Result<CandidateNote> {
    let db = state.db.clone();
    run_blocking(move || {
        db.add_candidate_note(
            &candidate_id,
            application_id.as_deref(),
            "Recruiter",
            &content,
            clock::now_secs(),
        )
    })
    .await
}

#[tauri::command]
pub async fn delete_candidate_note(state: State<'_, AppState>, note_id: String) -> Result<()> {
    let db = state.db.clone();
    run_blocking(move || db.delete_candidate_note(&note_id)).await
}

#[tauri::command]
pub async fn merge_recruitment_candidates(
    state: State<'_, AppState>,
    source_candidate_id: String,
    target_candidate_id: String,
) -> Result<CandidateProfile> {
    let db = state.db.clone();
    run_blocking(move || db.merge_candidates(&source_candidate_id, &target_candidate_id, clock::now_secs())).await
}

#[tauri::command]
pub async fn split_candidate_application(
    state: State<'_, AppState>,
    application_id: String,
    new_name: String,
    new_email: String,
) -> Result<CandidateProfile> {
    let db = state.db.clone();
    run_blocking(move || db.split_candidate_application(&application_id, &new_name, &new_email, clock::now_secs())).await
}

#[tauri::command]
pub async fn reassign_email_candidate(
    state: State<'_, AppState>,
    email_id: String,
    candidate_id: String,
    application_id: Option<String>,
) -> Result<()> {
    let db = state.db.clone();
    run_blocking(move || {
        services::recruitment::candidates::reassign_email_to_candidate(
            &db,
            &email_id,
            &candidate_id,
            application_id.as_deref(),
        )
    })
    .await
}

#[tauri::command]
pub async fn export_recruitment_candidates(
    state: State<'_, AppState>,
    query: CandidateFilterQuery,
    format: String,
) -> Result<CandidateExportResult> {
    let db = state.db.clone();
    run_blocking(move || {
        let mut unbounded = query;
        unbounded.limit = Some(500);
        unbounded.offset = Some(0);
        let page = db.list_candidates(&unbounded)?;
        match format.trim().to_ascii_lowercase().as_str() {
            "csv" => Ok(services::recruitment::export::export_candidates_csv(&page.items)),
            "xlsx" | "excel" => services::recruitment::export::export_candidates_xlsx(&page.items),
            other => Err(AppError::InvalidInput(format!(
                "Unsupported export format: {other}"
            ))),
        }
    })
    .await
}

// ── Two-Way Gmail Actions & Account Health ───────────────────────────────────

#[tauri::command]
pub async fn set_email_important(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: String,
    email_id: String,
    important: bool,
) -> Result<()> {
    services::recruitment::gmail_sync::set_email_important(
        &state.db,
        &account_id,
        &email_id,
        important,
        Some(app),
    )
    .await
}

#[tauri::command]
pub async fn untrash_email(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: String,
    email_id: String,
) -> Result<()> {
    services::recruitment::gmail_sync::untrash_email(&state.db, &account_id, &email_id, Some(app)).await
}

#[tauri::command]
pub async fn list_account_gmail_labels(
    state: State<'_, AppState>,
    account_id: String,
) -> Result<Vec<GmailLabelInfo>> {
    let db = state.db.clone();
    run_blocking(move || db.list_gmail_labels(&account_id)).await
}

#[tauri::command]
pub async fn sync_account_gmail_labels(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: String,
) -> Result<Vec<GmailLabelInfo>> {
    services::recruitment::gmail_sync::sync_account_labels(&state.db, &account_id, Some(app)).await
}

#[tauri::command]
pub async fn apply_gmail_label(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: String,
    email_id: String,
    label_name: String,
    add: bool,
) -> Result<Vec<GmailLabelInfo>> {
    services::recruitment::gmail_sync::apply_gmail_label(
        &state.db,
        &account_id,
        &email_id,
        &label_name,
        add,
        Some(app),
    )
    .await
}

#[tauri::command]
pub async fn register_gmail_watch(
    app: AppHandle,
    state: State<'_, AppState>,
    account_id: String,
) -> Result<Option<String>> {
    services::recruitment::gmail_sync::register_gmail_watch_if_configured(
        &state.db,
        &account_id,
        Some(app),
    )
    .await
}

#[tauri::command]
pub async fn get_account_health_summaries(state: State<'_, AppState>) -> Result<Vec<AccountHealthSummary>> {
    let db = state.db.clone();
    run_blocking(move || db.list_account_health_summaries()).await
}

#[tauri::command]
pub async fn list_recruitment_sync_logs(
    state: State<'_, AppState>,
    account_id: Option<String>,
    limit: Option<i32>,
) -> Result<Vec<SyncLogEntry>> {
    let db = state.db.clone();
    run_blocking(move || db.list_sync_logs(account_id.as_deref(), limit.unwrap_or(50))).await
}

#[tauri::command]
pub async fn list_recruitment_audit_logs(
    state: State<'_, AppState>,
    limit: Option<i32>,
) -> Result<Vec<AuditLogEntry>> {
    let db = state.db.clone();
    run_blocking(move || db.list_audit_logs(limit.unwrap_or(100))).await
}

#[tauri::command]
pub async fn add_email_note(
    state: State<'_, AppState>,
    email_id: String,
    content: String,
) -> Result<EmailNote> {
    let db = state.db.clone();
    run_blocking(move || db.add_email_note(&email_id, "Recruiter", &content, clock::now_secs())).await
}

#[tauri::command]
pub async fn delete_email_note(state: State<'_, AppState>, note_id: String) -> Result<()> {
    let db = state.db.clone();
    run_blocking(move || db.delete_email_note(&note_id)).await
}

#[tauri::command]
pub async fn get_recruitment_search_suggestions(
    state: State<'_, AppState>,
    prefix: String,
    limit: Option<i32>,
) -> Result<Vec<RecruitmentSearchSuggestion>> {
    let db = state.db.clone();
    run_blocking(move || db.get_recruitment_search_suggestions(&prefix, limit.unwrap_or(12))).await
}
