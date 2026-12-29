# GGSMails — Google OAuth Verification Demo Recording Guide

## Why Manual Interactive Sign-In Is Required
Google's verification team requires an **unsimulated, live recording** of:
1. The actual GGSMails desktop application window (built with your compliance changes).
2. The **real Google OAuth consent screen** in English, with `client_id=` visible in the address bar and **"Show all services"** expanded so every scope is legible.
3. Real Gmail API actions verified inside `mail.google.com` (and `calendar.google.com` if Calendar scopes remain enabled).
4. **No automated browser/script can authenticate to your personal/test Google account**, and OBS Studio / FFmpeg are not currently installed on this workstation.

## Target Output Path
Save the final recording to:
```
verification/demo/GGS-Mail-Google-OAuth-Verification.mp4
```

## Pre-Recording Setup (1920×1080, 16:9, Clean Desktop)
1. **Install recorder** (if not installed):
   - OBS Studio: `winget install OBSProject.OBSStudio`
   - Or use Windows Snipping Tool / Xbox Game Bar (`Win+G`).
2. **Build updated GGSMails release** (so the new `Settings → Privacy & Security → Connected Accounts` and `Privacy & Data Usage` sections appear on camera):
   - Ensure `EMAILOPS_GMAIL_CLIENT_ID`, `EMAILOPS_GMAIL_CLIENT_SECRET`, and `VITE_SITE_URL` are set in your build shell.
   - Run `npm run tauri build -- --bundles nsis` (or `npm run tauri dev` only for local rehearsal — use a release build for Google submission).
3. **Prepare dedicated test Gmail account**:
   - Sign into a dedicated **test Gmail account** in Chrome (keep `mail.google.com` and, if Calendar scopes are kept, `calendar.google.com` open in tabs).
   - Seed 3–5 safe demonstration emails (one unread, one with a thread to reply to). No personal or confidential candidate data!
   - Revoke previous GGSMails access at `https://myaccount.google.com/permissions` so the full OAuth consent screen appears!
4. **Recording Hygiene**:
   - Set Windows Display resolution to `1920×1080` (100%–125% scaling for crisp text).
   - Turn on Windows **Do Not Disturb**, close unrelated apps, hide bookmarks bar / desktop clutter.
   - Set GGSMails language to **English**.
   - Never show passwords, Client Secrets, or OAuth tokens.

## Exact 7-Scene Sequence

### Scene 1 — Launch GGSMails (0:00 – 0:30)
- Launch the installed GGSMails desktop application.
- Show the GGSMails branding, name, main dashboard, and Account Management view.
- Briefly narrate/subtitle the purpose: multi-account Gmail management and recruitment email organization, local-first storage.

### Scene 2 — Connect Gmail Account (0:30 – 2:00)
- Click **Connect Gmail**.
- System browser opens `accounts.google.com` — **hold 3–4 seconds** so `client_id=` is readable in the address bar.
- Choose the dedicated test Gmail account.
- If the unverified-app warning appears, click **Advanced → Go to GGSMails (unsafe)** (keep this in the video!).
- On the consent screen, click **Show all services / Expand** so **every requested scope** is visible in full. Hold 5 seconds and scroll slowly.
- Click **Continue / Allow**, return to GGSMails, and show the account connected and syncing.

### Scene 3 — Read Emails (2:00 – 2:45)
- Open the connected Gmail account inbox in GGSMails.
- Open a safe test email showing sender, recipient, subject, date, and body.
- Show the **same email** side-by-side or switching immediately to `mail.google.com`.

### Scene 4 — Organize Emails (2:45 – 4:15)
- **Labels:** Apply/modify a label on the test email in GGSMails → refresh `mail.google.com` → show the updated label.
- **Archive:** Archive a test email in GGSMails → confirm it left Inbox → refresh `mail.google.com` → confirm it is removed from Inbox (in All Mail).
- **Read/Unread:** Mark an unread email as read (or toggle read/unread) in GGSMails → refresh `mail.google.com` → confirm the read status updated.

### Scene 5 — Send and Reply (4:15 – 5:15)
- **Compose:** Open Compose, send a test message to a safe address → open `mail.google.com` → **Sent** → show the sent message.
- **Reply:** Open an existing test conversation in GGSMails, send a reply → refresh `mail.google.com` → show the reply inside the same thread and in **Sent**.

### Scene 6 — Demonstrate Every Other Requested Scope (5:15 – 6:30)
If Calendar scopes remain in `src-tauri/src/sync/oauth.rs` and Google Cloud Console:
- **`calendar.calendarlist.readonly`:** Open **Calendar** view, show the list of calendars and toggle one off/on.
- **`calendar.events`:** Create a test event in GGSMails → refresh `calendar.google.com` → show it appeared → delete it in GGSMails → refresh `calendar.google.com` → confirm it is gone.
- **`userinfo.email` & `userinfo.profile`:** Show the account email address and display name in the sidebar/Account Switcher (or note lockstep removal recommendation if removed before recording).

### Scene 7 — Disconnect Account & Manage Local Data (6:30 – 7:30)
- Navigate to **Settings → Privacy & Security → Connected Accounts**.
- Briefly scroll past **Privacy & Data Usage** showing the exact Google Limited Use statement.
- Explain clearly that **Disconnecting** (revoking Google access & removing credentials while preserving local emails) is separate from **Deleting Local Data**.
- Click **Disconnect & Revoke Access** on the test account → show the confirmation modal explaining local emails are preserved → confirm.
- Show status updates to **Disconnected** and credentials show **Removed** while a second connected test account (if present) remains **Connected** and unaffected.
- Click **Clear Cache** and/or **Delete Local Data** → show the confirmation dialog → confirm → verify the account's local email count drops to `0` while other connected accounts remain unaffected.

## Recording Report Template (Fill After Recording)
- Video File: `verification/demo/GGS-Mail-Google-OAuth-Verification.mp4`
- Duration: `TBD`
- Resolution / Aspect Ratio: `1920x1080 (16:9)`
- Format: `MP4 (H.264)`
- Scenes Completed: `Scene 1–7`
- Scopes Demonstrated: `gmail.modify`, `gmail.send`, `calendar.events`, `calendar.calendarlist.readonly`, `userinfo.email`, `userinfo.profile`
- Incomplete Scenes / Limitations: `Automated capture not completed in this session because OBS/FFmpeg are not installed and live Google OAuth sign-in requires interactive test-account authentication.`
