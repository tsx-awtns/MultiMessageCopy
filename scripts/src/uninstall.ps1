#Requires -Version 5.1
<#
  uninstall.ps1

  Removes MultiMessageCopy from a Vencord or Equicord source folder and builds it again.
  Only src\userplugins\MultiMessageCopy is deleted, after a backup.
#>

param([string]$Path)

. common.ps1

Write-Title "Uninstaller" 3

Start-Stage "Finding your installation"
$clients      = @(Find-DiscordClients)
$installation = Select-Installation $Path $clients -NeedsPlugin
if (-not $installation) { $installation = Read-InstallationPath }
Show-Installation $installation $clients
Assert-PluginFolder $installation
if (-not (Test-Path -LiteralPath $installation.Plugin)) { Exit-Fatal "$PLUGIN_NAME is not installed there. Nothing was changed." }
Write-Info "This folder will be deleted: $($installation.Plugin)"
if (-not (Ask-YesNo "Uninstall ${PLUGIN_NAME}?")) { Exit-Fatal "Cancelled. Nothing was changed." }
Assert-Node $installation.NodeMajor
$pnpm = Get-PnpmRunner $installation

Start-Stage "Removing the plugin"
$backup = Backup-Plugin $installation
Remove-Item -LiteralPath $installation.Plugin -Recurse -Force
Write-Success "The plugin folder was removed."

Start-Stage "Building $($installation.Label)"
try { Invoke-ModBuild $installation $pnpm "" }
catch { Exit-Fatal "The plugin is removed, but the build failed: $($_.Exception.Message)" "Run 'pnpm build' in $($installation.Root)" }
Restart-Discord $installation

Write-Summary "$PLUGIN_NAME was uninstalled" @(
    @{ Name = "Platform"; Value = "$($installation.Label) $($installation.ModVersion)" },
    @{ Name = "Backup";   Value = $backup }
)
