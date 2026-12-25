#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy for one target: the Discord desktop app, Discord in the browser,
  or Vesktop and Equibop. Every target is built from a Vencord or Equicord source folder.
  If a step fails, an existing installation and the previous build are restored. Discord Phoenix is never touched.
#>

param([string]$Path, [string]$Target, [string]$Mod, [switch]$Recover)

. common.ps1

function Get-NewMod {
    param([string]$Id, [string]$Name)
    $mod = $MODS[$Id]
    $Separate = [bool]$Name
    if (-not $Name) { $Name = $mod.Label }
    if (-not $Separate) {
        Write-Info "No $($mod.Label) source folder was found. A normal installation cannot load userplugins."
        if (-not (Ask-YesNo "Set up a new $($mod.Label) source folder?" $true)) { return Read-InstallationPath $Id }
    }
    $parent = "$(Read-Host "  Create the folder $Name in (empty for $env:USERPROFILE)")".Trim().Trim('"')
    if (-not $parent) { $parent = $env:USERPROFILE }
    if (-not [IO.Path]::IsPathRooted($parent)) { Exit-Fatal "Please enter a full path. Nothing was changed." }
    $folder = Join-Path ([IO.Path]::GetFullPath($parent)) $Name
    if (Test-Path -LiteralPath $folder) { Exit-Fatal "This folder already exists: $folder Nothing was changed." }
    return [PSCustomObject]@{ Root = $folder; Id = $Id; Label = $mod.Label; ModVersion = ""; PnpmVersion = $null; NodeMajor = [int]$TOOLS.node.Minimum; IsNew = $true }
}

function Get-ModSource {
    param($Planned)
    $parent = Split-Path $Planned.Root -Parent
    Assert-Space $parent 1536MB
    Ensure-Directory $parent
    Lock-Installation $Planned.Root
    Resolve-Interrupted $Planned.Root
    $transaction = $null
    $found       = $null
    $finished    = $false
    $problem     = "it was stopped"
    try {
        $transaction = New-Transaction "clone" $Planned.Root $Planned.Id
        $partial     = Get-PartialName (Split-Path $Planned.Root -Leaf) $transaction.Record.id
        $transaction.Record.partial = $partial
        Save-Transaction $transaction
        if ((Invoke-Tool $parent "git" @("clone", "--quiet", $MODS[$Planned.Id].Repo, $partial)) -ne 0) { throw "Git could not download it" }
        Enter-State $transaction "PREPARED" "prepared"
        Enter-State $transaction "APPLYING" "clone"
        $script:Created.Add($Planned.Root)
        [IO.Directory]::Move((Join-Path $parent $partial), $Planned.Root)
        Enter-State $transaction "VERIFYING" "verify"
        $found = Get-Installation $Planned.Root
        if (-not $found -or $found.Problem) { throw "it cannot be used. $(if ($found) { $found.Problem })" }
        Enter-State $transaction "COMMITTED" "committed"
        $finished = $true
    }
    catch { $problem = $_.Exception.Message.TrimEnd('.') }
    finally {
        if (-not $finished -and $transaction) { Write-Restored (Undo-Tools $transaction) }
        Unlock-Installation
    }
    if (-not $finished) { Exit-Fatal "Downloading $($Planned.Label) failed: $problem. Nothing was changed." "Check your internet connection and run this script again." }
    Write-Success "$($found.Label) $($found.ModVersion) is in $($found.Root)"
    return $found
}

function Show-Plan {
    param($Installation, [object[]]$Missing, [bool]$IsNew, [string]$Target, [object[]]$Chosen)
    $steps = @()
    foreach ($item in $Chosen) { $steps += if ($item.Kind -eq "mod") { "Update $($item.Label) to its newest version, $($item.Available)" } else { "Update the private copy of $($item.Label) to $($item.Available)" } }
    foreach ($item in $Missing) { $steps += "$($item.Tool.Label) $($item.Reason): download $($item.Tool.Version) from $($item.Tool.Site) ($(Get-Megabytes $item.Tool) MB) as a private copy into $TOOL_FOLDER. Windows is not changed." }
    if ($IsNew) { $steps += "Download the source code of $($Installation.Label) from GitHub into $($Installation.Root)" }
    $steps += "Download the newest $PLUGIN_NAME from GitHub and check it"
    $steps += "Load the packages the build needs from npmjs.org, copy the plugin into $($Installation.Root) and build"
    $steps += if ($Target -eq "web") { "Show how to load the build in your browser" } else { "Ask again before an app is closed, connected or restarted" }
    Write-Host ""
    Write-Host "  Setup will:" -ForegroundColor White
    for ($i = 0; $i -lt $steps.Count; $i++) { Write-Host "  $($i + 1). $($steps[$i])" -ForegroundColor Gray }
    Write-Host "  If something fails, everything this run added is removed again." -ForegroundColor Gray
    Write-Host "  What is loaded and stored: $PLUGIN_URL/blob/main/PRIVACY.md" -ForegroundColor Gray
}

Write-Title "Setup" 7

try {
    Start-Stage "Choosing what to install for"
    $Target = Select-Target $Target
    $choice = Select-Mod $Target $Mod
    $app    = $choice.App
    Write-Success "Target : $($TARGETS[$Target]), $(if ($app) { "$($app.Label) with " })$($MODS[$choice.Mod].Label)"
    $clients      = @(Find-Clients)
    $installation = Select-Installation $Path $clients -Mod $choice.Mod
    if (-not $installation) { $installation = Get-NewMod $choice.Mod }
    if (-not (Get-Field $installation "IsNew")) {
        Show-Installation $installation $clients
        if (-not $Path -and -not (Confirm-SharedFolder $installation $clients $Target $app)) {
            if (-not (Ask-YesNo "Set up a separate $($MODS[$choice.Mod].Label) folder for this target instead?" $true)) { Exit-Fatal "Cancelled. Nothing was changed." }
            $installation = Get-NewMod $choice.Mod "$($MODS[$choice.Mod].Label)-$(if ($app) { $app.Label } else { @{ desktop = 'Desktop'; web = 'Web' }[$Target] })"
        }
    }
    $isNew = [bool](Get-Field $installation "IsNew")
    if (-not $isNew) {
        Assert-PluginFolder $installation
        Resolve-Interrupted $installation.Root -Recover:$Recover
    }

    Start-Stage "Checking requirements"
    $missing = @(Get-MissingTools $installation.NodeMajor $installation.PnpmVersion)
    if (-not $missing.Count) { Write-Success "Node.js and Git are ready." }
    $chosen = @()
    if (-not $isNew) {
        $updates = @(Get-Updates $installation $clients $Target)
        Show-Updates $updates
        $chosen  = @(Select-Updates $updates)
    }
    Show-Plan $installation $missing $isNew $Target $chosen
    if (-not (Ask-YesNo "Install $PLUGIN_NAME like this?" (-not $missing.Count -and -not $isNew))) { Exit-Fatal "Cancelled. The plugin was not installed. Nothing was changed." }

    Start-Stage "Preparing the build"
    Update-PrivateTools $chosen
    Initialize-Tools $installation.NodeMajor $installation.PnpmVersion -Approved
    if ($isNew) {
        $installation = Get-ModSource $installation
        Initialize-Tools $installation.NodeMajor $installation.PnpmVersion -Approved
    }
    $pnpm = Get-PnpmRunner $installation
    $move = Get-ModMove $installation $chosen
    Initialize-Move $move

    Start-Stage "Downloading the newest release"
    $release = Get-LatestRelease
    $files   = Get-ReleaseFiles $release

    Start-Stage "Installing the plugin"
    $backup = Invoke-Change $installation $pnpm $(if ($installation.HasPlugin) { "update" } else { "install" }) $release.Version $files $false $Target $app $move
}
finally { Undo-Created }
$installation = Get-Installation $installation.Root

Start-Stage "Connecting $($TARGETS[$Target])"
Connect-Client $installation $Target $app
Restart-Clients $installation $Target $app

Write-Summary "$PLUGIN_NAME $($release.Version) is $(if ($Target -eq "web") { "built for your browser" } else { "installed" })" @(
    @{ Name = "Target";   Value = "$($TARGETS[$Target])$(if ($app) { ", $($app.Label)" })" },
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Folder";   Value = $installation.Root },
    @{ Name = "Backup";   Value = $backup },
    @{ Name = "Next";     Value = $(if ($Target -eq "web") { "Load the extension in your browser as shown above. Without this step, $PLUGIN_NAME is not in your browser." } else { "Restart your app and enable $PLUGIN_NAME in the plugin settings." }) }
)
