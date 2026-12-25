use std::env;
use std::fs;
use std::path::PathBuf;

// Keys forwarded from `.env.local` / `.env` / process env into compile-time
// `option_env!` constants in `src/sync/oauth.rs`. The Outlook secret is
// included so confidential-client setups can bundle it, but it is optional —
// Azure AD public-client (native app) registrations use PKCE and intentionally
// reject any client_secret. Missing/empty values are simply skipped.
const OAUTH_ENV_KEYS: &[&str] = &[
    "EMAILOPS_GMAIL_CLIENT_ID",
    "EMAILOPS_GMAIL_CLIENT_SECRET",
    "EMAILOPS_OUTLOOK_CLIENT_ID",
    "EMAILOPS_OUTLOOK_CLIENT_SECRET",
    "GGSMAILS_SITE_URL",
    "GGSMAILS_GITHUB_REPO",
];

fn main() {
    println!("cargo:rerun-if-changed=../.env.local");
    println!("cargo:rerun-if-changed=../.env");

    for key in OAUTH_ENV_KEYS {
        println!("cargo:rerun-if-env-changed={key}");
        if let Some(value) = resolve_build_env(key) {
            println!("cargo:rustc-env={key}={value}");
        }
    }

    emit_git_build_metadata();
    request_common_controls_v6_for_tests();
    reserve_macos_sized_main_stack_on_windows();
    override_gnu_default_manifest();
    link_ggml_for_windows_gnu();

    // `tauri-build` is an optional build-dependency, enabled only by the `desktop`
    // feature. Headless builds (`--no-default-features`) skip it entirely: there is
    // no tauri.conf.json to process, no capabilities to compile, and no context to
    // generate. Cargo compiles build scripts with the package's feature cfgs, so a
    // plain `#[cfg]` is enough here.
    #[cfg(feature = "desktop")]
    run_tauri_build();
}

/// `tauri_build::build()` with our own Windows application manifest
/// (`windows-app-manifest.xml`), which adds an explicit `asInvoker` execution
/// level to the Common-Controls dependency Tauri's default manifest carries.
/// `app_manifest` replaces the default rather than adding a second manifest
/// resource. Ignored on non-Windows targets. Errors are reported the way
/// `tauri_build::build()` reports them.
#[cfg(feature = "desktop")]
fn run_tauri_build() {
    println!("cargo:rerun-if-changed=windows-app-manifest.xml");
    let windows = tauri_build::WindowsAttributes::new().app_manifest(include_str!("windows-app-manifest.xml"));
    if let Err(error) = tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows)) {
        println!("{error:#}");
        std::process::exit(1);
    }
}

/// Make Windows test binaries load comctl32 **version 6**.
///
/// `rfd` (pulled in by `tauri-plugin-dialog`) imports `TaskDialogIndirect`,
/// which only version 6 exports. Windows picks the version from a side-by-side
/// manifest: without one it loads the version 5 in System32, the import cannot
/// be resolved, and the process dies at load time with
/// STATUS_ENTRYPOINT_NOT_FOUND (0xc0000139) before `main` runs — which is
/// exactly what `cargo test` hit on windows-msvc.
///
/// The app binary is unaffected because `tauri_build::build()` embeds a
/// manifest into it. Cargo's test harnesses get no such manifest, so the
/// dependency is requested here via the linker instead.
///
/// Uses the blanket `rustc-link-arg` rather than `rustc-link-arg-tests`: cargo
/// scopes the latter to `tests/*.rs` integration targets, and the binary that
/// actually failed is the *lib* unit-test harness, which it does not cover.
/// The blanket form therefore also reaches the app binary and the cdylib —
/// harmless, because requesting a side-by-side dependency that the embedded
/// manifest already declares is idempotent.
fn request_common_controls_v6_for_tests() {
    let is_windows = std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows");
    let is_msvc = std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc");
    if !(is_windows && is_msvc) {
        return;
    }

    // Passed to link.exe as a single argument, so the value carries no shell
    // quoting of its own — only the inner single quotes the option's grammar
    // requires.
    println!(
        "cargo:rustc-link-arg=/MANIFESTDEPENDENCY:type='win32' \
         name='Microsoft.Windows.Common-Controls' version='6.0.0.0' \
         processorArchitecture='*' publicKeyToken='6595b64144ccf1df' language='*'"
    );
}

/// Give the Windows app the 8 MiB main-thread stack macOS and Linux give it.
///
/// Tauri builds and spawns every async command's future on the main thread,
/// and copies it several times on the way (`respond_async_serialized` →
/// `async_runtime::spawn` → `tokio::spawn`). link.exe reserves only 1 MB for
/// that thread by default, so a command future that grew was enough for
/// v0.6.10 to die with STATUS_STACK_OVERFLOW (0xc00000fd) the moment a sync
/// started — on Windows only, since the same frames fit in 8 MiB. The task
/// queue no longer inflates those futures (see `services::task_queue`); this
/// keeps the next growth from being a Windows-only crash. Only the main
/// thread's *reservation* changes: every other thread sets its own size, and
/// pages are committed as they are touched.
fn reserve_macos_sized_main_stack_on_windows() {
    let is_windows = std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows");
    let target_env = std::env::var("CARGO_CFG_TARGET_ENV");
    if !is_windows {
        return;
    }
    match target_env.as_deref() {
        Ok("msvc") => println!("cargo:rustc-link-arg-bins=/STACK:8388608"),
        Ok("gnu") => println!("cargo:rustc-link-arg-bins=-Wl,--stack,8388608"),
        _ => {}
    }
}

/// Embed the git short sha and any tags pointing at HEAD so the app can show
/// which commit a non-release build came from (`get_build_info` command).
/// Best-effort: outside a git checkout both vars are empty and the version
/// label degrades to the bare version.
fn emit_git_build_metadata() {
    // HEAD changes on commit/checkout; the tag refs change when tagging.
    println!("cargo:rerun-if-changed=../.git/HEAD");
    println!("cargo:rerun-if-changed=../.git/refs/tags");

    let sha = git_output(&["rev-parse", "--short", "HEAD"]).unwrap_or_default();
    let tags = git_output(&["tag", "--points-at", "HEAD"])
        .map(|out| out.split_whitespace().collect::<Vec<_>>().join(","))
        .unwrap_or_default();
    println!("cargo:rustc-env=EMAILOPS_GIT_SHA={sha}");
    println!("cargo:rustc-env=EMAILOPS_GIT_TAGS={tags}");
}

fn git_output(args: &[&str]) -> Option<String> {
    let out = std::process::Command::new("git").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8(out.stdout).ok()?;
    let trimmed = text.trim().to_string();
    (!trimmed.is_empty()).then_some(trimmed)
}

fn resolve_build_env(key: &str) -> Option<String> {
    env::var(key)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .or_else(|| load_env_file("../.env.local", key))
        .or_else(|| load_env_file("../.env", key))
}

fn load_env_file(path: &str, key: &str) -> Option<String> {
    let path = PathBuf::from(path);
    let contents = fs::read_to_string(path).ok()?;

    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }

        let (candidate_key, raw_value) = trimmed.split_once('=')?;
        if candidate_key.trim() != key {
            continue;
        }

        let value = raw_value.trim().trim_matches('"').trim_matches('\'').to_string();
        if !value.is_empty() {
            return Some(value);
        }
    }

    None
}

/// Suppress MinGW GCC's built-in `default-manifest.o` on `emailops.exe` so it
/// does not collide with `windows-app-manifest.xml` in `.rsrc` merge and shadow
/// Common-Controls v6 (`TaskDialogIndirect`).
fn override_gnu_default_manifest() {
    let is_windows = env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows");
    let is_gnu = env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu");
    if !(is_windows && is_gnu && cfg!(feature = "desktop")) {
        return;
    }
    let Ok(out_dir) = env::var("OUT_DIR") else {
        return;
    };
    let out_path = PathBuf::from(&out_dir);
    let empty_c = out_path.join("empty_manifest.c");
    let dummy_obj = out_path.join("default-manifest.o");
    if fs::write(&empty_c, "").is_err() {
        return;
    }
    let status = std::process::Command::new("x86_64-w64-mingw32-gcc")
        .args(["-c", &empty_c.to_string_lossy(), "-o", &dummy_obj.to_string_lossy()])
        .status();
    if status.map(|s| s.success()).unwrap_or(false) && dummy_obj.is_file() {
        println!("cargo:rustc-link-arg-bin=emailops=-B{}", out_path.display());
    }
}

/// Shadow MinGW's `libstdc++.dll.a` import library with static `libstdc++.a` so
/// `-lstdc++` from both Cargo crates and this build script avoids runtime
/// `libstdc++-6.dll` dependencies without duplicate-symbol conflicts.
fn shadow_static_libstdcxx_for_gnu(lib_dir: &std::path::Path) {
    let Ok(out) = std::process::Command::new("x86_64-w64-mingw32-g++")
        .arg("-print-file-name=libstdc++.a")
        .output()
    else {
        return;
    };
    if !out.status.success() {
        return;
    }
    let src = PathBuf::from(String::from_utf8_lossy(&out.stdout).trim());
    let dst = lib_dir.join("libstdc++.dll.a");
    if src.is_file() {
        let _ = fs::copy(&src, &dst);
    }
}

/// MinGW's CMake produces `ggml.a`, `ggml-cpu.a`, `ggml-base.a` without the `lib`
/// prefix that `llama-cpp-sys-2` searches for, omitting them from link args.
/// Discover them relative to `OUT_DIR`, ensure `lib`-prefixed aliases exist,
/// and emit the static link directives on Windows GNU targets.
fn link_ggml_for_windows_gnu() {
    let is_windows = env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows");
    let is_gnu = env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu");
    if !(is_windows && is_gnu && cfg!(feature = "llamacpp")) {
        return;
    }

    let Ok(out_dir) = env::var("OUT_DIR") else {
        return;
    };
    let build_root = PathBuf::from(&out_dir)
        .ancestors()
        .nth(3)
        .map(|p| p.join("llama-cpp-sys-2"));
    let Some(llama_root) = build_root.filter(|p| p.is_dir()) else {
        return;
    };

    let Ok(entries) = fs::read_dir(&llama_root) else {
        return;
    };
    for entry in entries.flatten() {
        let lib_dir = entry.path().join("out").join("lib");
        if lib_dir.join("ggml.a").is_file() {
            for name in ["ggml", "ggml-base", "ggml-cpu"] {
                let src = lib_dir.join(format!("{name}.a"));
                let dst = lib_dir.join(format!("lib{name}.a"));
                if src.is_file() && !dst.exists() {
                    let _ = fs::copy(&src, &dst);
                }
            }
            shadow_static_libstdcxx_for_gnu(&lib_dir);
            println!("cargo:rustc-link-search=native={}", lib_dir.display());
            println!("cargo:rustc-link-arg=-Wl,--start-group");
            for archive in ["libllama-common.a", "libllama.a", "libggml.a", "libggml-cpu.a", "libggml-base.a"] {
                let p = lib_dir.join(archive);
                if p.is_file() {
                    println!("cargo:rustc-link-arg={}", p.display());
                }
            }
            println!("cargo:rustc-link-arg=-Wl,--end-group");
            println!("cargo:rustc-link-arg=-lstdc++");
            println!("cargo:rustc-link-arg=-lm");
            println!("cargo:rustc-link-arg=-lmingwex");
            println!("cargo:rustc-link-arg=-lmingw32");
            println!("cargo:rustc-link-arg=-lmsvcrt");
            println!("cargo:rustc-link-arg=-l:libpthread.a");
            println!("cargo:rustc-link-arg=-ladvapi32");
            println!("cargo:rustc-link-arg=-lkernel32");
            println!("cargo:rustc-link-arg=-lgcc");
            println!("cargo:rustc-link-arg=-lgcc_eh");
            break;
        }
    }
}
