#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy for one target: the Discord desktop app, Discord in the browser,
  or Vesktop and Equibop. Every target is built from a Vencord or Equicord source folder.
  If a step fails, an existing installation and the previous build are restored. Discord Phoenix is never touched.
#>

param([string]$Path, [string]$Target, [string]$Mod)

. common.ps1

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

function Get-NewMod {
    param([string]$Id, [string]$Name)
    $mod = $MODS[$Id]
    $Separate = [bool]$Name
    if (-not $Name) { $Name = $mod.Label }
    if (-not $Separate) {
        Write-Info "No $($mod.Label) source folder was found. A normal installation cannot load userplugins."
        if (-not (Ask-YesNo "Download $($mod.Label) now?" $true)) { return Read-InstallationPath $Id }
    }
    $parent = "$(Read-Host "  Create the folder $Name in (empty for $env:USERPROFILE)")".Trim().Trim('"')
    if (-not $parent) { $parent = $env:USERPROFILE }
    $folder = Join-Path $parent $Name
    if (Test-Path -LiteralPath $folder) { Exit-Fatal "This folder already exists: $folder Nothing was changed." }
    Ensure-Directory $parent
    if ((Invoke-Tool $parent "git" @("clone", $mod.Repo, $Name)) -ne 0) { Exit-Fatal "Downloading $($mod.Label) failed." }
    $found = Get-Installation $folder
    if (-not $found -or $found.Problem) { Exit-Fatal "The downloaded $($mod.Label) cannot be used. $(if ($found) { $found.Problem })" $folder }
    return $found
}

Write-Title "Setup" 6

Start-Stage "Checking requirements"
Install-Requirement "git" "Git" "Git.Git" "https://git-scm.com/downloads"
Install-Requirement "node" "Node.js" "OpenJS.NodeJS.LTS" "https://nodejs.org"
Assert-Git

Start-Stage "Choosing what to install for"
$Target = Select-Target $Target
$choice = Select-Mod $Target $Mod
$app    = $choice.App
Write-Success "Target : $($TARGETS[$Target]), $(if ($app) { "$($app.Label) with " })$($MODS[$choice.Mod].Label)"
$clients      = @(Find-Clients)
$installation = Select-Installation $Path $clients -Mod $choice.Mod
if (-not $installation) { $installation = Get-NewMod $choice.Mod }
Show-Installation $installation $clients
if (-not $Path -and -not (Confirm-SharedFolder $installation $clients $Target $app)) {
    if (-not (Ask-YesNo "Download a separate $($MODS[$choice.Mod].Label) folder for this target instead?" $true)) { Exit-Fatal "Cancelled. Nothing was changed." }
    $installation = Get-NewMod $choice.Mod "$($MODS[$choice.Mod].Label)-$(if ($app) { $app.Label } else { @{ desktop = 'Desktop'; web = 'Web' }[$Target] })"
    Show-Installation $installation $clients
}
Assert-PluginFolder $installation
Assert-Node $installation.NodeMajor
$pnpm = Get-PnpmRunner $installation
if (-not (Ask-YesNo "Install $PLUGIN_NAME here?" $true)) { Exit-Fatal "Cancelled. The plugin was not installed." }

Start-Stage "Downloading the newest release"
$release = Get-LatestRelease
$files   = Get-ReleaseFiles $release

Start-Stage "Installing the plugin"
$backup = Install-Plugin $installation $pnpm $release $files $Target $app

Start-Stage "Connecting $($TARGETS[$Target])"
Connect-Client $installation $Target $app
Restart-Clients $installation $Target $app

Write-Summary "$PLUGIN_NAME $($release.Version) is installed" @(
    @{ Name = "Target";   Value = "$($TARGETS[$Target])$(if ($app) { ", $($app.Label)" })" },
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Folder";   Value = $installation.Root },
    @{ Name = "Backup";   Value = $backup },
    @{ Name = "Next";     Value = $(if ($Target -eq "web") { "Load the build in your browser as shown above and enable $PLUGIN_NAME in the plugin settings." } else { "Restart your app and enable $PLUGIN_NAME in the plugin settings." }) }
)
