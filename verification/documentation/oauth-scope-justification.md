# GGSMails — Google OAuth Scope Audit & Justification

**Source of Truth:** `src-tauri/src/sync/oauth.rs` (`GMAIL_SCOPES`, lines 24–36)  
**Audit Date:** December 29, 2026  
**Live-Safe Note:** No new or unverified scopes were added. Existing scope strings are preserved verbatim to stay synchronized with Google Cloud Console until any approved lockstep removal.

---

## Complete Audited OAuth Scope Table

| # | Exact Scope URL | Classification | Source Code Consumer | Status | Narrower Scope Possible? | Production Necessity |
|---|---|---|---|---|---|---|
| 1 | `https://www.googleapis.com/auth/gmail.modify` | Restricted | `src-tauri/src/sync/gmail.rs` (`get_profile`, `list_send_as`, `get_messages_total`, `list_history`, `list_messages`, `get_message`, `get_thread_messages`, `set_read_state`, `modify_labels`, `list_labels_api`, `create_label_api`, `trash_message`, `untrash_message_api`, `archive_message`, `set_starred`, `move_to_spam`, `move_message` to Inbox, `create_draft`, `update_draft`, `delete_draft`, `list_drafts`) | Implemented & working | **No** (`gmail.readonly` cannot modify labels, read/unread state, archive, star, trash, or drafts) | **Required** |
| 2 | `https://www.googleapis.com/auth/gmail.send` | Restricted | `src-tauri/src/sync/gmail.rs` (`send_new_email`, `send_reply`, `send_raw_mime`) | Implemented & working | **No** (sending composed mail and replies requires `gmail.send`) | **Required** |
| 3 | `https://www.googleapis.com/auth/calendar.events` | Sensitive | `src-tauri/src/sync/gmail_calendar.rs` (list/fetch events, create event, update/delete event, RSVP responses) | Implemented & working | **No** (read/write event operations require `calendar.events`) | **Required** (if Calendar sync remains enabled) |
| 4 | `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Sensitive | `src-tauri/src/sync/gmail_calendar.rs` (`calendarList.list` for secondary/shared calendars & colors) | Implemented & working | **No** (`calendar.events` does not grant `calendarList.list`; broader `calendar.readonly` is intentionally omitted) | **Required** (if Calendar sync remains enabled) |
| 5 | `https://www.googleapis.com/auth/userinfo.email` | Basic / Non-sensitive | **Not directly called in current source.** Account email is read from Gmail `users/me/profile` (`gmail.modify`). | **Unused directly** | Yes — removable in lockstep with Cloud Console | Optional cleanup candidate |
| 6 | `https://www.googleapis.com/auth/userinfo.profile` | Basic / Non-sensitive | **Not directly called in current source.** Display name is read from Gmail `users/me/settings/sendAs` (`gmail.modify`). | **Unused directly** | Yes — removable in lockstep with Cloud Console | Optional cleanup candidate |

---

## Least-Privilege Verification Checks

- `https://www.googleapis.com/auth/gmail.readonly`: **NOT requested** (verified by unit test `gmail_scopes_omit_redundant_readonly` in `src-tauri/src/sync/oauth.rs`). `gmail.modify` already covers full read access.
- `https://www.googleapis.com/auth/calendar.readonly` and `https://www.googleapis.com/auth/calendar`: **NOT requested** (verified by unit test `gmail_scopes_omit_broad_calendar_readonly` in `src-tauri/src/sync/oauth.rs`).
- `https://mail.google.com/`: **NOT requested** (avoids permanent unrecoverable delete permissions; GGSMails uses `messages.trash` rather than `messages.delete`).

---

## Recommended Copy-Ready Justifications for Google Cloud Console

### `https://www.googleapis.com/auth/gmail.modify`
Used to read emails and message metadata locally for multi-account inbox viewing, full conversation threads, search, and recruitment categorization, and to execute user-initiated two-way Gmail organization operations including applying/removing labels (`users.messages.modify`, `users.labels`), archiving (removing `INBOX`), starring (`STARRED`), marking read/unread (`UNREAD`), moving to Trash (`users.messages.trash`), restoring (`untrash`), and managing drafts. `gmail.readonly` cannot perform any of these write operations, and `gmail.readonly` is intentionally omitted because `gmail.modify` already includes read access.

### `https://www.googleapis.com/auth/gmail.send`
Used exclusively to send new emails, replies, reply-all messages, and forwards composed by the user inside the GGSMails desktop application directly through their authorized Gmail account (`users.messages.send`).

### `https://www.googleapis.com/auth/calendar.events`
Used to display the user's calendar events alongside recruitment emails, create and delete interview/meeting events, and send RSVP responses to invitations directly through the Google Calendar API.

### `https://www.googleapis.com/auth/calendar.calendarlist.readonly`
Used solely to list the user's subscribed Google Calendars (names and colors) so they can toggle visibility per calendar. Event contents are accessed through `calendar.events`; broader `calendar.readonly` is deliberately omitted.

### Lockstep Cleanup Recommendation (Before Final Approval, Only Together with Cloud Console)
1. **`userinfo.email` & `userinfo.profile`**: Neither `oauth2/v2/userinfo` nor People API is called in the Rust backend; Gmail's `users/me/profile` and `users/me/settings/sendAs` already supply email address and display name. If you decide to remove them, remove them from both `GMAIL_SCOPES` in `src-tauri/src/sync/oauth.rs` **and** Google Cloud Console at the same time (never out of sync).
2. **Calendar scopes (`calendar.events`, `calendar.calendarlist.readonly`)**: If GGSMails is submitted strictly as a Gmail-only client and Calendar UI is not demonstrated, remove Calendar scopes in lockstep with Google Cloud Console and the Privacy Policy to minimize review surface. Otherwise, demonstrate both Calendar scopes in the verification video.
