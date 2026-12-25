-- Per-email recruiter notes supporting both candidate-linked and unassigned recruitment emails.
CREATE TABLE IF NOT EXISTS email_notes (
    id TEXT PRIMARY KEY,
    email_id TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT 'Recruiter',
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (email_id) REFERENCES emails(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_email_notes_email ON email_notes(email_id, created_at DESC);
