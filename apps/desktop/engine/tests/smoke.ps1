<#
.SYNOPSIS
  End-to-end smoke test of the engine and CLI with a private state dir, a private port, and a fixture broker.
.DESCRIPTION
  Runs headless. Needs a built pkghub.exe in engine/ (dub build --build=release --compiler=ldc2) and Node.
  Add -Live to also read the real broker at https://broker.packagehub.dev (read-only GETs).
#>
param([switch]$Live)
$ErrorActionPreference = "Stop"
$engineDir = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $engineDir $(if ($IsLinux -or $IsMacOS) { "pkghub" } else { "pkghub.exe" })
if (-not (Test-Path $exe)) { throw "Build first: dub build --build=release --compiler=ldc2 ($exe is missing)" }

$state = Join-Path ([IO.Path]::GetTempPath()) ("pkghub-smoke-" + [guid]::NewGuid().ToString("N"))
$env:PKGHUB_STATE_DIR = $state
$env:PKGHUB_HTTP_PORT = "17392"
$env:PKGHUB_BROKER_URL = "http://127.0.0.1:17399"
$env:PKGHUB_CATALOG_URL = "http://127.0.0.1:17399/catalog"
$fake = Start-Process node -ArgumentList @((Join-Path $PSScriptRoot "fake-broker.mjs"), "17399") -WindowStyle Hidden -PassThru
Start-Sleep -Milliseconds 700
$failed = 0
function Check([string]$name, [bool]$ok) {
  if ($ok) { Write-Host "ok   $name" } else { Write-Host "FAIL $name"; $script:failed++ }
}
function Run([string[]]$a) { (& $exe @a 2>&1 | Out-String) }

try {
  Check "version" ((Run @("--version")) -match "PackageHub \d+\.\d+\.\d+")

  $out = Run @("sync")
  Check "sync reads the fixture broker" ($out -match "Read the broker")
  Check "catalog is read live" ($out -match "Catalog source: packagehub")

  $out = Run @("broker")
  Check "broker counts" (($out -match "publishers\s+4") -and ($out -match "failedDeliveries\s+1"))

  $out = Run @("feed")
  Check "feed lists releases newest first" (($out -match "dev-centr/facto-lib\s+v1.4.0") -and ($out.IndexOf("v1.4.0") -lt $out.IndexOf("v0.3.1")))

  $out = Run @("mine")
  Check "mine needs owners first" ($out -match "No owners are set")
  $out = Run @("owners", "dev-centr", "AMDphreak")
  Check "owners are saved lower-case" ($out -match "dev-centr, amdphreak")
  $out = Run @("mine")
  Check "mine lists subscriptions" (($out -match "dev-centr/docs\s+<- dev-centr/facto-lib") -and ($out -match "broken"))

  $out = Run @("follow", "dlang-supplemental/tgc")
  Check "follow" ($out -match "Following")
  $out = Run @("publishers")
  Check "publishers marks followed" ($out -match "\* dlang-supplemental/tgc")

  $out = Run @("inbox")
  Check "inbox has the failed delivery" ($out -match "Delivery failed: dev-centr/facto-lib v1.4.0")
  $out = Run @("inbox", "--all")
  Check "inbox --all marks read" ($out -match "0 unread")

  $out = Run @("catalog", "-q", "scroll")
  Check "catalog search is empty for a library that is not there" (-not ($out -match "scrollama"))
  $out = Run @("catalog", "-q", "dew")
  Check "catalog search finds dew first" (($out -match "(?m)^dew\s") -and ($out.IndexOf("dew") -lt $out.IndexOf("dui")))
  $out = Run @("catalog", "show", "dew")
  Check "catalog show points at Library Toolbox" (($out -match "libtoolbox show dew") -and ($out -match "libtoolbox://library/d/dew"))
  $out = Run @("catalog", "show", "no-such-library")
  Check "unknown library is a clear error" ($out -match "no library with id")

  # HTTP guard: a POST without the client header is refused; sign-in is a documented stub.
  Check "GET /v1/engine" ((Invoke-WebRequest -Uri "http://127.0.0.1:17392/v1/engine" -UseBasicParsing).StatusCode -eq 200)
  $code = 0
  try { Invoke-WebRequest -Uri "http://127.0.0.1:17392/v1/sync" -Method Post -Body "{}" -ContentType "application/json" -UseBasicParsing | Out-Null } catch { $code = [int]$_.Exception.Response.StatusCode }
  Check "POST without client header is 403" ($code -eq 403)
  $code = 0
  try { Invoke-WebRequest -Uri "http://127.0.0.1:17392/v1/account/sign-in" -Method Post -Body "{}" -ContentType "application/json" -Headers @{ "X-PackageHub-Client" = "smoke" } -UseBasicParsing | Out-Null } catch { $code = [int]$_.Exception.Response.StatusCode }
  Check "sign-in stub is 501" ($code -eq 501)

  # The broker disappears: the last copy is still shown, marked as an older copy.
  Stop-Process -Id $fake.Id -Force
  Start-Sleep -Milliseconds 400
  $out = Run @("sync")
  $out = Run @("broker")
  Check "offline keeps the last copy" (($out -match "older copy") -and ($out -match "publishers\s+4"))
  $out = Run @("catalog", "-q", "dew")
  Check "offline keeps the saved catalog" (($out -match "(?m)^dew\s") -and ($out -match "saved copy"))

  if ($Live) {
    $out = Run @("engine", "stop")
    Start-Sleep -Milliseconds 1200
    $env:PKGHUB_BROKER_URL = "https://broker.packagehub.dev"
    Remove-Item -Recurse -Force $state -ErrorAction SilentlyContinue
    $out = Run @("sync")
    Check "live broker answers" ($out -match "Read the broker at")
  }

  $out = Run @("engine", "stop")
  Start-Sleep -Milliseconds 1200
  Check "engine stopped" ((Run @("engine", "status")) -match "not running")
}
finally {
  try { & $exe engine stop 2>&1 | Out-Null } catch { }
  Stop-Process -Id $fake.Id -Force -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $state -ErrorAction SilentlyContinue
}
if ($failed) { Write-Host "$failed check(s) failed"; exit 1 }
Write-Host "smoke passed"

