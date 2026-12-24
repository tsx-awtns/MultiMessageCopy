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
