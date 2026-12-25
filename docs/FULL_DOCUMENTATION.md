# GGSMails (EmailOps v0.7.0) — Complete Application Documentation

> **Product**: GGSMails (built on EmailOps)
> **Version**: `0.7.0` (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`)
> **Architecture**: Tauri 2.x desktop shell + Rust backend + local SQLite (Refinery migrations) + React 19 / TypeScript / Tailwind v4 / Zustand frontend

---

## 1. Publish Readiness Verdict

### What Is Complete in the Repository & Build Artifacts
- **Gmail Desktop UI**: Fixed Gmail top bar (`src/components/TopBar/GmailTopBar.tsx`), 15-field Advanced Search popover, expandable/collapsible sidebar (`src/components/Sidebar/Sidebar.tsx`), compact inbox rows with hover actions (`EmailRow.tsx`, `Inbox.tsx`), dedicated email reading view & inline reply composer (`EmailView.tsx`), collapsible recruitment bar (`EmailRecruitmentBar.tsx`), and synchronized Light/Dark modes (`src/index.css`).
- **Local-First Multi-User Architecture**: Per-Windows-user installation (`installMode: "currentUser"`) and per-user data isolation (`%APPDATA%\com.emailops.app` via `src-tauri/src/util/data_location.rs`), plus Windows Credential Manager (DPAPI) OAuth token protection (`src-tauri/src/services/keychain.rs`).
- **5-Screen First-Time Onboarding Flow**: Welcome → Connect Your Gmail Accounts → Import Email History (`7d` / `30d` / `90d` / `1y` / `All` / `Custom`) → AI Classification Initialization → Open Dashboard (`src/components/Onboarding/OnboardingWizard.tsx`).
- **OAuth Readiness & Graceful Fallback**: PKCE (`S256`), CSRF `state`, loopback redirect validation, narrowest Gmail/Calendar scopes, token revocation on disconnect, and friendly end-user notices when credentials are absent or Google verification is pending (`src-tauri/src/sync/oauth.rs`).
- **Recruitment Pipeline**: 10 recruitment categories, candidate extraction & email-normalized deduplication, candidate profiles & timelines, CSV/OOXML `.xlsx` export, analytics, audit logs, and two-way Gmail sync (`src-tauri/src/services/recruitment/`).
- **Verified App Updates**: Official HTTPS release check (`check_for_updates_now`) and mandatory SHA-256 verification before revealing downloaded installers (`download_and_verify_update` in `src-tauri/src/services/updates.rs`, `src/components/Settings/AboutSettings.tsx`).
- **Public Distribution Website & Legal Pages**: Static site ready to deploy in `website/` (`index.html`, `download.html`, `docs.html`, `privacy.html`, `terms.html`, `update/latest.json`).
- **Windows NSIS Installer Built**: `release/GGSMails_0.7.0_x64-setup.exe` (`115,068,310` bytes / `109.74 MiB`, SHA-256 `aa406e8b8696e05db723f393abadd2535f23c6956808e440db757284d3600885`).

### Publisher Actions Required Before Public Launch
Before opening downloads to general external users:
1. **Supply Publisher Google OAuth Credentials at Build Time**: Set your registered Desktop OAuth client `EMAILOPS_GMAIL_CLIENT_ID` (and optional `EMAILOPS_GMAIL_CLIENT_SECRET` / `EMAILOPS_OUTLOOK_CLIENT_ID`) in CI secrets or `.env.local` and rebuild `GGSMails_0.7.0_x64-setup.exe`. Without this, local dev builds have no embedded Client ID and show the friendly OAuth-pending banner cleanly.
2. **Complete Google Restricted-Scope Verification**: Publish `website/` to your verified domain (`https://getemailops.com/`), submit the OAuth consent screen (`gmail.modify`, `gmail.send`, `userinfo.email`, `userinfo.profile`, `calendar.events`, `calendar.calendarlist.readonly`), demo video (`docs/google-oauth-demo-video-script.md`), and CASA Tier 2 security assessment.
3. **Code-Sign the Windows Installer (Recommended)**: Sign `emailops.exe` and `GGSMails_0.7.0_x64-setup.exe` using an Authenticode certificate (e.g., via `.github/workflows/release.yml` Certum secrets or Windows `signtool`) to minimize Microsoft Defender SmartScreen warnings.
4. **Host Installer & Website**: Upload the final signed installer to GitHub Releases or HTTPS CDN, update `website/update/latest.json` and `website/download.html` with the final installer URL + SHA-256, and deploy `website/`.
5. **Run Clean Windows VM Verification**: Test fresh install, live Google OAuth sign-in across 2+ Gmail accounts, disconnect/revocation cleanup, upgrade preservation, and uninstallation on a clean Windows 10/11 VM.

---

## 2. System Architecture

```text
GGSMails Desktop (Tauri 2.x)
├── Frontend (src/) — React 19, TypeScript, Tailwind CSS v4, Zustand
│   ├── TopBar/GmailTopBar.tsx       (Global search + 15-field popover, account switcher, theme toggle)
│   ├── Sidebar/Sidebar.tsx          (Collapsible Gmail nav + Recruitment sections + Labels + AI)
│   ├── Onboarding/OnboardingWizard  (5-screen wizard: Welcome -> Gmail -> Import -> AI -> Dashboard)
│   ├── Inbox/Inbox & EmailRow       (Category tabs, toolbar, bulk actions, compact hover actions)
│   ├── EmailView/                   (Full message reader, attachments, inline Reply/ReplyAll/Forward)
│   ├── Recruitment/                 (Dashboard, CategoryEmails, Candidates, Profile, Accounts, Analytics)
│   └── Settings/                    (Appearance, Recruitment, AI, Privacy, Data & Backups, About/Updates)
│
├── Backend (src-tauri/src/) — Rust, Tokio Async Runtime
│   ├── commands/                    (Async Tauri IPC handlers validated by architecture_tests)
│   ├── sync/                        (oauth.rs PKCE/loopback, gmail.rs, outlook.rs, imap.rs, http_retry.rs)
│   ├── db/ & migrations/            (Local SQLite + sqlite-vec + Refinery schema V048 recruitment tables)
│   ├── services/keychain.rs         (OS Credential Manager / Windows DPAPI token storage)
│   ├── services/recruitment/        (classifier.rs, candidates.rs, gmail_sync.rs, export.rs, pipeline.rs)
│   ├── services/ai* & ai/           (Embedded llama.cpp runtime, Ollama, optional opt-in OpenRouter)
│   ├── services/updates.rs          (HTTPS manifest polling + SHA-256 verified installer download)
│   └── util/data_location.rs        (App data isolation & user-selectable storage pointer)
│
└── Distribution (website/ & release/)
    ├── website/                     (Static Home, Download, Docs, Privacy Policy, Terms, update/latest.json)
    └── release/                     (GGSMails_0.7.0_x64-setup.exe Windows NSIS setup artifact)
```

---

## 3. Security, Privacy & Multi-User Isolation

1. **Zero Shared User Database**: Every installation maintains its own SQLite database (`emails.db`), attachments directory, model cache, and backup snapshots inside `%APPDATA%\com.emailops.app` (or a folder chosen by that user under **Settings → Data & Backups**). No installation folder under `%LOCALAPPDATA%\GGSMails` contains user credentials or mail data.
2. **OS Credential Storage (`Windows DPAPI`)**: OAuth access and refresh tokens are encrypted via `keyring` (`OsKeychain` in `src-tauri/src/services/keychain.rs`). Gmail passwords are never requested or stored.
3. **OAuth 2.0 PKCE & Redirect Validation (`src-tauri/src/sync/oauth.rs`)**:
   - Every OAuth sign-in generates a SHA-256 PKCE code challenge (`S256`) and random CSRF `state` token.
   - Loopback callback server binds strictly to `127.0.0.1:0` and validates incoming `state`, loopback hosts (`127.0.0.1` or `localhost`), and provider error codes (`access_denied`, `org_internal`, `admin_policy_enforced`).
   - Account disconnection (`remove_account`) calls Google's RFC 7009 `/revoke` endpoint and purges local credentials, synced emails, and orphaned candidate records.
4. **Prompt Injection & Safe Content Rendering**: Untrusted email content passed to local AI classification is wrapped inside `<UNTRUSTED_EMAIL>` boundary delimiters (`services/recruitment/classifier.rs`), and HTML email bodies/attachments pass through DOMPurify (`src/`) and `ammonia` (`src-tauri/`).
5. **Verified Updates**: `download_and_verify_update` allows only HTTPS downloads from official release URLs (`github.com/emailops/emailops/releases/...` or `getemailops.com/releases/...`) and computes the `sha2::Sha256` digest of the downloaded payload before saving or allowing the user to reveal/open the installer.

---

## 4. Recruitment Features & Two-Way Gmail Sync

- **10 Primary Categories**: `Assessments`, `Interviews`, `Screening`, `Acknowledgement`, `Background Verification`, `Rejection`, `Offer Letter`, `Onboarding`, `Application Received`, `Other`.
- **AI + Manual Correction Loop**: Local classification stores primary category, optional tags, confidence score, reasoning, model version, and full classification history (`recruitment_classification_history`). Manual overrides record training examples (`recruitment_correction_feedback`) and can trigger batch reclassification.
- **Candidate Management**: Extracts candidate name, email, phone, company, job role, and job/requisition ID while filtering out connected accounts, recruiters, and automated ATS no-reply addresses. Deduplicates candidates by normalized email across connected Gmail accounts without merging by name alone. Multiple applications per candidate are tracked separately with chronological email timelines, internal recruiter notes, and source-email-backed status suggestions.
- **Exports & Analytics**: Dynamic category counts, daily/weekly volume metrics, company/stage breakdowns, 15-field Global Search, and RFC 4180 CSV / OOXML `.xlsx` exports.
- **Two-Way Gmail Synchronization**: Marking read/unread, starring, archiving, trashing/deleting, marking important, applying Gmail labels (when *Sync recruitment categories as Gmail labels* is enabled), and sending replies/forwards synchronize between GGSMails and connected Gmail accounts.

---

## 5. Configuration, Local AI & Preferences

- **Account Settings**: Set sync start window (`7d` / `30d` / `90d` / `1y` / `All` / `Custom`), Gmail category tabs, attachment auto-download categories, signatures, inline display label renaming, Reconnect, and Disconnect (`EmailAccountsView.tsx`, `AccountSettingsDialog.tsx`).
- **AI Backends**:
  - **Embedded `llama.cpp`** (in-process local GGUF chat + bundled `nomic-embed-text-v1.5-q4_k_m.gguf` embeddings).
  - **Ollama** (local server at `http://localhost:11434`).
  - **OpenRouter** (strictly opt-in remote API when user configures their own key).
- **Backup & Restore**: Managed in **Settings → Data & Backups**; table membership is guarded by `src-tauri/src/services/backup/tables.rs` and `scripts/check_backup_tables.py` (`45 backed up, 39 left out, all classified`).

---

## 6. Developer Reference — Build & Verification Commands

### Static Checks & Frontend Tests
```powershell
npm run typecheck
npm run lint
npm run i18n:no-jsx-literals
npm run i18n:check
python scripts/check_backup_tables.py
npx vitest run --exclude "emailops-main/**"
```

### Rust Backend Tests
```powershell
$env:CARGO_TARGET_DIR = "C:\ct"
cargo test --manifest-path src-tauri\Cargo.toml --no-default-features sync::oauth
cargo test --manifest-path src-tauri\Cargo.toml --no-default-features util::data_location
cargo test --manifest-path src-tauri\Cargo.toml --no-default-features recruitment
cargo test --manifest-path src-tauri\Cargo.toml --no-default-features backup::tables
```

### Production Windows Installer Build
```powershell
# Supply publisher OAuth Client ID (and optional secret) in environment:
$env:EMAILOPS_GMAIL_CLIENT_ID = "<your-desktop-client-id>.apps.googleusercontent.com"
$env:EMAILOPS_GMAIL_CLIENT_SECRET = "<your-desktop-client-secret>"

$env:CARGO_TARGET_DIR = "C:\ct"
$env:CMAKE_GENERATOR = "Ninja"
$env:CFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"
$env:CXXFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"

npm run tauri build -- --bundles nsis
Get-FileHash C:\ct\release\bundle\nsis\GGSMails_0.7.0_x64-setup.exe -Algorithm SHA256
```

---

## 7. Related Project Documents

- [Google OAuth Verification & Cloudflare Pages Setup](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/GOOGLE_OAUTH_AND_CLOUDFLARE_SETUP.md)
- [Production Deployment & Google Verification Guide](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/PRODUCTION_DEPLOYMENT.md)
- [Recruitment System Architecture](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/RECRUITMENT_SYSTEM.md)
- [Release Process](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/RELEASE.md) & [Release Test Plan](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/RELEASE-TEST-PLAN.md)
- [Google OAuth Demo Video Script](file:///c:/Users/mahes/OneDrive/Desktop/Email/docs/google-oauth-demo-video-script.md)
- [Public Website User Docs](file:///c:/Users/mahes/OneDrive/Desktop/Email/website/docs.html), [Privacy Policy](file:///c:/Users/mahes/OneDrive/Desktop/Email/website/privacy.html), [Terms of Service](file:///c:/Users/mahes/OneDrive/Desktop/Email/website/terms.html)
