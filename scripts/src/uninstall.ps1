#Requires -Version 5.1
<#
  uninstall.ps1

  Removes MultiMessageCopy from a Vencord or Equicord source folder and builds it again.
  Only src\userplugins\MultiMessageCopy is deleted, after a backup.
#>

param([string]$Path, [string]$Target, [string]$App)

. common.ps1

Write-Title "Uninstaller" 3

Start-Stage "Finding your installation"
$clients      = @(Find-Clients)
$installation = Select-Installation $Path $clients -NeedsPlugin
if (-not $installation) { $installation = Read-InstallationPath }
Show-Installation $installation $clients
$chosen = Resolve-Target $installation $Target $App
$Target = $chosen.Target
$users  = @(Get-TargetUsers $installation $clients)
if ($users.Count -gt 1) { Write-Warn "$(@($users | ForEach-Object { $_.Name }) -join ', ') load this folder. The plugin is removed for all of them." }
Assert-PluginFolder $installation
if (-not (Test-Path -LiteralPath $installation.Plugin)) { Exit-Fatal "$PLUGIN_NAME is not installed there. Nothing was changed." }
Write-Info "This folder will be deleted: $($installation.Plugin)"
if (-not (Ask-YesNo "Uninstall ${PLUGIN_NAME}?")) { Exit-Fatal "Cancelled. Nothing was changed." }
Initialize-Tools $installation.NodeMajor $installation.PnpmVersion
$pnpm = Get-PnpmRunner $installation

Lock-Installation $installation
Start-Stage "Removing the plugin"
$backup = Backup-Plugin $installation
Remove-Item -LiteralPath $installation.Plugin -Recurse -Force
Write-Success "The plugin folder was removed."

Start-Stage "Building $($installation.Label)"
try { Invoke-ModBuild $installation $pnpm "" $Target }
catch { Exit-Fatal "The plugin is removed, but the build failed: $($_.Exception.Message)" "Run 'pnpm $(if ($Target -eq 'web') { 'buildWeb' } else { 'build' })' in $($installation.Root)" }
$script:Created.Clear()
Remove-SavedTargets $installation
Remove-TempFolder
Restart-Clients $installation $Target $chosen.App

Write-Summary "$PLUGIN_NAME was uninstalled" @(
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Backup";   Value = $backup }
)
