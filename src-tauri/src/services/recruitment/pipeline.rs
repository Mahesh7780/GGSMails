use std::path::Path;
use std::sync::Arc;

use crate::db::Database;
use crate::models::error::Result;
use crate::models::recruitment::RecruitmentCategory;
use crate::services::app_handle::AppHandle;
use crate::services::{clock, logger};

/// Post-sync recruitment pipeline:
/// 1. Classifies newly synced emails for the account (AI + learned + fallback).
/// 2. Identifies/updates candidates and their application timelines.
/// 3. Records sync metrics in `sync_logs` and emits UI events.
pub async fn process_account_recruitment(
    db: &Arc<Database>,
    account_id: &str,
    app_data_dir: Option<&Path>,
    app: Option<AppHandle>,
) -> Result<(u32, u32)> {
    let settings = super::get_settings(db)?;
    let now = clock::now_secs();
    let log_id = db.start_sync_log(account_id, now)?;

    let mut classified_count = 0_u32;
    let mut candidates_updated = 0_u32;

    if settings.auto_classify_on_sync {
        let email_ids = db.list_unclassified_recruitment_email_ids(account_id, 1000)?;
        for email_id in email_ids {
            match super::classifier::classify_and_store_email(db, &email_id, app_data_dir, app.clone()).await {
                Ok(classification) => {
                    classified_count += 1;
                    if settings.auto_extract_candidates {
                        let cat = RecruitmentCategory::parse(&classification.primary_category)
                            .unwrap_or(RecruitmentCategory::Other);
                        match super::candidates::identify_and_link_candidate(db, &email_id, cat).await {
                            Ok(Some(_)) => candidates_updated += 1,
                            Ok(None) => {}
                            Err(e) => {
                                logger::log(
                                    "warn",
                                    "classification",
                                    format!("Candidate extraction failed for {email_id}: {e}"),
                                );
                            }
                        }
                    }
                }
                Err(e) => {
                    logger::log(
                        "warn",
                        "classification",
                        format!("Recruitment classification failed for {email_id}: {e}"),
                    );
                }
            }
        }
    }

    let finished = clock::now_secs();
    let _ = db.finish_sync_log(
        &log_id,
        "synced",
        classified_count as i64,
        classified_count as i64,
        candidates_updated as i64,
        None,
        finished,
    );

    if classified_count > 0 || candidates_updated > 0 {
        logger::log(
            "success",
            "classification",
            format!(
                "Recruitment pipeline processed {classified_count} email(s), updated {candidates_updated} candidate link(s)"
            ),
        );
        crate::services::events::emit(
            "recruitment-updated",
            serde_json::json!({
                "accountId": account_id,
                "classified": classified_count,
                "candidatesUpdated": candidates_updated,
            }),
        );
    }

    Ok((classified_count, candidates_updated))
}
