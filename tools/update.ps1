# CMMS update to the latest version (Windows).
#
# Brings an installed program folder up to date without touching the data:
#   1. checks Node.js and that the program is not running (or stops it with -StopRunning)
#   2. backs up every installation in this folder ("data" and "data-test")
#   3. gets the new program: "git pull" when the folder is a git clone, otherwise the GitHub ZIP
#   4. downloads parts only when the package lists changed, then builds the screens and the server
#   5. applies the database changes to each installation (another automatic backup first) and checks the data
#   6. optionally starts the program again (-Start)
#
# Double-click UPDATE.bat, or run it unattended (for example from a Claude Code session on this computer):
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\update.ps1 -StopRunning -Start
#
#   -StopRunning    stop a running CMMS (node ... main.js started from this folder) instead of refusing
#   -Start          start the program for the network (START-NETWORK.bat) in a new window at the end
#                   (the first time on a computer that window asks about the firewall, so run START-NETWORK.bat by hand once)
#   -Branch master  branch to update from (git clone only; default: the branch that is checked out)
#   -Zip            use the GitHub ZIP even when the folder is a git clone
#   -ZipUrl ...     ZIP to download (default: the master branch on GitHub)
#   -ZipFile ...    use a ZIP already on this computer (for example from the HQ USB drive); no download
#   -SkipPull       do not get new code; only re-install, build and migrate what is in the folder
#   -Rebuild        download the parts again even when the package lists did not change
#   -SkipBackup     do not take the manual backup first (the database changes still back up automatically)
#   -Port 8080      port the program runs on (used to find a running program)
param(
  [switch]$StopRunning,
  [switch]$Start,
  [string]$Branch = '',
  [switch]$Zip,
  [string]$ZipUrl = 'https://github.com/nuwan1991/ship-cmms/archive/refs/heads/master.zip',
  [string]$ZipFile = '',
  [switch]$SkipPull,
  [switch]$Rebuild,
  [switch]$SkipBackup,
  [int]$Port = 8080
)

# 'Continue': in Windows PowerShell 5.1 a native command's stderr (npm warn ...) would otherwise abort the script.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$log = Join-Path $root 'update.log'
"CMMS update $(Get-Date -Format s)" | Out-File $log -Encoding utf8
$oldCommit = ''

function Step($text) { Write-Host ''; Write-Host "==> $text" -ForegroundColor Cyan; "==> $text" | Out-File $log -Append -Encoding utf8 }
function Ok($text) { Write-Host "    OK: $text" -ForegroundColor Green; "    OK: $text" | Out-File $log -Append -Encoding utf8 }
function Info($text) { Write-Host "    $text"; "    $text" | Out-File $log -Append -Encoding utf8 }
function Fail($text) {
  Write-Host ''; Write-Host "UPDATE FAILED: $text" -ForegroundColor Red
  "UPDATE FAILED: $text" | Out-File $log -Append -Encoding utf8
  if ($script:oldCommit) {
    Write-Host "The program code was at commit $($script:oldCommit) before this update. To go back to it:" -ForegroundColor Yellow
    Write-Host "    git reset --hard $($script:oldCommit)   then run UPDATE.bat with -SkipPull -Rebuild" -ForegroundColor Yellow
  }
  Write-Host "The data was backed up before any change (folder data\backups). Details are in $log." -ForegroundColor Yellow
  exit 1
}
function Run([string]$exe, [string[]]$cmdArgs, [string]$what) {
  & $exe @cmdArgs 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable out | Out-Host
  $out | Out-File $log -Append -Encoding utf8
  if ($LASTEXITCODE -ne 0) { Fail $what }
}
function Npm([string[]]$npmArgs, [string]$what) { Run 'npm.cmd' $npmArgs $what }
# Downloads: try up to 3 times (already downloaded parts are kept in npm's cache).
function NpmRetry([string[]]$npmArgs, [string]$what) {
  for ($i = 1; $i -le 3; $i++) {
    & npm.cmd @npmArgs 2>&1 | ForEach-Object { "$_" } | Tee-Object -Variable out | Out-Host
    $out | Out-File $log -Append -Encoding utf8
    if ($LASTEXITCODE -eq 0) { return }
    if ($i -lt 3) { Write-Host "    Download failed (try $i of 3); trying again in 10 seconds..." -ForegroundColor Yellow; Start-Sleep 10 }
  }
  Fail "$what (no internet, or a proxy/antivirus blocks registry.npmjs.org; see TEST_INSTALL.md 'If the download fails')"
}
function FileHash([string]$path) { if (Test-Path $path) { (Get-FileHash $path -Algorithm SHA256).Hash } else { '' } }
function Version() { try { (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version } catch { '?' } }

# Installations in this folder: the real one first, then the test one.
$installs = @()
foreach ($d in @('data', 'data-test')) {
  if (Test-Path (Join-Path $root "$d\cmms.sqlite")) { $installs += (Join-Path $root $d) }
}
$versionBefore = Version

# 1. Node.js 22 and a stopped program
Step "Checking this computer (program version $versionBefore)"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Fail 'Node.js is not installed. Install Node.js 22 (see TEST_INSTALL.md), then run this again.' }
$ver = (& node -v).Trim().TrimStart('v')
$p = $ver.Split('.') | ForEach-Object { [int]$_ }
if ($p[0] -ne 22 -or $p[1] -lt 23 -or ($p[1] -eq 23 -and $p[2] -lt 4)) { Fail "Node.js $ver is installed; version 22.23.4 or a later 22.x is needed (not 23 or 24)." }
Ok "Node.js $ver"
if ($installs.Count -eq 0) { Info 'No installation with data in this folder yet; only the program will be updated.' }
else { foreach ($d in $installs) { Info "Installation: $d" } }

# The running program holds the database part (better-sqlite3) open, so Windows would refuse to replace it.
$running = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -match 'dist[\\/]main\.js' })
$listening = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
if ($running.Count -gt 0 -or $listening.Count -gt 0) {
  if (-not $StopRunning) {
    Fail ("The CMMS is running (port $Port). Close its window first (tell the users: it stops for everyone), " +
      'then run the update again, or run it with -StopRunning to stop it automatically.')
  }
  Step 'Stopping the running CMMS'
  foreach ($proc in $running) { Info "Stopping process $($proc.ProcessId): $($proc.CommandLine)"; Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue }
  foreach ($c in $listening) {
    $owner = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    if ($owner -and $owner.ProcessName -eq 'node') { Stop-Process -Id $owner.Id -Force -ErrorAction SilentlyContinue }
    elseif ($owner) { Fail "Port $Port is used by another program ($($owner.ProcessName)); not stopping it." }
  }
  Start-Sleep 3
  Ok 'stopped'
}

# 2. Backup with the program as it is now (before any code changes)
if (-not $SkipBackup -and $installs.Count -gt 0) {
  if (-not (Test-Path (Join-Path $root 'node_modules\.bin\tsx.cmd'))) {
    Info 'The program parts are missing, so no manual backup now; the database changes will still back up automatically first.'
  } else {
    foreach ($d in $installs) {
      Step "Backing up $d"
      $env:CMMS_DATA_DIR = $d
      Npm @('run', '-s', 'ops', '--', 'backup') "backup of $d"
    }
    Remove-Item Env:CMMS_DATA_DIR -ErrorAction SilentlyContinue
    Ok 'backed up (copy the newest files in data\backups off this computer now and then)'
  }
}

# 3. Get the new program
$lockBefore = FileHash (Join-Path $root 'package-lock.json')
$webLockBefore = FileHash (Join-Path $root 'web\package-lock.json')
$isGit = (Test-Path (Join-Path $root '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)
if ($SkipPull) {
  Step 'Not getting new code (-SkipPull)'
} elseif ($isGit -and -not $Zip -and -not $ZipFile) {
  Step 'Getting the new program from GitHub (git)'
  $script:oldCommit = (& git rev-parse HEAD).Trim()
  $changed = (& git status --porcelain --untracked-files=no) -join "`n"
  if ($changed) { Fail "Program files were changed by hand on this computer, so git will not overwrite them:`n$changed`nUndo them (git checkout -- .) or keep a copy, then run the update again." }
  if (-not $Branch) { $Branch = (& git rev-parse --abbrev-ref HEAD).Trim() }
  if ($Branch -eq 'HEAD') { Fail 'The folder is not on a branch; run the update with -Branch master.' }
  Run 'git' @('fetch', 'origin', $Branch) 'git fetch (no internet, or GitHub is blocked)'
  $current = (& git rev-parse --abbrev-ref HEAD).Trim()
  if ($current -ne $Branch) { Run 'git' @('checkout', $Branch) "git checkout $Branch" }
  Run 'git' @('merge', '--ff-only', "origin/$Branch") "git merge origin/$Branch (the folder has its own commits; ask HQ)"
  $newCommit = (& git rev-parse HEAD).Trim()
  if ($newCommit -eq $script:oldCommit) { Ok "already the newest code on $Branch ($($newCommit.Substring(0, 8)))" }
  else {
    Ok "updated $($script:oldCommit.Substring(0, 8)) -> $($newCommit.Substring(0, 8)) on $Branch"
    & git log --oneline "$($script:oldCommit)..$newCommit" 2>&1 | Select-Object -First 30 | ForEach-Object { Info "$_" }
  }
} else {
  $tmp = Join-Path $env:TEMP ("cmms-update-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zipPath = $ZipFile
  if (-not $zipPath) {
    Step "Downloading the new program ($ZipUrl)"
    $zipPath = Join-Path $tmp 'cmms.zip'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $okDownload = $false
    for ($i = 1; $i -le 3 -and -not $okDownload; $i++) {
      try { Invoke-WebRequest -Uri $ZipUrl -OutFile $zipPath -UseBasicParsing; $okDownload = $true }
      catch { Info "Download failed (try $i of 3): $($_.Exception.Message)"; if ($i -lt 3) { Start-Sleep 10 } }
    }
    if (-not $okDownload) { Fail 'Could not download the program ZIP. Check the internet connection, or copy the ZIP onto this computer and use -ZipFile.' }
  } elseif (-not (Test-Path $zipPath)) { Fail "ZIP file not found: $zipPath" }
  Step 'Unpacking the new program'
  $unz = Join-Path $tmp 'x'
  try { Expand-Archive -Path $zipPath -DestinationPath $unz -Force } catch { Fail "Could not unpack $zipPath : $($_.Exception.Message)" }
  # GitHub ZIPs hold one folder (ship-cmms-master); a hand-made ZIP may hold the files directly.
  $src = $unz
  $inner = @(Get-ChildItem $unz -Directory)
  if (-not (Test-Path (Join-Path $unz 'package.json')) -and $inner.Count -eq 1) { $src = $inner[0].FullName }
  if (-not (Test-Path (Join-Path $src 'package.json')) -or -not (Test-Path (Join-Path $src 'src\main.ts'))) { Fail 'The ZIP does not contain the CMMS program.' }
  Step 'Copying the new program into this folder (data, backups and settings are not touched)'
  # Code folders are mirrored so that files removed in the new version are removed here too.
  foreach ($dir in @('src', 'test', 'tools', 'web\src')) {
    if (Test-Path (Join-Path $src $dir)) {
      & robocopy (Join-Path $src $dir) (Join-Path $root $dir) /MIR /NFL /NDL /NJH /NJS /NP /R:2 /W:2 | Out-Null
      if ($LASTEXITCODE -ge 8) { Fail "Could not copy $dir (robocopy code $LASTEXITCODE)" }
    }
  }
  # Everything else is copied over without deleting anything that is only here.
  & robocopy $src $root /E /NFL /NDL /NJH /NJS /NP /R:2 /W:2 /XD (Join-Path $src 'src') (Join-Path $src 'test') (Join-Path $src 'tools') (Join-Path $src 'web\src') `
    /XD data node_modules dist .git /XF '*.sqlite' '*.sqlite-wal' '*.sqlite-shm' '.env' '*.log' | Out-Null
  if ($LASTEXITCODE -ge 8) { Fail "Could not copy the program files (robocopy code $LASTEXITCODE)" }
  $global:LASTEXITCODE = 0
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  Ok "program files copied (version $(Version))"
}

# 4. Parts and build
$partsChanged = $Rebuild -or ($lockBefore -ne (FileHash (Join-Path $root 'package-lock.json'))) -or -not (Test-Path (Join-Path $root 'node_modules'))
$webPartsChanged = $Rebuild -or ($webLockBefore -ne (FileHash (Join-Path $root 'web\package-lock.json'))) -or -not (Test-Path (Join-Path $root 'web\node_modules'))
if ($partsChanged -or $webPartsChanged) {
  # Trust the Windows certificate store too (company proxy or antivirus that inspects HTTPS; Node 22.15+).
  if ("$env:NODE_OPTIONS" -notmatch 'use-system-ca') { $env:NODE_OPTIONS = ("$env:NODE_OPTIONS --use-system-ca").Trim() }
}
if ($partsChanged) {
  Step 'Downloading the program parts (npm ci, 2-10 minutes)'
  # --ignore-scripts: better-sqlite3 ships a ready-made Windows binary; compiling it would need Visual Studio.
  NpmRetry @('ci', '--ignore-scripts') 'npm ci --ignore-scripts'
  Npm @('rebuild', 'esbuild') 'npm rebuild esbuild'
} else { Step 'Program parts unchanged; not downloading them again' }
& node -e "new (require('better-sqlite3'))(':memory:').close()" 2>&1 | Out-Host
if ($LASTEXITCODE -ne 0) { Fail 'The database part (better-sqlite3) does not load on this computer; run the update again with -SkipPull -Rebuild.' }
if ($webPartsChanged) {
  Step 'Downloading the screen parts'
  NpmRetry @('run', 'web:install') 'npm run web:install'
} else { Step 'Screen parts unchanged; not downloading them again' }
if (-not (Test-Path (Join-Path $root 'node_modules\.bin\tsx.cmd'))) { Npm @('rebuild', '--ignore-scripts', '--offline') 'npm rebuild --ignore-scripts --offline' }
Step 'Building the screens and the server'
Npm @('run', 'web:build') 'npm run web:build'
Npm @('run', 'build:server') 'npm run build:server'
Ok 'built'

# 5. Database changes and data checks, per installation
foreach ($d in $installs) {
  Step "Applying database changes to $d"
  $env:CMMS_DATA_DIR = $d
  Npm @('run', '-s', 'migrate') "database changes for $d"
  Step "Checking the data in $d"
  Npm @('run', '-s', 'ops', '--', 'integrity') "data checks for $d"
}
Remove-Item Env:CMMS_DATA_DIR -ErrorAction SilentlyContinue

$versionAfter = Version
Write-Host ''
Write-Host '=============================================================' -ForegroundColor Green
Write-Host " UPDATE DONE: version $versionBefore -> $versionAfter" -ForegroundColor Green
if ($versionAfter -ne $versionBefore) {
  Write-Host '  Read RELEASE_NOTES.md and OPERATIONS.md section 7 for anything to do after this version'
  Write-Host '  (some versions need a one-time command at the hub, or new permissions for roles).'
}
Write-Host '  Upgrade the hub first, then the ships.'
Write-Host "  Log: $log"
Write-Host '=============================================================' -ForegroundColor Green
"UPDATE DONE: $versionBefore -> $versionAfter" | Out-File $log -Append -Encoding utf8

# 6. Start again
if ($Start) {
  Step 'Starting the CMMS for the network in a new window'
  Start-Process cmd.exe -ArgumentList '/c', "`"$(Join-Path $root 'START-NETWORK.bat')`"" -WorkingDirectory $root
  Ok 'started (window "CMMS on the network")'
} else {
  Info 'Start it again with START-NETWORK.bat (or START-TEST.bat for the test installation).'
}
exit 0
