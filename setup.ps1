#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy into a Vencord source tree, builds Vencord, and injects it into Discord.
  If a step fails, an existing installation and the previous build are restored.
#>

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$PLUGIN_NAME    = "MultiMessageCopy"
$PLUGIN_REPO    = "https://github.com/tsx-awtns/MultiMessageCopy.git"
$PLUGIN_URL     = "https://github.com/tsx-awtns/MultiMessageCopy"
$VENCORD_REPO   = "https://github.com/Vendicated/Vencord.git"
$PLUGIN_SUBPATH = "src\userplugins\$PLUGIN_NAME"
$CONFIG_FILE    = Join-Path $env:APPDATA "MultiMessageCopy\mmc-config.json"
$BACKUP_ROOT    = Join-Path $env:APPDATA "MultiMessageCopy\backups"
$TEMP_BASE      = Join-Path $env:TEMP "mmc_setup_$([System.IO.Path]::GetRandomFileName())"

$RUNTIME_FILES  = @("index.tsx", "native.ts", "styles.css", "src", "README.md", "LICENSE", "NOTICE")

$script:CurrentStage = 0
$script:TotalStages  = 8

function Start-Stage {
    param([string]$Name)
    $script:CurrentStage++
    $pad = $script:CurrentStage.ToString().PadLeft(2)
    Write-Host ""
    Write-Host "  [$pad/$($script:TotalStages)] $Name" -ForegroundColor Cyan
    Write-Host "  $('-' * 54)" -ForegroundColor DarkGray
    Write-Progress -Activity "MultiMessageCopy Setup" -Status $Name `
        -PercentComplete ([Math]::Round(($script:CurrentStage / $script:TotalStages) * 100))
}

function Complete-Stage {
    param([string]$Name = "")
    if ($Name) { Write-Success $Name }
}

function Write-Success { param([string]$m) Write-Host "  [OK]   $m" -ForegroundColor Green  }
function Write-Info    { param([string]$m) Write-Host "  [INFO] $m" -ForegroundColor White  }
function Write-Warn    { param([string]$m) Write-Host "  [WARN] $m" -ForegroundColor Yellow }
function Write-Fail    { param([string]$m) Write-Host "  [ERROR] $m" -ForegroundColor Red   }
function Write-Cmd     { param([string]$m) Write-Host "         > $m" -ForegroundColor DarkGray }

function Exit-Fatal {
    param([string]$Msg, [string]$Hint = "")
    Write-Host ""
    Write-Fail $Msg
    if ($Hint) {
        Write-Host "  $Hint" -ForegroundColor DarkGray
    }
    Write-Host ""
    Write-Progress -Activity "MultiMessageCopy Setup" -Completed
    exit 1
}

function Ask-YesNo {
    param([string]$Question, [bool]$DefaultYes = $true)
    $suffix = if ($DefaultYes) { "[Y/n]" } else { "[y/N]" }
    $answer = Read-Host "  $Question $suffix"
    if ($answer -eq '') { return $DefaultYes }
    return $answer -imatch '^y'
}

function Run-Command {
    param([string]$Display, [scriptblock]$Block)
    Write-Cmd $Display
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $Block | Out-Host
    }
    finally {
        $ErrorActionPreference = $prev
    }
    if ($LASTEXITCODE -ne 0) {
        Exit-Fatal "Command failed (exit $LASTEXITCODE): $Display" `
            "Open the Vencord folder and run the command manually to see full details."
    }
    Write-Success "Done: $Display"
}

function Test-CommandExists {
    param([string]$Name)
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Test-WingetExists {
    return [bool](Get-Command "winget" -ErrorAction SilentlyContinue)
}

function Install-Or-Guide-Git {
    if (Test-CommandExists "git") {
        $v = & git --version 2>&1
        Write-Success "Git found: $v"
        return
    }
    Write-Fail "Git is not installed or not on PATH."
    Write-Info  "Git is required to clone MultiMessageCopy and Vencord."
    if (Test-WingetExists) {
        if (Ask-YesNo "Install Git automatically via winget?") {
            Run-Command "winget install --id Git.Git -e" { winget install --id Git.Git -e }
            $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                        [System.Environment]::GetEnvironmentVariable("PATH", "User")
            if (Test-CommandExists "git") {
                Write-Success "Git installed successfully."
                return
            }
        }
    }
    Write-Info "Please install Git manually from https://git-scm.com"
    Write-Info "Then re-run this script."
    if (Ask-YesNo "Open the Git download page now?" $false) {
        Start-Process "https://git-scm.com/downloads"
    }
    Exit-Fatal "Git is required. Please install it and re-run setup.ps1."
}

function Install-Or-Guide-Node {
    if (Test-CommandExists "node") {
        $v     = & node --version 2>&1
        $major = [int]($v -replace 'v', '').Split('.')[0]
        if ($major -lt 18) {
            Exit-Fatal "Node.js $v is too old -- v18 or newer is required." `
                "Download the latest LTS from https://nodejs.org"
        }
        Write-Success "Node.js found: $v"
        return
    }
    Write-Fail "Node.js is not installed."
    Write-Info  "Node.js 18 LTS or newer is required."
    if (Test-WingetExists) {
        if (Ask-YesNo "Install Node.js LTS automatically via winget?") {
            Run-Command "winget install --id OpenJS.NodeJS.LTS -e" { winget install --id OpenJS.NodeJS.LTS -e }
            $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                        [System.Environment]::GetEnvironmentVariable("PATH", "User")
            if (Test-CommandExists "node") {
                Write-Success "Node.js installed successfully."
                return
            }
        }
    }
    Write-Info "Please install Node.js from https://nodejs.org (LTS recommended)."
    if (Ask-YesNo "Open the Node.js download page now?" $false) {
        Start-Process "https://nodejs.org/en/download/"
    }
    Exit-Fatal "Node.js is required. Please install it and re-run setup.ps1."
}

function Install-Or-Guide-Pnpm {
    if (Test-CommandExists "pnpm") {
        $v = & pnpm --version 2>&1
        Write-Success "pnpm found: $v"
        return
    }
    Write-Fail "pnpm is not installed."
    if (-not (Test-CommandExists "npm")) {
        Exit-Fatal "npm (from Node.js) is also missing. Please install Node.js first." `
            "Download from https://nodejs.org"
    }
    Write-Info "pnpm can be installed via npm."
    if (Ask-YesNo "Install pnpm globally now via npm?") {
        Run-Command "npm install -g pnpm" { npm install -g pnpm }
        $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" +
                    [System.Environment]::GetEnvironmentVariable("PATH", "User")
        if (Test-CommandExists "pnpm") {
            Write-Success "pnpm installed successfully."
            return
        }
        Exit-Fatal "pnpm installation failed." "Run manually: npm install -g pnpm"
    }
    Exit-Fatal "pnpm is required. Run 'npm install -g pnpm' then re-run setup.ps1."
}

function Test-VencordFolder {
    param([string]$Path)
    if ([string]::IsNullOrWhiteSpace($Path)) { return $false }
    $p = $Path.TrimEnd('\', '/')
    return ((Test-Path (Join-Path $p "package.json")) -and (Test-Path (Join-Path $p "src")))
}

function Find-VencordFolder {
    $candidates = @(
        (Join-Path $env:USERPROFILE "Vencord"),
        (Join-Path $env:USERPROFILE "Documents\Vencord"),
        (Join-Path $env:USERPROFILE "Desktop\Vencord"),
        (Join-Path $env:LOCALAPPDATA "Vencord"),
        "C:\Vencord"
    )
    foreach ($c in $candidates) {
        if (Test-VencordFolder $c) { return $c }
    }
    return $null
}

function Assert-VencordPath {
    param([string]$Path)
    if (-not (Test-VencordFolder $Path)) {
        Exit-Fatal "The path '$Path' does not look like a valid Vencord source folder." `
            "It must contain package.json and a src/ folder."
    }
}

function Ensure-Directory {
    param([string]$Path)
    if (-not (Test-Path $Path)) {
        New-Item -ItemType Directory -Path $Path -Force | Out-Null
        Write-Info "Created directory: $Path"
    }
}

function Assert-PluginPath {
    param([string]$PluginPath)
    $norm   = $PluginPath.TrimEnd('\', '/')
    $parent = Split-Path $norm -Parent
    $endsOk   = $norm.EndsWith("src\userplugins\$PLUGIN_NAME",
                    [System.StringComparison]::OrdinalIgnoreCase)
    $parentOk = $parent.EndsWith("src\userplugins",
                    [System.StringComparison]::OrdinalIgnoreCase)
    if (-not $endsOk -or -not $parentOk) {
        Exit-Fatal "Safety check failed: '$PluginPath' is not a safe plugin path. Aborting." `
            "Expected path ending with: src\userplugins\$PLUGIN_NAME"
    }
}

function Install-Or-Clone-Vencord {
    Write-Warn "No Vencord source folder was found on this machine."
    Write-Info "MultiMessageCopy requires a Vencord source install (not the Vencord Desktop app)."
    Write-Info "Vencord source: $VENCORD_REPO"
    Write-Host ""
    if (-not (Ask-YesNo "Clone and set up Vencord source automatically?")) {
        Exit-Fatal "Vencord source is required." `
            "Clone it manually: git clone $VENCORD_REPO"
    }
    $parentRaw = Read-Host "  Enter the folder where Vencord should be created (e.g. C:\Users\You\Projects)"
    $parentDir = $parentRaw.Trim('"').Trim("'").TrimEnd('\', '/')
    if (-not (Test-Path $parentDir)) {
        Exit-Fatal "The folder '$parentDir' does not exist." "Create it first and re-run setup."
    }
    $vencordDest = Join-Path $parentDir "Vencord"
    Write-Info "Cloning Vencord into: $vencordDest"
    Run-Command "git clone Vencord" { & git clone "$VENCORD_REPO" "$vencordDest" }
    Push-Location $vencordDest
    try {
        Run-Command "pnpm install" { & pnpm install }
    }
    finally {
        Pop-Location
    }
    Write-Success "Vencord cloned and dependencies installed."
    return $vencordDest
}

function Save-Config {
    param([string]$VencordPath, [string]$InstalledVersion = "")
    Ensure-Directory (Split-Path $CONFIG_FILE -Parent)
    $cfg = [ordered]@{ vencordPath = $VencordPath }
    if (-not [string]::IsNullOrWhiteSpace($InstalledVersion)) {
        $cfg["installedVersion"] = $InstalledVersion
    }
    $cfg | ConvertTo-Json | Set-Content -Path $CONFIG_FILE -Encoding UTF8
    Write-Success "Config saved: $CONFIG_FILE"
}

function Backup-PluginFolder {
    param([string]$PluginDest)
    $timestamp  = Get-Date -Format "yyyyMMdd_HHmmss"
    $backupPath = Join-Path $BACKUP_ROOT "$PLUGIN_NAME-$timestamp"
    $succeeded  = $false
    try {
        Ensure-Directory $BACKUP_ROOT
        Copy-Item -Path $PluginDest -Destination $backupPath -Recurse -Force
        Write-Success "Backup created: $backupPath"
        $succeeded = $true
    }
    catch {
        Write-Warn "Backup failed: $_"
    }

    if (-not $succeeded) {
        if (-not (Ask-YesNo "Continue without a backup?" $false)) {
            Exit-Fatal "Setup cancelled -- backup failed and user declined to continue."
        }
        return $null
    }
    return $backupPath
}

function Copy-FolderContent {
    param([string]$Source, [string]$Dest)
    Ensure-Directory $Dest
    Get-ChildItem -LiteralPath $Source -Force | Copy-Item -Destination $Dest -Recurse -Force
}

function Restore-PreviousState {
    param([string]$PluginDest, [string]$BackupPath, [string]$DistPath, [string]$DistBackup)
    try {
        if (Test-Path $DistBackup) {
            Copy-FolderContent -Source $DistBackup -Dest $DistPath
            Write-Success "Previous Vencord build restored."
        }
        if (-not $BackupPath) {
            Write-Warn "There was no earlier plugin version to restore."
            return
        }
        Assert-PluginPath $PluginDest
        if (Test-Path $PluginDest) {
            Remove-Item -Recurse -Force -Path $PluginDest -ErrorAction SilentlyContinue
        }
        Copy-FolderContent -Source $BackupPath -Dest $PluginDest
        Write-Success "Previous plugin version restored."
    }
    catch {
        Write-Fail "Restoring failed: $_"
        if ($BackupPath) {
            Write-Info "Copy this folder back by hand: $BackupPath"
            Write-Info "To: $PluginDest"
        }
    }
}

function Invoke-VencordBuild {
    param([string]$VencordPath)
    Write-Cmd "pnpm build"
    $prevError    = $ErrorActionPreference
    $prevProgress = $ProgressPreference
    $ErrorActionPreference = 'Continue'
    $ProgressPreference    = 'SilentlyContinue'
    Push-Location $VencordPath
    try {
        $global:LASTEXITCODE = 0
        & pnpm build | Out-Host
        $code = $LASTEXITCODE
    }
    finally {
        Pop-Location
        $ErrorActionPreference = $prevError
        $ProgressPreference    = $prevProgress
    }
    if ($code -ne 0) { throw "pnpm build failed (exit $code)." }
}

function Copy-PluginFiles {
    param([string]$Source, [string]$Dest)
    Ensure-Directory $Dest
    $copied  = 0
    $skipped = 0
    foreach ($name in $RUNTIME_FILES) {
        $srcPath = Join-Path $Source $name
        if (Test-Path $srcPath) {
            Copy-Item -Path $srcPath -Destination $Dest -Recurse -Force
            Write-Info "  Copied : $name"
            $copied++
        }
        else {
            Write-Warn "  Missing: $name (skipped)"
            $skipped++
        }
    }
    Write-Success "Files copied: $copied  |  Skipped: $skipped"
}

function Write-InstalledVersionFile {
    param([string]$PluginDest, [string]$Version)
    if ([string]::IsNullOrWhiteSpace($Version)) { return }
    $isoNow = [datetime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
    $json = [ordered]@{
        name        = $PLUGIN_NAME
        version     = $Version
        installedAt = $isoNow
        source      = "github-main"
        repo        = "https://github.com/tsx-awtns/MultiMessageCopy"
    } | ConvertTo-Json
    $outPath = Join-Path $PluginDest "installed-version.json"
    Set-Content -Path $outPath -Value $json -Encoding UTF8
    Write-Success "installed-version.json written: v$Version"
}

function Get-LatestCommit {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $env:GIT_TERMINAL_PROMPT = "0"
    try {
        $answer = & git -c credential.helper= ls-remote $PLUGIN_REPO refs/heads/main 2>$null
    }
    finally {
        $ErrorActionPreference = $prev
    }
    if ("$answer" -match '^([0-9a-f]{40})\s') { return $Matches[1] }
    return $null
}

function Invoke-FreshDownload {
    param([string]$Uri, [string]$OutFile)
    $headers = @{ "Cache-Control" = "no-cache, no-store"; "Pragma" = "no-cache" }
    $prev = $ProgressPreference
    $ProgressPreference = "SilentlyContinue"
    try {
        Invoke-WebRequest -Uri $Uri -OutFile $OutFile -Headers $headers -UseBasicParsing -TimeoutSec 120
    }
    finally {
        $ProgressPreference = $prev
    }
}

function Get-LatestPackage {
    $commit = Get-LatestCommit
    if (-not $commit) {
        Exit-Fatal "Could not find the newest version on GitHub. Nothing was changed." "Check your internet connection and try again."
    }
    Write-Info "Newest commit     : $($commit.Substring(0, 7))"

    New-Item -ItemType Directory -Path $TEMP_BASE -Force | Out-Null
    $zipPath     = Join-Path $TEMP_BASE "mmc.zip"
    $extractPath = Join-Path $TEMP_BASE "extracted"
    $zipUrl      = "$PLUGIN_URL/archive/$commit.zip"
    Write-Cmd "Download $zipUrl"
    try {
        Invoke-FreshDownload -Uri $zipUrl -OutFile $zipPath
        Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force
    }
    catch {
        Exit-Fatal "Download failed: $_ Nothing was changed." "Check your internet connection and try again."
    }

    $folder = Join-Path $extractPath "$PLUGIN_NAME-$commit"
    foreach ($name in @("index.tsx", "native.ts", "styles.css", "src", "version.json")) {
        if (-not (Test-Path (Join-Path $folder $name))) {
            Exit-Fatal "The download is incomplete: $name is missing. Nothing was changed."
        }
    }
    $info = Get-Content (Join-Path $folder "version.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    Write-Success "Downloaded version $($info.version)."
    return [PSCustomObject]@{ Folder = $folder; Version = $info.version; Changelog = $info.changelog }
}

Clear-Host
Write-Host ""
Write-Host ("=" * 62) -ForegroundColor Cyan
Write-Host "  MultiMessageCopy  --  Installer" -ForegroundColor Cyan
Write-Host "  Unofficial Vencord UserPlugin" -ForegroundColor DarkGray
Write-Host "  https://github.com/tsx-awtns/MultiMessageCopy" -ForegroundColor DarkGray
Write-Host ("=" * 62) -ForegroundColor Cyan

Start-Stage "Checking requirements"
Install-Or-Guide-Git
Install-Or-Guide-Node
Install-Or-Guide-Pnpm
Complete-Stage "All requirements satisfied."

Start-Stage "Downloading the newest version"
$package = Get-LatestPackage

Start-Stage "Locating Vencord source folder"
$vencordPath = $null

$autoFound = Find-VencordFolder
if ($autoFound) {
    Write-Success "Detected Vencord at: $autoFound"
    if (Ask-YesNo "Use this path?") {
        $vencordPath = $autoFound
    }
}

if (-not $vencordPath) {
    Write-Info "Common paths checked: ~/Vencord, ~/Documents/Vencord, ~/Desktop/Vencord, C:\Vencord"
    $raw = Read-Host "  Enter full path to your Vencord source folder (or leave blank to clone Vencord)"
    $raw = $raw.Trim('"').Trim("'").TrimEnd('\', '/')
    if ([string]::IsNullOrWhiteSpace($raw)) {
        $vencordPath = Install-Or-Clone-Vencord
    }
    elseif (Test-VencordFolder $raw) {
        $vencordPath = $raw
    }
    else {
        Write-Warn "That path does not look like a Vencord source folder."
        $vencordPath = Install-Or-Clone-Vencord
    }
}

Assert-VencordPath $vencordPath
Complete-Stage "Vencord folder: $vencordPath"

Start-Stage "Preparing plugin folder"
$pluginsDir = Join-Path $vencordPath "src\userplugins"
$pluginDest = Join-Path $pluginsDir $PLUGIN_NAME
Assert-PluginPath $pluginDest
Ensure-Directory $pluginsDir

if (Test-Path $pluginDest) {
    Write-Info "Existing installation found at:"
    Write-Info "  $pluginDest"
    if (-not (Ask-YesNo "Replace it with a fresh install?")) {
        Exit-Fatal "Installation cancelled by user."
    }
}
$backupPath = $null
if (Test-Path $pluginDest) {
    $backupPath = Backup-PluginFolder -PluginDest $pluginDest
}
Complete-Stage "Plugin folder ready."

$distPath   = Join-Path $vencordPath "dist"
$distBackup = Join-Path $TEMP_BASE "dist"
$installed  = $false
$problem    = $null
try {
    if (Test-Path $distPath) { Copy-FolderContent -Source $distPath -Dest $distBackup }

    Start-Stage "Copying runtime plugin files"
    if (Test-Path $pluginDest) {
        Remove-Item -Recurse -Force -Path $pluginDest
        Write-Success "Old installation removed."
    }
    Write-Info "Copying to: $pluginDest"
    Write-Info "Files: $($RUNTIME_FILES -join ', ')"
    Write-Info "Skipping: setup.ps1, update.ps1, uninstall.ps1, version.json, .git, .github"
    Copy-PluginFiles -Source $package.Folder -Dest $pluginDest
    Complete-Stage "Runtime files installed."

    Start-Stage "Checking Vencord dependencies"
    if (-not (Test-Path (Join-Path $vencordPath "node_modules"))) {
        Write-Warn "node_modules not found -- running pnpm install..."
        Push-Location $vencordPath
        try {
            Run-Command "pnpm install" { & pnpm install }
        }
        finally {
            Pop-Location
        }
    }
    else {
        Write-Success "node_modules already present -- skipping pnpm install."
    }

    Start-Stage "Building Vencord"
    Write-Info "Running pnpm build in: $vencordPath"
    Write-Progress -Activity "MultiMessageCopy Setup" -Completed
    Invoke-VencordBuild -VencordPath $vencordPath
    Write-InstalledVersionFile -PluginDest $pluginDest -Version $package.Version
    $installed = $true
}
catch {
    $problem = $_
}
finally {
    if (-not $installed) {
        Write-Host ""
        Write-Fail "The installation did not finish. Restoring what was there before."
        Restore-PreviousState -PluginDest $pluginDest -BackupPath $backupPath -DistPath $distPath -DistBackup $distBackup
    }
    Remove-Item -Recurse -Force -Path $TEMP_BASE -ErrorAction SilentlyContinue
}
if ($problem) {
    Exit-Fatal "The installation failed: $problem" "Read the messages above, fix the problem and run this script again."
}
Complete-Stage "Build successful."

Start-Stage "Injecting Vencord into Discord"
Write-Info "This patches the Discord app to load Vencord."
Write-Cmd  "pnpm inject"
$prevPrefInject = $ProgressPreference
$ProgressPreference = "SilentlyContinue"
Push-Location $vencordPath
try {
    $ErrorActionPreference = 'Continue'
    & pnpm inject 2>&1 | Out-Host
    $ErrorActionPreference = 'Stop'
    if ($LASTEXITCODE -ne 0) {
        Write-Warn "pnpm inject returned exit code $LASTEXITCODE."
        Write-Info "You may need to run 'pnpm inject' manually from the Vencord folder."
    }
    else {
        Write-Success "Injection complete."
    }
}
finally {
    Pop-Location
    $ProgressPreference = $prevPrefInject
}

Save-Config -VencordPath $vencordPath -InstalledVersion $package.Version
Write-Progress -Activity "MultiMessageCopy Setup" -Completed

Write-Host ""
Write-Host ("=" * 62) -ForegroundColor Green
Write-Host "  MultiMessageCopy installation completed" -ForegroundColor Green
Write-Host ("=" * 62) -ForegroundColor Green
Write-Host ""
Write-Host "  Plugin folder:" -ForegroundColor White
Write-Host "    $pluginDest" -ForegroundColor Gray
Write-Host ""
Write-Host "  Vencord folder:" -ForegroundColor White
Write-Host "    $vencordPath" -ForegroundColor Gray
Write-Host ""
Write-Host "  Version installed: $($package.Version)" -ForegroundColor Gray
Write-Host ""
Write-Host "  Next steps:" -ForegroundColor White
Write-Host "    1. Restart Discord completely (close from system tray first)." -ForegroundColor Gray
Write-Host "    2. Open User Settings > Vencord > Plugins." -ForegroundColor Gray
Write-Host "    3. Search for 'MultiMessageCopy' and enable it." -ForegroundColor Gray
Write-Host ""
Write-Host "  To update later:" -ForegroundColor White
Write-Host "    Open the plugin settings in Discord and choose Check now." -ForegroundColor DarkCyan
Write-Host ""
Write-Host ("=" * 62) -ForegroundColor Green
Write-Host ""
