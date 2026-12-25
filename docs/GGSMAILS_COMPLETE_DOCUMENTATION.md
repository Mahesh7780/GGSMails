# GGSMails — Complete Application Documentation (`v0.7.0`)

**Maintainer**: `Mahesh7780` (`mahesh7780376316@gmail.com`)  
**Repository**: `https://github.com/Mahesh7780/GGSMails`  
**Public Website Folder**: `website/` (`https://ggsmails.mahesh7780376316.workers.dev`)  
**Windows Installer**: `release/GGSMails_0.7.0_x64-setup.exe` (`installMode: "currentUser"`, NSIS x64)

---

## 1. What GGSMails Is

GGSMails is a **local-first Windows desktop email and recruitment management client** built on a Tauri 2 + Rust + SQLite + React 19 / TypeScript architecture. Each user downloads the Windows installer onto their own computer, connects one or multiple Gmail (or Outlook/IMAP) accounts directly to Google's official APIs, and manages all emails, AI recruitment classifications, candidate profiles, timelines, analytics, and exports locally on their own machine.

- **No central multi-user server or database exists.** User A on Computer A and User B on Computer B never share emails, OAuth tokens, candidate records, or settings.
- **No developer tools or environment variables are needed by end users.** Only the publisher compiles the official OAuth Client ID into release builds.

---

## 2. Technology Stack & Project Layout

| Layer | Technology | Location |
|---|---|---|
| **Desktop Shell & Bundler** | Tauri 2.x, NSIS x64 installer, silent WebView2 bootstrapper | `src-tauri/tauri.conf.json`, `src-tauri/build.rs` |
| **Backend Services & Sync** | Rust, Tokio async runtime, Reqwest, `oauth2` (PKCE), `keyring` (Windows DPAPI), `rusqlite` | `src-tauri/src/` |
| **Database & Migrations** | SQLite with WAL mode & Refinery migrations (`V048` recruitment schema + `sqlite-vec`) | `src-tauri/migrations/`, `src-tauri/src/db/` |
| **AI Inference Runtime** | Embedded `llama.cpp` GGUF runtime (default), local Ollama, or strictly opt-in OpenRouter | `src-tauri/src/ai/`, `src-tauri/src/services/ai*.rs` |
| **Frontend UI** | React 19, TypeScript, Tailwind CSS v4, Zustand, Vitest, i18next (`en`, `de`, `es`, `fr`) | `src/` |
| **Distribution & Docs** | Static HTML/CSS/JS site for Cloudflare Pages + GitHub Releases workflow | `website/`, `.github/workflows/distribute-windows.yml` |

---

## 3. User Interface & Email Experience (Gmail Desktop Design)

1. **Global Top Bar (`src/components/TopBar/GmailTopBar.tsx`)**:
   - Hamburger sidebar collapse toggle (persisted across navigation).
   - GGSMails branding and home button.
   - Rounded Gmail `"Search mail"` bar with a **15-field Global Advanced Search popover** (`From`, `To`, `Subject`, `Keywords`, `Company`, `Job Role`, `Job ID`, `Recruitment Category`, `Account`, `Read/Unread`, `Starred only`, `Has attachment`, `Date From`, `Date To`).
   - Quick Sync, Recruitment Dashboard shortcut, Keyboard Shortcuts help (`?`), Light/Dark theme toggle, Settings gear, and Gmail-style Account Switcher (`All accounts` unified view, individual accounts, Add Account, Manage Accounts).

2. **Expandable Left Navigation Sidebar (`src/components/Sidebar/Sidebar.tsx`)**:
   - Expands to full labeled Gmail navigation or collapses cleanly to an icon rail.
   - Includes **Compose** pill button, primary folders (`Inbox` with live unread count, `Starred`, `Snoozed`, `Sent`, `Drafts`, `Important`, `All Mail`), expandable `More` (`Spam`, `Deleted`, `Archive`, `Scheduled`, `Attachments`, `Tag Board`, `Contacts`, `Calendar`, `EO Docs`), integrated **Recruitment** section (`Dashboard`, `All Recruitment Emails`, `Candidates`, `Companies`, `Email Accounts`, `Analytics`, and category folders), Accounts, Custom Labels/Folders, AI Features, and Smart Filters.

3. **Email List & Category Tabs (`src/components/Inbox/Inbox.tsx`, `EmailRow.tsx`)**:
   - Inbox toolbar with `Select All` menu (`All`, `None`, `Read`, `Unread`, `Starred`, `Unstarred`), Refresh, `More actions -> Mark all as read`, `All / Unread` filter toggle, paginated count readout, and Bulk Action toolbar when rows are checked.
   - Tabbed Inbox views (`Primary`, `Promotions`, `Social`, `Updates`, `Forums`).
   - Compact horizontal email rows with crisp visual contrast between read and unread messages, attachment indicators, and non-shifting right-side **Hover Actions** (`Archive`, `Delete`, `Mark Read/Unread`, `Snooze`).

4. **Dedicated Email Reader & Inline Composer (`src/components/EmailView/EmailView.tsx`, `ReplyCompose.tsx`)**:
   - Clicking any email across Inbox, Recruitment Categories, Global Search, or Candidate Timelines opens the full message reader displaying sender, recipients, CC, date, complete sanitized HTML/plain body, inline images (when permitted), downloadable/previewable attachments, and conversation thread history.
   - Spacious **inline Reply / Reply All / Forward** composer directly below messages (preserving quoted original content and attachments without overlapping the email body) that sends through the correct originating connected account.
   - Compact collapsible **`EmailRecruitmentBar.tsx`** (`Details & Actions` toggle) under the subject showing AI category + confidence, Candidate link, Company, Job Role/ID, Candidate Status, manual overrides, Gmail label controls, Print, Copy Message Ref, Classification History, and per-email notes.

5. **Consistent Light & Dark Themes (`src/index.css`)**:
   - Light Mode styled after Gmail Desktop (`#f6f8fc` canvas, `#ffffff` rounded content sheets, `#eaf1fb` search surface, `#d3e3fd` active nav pill, `#0b57d0` primary blue accent).
   - Full Dark Mode (`html.dark`) applied globally across every panel, dropdown, modal, and table, verified by `src/lib/darkPalette.test.ts`.

---

## 4. 5-Screen First-Time Onboarding (`src/components/Onboarding/OnboardingWizard.tsx`)

1. **Screen 1 – Welcome**: Introduction to GGSMails, *Get Started* button, interactive *Learn About GGSMails* overview, display language selector (`en`/`de`/`es`/`fr`), and local storage location indicator.
2. **Screen 2 – Connect Your Gmail Accounts**: Permission explanation, live OAuth readiness status (`get_oauth_readiness`), *Connect Gmail Account* button launching Google OAuth 2.0 PKCE, multi-account list as accounts are added, and optional secondary Outlook / IMAP / Skip controls.
3. **Screen 3 – Import Email History**: Lets the user select **Last 7 days**, **Last 30 days**, **Last 90 days**, **Last year**, **All mail**, or a **Custom date range**, showing live import progress.
4. **Screen 4 – AI Classification**: Runs initial recruitment categorization and candidate extraction (`processRecruitmentSyncBacklog`) across imported emails, with optional layout preferences.
5. **Screen 5 – Dashboard Ready**: Summary of connected accounts and import window, launching into GGSMails.

---

## 5. Multi-Account Gmail Integration & Two-Way Sync

- **Authentication (`src-tauri/src/sync/oauth.rs`)**:
  - Uses OAuth 2.0 Authorization Code flow with **PKCE (`S256`)**, random CSRF `state`, loopback redirect validation (`127.0.0.1` / `localhost`), and automatic token refresh with singleflight locking (`refresh_oauth_tokens_singleflight`).
  - Narrowest scopes requested: `gmail.modify`, `gmail.send`, `userinfo.email`, `userinfo.profile`, `calendar.events`, `calendar.calendarlist.readonly`.
  - When `EMAILOPS_GMAIL_CLIENT_ID` is absent or Google returns `access_denied` / `org_internal` / `admin_policy_enforced`, clear user-friendly guidance is displayed without exposing developer env var instructions.
- **Email Accounts Management (`src/components/Recruitment/EmailAccountsView.tsx`)**:
  - View each account's email, connection status, total/unread email counts, candidate counts, pending sync actions, last sync timestamp, and sync errors.
  - Actions per account: **Rename display label** (`update_account_name`), **Sync Now / Retry Sync**, **Reconnect** (`reauthenticate_account`), and **Disconnect** (confirmation modal → revokes Google refresh token via RFC 7009 `/revoke` → removes credentials from Windows Credential Manager → cascades cleanup of account emails and orphaned recruitment records).
- **Two-Way Sync Architecture (`src-tauri/src/sync/gmail.rs`, `services/recruitment/gmail_sync.rs`)**:
  - Uses Gmail `users.messages.*`, `users.threads.get`, `users.history.list`, and `users.labels.*`.
  - Syncs Read/Unread, Starred, Important, Inbox/Archive, Spam, Trash, and optional `"Sync recruitment categories as Gmail labels"`.

---

## 6. AI Recruitment Categorization & Candidate Pipeline

1. **AI Classification Engine (`src-tauri/src/services/recruitment/classifier.rs`)**:
   - Inspects subject, body, sender, recipients, headers, attachment names/text (PDF/DOCX), and thread context.
   - Protects local prompts from injection by enclosing untrusted email text inside `<UNTRUSTED_EMAIL>` delimiters.
   - Assigns one of 10 primary categories (`Assessments`, `Interviews`, `Screening`, `Acknowledgement`, `Background Verification`, `Rejection`, `Offer Letter`, `Onboarding`, `Application Received`, `Other`), optional secondary tags, and a confidence score; falls back to `Other` cleanly below threshold without discarding any email.
   - Learns from manual category corrections (`recruitment_correction_feedback`), logs `recruitment_classification_history`, and supports batch reclassification.

2. **Candidate Identification & Tracking (`src-tauri/src/services/recruitment/candidates.rs`)**:
   - Extracts candidate name (falling back to email address if missing), normalized email, phone, company, job role, and Job/Requisition ID while excluding connected accounts, HR contacts, and automated ATS no-reply senders.
   - Deduplicates candidates by normalized email across connected Gmail accounts (never merging solely on name).
   - Tracks multiple job applications separately (`candidate_applications`) with chronological email timelines (`CandidateProfileView.tsx`), source-email-backed status suggestions (never assuming Assessment receipt equals Assessment Completed), recruiter notes, manual create/edit/merge/split actions, CSV/Excel exports (`export.rs`), and dynamic Analytics (`RecruitmentAnalyticsView.tsx`).

---

## 7. Security, Privacy, Data Isolation & Updates

- **Local Storage Path (`src-tauri/src/util/data_location.rs`)**: SQLite database, attachments, backups, and AI models live in `%APPDATA%\com.emailops.app` (movable via **Settings → Data & Backups** using a sibling `.data-location.json` pointer file).
- **Credential Protection (`src-tauri/src/services/keychain.rs`)**: OAuth tokens and IMAP secrets live in Windows Credential Manager (encrypted via Windows DPAPI), wiped from memory with `zeroize`.
- **Database Integrity & Backups (`src-tauri/src/services/backup/`)**: SQLite WAL journaling + automatic daily local/full SQLite backup rotation and one-click restore in Settings.
- **Verified In-App Updates (`src-tauri/src/services/updates.rs`, `AboutSettings.tsx`)**: Fetches `update/latest.json` from your configured HTTPS origin (`GGSMAILS_SITE_URL`), allows downloads only from your configured GitHub Releases repo or site `/releases/` path, and verifies the `sha2::Sha256` digest of downloaded installers before allowing the user to reveal them.

---

## 8. Building, Testing & Publishing (`Mahesh7780/GGSMails`)

- **Run Frontend Static & Unit Checks**:
  ```powershell
  npm run typecheck
  npm run lint
  npm run i18n:no-jsx-literals
  npm run i18n:check
  python scripts/check_backup_tables.py
  npx vitest run --exclude "emailops-main/**"
  ```
- **Run Rust Backend Tests**:
  ```powershell
  $env:CARGO_TARGET_DIR = "C:\ct"
  cargo test --manifest-path src-tauri\Cargo.toml --no-default-features sync::oauth
  cargo test --manifest-path src-tauri\Cargo.toml --no-default-features util::data_location
  cargo test --manifest-path src-tauri\Cargo.toml --no-default-features recruitment
  cargo test --manifest-path src-tauri\Cargo.toml --no-default-features backup::tables
  ```
- **Build Production Windows NSIS Installer**:
  Set `EMAILOPS_GMAIL_CLIENT_ID`, `EMAILOPS_GMAIL_CLIENT_SECRET`, `GGSMAILS_SITE_URL=https://ggsmails.mahesh7780376316.workers.dev`, `GGSMAILS_GITHUB_REPO=Mahesh7780/GGSMails` (`.env.production` already configures `VITE_SITE_URL` and `VITE_GITHUB_REPO` for Vite), then run `npm run tauri build -- --bundles nsis` or trigger `.github/workflows/distribute-windows.yml`.
- **Deploy Public Site on Cloudflare Pages**: Point Cloudflare Pages build output directory to `website` (build command blank, branch `main`). See [GOOGLE_OAUTH_AND_CLOUDFLARE_SETUP.md](docs/GOOGLE_OAUTH_AND_CLOUDFLARE_SETUP.md) for Google OAuth test-user vs verification rules with `*.pages.dev`.
