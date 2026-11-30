# CMMS test installation with demo data (Windows).
#
# Builds the program on this computer and creates a SEPARATE test hub in the folder
# "data-test", filled with demo ships, equipment, defects, planned maintenance and stores,
# so every screen can be tried before real use. The real data folder ("data") is not touched.
#
# Normally started by double-clicking INSTALL-TEST.bat in the program folder.
#   -Reset          delete the test data and create it again
#   -SkipBuild      do not download/build again (only re-create the test data)
#   -Rebuild        download and build even if the folder is already built
#   -NoStart        do not start the program at the end
#   -Port 8080      port for the test program
#   -Password ...   administrator password (default Demo#Ship2026)
param(
  [switch]$Reset,
  [switch]$SkipBuild,
  [switch]$Rebuild,
  [switch]$NoStart,
  [int]$Port = 8080,
  [string]$Password = 'Demo#Ship2026'
)

# 'Continue': in Windows PowerShell 5.1 a native command's stderr (npm warn ...) would otherwise abort the script.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$dataDir = Join-Path $root 'data-test'
$log = Join-Path $root 'install-test.log'
"CMMS test installation $(Get-Date -Format s)" | Out-File $log -Encoding utf8

function Step($text) { Write-Host ''; Write-Host "==> $text" -ForegroundColor Cyan; "==> $text" | Out-File $log -Append -Encoding utf8 }
function Ok($text) { Write-Host "    OK: $text" -ForegroundColor Green }
function Fail($text) {
  Write-Host ''; Write-Host "FAILED: $text" -ForegroundColor Red
  Write-Host "Details are in $log. Take a photo of this window and send it to HQ." -ForegroundColor Yellow
  "FAILED: $text" | Out-File $log -Append -Encoding utf8
  exit 1
}
function Npm([string[]]$npmArgs, [string]$what) {
  & npm.cmd @npmArgs 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable out | Out-Host
  $out | Out-File $log -Append -Encoding utf8
  if ($LASTEXITCODE -ne 0) { Fail $what }
}
# Downloads: try up to 3 times (already downloaded parts are kept in npm's cache).
function NpmRetry([string[]]$npmArgs, [string]$what) {
  for ($i = 1; $i -le 3; $i++) {
    & npm.cmd @npmArgs 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable out | Out-Host
    $out | Out-File $log -Append -Encoding utf8
    if ($LASTEXITCODE -eq 0) { return }
    $text = $out -join "`n"
    if ($i -lt 3) { Write-Host "    Download failed (try $i of 3); trying again in 10 seconds..." -ForegroundColor Yellow; Start-Sleep 10 }
  }
  if ($text -match 'CERT|certificate|LEAF_SIGNATURE|SELF_SIGNED') {
    Fail ("$what - the secure connection to registry.npmjs.org is not trusted. Usually a company proxy, firewall or antivirus " +
      'inspects HTTPS, or the Windows clock or certificates are out of date. Check the date and time, run Windows Update, ' +
      'and ask IT for the proxy''s root certificate (then: npm config set cafile C:\path\to\root.cer). ' +
      'Or use the already-built folder from the HQ USB drive, which needs no download.')
  }
  Fail $what
}

# 1. Node.js 22
Step 'Checking Node.js'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Fail 'Node.js is not installed. Install Node.js 22 (file ending in -x64.msi from https://nodejs.org/dist/latest-v22.x/), restart the computer, then run this again.' }
$ver = (& node -v).Trim().TrimStart('v')
$p = $ver.Split('.') | ForEach-Object { [int]$_ }
if ($p[0] -ne 22 -or $p[1] -lt 23 -or ($p[1] -eq 23 -and $p[2] -lt 4)) { Fail "Node.js $ver is installed; version 22.23.4 or a later 22.x is needed (not 23 or 24)." }
Ok "Node.js $ver"

# 2. Download parts and build (skipped when the folder is already built, e.g. copied from the HQ USB drive)
$built = (Test-Path (Join-Path $root 'dist\main.js')) -and (Test-Path (Join-Path $root 'web\dist\index.html')) -and (Test-Path (Join-Path $root 'node_modules'))
if ($built -and -not $Rebuild -and -not $SkipBuild) { Step 'Program is already built; not downloading or building again (use -Rebuild to force)'; $SkipBuild = $true }
if (-not $SkipBuild) {
  # Trust the Windows certificate store too, so a company proxy or antivirus that inspects
  # HTTPS does not cause "unable to verify the first certificate" (Node 22.15+).
  if ("$env:NODE_OPTIONS" -notmatch 'use-system-ca') { $env:NODE_OPTIONS = ("$env:NODE_OPTIONS --use-system-ca").Trim() }
  Step 'Downloading the program parts (npm ci, 2-10 minutes)'
  # --ignore-scripts: the database part (better-sqlite3) ships a ready-made Windows binary;
  # without it npm tries to compile it, which needs Visual Studio. esbuild is set up next.
  NpmRetry @('ci', '--ignore-scripts') 'npm ci --ignore-scripts'
  Npm @('rebuild', 'esbuild') 'npm rebuild esbuild'
  & node -e "new (require('better-sqlite3'))(':memory:').close()" 2>&1 | Out-Host
  if ($LASTEXITCODE -ne 0) { Fail 'The database part (better-sqlite3) does not load on this computer.' }
  Ok 'program parts (database part loads)'
  Step 'Downloading the screen parts'
  NpmRetry @('run', 'web:install') 'npm run web:install'
  Step 'Building the screens and the server'
  Npm @('run', 'web:build') 'npm run web:build'
  Npm @('run', 'build:server') 'npm run build:server'
  Ok 'built'
} elseif (-not (Test-Path (Join-Path $root 'dist\main.js'))) { Fail 'The program is not built yet; run without -SkipBuild.' }
# A folder built on another computer (e.g. the ready-made pendrive package) may lack the Windows
# command links in node_modules\.bin; npm recreates them without downloading anything.
if (-not (Test-Path (Join-Path $root 'node_modules\.bin\tsx.cmd'))) {
  Step 'Setting up the program commands for Windows (no download)'
  Npm @('rebuild', '--ignore-scripts', '--offline') 'npm rebuild --ignore-scripts --offline'
}

# 3. Test data folder
$env:CMMS_DATA_DIR = $dataDir
$env:CMMS_PORT = "$Port"
Step "Machine check (test data folder $dataDir)"
Npm @('run', '-s', 'ops', '--', 'check') 'machine check'

if ((Test-Path (Join-Path $dataDir 'cmms.sqlite')) -and -not $Reset) {
  Write-Host ''
  Write-Host 'Test data already exists. Keeping it (run with -Reset, or RESET-TEST.bat, to start over).' -ForegroundColor Yellow
} else {
  if (Test-Path $dataDir) { Step 'Removing the old test data'; Remove-Item -Recurse -Force $dataDir }
  Step 'Creating the test hub and administrator'
  Npm @('run', '-s', 'ops', '--', 'setup', '--kind', 'hub', '--code', 'TEST', '--name', 'Test Fleet HQ', '--admin', 'admin', '--password', $Password) 'setup'
  Step 'Loading demo data'
  $seeds = @(
    @('run', '-s', 'seed:demo-org'),
    @('run', '-s', 'asset-tags', '--', 'setup'),
    @('run', '-s', 'label-numbers', '--', 'setup'),
    @('run', '-s', 'work-numbers', '--', 'setup'),
    @('run', '-s', 'store-numbers', '--', 'setup'),
    @('run', '-s', 'seed:demo-assets'),
    @('run', '-s', 'seed:demo-survey'),
    @('run', '-s', 'seed:demo-work'),
    @('run', '-s', 'seed:demo-pm'),
    @('run', '-s', 'seed:demo-stores')
  )
  foreach ($s in $seeds) { Npm $s ($s -join ' ') }
  Step 'Data checks and first backup'
  Npm @('run', '-s', 'ops', '--', 'integrity') 'data checks'
  Npm @('run', '-s', 'ops', '--', 'backup') 'backup'
  Ok 'demo data loaded'
}

Write-Host ''
Write-Host '=============================================================' -ForegroundColor Green
Write-Host ' TEST INSTALLATION READY' -ForegroundColor Green
Write-Host "  Address : http://localhost:$Port"
Write-Host '  User    : admin'
Write-Host "  Password: $Password"
Write-Host '  Start again later: double-click START-TEST.bat'
Write-Host '  Checklist: TEST_INSTALL.md'
Write-Host '  This is TEST data only (folder data-test). Real data goes in "data".'
Write-Host '=============================================================' -ForegroundColor Green

if (-not $NoStart) {
  Step 'Starting the program (close this window or press Ctrl+C to stop it)'
  Start-Process cmd.exe -ArgumentList "/c timeout /t 4 >nul & start http://localhost:$Port" -WindowStyle Hidden
  & node dist/main.js
}
