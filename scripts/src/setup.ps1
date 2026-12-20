#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy into a Vencord or Equicord source folder and builds it.
  If a step fails, an existing installation and the previous build are restored. Discord Phoenix is never touched.
#>

param([string]$Path)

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
