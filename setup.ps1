#Requires -Version 5.1
<#
  setup.ps1

  Installs MultiMessageCopy for one target: the Discord desktop app, Discord in the browser,
  or Vesktop and Equibop. Every target is built from a Vencord or Equicord source folder.
  If a step fails, an existing installation and the previous build are restored. Discord Phoenix is never touched.
#>

param([string]$Path, [string]$Target, [string]$Mod, [switch]$Recover)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$PLUGIN_NAME    = "MultiMessageCopy"
$PLUGIN_URL     = "https://github.com/tsx-awtns/MultiMessageCopy"
$RELEASE_API    = "https://api.github.com/repos/tsx-awtns/MultiMessageCopy/releases/latest"
$RELEASE_ASSET  = "MultiMessageCopy.zip"
$SETUP_ASSET    = "MultiMessageCopy-Setup.exe"
$CHECKSUM_ASSET = "SHA256SUMS.txt"
$SCRIPT_ASSETS  = @("setup.ps1", "update.ps1", "uninstall.ps1")
$SCRIPT_VERSION = "6.5.1"
$PLUGIN_SUBPATH = "src\userplugins\MultiMessageCopy"
$DATA_FOLDER    = Join-Path $env:APPDATA "MultiMessageCopy"
$CONFIG_FILE    = Join-Path $DATA_FOLDER "mmc-config.json"
$BACKUP_ROOT    = Join-Path $DATA_FOLDER "backups"
$TOOL_FOLDER    = Join-Path $env:LOCALAPPDATA "MultiMessageCopy\Tools"
$RUNTIME_FILES  = @("index.tsx", "native.ts", "styles.css", "src", "README.md", "LICENSE", "NOTICE")
$PACKAGE_RULES  = @{ ManifestVersion = 1; ManifestFile = "package-manifest.json"; Files = @("index.tsx", "native.ts", "styles.css", "README.md", "LICENSE", "NOTICE"); Folders = @(@{ Path = "src"; Extensions = @(".ts", ".tsx", ".css") }); Exclude = @(".test.", ".spec.", ".d.ts") }

$MODS = @{
    vencord = @{ Label = "Vencord"; Repo = "https://github.com/Vendicated/Vencord.git"; Dist = "dist"; Web = "dist"; Script = "Vencord" }
    equicord = @{ Label = "Equicord"; Repo = "https://github.com/Equicord/Equicord.git"; Dist = "dist\desktop"; Web = "dist\browser"; Script = "Equicord" }
}
$TARGETS = [ordered]@{
    desktop = "Discord Desktop Application"
    web = "Discord Web Browser"
    app = "Alternative Desktop Client"
}
$MOD_FILES   = @("src\Vencord.ts", "src\main\patcher.ts", "scripts\build\build.mjs", "scripts\runInstaller.mjs")
$BUILD_FILES = @("patcher.js", "preload.js", "renderer.js", "renderer.css")
$TOOLS = @{
    node = @{ Id = "node"; Label = "Node.js"; Version = "24.24.0"; Minimum = "22"; Site = "nodejs.org"; Url = "https://nodejs.org/dist/v24.24.0/node-v24.24.0-win-x64.zip"; Sha256 = "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc"; Bytes = "37858374"; Root = "node-v24.24.0-win-x64"; Programs = "" }
    git = @{ Id = "git"; Label = "Git"; Version = "2.56.1"; Minimum = "2"; Site = "github.com"; Url = "https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/MinGit-2.56.1.2-64-bit.zip"; Sha256 = "e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28"; Bytes = "52686313"; Root = ""; Programs = "cmd" }
}
$APPS = @(
    @{ Id = "vesktop"; Label = "Vesktop"; Repo = "Vencord/Vesktop"; Mod = "vencord"; Setting = "vencordDir"; DataVariable = "VENCORD_USER_DATA_DIR"; Portable = $true; Marker = "vencordDesktopMain"; Files = @("dist\vencordDesktopMain.js", "dist\vencordDesktopPreload.js", "dist\vencordDesktopRenderer.js", "dist\vencordDesktopRenderer.css") }
    @{ Id = "equibop"; Label = "Equibop"; Repo = "Equicord/Equibop"; Mod = "equicord"; Setting = "equicordDir"; DataVariable = "EQUICORD_USER_DATA_DIR"; Portable = $false; Marker = "dist/equibop"; Files = @("dist\equibop\main.js", "dist\equibop\preload.js", "dist\equibop\renderer.js", "dist\equibop\renderer.css") }
)
$TEMP_BASE      = Join-Path ([IO.Path]::GetTempPath()) "mmc_$([IO.Path]::GetRandomFileName())"

$script:SystemPath   = $env:PATH
$script:Created      = New-Object Collections.Generic.List[string]
$script:Replaced     = New-Object Collections.Generic.List[string]
$VERSION_API         = "https://api.github.com/repos"
$NODE_VERSIONS       = "https://nodejs.org/dist/index.json"
$LOCK_FILE           = "pnpm-lock.yaml"
$UNFINISHED     = "unfinished-rollback.json"
$PACKAGE_FILES       = @("package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "patches", "packages")
$script:CurrentStage = 0
$script:TotalStages  = 1
$script:Activity     = $PLUGIN_NAME

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
public static class MmcFiles {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr security, uint mode, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern uint GetFinalPathNameByHandleW(SafeFileHandle file, StringBuilder path, uint size, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileExW(string from, string to, uint flags);
    public static string Real(string path) {
        using (SafeFileHandle file = CreateFileW(path, 0, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero)) {
            if (file.IsInvalid) return null;
            StringBuilder text = new StringBuilder(32768);
            uint length = GetFinalPathNameByHandleW(file, text, 32768, 0);
            return length == 0 || length >= 32768 ? null : text.ToString();
        }
    }
    public static void Move(string from, string to) {
        if (!MoveFileExW(from, to, 9)) throw new Win32Exception(Marshal.GetLastWin32Error());
    }
}
'@

$JOURNAL_FORMAT  = "mmc-transaction"
$JOURNAL_VERSION = 1
$OPERATIONS      = @("install", "update", "repair", "rollback", "uninstall", "update-mod", "clone", "tools")
$OPEN_STATES     = @("PREPARING", "PREPARED", "APPLYING", "BUILDING", "VERIFYING", "ROLLING_BACK", "RECOVERY_REQUIRED")
$ALLOWED_BEFORE  = @{
    PREPARED          = @("PREPARING")
    APPLYING          = @("PREPARED", "BUILDING", "APPLYING")
    BUILDING          = @("APPLYING", "BUILDING")
    VERIFYING         = @("APPLYING", "VERIFYING")
    COMMITTED         = @("VERIFYING")
    ROLLING_BACK      = $OPEN_STATES
    ROLLED_BACK       = @("ROLLING_BACK", "PREPARING")
    RECOVERY_REQUIRED = @("ROLLING_BACK")
    FAILED            = $OPEN_STATES
}
$STATES          = @($ALLOWED_BEFORE.Keys) + "PREPARING"
$HELPERS         = @("node.exe", "git.exe", "cmd.exe", "pnpm.exe", "npm.exe", "esbuild.exe")
$PART_SUFFIX            = ".mmc-part"
$TEXT_DAMAGED         = "its backup is missing or damaged"
$TEXT_OTHERS          = "another program changed it"
$TEXT_DIFFERENT       = "it is not as before"
$RECOVERY_CODE   = 9
$script:FolderLock = $null

function Invoke-Point {
    param([string]$Name)
    if ($RELEASE_API -like "http://127.0.0.1:*" -and $env:MMC_TEST_STOP_AT -eq $Name) { [Diagnostics.Process]::GetCurrentProcess().Kill(); Start-Sleep -Seconds 60 }
}

function Get-Stamp {
    return [datetime]::UtcNow.ToString("yyyyMMdd_HHmmss")
}

function Get-RealPath {
    param([string]$Path)
    $real = [MmcFiles]::Real($Path)
    if (-not $real) {
        $parent = Split-Path $Path -Parent
        if (-not $parent) { return $Path }
        return Join-Path (Get-RealPath $parent) (Split-Path $Path -Leaf)
    }
    if ($real.StartsWith('\\?\UNC\')) { return "\\$($real.Substring(8))" }
    if ($real.StartsWith('\\?\')) { return $real.Substring(4) }
    return $real
}

function Test-Link {
    param([string]$Path)
    try { return [bool]([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) } catch { return $false }
}

function Sync-File {
    param([string]$Path)
    if ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReadOnly) { [IO.File]::SetAttributes($Path, [IO.FileAttributes]::Normal) }
    $file = [IO.File]::Open($Path, "Open", "ReadWrite", "ReadWrite")
    try { $file.Flush($true) } finally { $file.Dispose() }
}

function Move-Durable {
    param([string]$From, [string]$To)
    for ($try = 0; $try -lt 60; $try++) {
        try { [MmcFiles]::Move($From, $To); return }
        catch { if (-not [IO.File]::Exists($From)) { throw }; Start-Sleep -Milliseconds 50 }
    }
    [MmcFiles]::Move($From, $To)
}

function Write-Durable {
    param([string]$Path, [string]$Text)
    Ensure-Directory (Split-Path $Path -Parent)
    $next = "$Path.mmc-new"
    [IO.File]::WriteAllText($next, $Text, (New-Object Text.UTF8Encoding $false))
    Sync-File $next
    Move-Durable $next $Path
}

function Copy-OneFile {
    param([string]$From, [string]$To, [string]$Planned = "")
    Ensure-Directory (Split-Path $To -Parent)
    if ([IO.File]::Exists($To) -and ([IO.File]::GetAttributes($To) -band [IO.FileAttributes]::ReadOnly)) { [IO.File]::SetAttributes($To, [IO.FileAttributes]::Normal) }
    $part = "$To$PART_SUFFIX"
    try {
        [IO.File]::Copy($From, $part, $true)
        Sync-File $part
        [MmcFiles]::Move($part, $To)
        return
    }
    catch {
        try { [IO.File]::Delete($part) } catch { Write-Verbose "$part is in use." }
        if (-not [IO.File]::Exists($To)) { throw }
    }
    if ($Planned) {
        Ensure-Directory (Split-Path $Planned -Parent)
        [IO.File]::Copy($From, $Planned, $true)
        Sync-File $Planned
    }
    $bytes = [IO.File]::ReadAllBytes($From)
    $file  = [IO.File]::Open($To, "Open", "Write", "ReadWrite")
    try {
        $file.SetLength(0)
        $file.Write($bytes, 0, $bytes.Length)
        $file.Flush($true)
    }
    finally { $file.Dispose() }
    [IO.File]::SetLastWriteTimeUtc($To, [IO.File]::GetLastWriteTimeUtc($From))
}

function Test-Beginning {
    param([string]$Path, [string]$Whole)
    try { return Test-BytesBeginning ([IO.File]::ReadAllBytes($Path)) ([IO.File]::ReadAllBytes($Whole)) }
    catch { return $false }
}

function Test-BytesBeginning {
    param([byte[]]$Bytes, [byte[]]$Whole)
    if ($Bytes.Length -ge $Whole.Length) { return $false }
    return [Convert]::ToBase64String($Bytes) -ceq [Convert]::ToBase64String($Whole, 0, $Bytes.Length)
}

function Get-TextSha256 {
    param([string]$Text)
    $hash = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($Text))
    return -join ($hash | ForEach-Object { $_.ToString("x2") })
}

function Get-FolderKey {
    param([string]$Root)
    return Get-InstallationId 'lock' '' (Get-RealPath $Root)
}

function Get-FolderKeys {
    param([string]$Root)
    return @((Get-FolderKey $Root), (Get-InstallationId 'lock' '' $Root) | Select-Object -Unique)
}

function Test-OldInstaller {
    foreach ($folder in @(Get-ChildItem -LiteralPath ([IO.Path]::GetTempPath()) -Directory -Filter "mmc-setup-*" -ErrorAction SilentlyContinue)) {
        if ($folder.Name -notmatch '^mmc-setup-(\d+)-') { continue }
        $process = Get-Process -Id ([int]$Matches[1]) -ErrorAction SilentlyContinue
        if ($process -and $process.ProcessName -like "MultiMessageCopy-Setup*") { return $true }
    }
    return $false
}

function Open-FolderLock {
    param([string]$Root)
    $folder = Join-Path $DATA_FOLDER "locks"
    Ensure-Directory $folder
    $open = New-Object Collections.Generic.List[IO.FileStream]
    foreach ($key in @(Get-FolderKeys $Root)) {
        $file = $null
        for ($try = 0; $try -lt 5 -and -not $file; $try++) {
            try { $file = [IO.File]::Open((Join-Path $folder "$key.lock"), "OpenOrCreate", "ReadWrite", "None") }
            catch { Start-Sleep -Milliseconds 100 }
        }
        if ($file) { $open.Add($file); continue }
        foreach ($other in $open) { $other.Dispose() }
        Exit-Fatal "Another installation is already running for this folder. Wait until it is done. Nothing was changed."
    }
    if (Test-OldInstaller) {
        foreach ($other in $open) { $other.Dispose() }
        Exit-Fatal "Another installation is already running for this folder. Wait until it is done. Nothing was changed."
    }
    return ,$open
}

function Close-FolderLock {
    param($Lock)
    if ($Lock) { foreach ($file in $Lock) { $file.Dispose() } }
}

function Lock-Installation {
    param([string]$Root)
    Unlock-Installation
    $script:FolderLock = Open-FolderLock $Root
}

function Unlock-Installation {
    Close-FolderLock $script:FolderLock
    $script:FolderLock = $null
}

function New-BackupName {
    param([string]$Prefix)
    $name = "$PLUGIN_NAME-$Prefix-$(Get-Stamp)"
    if (-not (Test-Path -LiteralPath (Join-Path $BACKUP_ROOT $name))) { return $name }
    for ($number = 2; ; $number++) { if (-not (Test-Path -LiteralPath (Join-Path $BACKUP_ROOT "${name}_$number"))) { return "${name}_$number" } }
}

function Get-KeptBackups {
    $keep = Get-Field (Read-JsonFile (Join-Path $DATA_FOLDER "installer-settings.json")) "keepBackups"
    if ($keep) { return [int]$keep }
    return 10
}

function New-FolderRecord {
    param([bool]$Existed, [string]$Backup)
    return [PSCustomObject]@{ existed = $Existed; backup = $(if ($Backup) { $Backup } else { $null }); files = [object[]]@(); written = [object[]]@() }
}

function New-Transaction {
    param([string]$Operation, [string]$Root, [string]$ModId = "", [string]$Target = "", [string]$AppId = "")
    $key = Get-FolderKey $Root
    $id  = "$(Get-Stamp)-$key-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
    $now = [datetime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
    $record = [PSCustomObject]@{
        id = $id; key = $key; sequence = 0; program = "script"; programVersion = $SCRIPT_VERSION; process = $PID; operation = $Operation; state = "PREPARING"; step = "plan"
        started = $now; startedAt = [long][Math]::Floor(([datetime]::UtcNow - [datetime]"1970-01-01").TotalSeconds); updated = $now
        root = $Root; modId = $ModId; target = $Target; app = $(if ($AppId) { $AppId } else { $null }); versionBefore = $null; versionAfter = $null
        plugin = $null; build = $null; source = $null; packages = [PSCustomObject]@{ existed = $false; touched = $false; complete = $false; state = "" }
        installs = $null; partial = $null; tools = [object[]]@(); problems = [object[]]@(); history = [object[]]@()
    }
    $transaction = [PSCustomObject]@{ Folder = Join-Path (Join-Path $DATA_FOLDER "transactions") $id; Record = $record }
    Save-Transaction $transaction
    Invoke-Point "begin"
    return $transaction
}

function Save-Transaction {
    param($Transaction)
    $record = $Transaction.Record
    $record.sequence = [long]$record.sequence + 1
    $record.updated  = [datetime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
    $last = @($record.history) | Select-Object -Last 1
    if (-not $last -or $last.state -ne $record.state -or $last.step -ne $record.step) { $record.history = [object[]](@($record.history) + @([PSCustomObject]@{ state = $record.state; step = $record.step; time = $record.updated })) }
    try {
        $body    = $record | ConvertTo-Json -Depth 8 -Compress
        $text    = [ordered]@{ format = $JOURNAL_FORMAT; formatVersion = $JOURNAL_VERSION; sha256 = Get-TextSha256 $body; body = $body } | ConvertTo-Json
        $current = Join-Path $Transaction.Folder "journal.json"
        $next    = Join-Path $Transaction.Folder "journal.next.json"
        Ensure-Directory $Transaction.Folder
        [IO.File]::WriteAllText($next, $text, (New-Object Text.UTF8Encoding $false))
        Sync-File $next
        if ([IO.File]::Exists($current)) { Move-Durable $current (Join-Path $Transaction.Folder "journal.previous.json") }
        Move-Durable $next $current
    }
    catch { throw "The recovery information could not be saved: $($_.Exception.Message)" }
}

function Enter-State {
    param($Transaction, [string]$State, [string]$Step)
    $record = $Transaction.Record
    if ($ALLOWED_BEFORE[$State] -cnotcontains $record.state) { throw "The transaction cannot go from $($record.state) to $State." }
    Invoke-Point "before-$Step"
    $before = @($record.state, $record.step)
    $record.state = $State
    $record.step  = $Step
    try { Save-Transaction $Transaction }
    catch { $record.state = $before[0]; $record.step = $before[1]; throw }
    Invoke-Point $Step
}

function Get-RestoredProblems {
    param($Found)
    return [object[]]@(@($Found.Open | ForEach-Object { "${_}: $($Found.Reasons[$_])" }) + @($Found.Unsure | ForEach-Object { "${_}: $TEXT_OTHERS" }))
}

function Close-Transaction {
    param($Transaction, $Found)
    $Transaction.Record.problems = [object[]]@(Get-RestoredProblems $Found)
    if (Test-Restored $Found) { Enter-State $Transaction "ROLLED_BACK" "rolled-back" } else { Enter-State $Transaction "RECOVERY_REQUIRED" "recovery-required" }
}

function Test-InnerPath {
    param([string]$Path)
    if (-not $Path -or $Path -match '[:\\\0*?"<>|]') { return $false }
    foreach ($part in $Path.Split('/')) { if (-not $part -or $part.EndsWith('.') -or $part.EndsWith(' ')) { return $false } }
    return $true
}

function Test-ToolName {
    param([string]$Name, [string]$Prefix)
    return $Name -cmatch "^$Prefix($(@($TOOLS.Keys) -join '|'))-[A-Za-z0-9.]+$" -and -not $Name.Contains("..")
}

function Get-PartialName {
    param([string]$Folder, [string]$Id)
    return "$Folder.mmc-$($Id.Split('-')[-1])"
}

function Get-RecordBackups {
    param($Record)
    foreach ($part in $Record.plugin, $Record.build, $Record.source) { if ($part -and $part.backup) { $part.backup } }
}

function Get-RecordProblem {
    param($Record, [string]$Name)
    $hash = '^([0-9a-fA-F]{40}|[0-9a-fA-F]{64})$'
    if ($Record.id -cne $Name -or $Record.key -cne $Name.Split('-')[1]) { return "id" }
    $root = "$($Record.root)"
    if ($root -notmatch '^([A-Za-z]:\\|\\\\)' -or ($root -split '[\\/]') -contains '..' -or @(Get-FolderKeys $root) -cnotcontains $Record.key) { return "root" }
    if ($OPERATIONS -cnotcontains $Record.operation) { return "operation" }
    if ($STATES -cnotcontains $Record.state) { return "state" }
    foreach ($list in "tools", "problems", "history") { if ($null -eq $Record.$list) { return $list } }
    foreach ($backup in @(Get-RecordBackups $Record)) { if ($backup -cnotmatch "^$PLUGIN_NAME-[A-Za-z0-9_-]+$") { return "backup" } }
    foreach ($part in @($Record.plugin, $Record.build | Where-Object { $_ })) {
        foreach ($file in @($part.files) + @($part.written)) { if (-not (Test-InnerPath $file.path) -or $file.sha256 -notmatch '^[0-9a-fA-F]{64}$') { return "files" } }
        if ($part.existed -and -not $part.backup -and $Record.state -ne "PREPARING") { return "backup" }
    }
    if ($Record.source) {
        foreach ($commit in @($Record.source.before, $Record.source.after) + @($Record.source.saved, $Record.source.combined | Where-Object { $null -ne $_ })) { if ("$commit" -notmatch $hash) { return "commit" } }
        foreach ($path in @($Record.source.files) + @($Record.source.shared)) { if (-not (Test-InnerPath $path)) { return "files" } }
    }
    if ($null -ne $Record.partial -and $Record.partial -cne (Get-PartialName (Split-Path $root -Leaf) $Name)) { return "partial" }
    if ($Record.operation -eq "tools" -and (Get-RealPath $root) -ne (Get-RealPath $TOOL_FOLDER)) { return "root" }
    foreach ($tool in @($Record.tools)) { if (-not (Test-ToolName $tool.target "") -or -not (Test-ToolName $tool.working "new-") -or -not (Test-ToolName $tool.aside "old-")) { return "tools" } }
    return $null
}

function Read-Journal {
    param([string]$Folder)
    $best = $null
    foreach ($name in "journal.json", "journal.next.json", "journal.previous.json") {
        $envelope = Read-JsonFile (Join-Path $Folder $name)
        if ((Get-Field $envelope "format") -cne $JOURNAL_FORMAT) { continue }
        if ([int](Get-Field $envelope "formatVersion") -gt $JOURNAL_VERSION) { return [PSCustomObject]@{ Record = $null; Damage = "newer" } }
        $body = "$(Get-Field $envelope 'body')"
        if ((Get-TextSha256 $body) -ne (Get-Field $envelope "sha256")) { continue }
        try { $record = $body | ConvertFrom-Json } catch { continue }
        if (-not $best -or $record.sequence -gt $best.sequence) { $best = $record }
    }
    if (-not $best) { return [PSCustomObject]@{ Record = $null; Damage = "damaged" } }
    $problem = $null
    try { $problem = Get-RecordProblem $best (Split-Path $Folder -Leaf) } catch { $problem = "content" }
    if ($problem) { return [PSCustomObject]@{ Record = $null; Damage = "damaged" } }
    return [PSCustomObject]@{ Record = $best; Damage = $null }
}

function Get-Transactions {
    foreach ($folder in @(Get-ChildItem -LiteralPath (Join-Path $DATA_FOLDER "transactions") -Directory -ErrorAction SilentlyContinue | Sort-Object Name)) {
        if ($folder.Name -cnotmatch '^\d{8}_\d{6}-([0-9a-f]{12})-[0-9a-f]{8}$' -or (Test-Link $folder.FullName)) { continue }
        $key   = $Matches[1]
        $found = Read-Journal $folder.FullName
        [PSCustomObject]@{ Folder = $folder.FullName; Name = $folder.Name; Key = $key; Record = $found.Record; Damage = $found.Damage; IsOpen = [bool]($found.Damage -or $OPEN_STATES -ccontains $found.Record.state) }
    }
}

function Test-Protected {
    param([string]$Folder, [object[]]$Open)
    if ([IO.File]::Exists((Join-Path $Folder $UNFINISHED))) { return $true }
    foreach ($item in $Open) { if ($item.Damage -or @(Get-RecordBackups $item.Record) -ccontains (Split-Path $Folder -Leaf)) { return $true } }
    return $false
}

function Remove-OldRecords {
    $keep = [Math]::Max(20, (Get-KeptBackups))
    @(Get-Transactions | Where-Object { -not $_.IsOpen }) | Sort-Object Name -Descending | Select-Object -Skip $keep | ForEach-Object { Remove-Tree $_.Folder }
}

function Get-PackagesState {
    param([string]$Root)
    $folder = Join-Path $Root "node_modules"
    $names  = { param($path) if ([IO.Directory]::Exists($path)) { [IO.Directory]::GetFileSystemEntries($path) | ForEach-Object { [IO.Path]::GetFileName($_) } } }
    $lines  = New-Object Collections.Generic.List[string]
    foreach ($name in @(& $names $folder)) { $lines.Add($name) }
    foreach ($scope in @($lines | Where-Object { $_.StartsWith('@') -or $_ -ceq ".pnpm" })) { foreach ($name in @(& $names (Join-Path $folder $scope))) { $lines.Add("$scope/$name") } }
    $lines.Sort([StringComparer]::Ordinal)
    foreach ($name in ".modules.yaml", ".pnpm\lock.yaml") { $lines.Add($(try { Get-FileSha256 (Join-Path $folder $name) } catch { "" })) }
    return Get-TextSha256 ($lines -join "`n")
}

function Get-SavedEntries {
    param([string]$Id)
    foreach ($entry in @(Get-Field (Read-JsonFile $CONFIG_FILE) "installs")) {
        if ($entry -and (Get-Field $entry "id") -eq $Id) { [PSCustomObject]@{ id = $Id; target = "$(Get-Field $entry 'target')"; app = Get-Field $entry "app"; mod = "$(Get-Field $entry 'mod')"; root = "$(Get-Field $entry 'root')"; version = "$(Get-Field $entry 'version')" } }
    }
}

function New-FileRecords {
    param($Content)
    return [object[]]@(foreach ($name in @($Content.Files.Keys | Sort-Object)) { [PSCustomObject]@{ path = $name.Replace('\', '/'); size = $Content.Files[$name].Size; sha256 = $Content.Files[$name].Sha256 } })
}

function New-WrittenRecords {
    param($Written)
    return [object[]]@(foreach ($name in @($Written.Keys | Sort-Object)) { [PSCustomObject]@{ path = $name.Replace('\', '/'); size = 0; sha256 = $Written[$name] } })
}

function Save-Folder {
    param([string]$From, [string]$To)
    $content = Get-FolderContent $From
    Ensure-Directory $To
    foreach ($name in $content.Folders.Keys) { Ensure-Directory (Join-Path $To $name) }
    foreach ($name in $content.Files.Keys) {
        $copy = Join-Path $To $name
        Ensure-Directory (Split-Path $copy -Parent)
        [IO.File]::Copy((Join-Path $From $name), $copy, $true)
        Sync-File $copy
        [IO.File]::SetLastWriteTimeUtc($copy, $content.Files[$name].Time)
    }
    if (-not (Test-SameContent $content (Get-FolderContent $To))) { throw "Files are missing in the backup." }
    return $content
}

function Save-Part {
    param($Transaction, [string]$Part, [string]$Folder, [string]$Prefix)
    $existed = [IO.Directory]::Exists($Folder)
    $name    = if ($existed) { New-BackupName $Prefix } else { "" }
    $Transaction.Record.$Part = New-FolderRecord $existed $name
    Save-Transaction $Transaction
    if (-not $existed) { return }
    $Transaction.Record.$Part.files = New-FileRecords (Save-Folder $Folder (Join-Path $BACKUP_ROOT $name))
    Save-Transaction $Transaction
}

function Get-SavedPart {
    param($Part, [datetime]$Since, [string]$Planned)
    $folder  = if ($Part.backup) { Join-Path $BACKUP_ROOT $Part.backup } else { "" }
    $content = [PSCustomObject]@{ Files = @{}; Folders = @{} }
    if ($Part.existed) {
        if (-not [IO.Directory]::Exists($folder) -or (Test-Link $folder)) { throw $TEXT_DAMAGED }
        $content = Get-FolderContent $folder
        if ($content.Files.Count -ne @($Part.files).Count) { throw $TEXT_DAMAGED }
        foreach ($file in @($Part.files)) {
            $entry = $content.Files[$file.path.Replace('/', '\')]
            if (-not $entry -or $entry.Sha256 -ne $file.sha256 -or $entry.Size -ne $file.size) { throw $TEXT_DAMAGED }
        }
    }
    $written = @{}
    foreach ($file in @($Part.written)) { $written[$file.path.Replace('/', '\')] = $file.sha256 }
    return [PSCustomObject]@{ Folder = $folder; Existed = [bool]$Part.existed; Content = $content; Since = $Since; Written = $written; Planned = $Planned }
}

function Assert-Backups {
    param($Record)
    foreach ($part in @($Record.plugin, $Record.build | Where-Object { $_ })) { $null = Get-SavedPart $part ([datetime]::UtcNow) "" }
    if ($Record.source -and $Record.source.backup -and -not [IO.File]::Exists((Join-Path $BACKUP_ROOT "$($Record.source.backup)\index"))) { throw $TEXT_DAMAGED }
}

function Copy-Sources {
    param([string]$From, [string]$To, [string[]]$Linked = @())
    Ensure-Directory $To
    foreach ($path in [IO.Directory]::GetFileSystemEntries($From)) {
        $name   = [IO.Path]::GetFileName($path)
        $target = Join-Path $To $name
        $isOwn  = $Linked -contains $name
        if ($name -eq ".git" -or ($name -eq "dist" -and $isOwn)) { continue }
        if ((Test-Link $path) -or $name -eq "node_modules" -or $isOwn) {
            $real = Get-RealPath $path
            if ([IO.Directory]::Exists($real)) { New-Item -ItemType Junction -Path $target -Value $real | Out-Null }
            elseif ([IO.File]::Exists($real)) { [IO.File]::Copy($real, $target) }
        }
        elseif ([IO.Directory]::Exists($path)) { Copy-Sources $path $target }
        else { [IO.File]::Copy($path, $target) }
    }
}

function New-Stage {
    param($Installation, $Pnpm, [string]$Version, [string]$Target)
    $root  = $Installation.Root
    $stage = Join-Path $TEMP_BASE "stage"
    Write-Info "Building $($Installation.Label) in a separate folder"
    try {
        $tracked = @(Get-GitNames $root @("ls-tree", "--name-only", "HEAD"))
        $linked  = @("dist") + @(if ($tracked.Count) { [IO.Directory]::GetDirectories($root) | ForEach-Object { [IO.Path]::GetFileName($_) } | Where-Object { $tracked -cnotcontains $_ } })
        Copy-Sources $root $stage $linked
        $git = Read-Git $root @("rev-parse", "--absolute-git-dir")
        if ($git) { [IO.File]::WriteAllText((Join-Path $stage ".git"), "gitdir: $git`n") }
    }
    catch { throw "The separate build folder could not be prepared: $($_.Exception.Message)" }
    $staged = Get-Installation $stage
    if (-not $staged) { throw "The separate build folder could not be prepared: package.json." }
    $since   = (Get-Date).AddSeconds(-2)
    $before  = Get-PackagesState $root
    $command = if ($Target -eq "web") { "buildWeb" } else { "build" }
    $code    = Invoke-Tool $stage $Pnpm.File ($Pnpm.Prefix + @("--config.verify-deps-before-run=false", $command))
    if ($code -ne 0) { throw "The build failed (exit $code)." }
    if ((Get-PackagesState $root) -ne $before) { throw "The build changed the installed packages." }
    Assert-Build $staged $since $Version $Target
    $folder  = Join-Path $stage "dist"
    $content = Get-FolderContent $folder
    $written = @{}
    foreach ($name in $content.Files.Keys) { $written[$name] = $content.Files[$name].Sha256 }
    return [PSCustomObject]@{ Folder = $folder; Written = $written }
}

function Enable-Stage {
    param($Stage, [string]$Dist, [object[]]$Original, [string]$Planned)
    $before = @{}
    foreach ($file in $Original) { $before[$file.path.Replace('/', '\')] = $file.sha256 }
    $folders = @(foreach ($name in $Stage.Written.Keys) { for ($folder = Split-Path $name -Parent; $folder; $folder = Split-Path $folder -Parent) { if ($folder.EndsWith("-unpacked")) { "$folder\" } } }) | Select-Object -Unique
    $old     = @($before.Keys | Where-Object { $name = $_; -not $Stage.Written.ContainsKey($name) -and @($folders | Where-Object { $name.StartsWith($_, [StringComparison]::OrdinalIgnoreCase) }).Count })
    foreach ($name in @($Stage.Written.Keys) + $old) {
        $path  = Join-Path $Dist $name
        $right = if ($before.ContainsKey($name)) { (Get-Fingerprint $path) -eq $before[$name] } else { -not (Test-Path -LiteralPath $path) }
        if (-not $right) { throw "Another program changed the build at the same time: dist/$($name.Replace('\', '/'))." }
    }
    foreach ($name in $Stage.Written.Keys) {
        $path = Join-Path $Dist $name
        if ($before.ContainsKey($name) -and $before[$name] -eq $Stage.Written[$name] -and (Get-Fingerprint $path) -eq $before[$name]) { continue }
        Invoke-Repeated { Copy-OneFile (Join-Path $Stage.Folder $name) $path (Join-Path $Planned $name) }
        Invoke-Point "activating"
    }
    foreach ($name in $old) { Invoke-Repeated { [IO.File]::Delete((Join-Path $Dist $name)) } }
}

function Invoke-Repeated {
    param([scriptblock]$Work)
    for ($try = 1; ; $try++) {
        try { & $Work; return }
        catch { if ($try -ge 6) { throw }; Start-Sleep -Milliseconds 400 }
    }
}

function Assert-Change {
    param($Installation, $Transaction, $Stage, $Content, [bool]$Remove, [string]$Target)
    $now = Get-Installation $Installation.Root
    if ($Content) {
        foreach ($item in $Content) { if ((Get-Fingerprint (Join-Path $Installation.Plugin $item.Name)) -ne $item.Sha256) { throw "The installed files did not match the package: $($item.Name.Replace('\', '/'))." } }
        if ($now.PluginVersion -ne $Transaction.Record.versionAfter) { throw "The installed files did not match the package." }
    }
    if ($Remove -and (Test-Path -LiteralPath $Installation.Plugin)) { throw "The plugin folder is still there." }
    $dist = Join-Path $Installation.Root "dist"
    foreach ($name in $Stage.Written.Keys) {
        $path = Join-Path $dist $name
        if ((Get-Fingerprint $path) -ne $Stage.Written[$name] -or (Test-Path -LiteralPath "$path$PART_SUFFIX")) { throw "The build is not as expected: dist/$($name.Replace('\', '/'))." }
    }
    $head = Read-Git $Installation.Root @("rev-parse", "HEAD")
    if ($Transaction.Record.source -and $head -ne $Transaction.Record.source.after) { throw "$($Installation.Label) is not on the expected commit." }
    $built = Get-BuiltCommit $now $Target
    if ($head -and $built -and -not $head.StartsWith($built)) { throw "The build does not belong to the expected commit of $($Installation.Label)." }
}

function Initialize-Change {
    param($Transaction, $Installation, [string]$Version, $Files, [bool]$Remove, $Move)
    $root   = $Installation.Root
    $dist   = Join-Path $root "dist"
    $record = $Transaction.Record
    $record.versionBefore     = $Installation.PluginVersion
    $record.versionAfter      = $(if ($Version) { $Version } else { $null })
    $record.packages.existed  = [IO.Directory]::Exists((Join-Path $root "node_modules"))
    $record.packages.state    = Get-PackagesState $root
    $record.installs          = [object[]]@(Get-SavedEntries (Get-InstallationId $record.target "$($record.app)" $root))
    Save-Transaction $Transaction
    if ($Files -or $Remove) {
        Save-Part $Transaction "plugin" $Installation.Plugin $Installation.Id
        Invoke-Point "backup"
    }
    Save-Part $Transaction "build" $dist "build-$(Get-InstallationId 'build' '' $root)"
    if ($Move) {
        $local = $Move.Local
        $name  = if ($local) { New-BackupName "changes-$(Get-InstallationId 'changes' '' $root)" } else { $null }
        $record.source = [PSCustomObject]@{
            before = $Move.Before; after = $Move.After; files = [object[]]@(if ($local) { $local.Files }); shared = [object[]]@(if ($local) { $local.Shared })
            saved = $(if ($local) { $local.Saved } else { $null }); combined = $(if ($local) { $local.Combined } else { $null }); backup = $name
        }
        Save-Transaction $Transaction
        if ($local) { Save-LocalChanges $root $local (Join-Path $BACKUP_ROOT $name) }
    }
    Enter-State $Transaction "PREPARED" "prepared"
}

function Assert-ChangeSpace {
    param($Installation)
    $size = [long]0
    foreach ($folder in $Installation.Plugin, (Join-Path $Installation.Root "dist")) { foreach ($file in @(Get-ChildItem -LiteralPath $folder -Recurse -File -Force -ErrorAction SilentlyContinue)) { $size += $file.Length } }
    Assert-Space $BACKUP_ROOT ($size + 64MB)
    Assert-Space $Installation.Root ($size + 64MB)
    Assert-Space ([IO.Path]::GetTempPath()) ($size + 256MB)
}

function Invoke-Change {
    param($Installation, $Pnpm, [string]$Operation, [string]$Version, $Files, [bool]$Remove, [string]$Target, $App, $Move)
    $root    = $Installation.Root
    $runner  = if ($Move) { $Move.Runner } else { $Pnpm }
    $appId   = if ($App) { $App.Id } else { "" }
    $content = if ($Files) { @(Get-PackageContent $Files $Version) } else { $null }
    Assert-PluginFolder $Installation
    Lock-Installation $root
    Resolve-Interrupted $root
    if ($Move -and (Read-Git $root @("rev-parse", "HEAD")) -ne $Move.Before) { Exit-Fatal "Another program changed $($Move.Label) in the meantime. Nothing was changed." "Run this script again." }
    Assert-ChangeSpace $Installation
    $transaction = $null
    $problem     = "it was stopped"
    $ready       = $false
    try {
        $transaction = New-Transaction $Operation $root $Installation.Id $Target $appId
        Initialize-Change $transaction $Installation $Version $Files $Remove $Move
        $ready = $true
    }
    catch { $problem = $_.Exception.Message.TrimEnd('.') }
    finally { if (-not $ready -and $transaction) { Undo-Unstarted $transaction } }
    if (-not $ready) { Exit-Fatal "The backup failed: $problem. Nothing was changed." }
    $record = $transaction.Record
    $backup = if ($record.plugin -and $record.plugin.backup) { Join-Path $BACKUP_ROOT $record.plugin.backup } else { $null }
    if ($backup) { Write-Success "Backup : $backup" }
    $finished = $false
    $problem  = "it was stopped"
    $restored = $null
    try {
        if ($Move) {
            Enter-State $transaction "APPLYING" "source"
            if ($Move.Local) { Set-LocalChangesAside $root $Move.Local }
            Invoke-Point "set-aside"
            if (@(Get-ExistingFiles $root $Move.Before $Move.After $Move.Local).Count) { throw "Your files changed in the meantime. Start the update again." }
            if ((Invoke-Tool $root "git" @("merge", "--quiet", "--ff-only", $Move.After)) -ne 0) { throw "Git could not apply the new version of $($Move.Label)." }
            Invoke-Point "merged"
            if ($Move.Local) {
                $record.packages.touched = $true
                Save-Transaction $transaction
                Save-Transaction $transaction
                Join-LocalChanges $root $Move.Local $runner
            }
            Write-Success "$($Move.Label) is on its newest version."
        }
        if ($Files) {
            $written = @{}
            foreach ($item in $content) { $written[$item.Name] = $item.Sha256 }
            $record.plugin.written = New-WrittenRecords $written
            Save-Transaction $transaction
        }
        if ($Files -or $Remove) {
            Enter-State $transaction "APPLYING" "plugin"
            Clear-PluginFolder $Installation $backup
            Invoke-Point "plugin-removed"
        }
        if ($Files) { Write-Package $content $Installation.Plugin; Write-Success "Plugin files replaced." }
        if ($Remove) { Write-Success "The plugin folder was removed." }
        if ($record.state -ne "APPLYING") { Enter-State $transaction "APPLYING" "changed" }
        Start-Stage "Building $($Installation.Label)"
        $record.packages.touched  = $true
        $record.packages.complete = $false
        Save-Transaction $transaction
        Enter-State $transaction "BUILDING" "dependencies"
        Write-Info "Installing the dependencies of $($Installation.Label)"
        $code = Invoke-Tool $root $runner.File ($runner.Prefix + @("install", "--frozen-lockfile"))
        if ($code -ne 0) { throw "Installing the dependencies failed (exit $code)." }
        $record.packages.complete = $true
        Enter-State $transaction "BUILDING" "build"
        $stage = New-Stage $Installation $runner $Version $Target
        $record.build.written = New-WrittenRecords $stage.Written
        Save-Transaction $transaction
        Enter-State $transaction "APPLYING" "activate"
        Enable-Stage $stage (Join-Path $root "dist") @($record.build.files) (Join-Path $transaction.Folder "files\build")
        Enter-State $transaction "VERIFYING" "verify"
        if ($Files) { Save-Config $Installation $Version $Target $App }
        if ($Remove) { Remove-SavedEntry (Get-InstallationId $Target $appId $root) }
        Assert-Change $Installation $transaction $stage $content $Remove $Target
        Write-Success "Build verified."
        Enter-State $transaction "COMMITTED" "committed"
        $finished = $true
    }
    catch { $problem = $_.Exception.Message }
    finally {
        if (-not $finished) {
            Write-Host ""
            Write-Fail "Not finished: $problem"
            $restored = Restore-Change $transaction $Installation { $Pnpm } $false
            Write-Restored $restored
        }
    }
    if (-not $finished) { Exit-Fatal $(if (-not (Test-Restored $restored)) { Get-RestoredText $restored } elseif ($Remove) { "$PLUGIN_NAME stays installed, nothing was removed." } else { "Nothing was installed. Everything is as it was before." }) $(if (-not (Test-Restored $restored)) { "Close the programs that use these files and run this script again." }) }
    Complete-Created
    Remove-ChangeFiles $transaction
    if ($Move -and $Move.Local) { Complete-LocalChanges $root $Move.Local }
    Remove-OldRecords
    Remove-TempFolder
    return $backup
}

function Remove-ChangeFiles {
    param($Transaction)
    if ($Transaction.Record.build -and $Transaction.Record.build.backup) { Remove-Tree (Join-Path $BACKUP_ROOT $Transaction.Record.build.backup) }
    Remove-Tree (Join-Path $Transaction.Folder "files")
}

function Remove-Partial {
    param($Record, $Found)
    if (-not $Record.partial) { return }
    $folder = Join-Path (Split-Path $Record.root -Parent) $Record.partial
    if (Test-Link $folder) { return }
    Remove-Tree $folder
    if (Test-Path -LiteralPath $folder) { Add-Open $Found $Record.partial "it is in use" }
}

function Restore-Tools {
    param($Record, $Found)
    foreach ($tool in @($Record.tools)) {
        $target  = Join-Path $TOOL_FOLDER $tool.target
        $working = Join-Path $TOOL_FOLDER $tool.working
        $aside   = Join-Path $TOOL_FOLDER $tool.aside
        Remove-Tree $working
        if (Test-Path -LiteralPath $working) { Add-Open $Found $tool.working "it is in use" }
        if (-not (Test-Path -LiteralPath $aside)) { continue }
        try { if (Test-Path -LiteralPath $target) { Remove-Tree $aside } else { [IO.Directory]::Move($aside, $target) } } catch { Write-Verbose $_.Exception.Message }
        if (Test-Path -LiteralPath $aside) { Add-Open $Found $tool.aside "it is in use" }
    }
}

function Undo-Unstarted {
    param($Transaction)
    $found = New-Restored
    try {
        foreach ($name in @(Get-RecordBackups $Transaction.Record)) {
            $folder = Join-Path $BACKUP_ROOT $name
            if (Test-Link $folder) { continue }
            Remove-Tree $folder
            if (Test-Path -LiteralPath $folder) { Add-Open $found $name "it is in use" }
        }
        Remove-Partial $Transaction.Record $found
        Restore-Tools $Transaction.Record $found
        if (Test-Restored $found) { Close-Transaction $Transaction $found }
    }
    catch { Write-Verbose $_.Exception.Message }
}

function Undo-Tools {
    param($Transaction)
    if ($Transaction.Record.state -eq "PREPARING") { Undo-Unstarted $Transaction; return New-Restored }
    $found = New-Restored
    try {
        Enter-State $Transaction "ROLLING_BACK" "rollback"
        Restore-Tools $Transaction.Record $found
        Remove-Partial $Transaction.Record $found
        Close-Transaction $Transaction $found
    }
    catch { Add-Open $found "transactions" $_.Exception.Message }
    return $found
}

function Restore-Part {
    param($Part, [string]$Target, [string]$Label, [datetime]$Since, [string]$Planned)
    try { return Restore-Folder (Get-SavedPart $Part $Since $Planned) $Target $Label }
    catch {
        $found = New-Restored
        Add-Open $found $Label $_.Exception.Message
        return $found
    }
}

function Restore-Packages {
    param($Record, $Installation, [scriptblock]$GetRunner)
    $found  = New-Restored
    $root   = $Installation.Root
    $folder = Join-Path $root "node_modules"
    if (-not $Record.packages.touched) { return $found }
    if (-not $Record.packages.existed) {
        if (-not (Test-Link $folder)) { Remove-Tree $folder }
        if (Test-Path -LiteralPath $folder) { Add-Open $found "node_modules" "it is in use" }
        return $found
    }
    $moved = $Record.source -and "$(Read-Git $root (@("diff", "--name-only", $Record.source.before, $Record.source.after, "--") + $PACKAGE_FILES))"
    if (-not $moved -and ($Record.packages.complete -or (Get-PackagesState $root) -eq $Record.packages.state)) { return $found }
    Write-Info "Putting the packages of $($Installation.Label) back"
    try {
        $runner = & $GetRunner
        $code   = Invoke-Tool $root $runner.File ($runner.Prefix + @("install", "--frozen-lockfile", "--prefer-offline"))
        if ($code -ne 0) { throw "pnpm install failed (exit $code)" }
        Write-Info "The packages were installed again from the lockfile. They work the same, but are not a byte for byte copy."
    }
    catch { Add-Open $found "node_modules" $_.Exception.Message }
    return $found
}

function Restore-Entries {
    param($Record)
    $found = New-Restored
    if ($null -eq $Record.installs) { return $found }
    $id  = Get-InstallationId $Record.target "$($Record.app)" $Record.root
    $old = @($Record.installs)
    if ((ConvertTo-Json @(Get-SavedEntries $id) -Compress) -ceq (ConvertTo-Json $old -Compress)) { return $found }
    try {
        if ($old.Count) { Save-Config ([PSCustomObject]@{ Root = $old[0].root; Id = $old[0].mod }) $old[0].version $old[0].target $(if ($old[0].app) { [PSCustomObject]@{ Id = $old[0].app } }) }
        else { Remove-SavedEntry $id }
    }
    catch { Add-Open $found "mmc-config.json" $_.Exception.Message }
    return $found
}

function Restore-Change {
    param($Transaction, $Installation, [scriptblock]$GetRunner, [bool]$Later)
    $found = New-Restored
    try { Enter-State $Transaction "ROLLING_BACK" "rollback" }
    catch { Add-Open $found "transactions" $_.Exception.Message; return $found }
    $record = $Transaction.Record
    $since  = ([datetime]"1970-01-01").AddSeconds([long]$record.startedAt - 2)
    if ($record.source) { $found = Join-Restored $found (Restore-Source $Installation.Root $record.source $since $Later) }
    Invoke-Point "rollback-source"
    if (Test-Restored $found) { $found = Join-Restored $found (Restore-Packages $record $Installation $GetRunner) }
    elseif ($record.packages.touched) { Add-Open $found "node_modules" "it needs the earlier version first" }
    if ($record.plugin) {
        $plugin = Restore-Part $record.plugin $Installation.Plugin $PLUGIN_SUBPATH.Replace('\', '/') $since (Join-Path $Transaction.Folder "files\plugin")
        if (Test-Restored $plugin) { Write-Success $(if ($record.plugin.existed) { "Rollback: your previous plugin version is back." } else { "Rollback: the new plugin files were removed." }) }
        $found = Join-Restored $found $plugin
    }
    Invoke-Point "rollback-plugin"
    if ($record.build) {
        $build = Restore-Part $record.build (Join-Path $Installation.Root "dist") "dist" $since (Join-Path $Transaction.Folder "files\build")
        if ($record.build.existed -and (Test-Restored $build)) { Write-Success "Rollback: your previous $($Installation.Label) build is back." }
        $found = Join-Restored $found $build
    }
    Invoke-Point "rollback-build"
    $found = Join-Restored $found (Restore-Entries $record)
    if (-not (Test-Restored $found)) { foreach ($name in @(Get-RecordBackups $record)) { Write-Info "Backup: $(Join-Path $BACKUP_ROOT $name)" } }
    try { Close-Transaction $Transaction $found } catch { Add-Open $found "transactions" $_.Exception.Message }
    if (Test-Restored $found) { Remove-ChangeFiles $Transaction }
    return $found
}

function Get-WorkingHelper {
    param($Record)
    $since  = ([datetime]"1970-01-01").AddSeconds([long]$Record.startedAt - 2)
    $list   = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CreationDate -ErrorAction SilentlyContinue)
    $family = New-Object Collections.Generic.List[long]
    $family.Add([long]$Record.process)
    do {
        $more = @($list | Where-Object { $family.Contains([long]$_.ParentProcessId) -and -not $family.Contains([long]$_.ProcessId) -and $_.CreationDate -and $_.CreationDate.ToUniversalTime() -ge $since })
        foreach ($process in $more) { $family.Add([long]$process.ProcessId) }
    } while ($more.Count)
    return $list | Where-Object { $_.ProcessId -ne $Record.process -and $family.Contains([long]$_.ProcessId) -and $HELPERS -contains $_.Name } | Select-Object -First 1 -ExpandProperty Name
}

function Get-Interrupted {
    param([string]$Root)
    $keys = @(Get-FolderKeys $Root)
    @(Get-Transactions | Where-Object { $_.IsOpen -and $keys -ccontains $_.Key }) | Sort-Object Name -Descending
}

function Get-OldNotes {
    param([string]$Root)
    @(Get-ChildItem -LiteralPath $BACKUP_ROOT -Directory -Filter "$(Get-ChangesPrefix $Root)*" -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName $UNFINISHED } | Where-Object { [IO.File]::Exists($_) })
}

function Show-Interrupted {
    param([string]$Root, [object[]]$Cases, [object[]]$Notes)
    $canRestore = $true
    Write-Warn "An earlier change of this folder was interrupted: $Root"
    foreach ($case in $Cases) {
        if ($case.Damage) {
            $canRestore = $false
            Write-Info $(if ($case.Damage -eq "newer") { "It was made by a newer version. Use the newest $PLUGIN_NAME Setup or script to undo it." } else { "The recovery information is damaged, so nothing can be restored safely. The backups were kept." })
            continue
        }
        $record = $case.Record
        Write-Info "Change  : $($record.operation), started $($record.started) by $(if ($record.program -eq 'script') { 'a script' } else { "$PLUGIN_NAME Setup" })"
        Write-Info "Stopped : $($record.step) ($($record.state))"
        foreach ($problem in @($record.problems)) { Write-Info "Open    : $problem" }
        try { Assert-Backups $record; Write-Info "Backups : complete and checked" }
        catch { $canRestore = $false; Write-Warn "The backup cannot be used: $($_.Exception.Message)." }
    }
    if ($Notes.Count) { Write-Info "A rollback of an earlier version of $PLUGIN_NAME is not complete." }
    return $canRestore
}

function Restore-Interrupted {
    param($Case)
    $record = $Case.Record
    for ($try = 0; $try -lt 20; $try++) {
        $helper = Get-WorkingHelper $record
        if (-not $helper) { break }
        Start-Sleep -Milliseconds 500
    }
    if ($helper) { Exit-Fatal "A program of the interrupted change is still working: $helper. Wait until it is done and try again. Nothing was changed." -Code $RECOVERY_CODE }
    $transaction = [PSCustomObject]@{ Folder = $Case.Folder; Record = $record }
    if ($record.operation -in "tools", "clone") { $found = Undo-Tools $transaction }
    else {
        $installation = Get-Installation $record.root
        if (-not $installation -or $installation.Id -ne $record.modId) { Exit-Fatal "The folder is not there or is not the same any more: $($record.root). Nothing was changed." -Code $RECOVERY_CODE }
        if ($record.plugin) { Assert-PluginFolder $installation }
        $runner = {
            $now = Get-Installation $record.root
            Initialize-Tools $now.NodeMajor $now.PnpmVersion | Out-Host
            Complete-Created
            Get-PnpmRunner $now
        }
        $found = Restore-Change $transaction $installation $runner $true
    }
    Write-Restored $found
    if (-not (Test-Restored $found)) { Exit-Fatal (Get-RestoredText $found) "Close the programs that use these files and run this script again." -Code $RECOVERY_CODE }
}

function Clear-Unstarted {
    param([string]$Root)
    foreach ($case in @(Get-Interrupted $Root)) { if ($case.Record -and $case.Record.state -eq "PREPARING") { Undo-Unstarted ([PSCustomObject]@{ Folder = $case.Folder; Record = $case.Record }) } }
}

function Resolve-Interrupted {
    param([string]$Root, [switch]$Recover, [switch]$ShowOnly)
    $ownLock = -not $script:FolderLock
    if ($ownLock) { Lock-Installation $Root }
    if (-not $ShowOnly) { Clear-Unstarted $Root }
    $cases = @(Get-Interrupted $Root | Where-Object { $_.Damage -or $_.Record.state -ne "PREPARING" })
    $notes = @(Get-OldNotes $Root)
    if (-not $cases.Count -and -not $notes.Count) {
        if ($ownLock) { Unlock-Installation }
        if (-not $Recover) { return }
        Write-Progress -Activity $script:Activity -Completed
        Write-Info "There is no interrupted change."
        Remove-TempFolder
        exit 10
    }
    $canRestore = Show-Interrupted $Root $cases $notes
    $stopped    = "An earlier change of this folder was interrupted. Nothing was changed."
    if ($ShowOnly) { Exit-Fatal $stopped "Run update.ps1 -Recover, or open $PLUGIN_NAME Setup and choose Recovery." -Code $RECOVERY_CODE }
    $choices = @(if ($canRestore) { "Put everything back as it was before" }) + @("Keep the files as they are now. The backups stay")
    for ($i = 0; $i -lt $choices.Count; $i++) { Write-Host "  $($i + 1). $($choices[$i])" -ForegroundColor Gray }
    $choice = Ask-Choice "What should happen" $choices.Count
    if (-not $choice) { Exit-Fatal $stopped "Run this script again to decide, or open $PLUGIN_NAME Setup and choose Recovery." -Code $RECOVERY_CODE }
    if ($canRestore -and $choice -eq 1) {
        foreach ($case in $cases) { Restore-Interrupted $case }
        if ($notes.Count) { Complete-EarlierRollback $Root }
        Write-Success "Everything is as it was before in $Root."
    }
    else {
        foreach ($case in $cases) {
            if ($case.Damage) { [IO.Directory]::Move($case.Folder, (Join-Path (Split-Path $case.Folder -Parent) "closed-$($case.Name)")); continue }
            Enter-State ([PSCustomObject]@{ Folder = $case.Folder; Record = $case.Record }) "FAILED" "kept"
            foreach ($name in @(Get-RecordBackups $case.Record)) { Write-Info "Backup: $(Join-Path $BACKUP_ROOT $name)" }
        }
        foreach ($note in $notes) { [IO.File]::Move($note, (Join-Path (Split-Path $note -Parent) "closed-$UNFINISHED")) }
        Write-Info "The files stay as they are now. The backups were kept."
    }
    Write-Progress -Activity $script:Activity -Completed
    Write-Info "Run this script again for a new change."
    Remove-TempFolder
    exit 0
}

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
    Write-Host "  Unofficial userplugin for Vencord, Equicord, Vesktop and Equibop" -ForegroundColor DarkGray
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
    Unlock-Installation
    Remove-Tree $TEMP_BASE
}

function Exit-Fatal {
    param([string]$Msg, [string]$Hint = "", [int]$Code = 1)
    Write-Host ""
    Write-Fail $Msg
    if ($Hint) { Write-Host "  $Hint" -ForegroundColor DarkGray }
    Write-Host ""
    Write-Progress -Activity $script:Activity -Completed
    Undo-Created
    Remove-TempFolder
    exit $Code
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
        $answer = "$(Read-Host "  $Question (1-$Count, 0 to cancel)$hint")".Trim()
        if ($answer -ieq 'q' -or $answer -eq '0') { return 0 }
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

function Set-ToolSettings {
    param($Values = @{ pnpm_config_pm_on_fail = "ignore"; NODE_DISABLE_COMPILE_CACHE = "1" })
    $before = @{}
    foreach ($name in $Values.Keys) {
        $before[$name] = [Environment]::GetEnvironmentVariable($name)
        if ($null -eq $Values[$name]) { Remove-Item -LiteralPath "Env:$name" -ErrorAction SilentlyContinue }
        else { [Environment]::SetEnvironmentVariable($name, $Values[$name]) }
    }
    return $before
}

function Invoke-Tool {
    param([string]$Folder, [string]$File, [string[]]$Arguments)
    Write-Cmd "$([IO.Path]::GetFileNameWithoutExtension($File)) $($Arguments -join ' ')"
    $previousError    = $ErrorActionPreference
    $previousProgress = $ProgressPreference
    $previousCi       = $env:CI
    $previousEncoding = [Console]::OutputEncoding
    $ErrorActionPreference = 'Continue'
    $ProgressPreference    = 'SilentlyContinue'
    $env:CI = 'true'
    $previousSettings = Set-ToolSettings
    Push-Location -LiteralPath $Folder
    try {
        try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch { Write-Verbose "There is no console to switch to UTF-8." }
        $global:LASTEXITCODE = 0
        & $File @Arguments 2>&1 | ForEach-Object { if ($_ -is [Management.Automation.ErrorRecord]) { $_.Exception.Message } else { "$_" } } | Out-Host
        return $global:LASTEXITCODE
    }
    finally {
        Pop-Location
        try { [Console]::OutputEncoding = $previousEncoding } catch { Write-Verbose "There is no console to switch back." }
        $env:CI = $previousCi
        Set-ToolSettings $previousSettings | Out-Null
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
            App        = $null
            Program    = $null
            Base       = $base
            Classic    = if ($classic) { $classic.FullName } else { $null }
            Resources  = $resources
            Loads      = if ($resources) { Get-LoaderTarget $resources } else { $null }
            HasPhoenix = [bool]@($folders | Where-Object { $_.Name -like "phoenix-*" }).Count
            IsClassic  = [bool]$classic -and ($null -eq $active -or $active -eq "app")
        }
    }
}

function Find-AppPrograms {
    param($App)
    $folders = New-Object Collections.Generic.List[string]
    foreach ($process in @(Get-Process -Name $App.Label -ErrorAction SilentlyContinue)) { if ($process.Path) { $folders.Add((Split-Path $process.Path -Parent)) } }
    $data = "$([Environment]::GetEnvironmentVariable($App.DataVariable))"
    if ($data) { $folders.Add("$(Split-Path $data -Parent)") }
    foreach ($key in "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*", "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*") {
        foreach ($entry in @(Get-ItemProperty -Path $key -ErrorAction SilentlyContinue)) {
            if ("$(Get-Field $entry 'DisplayName')" -match "^$($App.Label)( \d|$)" -and (Get-Field $entry 'UninstallString') -and "$(Get-Field $entry 'UninstallString')" -match '"?([^"]+)\\Uninstall [^"\\]+\.exe') { $folders.Add($Matches[1]) }
        }
    }
    foreach ($base in (Join-Path $env:LOCALAPPDATA "Programs"), $env:LOCALAPPDATA, $env:ProgramFiles) { if ($base) { $folders.Add((Join-Path $base $App.Id)) } }
    $seen = @{}
    foreach ($folder in $folders) {
        if (-not $folder -or $seen.ContainsKey($folder.ToLowerInvariant())) { continue }
        $seen[$folder.ToLowerInvariant()] = $true
        $program = Join-Path $folder "$($App.Label).exe"
        if (-not (Test-Path -LiteralPath $program)) { continue }
        $portable = $App.Portable -and -not (Test-Path -LiteralPath (Join-Path $folder "Uninstall $($App.Label).exe"))
        [PSCustomObject]@{ Program = $program; Data = if ($portable) { Join-Path $folder "Data" } else { Join-Path $env:APPDATA $App.Id } }
    }
}

function Find-DesktopApps {
    foreach ($app in $APPS) {
        $found = @(Find-AppPrograms $app)
        $seen  = @{}
        foreach ($data in @([Environment]::GetEnvironmentVariable($app.DataVariable)) + @($found | ForEach-Object { $_.Data }) + @((Join-Path $env:APPDATA $app.Id))) {
            if (-not $data) { continue }
            $data = "$data".TrimEnd('\', '/')
            if ($seen.ContainsKey($data.ToLowerInvariant()) -or -not (Test-Path -LiteralPath (Join-Path $data "sessionData"))) { continue }
            $seen[$data.ToLowerInvariant()] = $true
            [PSCustomObject]@{
                Name       = $app.Label
                App        = $app
                Program    = $found | Where-Object { $_.Data -eq $data } | Select-Object -First 1 | ForEach-Object { $_.Program }
                Base       = $data
                Classic    = $null
                Resources  = $null
                Loads      = Get-Field (Read-JsonFile (Join-Path $data "state.json")) $app.Setting
                HasPhoenix = $false
                IsClassic  = $false
            }
        }
    }
}

function Find-Clients {
    Find-DiscordClients
    Find-DesktopApps
}

function Get-LoadedMod {
    param($Client)
    if (-not $Client.Loads -or $Client.App) { return $null }
    foreach ($part in "$($Client.Loads)".Replace('/', '\').Split('\')) {
        $name = ($part -replace '\.[^.]*$', '').ToLowerInvariant()
        if ($MODS.ContainsKey($name)) { return $name }
    }
    return "other"
}

function Test-LoadsInstallation {
    param($Client, $Installation)
    if (-not $Client.Loads) { return $false }
    $loads = (Get-RealPath ("$($Client.Loads)".Replace('/', '\').TrimEnd('\'))).TrimEnd('\')
    $dist  = Get-RealPath (Join-Path $Installation.Root "dist")
    if ($Client.App) { return $Client.App.Mod -eq $Installation.Id -and $loads -eq $dist }
    return "$loads\".StartsWith("$dist\", [StringComparison]::OrdinalIgnoreCase)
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

function Test-Used {
    param($Installation, [object[]]$Clients)
    if (@($Clients | Where-Object { Test-LoadsInstallation $_ $Installation }).Count) { return $true }
    if (@(@(Get-Field (Read-JsonFile $CONFIG_FILE) "installs") | Where-Object { $_ -and (Get-Field $_ "root") -eq $Installation.Root -and (Get-Field $_ "target") -eq "web" }).Count) { return $true }
    $file = (Get-WebFiles $Installation).Files[0]
    return $Installation.HasPlugin -and [IO.File]::Exists($file) -and [IO.File]::ReadAllText($file).Contains($PLUGIN_NAME)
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

function Select-Target {
    param([string]$Target)
    if ($Target) {
        if (-not $TARGETS.Contains($Target)) { Exit-Fatal "Unknown installation target '$Target'. Use desktop, web or app. Nothing was changed." }
        return $Target
    }
    $ids = @($TARGETS.Keys)
    Write-Host "  Select your installation target:" -ForegroundColor White
    for ($i = 0; $i -lt $ids.Count; $i++) { Write-Host "  [$($i + 1)] $($TARGETS[$ids[$i]])" -ForegroundColor White }
    Write-Host "  [0] Exit" -ForegroundColor White
    $number = Ask-Choice "Which one?" $ids.Count
    if (-not $number) { Exit-Fatal "Cancelled. Nothing was changed." }
    return $ids[$number - 1]
}

function Select-Mod {
    param([string]$Target, [string]$Mod)
    $choices = if ($Target -eq "app") {
        @($APPS | ForEach-Object { [PSCustomObject]@{ Key = $_.Id; Label = $_.Label; Detail = "loads $($MODS[$_.Mod].Label)"; Mod = $_.Mod; App = $_ } })
    }
    else {
        $detail = if ($Target -eq "web") { "Chrome, Edge, Brave, Opera, Vivaldi, Firefox Developer Edition or Nightly, userscript managers" } else { "Discord, Discord PTB and Discord Canary" }
        @("vencord", "equicord" | ForEach-Object { [PSCustomObject]@{ Key = $_; Label = $MODS[$_].Label; Detail = $detail; Mod = $_; App = $null } })
    }
    if ($Mod) {
        $chosen = @($choices | Where-Object { $_.Key -eq $Mod -or ($Target -ne "app" -and $_.Mod -eq $Mod) }) | Select-Object -First 1
        if (-not $chosen) { Exit-Fatal "'$Mod' does not fit the target $($TARGETS[$Target]). Nothing was changed." }
        return $chosen
    }
    Write-Host "  $($TARGETS[$Target]):" -ForegroundColor White
    for ($i = 0; $i -lt $choices.Count; $i++) { Write-Host "  [$($i + 1)] $($choices[$i].Label)  ($($choices[$i].Detail))" -ForegroundColor White }
    Write-Host "  [0] Exit" -ForegroundColor White
    if ($Target -eq "desktop") {
        foreach ($client in @(Find-DiscordClients)) {
            $loaded = Get-LoadedMod $client
            if ($loaded -and $MODS.ContainsKey($loaded)) { Write-Info "$($client.Name) uses $($MODS[$loaded].Label) now." }
        }
    }
    $number = Ask-Choice "Which one?" $choices.Count
    if (-not $number) { Exit-Fatal "Cancelled. Nothing was changed." }
    return $choices[$number - 1]
}

function Get-TargetUsers {
    param($Installation, [object[]]$Clients)
    return @($Clients | Where-Object { Test-LoadsInstallation $_ $Installation })
}

function Confirm-SharedFolder {
    param($Installation, [object[]]$Clients, [string]$Target, $App)
    $others = @(Get-TargetUsers $Installation $Clients | Where-Object { if ($Target -eq "app") { -not $_.App -or $_.App.Id -ne $App.Id } elseif ($Target -eq "desktop") { $_.App } else { $true } })
    if (-not $others.Count) { return $true }
    Write-Warn "$(@($others | ForEach-Object { $_.Name }) -join ', ') also loads this folder. Changing the plugin here changes it there too."
    return Ask-YesNo "Use this folder anyway?"
}

function Select-Installation {
    param([string]$Path, [object[]]$Clients, [switch]$NeedsPlugin, [string]$Mod)
    if ($Path) {
        $chosen = Get-Installation $Path
        if (-not $chosen) { Exit-Fatal "This is not a Vencord or Equicord source folder: $Path" "It must contain package.json and src. The folders of Vesktop and Equibop are not source folders. Nothing was changed." }
        if ($chosen.Problem) { Exit-Fatal "$($chosen.Problem) Nothing was changed." $chosen.Root }
        if ($Mod -and $chosen.Id -ne $Mod) { Exit-Fatal "This folder is $($chosen.Label), but $($MODS[$Mod].Label) is needed. Nothing was changed." $chosen.Root }
        return $chosen
    }
    $all = @(Find-Installations $Clients | Where-Object { -not $Mod -or $_.Id -eq $Mod })
    foreach ($bad in @($all | Where-Object { $_.Problem })) { Write-Warn "Skipped: $($bad.Root)"; Write-Info $bad.Problem }
    $usable = @($all | Where-Object { -not $_.Problem -and ($_.HasPlugin -or -not $NeedsPlugin) })
    $used   = @($usable | Where-Object { Test-Used $_ $Clients })
    $unused = @($usable | Where-Object { $used -notcontains $_ })
    $hidden = $NeedsPlugin -and $used.Count -and $unused.Count -and (Get-Field (Read-JsonFile (Join-Path $DATA_FOLDER "installer-settings.json")) "hideUnused")
    if ($hidden) { Write-Info "Unused installations are hidden: $($unused.Count). Name one with -Path to choose it." }
    $usable = @($used) + @(if (-not $hidden) { $unused })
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
    param([string]$Mod)
    $name = if ($Mod) { $MODS[$Mod].Label } else { "Vencord or Equicord" }
    for ($try = 0; $try -lt 5; $try++) {
        $answer = "$(Read-Host "  Full path to your $name source folder (q to cancel)")".Trim()
        if ($answer -ieq 'q') { break }
        $found = Get-Installation $answer
        if ($found -and -not $found.Problem -and (-not $Mod -or $found.Id -eq $Mod)) { return $found }
        Write-Warn $(if (-not $found) { "That is not a $name source folder." } elseif ($found.Problem) { $found.Problem } else { "That is $($found.Label), not $name." })
    }
    Exit-Fatal "No folder was chosen. Nothing was changed."
}

function Get-InstallationId {
    param([string]$Target, [string]$AppId, [string]$Root)
    $bytes = [Text.Encoding]::UTF8.GetBytes("$Target|$AppId|$($Root.ToLowerInvariant())")
    $hash  = [Security.Cryptography.SHA256]::Create().ComputeHash($bytes)
    return (-join ($hash | ForEach-Object { $_.ToString("x2") })).Substring(0, 12)
}

function Save-Config {
    param($Installation, [string]$Version, [string]$Target, $App)
    Ensure-Directory $DATA_FOLDER
    $saved   = Read-JsonFile $CONFIG_FILE
    $folders = @(@($Installation.Root) + @(Get-Field $saved "vencordPath") + @(Get-Field $saved "folders") | Where-Object { $_ } | Select-Object -Unique)
    $appId   = if ($App) { $App.Id } else { $null }
    $installs = @(@(Get-Field $saved "installs") | Where-Object { $_ -and -not ((Get-Field $_ "root") -eq $Installation.Root -and (Get-Field $_ "target") -eq $Target -and (Get-Field $_ "app") -eq $appId) })
    if ($Target) { $installs += [PSCustomObject][ordered]@{ id = Get-InstallationId $Target "$appId" $Installation.Root; target = $Target; app = $appId; mod = $Installation.Id; root = $Installation.Root; version = $Version } }
    [ordered]@{ vencordPath = $Installation.Root; mod = $Installation.Id; installedVersion = $Version; folders = $folders; installs = @($installs) } | ConvertTo-Json -Depth 4 | ForEach-Object { Write-Durable $CONFIG_FILE $_ }
}

function Remove-SavedEntry {
    param([string]$Id, [string]$Root = "")
    $saved = Read-JsonFile $CONFIG_FILE
    if (-not $saved -or -not (Get-Field $saved "installs")) { return }
    $saved.installs = @(@($saved.installs) | Where-Object { (Get-Field $_ "id") -ne $Id -and (-not $Root -or (Get-Field $_ "root") -ne $Root) })
    Write-Durable $CONFIG_FILE ($saved | ConvertTo-Json -Depth 4)
}

function Resolve-Target {
    param($Installation, [string]$Target, [string]$App)
    if (-not $Target) {
        $saved = Find-SavedTarget $Installation
        if ($saved) { $Target = "$(Get-Field $saved 'target')"; if (-not $App) { $App = "$(Get-Field $saved 'app')" } }
    }
    if ($Target -and -not $TARGETS.Contains($Target)) { Exit-Fatal "Unknown installation target '$Target'. Use desktop, web or app. Nothing was changed." }
    $appInfo = $APPS | Where-Object { $_.Id -eq $App } | Select-Object -First 1
    if ($Target -eq "app" -and (-not $appInfo -or $appInfo.Mod -ne $Installation.Id)) { $Target = ""; $appInfo = $null }
    if ($Target -ne "app") { $appInfo = $null }
    return [PSCustomObject]@{ Target = $Target; App = $appInfo }
}

function Find-SavedTarget {
    param($Installation)
    $saved = @(@(Get-Field (Read-JsonFile $CONFIG_FILE) "installs") | Where-Object { $_ -and (Get-Field $_ "root") -eq $Installation.Root })
    if ($saved.Count -eq 1) { return $saved[0] }
    return $null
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

function Get-PnpmVersion {
    param([string]$File, [string[]]$Prefix)
    Push-Location -LiteralPath ([IO.Path]::GetTempPath())
    $previous = $ErrorActionPreference
    $settings = Set-ToolSettings
    $ErrorActionPreference = 'Continue'
    try { $answer = & $File @Prefix --version 2>$null | Where-Object { "$_" -match '^\d+\.\d+\.\d+' } | Select-Object -Last 1 }
    catch { $answer = $null }
    finally { $ErrorActionPreference = $previous; Set-ToolSettings $settings | Out-Null; Pop-Location }
    if ($answer) { return "$answer".Trim().Split('-')[0] }
    return $null
}

function Get-TemporaryPnpm {
    param([string]$Version)
    $npm  = Get-Command "npm.cmd", "npm" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $node = Get-Command "node" -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $npm -or -not $node) { return $null }
    $folder = Join-Path $TEMP_BASE "pnpm-$Version"
    Ensure-Directory $folder
    $code = Invoke-Tool $folder $npm.Source @("install", "--prefix", $folder, "--no-save", "--no-package-lock", "--ignore-scripts", "--no-audit", "--no-fund", "pnpm@$Version")
    if ($code -ne 0) { return $null }
    foreach ($name in "pnpm.mjs", "pnpm.cjs") {
        $entry = Join-Path $folder "node_modules\pnpm\bin\$name"
        if ((Test-Path -LiteralPath $entry) -and (Get-PnpmVersion $node.Source @($entry)) -eq $Version) { return [PSCustomObject]@{ File = $node.Source; Prefix = @($entry) } }
    }
    return $null
}

function Get-PnpmRunner {
    param($Installation)
    $wanted = $Installation.PnpmVersion
    $global = $null
    $pnpm   = Get-Command "pnpm" -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($pnpm) { $global = Get-PnpmVersion $pnpm.Source @() }
    if (Test-PnpmFits $global $wanted) {
        Write-Success "pnpm   : $global"
        return [PSCustomObject]@{ File = $pnpm.Source; Prefix = @() }
    }
    $state = if ($global) { "you have $global" } elseif ($pnpm) { "your pnpm does not answer" } else { "pnpm is not installed" }
    if (-not $wanted) { Exit-Fatal "$($Installation.Label) does not name a pnpm version, and $state. Nothing was changed." "Install pnpm: https://pnpm.io/installation" }
    Write-Info "$($Installation.Label) needs pnpm $wanted, $state. It is loaded into a temporary folder for this run only, your own pnpm stays as it is."
    $runner = Get-TemporaryPnpm $wanted
    if (-not $runner) { Exit-Fatal "pnpm $wanted could not be loaded. Nothing was changed." "Check your internet connection, or install pnpm $wanted yourself: https://pnpm.io/installation" }
    Write-Success "pnpm   : $wanted, for this run only"
    return $runner
}

function Get-ProgramVersion {
    param([string]$Name)
    $program = Get-Command "$Name.exe", "$Name.cmd", $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $program) { return [PSCustomObject]@{ Found = $false; Version = $null } }
    Push-Location -LiteralPath ([IO.Path]::GetTempPath())
    $previous = $ErrorActionPreference
    $settings = Set-ToolSettings
    $ErrorActionPreference = 'Continue'
    try { $answer = "$(& $program.Source --version 2>$null | Select-Object -Last 1)" }
    catch { $answer = "" }
    finally { $ErrorActionPreference = $previous; Set-ToolSettings $settings | Out-Null; Pop-Location }
    $version = if ($answer -match '^\s*(?:v|git version )?(\d+(?:\.\d+)+)') { $Matches[1] } else { $null }
    return [PSCustomObject]@{ Found = $true; Version = $version }
}

function Test-PnpmFits {
    param([string]$Found, [string]$Wanted)
    return $Found -and (-not $Wanted -or (([version]$Found).Major -eq ([version]$Wanted).Major -and [version]$Found -ge [version]$Wanted))
}

function Get-NodeLack {
    param([int]$Major, [string]$Pnpm)
    $node = Get-ProgramVersion "node"
    if (-not $node.Found) { return "is missing" }
    if (-not $node.Version) { return "does not work" }
    if (([version]$node.Version).Major -lt $Major) { return "is too old ($($node.Version), version $Major or newer is needed)" }
    if ((Get-ProgramVersion "npm").Version) { return $null }
    if (Test-PnpmFits (Get-ProgramVersion "pnpm").Version $Pnpm) { return $null }
    return "has no working npm"
}

function Get-GitLack {
    $git = Get-ProgramVersion "git"
    if (-not $git.Found) { return "is missing" }
    if (-not $git.Version) { return "does not work" }
    return $null
}

function Get-PrivatePrograms {
    param($Tool)
    if (-not (Test-Path -LiteralPath $TOOL_FOLDER)) { return $null }
    $newest = Get-ChildItem -LiteralPath $TOOL_FOLDER -Directory |
        Where-Object { $_.Name -match "^$($Tool.Id)-\d+(\.\d+)+$" -and (Test-Path -LiteralPath (Join-Path (Join-Path $_.FullName $Tool.Programs) "$($Tool.Id).exe")) } |
        Sort-Object { [version]$_.Name.Substring($Tool.Id.Length + 1) } | Select-Object -Last 1
    if (-not $newest) { return $null }
    return (Join-Path $newest.FullName $Tool.Programs).TrimEnd('\')
}

function Get-MissingTools {
    param([int]$Major, [string]$Pnpm)
    $env:PATH = $script:SystemPath
    $folders  = @()
    $missing  = @()
    foreach ($id in "node", "git") {
        $test = if ($id -eq "node") { { Get-NodeLack $Major $Pnpm } } else { { Get-GitLack } }
        $env:PATH = $script:SystemPath
        $lack = & $test
        if (-not $lack) { continue }
        $private = Get-PrivatePrograms $TOOLS[$id]
        if ($private) {
            $env:PATH = "$private;$($script:SystemPath)"
            if (-not (& $test)) { $folders += $private; continue }
        }
        $missing += [PSCustomObject]@{ Tool = $TOOLS[$id]; Reason = $lack }
    }
    $env:PATH = (@($folders) + @($script:SystemPath)) -join ";"
    return $missing
}

function Get-Megabytes {
    param($Tool)
    return [Math]::Ceiling([long]$Tool.Bytes / 1MB)
}

function Assert-Space {
    param([string]$Folder, [long]$Bytes)
    try { $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Folder))).AvailableFreeSpace } catch { return }
    if ($free -lt $Bytes) { Exit-Fatal "There is not enough free space for $Folder. $([Math]::Round($Bytes / 1MB)) MB are needed, $([Math]::Round($free / 1MB)) MB are free. Nothing was changed." }
}

function Remove-Tree {
    param([string]$Folder)
    if (-not (Test-Path -LiteralPath $Folder)) { return }
    $env:MMC_REMOVE = $Folder
    try { & "$env:SystemRoot\System32\cmd.exe" /d /v:on /c 'rd /s /q "!MMC_REMOVE!"' | Out-Null }
    finally { $env:MMC_REMOVE = $null }
    if (Test-Path -LiteralPath $Folder) { Write-Warn "This folder could not be removed completely: $Folder" }
}

function Undo-Created {
    if (-not $script:Created.Count) { return }
    $left = @($script:Created | Where-Object { $folder = $_; @("dist", $PLUGIN_SUBPATH) | Where-Object { @(Get-ChildItem -LiteralPath (Join-Path $folder $_) -Recurse -File -Force -ErrorAction SilentlyContinue).Count } })
    for ($i = $script:Created.Count - 1; $i -ge 0; $i--) { if ($left -cnotcontains $script:Created[$i]) { Remove-Tree $script:Created[$i] } }
    $script:Created.Clear()
    if ($left.Count) { Write-Warn "This folder was added by this script and is still there: $($left -join ', ')" }
    else { Write-Info "Everything this run had added was removed again. Downloaded packages can stay in the caches of npm and pnpm." }
}

function Complete-Created {
    $script:Created.Clear()
    foreach ($folder in $script:Replaced) { Remove-Tree $folder }
    $script:Replaced.Clear()
}

function Add-PrivateTool {
    param($Tool, $Transaction)
    $label   = "$($Tool.Label) $($Tool.Version)"
    $archive = Join-Path $TEMP_BASE "$($Tool.Id).zip"
    $names   = New-ToolRecord $Tool $Transaction.Record.id
    $working = Join-Path $TOOL_FOLDER $names.working
    $target  = Join-Path $TOOL_FOLDER $names.target
    $aside   = Join-Path $TOOL_FOLDER $names.aside
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    Ensure-Directory $TEMP_BASE
    Ensure-Directory $TOOL_FOLDER
    try {
        Write-Cmd "Download $($Tool.Url)"
        Invoke-WebRequest -Uri $Tool.Url -OutFile $archive -UseBasicParsing -TimeoutSec 600
        if ((Get-FileSha256 $archive) -ne $Tool.Sha256) { throw "The checksum of $label is wrong." }
        Write-Success "The checksum of $label is right."
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($archive, $working)
        if ($Transaction.Record.state -eq "PREPARING") { Enter-State $Transaction "PREPARED" "prepared" }
        Enter-State $Transaction "APPLYING" "tool"
        if (Test-Path -LiteralPath $target) { [IO.Directory]::Move($target, $aside) }
        [IO.Directory]::Move((Join-Path $working $Tool.Root).TrimEnd('\'), $target)
        Invoke-Point "tool-moved"
        Remove-Tree $aside
        Remove-Tree $working
        $script:Created.Add($target)
        Write-Success "$label is ready as a private copy. Windows was not changed."
    }
    catch { throw "$label could not be set up: $($_.Exception.Message)" }
    finally { $ProgressPreference = $previous }
}

function New-ToolRecord {
    param($Tool, [string]$Id)
    $own = $Id.Split('-')[-1]
    return [PSCustomObject]@{ target = "$($Tool.Id)-$($Tool.Version)"; working = "new-$($Tool.Id)-$own"; aside = "old-$($Tool.Id)-$own" }
}

function Add-PrivateTools {
    param([object[]]$Items, [scriptblock]$Check)
    Assert-Space $TOOL_FOLDER 500MB
    $lock        = Open-FolderLock $TOOL_FOLDER
    $transaction = $null
    $finished    = $false
    $problem     = "it was stopped"
    try {
        Clear-Unstarted $TOOL_FOLDER
        $cases = @(Get-Interrupted $TOOL_FOLDER)
        if (@($cases | Where-Object { $_.Damage }).Count) { throw "the recovery information in $TOOL_FOLDER is damaged. Open $PLUGIN_NAME Setup and choose Recovery" }
        foreach ($case in $cases) { if (-not (Test-Restored (Undo-Tools ([PSCustomObject]@{ Folder = $case.Folder; Record = $case.Record })))) { throw "an earlier change of $TOOL_FOLDER could not be taken back. Close the programs that use it" } }
        $transaction = New-Transaction "tools" $TOOL_FOLDER
        $transaction.Record.tools = [object[]]@($Items | ForEach-Object { New-ToolRecord $_ $transaction.Record.id })
        Save-Transaction $transaction
        foreach ($tool in $Items) { Add-PrivateTool $tool $transaction }
        Enter-State $transaction "VERIFYING" "verify"
        $wrong = & $Check
        if ($wrong) { throw $wrong }
        Enter-State $transaction "COMMITTED" "committed"
        $finished = $true
    }
    catch { $problem = $_.Exception.Message.TrimEnd('.') }
    finally {
        if (-not $finished -and $transaction) { Write-Restored (Undo-Tools $transaction) }
        Close-FolderLock $lock
    }
    if (-not $finished) { Exit-Fatal "The private build tools could not be set up: $problem. Nothing was changed." "Check your internet connection and run this script again." }
}

function Initialize-Tools {
    param([int]$Major, [string]$Pnpm, [switch]$Approved)
    $missing = @(Get-MissingTools $Major $Pnpm)
    if ($missing.Count) {
        if (-not $Approved) { foreach ($item in $missing) { Write-Warn "$($item.Tool.Label) $($item.Reason). A private copy of $($item.Tool.Version) comes from $($item.Tool.Site) ($(Get-Megabytes $item.Tool) MB)." } }
        if (-not $Approved -and -not (Ask-YesNo "Download this into ${TOOL_FOLDER}? Windows is not changed.")) { Exit-Fatal "Cancelled. Nothing was changed." }
        if (-not [Environment]::Is64BitOperatingSystem) { Exit-Fatal "The private copies need a 64-bit Windows. Nothing was changed." }
        Add-PrivateTools @($missing | ForEach-Object { $_.Tool }) { foreach ($item in @(Get-MissingTools $Major $Pnpm)) { "The private copy of $($item.Tool.Label) $($item.Reason)" } }
    }
    Write-Success "Node   : $((Get-ProgramVersion 'node').Version)"
    Write-Success "Git    : $((Get-ProgramVersion 'git').Version)"
}

function Get-LatestRelease {
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    $headers = @{ "Cache-Control" = "no-cache, no-store"; "Pragma" = "no-cache"; "Accept" = "application/vnd.github+json"; "User-Agent" = $PLUGIN_NAME }
    try {
        try { $release = Invoke-RestMethod -Uri $RELEASE_API -Headers $headers -UseBasicParsing -TimeoutSec 30 }
        catch { Exit-Fatal "GitHub did not answer: $($_.Exception.Message) Nothing was changed." "Check your internet connection or try again in an hour." }
        $version = "$(Get-Field $release 'tag_name')"
        if ($version -notmatch '^\d+\.\d+\.\d+$' -or (Get-Field $release "draft") -or (Get-Field $release "prerelease")) { Exit-Fatal "The newest release on GitHub is not valid. Nothing was changed." }
        $assets = @{}
        foreach ($asset in @(Get-Field $release "assets")) { if ($asset) { $assets["$(Get-Field $asset 'name')"] = $asset } }
        foreach ($name in @($RELEASE_ASSET, $SETUP_ASSET, $CHECKSUM_ASSET) + $SCRIPT_ASSETS) {
            $asset = $assets[$name]
            $state = Get-Field $asset "state"
            if (-not $asset -or ($state -and $state -ne "uploaded") -or (Get-Field $asset "size") -eq 0 -or (Get-Field $asset "browser_download_url") -ne "$PLUGIN_URL/releases/download/$version/$name") { Exit-Fatal "Release $version has no $name. Nothing was changed." "The release is not complete yet. Try again later." }
        }
        $digest = "$(Get-Field $assets[$RELEASE_ASSET] 'digest')"
        if ($digest -notmatch '^sha256:([0-9a-fA-F]{64})$') { Exit-Fatal "Release $version has no file with a checksum. Nothing was changed." }
        $sha256 = $Matches[1].ToLowerInvariant()
        try { $sums = (Invoke-WebRequest -Uri "$PLUGIN_URL/releases/download/$version/$CHECKSUM_ASSET" -Headers $headers -UseBasicParsing -TimeoutSec 30).Content }
        catch { Exit-Fatal "GitHub did not answer: $($_.Exception.Message) Nothing was changed." "Check your internet connection or try again in an hour." }
        if ($sums -is [byte[]]) { $sums = [Text.Encoding]::UTF8.GetString($sums) }
        if ("$sums" -notmatch "(?im)^$sha256 [ *]$([regex]::Escape($RELEASE_ASSET))\s*$") { Exit-Fatal "The checksum does not match the release. Nothing was changed." }
    }
    finally { $ProgressPreference = $previous }
    return [PSCustomObject]@{ Version = $version; Url = "$PLUGIN_URL/releases/download/$version/$RELEASE_ASSET"; Sha256 = $sha256; Notes = "$(Get-Field $release 'body')" }
}

function Read-Git {
    param([string]$Root, [string[]]$Arguments, [int]$Accepted = 0)
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    Push-Location -LiteralPath $Root
    try {
        $global:LASTEXITCODE = 0
        $text = @(& git @Arguments 2>$null) -join "`n"
        if ($global:LASTEXITCODE -notin 0, $Accepted) { return $null }
        return $text.Trim()
    }
    catch { return $null }
    finally { Pop-Location; $ErrorActionPreference = $previous }
}

function Get-GitNames {
    param([string]$Root, [string[]]$Arguments, [int]$Accepted = 0)
    foreach ($line in "$(Read-Git $Root $Arguments $Accepted)".Split("`n")) {
        if ($line -notmatch '^"(.*)"$') { if ($line) { $line }; continue }
        $bytes = New-Object Collections.Generic.List[byte]
        foreach ($part in [regex]::Matches($Matches[1], '\\([0-7]{3})|\\(.)|([^\\]+)')) {
            if ($part.Groups[1].Success) { $bytes.Add([Convert]::ToByte($part.Groups[1].Value, 8)) }
            else { $bytes.AddRange([Text.Encoding]::UTF8.GetBytes($part.Groups[2].Value + $part.Groups[3].Value)) }
        }
        [Text.Encoding]::UTF8.GetString($bytes.ToArray())
    }
}

function Read-GitNames {
    param([string]$Root, [string[]]$Arguments)
    if ($null -eq (Read-Git $Root $Arguments)) { throw "Git cannot read this folder" }
    Get-GitNames $Root $Arguments
}

function New-Restored {
    return [PSCustomObject]@{ Done = 0; Open = (New-Object Collections.Generic.List[string]); Reasons = @{}; Foreign = (New-Object Collections.Generic.List[string]); Unsure = (New-Object Collections.Generic.List[string]) }
}

function Add-Open {
    param($Found, [string]$Name, [string]$Reason)
    if (-not $Found.Open.Contains($Name)) { $Found.Open.Add($Name) }
    $Found.Reasons[$Name] = $Reason
}

function Join-Restored {
    param($Found, $Other)
    $Found.Done += $Other.Done
    foreach ($name in $Other.Open) { Add-Open $Found $name $Other.Reasons[$name] }
    foreach ($name in $Other.Foreign) { $Found.Foreign.Add($name) }
    foreach ($name in $Other.Unsure) { $Found.Unsure.Add($name) }
    return $Found
}

function Invoke-Rounds {
    param([scriptblock]$Round)
    $done = 0
    for ($try = 1; ; $try++) {
        $found = & $Round
        $done += $found.Done
        if (-not $found.Open.Count -or $try -ge 6) { $found.Done = $done; return $found }
        Start-Sleep -Milliseconds 400
    }
}

function Write-Restored {
    param($Found)
    foreach ($name in @($Found.Open | Select-Object -First 20)) { Write-Fail "Rollback: $name could not be restored: $($Found.Reasons[$name])" }
    if ($Found.Foreign.Count) { Write-Info "These files are not from this run, so they were left alone: $(Format-Names @($Found.Foreign))" }
    if ($Found.Unsure.Count) { Write-Warn (Get-UnsureText (Format-Names @($Found.Unsure) 20)) }
}

function Test-Restored {
    param($Found)
    return -not $Found.Open.Count -and -not $Found.Unsure.Count
}

function Get-UnsureText {
    param([string]$Names)
    return "It is not certain whether these files are from this run, so they were left alone: $Names. All backups were kept."
}

function Get-RestoredText {
    param($Found)
    if (-not $Found.Open.Count) { return "The rollback is only partly complete. $(Get-UnsureText (Format-Names @($Found.Unsure))) Read the messages above." }
    $start = if ($Found.Done) { "The rollback is only partly complete." } else { "The rollback failed." }
    return "$start Not restored: $(Format-Names @($Found.Open)). All backups were kept. Read the messages above."
}

function Get-FolderContent {
    param([string]$Root)
    $found = [PSCustomObject]@{ Files = @{}; Folders = @{} }
    if (-not [IO.Directory]::Exists($Root)) { return $found }
    $base = (Get-Item -LiteralPath $Root -Force).FullName.TrimEnd('\').Length + 1
    foreach ($item in @(Get-ChildItem -LiteralPath $Root -Recurse -Force)) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
        $name = $item.FullName.Substring($base)
        if ($item.PSIsContainer) { $found.Folders[$name] = $true }
        else { $found.Files[$name] = [PSCustomObject]@{ Size = $item.Length; Time = $item.LastWriteTimeUtc; Sha256 = Get-FileSha256 $item.FullName } }
    }
    return $found
}

function Test-SameContent {
    param($One, $Other)
    if ($One.Files.Count -ne $Other.Files.Count -or $One.Folders.Count -ne $Other.Folders.Count) { return $false }
    foreach ($name in $One.Files.Keys) { if (-not $Other.Files.ContainsKey($name) -or $Other.Files[$name].Sha256 -ne $One.Files[$name].Sha256) { return $false } }
    return $true
}

function Test-FileContent {
    param([string]$Path, $Entry)
    try { return [IO.File]::Exists($Path) -and (New-Object IO.FileInfo $Path).Length -eq $Entry.Size -and (Get-FileSha256 $Path) -eq $Entry.Sha256 }
    catch { return $false }
}

function Test-Written {
    param($Saved, [string]$Name, [string]$Path)
    if (-not $Saved.Written.ContainsKey($Name)) { return $false }
    try { return -not ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) -and (Get-FileSha256 $Path) -eq $Saved.Written[$Name] }
    catch { return $false }
}

function Restore-Folder {
    param($Saved, [string]$Target, [string]$Label)
    return Invoke-Rounds {
        $found = New-Restored
        $shown = { param($name) "$Label/$($name.Replace('\', '/'))" }
        try { if ($Saved.Existed) { Ensure-Directory $Target } } catch { Add-Open $found $Label $_.Exception.Message }
        foreach ($name in $Saved.Content.Folders.Keys) {
            try { Ensure-Directory (Join-Path $Target $name) } catch { Add-Open $found (& $shown $name) $_.Exception.Message }
        }
        foreach ($name in $Saved.Content.Files.Keys) {
            $path  = Join-Path $Target $name
            $entry = $Saved.Content.Files[$name]
            if ((Test-FileContent $path $entry) -and [Math]::Abs(([IO.File]::GetLastWriteTimeUtc($path) - $entry.Time).TotalSeconds) -le 2) { continue }
            $isOurs = (Test-FileContent $path $entry) -or -not (Test-Path -LiteralPath $path) -or (Test-Written $Saved $name $path) -or (Test-Beginning $path (Join-Path $Saved.Folder $name)) -or (Test-Beginning $path (Join-Path $Saved.Planned $name))
            if (-not $isOurs) { $found.Unsure.Add((& $shown $name)); continue }
            $reason = "it is not as before"
            try { Copy-OneFile (Join-Path $Saved.Folder $name) $path } catch { $reason = $_.Exception.Message }
            if (Test-FileContent $path $entry) { $found.Done++ } else { Add-Open $found (& $shown $name) $reason }
        }
        if ([IO.Directory]::Exists($Target) -and -not (Test-Link $Target)) {
            $base = (Get-Item -LiteralPath $Target -Force).FullName.TrimEnd('\').Length + 1
            foreach ($item in @(Get-ChildItem -LiteralPath $Target -Recurse -Force | Sort-Object { $_.FullName.Length } -Descending)) {
                $name   = $item.FullName.Substring($base)
                $isLink = [bool]($item.Attributes -band [IO.FileAttributes]::ReparsePoint)
                $isNew  = $item.CreationTimeUtc -ge $Saved.Since
                if ($item.PSIsContainer -and -not $isLink) {
                    if ($Saved.Content.Folders.ContainsKey($name) -or -not $isNew) { continue }
                    try { [IO.Directory]::Delete($item.FullName); $found.Done++ } catch { Write-Verbose "$name is not empty." }
                    continue
                }
                if ($Saved.Content.Files.ContainsKey($name)) { continue }
                $whole  = if ($name.EndsWith($PART_SUFFIX)) { $name.Substring(0, $name.Length - $PART_SUFFIX.Length) } else { $null }
                $isPart = $whole -and ($Saved.Content.Files.ContainsKey($whole) -or $Saved.Written.ContainsKey($whole))
                if (-not $isPart -and -not (Test-Written $Saved $name $item.FullName)) { $found.Foreign.Add((& $shown $name)); continue }
                try {
                    Remove-Item -LiteralPath $item.FullName -Force -ErrorAction Stop
                    $found.Done++
                }
                catch { Add-Open $found (& $shown $name) $_.Exception.Message }
            }
            if (-not $Saved.Existed) { try { [IO.Directory]::Delete($Target) } catch { Write-Verbose "$Target is not empty." } }
        }
        return $found
    }
}

function Format-Names {
    param([string[]]$Names, [int]$Shown = 4)
    return "$(@($Names | Select-Object -First $Shown) -join ', ')$(if ($Names.Count -gt $Shown) { " (+$($Names.Count - $Shown))" })"
}

function Get-Snapshot {
    param([string]$Root)
    $commit = Read-Git $Root @("stash", "create")
    if ($null -eq $commit) { return $null }
    if (-not $commit) { $commit = "HEAD" }
    return Read-Git $Root @("rev-parse", "$commit^{tree}")
}

function Get-TreeNames {
    param([string]$Root, [string]$Tree, [string[]]$Names)
    for ($i = 0; $i -lt $Names.Count; $i += 50) { Get-GitNames $Root (@("ls-tree", "-r", "--name-only", $Tree, "--") + @($Names | Select-Object -Skip $i -First 50)) | Where-Object { $Names -ccontains $_ } }
}

function Restore-FromTree {
    param([string]$Root, [string]$Tree, [string[]]$Names, [switch]$Staged)
    $found = @(Get-TreeNames $Root $Tree $Names)
    $where = @("--worktree") + @(if ($Staged) { "--staged" })
    for ($i = 0; $i -lt $found.Count; $i += 50) {
        if ($null -eq (Read-Git $Root (@("--literal-pathspecs", "restore", "--quiet", "--source=$Tree") + $where + @("--") + @($found | Select-Object -Skip $i -First 50)))) { return $false }
    }
    return $true
}

function Test-ConflictMarks {
    param([string]$Text)
    return $Text -match '(?m)^(<<<<<<<|>>>>>>>) '
}

function Stop-LocalConflict {
    param([string[]]$Names)
    Exit-Fatal "Your changes do not fit the new version: $(Format-Names $Names). They are left alone. Nothing was changed."
}

function Get-LocalChanges {
    param([string]$Root, [string]$After)
    try { $files = @(Read-GitNames $Root @("diff", "--name-only", "--no-renames", "HEAD")) }
    catch { Exit-Fatal "Git cannot read your changes in $Root. Nothing was changed." }
    if (-not $files.Count) { return $null }
    $saved = Get-Snapshot $Root
    if (-not $saved) { Exit-Fatal "Git cannot read your changes in $Root. Nothing was changed." }
    $newer    = @(Get-GitNames $Root @("diff", "--name-only", "--no-renames", "HEAD", $After))
    $shared   = @($files | Where-Object { $newer -ccontains $_ })
    $combined = $null
    if ($shared.Count) {
        $known = @(Get-TreeNames $Root "HEAD" $shared)
        $added = @($shared | Where-Object { $known -cnotcontains $_ })
        if ($added.Count) { Stop-LocalConflict $added }
        $found = @(Get-GitNames $Root @("-c", "merge.renames=false", "-c", "merge.conflictStyle=merge", "merge-tree", "--write-tree", "--name-only", "--no-messages", "--merge-base=HEAD", $saved, $After) 1)
        if (-not $found.Count) { Exit-Fatal "Your changes could not be compared with the new version. Git 2.40 or newer is needed for that. Nothing was changed." }
        $combined = $found[0]
        $open = @($found | Select-Object -Skip 1 | Where-Object { $_ -cne $LOCK_FILE -or -not (Test-ConflictMarks (Read-Git $Root @("show", "${combined}:$LOCK_FILE"))) })
        if ($open.Count) { Stop-LocalConflict $open }
    }
    Write-Info "Files you changed: $(Format-Names $files). They are kept."
    if ($shared.Count) { Write-Info "Changed by you and in the new version, so they are combined: $(Format-Names $shared)" }
    return [PSCustomObject]@{ Files = $files; Shared = $shared; Saved = $saved; Combined = $combined; Backup = $null }
}

function Get-ChangesPrefix {
    param([string]$Root)
    return "$PLUGIN_NAME-changes-$(Get-InstallationId 'changes' '' $Root)-"
}

function Save-LocalChanges {
    param([string]$Root, $Local, [string]$Folder)
    Copy-OneFile (Join-Path $Root (Read-Git $Root @("rev-parse", "--git-path", "index"))) (Join-Path $Folder "index")
    foreach ($name in $Local.Files) {
        $file = Join-Path $Root $name
        if (-not [IO.File]::Exists($file)) { continue }
        $copy = Join-Path $Folder "files\$name"
        Copy-OneFile $file $copy
        if ((Get-FileSha256 $file) -ne (Get-FileSha256 $copy)) { throw "Files are missing in the backup." }
    }
    $Local.Backup = $Folder
    Write-Success "Your changes were saved in $Folder"
}

function Set-LocalChangesAside {
    param([string]$Root, $Local)
    if ((Get-Snapshot $Root) -ne $Local.Saved) { throw "Your files changed in the meantime. Start the update again." }
    if (-not (Restore-FromTree $Root "HEAD" $Local.Shared -Staged)) { throw "Your changes could not be set aside." }
}

function Join-LocalChanges {
    param([string]$Root, $Local, $Runner)
    if (-not $Local.Shared.Count) { return }
    if (-not (Restore-FromTree $Root $Local.Combined $Local.Shared)) { throw "Your changes could not be combined with the new version." }
    if ($Local.Shared -cnotcontains $LOCK_FILE) { return }
    $code = Invoke-Tool $Root $Runner.File ($Runner.Prefix + @("install", "--lockfile-only", "--no-frozen-lockfile"))
    if ($code -ne 0 -or (Test-ConflictMarks ([IO.File]::ReadAllText((Join-Path $Root $LOCK_FILE))))) { throw "pnpm could not combine $LOCK_FILE with the new version." }
}

function Restore-LocalChanges {
    param([string]$Root, $Local, [bool]$WithIndex = $true)
    return Invoke-Rounds {
        $found = New-Restored
        foreach ($name in $Local.Files) {
            $file = Join-Path $Root $name
            $copy = Join-Path $Local.Backup "files\$name"
            try {
                if (-not [IO.File]::Exists($copy)) {
                    if ([IO.File]::Exists($file)) { [IO.File]::Delete($file); $found.Done++ }
                    continue
                }
                $wanted = Get-FileSha256 $copy
                if ([IO.File]::Exists($file) -and (Get-FileSha256 $file) -eq $wanted) { continue }
                Copy-OneFile $copy $file
                if ((Get-FileSha256 $file) -ne $wanted) { throw "it is not as before" }
                $found.Done++
            }
            catch { Add-Open $found $name $_.Exception.Message }
        }
        if ($WithIndex) {
            try { Copy-OneFile (Join-Path $Local.Backup "index") (Join-Path $Root (Read-Git $Root @("rev-parse", "--git-path", "index"))) }
            catch { Add-Open $found ".git/index" $_.Exception.Message }
        }
        return $found
    }
}

function Get-AddedNames {
    param([string]$Root, [string]$Before, [string]$After)
    Read-GitNames $Root @("diff", "--name-only", "--no-renames", "--diff-filter=A", $Before, $After)
}

function Remove-AddedFile {
    param([string]$Root, [string]$Name)
    $file = Join-Path $Root $Name
    [IO.File]::Delete($file)
    for ($folder = Split-Path $file -Parent; $folder.Length -gt $Root.TrimEnd('\').Length; $folder = Split-Path $folder -Parent) {
        try { [IO.Directory]::Delete($folder) } catch { return }
    }
}

function Restore-CommitRound {
    param([string]$Root, [string]$Before, [string]$After, [string[]]$Shared)
    $found = New-Restored
    try {
        $new       = @(Get-AddedNames $Root $Before $After)
        $moved     = @(Read-GitNames $Root @("diff", "--name-only", "--no-renames", $Before, $After))
        $wrong     = @(Read-GitNames $Root @("diff", "--name-only", "--no-renames", $Before) | Where-Object { $moved -ccontains $_ -and $new -cnotcontains $_ })
        $wrong    += @($new | Where-Object { Test-Path -LiteralPath (Join-Path $Root $_) })
        $wrong     = @($wrong | Where-Object { $Shared -cnotcontains $_ })
        $different = @(if ($wrong.Count) { Read-GitNames $Root @("diff", "--name-only", "--no-renames", $After) })
        foreach ($name in $wrong) {
            $file = Join-Path $Root $name
            $ours = -not (Test-Path -LiteralPath $file) -or $different -cnotcontains $name
            if (-not $ours) {
                $now  = Read-Git $Root @("hash-object", "--", $name)
                $ours = ($now -and $now -eq (Read-Git $Root @("rev-parse", "--verify", "--quiet", "${After}:$name"))) -or (Test-GitBeginning $Root $name @($After, $Before))
            }
            if (-not $ours) { $found.Foreign.Add($name); continue }
            try {
                if ($new -ccontains $name) { Remove-AddedFile $Root $name }
                elseif ($null -eq (Read-Git $Root @("--literal-pathspecs", "restore", "--quiet", "--source=$Before", "--worktree", "--", $name))) { throw "Git could not write the file" }
                $found.Done++
            }
            catch { Add-Open $found $name $_.Exception.Message }
        }
        if ((Read-Git $Root @("rev-parse", "HEAD")) -eq $After) {
            if ($null -eq (Read-Git $Root @("reset", "--quiet", "--mixed", $Before))) { throw "Git could not go back to the commit from before" }
            $found.Done++
        }
    }
    catch { Add-Open $found ".git" $_.Exception.Message }
    return $found
}

function Restore-Commit {
    param([string]$Root, [string]$Before, [string]$After, $Local, [string[]]$Shared)
    $easy = 0
    if ((Read-Git $Root @("rev-parse", "HEAD")) -eq $After) {
        if ($Local) { foreach ($name in $Local.Shared) { $null = Restore-FromTree $Root "HEAD" @($name) -Staged } }
        if ($null -ne (Read-Git $Root @("reset", "--quiet", "--keep", $Before))) { $easy = 1 }
    }
    $found = Invoke-Rounds { Restore-CommitRound $Root $Before $After $Shared }
    $found.Done += $easy
    if ((Read-Git $Root @("rev-parse", "HEAD")) -ne $Before) { Add-Open $found ".git/HEAD" $TEXT_DIFFERENT }
    return $found
}

function Read-GitBytes {
    param([string]$Root, [string]$Arguments)
    $git  = (Get-Command "git" -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $info = New-Object Diagnostics.ProcessStartInfo $git, $Arguments
    $info.WorkingDirectory       = $Root
    $info.UseShellExecute        = $false
    $info.CreateNoWindow         = $true
    $info.RedirectStandardOutput = $true
    $process = [Diagnostics.Process]::Start($info)
    $memory  = New-Object IO.MemoryStream
    $process.StandardOutput.BaseStream.CopyTo($memory)
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { return ,([byte[]]@()) }
    return ,$memory.ToArray()
}

function Test-GitBeginning {
    param([string]$Root, [string]$Name, [string[]]$Trees)
    try { $bytes = [IO.File]::ReadAllBytes((Join-Path $Root $Name)) } catch { return $false }
    foreach ($tree in $Trees) { if (Test-BytesBeginning $bytes (Read-GitBytes $Root "cat-file --filters `"${tree}:$Name`"")) { return $true } }
    return $false
}

function Test-Untouched {
    param([string]$Root, [string]$Name, $Step, [string]$Copies)
    $file = Join-Path $Root $Name
    $copy = Join-Path $Copies $Name
    if (-not (Test-Path -LiteralPath $file) -or (Get-Fingerprint $file) -eq (Get-Fingerprint $copy)) { return $true }
    if (@($Step.shared) -cnotcontains $Name) { return $false }
    if (Test-Beginning $file $copy) { return $true }
    $trees = @($Step.before, $Step.after) + @($Step.saved, $Step.combined | Where-Object { $_ })
    $now   = Read-Git $Root @("hash-object", "--", $Name)
    foreach ($tree in $trees) { if ($now -and $now -eq (Read-Git $Root @("rev-parse", "--verify", "--quiet", "${tree}:$Name"))) { return $true } }
    return Test-GitBeginning $Root $Name $trees
}

function Clear-GitLocks {
    param([string]$Root, [datetime]$Since)
    foreach ($name in @("index", "HEAD", (Read-Git $Root @("symbolic-ref", "--quiet", "HEAD"))) | Where-Object { $_ }) {
        $path = Read-Git $Root @("rev-parse", "--git-path", "$name.lock")
        if (-not $path) { continue }
        $file = if ([IO.Path]::IsPathRooted($path)) { $path } else { Join-Path $Root $path }
        if (-not [IO.File]::Exists($file)) { continue }
        if ([IO.File]::GetLastWriteTimeUtc($file) -lt $Since) { return "Git is locked by $file" }
        for ($try = 0; $try -lt 10 -and @(Get-Process -Name git -ErrorAction SilentlyContinue).Count; $try++) { Start-Sleep -Milliseconds 500 }
        if (@(Get-Process -Name git -ErrorAction SilentlyContinue).Count) { return "Git is still running" }
        try { [IO.File]::Delete($file) } catch { return $_.Exception.Message }
    }
    return $null
}

function Restore-Source {
    param([string]$Root, $Step, [datetime]$Since, [bool]$Later)
    $found  = New-Restored
    $reason = Clear-GitLocks $Root $Since
    if ($reason) { Add-Open $found ".git" $reason; return $found }
    $head = Read-Git $Root @("rev-parse", "HEAD")
    if (-not $head) { Add-Open $found ".git" "Git cannot read this folder"; return $found }
    if ($head -ne $Step.before -and $head -ne $Step.after) { Add-Open $found ".git/HEAD" $TEXT_OTHERS; return $found }
    $folder = if ($Step.backup) { Join-Path $BACKUP_ROOT $Step.backup } else { $null }
    if ($folder -and -not [IO.File]::Exists((Join-Path $folder "index"))) { Add-Open $found ".git/index" $TEXT_DAMAGED; return $found }
    $shared = @($Step.shared | Where-Object { $_ })
    $edited = @()
    $local  = $null
    if ($folder) {
        $edited = @($Step.files | Where-Object { $_ -and -not ($_ -ceq $LOCK_FILE -and $shared -ccontains $_) -and -not (Test-Untouched $Root $_ $Step (Join-Path $folder "files")) })
        if ($shared -ccontains $LOCK_FILE) { try { Copy-OneFile (Join-Path $Root $LOCK_FILE) (Join-Path $folder "replaced\$LOCK_FILE") } catch { Write-Verbose $_.Exception.Message } }
        $local = [PSCustomObject]@{ Files = @($Step.files | Where-Object { $_ -and $edited -cnotcontains $_ }); Shared = @($shared | Where-Object { $edited -cnotcontains $_ }); Saved = $Step.saved; Combined = $null; Backup = $folder }
    }
    $found = Join-Restored $found (Restore-Commit $Root $Step.before $Step.after $local $shared)
    if ($local) { $found = Join-Restored $found (Restore-LocalChanges $Root $local (-not $edited.Count)) }
    elseif ((Read-Git $Root @("diff", "--cached", "--name-only", $Step.before)) -and $null -eq (Read-Git $Root @("reset", "--quiet", "--mixed", $Step.before))) { Add-Open $found ".git/index" "Git could not go back to the commit from before" }
    $foreign = @(@($found.Foreign) + $edited | Where-Object { $_ })
    $found.Foreign.Clear()
    if (-not $foreign.Count) {
        $right = if ($local) { (Get-Snapshot $Root) -eq $local.Saved } else { (Read-Git $Root @("diff", "--name-only", $Step.before)) -ceq "" }
        if (-not $found.Open.Count -and -not $right) { Add-Open $found ".git/index" $TEXT_DIFFERENT }
    }
    elseif ($Later) {
        Write-Warn "You changed these files after the interruption, so they are left alone: $(Format-Names $foreign)"
        foreach ($name in $foreign) { $found.Foreign.Add($name) }
    }
    else { foreach ($name in $foreign) { Add-Open $found $name $TEXT_OTHERS } }
    return $found
}

function Get-Fingerprint {
    param([string]$File)
    if (-not [IO.File]::Exists($File)) { return "none" }
    try { return Get-FileSha256 $File } catch { return "unreadable" }
}

function Save-Unfinished {
    param([string]$Root, [string]$Before, [string]$After, $Local, [string]$Folder)
    $left = [ordered]@{}
    if ($Local) { foreach ($name in $Local.Files) { $left[$name] = Get-Fingerprint (Join-Path $Root $name) } }
    $note = [ordered]@{
        before = $Before
        after  = $After
        files  = @(if ($Local) { $Local.Files })
        shared = @(if ($Local) { $Local.Shared })
        saved  = "$(if ($Local) { $Local.Saved })"
        left   = $left
        index  = "$(Read-Git $Root @("write-tree"))"
    }
    Write-Durable (Join-Path $Folder $UNFINISHED) ($note | ConvertTo-Json -Depth 5)
}

function Complete-EarlierRollback {
    param([string]$Root)
    foreach ($folder in @(Get-ChildItem -LiteralPath $BACKUP_ROOT -Directory -Filter "$(Get-ChangesPrefix $Root)*" -ErrorAction SilentlyContinue | Sort-Object Name -Descending)) {
        $file = Join-Path $folder.FullName $UNFINISHED
        if (-not [IO.File]::Exists($file)) { continue }
        $note = Read-JsonFile $file
        if (-not $note) { continue }
        $now = Read-Git $Root @("rev-parse", "HEAD")
        if ($now -ne $note.before -and $now -ne $note.after) { [IO.File]::Delete($file); continue }
        $names  = @($note.files | Where-Object { $_ })
        $edited = @($names | Where-Object {
            $print = Get-Fingerprint (Join-Path $Root $_)
            $print -ne (Get-Field $note.left $_) -and $print -ne (Get-Fingerprint (Join-Path $folder.FullName "files\$_"))
        })
        $sameIndex = "$(Read-Git $Root @("write-tree"))" -eq $note.index
        $untouched = $now -eq $note.before -or -not $edited.Count
        $local     = $null
        if ($untouched -and $names.Count) { $local = [PSCustomObject]@{ Files = @($names | Where-Object { $edited -cnotcontains $_ }); Shared = @($note.shared | Where-Object { $_ }); Saved = $note.saved; Combined = $null; Backup = $folder.FullName } }
        $found = if ($untouched -and $note.before -ne $note.after) { Restore-Commit $Root $note.before $note.after $local @($note.shared | Where-Object { $_ }) } else { New-Restored }
        if ($local) { $found = Join-Restored $found (Restore-LocalChanges $Root $local ($sameIndex -and -not $edited.Count)) }
        if ($found.Open.Count) {
            Write-Restored $found
            Save-Unfinished $Root $note.before $note.after $local $folder.FullName
            Exit-Fatal "The rollback of an earlier run is not complete. Not restored: $(Format-Names @($found.Open)). Close the programs that use these files and try again."
        }
        [IO.File]::Delete($file)
        $left = @(@($found.Foreign) + $edited | Sort-Object -Unique)
        if (-not $left.Count) { Write-Success "The unfinished rollback of an earlier run is now complete."; continue }
        Write-Warn "You changed these files after the failed rollback, so they are left alone: $(Format-Names $left)"
        Write-Info "Your changes were saved in $($folder.FullName)"
    }
}

function Complete-LocalChanges {
    param([string]$Root, $Local)
    $open = @(Get-Transactions | Where-Object { $_.IsOpen })
    Get-ChildItem -LiteralPath $BACKUP_ROOT -Directory -Filter "$(Get-ChangesPrefix $Root)*" | Sort-Object Name -Descending | Select-Object -Skip ([Math]::Max(1, (Get-KeptBackups))) | Where-Object { -not (Test-Protected $_.FullName $open) } | ForEach-Object { Remove-Tree $_.FullName }
    Write-Success "Your own changes are still there: $(Format-Names $Local.Files)"
}

function Get-PackageContent {
    param($Package, [string]$Version)
    $entries = @()
    foreach ($path in $Package.Files) {
        $from = Join-Path $Package.Folder $path.Replace('/', '\')
        $hash = Get-FileSha256 $from
        $entries += [ordered]@{ path = $path; size = (Get-Item -LiteralPath $from).Length; sha256 = $hash }
        [PSCustomObject]@{ Name = $path.Replace('/', '\'); From = $from; Text = $null; Sha256 = $hash }
    }
    $note = [ordered]@{ name = $PLUGIN_NAME; version = $Version; installedAt = [datetime]::UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"); source = "github-release"; repo = $PLUGIN_URL } | ConvertTo-Json
    [PSCustomObject]@{ Name = "installed-version.json"; From = $null; Text = $note; Sha256 = Get-TextSha256 $note }
    $manifest = [ordered]@{ name = $PLUGIN_NAME; version = $Version; manifestVersion = $PACKAGE_RULES.ManifestVersion; files = $entries } | ConvertTo-Json -Depth 5
    [PSCustomObject]@{ Name = $PACKAGE_RULES.ManifestFile; From = $null; Text = $manifest; Sha256 = Get-TextSha256 $manifest }
}

function Write-Package {
    param([object[]]$Content, [string]$Target)
    foreach ($item in $Content) {
        $to = Join-Path $Target $item.Name
        if (Test-Path -LiteralPath $to) { throw "Your files changed in the meantime. Start the update again." }
        if ($item.From) { Copy-OneFile $item.From $to } else { Write-Durable $to $item.Text }
    }
}

function Get-RepoName {
    param([string]$Address)
    return ($Address.Trim().TrimEnd('/') -replace '\.git$', '' -replace '^git@github\.com:', 'https://github.com/').ToLowerInvariant()
}

function Get-NewestVersion {
    param([string]$Repo)
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try { $tag = "$(Get-Field (Invoke-RestMethod -Uri "$VERSION_API/$Repo/releases/latest" -Headers @{ "Cache-Control" = "no-cache, no-store"; "Pragma" = "no-cache"; "Accept" = "application/vnd.github+json"; "User-Agent" = $PLUGIN_NAME } -UseBasicParsing -TimeoutSec 30) 'tag_name')" }
    catch { return $null }
    finally { $ProgressPreference = $previous }
    if ($tag -match '^v?(\d+\.\d+\.\d+)') { return $Matches[1] }
    return $null
}

function Get-NewestNode {
    param([int]$Line)
    $previous = $ProgressPreference
    $ProgressPreference = 'SilentlyContinue'
    try { $list = Invoke-RestMethod -Uri $NODE_VERSIONS -Headers @{ "Cache-Control" = "no-cache, no-store"; "Pragma" = "no-cache"; "User-Agent" = $PLUGIN_NAME } -UseBasicParsing -TimeoutSec 30 }
    catch { return $null }
    finally { $ProgressPreference = $previous }
    $versions = @($list | ForEach-Object { "$(Get-Field $_ 'version')" } | Where-Object { $_ -match "^v$Line\.\d+\.\d+$" } | ForEach-Object { [version]$_.Substring(1) } | Sort-Object)
    if ($versions.Count) { return "$($versions[-1])" }
    return $null
}

function New-Update {
    param([string]$Kind, [string]$Label, [string]$Installed, [string]$Available, [string]$State, [string]$Note, [string]$Id)
    return [PSCustomObject]@{ Kind = $Kind; Label = $Label; Installed = $Installed; Available = $Available; State = $State; Note = $Note; Id = $Id }
}

function Get-BuildFile {
    param($Installation, [string]$Target, [int]$Index)
    $files = @(@(Get-BuildTargets $Installation $Target)[0].Files)
    return Get-Item -LiteralPath $files[$(if ($Target -eq "web") { 0 } else { $Index })] -ErrorAction SilentlyContinue
}

function Get-BuiltCommit {
    param($Installation, [string]$Target)
    $file = Get-BuildFile $Installation $Target 2
    if ($file -and "$(Get-Content -LiteralPath $file.FullName -TotalCount 1)" -match '^// \w+ ([0-9a-f]{7,})') { return $Matches[1] }
    return $null
}

function Get-RestartNote {
    param($Installation, [object[]]$Clients, [string]$Target)
    if ($Target -eq "web") { return "" }
    $file = Get-BuildFile $Installation $Target 0
    $old  = @($Clients | Where-Object { $file -and (Test-LoadsInstallation $_ $Installation) -and @(Get-ClientProcess $_ | Where-Object { $_.StartTime -and $_.StartTime -lt $file.LastWriteTime }).Count } | ForEach-Object { $_.Name })
    if ($old.Count) { return "$($old -join ', ') may still be running with an older build. Restart it to be sure." }
    return ""
}

function Get-ModUpdate {
    param($Installation, [object[]]$Clients, [string]$Target)
    $label = $Installation.Label
    $root  = $Installation.Root
    $item  = { param($state, $available, $note) New-Update "mod" $label "$($Installation.ModVersion)$(if ($head) { " ($($head.Substring(0, 7)))" })" $available $state $note $Installation.Id }
    $head  = $null
    if (-not (Test-Path -LiteralPath (Join-Path $root ".git"))) { return (& $item "left alone" "" "$root was not downloaded with Git, so it cannot be updated here.") }
    $head   = Read-Git $root @("rev-parse", "HEAD")
    $branch = Read-Git $root @("symbolic-ref", "--short", "HEAD")
    $remote = Read-Git $root @("config", "branch.$branch.remote")
    $merged = Read-Git $root @("config", "branch.$branch.merge")
    if (-not $head -or -not $branch -or -not $remote -or -not $merged) { return (& $item "left alone" "" "Git cannot read this folder, or it follows no branch.") }
    if ((Get-RepoName (Read-Git $root @("config", "remote.$remote.url"))) -ne (Get-RepoName $MODS[$Installation.Id].Repo)) { return (& $item "left alone" "" "$root follows another repository, so it is not compared.") }
    $commit = "$(Read-Git $root @("-c", "http.lowSpeedLimit=1", "-c", "http.lowSpeedTime=20", "ls-remote", $remote, $merged))".Split("`t")[0]
    if ($commit -notmatch '^[0-9a-f]{40,}$') { return (& $item "not compared" "" "$label could not be reached.") }
    if ($commit -eq $head -or $null -ne (Read-Git $root @("merge-base", "--is-ancestor", $commit, "HEAD"))) {
        $built = Get-BuiltCommit $Installation $Target
        if ($built -and -not $head.StartsWith($built)) { return New-Update "mod" $label $built.Substring(0, 7) $head.Substring(0, 7) "available" "The source code is at $($head.Substring(0, 7)), but the build is still from $($built.Substring(0, 7)). The update only builds it again." $Installation.Id }
        return (& $item "up to date" $commit.Substring(0, 7) (Get-RestartNote $Installation $Clients $Target))
    }
    if ((Read-Git $root @("rev-list", "--count", "@{upstream}..HEAD")) -ne "0") { return (& $item "left alone" $commit.Substring(0, 7) "There are commits of your own in $root. They are left alone.") }
    $changed = @(Get-GitNames $root @("diff", "--name-only", "--no-renames", "HEAD"))
    return (& $item "available" $commit.Substring(0, 7) $(if ($changed.Count) { "Files you changed: $(Format-Names $changed). They are kept. If they do not fit the new version, nothing is changed." }))
}

function Get-ToolUpdates {
    param($Installation)
    foreach ($id in "node", "git") {
        $tool    = $TOOLS[$id]
        $version = (Get-ProgramVersion $id).Version
        if (-not $version) { continue }
        $path    = (Get-Command "$id.exe", "$id.cmd", $id -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
        $private = $path.StartsWith("$TOOL_FOLDER\", [StringComparison]::OrdinalIgnoreCase)
        $newest  = if ($private) { $tool.Version } elseif ($id -eq "node") { Get-NewestNode ([version]$version).Major } else { Get-NewestVersion "git-for-windows/git" }
        $state   = if (-not $newest) { "not compared" } elseif ([version]$version -ge [version]$newest) { "up to date" } elseif ($private) { "available" } else { "newer version" }
        New-Update "tool" $tool.Label $version $newest $state $(if ($state -eq "newer version") { "This is your own copy. It is not changed." }) $id
    }
    if ($Installation.PnpmVersion) {
        $own = (Get-ProgramVersion "pnpm").Version
        New-Update "tool" "pnpm" $own $Installation.PnpmVersion "up to date" $(if (-not (Test-PnpmFits $own $Installation.PnpmVersion)) { "pnpm $($Installation.PnpmVersion) is loaded for the build only. Your own pnpm stays as it is." }) "pnpm"
    }
}

function Get-AppUpdates {
    param([object[]]$Clients)
    foreach ($client in @($Clients | Where-Object { $_.App -and $_.Program })) {
        $info      = (Get-Item -LiteralPath $client.Program).VersionInfo
        $installed = "$($info.FileMajorPart).$($info.FileMinorPart).$($info.FileBuildPart)"
        if ($installed -eq "0.0.0") { $installed = "" }
        $newest    = Get-NewestVersion $client.App.Repo
        $state     = if (-not $newest -or -not $installed) { "not compared" } elseif ([version]$installed -ge [version]$newest) { "up to date" } else { "newer version" }
        New-Update "app" $client.Name $installed $newest $state $(if ($state -eq "newer version") { "Use the update in the app or https://github.com/$($client.App.Repo)/releases/latest" }) $client.App.Id
    }
}

function Get-Updates {
    param($Installation, [object[]]$Clients, [string]$Target)
    Write-Info "Looking for newer versions"
    $null = @(Get-MissingTools $Installation.NodeMajor $Installation.PnpmVersion)
    $git  = (Get-ProgramVersion "git").Version
    if ($git) { Get-ModUpdate $Installation $Clients $Target }
    else { New-Update "mod" $Installation.Label $Installation.ModVersion "" "not compared" "Git is needed to compare it." $Installation.Id }
    Get-ToolUpdates $Installation
    Get-AppUpdates $Clients
}

function Show-Updates {
    param([object[]]$Updates)
    foreach ($item in $Updates) {
        $color = if ($item.State -in "available", "newer version") { "Yellow" } else { "Gray" }
        Write-Host ("    {0,-18} {1,-22} {2,-10} {3}" -f $item.Label, $(if ($item.Installed) { $item.Installed } else { "-" }), $(if ($item.Available) { $item.Available } else { "-" }), $item.State) -ForegroundColor $color
        if ($item.Note) { Write-Host "      $($item.Note)" -ForegroundColor DarkGray }
    }
}

function Select-Updates {
    param([object[]]$Updates)
    foreach ($item in @($Updates | Where-Object { $_.State -eq "available" })) {
        $question = if ($item.Kind -eq "mod") { "Update $($item.Label) to its newest version first? Your settings, other plugins and own files stay." } else { "Update the private copy of $($item.Label) to $($item.Available)?" }
        if (Ask-YesNo $question) { $item }
    }
}

function Update-PrivateTools {
    param([object[]]$Chosen)
    $items = @($Chosen | Where-Object { $_.Kind -eq "tool" })
    if (-not $items.Count) { return }
    Add-PrivateTools @($items | ForEach-Object { $TOOLS[$_.Id] }) { foreach ($item in $items) { if (-not (Test-Path -LiteralPath (Join-Path (Join-Path $TOOL_FOLDER "$($item.Id)-$($TOOLS[$item.Id].Version)") $TOOLS[$item.Id].Programs))) { "The private copy of $($item.Label) is missing" } } }
    foreach ($item in $items) { $script:Replaced.Add((Join-Path $TOOL_FOLDER "$($item.Id)-$($item.Installed)")) }
}

function Get-ModMove {
    param($Installation, [object[]]$Chosen)
    if (-not @($Chosen | Where-Object { $_.Kind -eq "mod" }).Count) { return $null }
    $root = $Installation.Root
    if ((Invoke-Tool $root "git" @("fetch", "--quiet")) -ne 0) { Exit-Fatal "$($Installation.Label) could not be downloaded. Nothing was changed." }
    $before  = Read-Git $root @("rev-parse", "HEAD")
    $after   = Read-Git $root @("rev-parse", "@{upstream}")
    if ((Read-Git $root @("rev-list", "--count", "@{upstream}..HEAD")) -ne "0") { Exit-Fatal "There are commits of your own in $root. They are left alone. Nothing was changed." }
    $package = $null
    try { $package = Read-Git $root @("show", "${after}:package.json") | ConvertFrom-Json } catch { Write-Verbose "The new package.json cannot be read." }
    if (-not $before -or -not $after -or "$(Get-Field $package 'name')" -ne $Installation.Id) { Exit-Fatal "The new version of $($Installation.Label) cannot be used. Nothing was changed." }
    $pnpm = $null
    if ("$(Get-Field $package 'packageManager')" -match '^pnpm@(\d+\.\d+\.\d+)') { $pnpm = $Matches[1] }
    $node = 18
    if ("$(Get-Field (Get-Field $package 'engines') 'node')" -match '(\d+)') { $node = [int]$Matches[1] }
    $local    = Get-LocalChanges $root $after
    $existing = @(Get-ExistingFiles $root $before $after $local)
    if ($existing.Count) { Stop-LocalConflict $existing }
    return [PSCustomObject]@{ Before = $before; After = $after; Merged = $false; Label = $Installation.Label; PnpmVersion = $pnpm; NodeMajor = $node; Runner = $null; HadPackages = Test-Path -LiteralPath (Join-Path $root "node_modules"); Local = $local }
}

function Initialize-Move {
    param($Move)
    if (-not $Move) { return }
    Initialize-Tools $Move.NodeMajor $Move.PnpmVersion
    $Move.Runner = Get-PnpmRunner $Move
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
    try { $package = Get-ReleasePackage $folder $Release.Version }
    catch { Exit-Fatal "$($_.Exception.Message) Nothing was changed." }
    Write-Success "Release $($Release.Version) is complete: $(@($package.Files).Count) plugin files, nothing else."
    return $package
}

function Test-PackageFile {
    param([string]$Path)
    $name = $Path.Replace('\', '/')
    foreach ($part in $name.Split('/')) { if (-not $part -or $part -eq '.' -or $part -eq '..' -or $part.StartsWith('.')) { return $false } }
    foreach ($part in $PACKAGE_RULES.Exclude) { if ($name.Contains($part)) { return $false } }
    if ($PACKAGE_RULES.Files -contains $name) { return $true }
    foreach ($folder in $PACKAGE_RULES.Folders) {
        if ($name.StartsWith("$($folder.Path)/")) { foreach ($extension in $folder.Extensions) { if ($name.EndsWith($extension)) { return $true } } }
    }
    return $false
}

function Get-AllFiles {
    param([string]$Folder)
    $base = (Get-Item -LiteralPath $Folder).FullName.TrimEnd('\') + '\'
    return @(Get-ChildItem -LiteralPath $Folder -Recurse -Force | Where-Object { -not $_.PSIsContainer -or ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } | ForEach-Object { $_.FullName.Substring($base.Length).Replace('\', '/') } | Sort-Object)
}

function Get-FileSha256 {
    param([string]$Path)
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

function Get-ReleasePackage {
    param([string]$Folder, [string]$Version)
    $manifestPath = Join-Path $Folder $PACKAGE_RULES.ManifestFile
    $all = @(Get-AllFiles $Folder)
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        $files = @($all | Where-Object { Test-PackageFile $_ })
        $missing = @($PACKAGE_RULES.Files | Where-Object { $files -notcontains $_ })
        if ($missing.Count) { throw "The plugin package is incomplete: $($missing -join ', ')." }
        return [PSCustomObject]@{ Folder = $Folder; Files = $files; Manifest = $null }
    }
    $manifest = Read-JsonFile $manifestPath
    if (-not $manifest -or "$(Get-Field $manifest 'name')" -ne $PLUGIN_NAME -or "$(Get-Field $manifest 'version')" -ne $Version) { throw "The package manifest does not belong to $PLUGIN_NAME $Version." }
    if ([int](Get-Field $manifest 'manifestVersion') -gt $PACKAGE_RULES.ManifestVersion) { throw "The package is newer than this script. Download the newest script first." }
    $files = @()
    foreach ($file in @(Get-Field $manifest 'files')) {
        $path = "$(Get-Field $file 'path')"
        if (-not (Test-PackageFile $path)) { throw "The release lists a file that is not part of the plugin: $path" }
        $full = Join-Path $Folder $path.Replace('/', '\')
        if (-not (Test-Path -LiteralPath $full -PathType Leaf) -or (Get-FileSha256 $full) -ne "$(Get-Field $file 'sha256')".ToLowerInvariant()) { throw "The file $path does not match the package manifest." }
        $files += $path
    }
    foreach ($path in $all) { if ($path -ne $PACKAGE_RULES.ManifestFile -and $files -notcontains $path) { throw "The release contains a file that is not part of the plugin: $path" } }
    foreach ($required in $PACKAGE_RULES.Files) { if ($files -notcontains $required) { throw "The package manifest is incomplete." } }
    return [PSCustomObject]@{ Folder = $Folder; Files = $files; Manifest = $manifestPath }
}

function Get-WebFiles {
    param($Installation)
    $folder = Join-Path $Installation.Root $MODS[$Installation.Id].Web
    $script = $MODS[$Installation.Id].Script
    return [PSCustomObject]@{
        Chromium   = Join-Path $folder "chromium-unpacked"
        Firefox    = Join-Path $folder "firefox-unpacked"
        Userscript = Join-Path $Installation.Root "dist\$script.user.js"
        Files      = @((Join-Path $folder "chromium-unpacked\dist\$script.js"), (Join-Path $folder "firefox-unpacked\dist\$script.js"), (Join-Path $Installation.Root "dist\$script.user.js"))
    }
}

function Get-BuildTargets {
    param($Installation, [string]$Target)
    if ($Target -eq "web") { return @(@{ Name = "Browser"; Files = @((Get-WebFiles $Installation).Files); Web = $true }) }
    $targets = @(@{ Name = "Discord"; Files = @($BUILD_FILES | ForEach-Object { Join-Path $Installation.Dist $_ }); Web = $false })
    $script  = [IO.File]::ReadAllText((Join-Path $Installation.Root "scripts\build\build.mjs"))
    foreach ($app in $APPS) {
        if ($app.Mod -eq $Installation.Id -and $script.Contains($app.Marker)) { $targets += @{ Name = $app.Label; Files = @($app.Files | ForEach-Object { Join-Path $Installation.Root $_ }); Web = $false } }
    }
    return $targets
}

function Assert-Build {
    param($Installation, [datetime]$Since, [string]$Version, [string]$Target)
    foreach ($build in @(Get-BuildTargets $Installation $Target)) {
        foreach ($path in $build.Files) {
            $name = $path.Substring($Installation.Root.Length + 1)
            $file = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
            if (-not $file) { throw "The build did not create $name." }
            if ($file.LastWriteTime -lt $Since) { throw "Nothing was built: $name is still from $($file.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'))." }
            if (-not $file.Length) { throw "The build created an empty $name." }
        }
        if (-not $Version) { continue }
        $checked  = if ($build.Web) { @($build.Files) } else { @($build.Files[2]) }
        foreach ($path in $checked) {
            $text = [IO.File]::ReadAllText($path)
            if (-not $text.Contains($PLUGIN_NAME) -or -not $text.Contains("`"$Version`"")) { throw "The build for $($build.Name) does not contain $PLUGIN_NAME $Version." }
        }
        if (-not $build.Web -and -not [IO.File]::ReadAllText($build.Files[0]).Contains($PLUGIN_NAME)) { throw "The build for $($build.Name) does not contain $PLUGIN_NAME $Version." }
        Write-Success "$($build.Name) build contains $PLUGIN_NAME $Version."
    }
}

function Clear-PluginFolder {
    param($Installation, [string]$Backup)
    if (-not (Test-Path -LiteralPath $Installation.Plugin)) { return }
    $changed = "Your files changed in the meantime. Start the update again."
    $content = Get-FolderContent $Backup
    if (-not (Test-SameContent $content (Get-FolderContent $Installation.Plugin))) { throw $changed }
    foreach ($name in $content.Files.Keys) { Remove-Item -LiteralPath (Join-Path $Installation.Plugin $name) -Force -ErrorAction Stop }
    foreach ($name in @($content.Folders.Keys | Sort-Object Length -Descending) + "") {
        try { [IO.Directory]::Delete((Join-Path $Installation.Plugin $name)) } catch { Write-Verbose "$name is not empty." }
    }
    if (@(Get-ChildItem -LiteralPath $Installation.Plugin -Recurse -File -Force -ErrorAction SilentlyContinue).Count) { throw $changed }
}

function Get-ExistingFiles {
    param([string]$Root, [string]$Before, [string]$After, $Local)
    $own = @(if ($Local) { $Local.Files })
    Get-AddedNames $Root $Before $After | Where-Object { $own -cnotcontains $_ -and (Test-Path -LiteralPath (Join-Path $Root $_)) }
}

function Get-PhoenixState {
    param($Client)
    return (Get-ChildItem -LiteralPath $Client.Base -Directory -Filter "phoenix-*" | Get-ChildItem -Recurse -File -Force |
        ForEach-Object { "$($_.FullName)|$($_.Length)|$($_.LastWriteTimeUtc.Ticks)" }) -join "`n"
}

function Get-ClientProcess {
    param($Client)
    $folder = if ($Client.App) { if ($Client.Program) { Split-Path $Client.Program -Parent } else { $null } } else { $Client.Classic }
    Get-Process -Name $Client.Name -ErrorAction SilentlyContinue | Where-Object { -not $folder -or "$($_.Path)".StartsWith("$folder\", [StringComparison]::OrdinalIgnoreCase) }
}

function Stop-Client {
    param($Client)
    Get-ClientProcess $Client | Stop-Process -Force -ErrorAction SilentlyContinue
    for ($try = 0; $try -lt 20; $try++) {
        if (-not @(Get-ClientProcess $Client).Count) { return $true }
        Start-Sleep -Milliseconds 500
    }
    return $false
}

function Set-AppFolder {
    param($Client, [string]$Folder)
    $file    = Join-Path $Client.Base "state.json"
    $setting = $Client.App.Setting
    $exists  = Test-Path -LiteralPath $file
    $text    = if ($exists) { [IO.File]::ReadAllText($file) } else { "{}" }
    try { $state = $text | ConvertFrom-Json } catch { $state = $null }
    if ($state -isnot [PSCustomObject]) { throw "The settings file of $($Client.Name) cannot be read: $file" }
    $entry = "`"$setting`": $(ConvertTo-Json $Folder -Compress)"
    $found = [regex]::Matches($text, "`"$setting`"\s*:\s*`"(?:[^`"\\]|\\.)*`"")
    if ($found.Count -eq 1) { $text = $text.Remove($found[0].Index, $found[0].Length).Insert($found[0].Index, $entry) }
    elseif ($found.Count -eq 0 -and -not $state.PSObject.Properties[$setting]) {
        $comma = if (@($state.PSObject.Properties).Count) { "," } else { "" }
        $text  = $text.Insert($text.IndexOf('{') + 1, "`r`n    $entry$comma")
    }
    else { throw "The folder setting of $($Client.Name) has an unexpected form: $file" }
    if ((Get-Field ($text | ConvertFrom-Json) $setting) -ne $Folder) { throw "The new settings of $($Client.Name) would not be valid." }
    if ($exists) {
        Ensure-Directory $BACKUP_ROOT
        $backup = Join-Path $BACKUP_ROOT "$($Client.App.Id)-state-$(Get-Date -Format 'yyyyMMdd_HHmmss').json"
        Copy-Item -LiteralPath $file -Destination $backup
        Write-Success "Backup : $backup"
    }
    [IO.File]::WriteAllText("$file.mmc", $text, (New-Object Text.UTF8Encoding $false))
    Move-Item -LiteralPath "$file.mmc" -Destination $file -Force
}

function Connect-App {
    param($Client, $Installation)
    if (-not (Ask-YesNo "Close $($Client.Name) and let it load this $($Installation.Label) folder?")) { Write-Info "$($Client.Name) was not changed."; return }
    if (-not (Stop-Client $Client)) { Write-Warn "$($Client.Name) is still running, so its settings were not changed. Close it and run this script again."; return }
    try { Set-AppFolder $Client (Join-Path $Installation.Root "dist") }
    catch { Write-Warn "$($_.Exception.Message)"; Write-Info "Choose the folder yourself in the developer settings of $($Client.Name): $(Join-Path $Installation.Root 'dist')"; return }
    $after = Find-DesktopApps | Where-Object { $_.Base -eq $Client.Base } | Select-Object -First 1
    if ($after -and (Test-LoadsInstallation $after $Installation)) { Write-Success "$($Client.Name) now loads this $($Installation.Label) folder. Discord was not changed." }
    else { Write-Warn "$($Client.Name) does not load this folder." }
}

function Connect-Discord {
    param($Client, $Installation)
    $loaded   = Get-LoadedMod $Client
    $question = "Close $($Client.Name) and inject $($Installation.Label) into it?"
    if ($loaded -and $loaded -ne $Installation.Id) {
        $name = if ($MODS.ContainsKey($loaded)) { $MODS[$loaded].Label } else { "another client mod" }
        Write-Warn "$($Client.Name) uses $name now. $($Installation.Label) would replace it there. Its files and settings stay."
        $question = "Close $($Client.Name) and replace $name with $($Installation.Label)?"
    }
    if (-not (Ask-YesNo $question)) { Write-Info "Nothing was injected."; return }
    $phoenix = Get-PhoenixState $Client
    $code    = Invoke-Tool $Installation.Root "node" @("scripts/runInstaller.mjs", "--", "--install", "--location", $Client.Base)
    if ($phoenix -ne (Get-PhoenixState $Client)) { Exit-Fatal "The $($Installation.Label) installer changed files of Discord Phoenix." "Reinstall Discord to repair it, and please report this: $PLUGIN_URL/issues" }
    $after = Find-DiscordClients | Where-Object { $_.Base -eq $Client.Base } | Select-Object -First 1
    if ($code -eq 0 -and (Test-LoadsInstallation $after $Installation)) { Write-Success "$($Client.Name) now loads $($Installation.Label)." }
    else { Write-Warn "The injection did not work. $($Client.Name) loads: $(if ($after.Loads) { $after.Loads } else { 'nothing' })" }
}

function Get-Extension {
    param([string]$Folder, [int[]]$Versions)
    $fail = { param($Text) [PSCustomObject]@{ Name = ""; Problem = $Text } }
    if (-not (Test-Path -LiteralPath $Folder -PathType Container)) { return & $fail "The extension folder is missing: $Folder" }
    $manifest = Read-JsonFile (Join-Path $Folder "manifest.json")
    $name     = "$(Get-Field $manifest 'name')".Trim()
    $version  = "$(Get-Field $manifest 'version')".Trim()
    $files    = @(foreach ($script in @(Get-Field $manifest "content_scripts")) { @(Get-Field $script "js") + @(Get-Field $script "css") | Where-Object { $_ } })
    $back     = Get-Field $manifest "background"
    $files   += @(@(Get-Field $back "service_worker") + @(Get-Field $back "scripts") | Where-Object { $_ })
    $files   += @(@(Get-Field (Get-Field $manifest "declarative_net_request") "rule_resources") | ForEach-Object { Get-Field $_ "path" } | Where-Object { $_ })
    if (-not $name -or -not $version -or $Versions -notcontains (Get-Field $manifest "manifest_version") -or -not @($files -like "*.js").Count) { return & $fail "The manifest.json of the extension cannot be read: $Folder" }
    foreach ($file in $files) {
        $path = Join-Path $Folder "$file".TrimStart('/')
        if (("$file" -split '[\\/]') -contains ".." -or -not (Test-Path -LiteralPath $path -PathType Leaf) -or -not (Get-Item -LiteralPath $path).Length) { return & $fail "The extension is incomplete: $file is missing." }
    }
    return [PSCustomObject]@{ Name = $name; Problem = $null }
}

function Get-Browsers {
    foreach ($item in @(@("Microsoft Edge", "msedge.exe", "edge://extensions/"), @("Google Chrome", "chrome.exe", "chrome://extensions/"), @("Brave", "brave.exe", "brave://extensions/"), @("Opera", "opera.exe", "opera://extensions/"), @("Vivaldi", "vivaldi.exe", "vivaldi://extensions/"))) {
        $found = @("HKCU:", "HKLM:") | Where-Object { Test-Path -LiteralPath "$_\Software\Microsoft\Windows\CurrentVersion\App Paths\$($item[1])" }
        [PSCustomObject]@{ Name = $item[0]; Page = $item[2]; Found = [bool]$found }
    }
}

function Show-BrowserSteps {
    param($Installation)
    $web       = Get-WebFiles $Installation
    $extension = Get-Extension $web.Chromium @(3)
    $firefox   = Get-Extension $web.Firefox @(2, 3)
    if ($extension.Problem) {
        Write-Warn $extension.Problem
        Write-Warn "The browser cannot load it like this. Open $PLUGIN_NAME Setup and choose Repair, or run update.ps1 again."
        return
    }
    $browsers = @(Get-Browsers)
    if (@($browsers | Where-Object Found).Count) { $browsers = @($browsers | Where-Object Found) }
    Write-Success "The extension is built: $($extension.Name)"
    Write-Warn "It is not in your browser yet. A script cannot load it there, only you can:"
    Write-Host "  1. Open the extensions page. Paste its address into the address bar:" -ForegroundColor White
    foreach ($browser in $browsers) { Write-Host "       $($browser.Name): $($browser.Page)" -ForegroundColor Gray }
    Write-Host "  2. Turn on developer mode there, choose 'Load unpacked' and pick:" -ForegroundColor White
    Write-Host "       $($web.Chromium)" -ForegroundColor Gray
    Write-Host "  3. $($extension.Name) is in the list now. Leave it on and open or reload https://discord.com/app" -ForegroundColor White
    Write-Host "  4. In the Discord settings, open the plugins of $($Installation.Label) and make sure that $PLUGIN_NAME is on." -ForegroundColor White
    Write-Host "  After an update:" -ForegroundColor White
    Write-Host "       Choose 'Reload' at $($extension.Name) on the extensions page, then reload Discord. Reloading only Discord is not enough." -ForegroundColor Gray
    Write-Host "       Keep the folder where it is. The browser loads the extension from there." -ForegroundColor Gray
    Write-Host "  Firefox:" -ForegroundColor White
    if ($firefox.Problem) { Write-Host "       $($firefox.Problem)" -ForegroundColor Yellow }
    else {
        Write-Host "       Open about:debugging#/runtime/this-firefox, 'Load Temporary Add-on' and pick manifest.json in:" -ForegroundColor Gray
        Write-Host "       $($web.Firefox)" -ForegroundColor Gray
        Write-Host "       Firefox removes it when it closes. For permanent use, take the userscript instead." -ForegroundColor Gray
    }
    Write-Host "  Userscript (Violentmonkey or Tampermonkey):" -ForegroundColor White
    Write-Host "       Install $($web.Userscript)" -ForegroundColor Gray
    Write-Info "Turn off every other extension of Vencord or Equicord, two copies get in each other's way. Safari is not supported."
}

function Connect-Client {
    param($Installation, [string]$Target, $App)
    if ($Target -eq "web") { Show-BrowserSteps $Installation; return }
    $clients = @(Find-Clients | Where-Object { -not $Target -or ($Target -eq "app" -and $_.App -and $_.App.Id -eq $App.Id) -or ($Target -eq "desktop" -and -not $_.App) })
    $using   = @($clients | Where-Object { Test-LoadsInstallation $_ $Installation })
    if ($using.Count) {
        Write-Success "$(@($using | ForEach-Object { $_.Name }) -join ', ') already loads this $($Installation.Label) folder. No injection needed."
        return
    }
    foreach ($client in $clients) {
        if ($client.App) { if ($client.App.Mod -ne $Installation.Id) { Write-Info "$($client.Name) only works with $($MODS[$client.App.Mod].Label), so it is left alone." } }
        elseif (-not $client.IsClassic) { Write-Warn "$($client.Name) runs as Discord Phoenix or has no classic version. It is not supported and stays untouched." }
    }
    $usable = @($clients | Where-Object { if ($_.App) { $_.App.Mod -eq $Installation.Id } else { $_.IsClassic } })
    if (-not $usable.Count) {
        $missing = if ($Target -eq "app") { "No $($App.Label) was found" } elseif ($Target -eq "desktop") { "No classic Discord was found" } else { "No classic Discord and no matching Vesktop or Equibop was found" }
        Write-Info "$missing, so nothing was connected."
        return
    }
    Write-Info "No app loads this $($Installation.Label) folder yet. These can:"
    for ($i = 0; $i -lt $usable.Count; $i++) {
        $client = $usable[$i]
        Write-Host "  [$($i + 1)] $($client.Name)" -ForegroundColor White
        Write-Host "       Folder : $(if ($client.App) { $client.Base } else { $client.Classic })" -ForegroundColor Gray
        Write-Host "       Loads  : $(if ($client.Loads) { $client.Loads } elseif ($client.App) { "its own $($Installation.Label), without your plugins" } else { 'nothing, not patched' })" -ForegroundColor Gray
        Write-Host "       Change : $(if ($client.App) { 'one setting of this app' } else { 'the Discord app is patched' })" -ForegroundColor Gray
    }
    $number = 1
    if ($usable.Count -gt 1) { $number = Ask-Choice "Which one?" $usable.Count }
    if (-not $number) { Write-Info "Nothing was connected."; return }
    if ($usable[$number - 1].App) { Connect-App $usable[$number - 1] $Installation } else { Connect-Discord $usable[$number - 1] $Installation }
}

function Start-Client {
    param($Client)
    $env:PATH = $script:SystemPath
    foreach ($app in $APPS) {
        $own = [Environment]::GetEnvironmentVariable($app.DataVariable, "User")
        if (-not $own) { $own = [Environment]::GetEnvironmentVariable($app.DataVariable, "Machine") }
        [Environment]::SetEnvironmentVariable($app.DataVariable, $own, "Process")
    }
    if ($Client.App) {
        if (-not $Client.Program) { return $false }
        Start-Process -FilePath $Client.Program
        return $true
    }
    $launcher = Join-Path $Client.Base "$($Client.Name).exe"
    $updater  = Join-Path $Client.Base "Update.exe"
    if (Test-Path -LiteralPath $launcher) { Start-Process -FilePath $launcher }
    elseif (Test-Path -LiteralPath $updater) { Start-Process -FilePath $updater -ArgumentList "--processStart $($Client.Name).exe" }
    else { return $false }
    return $true
}

function Restart-Clients {
    param($Installation, [string]$Target, $App)
    if ($Target -eq "web") { Write-Info "Reload the extension on the extensions page of your browser, or install the userscript again, then reload Discord."; return }
    foreach ($client in @(Find-Clients | Where-Object { ($_.App -or $_.IsClassic) -and (Test-LoadsInstallation $_ $Installation) -and (-not $Target -or ($Target -eq "app" -and $_.App -and $_.App.Id -eq $App.Id) -or ($Target -eq "desktop" -and -not $_.App)) })) {
        if (-not (Ask-YesNo "Restart $($client.Name) now?")) { Write-Info "Restart $($client.Name) yourself so the change takes effect."; continue }
        if (-not (Stop-Client $client)) { Write-Warn "$($client.Name) is still running. Please restart it yourself."; continue }
        if (Start-Client $client) { Write-Success "$($client.Name) is restarting." } else { Write-Warn "Please start $($client.Name) yourself." }
    }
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
