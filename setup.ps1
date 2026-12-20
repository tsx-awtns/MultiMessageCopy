#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy into a Vencord or Equicord source folder and builds it.
  If a step fails, an existing installation and the previous build are restored. Discord Phoenix is never touched.
#>

param([string]$Path)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$PLUGIN_NAME    = "MultiMessageCopy"
$PLUGIN_URL     = "https://github.com/tsx-awtns/MultiMessageCopy"
$RELEASE_API    = "https://api.github.com/repos/tsx-awtns/MultiMessageCopy/releases/latest"
$RELEASE_ASSET  = "MultiMessageCopy.zip"
$PLUGIN_SUBPATH = "src\userplugins\$PLUGIN_NAME"
$DATA_FOLDER    = Join-Path $env:APPDATA "MultiMessageCopy"
$CONFIG_FILE    = Join-Path $DATA_FOLDER "mmc-config.json"
$BACKUP_ROOT    = Join-Path $DATA_FOLDER "backups"
$TEMP_BASE      = Join-Path ([IO.Path]::GetTempPath()) "mmc_$([IO.Path]::GetRandomFileName())"
$RUNTIME_FILES  = @("index.tsx", "native.ts", "styles.css", "src", "README.md", "LICENSE", "NOTICE")

$MODS = @{
    vencord  = @{ Label = "Vencord";  Repo = "https://github.com/Vendicated/Vencord.git"; Dist = "dist" }
    equicord = @{ Label = "Equicord"; Repo = "https://github.com/Equicord/Equicord.git";  Dist = "dist\desktop" }
}
$MOD_FILES   = @("src\Vencord.ts", "src\main\patcher.ts", "scripts\build\build.mjs", "scripts\runInstaller.mjs")
$BUILD_FILES = @("patcher.js", "preload.js", "renderer.js", "renderer.css")

$script:CurrentStage = 0
$script:TotalStages  = 1
$script:Activity     = $PLUGIN_NAME

function Write-Success { param([string]$m) Write-Host "  [OK]   $m" -ForegroundColor Green  }
function Write-Info    { param([string]$m) Write-Host "  [INFO] $m" -ForegroundColor White  }
function Write-Warn    { param([string]$m) Write-Host "  [WARN] $m" -ForegroundColor Yellow }
function Write-Fail    { param([string]$m) Write-Host "  [ERROR] $m" -ForegroundColor Red   }
function Write-Cmd     { param([string]$m) Write-Host "         > $m" -ForegroundColor DarkGray }

function Write-Title {
    param([string]$Name, [int]$Stages)
    $script:TotalStages = $Stages
    $script:Activity    = "$PLUGIN_NAME $Name"
    if (-not [Console]::IsOutputRedirected) { Clear-Host }
    Write-Host ""
    Write-Host ("=" * 62) -ForegroundColor Cyan
    Write-Host "  $PLUGIN_NAME  --  $Name" -ForegroundColor Cyan
    Write-Host "  Unofficial userplugin for Vencord and Equicord" -ForegroundColor DarkGray
    Write-Host "  $PLUGIN_URL" -ForegroundColor DarkGray
    Write-Host ("=" * 62) -ForegroundColor Cyan
}

function Start-Stage {
    param([string]$Name)
    $script:CurrentStage++
    Write-Host ""
    Write-Host "  [$($script:CurrentStage)/$($script:TotalStages)] $Name" -ForegroundColor Cyan
    Write-Host "  $('-' * 54)" -ForegroundColor DarkGray
    Write-Progress -Activity $script:Activity -Status $Name -PercentComplete ([Math]::Min(100, [Math]::Round($script:CurrentStage / $script:TotalStages * 100)))
}

function Remove-TempFolder {
    if (Test-Path -LiteralPath $TEMP_BASE) { Remove-Item -LiteralPath $TEMP_BASE -Recurse -Force -ErrorAction SilentlyContinue }
}

function Exit-Fatal {
    param([string]$Msg, [string]$Hint = "")
    Write-Host ""
    Write-Fail $Msg
    if ($Hint) { Write-Host "  $Hint" -ForegroundColor DarkGray }
    Write-Host ""
    Write-Progress -Activity $script:Activity -Completed
    Remove-TempFolder
    exit 1
}

function Ask-YesNo {
    param([string]$Question, [bool]$DefaultYes = $false)
    $suffix = if ($DefaultYes) { "[Y/n]" } else { "[y/N]" }
    $answer = "$(Read-Host "  $Question $suffix")".Trim()
    if ($answer -eq '') { return $DefaultYes }
    return $answer -imatch '^y'
}

function Ask-Choice {
    param([string]$Question, [int]$Count, [int]$Default = 0)
    $hint = if ($Default) { " [$Default]" } else { "" }
    for ($try = 0; $try -lt 5; $try++) {
        $answer = "$(Read-Host "  $Question (1-$Count, q to cancel)$hint")".Trim()
        if ($answer -ieq 'q') { return 0 }
        if ($answer -eq '' -and $Default) { return $Default }
        $number = 0
        if ([int]::TryParse($answer, [ref]$number) -and $number -ge 1 -and $number -le $Count) { return $number }
        Write-Warn "Please enter a number from 1 to $Count."
    }
    return 0
}

function Get-Field {
    param($Object, [string]$Name)
    if ($null -eq $Object) { return $null }
    $property = $Object.PSObject.Properties[$Name]
    if ($property) { return $property.Value }
    return $null
}

function Read-JsonFile {
    param([string]$Path)
    try { return Get-Content -LiteralPath $Path -Raw -Encoding UTF8 | ConvertFrom-Json }
    catch { return $null }
}

function Test-CommandExists {
    param([string]$Name)
    return [bool](Get-Command $Name -CommandType Application, ExternalScript -ErrorAction SilentlyContinue)
}

function Ensure-Directory {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { New-Item -ItemType Directory -Path $Path -Force | Out-Null }
}

function Copy-FolderContent {
    param([string]$Source, [string]$Dest)
    Ensure-Directory $Dest
    Get-ChildItem -LiteralPath $Source -Force | Copy-Item -Destination $Dest -Recurse -Force
}

function Invoke-Tool {
    param([string]$Folder, [string]$File, [string[]]$Arguments)
    Write-Cmd "$([IO.Path]::GetFileNameWithoutExtension($File)) $($Arguments -join ' ')"
    $previousError    = $ErrorActionPreference
    $previousProgress = $ProgressPreference
    $previousCi       = $env:CI
    $ErrorActionPreference = 'Continue'
    $ProgressPreference    = 'SilentlyContinue'
    $env:CI = 'true'
    Push-Location -LiteralPath $Folder
    try {
        $global:LASTEXITCODE = 0
        & $File @Arguments 2>&1 | ForEach-Object { "$_" } | Out-Host
        return $global:LASTEXITCODE
    }
    finally {
        Pop-Location
        $env:CI = $previousCi
        $ErrorActionPreference = $previousError
        $ProgressPreference    = $previousProgress
    }
}

function Get-PluginVersion {
    param([string]$PluginFolder)
    $constants = Join-Path $PluginFolder "src\constants.ts"
    if ((Test-Path -LiteralPath $constants) -and (Get-Content -LiteralPath $constants -Raw) -match 'PLUGIN_VERSION\s*=\s*"([^"]+)"') { return $Matches[1] }
    foreach ($name in "installed-version.json", "version.json") {
        $version = Get-Field (Read-JsonFile (Join-Path $PluginFolder $name)) "version"
        if ($version) { return "$version" }
    }
    return $null
}

function Get-Installation {
    param([string]$Path)
    if ([string]::IsNullOrWhiteSpace($Path)) { return $null }
    try { $root = [IO.Path]::GetFullPath($Path.Trim().Trim('"').Trim("'")).TrimEnd('\', '/') }
    catch { return $null }
    $package = Read-JsonFile (Join-Path $root "package.json")
    $id = "$(Get-Field $package 'name')"
    if (-not $MODS.ContainsKey($id) -or -not (Test-Path -LiteralPath (Join-Path $root "src"))) { return $null }
    $problem = $null
    $missing = @($MOD_FILES | Where-Object { -not (Test-Path -LiteralPath (Join-Path $root $_)) })
    if ((Test-Path -LiteralPath (Join-Path $root "Cargo.toml")) -or (Test-Path -LiteralPath (Join-Path $root "phoenix"))) {
        $problem = "This is a Discord Phoenix version of $($MODS[$id].Label). Phoenix is not supported."
    }
    elseif ($missing.Count) { $problem = "Files of $($MODS[$id].Label) are missing: $($missing -join ', ')" }
    $plugin = Join-Path $root $PLUGIN_SUBPATH
    $pnpm = $null
    if ("$(Get-Field $package 'packageManager')" -match '^pnpm@(\d+\.\d+\.\d+)') { $pnpm = $Matches[1] }
    $node = 18
    if ("$(Get-Field (Get-Field $package 'engines') 'node')" -match '(\d+)') { $node = [int]$Matches[1] }
    return [PSCustomObject]@{
        Root          = $root
        Id            = $id
        Label         = $MODS[$id].Label
        ModVersion    = "$(Get-Field $package 'version')"
        Dist          = Join-Path $root $MODS[$id].Dist
        Plugin        = $plugin
        HasPlugin     = Test-Path -LiteralPath (Join-Path $plugin "index.tsx")
        PluginVersion = Get-PluginVersion $plugin
        PluginIsGit   = Test-Path -LiteralPath (Join-Path $plugin ".git")
        PnpmVersion   = $pnpm
        NodeMajor     = $node
        Problem       = $problem
    }
}

function Get-LoaderTarget {
    param([string]$Resources)
    $loader = Join-Path $Resources "app.asar"
    $bytes  = $null
    if (Test-Path -LiteralPath $loader -PathType Leaf) {
        if ((Get-Item -LiteralPath $loader).Length -gt 128KB) { return $null }
        $bytes = [IO.File]::ReadAllBytes($loader)
    }
    elseif (Test-Path -LiteralPath (Join-Path $loader "index.js")) { $bytes = [IO.File]::ReadAllBytes((Join-Path $loader "index.js")) }
    if ($bytes -and [Text.Encoding]::UTF8.GetString($bytes) -match 'require\(("(?:[^"\\]|\\.)*")\)') {
        try { return ("[$($Matches[1])]" | ConvertFrom-Json)[0] } catch { return $null }
    }
    return $null
}

function Find-DiscordClients {
    foreach ($name in "Discord", "DiscordPTB", "DiscordCanary") {
        $base = Join-Path $env:LOCALAPPDATA $name
        if (-not (Test-Path -LiteralPath $base)) { continue }
        $folders = @(Get-ChildItem -LiteralPath $base -Directory)
        $classic = $folders |
            Where-Object { $_.Name -match '^app-\d+(\.\d+)+$' -and ((Test-Path -LiteralPath (Join-Path $_.FullName "resources\app.asar")) -or (Test-Path -LiteralPath (Join-Path $_.FullName "resources\_app.asar"))) } |
            Sort-Object { [version]$_.Name.Substring(4) } | Select-Object -Last 1
        $active = $null
        $launcher = Join-Path $base "launcher_settings.toml"
        if ((Test-Path -LiteralPath $launcher) -and (Get-Content -LiteralPath $launcher -Raw) -match '(?m)^\s*distribution\s*=\s*"([^"]*)"') { $active = $Matches[1] }
        $resources = if ($classic) { Join-Path $classic.FullName "resources" } else { $null }
        [PSCustomObject]@{
            Name       = $name
            Base       = $base
            Classic    = if ($classic) { $classic.FullName } else { $null }
            Resources  = $resources
            Loads      = if ($resources) { Get-LoaderTarget $resources } else { $null }
            HasPhoenix = [bool]@($folders | Where-Object { $_.Name -like "phoenix-*" }).Count
            IsClassic  = [bool]$classic -and ($null -eq $active -or $active -eq "app")
        }
    }
}

function Test-LoadsInstallation {
    param($Client, $Installation)
    if (-not $Client.Loads) { return $false }
    return ("$($Client.Loads)".Replace('/', '\').TrimEnd('\') + '\').StartsWith((Join-Path $Installation.Root "dist") + '\', [StringComparison]::OrdinalIgnoreCase)
}

function Find-Installations {
    param([object[]]$Clients)
    $paths = New-Object Collections.Generic.List[string]
    $saved = Read-JsonFile $CONFIG_FILE
    foreach ($path in @(Get-Field $saved "vencordPath") + @(Get-Field $saved "folders")) { if ($path) { $paths.Add("$path") } }
    foreach ($client in $Clients) {
        $folder = "$($client.Loads)"
        for ($depth = 0; $folder -and $depth -lt 4; $depth++) {
            $paths.Add($folder)
            $folder = Split-Path $folder -Parent
        }
    }
    foreach ($base in $env:USERPROFILE, (Join-Path $env:USERPROFILE "Documents"), (Join-Path $env:USERPROFILE "Desktop"), $env:LOCALAPPDATA, "$env:SystemDrive\") {
        foreach ($mod in $MODS.Values) { $paths.Add((Join-Path $base $mod.Label)) }
    }
    $seen = @{}
    foreach ($path in $paths) {
        $found = Get-Installation $path
        if (-not $found -or $seen.ContainsKey($found.Root.ToLowerInvariant())) { continue }
        $seen[$found.Root.ToLowerInvariant()] = $true
        $found
    }
}

function Show-Installation {
    param($Installation, [object[]]$Clients, [string]$Prefix = "  ")
    $users  = @($Clients | Where-Object { Test-LoadsInstallation $_ $Installation } | ForEach-Object { $_.Name })
    $plugin = if (-not $Installation.HasPlugin) { "not installed" } elseif ($Installation.PluginVersion) { $Installation.PluginVersion } else { "unknown version" }
    Write-Host "$Prefix$($Installation.Label) $($Installation.ModVersion)$(if ($users.Count) { ", used by $($users -join ', ')" })" -ForegroundColor White
    Write-Host "       Folder : $($Installation.Root)" -ForegroundColor Gray
    Write-Host "       Plugin : $plugin" -ForegroundColor Gray
    if ($Installation.Problem) { Write-Host "       $($Installation.Problem)" -ForegroundColor Yellow }
}

function Select-Installation {
    param([string]$Path, [object[]]$Clients, [switch]$NeedsPlugin)
    if ($Path) {
        $chosen = Get-Installation $Path
        if (-not $chosen) { Exit-Fatal "This is not a Vencord or Equicord source folder: $Path" "It must contain package.json and src. Nothing was changed." }
        if ($chosen.Problem) { Exit-Fatal "$($chosen.Problem) Nothing was changed." $chosen.Root }
        return $chosen
    }
    $all = @(Find-Installations $Clients)
    foreach ($bad in @($all | Where-Object { $_.Problem })) { Write-Warn "Skipped: $($bad.Root)"; Write-Info $bad.Problem }
    $usable = @($all | Where-Object { -not $_.Problem -and ($_.HasPlugin -or -not $NeedsPlugin) })
    if ($usable.Count -eq 1) { return $usable[0] }
    if ($usable.Count -gt 1) {
        Write-Info "Several installations were found:"
        $default = 0
        for ($i = 0; $i -lt $usable.Count; $i++) {
            Show-Installation $usable[$i] $Clients "  [$($i + 1)] "
            if (-not $default -and @($Clients | Where-Object { Test-LoadsInstallation $_ $usable[$i] }).Count) { $default = $i + 1 }
        }
        $number = Ask-Choice "Which one?" $usable.Count $default
        if (-not $number) { Exit-Fatal "Cancelled. Nothing was changed." }
        return $usable[$number - 1]
    }
    return $null
}

function Read-InstallationPath {
    for ($try = 0; $try -lt 5; $try++) {
        $answer = "$(Read-Host "  Full path to your Vencord or Equicord source folder (q to cancel)")".Trim()
        if ($answer -ieq 'q') { break }
        $found = Get-Installation $answer
        if ($found -and -not $found.Problem) { return $found }
        Write-Warn $(if ($found) { $found.Problem } else { "That is not a Vencord or Equicord source folder." })
    }
    Exit-Fatal "No folder was chosen. Nothing was changed."
}

function Save-Config {
    param($Installation, [string]$Version)
    Ensure-Directory $DATA_FOLDER
    $saved   = Read-JsonFile $CONFIG_FILE
    $folders = @(@($Installation.Root) + @(Get-Field $saved "vencordPath") + @(Get-Field $saved "folders") | Where-Object { $_ } | Select-Object -Unique)
    [ordered]@{ vencordPath = $Installation.Root; mod = $Installation.Id; installedVersion = $Version; folders = $folders } | ConvertTo-Json | Set-Content -LiteralPath $CONFIG_FILE -Encoding UTF8
}

function Assert-PluginFolder {
    param($Installation)
    $expected = Join-Path $Installation.Root $PLUGIN_SUBPATH
    if ($Installation.Plugin -ne $expected -or -not $expected.EndsWith("\$PLUGIN_SUBPATH", [StringComparison]::OrdinalIgnoreCase)) {
        Exit-Fatal "Safety check failed: '$($Installation.Plugin)' is not the plugin folder. Nothing was changed."
    }
    if ((Test-Path -LiteralPath $expected) -and ((Get-Item -LiteralPath $expected -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        Exit-Fatal "The plugin folder is a link to another folder. Nothing was changed." $expected
    }
    if ($Installation.PluginIsGit) {
        Exit-Fatal "The plugin folder is a Git repository. It is left alone, so no work of yours is lost." "Run 'git pull' in $expected and then 'pnpm build' in $($Installation.Root)."
    }
}

function Get-PnpmRunner {
    param($Installation)
    $wanted = $Installation.PnpmVersion
    $global = $null
    $pnpm   = Get-Command "pnpm" -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pnpm) {
        Push-Location -LiteralPath ([IO.Path]::GetTempPath())
        $previous = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        try { $global = & $pnpm.Source --version 2>$null | Where-Object { "$_" -match '^\d+\.\d+\.\d+' } | Select-Object -Last 1 } catch { $global = $null }
        finally { $ErrorActionPreference = $previous; Pop-Location }
    }
    if ($global) { $global = "$global".Split('-')[0] }
    if ($global -and (-not $wanted -or (([version]$global).Major -eq ([version]$wanted).Major -and [version]$global -ge [version]$wanted))) {
        Write-Success "pnpm   : $global"
        return [PSCustomObject]@{ File = $pnpm.Source; Prefix = @() }
    }
    if (-not $wanted) { Exit-Fatal "pnpm is not installed. Nothing was changed." "Run: npm install -g pnpm" }
    $npx = Get-Command "npx.cmd", "npx" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $npx) { Exit-Fatal "$($Installation.Label) needs pnpm $wanted, but $(if ($global) { "version $global is installed" } else { "pnpm is not installed" }). Nothing was changed." "Run: npm install -g pnpm@$wanted" }
    Write-Info "$($Installation.Label) needs pnpm $wanted$(if ($global) { ", you have $global" }). It is used for this run only, your own pnpm stays as it is."
    return [PSCustomObject]@{ File = $npx.Source; Prefix = @("--yes", "pnpm@$wanted") }
}

function Assert-Node {
    param([int]$Major)
    if (-not (Test-CommandExists "node")) { Exit-Fatal "Node.js is not installed. Nothing was changed." "Download it from https://nodejs.org" }
    $version = "$(& node --version)".TrimStart('v')
    if (([version]($version.Split('-')[0])).Major -lt $Major) { Exit-Fatal "Node.js $version is too old. Version $Major or newer is needed. Nothing was changed." "Download it from https://nodejs.org" }
    Write-Success "Node   : $version"
}

function Assert-Git {
    if (-not (Test-CommandExists "git")) { Exit-Fatal "Git is not installed. Nothing was changed." "Download it from https://git-scm.com" }
    Write-Success "Git    : $("$(& git --version)" -replace '^git version ')"
}

function Get-LatestRelease {
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try { $release = Invoke-RestMethod -Uri $RELEASE_API -Headers @{ "Accept" = "application/vnd.github+json"; "User-Agent" = $PLUGIN_NAME } -UseBasicParsing -TimeoutSec 30 }
    catch { Exit-Fatal "GitHub did not answer: $($_.Exception.Message) Nothing was changed." "Check your internet connection or try again in an hour." }
    finally { $ProgressPreference = $previous }
    $version = "$(Get-Field $release 'tag_name')"
    $asset   = @(Get-Field $release "assets") | Where-Object { (Get-Field $_ "name") -eq $RELEASE_ASSET } | Select-Object -First 1
    $digest  = "$(Get-Field $asset 'digest')"
    $url     = "$(Get-Field $asset 'browser_download_url')"
    if ($version -notmatch '^\d+\.\d+\.\d+$' -or (Get-Field $release "draft") -or (Get-Field $release "prerelease")) { Exit-Fatal "The newest release on GitHub is not valid. Nothing was changed." }
    if ($url -ne "$PLUGIN_URL/releases/download/$version/$RELEASE_ASSET" -or $digest -notmatch '^sha256:([0-9a-fA-F]{64})$') { Exit-Fatal "Release $version has no file with a checksum. Nothing was changed." }
    return [PSCustomObject]@{ Version = $version; Url = $url; Sha256 = $Matches[1]; Notes = "$(Get-Field $release 'body')" }
}

function Get-ReleaseFiles {
    param($Release)
    Ensure-Directory $TEMP_BASE
    $zip = Join-Path $TEMP_BASE $RELEASE_ASSET
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try {
        Write-Cmd "Download $($Release.Url)"
        Invoke-WebRequest -Uri $Release.Url -OutFile $zip -UseBasicParsing -TimeoutSec 180
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $Release.Sha256) { throw "The checksum does not match the release." }
        Write-Success "Checksum verified."
        Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $TEMP_BASE "release") -Force
    }
    catch { Exit-Fatal "The download failed: $($_.Exception.Message) Nothing was changed." }
    finally { $ProgressPreference = $previous }
    $folder = Join-Path $TEMP_BASE "release"
    if (-not (Test-Path -LiteralPath (Join-Path $folder "index.tsx"))) { $folder = Join-Path $folder $PLUGIN_NAME }
    $missing = @($RUNTIME_FILES | Where-Object { -not (Test-Path -LiteralPath (Join-Path $folder $_)) })
    if ($missing.Count) { Exit-Fatal "The release is incomplete: $($missing -join ', '). Nothing was changed." }
    if ((Get-PluginVersion $folder) -ne $Release.Version) { Exit-Fatal "The files do not belong to version $($Release.Version). Nothing was changed." }
    Write-Success "Release $($Release.Version) is complete."
    return $folder
}

function Backup-Plugin {
    param($Installation)
    if (-not (Test-Path -LiteralPath $Installation.Plugin)) { return $null }
    $backup = Join-Path $BACKUP_ROOT "$PLUGIN_NAME-$($Installation.Id)-$(Get-Date -Format 'yyyyMMdd_HHmmss')"
    try {
        Copy-FolderContent $Installation.Plugin $backup
        $count = { param($folder) @(Get-ChildItem -LiteralPath $folder -Recurse -File -Force).Count }
        if ((& $count $Installation.Plugin) -ne (& $count $backup)) { throw "Files are missing in the backup." }
    }
    catch { Exit-Fatal "The backup failed: $($_.Exception.Message) Nothing was changed." }
    Write-Success "Backup : $backup"
    return $backup
}

function Assert-Build {
    param($Installation, [datetime]$Since, [string]$Version)
    foreach ($name in $BUILD_FILES) {
        $file = Join-Path $Installation.Dist $name
        if (-not (Test-Path -LiteralPath $file) -or (Get-Item -LiteralPath $file).LastWriteTime -lt $Since) { throw "The build did not create $name." }
    }
    if (-not $Version) { return }
    $renderer = [IO.File]::ReadAllText((Join-Path $Installation.Dist "renderer.js"))
    $native   = [IO.File]::ReadAllText((Join-Path $Installation.Dist "patcher.js"))
    if (-not $renderer.Contains($PLUGIN_NAME) -or -not $renderer.Contains("`"$Version`"") -or -not $native.Contains($PLUGIN_NAME)) { throw "The build does not contain $PLUGIN_NAME $Version." }
}

function Invoke-ModBuild {
    param($Installation, $Pnpm, [string]$Version)
    $since = (Get-Date).AddSeconds(-2)
    Write-Info "Installing the dependencies of $($Installation.Label)"
    $code = Invoke-Tool $Installation.Root $Pnpm.File ($Pnpm.Prefix + @("install", "--frozen-lockfile"))
    if ($code -ne 0) { throw "Installing the dependencies failed (exit $code)." }
    Write-Info "Building $($Installation.Label)"
    $code = Invoke-Tool $Installation.Root $Pnpm.File ($Pnpm.Prefix + @("build"))
    if ($code -ne 0) { throw "The build failed (exit $code)." }
    Assert-Build $Installation $since $Version
    Write-Success "Build verified."
}

function Restore-Previous {
    param($Installation, [string]$Backup, [string]$DistBackup)
    $ok = $true
    try {
        if (Test-Path -LiteralPath $Installation.Plugin) { Remove-Item -LiteralPath $Installation.Plugin -Recurse -Force }
        if ($Backup) {
            Copy-FolderContent $Backup $Installation.Plugin
            Write-Success "Rollback: your previous plugin version is back."
        }
        else { Write-Success "Rollback: the new plugin files were removed." }
    }
    catch {
        $ok = $false
        Write-Fail "Rollback: the plugin could not be restored: $($_.Exception.Message)"
        if ($Backup) { Write-Info "Copy this folder back by hand: $Backup"; Write-Info "To: $($Installation.Plugin)" }
    }
    try {
        if (Test-Path -LiteralPath $DistBackup) {
            Copy-FolderContent $DistBackup (Join-Path $Installation.Root "dist")
            Write-Success "Rollback: your previous $($Installation.Label) build is back."
        }
    }
    catch {
        $ok = $false
        Write-Fail "Rollback: the build could not be restored: $($_.Exception.Message)"
        Write-Info "Run 'pnpm build' in $($Installation.Root)"
    }
    return $ok
}

function Install-Plugin {
    param($Installation, $Pnpm, $Release, [string]$Files)
    Assert-PluginFolder $Installation
    $backup     = Backup-Plugin $Installation
    $dist       = Join-Path $Installation.Root "dist"
    $distBackup = Join-Path $TEMP_BASE "dist"
    $finished   = $false
    $problem    = $null
    try {
        if (Test-Path -LiteralPath $dist) { Copy-FolderContent $dist $distBackup }
        if (Test-Path -LiteralPath $Installation.Plugin) { Remove-Item -LiteralPath $Installation.Plugin -Recurse -Force }
        Ensure-Directory $Installation.Plugin
        foreach ($name in $RUNTIME_FILES) { Copy-Item -LiteralPath (Join-Path $Files $name) -Destination $Installation.Plugin -Recurse -Force }
        Write-Success "Plugin files replaced."
        Start-Stage "Building $($Installation.Label)"
        Invoke-ModBuild $Installation $Pnpm $Release.Version
        [ordered]@{
            name        = $PLUGIN_NAME
            version     = $Release.Version
            installedAt = [datetime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
            source      = "github-release"
            repo        = $PLUGIN_URL
        } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Installation.Plugin "installed-version.json") -Encoding UTF8
        $finished = $true
    }
    catch { $problem = $_.Exception.Message }
    finally {
        if (-not $finished) {
            Write-Host ""
            Write-Fail "Not finished: $(if ($problem) { $problem } else { 'it was stopped' })"
            $restored = Restore-Previous $Installation $backup $distBackup
        }
        Remove-TempFolder
    }
    if (-not $finished) { Exit-Fatal $(if ($restored) { "Nothing was installed. Everything is as it was before." } else { "Nothing was installed, and the rollback needs your help. Read the messages above." }) }
    Save-Config $Installation $Release.Version
    return $backup
}

function Get-PhoenixState {
    param($Client)
    return (Get-ChildItem -LiteralPath $Client.Base -Directory -Filter "phoenix-*" | Get-ChildItem -Recurse -File -Force |
        ForEach-Object { "$($_.FullName)|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" }) -join "`n"
}

function Connect-Discord {
    param($Installation)
    $clients = @(Find-DiscordClients)
    $using   = @($clients | Where-Object { Test-LoadsInstallation $_ $Installation })
    if ($using.Count) {
        Write-Success "$(@($using | ForEach-Object { $_.Name }) -join ', ') already loads this $($Installation.Label) folder. No injection needed."
        return
    }
    foreach ($client in @($clients | Where-Object { -not $_.IsClassic })) { Write-Warn "$($client.Name) runs as Discord Phoenix or has no classic version. It is not supported and stays untouched." }
    $classic = @($clients | Where-Object { $_.IsClassic })
    if (-not $classic.Count) { Write-Info "No classic Discord was found, so nothing was injected."; return }
    Write-Info "Discord does not load this $($Installation.Label) folder yet. Injecting changes the classic Discord app:"
    for ($i = 0; $i -lt $classic.Count; $i++) {
        Write-Host "  [$($i + 1)] $($classic[$i].Name)" -ForegroundColor White
        Write-Host "       Folder : $($classic[$i].Classic)" -ForegroundColor Gray
        Write-Host "       Loads  : $(if ($classic[$i].Loads) { $classic[$i].Loads } else { 'nothing, not patched' })" -ForegroundColor Gray
    }
    $number = 1
    if ($classic.Count -gt 1) { $number = Ask-Choice "Which Discord?" $classic.Count }
    if (-not $number) { Write-Info "Nothing was injected."; return }
    $client = $classic[$number - 1]
    if (-not (Ask-YesNo "Close $($client.Name) and inject $($Installation.Label) into it?")) { Write-Info "Nothing was injected."; return }
    $phoenix = Get-PhoenixState $client
    $code    = Invoke-Tool $Installation.Root "node" @("scripts/runInstaller.mjs", "--", "--install", "--location", $client.Base)
    if ($phoenix -ne (Get-PhoenixState $client)) { Exit-Fatal "The $($Installation.Label) installer changed files of Discord Phoenix." "Reinstall Discord to repair it, and please report this: $PLUGIN_URL/issues" }
    $after = Find-DiscordClients | Where-Object { $_.Base -eq $client.Base } | Select-Object -First 1
    if ($code -eq 0 -and (Test-LoadsInstallation $after $Installation)) { Write-Success "$($client.Name) now loads $($Installation.Label)." }
    else { Write-Warn "The injection did not work. $($client.Name) loads: $(if ($after.Loads) { $after.Loads } else { 'nothing' })" }
}

function Restart-Discord {
    param($Installation)
    $client = Find-DiscordClients | Where-Object { $_.IsClassic -and (Test-LoadsInstallation $_ $Installation) } | Select-Object -First 1
    if (-not $client) { return }
    if (-not (Ask-YesNo "Restart $($client.Name) now?")) { Write-Info "Restart $($client.Name) yourself to load the new version."; return }
    Get-Process -Name $client.Name -ErrorAction SilentlyContinue | Where-Object { "$($_.Path)" -like "$($client.Classic)\*" } | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    $launcher = Join-Path $client.Base "$($client.Name).exe"
    $updater  = Join-Path $client.Base "Update.exe"
    if (Test-Path -LiteralPath $launcher) { Start-Process -FilePath $launcher }
    elseif (Test-Path -LiteralPath $updater) { Start-Process -FilePath $updater -ArgumentList "--processStart $($client.Name).exe" }
    else { Write-Warn "Please start $($client.Name) yourself."; return }
    Write-Success "$($client.Name) is restarting."
}

function Write-Summary {
    param([string]$Text, [hashtable[]]$Lines)
    Write-Progress -Activity $script:Activity -Completed
    Write-Host ""
    Write-Host ("=" * 62) -ForegroundColor Green
    Write-Host "  $Text" -ForegroundColor Green
    Write-Host ("=" * 62) -ForegroundColor Green
    foreach ($line in $Lines) { if ($line.Value) { Write-Host ("  {0,-10}: {1}" -f $line.Name, $line.Value) -ForegroundColor Gray } }
    Write-Host ""
}

function Update-SearchPath {
    $env:PATH = [Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" + [Environment]::GetEnvironmentVariable("PATH", "User")
}

function Install-Requirement {
    param([string]$Command, [string]$Name, [string]$WingetId, [string]$Url)
    if (Test-CommandExists $Command) { return }
    Write-Warn "$Name is not installed."
    if ((Test-CommandExists "winget") -and (Ask-YesNo "Install $Name with winget?" $true)) {
        Invoke-Tool $env:USERPROFILE "winget" @("install", "--id", $WingetId, "-e") | Out-Null
        Update-SearchPath
        if (Test-CommandExists $Command) { Write-Success "$Name was installed."; return }
    }
    if (Ask-YesNo "Open the download page of ${Name}?") { Start-Process $Url }
    Exit-Fatal "$Name is needed. Install it and run this script again." $Url
}

function Install-Pnpm {
    if (Test-CommandExists "pnpm") { return }
    if (-not (Test-CommandExists "npm")) { Exit-Fatal "npm is missing. It comes with Node.js." "Download it from https://nodejs.org" }
    Write-Info "pnpm is not installed. You need it for later builds."
    if (-not (Ask-YesNo "Install pnpm with npm?" $true)) { return }
    Invoke-Tool $env:USERPROFILE "npm" @("install", "-g", "pnpm") | Out-Null
    Update-SearchPath
    if (Test-CommandExists "pnpm") { Write-Success "pnpm was installed." } else { Write-Warn "pnpm could not be installed. It is used for this run only." }
}

function Get-NewMod {
    Write-Info "No Vencord or Equicord source folder was found. A normal installation cannot load userplugins."
    if (-not (Ask-YesNo "Download one now?" $true)) { return Read-InstallationPath }
    Write-Host "  [1] Vencord" -ForegroundColor White
    Write-Host "  [2] Equicord" -ForegroundColor White
    $number = Ask-Choice "Which one?" 2
    if (-not $number) { Exit-Fatal "Cancelled. Nothing was changed." }
    $mod = if ($number -eq 1) { $MODS.vencord } else { $MODS.equicord }
    $parent = "$(Read-Host "  Create the $($mod.Label) folder in (empty for $env:USERPROFILE)")".Trim().Trim('"')
    if (-not $parent) { $parent = $env:USERPROFILE }
    $target = Join-Path $parent $mod.Label
    if (Test-Path -LiteralPath $target) { Exit-Fatal "This folder already exists: $target Nothing was changed." }
    Ensure-Directory $parent
    if ((Invoke-Tool $parent "git" @("clone", $mod.Repo, $mod.Label)) -ne 0) { Exit-Fatal "Downloading $($mod.Label) failed." }
    $found = Get-Installation $target
    if (-not $found -or $found.Problem) { Exit-Fatal "The downloaded $($mod.Label) cannot be used. $(if ($found) { $found.Problem })" $target }
    return $found
}

Write-Title "Setup" 6

Start-Stage "Checking requirements"
Install-Requirement "git" "Git" "Git.Git" "https://git-scm.com/downloads"
Install-Requirement "node" "Node.js" "OpenJS.NodeJS.LTS" "https://nodejs.org"
Install-Pnpm
Assert-Git

Start-Stage "Finding Vencord or Equicord"
$clients      = @(Find-DiscordClients)
$installation = Select-Installation $Path $clients
if (-not $installation) { $installation = Get-NewMod }
Show-Installation $installation $clients
Assert-PluginFolder $installation
Assert-Node $installation.NodeMajor
$pnpm = Get-PnpmRunner $installation
if (-not (Ask-YesNo "Install $PLUGIN_NAME here?" $true)) { Exit-Fatal "Cancelled. The plugin was not installed." }

Start-Stage "Downloading the newest release"
$release = Get-LatestRelease
$files   = Get-ReleaseFiles $release

Start-Stage "Installing the plugin"
$backup = Install-Plugin $installation $pnpm $release $files

Start-Stage "Connecting Discord"
Connect-Discord $installation
Restart-Discord $installation

Write-Summary "$PLUGIN_NAME $($release.Version) is installed" @(
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Folder";   Value = $installation.Root },
    @{ Name = "Backup";   Value = $backup },
    @{ Name = "Next";     Value = "Restart Discord and enable $PLUGIN_NAME in the plugin settings." }
)
