<#
.SYNOPSIS
  Take screenshots of the running desktop app against the fixture broker (local tool; output is git-ignored).

.DESCRIPTION
  Starts tests/fake-broker.mjs, launches the installed (or -Exe) PackageHub on its own port and state
  folder, drives the sidebar through UI Automation, and saves the window (PrintWindow) to PNG for every view in the dark
  and light themes. Needs an interactive Windows desktop. Stops everything it started.
#>
[CmdletBinding()]
param(
  [string]$Exe = "$env:LOCALAPPDATA\Programs\PackageHub\PackageHub.exe",
  [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "screenshots-out"),
  # Empty reads the live catalog on packagehub.dev; a URL (for example the fixture broker's /catalog) overrides it.
  [string]$CatalogUrl = "",
  # Also test packagehub:// links: one sent to the running app, and one that starts the app.
  [switch]$DeepLinks
)
$ErrorActionPreference = "Stop"
$app = Split-Path -Parent $PSScriptRoot
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$env:PKGHUB_STATE_DIR = Join-Path ([IO.Path]::GetTempPath()) "pkghub-screenshots-state"
Remove-Item -Recurse -Force $env:PKGHUB_STATE_DIR -ErrorAction SilentlyContinue
$port = 17396
$env:PKGHUB_HTTP_PORT = "$port"
$env:PKGHUB_BROKER_URL = "http://127.0.0.1:17399"
if ($CatalogUrl) { $env:PKGHUB_CATALOG_URL = $CatalogUrl } else { Remove-Item Env:PKGHUB_CATALOG_URL -ErrorAction SilentlyContinue }

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing, System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Win { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, uint d, UIntPtr e); }
"@
[Win]::SetProcessDPIAware() | Out-Null
$AE = [Windows.Automation.AutomationElement]
$hdr = @{ "X-PackageHub-Client" = "screenshots"; "Content-Type" = "application/json" }

$broker = Start-Process node -ArgumentList @((Join-Path $app "engine\tests\fake-broker.mjs"), "17399") -WindowStyle Hidden -PassThru
$proc = Start-Process $Exe -PassThru
try {
  $win = $null
  for ($i = 0; $i -lt 30 -and -not $win; $i++) {
    Start-Sleep 1
    $win = $AE::RootElement.FindFirst("Children", (New-Object Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $proc.Id)))
  }
  if (-not $win) { throw "The PackageHub window did not appear" }
  $hwnd = [IntPtr]$win.Current.NativeWindowHandle
  [Win]::ShowWindow($hwnd, 9) | Out-Null
  Start-Sleep 2
  # The window starts the engine; wait for it before configuring.
  $up = $false
  for ($i = 0; $i -lt 40 -and -not $up; $i++) {
    try { Invoke-RestMethod -Uri "http://127.0.0.1:$port/v1/engine" -Headers $hdr | Out-Null; $up = $true } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $up) { throw "The engine did not start on port $port" }
  # Owners for "My subscriptions", then a read so the broker data and notifications are in.
  Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$port/v1/settings" -Headers $hdr -Body '{"owners":["dev-centr","amdphreak"]}' | Out-Null
  Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$port/v1/sync" -Headers $hdr -Body "{}" | Out-Null

  function Find-Named([string]$name, [string]$match = "Exact") {
    $all = $win.FindAll("Descendants", [Windows.Automation.Condition]::TrueCondition)
    $hits = @()
    foreach ($e in $all) {
      $n = $e.Current.Name
      if (($match -eq "Exact" -and $n -eq $name) -or ($match -eq "Like" -and $n -like $name)) { $hits += $e }
    }
    $inv = $hits | Where-Object { $_.GetCurrentPropertyValue([Windows.Automation.AutomationElement]::IsInvokePatternAvailableProperty) }
    if ($inv) { return @($inv)[0] }
    if ($hits) { return @($hits)[0] }
    return $null
  }
  function Press([string]$name, [string]$match = "Exact") {
    $e = Find-Named $name $match
    if (-not $e) { throw "No element named '$name'" }
    $p = $null
    if ($e.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke() }
    else {
      $r = $e.Current.BoundingRectangle
      [Win]::SetForegroundWindow($hwnd) | Out-Null
      [Win]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) | Out-Null
      [Win]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [Win]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
    }
    Start-Sleep -Milliseconds 600
    # Wait for "Loading..." and "Reading..." to clear before the next capture.
    for ($i = 0; $i -lt 20; $i++) {
      if (-not (Find-Named "Loading*" "Like") -and -not (Find-Named "Reading*" "Like")) { break }
      Start-Sleep -Milliseconds 500
    }
  }
  function Shoot([string]$file) {
    # PrintWindow renders the window itself, so the capture works even when the screen is locked or covered.
    Start-Sleep -Milliseconds 400
    $rc = New-Object Win+RECT
    [Win]::GetWindowRect($hwnd, [ref]$rc) | Out-Null
    $w = $rc.R - $rc.L; $h = $rc.B - $rc.T
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $hdc = $g.GetHdc()
    [Win]::PrintWindow($hwnd, $hdc, 2) | Out-Null
    $g.ReleaseHdc($hdc)
    $g.Dispose()
    $bmp.Save((Join-Path $OutDir "$file.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Host "saved $file.png"
  }
  function Run-Views([string]$theme) {
    Press "PackageHub"; Shoot "$theme-01-library-store"
    try { Press "D*" "Like"; Shoot "$theme-02-d-shelf" } catch { Write-Host "D shelf skipped: $_" }
    try { Press "dew*" "Like"; Shoot "$theme-03-library-detail" } catch { Write-Host "library detail skipped: $_" }
    Press "Release feed"; Shoot "$theme-04-release-feed"
    Press "Publishers"; Shoot "$theme-05-publishers"
    Press "My subscriptions"; Shoot "$theme-06-my-subscriptions"
    Press "Notifications*" "Like"; Shoot "$theme-07-notifications"
    Press "Broker status"; Shoot "$theme-08-broker-status"
    Press "Sign in"; Shoot "$theme-09-sign-in"
    Press "Settings"; Shoot "$theme-10-settings"
    Press "Help"; Shoot "$theme-11-help"
    Press "About"; Shoot "$theme-12-about"
  }
  Start-Sleep 3
  # The first pass uses the theme the app starts in (it follows the system); the toggle names the other one.
  $toggle = (Find-Named "Switch to * theme" "Like").Current.Name
  $first = if ($toggle -eq "Switch to dark theme") { "light" } else { "dark" }
  $second = if ($first -eq "light") { "dark" } else { "light" }
  Run-Views $first
  Press $toggle
  Run-Views $second
  if ($DeepLinks) {
    Write-Host ("packagehub:// registered: " + (Test-Path "HKCU:\Software\Classes\packagehub"))
    Press "Release feed"
    Start-Process "packagehub://library/d/dui"
    Start-Sleep 4
    Shoot "deeplink-1-running-app-dui"
    # Cold start: close the window (the engine keeps running) and let a link start the app.
    Stop-Process -Id $proc.Id -Force
    Start-Sleep 2
    Start-Process "packagehub://library/d/dew"
    $proc = $null
    for ($i = 0; $i -lt 30 -and -not $proc; $i++) { Start-Sleep 1; $proc = Get-Process PackageHub -ErrorAction SilentlyContinue | Select-Object -First 1 }
    if (-not $proc) { throw "The link did not start PackageHub" }
    $win = $null
    for ($i = 0; $i -lt 30 -and -not $win; $i++) {
      Start-Sleep 1
      $win = $AE::RootElement.FindFirst("Children", (New-Object Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $proc.Id)))
    }
    $hwnd = [IntPtr]$win.Current.NativeWindowHandle
    Start-Sleep 6
    Shoot "deeplink-2-cold-start-dew"
  }
} finally {
  try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$port/v1/engine/stop" -Headers $hdr -Body "{}" | Out-Null } catch { }
  if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  if ($broker -and -not $broker.HasExited) { Stop-Process -Id $broker.Id -Force }
}




