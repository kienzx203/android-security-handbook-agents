<#
.SYNOPSIS
  Install the Android Security Handbook skills + expert agents for Claude Code on Windows.
.EXAMPLE
  .\install.ps1                              # everything to user scope ($HOME\.claude)
  .\install.ps1 -Scope user                  # all projects
  .\install.ps1 -Scope project -Dir C:\app   # that project only
  .\install.ps1 -What skills                 # skills only (all|skills|agents)
  .\install.ps1 -DryRun
#>
param(
  [ValidateSet('user','project')] [string]$Scope = 'user',
  [string]$Dir = '',
  [ValidateSet('all','skills','agents')] [string]$What = 'all',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Src = Join-Path $PSScriptRoot '.claude'

if ($Scope -eq 'user') { $Dest = Join-Path $HOME '.claude' }
else {
  if (-not $Dir) { throw "project scope needs -Dir <path>" }
  $Dest = Join-Path $Dir '.claude'
}

Write-Host "Source : $Src"
Write-Host "Dest   : $Dest"
Write-Host "Scope  : $Scope    What: $What    DryRun: $DryRun"

function Copy-Sub($sub) {
  $from = Join-Path $Src $sub
  $to   = Join-Path $Dest $sub
  if (-not (Test-Path $from)) { Write-Host "  (skip, missing: $from)"; return }
  if ($DryRun) {
    $n = (Get-ChildItem $from).Count
    Write-Host "  would copy $n entries -> $to"
  } else {
    New-Item -ItemType Directory -Force $to | Out-Null
    Copy-Item -Recurse -Force (Join-Path $from '*') $to
    Write-Host "  installed $sub -> $to"
  }
}

switch ($What) {
  'all'    { Copy-Sub 'skills'; Copy-Sub 'agents' }
  'skills' { Copy-Sub 'skills' }
  'agents' { Copy-Sub 'agents' }
}

if (-not $DryRun) {
  $sk = (Get-ChildItem (Join-Path $Dest 'skills') -ErrorAction SilentlyContinue | Where-Object Name -like 'ash-*').Count
  $ag = (Get-ChildItem (Join-Path $Dest 'agents') -ErrorAction SilentlyContinue | Where-Object Name -like 'ash-*').Count
  Write-Host "Done. skills=$sk  agents=$ag"
}
