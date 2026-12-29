# GGSMails — Google OAuth Verification & Authorized Domain Checklist

**Prepared:** December 29, 2026

---

## 1. Completed in Repository

- [x] Audited actual `GMAIL_SCOPES` in `src-tauri/src/sync/oauth.rs`.
- [x] Confirmed `gmail.readonly` and broad `calendar.readonly` / `calendar` scopes are NOT requested.
- [x] Verified OAuth token storage uses OS credential store (Windows Credential Manager / DPAPI) in release builds, `ZeroizeOnDrop`, redacted `Debug`, PKCE S256, CSRF `state`, loopback redirect validation, and HTTPS endpoints.
- [x] Hardened OAuth callback HTML error page with `escape_html()`.
- [x] Updated brand strings in revocation logs/notices from `EmailOps` to `GGSMails`.
- [x] Added backend commands (`get_connected_accounts_privacy_status`, `disconnect_account`, `clear_account_cache`, `delete_account_local_data`) with multi-account isolation and unit tests.
- [x] Added **Settings → Privacy & Security → Connected Accounts** separating disconnect/revoke, cache clearing, and local data deletion with confirmations.
- [x] Added **Settings → Privacy & Security → Privacy & Data Usage** with the exact Google Limited Use statement verbatim.
- [x] Updated `website/index.html` (v0.7.1, Privacy Policy link) and `website/privacy.html` (sections A–G + exact Google Limited Use statement + accurate AI disclosure).
- [x] Created scope justification, security audit, privacy compliance, and checklist documents under `verification/documentation/`.

---

## 2. Manual Authorized Domain & Google Search Console Steps

> **Important:** Google OAuth public verification generally rejects shared hosting public suffix domains (such as `*.workers.dev` or `*.pages.dev`). Currently `.env.production` points to `https://ggsmails.mahesh7780376316.workers.dev`. Use an owned custom root domain (e.g., `yourdomain.com`) for public verification.

1. **Purchase / use a custom root domain** (e.g., `ggsmails.com` or your own domain) and attach it to your HTTPS hosting (Cloudflare Pages / Workers custom domain).
2. **Verify root-domain ownership in Google Search Console:**
   - Open [Google Search Console](https://search.google.com/search-console) → **Add property** → **Domain** (not URL-prefix).
   - Enter your root domain (`yourdomain.com`).
   - Copy the generated DNS `TXT` record (`google-site-verification=...`).
   - Add that `TXT` record at your DNS provider (root `@` record) and click **Verify**.
3. **Add Authorized Domain in Google Cloud Console:**
   - Go to **Google Cloud Console → APIs & Services → Google Auth Platform / OAuth consent screen → Branding**.
   - Add `yourdomain.com` under **Authorized domains**.
4. **Match URLs character-for-character:**
   - Application homepage: `https://yourdomain.com/`
   - Application privacy policy link: `https://yourdomain.com/privacy.html`
   - Terms of service link: `https://yourdomain.com/terms.html`
   - Rebuild the Windows installer with `VITE_SITE_URL=https://yourdomain.com` so the in-app Privacy Policy link matches!
5. **Confirm Branding & Contact:**
   - App name: `GGSMails` (exact match across website, desktop app, and OAuth consent screen).
   - User support email & developer contact email: `mahesh7780376316@gmail.com`.
   - Upload app icon (`src-tauri/icons/128x128.png`).

---

## 3. Manual Google Cloud Console Scope Alignment

Confirm the Data Access / Scopes screen matches `src-tauri/src/sync/oauth.rs` **EXACTLY**:
- `https://www.googleapis.com/auth/gmail.send`
- `https://www.googleapis.com/auth/gmail.modify`
- `https://www.googleapis.com/auth/userinfo.email` *(optional lockstep removal candidate — not directly called)*
- `https://www.googleapis.com/auth/userinfo.profile` *(optional lockstep removal candidate — not directly called)*
- `https://www.googleapis.com/auth/calendar.events` *(must be demonstrated in video if kept)*
- `https://www.googleapis.com/auth/calendar.calendarlist.readonly` *(must be demonstrated in video if kept)*

---

## 4. CASA Tier 2 Assessment Requirements

Because GGSMails requests **restricted Gmail scopes** (`gmail.modify` and `gmail.send`):
- Google Trust & Safety will typically require an annual **CASA (Cloud App Security Assessment) Tier 2** assessment after initial scope/video review.
- Keep your repository, dependency lockfiles, build pipeline, and security audit ready for the authorized assessor (e.g., TAC Security / Bureau Veritas / Google-designated lab).
- **Note on `.workers.dev` / Testing Mode:** While in **Testing** publishing status (up to 100 test users), Google OAuth verification and CASA are not required, though refresh tokens expire every 7 days.

---

## 5. Manual Demo Video Recording & YouTube Upload

- Record the **actual** release build of GGSMails on a clean 1920×1080 desktop using a dedicated test Gmail account (no personal emails/tokens visible).
- Revoke prior access at `https://myaccount.google.com/permissions` before recording so the full consent screen appears.
- Record all 7+ scenes in order (Launch → OAuth Consent fully expanded + client_id visible → Read Emails side-by-side with Gmail → Labels / Archive / Read-Unread reflected in Gmail → Compose & Reply reflected in Gmail Sent → Every other requested scope including Calendar if kept → Settings → Privacy & Security → Connected Accounts Disconnect vs Delete Local Data).
- Upload to YouTube as **Unlisted** and submit the link in Google Cloud Console Verification Center.
