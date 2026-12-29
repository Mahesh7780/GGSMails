# GGSMails — Privacy & Google Limited Use Compliance Summary

**Audit Date:** December 29, 2026  
**Publisher:** Mahesh7780 (`mahesh7780376316@gmail.com`)

---

## 1. Exact Google Limited Use Statement

Both the **desktop application** (`Settings → Privacy & Security → Privacy & Data Usage`, component `src/components/Settings/PrivacyDataUsageSection.tsx`) and the **public Privacy Policy** (`website/privacy.html`) display this exact statement verbatim:

> The use of information received from Google Workspace APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.

---

## 2. In-App Compliance Controls Added

1. **Settings → Privacy & Security → Connected Accounts** (`src/components/Settings/ConnectedAccountsPrivacySection.tsx`):
   - Displays every connected account with email, name, provider, connection status (`Connected`, `Sync Paused`, `Needs Reconnect`, `Disconnected`), local email count, attachment count, disk cache size, and credential storage status (never exposing tokens).
   - **Separate operations with clear explanations & confirmation modals:**
     - **Disconnect & Revoke Access** — revokes Google OAuth grant (`https://oauth2.googleapis.com/revoke`), deletes credentials from Windows Credential Manager and memory cache, disables background sync, and **preserves locally stored emails**.
     - **Clear Cache** — removes downloaded attachment files on disk and resets sync cursors for that account only, keeping emails and connection intact.
     - **Delete Local Data** — permanently removes locally stored emails, drafts, labels, attachments, sync/audit logs, and orphaned recruitment records for that account only (with optional checkbox to remove the account entry completely).
   - Verified via Rust and Vitest unit tests that operations on one account never affect other connected accounts.

2. **Settings → Privacy & Security → Privacy & Data Usage** (`src/components/Settings/PrivacyDataUsageSection.tsx`):
   - Google data accessed (all 6 configured scopes with exact URLs).
   - Purpose of data access & processing details.
   - Local storage details (`%APPDATA%\com.emailops.app`).
   - OAuth credential protection (Windows Credential Manager / DPAPI, PKCE S256, zeroization).
   - Accurate third-party data sharing & AI/ML disclosure (no sale/ads/training; local AI or strictly opt-in remote AI only when user configures their own API key).
   - Retention, disconnection, and deletion instructions.
   - Developer contact (`Mahesh7780`, `mahesh7780376316@gmail.com`) and link to the online Privacy Policy.

---

## 3. Website & Privacy Policy Updates

- **`website/index.html`**: Updated release badge from `v0.7.0` to `v0.7.1`, clarified multi-account Gmail management, email organization, sending/replying, no-login accessibility, and added a prominent **Privacy Policy** button alongside Download and Docs.
- **`website/privacy.html`**: Updated effective date to `December 29, 2026`, organized into explicit sections **A–G** (Information Accessed, Data Usage, Data Sharing & AI Disclosure, Data Security, Data Retention, Data Deletion & Account Disconnection, Developer Contact), accurately described separate disconnect vs delete local data controls, and added the exact Google Limited Use statement.

> **Deployment Note:** `website/` updates have been made locally in the repository and have **not** been deployed to Cloudflare Workers/Pages. Deploy the updated `website/` folder after reviewing so the live HTTPS Privacy Policy matches the app and Google Cloud Console submission.
