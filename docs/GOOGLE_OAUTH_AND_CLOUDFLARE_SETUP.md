# Google OAuth Verification, Cloudflare Pages & Direct Windows Distribution Guide

This guide covers publishing **GGSMails** as a standalone Windows desktop application using **one publisher-managed Google Desktop OAuth application**, **free Cloudflare Pages (`*.pages.dev`) hosting**, and **GitHub Releases**.

---

## Part 1 — Free Cloudflare Pages (`.pages.dev`) vs Google OAuth Authorized Domains (Read First)

You can host the entire `website/` folder (`index.html`, `privacy.html`, `terms.html`, `docs.html`, `download.html`, `contact.html`, `update/latest.json`) on **Cloudflare Pages' Free Plan** at **\$0/month** with automatic HTTPS on `https://<your-project>.pages.dev`.

### Important Google OAuth Limitation with `.pages.dev`
1. `pages.dev` is listed on the **Public Suffix List (PSL)** because Cloudflare owns `pages.dev`, not you.
2. In **Google Search Console**, you cannot verify a `.pages.dev` *Domain* property (no DNS TXT access on the root suffix), **only a URL-prefix property** (e.g., `https://<your-project>.pages.dev/`) via HTML `<meta name="google-site-verification" ... />` tag or uploaded verification file.
3. **Critical Caveat for Public Gmail Verification:** Google Cloud's **Authorized Domains** validator and **OAuth Public App Review** frequently **reject shared hosting public suffixes (`*.pages.dev`, `*.github.io`)** when submitting a public app for verification, and Gmail's restricted scopes (`gmail.modify`, `gmail.send`) also require a **CASA Tier 2 security assessment**.
4. **Zero-Cost Alternative vs Unrestricted Public Distribution:**
   - **Zero-Cost Option (Friends & Up to 100 Users — \$0):** Keep Google OAuth in **Testing** publishing status and add up to **100 Gmail addresses** as Test Users in Google Cloud Console. This requires **zero domain purchase, zero Google OAuth verification, and zero CASA fees**. Users sign in via Google OAuth PKCE cleanly (and reconnect every ~7 days due to Testing-mode token expiry).
   - **Attempt Free Subdomain Verification:** Verify `https://<your-project>.pages.dev/` in Google Search Console via the HTML meta tag in `website/index.html`, enter `<your-project>.pages.dev` in Authorized Domains, and submit verification.
   - **If Google Rejects `.pages.dev` for Public Distribution:** You must attach an owned custom domain (`YOUR_DOMAIN.com`) to Cloudflare Pages, verify it in Google Search Console via DNS TXT on Cloudflare DNS, and complete Google's restricted-scope + CASA Tier 2 review.

---

## Part 2 — Step-by-Step Publisher Google Cloud OAuth Setup

End users **never** create Google Cloud projects or configure `EMAILOPS_GMAIL_CLIENT_ID`. You configure **one publisher Google Cloud project**:

1. **Create a Google Cloud Project**: Go to Google Cloud Console → *New Project* → name it `GGSMails` (or your chosen app name).
2. **Enable Gmail API**: *APIs & Services → Library → Gmail API → Enable*.
3. **Enable Google Calendar API**: Search and enable **Google Calendar API** (GGSMails syncs calendar events and calendar lists using `sync/gmail_calendar.rs`).
4. **Configure External Audience**: *Google Auth Platform / OAuth consent screen → Audience → User Type: External*. Start in **Testing** mode (add test users if sharing before full verification).
5. **Configure Application Branding**:
   - App name: `GGSMails`
   - User support email: your real `[SUPPORT_EMAIL]`
   - Upload app logo (`src-tauri/icons/128x128.png`).
6. **Add Authorized Domains**:
   - Add `<your-project>.pages.dev` (if verified via Search Console URL-prefix) **or** `YOUR_DOMAIN.com` (recommended if publishing publicly).
7. **Configure App Links**:
   - Application home page: `https://<your-project>.pages.dev/` (or `https://YOUR_DOMAIN.com/`)
   - Privacy policy link: `https://<your-project>.pages.dev/privacy.html`
   - Terms of service link: `https://<your-project>.pages.dev/terms.html`
8. **Configure Developer Contact Information**: Enter your real `[SUPPORT_EMAIL]`.
9. **Add Exact OAuth Scopes Used by GGSMails** *(must match `src-tauri/src/sync/oauth.rs` `GMAIL_SCOPES` exactly)*:
   - `https://www.googleapis.com/auth/gmail.modify`
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
   *(Do NOT add `gmail.readonly` or broad `calendar.readonly`; they are omitted on purpose for narrowest-scope compliance.)*
10. **Create Desktop OAuth Client**:
    - *Clients → Create Client → Application type: Desktop app* → name `GGSMails Windows Desktop`.
    - Copy the generated **Client ID** (`*.apps.googleusercontent.com`) and **Client Secret**.
    - *Security note:* Per RFC 8252 §6 and `src-tauri/src/sync/oauth.rs`, desktop OAuth client secrets are **not confidential** because binaries can be inspected. Security relies on **PKCE (S256)**, per-request CSRF `state`, loopback redirect validation (`127.0.0.1`), and **Windows Credential Manager (DPAPI)** token storage on each user's PC.
11. **Configure Production Build Credentials**:
    - Never commit `.env.local` or secrets to Git.
    - Store `EMAILOPS_GMAIL_CLIENT_ID` and `EMAILOPS_GMAIL_CLIENT_SECRET` in **GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`).
    - When building locally for distribution, set them in shell environment variables so `src-tauri/build.rs` bundles them at compile time.
12. **Testing Mode vs Publishing Status vs Google Verification**:
    - **Testing Mode**: Up to 100 manually added Google accounts; refresh tokens expire in 7 days; no Google review needed.
    - **Publish App (In Production)**: Removes the 100-user Testing cap **for unverified screens**, **BUT does NOT grant unrestricted Gmail access!** Without completing verification, users still see *"Google hasn't verified this app"* and strict user caps apply on Restricted Scopes (`gmail.modify`, `gmail.send`).
13. **Submit Google OAuth Verification**:
    - Upload scope justifications for Gmail + Calendar scopes (copy-ready explanations are in `website/privacy.html`).
    - Record a clear YouTube (unlisted) verification demo video using `docs/google-oauth-demo-video-script.md` showing Client ID in the browser OAuth URL bar, consent screen, and live Gmail sync/send/calendar features.
14. **Respond to Google Verification & CASA Requests**:
    - Ensure Privacy Policy links on your homepage and consent screen match character-for-character and are publicly accessible via HTTPS without login walls.
    - Follow Google Trust & Safety assessor instructions for **CASA Tier 2** (`gmail.modify` / `gmail.send` Restricted Scope verification).

---

## Part 3 — Deploying `website/` to Cloudflare Pages (Free Tier)

1. Before deploying, replace these placeholders inside `website/`:
   - `website/download.html` & `website/update/latest.json`: replace `YOUR_GITHUB_ORG/YOUR_REPO` with your GitHub repository slug (e.g., `alice/ggsmails`).
   - `website/privacy.html`, `website/terms.html`, `website/contact.html`: replace `[PUBLISHER_NAME]`, `[SUPPORT_EMAIL]`, and `[BUSINESS_CONTACT]`.
   - `website/index.html`: if verifying in Google Search Console, paste your verification `<meta name="google-site-verification" ... />` tag.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages**:
   - **Upload directly** (drag-and-drop `website/`) **OR connect GitHub repo**:
     - **Production branch**: `main`
     - **Framework preset**: `None`
     - **Build command**: *(leave empty)*
     - **Build output directory**: `website`
3. Cloudflare automatically assigns `https://<your-project>.pages.dev` with automatic **HTTPS**.
4. *(Optional Custom Domain later)*: Under *Pages → Custom domains → Set up a custom domain*, add `YOUR_DOMAIN.com` (Cloudflare configures SSL/TLS automatically).

---

## Part 4 — Building Windows Installer, SHA-256 & Auto-Updates

### Option A — Automated GitHub Releases Workflow (Recommended)
1. Add GitHub Secrets: `EMAILOPS_GMAIL_CLIENT_ID`, `EMAILOPS_GMAIL_CLIENT_SECRET`.
2. Push tag `v0.7.0`, then run **Actions → Distribute GGSMails Windows** (`.github/workflows/distribute-windows.yml`) passing:
   - `tag_name`: `v0.7.0`
   - `site_url`: `https://<your-project>.pages.dev` (or `https://YOUR_DOMAIN.com`)
3. Download `latest.json` from the generated Draft GitHub Release, commit it to `website/update/latest.json`, deploy `website/` to Cloudflare Pages, and click **Publish release** on GitHub!

### Option B — Local Windows Build Command
```powershell
$env:EMAILOPS_GMAIL_CLIENT_ID = "your-client-id.apps.googleusercontent.com"
$env:EMAILOPS_GMAIL_CLIENT_SECRET = "your-client-secret"
$env:GGSMAILS_SITE_URL = "https://<your-project>.pages.dev"
$env:VITE_SITE_URL = "https://<your-project>.pages.dev"
$env:GGSMAILS_GITHUB_REPO = "YOUR_GITHUB_ORG/YOUR_REPO"
$env:VITE_GITHUB_REPO = "YOUR_GITHUB_ORG/YOUR_REPO"

$env:CARGO_TARGET_DIR = "C:\ct"
$env:CMAKE_GENERATOR = "Ninja"
$env:CFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"
$env:CXXFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"

npm ci
npm run tauri build -- --bundles nsis
Get-FileHash C:\ct\release\bundle\nsis\GGSMails_0.7.0_x64-setup.exe -Algorithm SHA256
```

- **Auto-Update Behavior (`src-tauri/src/services/updates.rs`)**:
  - Fetches `https://<GGSMAILS_SITE_URL>/update/latest.json` (defaults to `https://getemailops.com/update/latest.json` if `GGSMAILS_SITE_URL` was not set at build time).
  - Preserves exact manifest fields (`tag_name`, `html_url`, `windows_installer_url`, `windows_installer_sha256`, `release_notes`).
  - Only permits HTTPS downloads from your configured GitHub repo `/releases/` or configured site `/releases/` path, and rejects any download whose SHA-256 hash does not match `windows_installer_sha256`.
