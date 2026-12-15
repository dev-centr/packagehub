<#
.SYNOPSIS
  Stage the installer payload (dist/payload) from release builds of the engine and the desktop app.

.DESCRIPTION
  1. dub build --build=release --compiler=ldc2 (in engine/)   -> pkghub.exe (engine and CLI)
  2. cargo tauri build --no-bundle (in this folder)           -> PackageHub.exe (Tauri app, no installer)
  3. Copies both, plus LICENSE, into dist/payload/ as installer.kdl expects.
  Then: scripts/build-installer.ps1 runs Ibex over the payload.

  The build id (PKGHUB_BUILD_ID) is the short commit id, so About and the debug dump say which commit built the app.
  -SkipEngine / -SkipDesktop reuse an earlier build of that half.
#>
[CmdletBinding()]
param(
  [switch]$SkipEngine,
  [switch]$SkipDesktop
)
$ErrorActionPreference = "Stop"
$app = Split-Path -Parent $PSScriptRoot
$repo = (& git -C $app rev-parse --show-toplevel).Trim()
$payload = Join-Path $app "dist\payload"

$sha = (& git -C $app rev-parse HEAD).Trim()
if (-not $env:PKGHUB_COMMIT_SHA) { $env:PKGHUB_COMMIT_SHA = $sha }
if (-not $env:PKGHUB_BUILD_ID) { $env:PKGHUB_BUILD_ID = $sha.Substring(0, 12) }

if (-not $SkipEngine) {
  Push-Location (Join-Path $app "engine")
  try {
    & dub build --build=release --compiler=ldc2
    if ($LASTEXITCODE -ne 0) { throw "dub build failed" }
  } finally { Pop-Location }
}
if (-not $SkipDesktop) {
  Push-Location $app
  try {
    # No frozen lockfile: the desktop resolves current versions on every install.
    & pnpm.cmd install --no-frozen-lockfile
    if ($LASTEXITCODE -ne 0) { throw "pnpm install failed" }
    & cargo tauri build --no-bundle
    if ($LASTEXITCODE -ne 0) { throw "cargo tauri build failed" }
  } finally { Pop-Location }
}

# CARGO_TARGET_DIR moves Cargo's build output (for example to a drive with room); the default is src-tauri\target.
$targetDir = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $app "src-tauri\target" }
$exe = Join-Path $targetDir "release\packagehub-desktop.exe"
$engine = Join-Path $app "engine\pkghub.exe"
foreach ($f in @($exe, $engine)) { if (-not (Test-Path $f)) { throw "Missing build output: $f" } }
# Create the payload only now: the interface build empties dist/ (Vite outDir), which would delete it.
New-Item -ItemType Directory -Force -Path (Join-Path $payload "engine") | Out-Null
Copy-Item -Force $exe (Join-Path $payload "PackageHub.exe")
Copy-Item -Force $engine (Join-Path $payload "engine\pkghub.exe")
$license = Join-Path $repo "LICENSE"
if (Test-Path $license) { Copy-Item -Force $license (Join-Path $payload "LICENSE") }
Write-Host "Payload staged at $payload (build $env:PKGHUB_BUILD_ID)"


