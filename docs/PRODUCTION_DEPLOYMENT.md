# GGSMails (EmailOps) — Production Deployment, OAuth Verification & Build Guide

This guide covers everything needed for the publisher to configure Google OAuth for public distribution, pass Google's Gmail restricted-scope verification, build and sign the Windows NSIS installer, and publish the download website and update manifest.

---

## 1. Architecture Overview (Multi-User Isolation)

- **100% Local-First Desktop Installs**: Each Windows user who downloads and runs `GGSMails_<version>_x64-setup.exe` installs per-user under `%LOCALAPPDATA%\GGSMails`.
- **Isolated Storage**: All SQLite tables (emails, candidates, classifications, notes, settings, sync logs) and attachments reside under `%APPDATA%\com.emailops.app` (or a custom directory selected by that user).
- **Protected Credentials**: Gmail OAuth 2.0 refresh tokens are encrypted per Windows user using Windows Credential Manager (DPAPI) via `src-tauri/src/services/keychain.rs`. No central database holds multiple users' emails or tokens.

---

## 2. Publisher-Managed Google OAuth 2.0 Configuration

End users **never** create a Google Cloud project or set environment variables. Instead, the publisher embeds the OAuth client at release compile time (`src-tauri/build.rs` -> `option_env!`).

### Step A — Google Cloud Console Setup

1. Create a Google Cloud Project dedicated to **GGSMails / EmailOps**.
2. Enable **Gmail API**, **Google Calendar API**, and **Google People / Userinfo**.
3. Configure **OAuth consent screen**:
   - **User Type**: External
   - **App name**: GGSMails (or EmailOps)
   - **Support email**: `support@getemailops.com`
   - **App domain & Verified domains**: Register your domain (`getemailops.com`) in Google Search Console.
   - **Authorized links**:
     - Application home page: `https://getemailops.com/`
     - Privacy policy link: `https://getemailops.com/privacy.html` (template provided in `website/privacy.html`)
     - Terms of service link: `https://getemailops.com/terms.html` (template provided in `website/terms.html`)
4. **Scopes** (exact narrowest list enforced in `src-tauri/src/sync/oauth.rs`):
   - `https://www.googleapis.com/auth/gmail.modify` (includes read + label/archive/star/trash without redundant `gmail.readonly`)
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
5. **Create Credentials → OAuth client ID → Desktop app**:
   - Loopback redirects (`http://127.0.0.1:<port>`) are handled automatically with PKCE (`S256`) + per-request CSRF `state`.

### Step B — Security Handling Note (Desktop Public Client)

- Google Desktop OAuth clients may include a non-confidential `client_secret` emitted by Google Cloud Console. **Never treat an embedded desktop secret as a security boundary**: GGSMails enforces PKCE (`S256`), strict CSRF `state` verification, and loopback host validation (`127.0.0.1` / `localhost`) on every authorization code exchange.

### Step C — Google Verification Readiness

Before clicking **Publish App** for unlimited External users:
- Deploy `website/` (`index.html`, `download.html`, `docs.html`, `privacy.html`, `terms.html`) to your verified domain.
- Record and submit the OAuth scope demo video (script in `docs/google-oauth-demo-video-script.md`) showing the 5-screen onboarding -> consent screen -> Gmail two-way sync -> recruitment categorization.
- Complete the **CASA Tier 2 Security Assessment** required for restricted `gmail.modify` / `gmail.send` scopes.
- While Google verification is pending, end users see clear guidance in Onboarding & Account connection dialogs rather than developer error messages.

---

## 3. Building the Windows Installer (`GGSMails_0.7.0_x64-setup.exe`)

### Prerequisites on Build Machine

- Node.js 20+ & npm
- Rust (`rustup`, stable toolchain)
- Windows MSVC or MinGW-w64 toolchain (`cmake`, `ninja`)
- Optional code-signing certificate (Authenticode / Certum via `.github/workflows/release.yml`)

### Local Production Build (with Bundled Publisher OAuth Client)

Set publisher OAuth credentials in your build environment (never commit real secrets to Git):

```powershell
$env:EMAILOPS_GMAIL_CLIENT_ID = "your-published-client-id.apps.googleusercontent.com"
$env:EMAILOPS_GMAIL_CLIENT_SECRET = "your-desktop-client-secret"
$env:EMAILOPS_OUTLOOK_CLIENT_ID = "your-azure-public-client-id" # optional
```

Build the Windows NSIS installer:

```powershell
$env:CARGO_TARGET_DIR = "C:\ct"
$env:CMAKE_GENERATOR = "Ninja"
$env:CFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"
$env:CXXFLAGS = "-D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000000"
npm ci
npm run tauri build -- --bundles nsis
```

Artifact output:
- `C:\ct\release\bundle\nsis\GGSMails_0.7.0_x64-setup.exe` (copy to `release\GGSMails_0.7.0_x64-setup.exe`)

Generate SHA-256 checksum for distribution:

```powershell
Get-FileHash .\release\GGSMails_0.7.0_x64-setup.exe -Algorithm SHA256
```

---

## 4. Publishing the Website & Auto-Update Manifest

1. Upload the signed installer `GGSMails_0.7.0_x64-setup.exe` to GitHub Releases (`v0.7.0`) or your HTTPS release CDN (`https://getemailops.com/releases/...`).
2. Update `website/download.html` and `website/update/latest.json` with:
   - Exact `tag_name` (`v0.7.0`)
   - Exact `windows_installer_url` (must match `https://github.com/emailops/emailops/releases/...` or `https://getemailops.com/releases/...`)
   - Exact 64-character lowercase `windows_installer_sha256`
   - Release notes & file size
3. Deploy the `website/` folder statically to GitHub Pages, Cloudflare Pages, Vercel, Netlify, or AWS Amplify.
4. In-app users running **Settings → About → Check for updates** will receive the update notice, download the installer, and automatically verify its SHA-256 hash before opening it.

---

## 5. Local Database Backup, Restore & Upgrade Safety

- **Upgrades**: The per-user NSIS installer (`installMode: currentUser`) upgrades application binaries in `%LOCALAPPDATA%\GGSMails` without touching `%APPDATA%\com.emailops.app`.
- **Backups**: Users can create or restore SQLite snapshots cleanly in **Settings → Data & Backups**, and WAL journaling protects against crashes or unexpected power loss.
