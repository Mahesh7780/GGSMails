# Record the actual Windows desktop to verification/demo/GGS-Mail-Google-OAuth-Verification.mp4
# Uses FFmpeg gdigrab with 1920x1080 (16:9) H.264 yuv420p output suitable for YouTube Unlisted upload.
# Press 'q' in the FFmpeg console window (or send 'q' via stdin) to cleanly finalize the MP4.

param(
    [string]$OutputPath = (Join-Path $PSScriptRoot "GGS-Mail-Google-OAuth-Verification.mp4"),
    [int]$Framerate = 20,
    [int]$DurationSeconds = 0
)

$ErrorActionPreference = "Stop"

$ff = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source
if (-not $ff) {
    $ff = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages" -Filter "ffmpeg.exe" -Recurse -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $ff) {
    throw "ffmpeg.exe not found. Install via: winget install --id Gyan.FFmpeg --exact"
}

$OutputDir = Split-Path -Parent $OutputPath
if ($OutputDir) {
    New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
}

$args = @(
    "-y",
    "-f", "gdigrab",
    "-framerate", "$Framerate",
    "-draw_mouse", "1",
    "-i", "desktop"
)
if ($DurationSeconds -gt 0) {
    $args += @("-t", "$DurationSeconds")
}
$args += @(
    "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "20",
    "-movflags", "+faststart",
    $OutputPath
)

Write-Host "Recording desktop to: $OutputPath" -ForegroundColor Green
Write-Host "Press 'q' to stop and finalize the MP4." -ForegroundColor Yellow
& $ff @args
