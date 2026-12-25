use std::sync::Arc;

use crate::db::Database;
use crate::models::error::{AppError, Result};
use crate::models::recruitment::{GmailLabelInfo, RecruitmentCategory};
use crate::services::app_handle::AppHandle;
use crate::services::clock;
use crate::services::emails::build_provider;
use crate::sync::provider::EmailProvider;

fn sync_state_from_error(err: &AppError) -> &'static str {
    match err {
        AppError::NeedsReauth { .. } | AppError::AuthError(_) | AppError::OAuthError(_) => "reauth_required",
        _ => "failed",
    }
}

/// Mark an email as Important or Not Important with two-way Gmail sync.
/// Never claims success before the provider confirms.
pub async fn set_email_important(
    db: &Arc<Database>,
    account_id: &str,
    email_id: &str,
    important: bool,
    app: Option<AppHandle>,
) -> Result<()> {
    let email = db
        .get_email(email_id)?
        .ok_or_else(|| AppError::NotFound(format!("Email {email_id} not found")))?;
    if email.account_id != account_id {
        return Err(AppError::NotFound(format!("Email {email_id} not found")));
    }
    let account = db
        .get_account(account_id)?
        .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))?;

    let now = clock::now_secs();
    db.set_email_important_and_sync_status(email_id, account_id, None, Some("syncing"), None, now)?;

    let provider = match build_provider(&account, app).await {
        Ok(p) => p,
        Err(e) => {
            let status = sync_state_from_error(&e);
            let msg = e.to_string();
            let _ = db.set_email_important_and_sync_status(email_id, account_id, None, Some(status), Some(&msg), now);
            let _ = db.enqueue_sync_action(
                account_id,
                Some(email_id),
                "set_important",
                &serde_json::json!({ "important": important }).to_string(),
                status,
                Some(&msg),
                now,
            );
            return Err(e);
        }
    };

    set_email_important_with_provider(db, account_id, email_id, important, provider.as_ref()).await
}

pub async fn set_email_important_with_provider(
    db: &Database,
    account_id: &str,
    email_id: &str,
    important: bool,
    provider: &dyn EmailProvider,
) -> Result<()> {
    let now = clock::now_secs();
    if let Err(e) = provider.set_important(email_id, important).await {
        let status = sync_state_from_error(&e);
        let msg = e.to_string();
        let _ = db.set_email_important_and_sync_status(email_id, account_id, None, Some(status), Some(&msg), now);
        let _ = db.enqueue_sync_action(
            account_id,
            Some(email_id),
            "set_important",
            &serde_json::json!({ "important": important }).to_string(),
            status,
            Some(&msg),
            now,
        );
        return Err(e);
    }

    db.set_email_important_and_sync_status(email_id, account_id, Some(important), Some("synced"), None, now)?;
    db.insert_audit_log(
        Some(account_id),
        "user",
        if important { "email.mark_important" } else { "email.unmark_important" },
        "email",
        email_id,
        "{}",
        now,
    )?;
    Ok(())
}

/// Untrash an email in Gmail (`users.messages.untrash`) and restore it locally.
pub async fn untrash_email(
    db: &Arc<Database>,
    account_id: &str,
    email_id: &str,
    app: Option<AppHandle>,
) -> Result<()> {
    let email = db
        .get_email(email_id)?
        .ok_or_else(|| AppError::NotFound(format!("Email {email_id} not found")))?;
    if email.account_id != account_id {
        return Err(AppError::NotFound(format!("Email {email_id} not found")));
    }
    let account = db
        .get_account(account_id)?
        .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))?;

    let now = clock::now_secs();
    db.set_email_important_and_sync_status(email_id, account_id, None, Some("syncing"), None, now)?;
    let provider = build_provider(&account, app).await?;
    untrash_email_with_provider(db, account_id, email_id, provider.as_ref()).await
}

pub async fn untrash_email_with_provider(
    db: &Database,
    account_id: &str,
    email_id: &str,
    provider: &dyn EmailProvider,
) -> Result<()> {
    let now = clock::now_secs();
    let loc = match provider.untrash_message(email_id).await {
        Ok(loc) => loc,
        Err(e) => {
            let status = sync_state_from_error(&e);
            let msg = e.to_string();
            let _ = db.set_email_important_and_sync_status(email_id, account_id, None, Some(status), Some(&msg), now);
            return Err(e);
        }
    };
    db.apply_server_restore(email_id)?;
    db.apply_server_mailbox(email_id, &loc.mailbox)?;
    db.set_email_important_and_sync_status(email_id, account_id, None, Some("synced"), None, now)?;
    db.insert_audit_log(Some(account_id), "user", "email.untrash", "email", email_id, "{}", now)?;
    Ok(())
}

/// Sync all Gmail labels for an account into `gmail_labels`.
pub async fn sync_account_labels(
    db: &Arc<Database>,
    account_id: &str,
    app: Option<AppHandle>,
) -> Result<Vec<GmailLabelInfo>> {
    let account = db
        .get_account(account_id)?
        .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))?;
    let provider = build_provider(&account, app).await?;
    sync_account_labels_with_provider(db, account_id, provider.as_ref()).await
}

pub async fn sync_account_labels_with_provider(
    db: &Database,
    account_id: &str,
    provider: &dyn EmailProvider,
) -> Result<Vec<GmailLabelInfo>> {
    let remote = provider.list_labels().await?;
    let now = clock::now_secs();
    let mapped: Vec<GmailLabelInfo> = remote
        .into_iter()
        .map(|l| GmailLabelInfo {
            account_id: account_id.to_string(),
            label_id: l.id,
            name: l.name,
            label_type: l.label_type,
        })
        .collect();
    db.upsert_gmail_labels(account_id, &mapped, now)?;
    Ok(mapped)
}

/// Apply or remove a Gmail user label on an email (two-way).
pub async fn apply_gmail_label(
    db: &Arc<Database>,
    account_id: &str,
    email_id: &str,
    label_name: &str,
    add: bool,
    app: Option<AppHandle>,
) -> Result<Vec<GmailLabelInfo>> {
    let email = db
        .get_email(email_id)?
        .ok_or_else(|| AppError::NotFound(format!("Email {email_id} not found")))?;
    if email.account_id != account_id {
        return Err(AppError::NotFound(format!("Email {email_id} not found")));
    }
    let account = db
        .get_account(account_id)?
        .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))?;
    let provider = build_provider(&account, app).await?;
    apply_gmail_label_with_provider(db, account_id, email_id, label_name, add, provider.as_ref()).await
}

pub async fn apply_gmail_label_with_provider(
    db: &Database,
    account_id: &str,
    email_id: &str,
    label_name: &str,
    add: bool,
    provider: &dyn EmailProvider,
) -> Result<Vec<GmailLabelInfo>> {
    let trimmed = label_name.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("Label name cannot be empty".into()));
    }
    let now = clock::now_secs();
    let mut cached = db.list_gmail_labels(account_id)?;
    let target_label = match cached.iter().find(|l| l.name.eq_ignore_ascii_case(trimmed)) {
        Some(existing) => existing.clone(),
        None => {
            let created = provider.create_label(trimmed).await?;
            let info = GmailLabelInfo {
                account_id: account_id.to_string(),
                label_id: created.id,
                name: created.name,
                label_type: created.label_type,
            };
            cached.push(info.clone());
            db.upsert_gmail_labels(account_id, &cached, now)?;
            info
        }
    };

    if add {
        provider
            .modify_message_labels(email_id, &[target_label.label_id.clone()], &[])
            .await?;
    } else {
        provider
            .modify_message_labels(email_id, &[], &[target_label.label_id.clone()])
            .await?;
    }

    let mut current: Vec<(String, String)> = db
        .get_email_gmail_labels(email_id)?
        .into_iter()
        .map(|l| (l.label_id, l.name))
        .collect();
    if add {
        if !current.iter().any(|(id, _)| id == &target_label.label_id) {
            current.push((target_label.label_id.clone(), target_label.name.clone()));
        }
    } else {
        current.retain(|(id, _)| id != &target_label.label_id);
    }
    db.set_email_gmail_labels(account_id, email_id, &current, now)?;
    db.set_email_important_and_sync_status(email_id, account_id, None, Some("synced"), None, now)?;
    db.get_email_gmail_labels(email_id)
}

/// Optional setting: "Sync recruitment categories as Gmail labels."
/// Reuses existing Gmail labels without creating duplicates, removes prior
/// recruitment-category labels on the email, and applies the new category label.
pub async fn sync_recruitment_category_label_if_enabled(
    db: &Arc<Database>,
    account_id: &str,
    email_id: &str,
    category: &str,
    app: Option<AppHandle>,
) -> Result<()> {
    let settings = super::get_settings(db)?;
    if !settings.sync_recruitment_labels_to_gmail {
        return Ok(());
    }
    let account = match db.get_account(account_id)? {
        Some(a) if a.provider == "gmail" => a,
        _ => return Ok(()),
    };
    let provider = build_provider(&account, app).await?;
    sync_recruitment_category_label_with_provider(db, account_id, email_id, category, provider.as_ref()).await
}

pub async fn sync_recruitment_category_label_with_provider(
    db: &Database,
    account_id: &str,
    email_id: &str,
    category: &str,
    provider: &dyn EmailProvider,
) -> Result<()> {
    let now = clock::now_secs();
    let labels = provider.list_labels().await?;
    let mut cached: Vec<GmailLabelInfo> = labels
        .into_iter()
        .map(|l| GmailLabelInfo {
            account_id: account_id.to_string(),
            label_id: l.id,
            name: l.name,
            label_type: l.label_type,
        })
        .collect();

    let target_name = format!("Recruitment/{category}");
    let target = match cached
        .iter()
        .find(|l| l.name.eq_ignore_ascii_case(&target_name) || l.name.eq_ignore_ascii_case(category))
    {
        Some(existing) => existing.clone(),
        None => {
            let created = provider.create_label(&target_name).await?;
            let info = GmailLabelInfo {
                account_id: account_id.to_string(),
                label_id: created.id,
                name: created.name,
                label_type: created.label_type,
            };
            cached.push(info.clone());
            info
        }
    };
    db.upsert_gmail_labels(account_id, &cached, now)?;

    let recruitment_names: Vec<String> = RecruitmentCategory::ALL
        .iter()
        .flat_map(|c| [c.as_str().to_string(), format!("Recruitment/{}", c.as_str())])
        .collect();
    let existing_email_labels = db.get_email_gmail_labels(email_id)?;
    let remove_ids: Vec<String> = existing_email_labels
        .iter()
        .filter(|l| {
            l.label_id != target.label_id
                && recruitment_names
                    .iter()
                    .any(|rn| rn.eq_ignore_ascii_case(&l.name))
        })
        .map(|l| l.label_id.clone())
        .collect();

    provider
        .modify_message_labels(email_id, &[target.label_id.clone()], &remove_ids)
        .await?;

    let mut next_labels: Vec<(String, String)> = existing_email_labels
        .into_iter()
        .filter(|l| !remove_ids.contains(&l.label_id))
        .map(|l| (l.label_id, l.name))
        .collect();
    if !next_labels.iter().any(|(id, _)| id == &target.label_id) {
        next_labels.push((target.label_id, target.name));
    }
    db.set_email_gmail_labels(account_id, email_id, &next_labels, now)?;
    Ok(())
}

/// Register Gmail Pub/Sub watch when configured in settings.
pub async fn register_gmail_watch_if_configured(
    db: &Arc<Database>,
    account_id: &str,
    app: Option<AppHandle>,
) -> Result<Option<String>> {
    let settings = super::get_settings(db)?;
    if settings.gmail_pubsub_topic.trim().is_empty() {
        return Ok(None);
    }
    let account = db
        .get_account(account_id)?
        .ok_or_else(|| AppError::NotFound(format!("Account {account_id} not found")))?;
    if account.provider != "gmail" {
        return Ok(None);
    }
    let provider = build_provider(&account, app).await?;
    provider.watch_mailbox(&settings.gmail_pubsub_topic).await
}
