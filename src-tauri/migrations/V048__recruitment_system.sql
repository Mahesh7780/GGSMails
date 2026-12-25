-- V048: Recruitment Email Management System & Two-Way Gmail Sync Metadata
-- Extends EmailOps without altering existing tables' column layouts so all
-- existing queries and tests remain backwards-compatible.

-- ── 1. Companies ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    domain TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_companies_domain ON companies(domain);

-- ── 2. Recruitment Categories (seeded with the 10 required categories) ───────
CREATE TABLE IF NOT EXISTS recruitment_categories (
    key TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    description TEXT NOT NULL,
    color_token TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_system INTEGER NOT NULL DEFAULT 1
);

INSERT OR IGNORE INTO recruitment_categories (key, display_name, description, color_token, sort_order, is_system) VALUES
    ('Assessments', 'Assessments', 'Coding tests, technical assignments, online assessments, and test links.', 'purple', 1, 1),
    ('Interviews', 'Interviews', 'Interview invitations, schedules, calendar slots, panel details, and reschedules.', 'blue', 2, 1),
    ('Screening', 'Screening', 'Profile shortlisting, initial recruiter screening calls, and eligibility checks.', 'cyan', 3, 1),
    ('Acknowledgement', 'Acknowledgement', 'Application confirmation receipts and status acknowledgements.', 'emerald', 4, 1),
    ('Background Verification', 'Background Verification', 'BGV requests, identity/address/education/employment document verification.', 'amber', 5, 1),
    ('Rejection', 'Rejection', 'Application declined, position closed, or candidate not selected notices.', 'rose', 6, 1),
    ('Offer Letter', 'Offer Letter', 'Formal job offers, compensation breakdowns, and offer acceptance emails.', 'green', 7, 1),
    ('Onboarding', 'Onboarding', 'Joining date confirmation, welcome packets, pre-joining checklists, and orientation.', 'teal', 8, 1),
    ('Application Received', 'Application Received', 'New inbound candidate applications, resume submissions, and ATS application notifications.', 'indigo', 9, 1),
    ('Other', 'Other', 'Fallback category for low-confidence or general recruitment correspondence.', 'gray', 10, 1);

-- ── 3. Email Recruitment Classifications & History ─────────────────────────────
CREATE TABLE IF NOT EXISTS recruitment_classifications (
    email_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    primary_category TEXT NOT NULL DEFAULT 'Other'
        CHECK (primary_category IN (
            'Assessments',
            'Interviews',
            'Screening',
            'Acknowledgement',
            'Background Verification',
            'Rejection',
            'Offer Letter',
            'Onboarding',
            'Application Received',
            'Other'
        )),
    secondary_tags_json TEXT NOT NULL DEFAULT '[]',
    confidence REAL NOT NULL DEFAULT 0.0,
    method TEXT NOT NULL DEFAULT 'ai'
        CHECK (method IN ('ai', 'rule', 'manual', 'learned', 'fallback')),
    reasoning TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
    is_manual_override INTEGER NOT NULL DEFAULT 0,
    model_version TEXT NOT NULL DEFAULT '',
    classified_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rc_category ON recruitment_classifications(primary_category, classified_at DESC);
CREATE INDEX IF NOT EXISTS idx_rc_account_category ON recruitment_classifications(account_id, primary_category, classified_at DESC);
CREATE INDEX IF NOT EXISTS idx_rc_confidence ON recruitment_classifications(confidence);

CREATE TABLE IF NOT EXISTS recruitment_classification_history (
    id TEXT PRIMARY KEY,
    email_id TEXT NOT NULL,
    previous_category TEXT,
    new_category TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 0.0,
    method TEXT NOT NULL,
    changed_by TEXT NOT NULL DEFAULT 'system',
    reason TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_rch_email ON recruitment_classification_history(email_id, created_at DESC);

-- Learned correction feedback from manual category overrides.
CREATE TABLE IF NOT EXISTS recruitment_correction_feedback (
    id TEXT PRIMARY KEY,
    sender_email TEXT NOT NULL DEFAULT '',
    sender_domain TEXT NOT NULL DEFAULT '',
    subject_pattern TEXT NOT NULL DEFAULT '',
    corrected_category TEXT NOT NULL
        CHECK (corrected_category IN (
            'Assessments',
            'Interviews',
            'Screening',
            'Acknowledgement',
            'Background Verification',
            'Rejection',
            'Offer Letter',
            'Onboarding',
            'Application Received',
            'Other'
        )),
    keywords_json TEXT NOT NULL DEFAULT '[]',
    hit_count INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rcf_sender ON recruitment_correction_feedback(sender_email);
CREATE INDEX IF NOT EXISTS idx_rcf_domain ON recruitment_correction_feedback(sender_domain);

-- ── 4. Candidates, Applications, Timeline Links, Notes & Status History ──────
CREATE TABLE IF NOT EXISTS candidates (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    normalized_email TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    phone TEXT,
    current_company_id TEXT,
    current_company_name TEXT,
    notes_summary TEXT NOT NULL DEFAULT '',
    merged_into_candidate_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (current_company_id) REFERENCES companies(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_candidates_name ON candidates(full_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_candidates_company ON candidates(current_company_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_candidates_merged ON candidates(merged_into_candidate_id);

CREATE TABLE IF NOT EXISTS candidate_applications (
    id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL,
    company_id TEXT,
    company_name TEXT NOT NULL DEFAULT '',
    job_role TEXT NOT NULL DEFAULT '',
    job_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Application Received'
        CHECK (status IN (
            'Application Received',
            'Screening',
            'Assessment Pending',
            'Assessment Completed',
            'Interview Scheduled',
            'Interview Completed',
            'BGV Pending',
            'BGV Completed',
            'Offer Released',
            'Onboarding',
            'Rejected',
            'On Hold'
        )),
    suggested_status TEXT,
    suggested_status_email_id TEXT,
    suggested_status_confidence REAL,
    next_action TEXT NOT NULL DEFAULT '',
    account_id TEXT,
    latest_email_id TEXT,
    latest_category TEXT NOT NULL DEFAULT 'Other',
    last_received_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
    FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_ca_candidate ON candidate_applications(candidate_id, last_received_at DESC);
CREATE INDEX IF NOT EXISTS idx_ca_status ON candidate_applications(status);
CREATE INDEX IF NOT EXISTS idx_ca_company ON candidate_applications(company_name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_ca_job_role ON candidate_applications(job_role COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_ca_job_id ON candidate_applications(job_id COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_ca_last_received ON candidate_applications(last_received_at DESC);
CREATE INDEX IF NOT EXISTS idx_ca_account ON candidate_applications(account_id);

-- Links every recruitment email to a candidate and (optionally) specific application.
CREATE TABLE IF NOT EXISTS candidate_email_links (
    email_id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL,
    application_id TEXT,
    account_id TEXT NOT NULL,
    match_confidence REAL NOT NULL DEFAULT 1.0,
    match_method TEXT NOT NULL DEFAULT 'email_exact',
    is_manual INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
    FOREIGN KEY (application_id) REFERENCES candidate_applications(id) ON DELETE SET NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cel_candidate ON candidate_email_links(candidate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cel_application ON candidate_email_links(application_id);
CREATE INDEX IF NOT EXISTS idx_cel_account ON candidate_email_links(account_id);

CREATE TABLE IF NOT EXISTS candidate_notes (
    id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL,
    application_id TEXT,
    author TEXT NOT NULL DEFAULT 'Recruiter',
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
    FOREIGN KEY (application_id) REFERENCES candidate_applications(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_cnotes_candidate ON candidate_notes(candidate_id, created_at DESC);

CREATE TABLE IF NOT EXISTS candidate_status_history (
    id TEXT PRIMARY KEY,
    candidate_id TEXT NOT NULL,
    application_id TEXT,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    source_email_id TEXT,
    changed_by TEXT NOT NULL DEFAULT 'user',
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
    FOREIGN KEY (application_id) REFERENCES candidate_applications(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_csh_candidate ON candidate_status_history(candidate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_csh_application ON candidate_status_history(application_id, created_at DESC);

-- ── 5. Two-Way Gmail Labels, Importance Flags & Sync Action Status ───────────
CREATE TABLE IF NOT EXISTS gmail_labels (
    account_id TEXT NOT NULL,
    label_id TEXT NOT NULL,
    name TEXT NOT NULL,
    label_type TEXT NOT NULL DEFAULT 'user',
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (account_id, label_id),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_gmail_labels_name ON gmail_labels(account_id, name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS email_gmail_labels (
    email_id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    label_id TEXT NOT NULL,
    label_name TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (email_id, label_id),
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_egl_account_label ON email_gmail_labels(account_id, label_id);

-- Per-email extended flags & two-way sync state without modifying `emails`.
CREATE TABLE IF NOT EXISTS email_flags (
    email_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    is_important INTEGER NOT NULL DEFAULT 0,
    sync_status TEXT NOT NULL DEFAULT 'synced'
        CHECK (sync_status IN ('syncing', 'synced', 'pending', 'failed', 'reauth_required')),
    last_sync_error TEXT,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_email_flags_important ON email_flags(account_id, is_important);
CREATE INDEX IF NOT EXISTS idx_email_flags_sync_status ON email_flags(account_id, sync_status);

-- Queued/failed two-way Gmail mutations for safe retry without duplicate sends.
CREATE TABLE IF NOT EXISTS email_sync_actions (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    email_id TEXT,
    action_type TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('syncing', 'synced', 'pending', 'failed', 'reauth_required')),
    error_message TEXT,
    retry_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_esa_account_status ON email_sync_actions(account_id, sync_status, updated_at);

-- ── 6. Synchronization Logs & Security Audit Logs ────────────────────────────
CREATE TABLE IF NOT EXISTS sync_logs (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('syncing', 'synced', 'failed', 'reauth_required')),
    emails_synced INTEGER NOT NULL DEFAULT 0,
    emails_classified INTEGER NOT NULL DEFAULT 0,
    candidates_updated INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    started_at INTEGER NOT NULL,
    finished_at INTEGER,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_account ON sync_logs(account_id, started_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    account_id TEXT,
    actor TEXT NOT NULL DEFAULT 'user',
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs(target_type, target_id);
