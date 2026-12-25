use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use crate::db::Database;
use crate::models::error::Result;
use crate::models::recruitment::{
    ClassificationHistoryEntry, RecruitmentCategory, RecruitmentClassification,
};

impl Database {
    /// Persist or update a recruitment classification and append an audit row to
    /// `recruitment_classification_history` in one transaction.
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_recruitment_classification(
        &self,
        email_id: &str,
        account_id: &str,
        primary_category: &str,
        secondary_tags: &[String],
        confidence: f64,
        method: &str,
        reasoning: &str,
        priority: &str,
        is_manual_override: bool,
        model_version: &str,
        changed_by: &str,
        reason: &str,
        now: i64,
    ) -> Result<RecruitmentClassification> {
        let cat = RecruitmentCategory::parse(primary_category)
            .unwrap_or(RecruitmentCategory::Other)
            .as_str()
            .to_string();
        let prio = match priority {
            "urgent" | "high" | "normal" | "low" => priority,
            _ => "normal",
        };
        let secondary_json = serde_json::to_string(secondary_tags)?;

        let mut conn = self.connection();
        let tx = conn.transaction()?;

        let prev: Option<(String, i64)> = tx
            .query_row(
                "SELECT primary_category, classified_at FROM recruitment_classifications WHERE email_id = ?1",
                params![email_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;

        let classified_at = prev.as_ref().map(|(_, ts)| *ts).unwrap_or(now);
        let prev_cat = prev.map(|(c, _)| c);

        tx.execute(
            "INSERT INTO recruitment_classifications (
                email_id, account_id, primary_category, secondary_tags_json,
                confidence, method, reasoning, priority, is_manual_override,
                model_version, classified_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(email_id) DO UPDATE SET
                primary_category = excluded.primary_category,
                secondary_tags_json = excluded.secondary_tags_json,
                confidence = excluded.confidence,
                method = excluded.method,
                reasoning = excluded.reasoning,
                priority = excluded.priority,
                is_manual_override = excluded.is_manual_override,
                model_version = excluded.model_version,
                updated_at = excluded.updated_at",
            params![
                email_id,
                account_id,
                cat,
                secondary_json,
                confidence.clamp(0.0, 1.0),
                method,
                reasoning,
                prio,
                if is_manual_override { 1 } else { 0 },
                model_version,
                classified_at,
                now,
            ],
        )?;

        if prev_cat.as_deref() != Some(cat.as_str()) || is_manual_override {
            tx.execute(
                "INSERT INTO recruitment_classification_history (
                    id, email_id, previous_category, new_category, confidence,
                    method, changed_by, reason, created_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    Uuid::new_v4().to_string(),
                    email_id,
                    prev_cat,
                    cat,
                    confidence.clamp(0.0, 1.0),
                    method,
                    changed_by,
                    reason,
                    now,
                ],
            )?;
        }

        // Keep candidate_applications.latest_category in sync when this email is the latest.
        tx.execute(
            "UPDATE candidate_applications
             SET latest_category = ?1, updated_at = ?2
             WHERE latest_email_id = ?3",
            params![cat, now, email_id],
        )?;

        tx.commit()?;

        Ok(RecruitmentClassification {
            email_id: email_id.to_string(),
            account_id: account_id.to_string(),
            primary_category: cat,
            secondary_tags: secondary_tags.to_vec(),
            confidence: confidence.clamp(0.0, 1.0),
            method: method.to_string(),
            reasoning: reasoning.to_string(),
            priority: prio.to_string(),
            is_manual_override,
            model_version: model_version.to_string(),
            classified_at,
            updated_at: now,
        })
    }

    pub fn get_recruitment_classification(&self, email_id: &str) -> Result<Option<RecruitmentClassification>> {
        let conn = self.reader();
        let row = conn
            .query_row(
                "SELECT email_id, account_id, primary_category, secondary_tags_json,
                        confidence, method, reasoning, priority, is_manual_override,
                        model_version, classified_at, updated_at
                 FROM recruitment_classifications
                 WHERE email_id = ?1",
                params![email_id],
                |r| {
                    let tags_json: String = r.get(3)?;
                    let secondary_tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
                    Ok(RecruitmentClassification {
                        email_id: r.get(0)?,
                        account_id: r.get(1)?,
                        primary_category: r.get(2)?,
                        secondary_tags,
                        confidence: r.get(4)?,
                        method: r.get(5)?,
                        reasoning: r.get(6)?,
                        priority: r.get(7)?,
                        is_manual_override: r.get::<_, i64>(8)? != 0,
                        model_version: r.get(9)?,
                        classified_at: r.get(10)?,
                        updated_at: r.get(11)?,
                    })
                },
            )
            .optional()?;
        Ok(row)
    }

    pub fn get_recruitment_classification_history(&self, email_id: &str) -> Result<Vec<ClassificationHistoryEntry>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT id, email_id, previous_category, new_category, confidence,
                    method, changed_by, reason, created_at
             FROM recruitment_classification_history
             WHERE email_id = ?1
             ORDER BY created_at DESC",
        )?;
        let rows = stmt
            .query_map(params![email_id], |r| {
                Ok(ClassificationHistoryEntry {
                    id: r.get(0)?,
                    email_id: r.get(1)?,
                    previous_category: r.get(2)?,
                    new_category: r.get(3)?,
                    confidence: r.get(4)?,
                    method: r.get(5)?,
                    changed_by: r.get(6)?,
                    reason: r.get(7)?,
                    created_at: r.get(8)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Record a manual category correction as reusable learned feedback for future emails.
    pub fn record_recruitment_correction_feedback(
        &self,
        sender_email: &str,
        sender_domain: &str,
        subject_pattern: &str,
        corrected_category: &str,
        keywords: &[String],
        now: i64,
    ) -> Result<()> {
        let sender_lc = sender_email.trim().to_ascii_lowercase();
        let domain_lc = sender_domain.trim().to_ascii_lowercase();
        let subj_lc = subject_pattern.trim().to_ascii_lowercase();
        let kw_json = serde_json::to_string(keywords)?;

        let conn = self.connection();
        let existing_id: Option<String> = conn
            .query_row(
                "SELECT id FROM recruitment_correction_feedback
                 WHERE sender_email = ?1 AND subject_pattern = ?2 AND corrected_category = ?3
                 LIMIT 1",
                params![sender_lc, subj_lc, corrected_category],
                |r| r.get(0),
            )
            .optional()?;

        if let Some(id) = existing_id {
            conn.execute(
                "UPDATE recruitment_correction_feedback
                 SET hit_count = hit_count + 1, keywords_json = ?1, updated_at = ?2
                 WHERE id = ?3",
                params![kw_json, now, id],
            )?;
        } else {
            conn.execute(
                "INSERT INTO recruitment_correction_feedback (
                    id, sender_email, sender_domain, subject_pattern,
                    corrected_category, keywords_json, hit_count, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?8)",
                params![
                    Uuid::new_v4().to_string(),
                    sender_lc,
                    domain_lc,
                    subj_lc,
                    corrected_category,
                    kw_json,
                    now,
                    now,
                ],
            )?;
        }
        Ok(())
    }

    /// Fetch learned feedback rules ordered by hit count & recency.
    pub fn list_recruitment_correction_feedback(&self, limit: i32) -> Result<Vec<(String, String, String, String, Vec<String>, i64)>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT sender_email, sender_domain, subject_pattern, corrected_category, keywords_json, hit_count
             FROM recruitment_correction_feedback
             ORDER BY hit_count DESC, updated_at DESC
             LIMIT ?1",
        )?;
        let rows = stmt
            .query_map(params![limit], |r| {
                let kw_json: String = r.get(4)?;
                let kws: Vec<String> = serde_json::from_str(&kw_json).unwrap_or_default();
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, kws, r.get(5)?))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Email IDs in `account_id` (excluding spam/trash/deleted) without a recruitment classification.
    pub fn list_unclassified_recruitment_email_ids(&self, account_id: &str, limit: i32) -> Result<Vec<String>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT e.id
             FROM emails e
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             WHERE e.account_id = ?1
               AND e.is_deleted = 0
               AND e.mailbox NOT IN ('spam', 'trash')
               AND rc.email_id IS NULL
             ORDER BY e.timestamp DESC
             LIMIT ?2",
        )?;
        let ids = stmt
            .query_map(params![account_id, limit], |r| r.get(0))?
            .collect::<std::result::Result<Vec<String>, _>>()?;
        Ok(ids)
    }

    /// All live email IDs for reclassification (optionally skipping manual overrides).
    pub fn list_recruitment_email_ids_for_reclassify(
        &self,
        account_id: Option<&str>,
        preserve_manual: bool,
        limit: i32,
    ) -> Result<Vec<(String, String)>> {
        let conn = self.reader();
        let mut sql = String::from(
            "SELECT e.id, e.account_id
             FROM emails e
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             WHERE e.is_deleted = 0
               AND e.mailbox NOT IN ('spam', 'trash')",
        );
        if account_id.is_some() {
            sql.push_str(" AND e.account_id = ?1");
        }
        if preserve_manual {
            sql.push_str(" AND COALESCE(rc.is_manual_override, 0) = 0");
        }
        sql.push_str(" ORDER BY e.timestamp DESC LIMIT ");
        sql.push_str(if account_id.is_some() { "?2" } else { "?1" });

        let mut stmt = conn.prepare(&sql)?;
        let rows = if let Some(aid) = account_id {
            stmt.query_map(params![aid, limit], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect::<std::result::Result<Vec<_>, _>>()?
        } else {
            stmt.query_map(params![limit], |r| Ok((r.get(0)?, r.get(1)?)))?
                .collect::<std::result::Result<Vec<_>, _>>()?
        };
        Ok(rows)
    }
}
