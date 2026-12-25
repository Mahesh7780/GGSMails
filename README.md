# GGSMails

**GGSMails (`v0.7.0`)** is a local-first Windows desktop email and AI-powered recruitment management application designed around a familiar Gmail Desktop interface.

- **Repository**: [https://github.com/Mahesh7780/GGSMails](https://github.com/Mahesh7780/GGSMails)
- **Website (Cloudflare)**: [https://ggsmails.mahesh7780376316.workers.dev](https://ggsmails.mahesh7780376316.workers.dev)
- **Releases**: [https://github.com/Mahesh7780/GGSMails/releases/latest](https://github.com/Mahesh7780/GGSMails/releases/latest)
- **Maintainer**: Mahesh7780 (`mahesh7780376316@gmail.com`)

---

## Download App (Windows)

[![Download GGSMails v0.7.0](https://img.shields.io/badge/Download-GGSMails_v0.7.0_for_Windows-1a73e8?style=for-the-badge&logo=windows)](https://github.com/Mahesh7780/GGSMails/releases/download/v0.7.0/GGSMails_0.7.0_x64-setup.exe)

| Detail | Value |
| --- | --- |
| **Installer** | [GGSMails_0.7.0_x64-setup.exe](https://github.com/Mahesh7780/GGSMails/releases/download/v0.7.0/GGSMails_0.7.0_x64-setup.exe) |
| **Version** | `v0.7.0` |
| **File Size** | 109.7 MiB (`115,068,310` bytes) |
| **Requirements** | Windows 10 or Windows 11 (64-bit), 4 GB+ RAM (8 GB+ recommended for local AI), 500 MB free disk |
| **SHA-256** | `aa406e8b8696e05db723f393abadd2535f23c6956808e440db757284d3600885` |

All releases are also available on the [Releases page](https://github.com/Mahesh7780/GGSMails/releases).

### Install & Verify

1. Download [GGSMails_0.7.0_x64-setup.exe](https://github.com/Mahesh7780/GGSMails/releases/download/v0.7.0/GGSMails_0.7.0_x64-setup.exe) and double-click to run the setup wizard.
2. *(Optional)* Verify the checksum in PowerShell:
   ```powershell
   Get-FileHash .\GGSMails_0.7.0_x64-setup.exe -Algorithm SHA256
   ```

---

## Key Capabilities Built Into GGSMails

1. **Multi-Gmail Two-Way Integration (Google OAuth 2.0 + PKCE)**
   - Connect multiple personal and Workspace Gmail accounts securely without storing passwords.
   - Tokens are encrypted per Windows user via **Windows Credential Manager (DPAPI)**.
   - Full two-way sync across read/unread, star/unstar, important markers, archive, Trash, Gmail labels, and outgoing replies/forwards.
   - Revoking and deleting an account cleanly removes local account emails and orphaned recruitment records.

2. **Gmail Desktop UI with Light & Dark Themes**
   - Fixed Gmail top search header (`src/components/TopBar/GmailTopBar.tsx`) with a 15-field Global Advanced Search popover and Account Switcher.
   - Expandable/collapsible left navigation rail (`src/components/Sidebar/Sidebar.tsx`).
   - Compact email rows with quick hover actions (`Archive`, `Delete`, `Mark Read/Unread`, `Snooze`), dedicated spacious email reading view, and inline Reply / Reply All / Forward composer below messages.

3. **AI-Powered Recruitment Pipeline & Candidate Management**
   - Automatically classifies emails across **10 recruitment stages** (`Assessments`, `Interviews`, `Screening`, `Acknowledgement`, `Background Verification`, `Rejection`, `Offer Letter`, `Onboarding`, `Application Received`, `Other`) with confidence scores, manual correction learning, and full classification history.
   - Identifies candidates and job requisitions without confusing recruiters or automated ATS no-reply senders with candidates, deduplicates by normalized email across connected Gmail accounts, tracks multiple job applications separately, and builds chronological candidate timelines.
   - Exports filtered candidate datasets to **CSV** and **Excel (.xlsx)**.

4. **5-Screen First-Time Onboarding & Independent Local Storage**
   - Guided onboarding: **Welcome → Connect Gmail Accounts → Import Email History (`7d` / `30d` / `90d` / `1y` / `All` / `Custom`) → AI Classification → Recruitment Dashboard**.
   - Every installation maintains an isolated local SQLite database under `%APPDATA%\com.emailops.app` (no shared multi-user database).

---

## Documentation

- **[Complete GGSMails Application Documentation](docs/GGSMAILS_COMPLETE_DOCUMENTATION.md)** — Full functional, architectural, database, AI, security, build, and usage guide.
- **[Google OAuth & Cloudflare Pages Setup](docs/GOOGLE_OAUTH_AND_CLOUDFLARE_SETUP.md)** — Step-by-step guide for Google Cloud Desktop OAuth setup, `pages.dev` limitations vs Verification, Cloudflare Pages free hosting, and GitHub Releases.
- **[Static Website Source](website/index.html)** — `index.html`, `download.html`, `docs.html`, `privacy.html`, `terms.html`, `contact.html`, and `update/latest.json`.

---

## License

Apache License, Version 2.0 ([LICENSE](LICENSE)).
