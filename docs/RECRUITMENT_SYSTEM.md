# AI-Powered Recruitment Email Management System (EmailOps Edition)

This document describes the architecture, setup, configuration, security model, and verification checklist for the recruitment email management extension built on top of **EmailOps**.

## 1. Architecture Overview

The system preserves EmailOps's Tauri 2 + Rust + SQLite + React/TypeScript foundation, multi-account OAuth 2.0 sync loop, local AI pipeline (`AiService`), and existing mailbox features while adding recruitment intelligence:

- **Database Schema (`src-tauri/migrations/V048__recruitment_system.sql`)**:
  - `companies`: Normalized employer domains and aliases.
  - `recruitment_categories`: 10 primary categories (`Assessments`, `Interviews`, `Screening`, `Acknowledgement`, `Background Verification`, `Rejection`, `Offer Letter`, `Onboarding`, `Application Received`, `Other`).
  - `recruitment_classifications`, `recruitment_classification_history`, `recruitment_correction_feedback`: AI + manual email categorization with confidence scores, secondary tags, reasoning, correction audit trail, and online learning feedback rules.
  - `candidates`, `candidate_applications`, `candidate_email_links`, `candidate_notes`, `candidate_status_history`: Candidate identity deduplicated by normalized email across connected Gmail accounts, per-requisition application tracking, source email evidence for every status transition, and recruiter notes.
  - `gmail_labels`, `email_gmail_labels`, `email_flags`, `email_sync_actions`, `sync_logs`, `audit_logs`: Extended two-way Gmail state (`IMPORTANT`, custom labels, history sync tracking, per-account health logs, and security audit trail).
  - All 15 tables are classified in `src-tauri/src/services/backup/tables.rs` and checked by `python scripts/check_backup_tables.py`.

- **Backend Services (`src-tauri/src/services/recruitment/`)**:
  - `classifier.rs`: Builds context from email subject, body, sender, recipients, message headers, attachment filenames/types, extracted PDF/DOCX text (`pdf_text` / `docx_text`), and previous thread messages. Wraps untrusted email content in `<UNTRUSTED_EMAIL>` boundary delimiters, applies learned correction rules, invokes local AI via `AiService::load_provider` + `complete_metered` (with deterministic semantic fallback when AI is unavailable or confidence is below threshold), and never discards emails.
  - `candidates.rs`: Extracts candidate full name, email, phone, company, job role, and job/requisition ID while filtering out connected accounts, recruiters, HR senders, and automated ATS no-reply addresses. Deduplicates candidates by normalized email across connected accounts (never merging by name alone), tracks multiple applications per candidate separately, and proposes status updates backed by source email IDs without assuming assessment completion on invitation receipt.
  - `gmail_sync.rs`: Two-way sync between local recruitment metadata/actions and Gmail Labels/Modify/Thread/Watch APIs (`src-tauri/src/sync/provider.rs`, `src-tauri/src/sync/gmail.rs`, `src-tauri/src/services/emails/history_refresh.rs`).
  - `export.rs`: RFC 4180 CSV and valid OOXML `.xlsx` (ZIP-packaged) workbook export for filtered candidate tables.
  - `pipeline.rs`: Post-sync recruitment classification and candidate pipeline hooked into `src-tauri/src/services/emails/sync.rs` and emitting `recruitment-updated` events to the frontend.

- **Frontend (`src/`)**:
  - Typed Tauri IPC wrappers in `src/lib/api.ts` and domain types in `src/types/recruitment.ts`.
  - Zustand store `src/stores/recruitmentStore.ts`.
  - UI views in `src/components/Recruitment/`:
    - `RecruitmentDashboard.tsx` (10 dynamic category cards, KPIs, quick search, account health, recent emails, sync controls)
    - `CategoryEmailsView.tsx` (combined advanced filter panel, Gmail label/star/mark-read actions, inline category/candidate overrides)
    - `CandidatesView.tsx` (searchable, filterable, sortable, paginated table, CSV/XLSX export, create/merge candidate modals)
    - `CandidateProfileView.tsx` (chronological recruitment timeline with clickable email drill-down, multi-application switcher, status history, notes, manual edit/split)
    - `EmailAccountsView.tsx` (multi-account Gmail OAuth connect/reconnect/disconnect, per-account & global sync controls, sync logs)
    - `RecruitmentAnalyticsView.tsx` (stage pipeline, category/company/account breakdown, daily volume chart, pending assessments/interviews/BGV lists)
    - `EmailRecruitmentBar.tsx` (embedded in `EmailView.tsx` for reading/editing category, candidate, stage, Gmail labels, important flag, prev/next navigation)
    - `RecruitmentSettingsPanel.tsx` (embedded in `SettingsDialog.tsx` for auto-classification toggle, confidence threshold, Gmail label sync, and bulk reclassification)

---

## 2. Gmail OAuth 2.0 Setup

1. Create a Google Cloud Project in Google Cloud Console and enable the **Gmail API**.
2. Configure the OAuth Consent Screen (External or Internal) and add your test/organization users.
3. Create an **OAuth 2.0 Client ID** (Desktop App).
4. Set environment variables in `.env` and `src-tauri/.env` (see [`.env.example`](../.env.example)):
   - `EMAILOPS_GMAIL_CLIENT_ID`
   - `EMAILOPS_GMAIL_CLIENT_SECRET`
5. EmailOps stores OAuth refresh/access tokens in the OS keychain (`oauth.rs`), never storing Gmail passwords.
6. Requested Gmail scopes cover read, modify/label management, compose/send (explicit user action only), and optional Pub/Sub watch registration.
7. Optionally configure a Google Cloud Pub/Sub topic in **Settings → Recruitment** to enable `users.watch` push notifications alongside background history polling.

---

## 3. Local AI Configuration (No Paid API Required)

Classification and entity extraction run locally using EmailOps's `AiService`:

1. **Embedded `llama.cpp`** (built into EmailOps desktop runtime) or **Local Ollama** (`http://localhost:11434`).
2. Configure the model and endpoint in **Settings → AI**.
3. If the local LLM is disabled or unreachable during offline sync, `classifier.rs` gracefully falls back to local semantic heuristics and defaults low-confidence items to `Other` (configurable in **Settings → Recruitment**), ensuring every email receives a primary category and can be reclassified later once local AI is enabled.

---

## 4. Database Migration & Backup Verification

- Migration `V048__recruitment_system.sql` runs automatically via Refinery on application startup.
- All recruitment tables are registered in `src-tauri/src/services/backup/tables.rs`:
  - Core user data (`candidates`, `candidate_applications`, `candidate_email_links`, `candidate_notes`, `candidate_status_history`, `recruitment_classifications`, `recruitment_classification_history`, `recruitment_correction_feedback`, `companies`, `gmail_labels`, `email_gmail_labels`, `email_flags`, `audit_logs`) are included in encrypted backups (`BACKED_UP`).
  - Transient runtime/cache tables (`recruitment_categories`, `email_sync_actions`, `sync_logs`) are excluded (`NOT_BACKED_UP`).
- Verify table classification parity after any migration change:
  ```bash
  python scripts/check_backup_tables.py
  ```

---

## 5. Verification & Acceptance Checklist

### Automated Checks

- **Frontend Typecheck & Lint**:
  ```bash
  npm run typecheck
  npm run lint
  ```
- **i18n & Palette Checks** (`en`, `es`, `fr`, `de` parity + no raw JSX literals + dark theme token enforcement):
  ```bash
  npm run i18n:no-jsx-literals
  npm run i18n:check
  ```
- **Frontend Unit & Component Tests**:
  ```bash
  npx vitest run src/
  ```
- **Production Bundle Build**:
  ```bash
  npm run build
  ```
- **Backup Table Classification Check**:
  ```bash
  python scripts/check_backup_tables.py
  ```
- **Rust Backend Tests** (requires Rust toolchain + platform C/C++ build tools):
  ```bash
  cargo test --manifest-path src-tauri/Cargo.toml
  ```

### Functional Acceptance Checklist

- Connect 2+ Gmail accounts via OAuth 2.0; confirm independent connection/sync status, per-account sync, Sync All, and safe reconnect on expired tokens.
- Ingest recruitment emails across all 10 categories; verify primary category, secondary tags, confidence score, attachment parsing (PDF/DOCX), and manual category correction learning.
- Verify candidate deduplication across accounts by normalized email, separation of multiple applications by the same candidate, exclusion of HR/recruiters/ATS no-reply senders, and manual merge/split workflows.
- Inspect Candidate Profile timeline: click timeline entries to open original email in `ReadingPane`, add recruiter notes, and update status with source email evidence.
- Verify combined global search + advanced filters (account, category, company, role, candidate, date range, unread, attachments, confidence slider) and CSV/XLSX export of filtered candidates.
- Verify two-way Gmail label/star/read/important sync and confirm outgoing replies require explicit user send confirmation.
