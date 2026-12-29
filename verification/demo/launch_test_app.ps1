# Launch updated GGSMails release build with an isolated test data directory
# so your existing %APPDATA%\com.emailops.app (real emails) is NOT modified or shown on camera.

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$TestProfile = Join-Path $PSScriptRoot "test-profile"
$ExePath = "C:\ct\release\emailops.exe"

if (-not (Test-Path $ExePath)) {
    throw "Updated release binary not found at $ExePath. Run tauri build --no-bundle first."
}

New-Item -ItemType Directory -Force -Path $TestProfile | Out-Null

# Keep real profile untouched
$env:EMAILOPS_DATA_DIR = $TestProfile
Write-Host "Launching GGSMails (isolated test profile: $TestProfile)..." -ForegroundColor Cyan
Start-Process -FilePath $ExePath -WorkingDirectory (Split-Path $ExePath)
