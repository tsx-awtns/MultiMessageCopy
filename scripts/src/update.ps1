#Requires -Version 5.1
<#
  update.ps1

  Updates MultiMessageCopy in a Vencord or Equicord source folder to the newest release.
  If a step fails, the previous version and build are restored. Discord Phoenix is never touched.
#>

param([string]$Path = $env:MMC_SOURCE_PATH, [switch]$CheckOnly)

. common.ps1

Write-Title "Updater" 7

Start-Stage "Finding your installation"
$clients      = @(Find-DiscordClients)
$installation = Select-Installation $Path $clients -NeedsPlugin
if (-not $installation) {
    Write-Info "No folder with $PLUGIN_NAME was found."
    $installation = Read-InstallationPath
}
Show-Installation $installation $clients
if (-not $CheckOnly) { Assert-PluginFolder $installation }

Start-Stage "Comparing versions"
$release = Get-LatestRelease
$current = $installation.PluginVersion
Write-Info "Platform  : $($installation.Label) $($installation.ModVersion)"
Write-Info "Installed : $(if ($current) { $current } else { '(unknown)' })"
Write-Info "Available : $($release.Version)"
$parsed = $null
if (-not [version]::TryParse($current, [ref]$parsed)) { $parsed = [version]"0.0" }
if ($CheckOnly) {
    Write-Progress -Activity $script:Activity -Completed
    Write-Info $(if ($parsed -lt [version]$release.Version) { "An update is available." } else { "You have the newest version." })
    exit 0
}
if ($parsed -ge [version]$release.Version) {
    $question = if ($parsed -eq [version]$release.Version) { "You already have this version. Install it again?" } else { "Your version is newer than the release. Replace it with the older one?" }
    if (-not (Ask-YesNo $question)) {
        Write-Progress -Activity $script:Activity -Completed
        Write-Info "Nothing was changed."
        exit 0
    }
}
elseif ($release.Notes) {
    Write-Host ""
    foreach ($line in @($release.Notes -split "`r?`n" | Select-Object -First 30)) { Write-Host "    $line" -ForegroundColor Gray }
}

Start-Stage "Checking requirements"
Assert-Git
Assert-Node $installation.NodeMajor
$pnpm = Get-PnpmRunner $installation

Start-Stage "Downloading version $($release.Version)"
$files = Get-ReleaseFiles $release

Start-Stage "Backing up and replacing the plugin"
$backup = Install-Plugin $installation $pnpm $release $files

Start-Stage "Connecting Discord"
Connect-Discord $installation
Restart-Discord $installation

Write-Summary "$PLUGIN_NAME $($release.Version) is installed" @(
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Folder";   Value = $installation.Root },
    @{ Name = "Before";   Value = $current },
    @{ Name = "Backup";   Value = $backup }
)
