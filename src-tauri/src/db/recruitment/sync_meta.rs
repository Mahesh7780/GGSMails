use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use crate::db::Database;
use crate::models::error::Result;
use crate::models::recruitment::{AccountHealthSummary, AuditLogEntry, GmailLabelInfo, SyncLogEntry};

impl Database {
    pub fn upsert_gmail_labels(&self, account_id: &str, labels: &[GmailLabelInfo], now: i64) -> Result<()> {
        let mut conn = self.connection();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM gmail_labels WHERE account_id = ?1", params![account_id])?;
        for label in labels {
            tx.execute(
                "INSERT INTO gmail_labels (account_id, label_id, name, label_type, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![account_id, label.label_id, label.name, label.label_type, now],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn list_gmail_labels(&self, account_id: &str) -> Result<Vec<GmailLabelInfo>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT account_id, label_id, name, label_type
             FROM gmail_labels
             WHERE account_id = ?1
             ORDER BY label_type ASC, name COLLATE NOCASE ASC",
        )?;
        let rows = stmt
            .query_map(params![account_id], |r| {
                Ok(GmailLabelInfo {
                    account_id: r.get(0)?,
                    label_id: r.get(1)?,
                    name: r.get(2)?,
                    label_type: r.get(3)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn set_email_gmail_labels(
        &self,
        account_id: &str,
        email_id: &str,
        labels: &[(String, String)],
        now: i64,
    ) -> Result<()> {
        let mut conn = self.connection();
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM email_gmail_labels WHERE email_id = ?1",
            params![email_id],
        )?;
        for (label_id, label_name) in labels {
            tx.execute(
                "INSERT INTO email_gmail_labels (email_id, account_id, label_id, label_name, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![email_id, account_id, label_id, label_name, now],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn get_email_gmail_labels(&self, email_id: &str) -> Result<Vec<GmailLabelInfo>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT account_id, label_id, label_name, 'user'
             FROM email_gmail_labels
             WHERE email_id = ?1
             ORDER BY label_name COLLATE NOCASE ASC",
        )?;
        let rows = stmt
            .query_map(params![email_id], |r| {
                Ok(GmailLabelInfo {
                    account_id: r.get(0)?,
                    label_id: r.get(1)?,
                    name: r.get(2)?,
                    label_type: r.get(3)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn set_email_important_and_sync_status(
        &self,
        email_id: &str,
        account_id: &str,
        is_important: Option<bool>,
        sync_status: Option<&str>,
        last_sync_error: Option<&str>,
        now: i64,
    ) -> Result<()> {
        let conn = self.connection();
        let existing: Option<(i64, String)> = conn
            .query_row(
                "SELECT is_important, sync_status FROM email_flags WHERE email_id = ?1",
                params![email_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        let imp = is_important
            .map(|b| if b { 1 } else { 0 })
            .unwrap_or_else(|| existing.as_ref().map(|(i, _)| *i).unwrap_or(0));
        let status = sync_status
            .map(str::to_string)
            .unwrap_or_else(|| existing.map(|(_, s)| s).unwrap_or_else(|| "synced".to_string()));
        conn.execute(
            "INSERT INTO email_flags (email_id, account_id, is_important, sync_status, last_sync_error, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(email_id) DO UPDATE SET
                is_important = excluded.is_important,
                sync_status = excluded.sync_status,
                last_sync_error = excluded.last_sync_error,
                updated_at = excluded.updated_at",
            params![email_id, account_id, imp, status, last_sync_error, now],
        )?;
        Ok(())
    }

    pub fn get_email_flags(&self, email_id: &str) -> Result<(bool, String, Option<String>)> {
        let conn = self.reader();
        let row = conn
            .query_row(
                "SELECT is_important, sync_status, last_sync_error FROM email_flags WHERE email_id = ?1",
                params![email_id],
                |r| Ok((r.get::<_, i64>(0)? != 0, r.get(1)?, r.get(2)?)),
            )
            .optional()?;
        Ok(row.unwrap_or((false, "synced".to_string(), None)))
    }

    pub fn enqueue_sync_action(
        &self,
        account_id: &str,
        email_id: Option<&str>,
        action_type: &str,
        payload_json: &str,
        sync_status: &str,
        error_message: Option<&str>,
        now: i64,
    ) -> Result<String> {
        let id = Uuid::new_v4().to_string();
        let conn = self.connection();
        conn.execute(
            "INSERT INTO email_sync_actions (
                id, account_id, email_id, action_type, payload_json,
                sync_status, error_message, retry_count, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)",
            params![
                id,
                account_id,
                email_id,
                action_type,
                payload_json,
                sync_status,
                error_message,
                now,
                now,
            ],
        )?;
        Ok(id)
    }

    pub fn start_sync_log(&self, account_id: &str, now: i64) -> Result<String> {
        let id = Uuid::new_v4().to_string();
        let conn = self.connection();
        conn.execute(
            "INSERT INTO sync_logs (id, account_id, status, emails_synced, emails_classified, candidates_updated, started_at)
             VALUES (?1, ?2, 'syncing', 0, 0, 0, ?3)",
            params![id, account_id, now],
        )?;
        Ok(id)
    }

    pub fn finish_sync_log(
        &self,
        log_id: &str,
        status: &str,
        emails_synced: i64,
        emails_classified: i64,
        candidates_updated: i64,
        error_message: Option<&str>,
        now: i64,
    ) -> Result<()> {
        let conn = self.connection();
        conn.execute(
            "UPDATE sync_logs
             SET status = ?1,
                 emails_synced = ?2,
                 emails_classified = ?3,
                 candidates_updated = ?4,
                 error_message = ?5,
                 finished_at = ?6
             WHERE id = ?7",
            params![
                status,
                emails_synced,
                emails_classified,
                candidates_updated,
                error_message,
                now,
                log_id,
            ],
        )?;
        Ok(())
    }

    pub fn list_sync_logs(&self, account_id: Option<&str>, limit: i32) -> Result<Vec<SyncLogEntry>> {
        let conn = self.reader();
        let rows = if let Some(aid) = account_id {
            let mut stmt = conn.prepare(
                "SELECT id, account_id, status, emails_synced, emails_classified,
                        candidates_updated, error_message, started_at, finished_at
                 FROM sync_logs
                 WHERE account_id = ?1
                 ORDER BY started_at DESC
                 LIMIT ?2",
            )?;
            let out = stmt
                .query_map(params![aid, limit], |r| {
                    Ok(SyncLogEntry {
                        id: r.get(0)?,
                        account_id: r.get(1)?,
                        status: r.get(2)?,
                        emails_synced: r.get(3)?,
                        emails_classified: r.get(4)?,
                        candidates_updated: r.get(5)?,
                        error_message: r.get(6)?,
                        started_at: r.get(7)?,
                        finished_at: r.get(8)?,
                    })
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            out
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, account_id, status, emails_synced, emails_classified,
                        candidates_updated, error_message, started_at, finished_at
                 FROM sync_logs
                 ORDER BY started_at DESC
                 LIMIT ?1",
            )?;
            let out = stmt
                .query_map(params![limit], |r| {
                    Ok(SyncLogEntry {
                        id: r.get(0)?,
                        account_id: r.get(1)?,
                        status: r.get(2)?,
                        emails_synced: r.get(3)?,
                        emails_classified: r.get(4)?,
                        candidates_updated: r.get(5)?,
                        error_message: r.get(6)?,
                        started_at: r.get(7)?,
                        finished_at: r.get(8)?,
                    })
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            out
        };
        Ok(rows)
    }

    pub fn list_account_health_summaries(&self) -> Result<Vec<AccountHealthSummary>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT a.id, a.email, a.name, a.provider, a.enabled,
                    COALESCE(ss.status, 'idle'), ss.last_sync_at, ss.error,
                    (SELECT COUNT(*) FROM emails e WHERE e.account_id = a.id AND e.is_deleted = 0 AND e.mailbox NOT IN ('spam', 'trash')),
                    (SELECT COUNT(*) FROM emails e WHERE e.account_id = a.id AND e.is_deleted = 0 AND e.is_read = 0 AND e.mailbox NOT IN ('spam', 'trash')),
                    (SELECT COUNT(DISTINCT cel.candidate_id) FROM candidate_email_links cel WHERE cel.account_id = a.id),
                    (SELECT COUNT(*) FROM email_sync_actions esa WHERE esa.account_id = a.id AND esa.sync_status IN ('pending', 'failed', 'reauth_required'))
             FROM accounts a
             LEFT JOIN sync_state ss ON ss.account_id = a.id
             ORDER BY a.sort_order ASC, a.created_at ASC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                let sync_status: String = r.get(5)?;
                let last_error: Option<String> = r.get(7)?;
                let connection_status = derive_connection_status(&sync_status, last_error.as_deref());
                let ui_sync_status = match sync_status.as_str() {
                    "syncing" => "syncing",
                    "error" if connection_status == "reauth_required" => "reauth_required",
                    "error" => "failed",
                    _ => "synced",
                }
                .to_string();
                Ok(AccountHealthSummary {
                    account_id: r.get(0)?,
                    email: r.get(1)?,
                    name: r.get(2)?,
                    provider: r.get(3)?,
                    enabled: r.get::<_, i64>(4)? != 0,
                    connection_status,
                    sync_status: ui_sync_status,
                    last_sync_at: r.get(6)?,
                    last_error,
                    total_emails: r.get(8)?,
                    unread_emails: r.get(9)?,
                    candidate_count: r.get(10)?,
                    pending_sync_actions: r.get(11)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn insert_audit_log(
        &self,
        account_id: Option<&str>,
        actor: &str,
        action: &str,
        target_type: &str,
        target_id: &str,
        details_json: &str,
        now: i64,
    ) -> Result<()> {
        let conn = self.connection();
        conn.execute(
            "INSERT INTO audit_logs (id, account_id, actor, action, target_type, target_id, details_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                Uuid::new_v4().to_string(),
                account_id,
                actor,
                action,
                target_type,
                target_id,
                details_json,
                now,
            ],
        )?;
        Ok(())
    }

    pub fn list_audit_logs(&self, limit: i32) -> Result<Vec<AuditLogEntry>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT id, account_id, actor, action, target_type, target_id, details_json, created_at
             FROM audit_logs
             ORDER BY created_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt
            .query_map(params![limit], |r| {
                Ok(AuditLogEntry {
                    id: r.get(0)?,
                    account_id: r.get(1)?,
                    actor: r.get(2)?,
                    action: r.get(3)?,
                    target_type: r.get(4)?,
                    target_id: r.get(5)?,
                    details_json: r.get(6)?,
                    created_at: r.get(7)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

fn derive_connection_status(sync_status: &str, last_error: Option<&str>) -> String {
    if let Some(err) = last_error {
        let lc = err.to_ascii_lowercase();
        if lc.contains("re-authenticate")
            || lc.contains("reauthenticate")
            || lc.contains("sign in again")
            || lc.contains("expired")
            || lc.contains("invalid_grant")
            || lc.contains("401")
        {
            return "reauth_required".to_string();
        }
        if sync_status == "error" {
            return "error".to_string();
        }
    }
    if sync_status == "syncing" {
        "syncing".to_string()
    } else if sync_status == "error" {
        "error".to_string()
    } else {
        "connected".to_string()
    }
}
