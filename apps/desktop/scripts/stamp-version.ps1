<#
.SYNOPSIS
  Stamp one version into every place that reports it. CI runs this from the release tag.
.DESCRIPTION
  The primary source is apps/desktop/VERSION. The engine reads it at compile time (import("VERSION")); the
  Tauri app reads Cargo.toml; the other files cannot read it natively, so this script is the one writer.
.EXAMPLE
  ./scripts/stamp-version.ps1 -Version 0.2.0
#>
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = "Stop"
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Version must look like 1.2.3 (got '$Version')" }
$app = Split-Path -Parent $PSScriptRoot
$utf8 = [Text.UTF8Encoding]::new($false)

function Edit([string]$rel, [string]$pattern, [string]$replacement) {
  $path = Join-Path $app $rel
  $text = [IO.File]::ReadAllText($path)
  $new = [regex]::Replace($text, $pattern, $replacement, [Text.RegularExpressions.RegexOptions]::Multiline)
  if ($new -eq $text) { Write-Host "unchanged: $rel" }
  [IO.File]::WriteAllText($path, $new, $utf8)
}

[IO.File]::WriteAllText((Join-Path $app "VERSION"), "$Version`n", $utf8)
Edit "package.json" '"version": "[^"]+"' ('"version": "' + $Version + '"')
Edit "src-tauri\tauri.conf.json" '"version": "[^"]+"' ('"version": "' + $Version + '"')
Edit "src-tauri\Cargo.toml" '^version = "[^"]+"' ('version = "' + $Version + '"')
Edit "packaging\installer.kdl" '^(\s+)version "[^"]+"' ('${1}version "' + $Version + '"')
Edit "packaging\contract.kdl" '^(\s+)version "[^"]+"' ('${1}version "' + $Version + '"')
Write-Host "Stamped $Version"
