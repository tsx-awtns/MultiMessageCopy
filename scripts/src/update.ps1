#Requires -Version 5.1
<#
  update.ps1

  Updates MultiMessageCopy in a Vencord or Equicord source folder to the newest release.
  Only the chosen target is rebuilt and restarted: the Discord desktop app, the browser build, or Vesktop or Equibop.
  Without a target it behaves like earlier versions and offers to restart every app that loads the folder.
  If a step fails, the previous version and build are restored. Discord Phoenix is never touched.
#>

param([string]$Path = $env:MMC_SOURCE_PATH, [switch]$CheckOnly, [string]$Target = $env:MMC_TARGET, [string]$App = $env:MMC_APP, [switch]$Recover)

. common.ps1

Write-Title "Updater" 7

Start-Stage "Finding your installation"
$clients      = @(Find-Clients)
$installation = Select-Installation $Path $clients -NeedsPlugin
if (-not $installation) {
    Write-Info "No folder with $PLUGIN_NAME was found."
    $installation = Read-InstallationPath
}
Show-Installation $installation $clients
$resolved = Resolve-Target $installation $Target $App
$Target = $resolved.Target
$client = $resolved.App
if ($Target) { Write-Info "Target    : $($TARGETS[$Target])$(if ($client) { ", $($client.Label)" })" }
if (-not $CheckOnly) { Assert-PluginFolder $installation }
Resolve-Interrupted $installation.Root -Recover:$Recover -ShowOnly:$CheckOnly

Start-Stage "Comparing versions"
$release = Get-LatestRelease
$current = $installation.PluginVersion
Write-Info "Platform  : $($installation.Label) $($installation.ModVersion)"
Write-Info "Installed : $(if ($current) { $current } else { '(unknown)' })"
Write-Info "Available : $($release.Version)"
$fromPlugin = (Split-Path $PSScriptRoot -Leaf) -like "mmc-update-*"
if ($fromPlugin) { Write-Info "Started by the plugin, so only $PLUGIN_NAME is updated." }
$updates = @(if (-not $fromPlugin) { Get-Updates $installation $clients $Target })
Show-Updates $updates
$parsed = $null
if (-not [version]::TryParse($current, [ref]$parsed)) { $parsed = [version]"0.0" }
if ($CheckOnly) {
    Write-Progress -Activity $script:Activity -Completed
    Write-Info $(if ($parsed -lt [version]$release.Version) { "An update is available." } else { "You have the newest version." })
    exit 0
}
$isNewer = $parsed -lt [version]$release.Version
if ($isNewer -and $release.Notes) {
    Write-Host ""
    foreach ($line in @($release.Notes -split "`r?`n" | Select-Object -First 30)) { Write-Host "    $line" -ForegroundColor Gray }
}
$question = if ($isNewer) { "Update $PLUGIN_NAME to $($release.Version)?" } elseif ($parsed -eq [version]$release.Version) { "You already have this version. Install it again?" } else { "Your version is newer than the release. Replace it with the older one?" }
$others = @($updates | Where-Object { $_.State -eq "available" })
$plugin = if ($isNewer -and -not $others.Count) { $true } else { Ask-YesNo $question $isNewer }
$chosen = @(Select-Updates $updates)
if (-not $plugin -and -not $chosen.Count) {
    Write-Progress -Activity $script:Activity -Completed
    Write-Info "Nothing was changed."
    exit 0
}
if (-not $plugin -and -not @($chosen | Where-Object { $_.Kind -eq "mod" }).Count) {
    try {
        Update-PrivateTools $chosen
        Complete-Created
    }
    finally { Undo-Created }
    Remove-TempFolder
    Write-Progress -Activity $script:Activity -Completed
    Write-Success "The private build tools are up to date. Nothing else was changed."
    exit 0
}

try {
    Start-Stage "Checking requirements"
    Update-PrivateTools $chosen
    Initialize-Tools $installation.NodeMajor $installation.PnpmVersion
    $pnpm = Get-PnpmRunner $installation
    $move = Get-ModMove $installation $chosen
    Initialize-Move $move

    Start-Stage $(if ($plugin) { "Downloading version $($release.Version)" } else { "Keeping $PLUGIN_NAME $current" })
    $files = if ($plugin) { Get-ReleaseFiles $release } else { $null }

    Start-Stage "Backing up and replacing files"
    $backup = Invoke-Change $installation $pnpm $(if ($plugin) { "update" } else { "update-mod" }) $(if ($plugin) { $release.Version } else { $current }) $files $false $Target $client $move
}
finally { Undo-Created }
$installation = Get-Installation $installation.Root
$commit       = "$(Read-Git $installation.Root @("rev-parse", "--short=7", "HEAD"))"

Start-Stage "Connecting your app"
Connect-Client $installation $Target $client
Restart-Clients $installation $Target $client

Write-Summary "$PLUGIN_NAME $($installation.PluginVersion) is $(if ($Target -eq "web") { "built for your browser" } else { "installed" })" @(
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)$(if ($commit) { " ($commit)" })" },
    @{ Name = "Folder";   Value = $installation.Root },
    @{ Name = "Before";   Value = $current },
    @{ Name = "Backup";   Value = $backup }
)
