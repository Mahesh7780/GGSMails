# GGSMails — Security & Google User Data Protection Audit

**Audit Date:** December 29, 2026  
**Scope:** Desktop client (`src-tauri/src/`, `src/`), OAuth implementation, OS credential vault, local SQLite DB, network layer, logging, and HTML email rendering.

---

## 1. OAuth Token Protection (`src-tauri/src/sync/oauth.rs`, `services/secrets_vault.rs`, `services/keychain.rs`, `services/accounts.rs`)

| Check | Result | Evidence / Details |
|---|---|---|
| Encryption at rest (release builds) | **PASS** | Uses `keyring` crate native store (`Windows Credential Manager` / DPAPI on Windows) wrapped in `ChunkedKeychain` (generation-versioned chunks under the 2560-byte UTF-16 limit). Plaintext SQLite `dev_tokens` is strictly gated behind `cfg!(debug_assertions)`. |
| Memory zeroization | **PASS** | `OAuthTokens` derives `zeroize::Zeroize` and `zeroize::ZeroizeOnDrop` (`src-tauri/src/models/mod.rs:243`). Vault JSON is wrapped in `zeroize::Zeroizing` (`secrets_vault.rs:79, 98`). |
| Debug/log redaction | **PASS** | Custom `std::fmt::Debug` on `OAuthTokens` prints `Redacted(bool)` instead of bearer token values. No `logger::log` / `eprintln!` / `println!` calls print `access_token`, `refresh_token`, or Authorization headers. |
| Never exposed in UI | **PASS** | `get_oauth_readiness` and `get_connected_accounts_privacy_status` return booleans and counts only—never client secrets, access tokens, refresh tokens, or IMAP passwords. |
| Expired / revoked token handling | **PASS** | Per-account singleflight refresh (`refresh_oauth_tokens_singleflight`). Only provider `invalid_grant` / `interaction_required` / `consent_required` marks `AuthError` requiring re-auth; transient network/5xx errors retry safely without leaking tokens. |
| Account credential isolation | **PASS** | Vault entries are keyed by `(service, account_id)`. `store_tokens` refuses to recreate tokens if the account row no longer exists. Unit test `disconnect_preserves_local_emails_and_isolates_other_accounts` verifies Account B tokens stay intact when Account A is disconnected. |
| PKCE & CSRF protection | **PASS** | `authorization_url` always attaches PKCE `S256` challenge and random CSRF `state` token (RFC 8252 §6). Loopback redirect validates exact `state` match before accepting code or error. |
| Callback HTML escaping | **HARDENED** | Added `escape_html()` in `src-tauri/src/sync/oauth.rs::error_response()` for defense in depth. |

---

## 2. Local Database & Filesystem Security (`src-tauri/src/db/accounts.rs`, `services/accounts.rs`)

| Check | Result | Evidence / Details |
|---|---|---|
| Per-user OS isolation | **PASS** | Local SQLite DB lives in `%APPDATA%\com.emailops.app` (or user-selected local directory) protected by OS user ACLs. Zero shared cloud database. |
| Multi-account row isolation | **PASS** | Email, draft, attachment, flag, label, sync, and audit rows are scoped by `account_id`. Disconnecting, clearing cache, or deleting local data for one account leaves all other accounts intact (verified by new Rust unit tests). |
| Separate Disconnect vs Delete Local Data | **IMPLEMENTED** | Added `disconnect_account` (revokes Google grant + deletes credentials + disables sync while keeping local emails) and `delete_account_local_data` (purges emails, drafts, labels, attachments, orphaned candidates, and logs for that account only) and `clear_account_cache` (clears disk attachment cache & sync cursors only). |
| Path traversal & symlink protection | **PASS** | `is_safe_account_dir_segment()` + `symlink_metadata()` + `canonicalize()` containment checks prevent escaping `app_data_dir/attachments/` during deletion or size measurement. |
| Optional local app lock | **PASS** | Argon2-hashed local main password available in `Settings → Privacy & Security`. |
| HTML email sanitization | **PASS** | Remote images blocked by default (per-sender allowlist). Email HTML sanitized via DOMPurify and rendered in a sandboxed iframe without `allow-same-origin` or `allow-popups`. |

---

## 3. Network Security (`src-tauri/src/sync/http_client.rs`, `src-tauri/tauri.conf.json`)

| Check | Result | Evidence / Details |
|---|---|---|
| HTTPS/TLS for Google APIs | **PASS** | All Google endpoints use `https://` (`accounts.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, `www.googleapis.com`). |
| Redirect security | **PASS** | Desktop OAuth restricts `redirect_host` strictly to loopback (`127.0.0.1` for Google, `localhost` for Outlook). |
| Timeouts | **PASS** | `CONNECT_TIMEOUT = 10s`, `API_REQUEST_TIMEOUT = 120s`, `MAIL_REQUEST_TIMEOUT = 600s` (prevents hanging sockets). |
| Content Security Policy | **PASS** | `tauri.conf.json` enforces explicit CSP allowlist with `object-src 'none'`, `form-action 'none'`, `frame-ancestors 'none'`. |
| Brand hygiene in logs/notices | **FIXED** | Updated revocation log and Microsoft manual revocation notice strings in `services/accounts.rs` from `EmailOps` to `GGSMails`. |

---

## 4. Logging Audit

Searched `src-tauri/src/**/*.rs` for `access_token`, `refresh_token`, `authorization`, and `bearer` near `log(`, `eprintln!`, `println!`, and `dbg!`.
- **Zero matches** leaking tokens or auth headers into logs.
- `missing_client_id_error()` keeps developer env var names out of user-facing errors.
- New privacy commands log only account IDs, byte counts, and email/attachment counts—never email bodies, subjects, or tokens.

---

## 5. Known Remaining Considerations

1. **AI Backend Reality Check (Important for Accuracy):** This repository contains inherited EmailOps AI modules (`llamacpp`, `ollama`, `openrouter`, and OpenAI-compatible clients). By default, `db.is_ai_enabled()` returns `true` if unset, while remote AI (`OpenRouter` / custom endpoint) requires an explicit user-entered API key and sends `data_collection: "deny"` on OpenRouter requests. Do **not** claim in external docs that AI code does not exist unless those modules are removed or disabled. The updated in-app disclosure and `website/privacy.html` accurately reflect this.
2. **Release Build Verification:** Ensure release builds are compiled **without** `debug_assertions` so Windows Credential Manager (DPAPI) is always active instead of `dev_tokens`.
3. **Code Signing:** `bundle.windows.certificateThumbprint` is currently `null`. Windows SmartScreen / code signing is recommended for production distribution and CASA readiness.
