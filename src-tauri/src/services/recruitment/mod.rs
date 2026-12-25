pub mod candidates;
pub mod classifier;
pub mod export;
pub mod gmail_sync;
pub mod pipeline;

use crate::db::Database;
use crate::models::error::Result;
use crate::models::recruitment::RecruitmentSettings;

pub const PREF_AUTO_CLASSIFY: &str = "recruitment.auto_classify_on_sync";
pub const PREF_AUTO_CANDIDATES: &str = "recruitment.auto_extract_candidates";
pub const PREF_CONFIDENCE_THRESHOLD: &str = "recruitment.confidence_threshold";
pub const PREF_SYNC_GMAIL_LABELS: &str = "recruitment.sync_categories_as_gmail_labels";
pub const PREF_GMAIL_PUBSUB_TOPIC: &str = "recruitment.gmail_pubsub_topic";

pub fn get_settings(db: &Database) -> Result<RecruitmentSettings> {
    let auto_classify_on_sync = db
        .get_preference(PREF_AUTO_CLASSIFY)?
        .map(|v| v != "false")
        .unwrap_or(true);
    let auto_extract_candidates = db
        .get_preference(PREF_AUTO_CANDIDATES)?
        .map(|v| v != "false")
        .unwrap_or(true);
    let confidence_threshold = db
        .get_preference(PREF_CONFIDENCE_THRESHOLD)?
        .and_then(|v| v.parse::<f64>().ok())
        .map(|v| v.clamp(0.1, 0.99))
        .unwrap_or(0.55);
    let sync_recruitment_labels_to_gmail = db
        .get_preference(PREF_SYNC_GMAIL_LABELS)?
        .map(|v| v == "true")
        .unwrap_or(false);
    let gmail_pubsub_topic = db
        .get_preference(PREF_GMAIL_PUBSUB_TOPIC)?
        .unwrap_or_default();

    Ok(RecruitmentSettings {
        auto_classify_on_sync,
        auto_extract_candidates,
        confidence_threshold,
        sync_recruitment_labels_to_gmail,
        gmail_pubsub_topic,
    })
}

pub fn save_settings(db: &Database, settings: &RecruitmentSettings) -> Result<()> {
    db.set_preference(
        PREF_AUTO_CLASSIFY,
        if settings.auto_classify_on_sync { "true" } else { "false" },
    )?;
    db.set_preference(
        PREF_AUTO_CANDIDATES,
        if settings.auto_extract_candidates { "true" } else { "false" },
    )?;
    db.set_preference(
        PREF_CONFIDENCE_THRESHOLD,
        &format!("{:.2}", settings.confidence_threshold.clamp(0.1, 0.99)),
    )?;
    db.set_preference(
        PREF_SYNC_GMAIL_LABELS,
        if settings.sync_recruitment_labels_to_gmail {
            "true"
        } else {
            "false"
        },
    )?;
    db.set_preference(PREF_GMAIL_PUBSUB_TOPIC, settings.gmail_pubsub_topic.trim())?;
    Ok(())
}
