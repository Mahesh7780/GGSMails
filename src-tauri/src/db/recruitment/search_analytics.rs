use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

use crate::db::Database;
use crate::models::error::{AppError, Result};
use crate::models::recruitment::{
    AccountVolumeStat, CategoryEmailPreview, CategorySummaryCard, EmailNote, EmailRecruitmentDetail,
    NameCountStat, RecentRecruitmentActivity, RecruitmentAnalytics, RecruitmentCategory,
    RecruitmentEmailItem, RecruitmentSearchPage, RecruitmentSearchQuery,
    RecruitmentSearchSuggestion, TimeBucketStat,
};

impl Database {
    /// Dynamic category summary cards computed from stored email records.
    pub fn get_recruitment_category_cards(&self, account_id: Option<&str>) -> Result<Vec<CategorySummaryCard>> {
        let conn = self.reader();
        let mut cards = Vec::with_capacity(RecruitmentCategory::ALL.len());

        for cat in RecruitmentCategory::ALL {
            let cat_str = cat.as_str();
            let (email_count, candidate_count, unread_count): (i64, i64, i64) = if let Some(aid) = account_id {
                conn.query_row(
                    "SELECT COUNT(DISTINCT e.id),
                            COUNT(DISTINCT cel.candidate_id),
                            COUNT(DISTINCT CASE WHEN e.is_read = 0 THEN e.id END)
                     FROM emails e
                     LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
                     LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
                     WHERE e.account_id = ?1
                       AND e.is_deleted = 0
                       AND e.mailbox NOT IN ('spam', 'trash')
                       AND COALESCE(rc.primary_category, 'Other') = ?2",
                    params![aid, cat_str],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?
            } else {
                conn.query_row(
                    "SELECT COUNT(DISTINCT e.id),
                            COUNT(DISTINCT cel.candidate_id),
                            COUNT(DISTINCT CASE WHEN e.is_read = 0 THEN e.id END)
                     FROM emails e
                     LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
                     LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
                     WHERE e.is_deleted = 0
                       AND e.mailbox NOT IN ('spam', 'trash')
                       AND COALESCE(rc.primary_category, 'Other') = ?1",
                    params![cat_str],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )?
            };

            let preview_sql = if account_id.is_some() {
                "SELECT e.id, e.account_id, COALESCE(a.email, ''), e.subject, e.sender_email,
                        c.id, c.full_name, COALESCE(NULLIF(ca.company_name, ''), c.current_company_name),
                        e.timestamp, e.is_read, COALESCE(rc.confidence, 0.0)
                 FROM emails e
                 LEFT JOIN accounts a ON a.id = e.account_id
                 LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
                 LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
                 LEFT JOIN candidates c ON c.id = cel.candidate_id
                 LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
                 WHERE e.account_id = ?1
                   AND e.is_deleted = 0
                   AND e.mailbox NOT IN ('spam', 'trash')
                   AND COALESCE(rc.primary_category, 'Other') = ?2
                 GROUP BY e.id
                 ORDER BY e.timestamp DESC
                 LIMIT 5"
            } else {
                "SELECT e.id, e.account_id, COALESCE(a.email, ''), e.subject, e.sender_email,
                        c.id, c.full_name, COALESCE(NULLIF(ca.company_name, ''), c.current_company_name),
                        e.timestamp, e.is_read, COALESCE(rc.confidence, 0.0)
                 FROM emails e
                 LEFT JOIN accounts a ON a.id = e.account_id
                 LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
                 LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
                 LEFT JOIN candidates c ON c.id = cel.candidate_id
                 LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
                 WHERE e.is_deleted = 0
                   AND e.mailbox NOT IN ('spam', 'trash')
                   AND COALESCE(rc.primary_category, 'Other') = ?1
                 GROUP BY e.id
                 ORDER BY e.timestamp DESC
                 LIMIT 5"
            };
            let mut stmt = conn.prepare(preview_sql)?;
            let map_preview = |r: &rusqlite::Row<'_>| -> rusqlite::Result<CategoryEmailPreview> {
                Ok(CategoryEmailPreview {
                    email_id: r.get(0)?,
                    account_id: r.get(1)?,
                    account_email: r.get(2)?,
                    subject: r.get(3)?,
                    sender_email: r.get(4)?,
                    candidate_id: r.get(5)?,
                    candidate_name: r.get(6)?,
                    company_name: r.get(7)?,
                    timestamp: r.get(8)?,
                    is_read: r.get::<_, i64>(9)? != 0,
                    confidence: r.get(10)?,
                })
            };
            let latest_emails = if let Some(aid) = account_id {
                stmt.query_map(params![aid, cat_str], map_preview)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            } else {
                stmt.query_map(params![cat_str], map_preview)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            };

            cards.push(CategorySummaryCard {
                category: cat_str.to_string(),
                color_token: cat.color_token().to_string(),
                email_count,
                candidate_count,
                unread_count,
                latest_emails,
            });
        }

        Ok(cards)
    }

    /// Global recruitment search across candidate, company, role, job ID, subject, body (FTS5),
    /// category, sender, recipient, account, date range, read state, priority, attachments, and confidence.
    pub fn search_recruitment_emails(&self, q: &RecruitmentSearchQuery) -> Result<RecruitmentSearchPage> {
        let conn = self.reader();
        let mut conditions = vec![
            "e.is_deleted = 0".to_string(),
            "e.mailbox NOT IN ('spam', 'trash')".to_string(),
        ];
        let mut binds: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        let mut idx = 1usize;

        if let Some(aid) = q.account_id.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("e.account_id = ?{idx}"));
            binds.push(Box::new(aid.trim().to_string()));
            idx += 1;
        }
        if let Some(cat) = q.category.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("COALESCE(rc.primary_category, 'Other') = ?{idx}"));
            binds.push(Box::new(cat.trim().to_string()));
            idx += 1;
        }
        if let Some(cats) = q.categories.as_ref() {
            let trimmed: Vec<String> = cats
                .iter()
                .map(|c| c.trim().to_string())
                .filter(|c| !c.is_empty())
                .collect();
            if !trimmed.is_empty() {
                let mut placeholders = Vec::with_capacity(trimmed.len());
                for c in trimmed {
                    placeholders.push(format!("?{idx}"));
                    binds.push(Box::new(c));
                    idx += 1;
                }
                conditions.push(format!(
                    "COALESCE(rc.primary_category, 'Other') IN ({})",
                    placeholders.join(", ")
                ));
            }
        }
        if let Some(company) = q.company.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!(
                "(lower(COALESCE(NULLIF(ca.company_name, ''), c.current_company_name, '')) LIKE lower(?{idx})
                  OR lower(e.sender_domain) LIKE lower(?{idx}))"
            ));
            binds.push(Box::new(format!("%{}%", company.trim())));
            idx += 1;
        }
        if let Some(cand_id) = q.candidate_id.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("cel.candidate_id = ?{idx}"));
            binds.push(Box::new(cand_id.trim().to_string()));
            idx += 1;
        }
        if let Some(role) = q.job_role.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("lower(COALESCE(ca.job_role, '')) LIKE lower(?{idx})"));
            binds.push(Box::new(format!("%{}%", role.trim())));
            idx += 1;
        }
        if let Some(jid) = q.job_id.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("lower(COALESCE(ca.job_id, '')) LIKE lower(?{idx})"));
            binds.push(Box::new(format!("%{}%", jid.trim())));
            idx += 1;
        }
        if let Some(stage) = q
            .recruitment_stage
            .as_deref()
            .or(q.candidate_status.as_deref())
            .filter(|s| !s.trim().is_empty())
        {
            conditions.push(format!("COALESCE(ca.status, '') = ?{idx}"));
            binds.push(Box::new(stage.trim().to_string()));
            idx += 1;
        }
        if let Some(rs) = q.read_state.as_deref() {
            match rs {
                "unread" => conditions.push("e.is_read = 0".to_string()),
                "read" => conditions.push("e.is_read = 1".to_string()),
                _ => {}
            }
        }
        if let Some(prio) = q.priority.as_deref().filter(|s| !s.trim().is_empty()) {
            conditions.push(format!("COALESCE(rc.priority, 'normal') = ?{idx}"));
            binds.push(Box::new(prio.trim().to_ascii_lowercase()));
            idx += 1;
        }
        if let Some(has_att) = q.has_attachment {
            if has_att {
                conditions.push("EXISTS(SELECT 1 FROM email_attachment_meta m WHERE m.email_id = e.id)".to_string());
            } else {
                conditions.push("NOT EXISTS(SELECT 1 FROM email_attachment_meta m WHERE m.email_id = e.id)".to_string());
            }
        }
        if let Some(min_conf) = q.min_confidence {
            conditions.push(format!("COALESCE(rc.confidence, 0.0) >= ?{idx}"));
            binds.push(Box::new(min_conf));
            idx += 1;
        }
        if let Some(from_ts) = q.date_from {
            conditions.push(format!("e.timestamp >= ?{idx}"));
            binds.push(Box::new(from_ts));
            idx += 1;
        }
        if let Some(to_ts) = q.date_to {
            conditions.push(format!("e.timestamp <= ?{idx}"));
            binds.push(Box::new(to_ts));
            idx += 1;
        }
        if let Some(sender) = q.sender.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            conditions.push(format!(
                "(lower(e.sender) LIKE lower(?{idx}) OR lower(e.sender_email) LIKE lower(?{idx}))"
            ));
            binds.push(Box::new(format!("%{sender}%")));
            idx += 1;
        }
        if let Some(recipient) = q.recipient.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            conditions.push(format!(
                "(lower(e.recipients_json) LIKE lower(?{idx}) OR lower(e.cc_json) LIKE lower(?{idx}))"
            ));
            binds.push(Box::new(format!("%{recipient}%")));
            idx += 1;
        }
        if let Some(subj) = q.subject.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            conditions.push(format!("lower(e.subject) LIKE lower(?{idx})"));
            binds.push(Box::new(format!("%{subj}%")));
            idx += 1;
        }
        if let Some(true) = q.starred_only {
            conditions.push("e.is_starred = 1".to_string());
        }
        if let Some(text) = q.query.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let like = format!("%{text}%");
            let fts_terms: Vec<String> = text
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
                    "(e.subject LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender_email LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender_domain LIKE ?{p_like} COLLATE NOCASE
                      OR e.recipients_json LIKE ?{p_like} COLLATE NOCASE
                      OR e.snippet LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(c.full_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(c.normalized_email, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(NULLIF(ca.company_name, ''), c.current_company_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_role, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_id, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(rc.primary_category, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(a.email, '') LIKE ?{p_like} COLLATE NOCASE
                      OR e.id IN (SELECT email_id FROM emails_fts WHERE emails_fts MATCH ?{p_fts}))"
                ));
            } else {
                conditions.push(format!(
                    "(e.subject LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender_email LIKE ?{p_like} COLLATE NOCASE
                      OR e.sender_domain LIKE ?{p_like} COLLATE NOCASE
                      OR e.snippet LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(c.full_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(NULLIF(ca.company_name, ''), c.current_company_name, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_role, '') LIKE ?{p_like} COLLATE NOCASE
                      OR COALESCE(ca.job_id, '') LIKE ?{p_like} COLLATE NOCASE)"
                ));
            }
        }

        let where_clause = conditions.join(" AND ");
        let count_sql = format!(
            "SELECT COUNT(DISTINCT e.id)
             FROM emails e
             LEFT JOIN accounts a ON a.id = e.account_id
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
             LEFT JOIN candidates c ON c.id = cel.candidate_id
             LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
             WHERE {where_clause}"
        );
        let refs: Vec<&dyn rusqlite::ToSql> = binds.iter().map(|b| b.as_ref()).collect();
        let total: i64 = conn.query_row(&count_sql, refs.as_slice(), |r| r.get(0))?;

        let limit = q.limit.unwrap_or(50).clamp(1, 200);
        let offset = q.offset.unwrap_or(0).max(0);
        let lim_idx = idx;
        let off_idx = idx + 1;
        binds.push(Box::new(limit));
        binds.push(Box::new(offset));
        let all_refs: Vec<&dyn rusqlite::ToSql> = binds.iter().map(|b| b.as_ref()).collect();

        let sql = format!(
            "SELECT e.id, e.thread_id, e.account_id, COALESCE(a.email, ''),
                    e.subject, e.sender, e.sender_email, e.recipients_json, e.cc_json,
                    e.snippet, e.timestamp, e.is_read, e.is_starred,
                    COALESCE(ef.is_important, 0), e.mailbox,
                    EXISTS(SELECT 1 FROM email_attachment_meta m WHERE m.email_id = e.id),
                    COALESCE(rc.primary_category, 'Other'),
                    COALESCE(rc.secondary_tags_json, '[]'),
                    COALESCE(rc.confidence, 0.0),
                    COALESCE(rc.priority, 'normal'),
                    COALESCE(ef.sync_status, 'synced'),
                    cel.candidate_id, c.full_name, cel.application_id,
                    COALESCE(NULLIF(ca.company_name, ''), c.current_company_name),
                    ca.job_role, ca.job_id, ca.status,
                    COALESCE((SELECT GROUP_CONCAT(egl.label_name, '||') FROM email_gmail_labels egl WHERE egl.email_id = e.id), '')
             FROM emails e
             LEFT JOIN accounts a ON a.id = e.account_id
             LEFT JOIN email_flags ef ON ef.email_id = e.id
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
             LEFT JOIN candidates c ON c.id = cel.candidate_id
             LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
             WHERE {where_clause}
             GROUP BY e.id
             ORDER BY e.timestamp DESC, e.id DESC
             LIMIT ?{lim_idx} OFFSET ?{off_idx}"
        );
        let mut stmt = conn.prepare(&sql)?;
        let items = stmt
            .query_map(all_refs.as_slice(), |r| {
                let recips_json: String = r.get(7)?;
                let cc_json: String = r.get(8)?;
                let sec_json: String = r.get(17)?;
                let labels_raw: String = r.get(28)?;
                let gmail_labels = if labels_raw.is_empty() {
                    Vec::new()
                } else {
                    labels_raw.split("||").map(str::to_string).collect()
                };
                Ok(RecruitmentEmailItem {
                    email_id: r.get(0)?,
                    thread_id: r.get(1)?,
                    account_id: r.get(2)?,
                    account_email: r.get(3)?,
                    subject: r.get(4)?,
                    sender: r.get(5)?,
                    sender_email: r.get(6)?,
                    recipients: serde_json::from_str(&recips_json).unwrap_or_default(),
                    cc: serde_json::from_str(&cc_json).unwrap_or_default(),
                    snippet: r.get(9)?,
                    timestamp: r.get(10)?,
                    is_read: r.get::<_, i64>(11)? != 0,
                    is_starred: r.get::<_, i64>(12)? != 0,
                    is_important: r.get::<_, i64>(13)? != 0,
                    mailbox: r.get(14)?,
                    has_attachments: r.get::<_, i64>(15)? != 0,
                    primary_category: r.get(16)?,
                    secondary_tags: serde_json::from_str(&sec_json).unwrap_or_default(),
                    confidence: r.get(18)?,
                    priority: r.get(19)?,
                    sync_status: r.get(20)?,
                    candidate_id: r.get(21)?,
                    candidate_name: r.get(22)?,
                    application_id: r.get(23)?,
                    company_name: r.get(24)?,
                    job_role: r.get(25)?,
                    job_id: r.get(26)?,
                    candidate_status: r.get(27)?,
                    gmail_labels,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let has_more = (offset as i64) + (items.len() as i64) < total;
        Ok(RecruitmentSearchPage { items, total, has_more })
    }

    pub fn get_recruitment_analytics(&self, account_id: Option<&str>) -> Result<RecruitmentAnalytics> {
        let conn = self.reader();
        let total_emails: i64 = if let Some(aid) = account_id {
            conn.query_row(
                "SELECT COUNT(*) FROM emails WHERE account_id = ?1 AND is_deleted = 0 AND mailbox NOT IN ('spam', 'trash')",
                params![aid],
                |r| r.get(0),
            )?
        } else {
            conn.query_row(
                "SELECT COUNT(*) FROM emails WHERE is_deleted = 0 AND mailbox NOT IN ('spam', 'trash')",
                [],
                |r| r.get(0),
            )?
        };

        let total_candidates: i64 = if let Some(aid) = account_id {
            conn.query_row(
                "SELECT COUNT(DISTINCT cel.candidate_id)
                 FROM candidate_email_links cel
                 JOIN candidates c ON c.id = cel.candidate_id
                 WHERE cel.account_id = ?1 AND c.merged_into_candidate_id IS NULL",
                params![aid],
                |r| r.get(0),
            )?
        } else {
            conn.query_row(
                "SELECT COUNT(*) FROM candidates WHERE merged_into_candidate_id IS NULL",
                [],
                |r| r.get(0),
            )?
        };

        let total_applications: i64 = if let Some(aid) = account_id {
            conn.query_row(
                "SELECT COUNT(*) FROM candidate_applications WHERE account_id = ?1",
                params![aid],
                |r| r.get(0),
            )?
        } else {
            conn.query_row("SELECT COUNT(*) FROM candidate_applications", [], |r| r.get(0))?
        };

        let pending_assessments: i64 = conn.query_row(
            "SELECT COUNT(*) FROM candidate_applications WHERE status = 'Assessment Pending'",
            [],
            |r| r.get(0),
        )?;
        let upcoming_interviews: i64 = conn.query_row(
            "SELECT COUNT(*) FROM candidate_applications WHERE status = 'Interview Scheduled'",
            [],
            |r| r.get(0),
        )?;
        let pending_bgv: i64 = conn.query_row(
            "SELECT COUNT(*) FROM candidate_applications WHERE status = 'BGV Pending'",
            [],
            |r| r.get(0),
        )?;

        let by_category = self.get_recruitment_category_cards(account_id)?;

        let mut stage_stmt = conn.prepare(
            "SELECT status, COUNT(*) FROM candidate_applications GROUP BY status ORDER BY COUNT(*) DESC",
        )?;
        let by_stage = stage_stmt
            .query_map([], |r| Ok(NameCountStat { name: r.get(0)?, count: r.get(1)? }))?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut acc_stmt = conn.prepare(
            "SELECT a.id, a.email,
                    COUNT(DISTINCT CASE WHEN e.is_deleted = 0 AND e.mailbox NOT IN ('spam', 'trash') THEN e.id END),
                    COUNT(DISTINCT CASE WHEN e.is_deleted = 0 AND e.is_read = 0 AND e.mailbox NOT IN ('spam', 'trash') THEN e.id END),
                    COUNT(DISTINCT cel.candidate_id)
             FROM accounts a
             LEFT JOIN emails e ON e.account_id = a.id
             LEFT JOIN candidate_email_links cel ON cel.account_id = a.id
             GROUP BY a.id, a.email
             ORDER BY a.sort_order ASC",
        )?;
        let by_account = acc_stmt
            .query_map([], |r| {
                Ok(AccountVolumeStat {
                    account_id: r.get(0)?,
                    account_email: r.get(1)?,
                    email_count: r.get(2)?,
                    unread_count: r.get(3)?,
                    candidate_count: r.get(4)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut comp_stmt = conn.prepare(
            "SELECT COALESCE(NULLIF(company_name, ''), 'Unspecified') AS comp, COUNT(DISTINCT candidate_id)
             FROM candidate_applications
             GROUP BY comp
             ORDER BY COUNT(DISTINCT candidate_id) DESC
             LIMIT 20",
        )?;
        let by_company = comp_stmt
            .query_map([], |r| Ok(NameCountStat { name: r.get(0)?, count: r.get(1)? }))?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        let mut daily_stmt = conn.prepare(
            "SELECT strftime('%Y-%m-%d', timestamp, 'unixepoch') AS d, COUNT(*)
             FROM emails
             WHERE is_deleted = 0 AND mailbox NOT IN ('spam', 'trash')
             GROUP BY d
             ORDER BY d DESC
             LIMIT 30",
        )?;
        let mut daily_volume = daily_stmt
            .query_map([], |r| Ok(TimeBucketStat { bucket: r.get(0)?, count: r.get(1)? }))?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        daily_volume.reverse();

        let mut weekly_stmt = conn.prepare(
            "SELECT strftime('%Y-W%W', timestamp, 'unixepoch') AS w, COUNT(*)
             FROM emails
             WHERE is_deleted = 0 AND mailbox NOT IN ('spam', 'trash')
             GROUP BY w
             ORDER BY w DESC
             LIMIT 12",
        )?;
        let mut weekly_volume = weekly_stmt
            .query_map([], |r| Ok(TimeBucketStat { bucket: r.get(0)?, count: r.get(1)? }))?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        weekly_volume.reverse();

        let mut act_stmt = conn.prepare(
            "SELECT e.id, e.account_id, COALESCE(a.email, ''),
                    COALESCE(rc.primary_category, 'Other'), e.subject,
                    c.id, c.full_name, COALESCE(NULLIF(ca.company_name, ''), c.current_company_name),
                    e.timestamp
             FROM emails e
             LEFT JOIN accounts a ON a.id = e.account_id
             LEFT JOIN recruitment_classifications rc ON rc.email_id = e.id
             LEFT JOIN candidate_email_links cel ON cel.email_id = e.id
             LEFT JOIN candidates c ON c.id = cel.candidate_id
             LEFT JOIN candidate_applications ca ON ca.id = cel.application_id
             WHERE e.is_deleted = 0 AND e.mailbox NOT IN ('spam', 'trash')
             ORDER BY e.timestamp DESC
             LIMIT 15",
        )?;
        let recent_activity = act_stmt
            .query_map([], |r| {
                Ok(RecentRecruitmentActivity {
                    email_id: r.get(0)?,
                    account_id: r.get(1)?,
                    account_email: r.get(2)?,
                    category: r.get(3)?,
                    subject: r.get(4)?,
                    candidate_id: r.get(5)?,
                    candidate_name: r.get(6)?,
                    company_name: r.get(7)?,
                    timestamp: r.get(8)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;

        Ok(RecruitmentAnalytics {
            total_emails,
            total_candidates,
            total_applications,
            pending_assessments,
            upcoming_interviews,
            pending_bgv,
            by_category,
            by_stage,
            by_account,
            by_company,
            daily_volume,
            weekly_volume,
            recent_activity,
        })
    }

    pub fn get_email_recruitment_detail(&self, email_id: &str) -> Result<Option<EmailRecruitmentDetail>> {
        let account_id: Option<String> = {
            let conn = self.reader();
            conn.query_row("SELECT account_id FROM emails WHERE id = ?1", params![email_id], |r| r.get(0))
                .optional()?
        };
        let Some(account_id) = account_id else {
            return Ok(None);
        };

        let classification = self.get_recruitment_classification(email_id)?;
        let classification_history = self.get_recruitment_classification_history(email_id)?;
        let (is_important, sync_status, last_sync_error) = self.get_email_flags(email_id)?;
        let gmail_labels = self.get_email_gmail_labels(email_id)?;

        let (cand_id, app_id): (Option<String>, Option<String>) = {
            let conn = self.reader();
            conn.query_row(
                "SELECT candidate_id, application_id FROM candidate_email_links WHERE email_id = ?1",
                params![email_id],
                |r| Ok((Some(r.get::<_, String>(0)?), r.get::<_, Option<String>>(1)?)),
            )
            .optional()?
            .unwrap_or((None, None))
        };

        let candidate = match cand_id {
            Some(ref cid) => self.get_candidate(cid)?,
            None => None,
        };
        let application = match app_id {
            Some(ref aid) => self.get_candidate_application(aid)?,
            None => None,
        };
        let notes = self.list_email_notes(email_id)?;

        Ok(Some(EmailRecruitmentDetail {
            email_id: email_id.to_string(),
            account_id,
            classification,
            classification_history,
            candidate,
            application,
            is_important,
            sync_status,
            last_sync_error,
            gmail_labels,
            notes,
        }))
    }

    pub fn list_email_notes(&self, email_id: &str) -> Result<Vec<EmailNote>> {
        let conn = self.reader();
        let mut stmt = conn.prepare(
            "SELECT id, email_id, author, content, created_at, updated_at
             FROM email_notes
             WHERE email_id = ?1
             ORDER BY created_at DESC",
        )?;
        let rows = stmt
            .query_map(params![email_id], |r| {
                Ok(EmailNote {
                    id: r.get(0)?,
                    email_id: r.get(1)?,
                    author: r.get(2)?,
                    content: r.get(3)?,
                    created_at: r.get(4)?,
                    updated_at: r.get(5)?,
                })
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn add_email_note(&self, email_id: &str, author: &str, content: &str, now: i64) -> Result<EmailNote> {
        let clean = content.trim();
        if clean.is_empty() {
            return Err(AppError::InvalidInput("Note content cannot be empty".into()));
        }
        let id = Uuid::new_v4().to_string();
        let conn = self.connection();
        conn.execute(
            "INSERT INTO email_notes (id, email_id, author, content, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![id, email_id, author, clean, now, now],
        )?;
        Ok(EmailNote {
            id,
            email_id: email_id.to_string(),
            author: author.to_string(),
            content: clean.to_string(),
            created_at: now,
            updated_at: now,
        })
    }

    pub fn delete_email_note(&self, note_id: &str) -> Result<()> {
        let conn = self.connection();
        conn.execute("DELETE FROM email_notes WHERE id = ?1", params![note_id])?;
        Ok(())
    }

    pub fn get_recruitment_search_suggestions(
        &self,
        prefix: &str,
        limit: i32,
    ) -> Result<Vec<RecruitmentSearchSuggestion>> {
        let conn = self.reader();
        let trimmed = prefix.trim();
        let like = format!("%{trimmed}%");
        let per_group = (limit / 3).clamp(3, 8);
        let mut results = Vec::new();
        let mut seen = std::collections::HashSet::new();

        // 1. Matching candidates (name / email)
        let mut cand_stmt = conn.prepare(
            "SELECT full_name, email
             FROM candidates
             WHERE merged_into_candidate_id IS NULL
               AND (?1 = '' OR full_name LIKE ?2 COLLATE NOCASE OR normalized_email LIKE ?2 COLLATE NOCASE)
             ORDER BY updated_at DESC
             LIMIT ?3",
        )?;
        for row in cand_stmt.query_map(params![trimmed, like, per_group], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })? {
            let (name, email) = row?;
            let key = format!("cand:{}", email.to_ascii_lowercase());
            if seen.insert(key) {
                results.push(RecruitmentSearchSuggestion {
                    kind: "candidate".into(),
                    label: name.clone(),
                    value: if name.trim().is_empty() { email.clone() } else { name },
                    subtitle: email,
                });
            }
        }

        // 2. Matching companies, roles, and job IDs
        let mut app_stmt = conn.prepare(
            "SELECT DISTINCT company_name, job_role, job_id
             FROM candidate_applications
             WHERE (?1 = ''
                    OR company_name LIKE ?2 COLLATE NOCASE
                    OR job_role LIKE ?2 COLLATE NOCASE
                    OR job_id LIKE ?2 COLLATE NOCASE)
             ORDER BY last_received_at DESC
             LIMIT ?3",
        )?;
        for row in app_stmt.query_map(params![trimmed, like, per_group], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })? {
            let (company, role, job_id) = row?;
            let lower_q = trimmed.to_ascii_lowercase();
            if !company.is_empty()
                && (trimmed.is_empty() || company.to_ascii_lowercase().contains(&lower_q))
                && seen.insert(format!("comp:{}", company.to_ascii_lowercase()))
            {
                results.push(RecruitmentSearchSuggestion {
                    kind: "company".into(),
                    label: company.clone(),
                    value: company,
                    subtitle: role.clone(),
                });
            }
            if !role.is_empty()
                && (trimmed.is_empty() || role.to_ascii_lowercase().contains(&lower_q))
                && seen.insert(format!("role:{}", role.to_ascii_lowercase()))
            {
                results.push(RecruitmentSearchSuggestion {
                    kind: "role".into(),
                    label: role.clone(),
                    value: role,
                    subtitle: job_id.clone(),
                });
            }
            if !job_id.is_empty()
                && (trimmed.is_empty() || job_id.to_ascii_lowercase().contains(&lower_q))
                && seen.insert(format!("job:{}", job_id.to_ascii_lowercase()))
            {
                results.push(RecruitmentSearchSuggestion {
                    kind: "jobId".into(),
                    label: job_id.clone(),
                    value: job_id,
                    subtitle: "Job ID".into(),
                });
            }
        }

        // 3. Categories matching prefix
        for cat in RecruitmentCategory::ALL {
            let c_str = cat.as_str();
            if (trimmed.is_empty() || c_str.to_ascii_lowercase().contains(&trimmed.to_ascii_lowercase()))
                && seen.insert(format!("cat:{c_str}"))
            {
                results.push(RecruitmentSearchSuggestion {
                    kind: "category".into(),
                    label: c_str.to_string(),
                    value: c_str.to_string(),
                    subtitle: "Category".into(),
                });
            }
        }

        results.truncate(limit.clamp(1, 25) as usize);
        Ok(results)
    }
}
