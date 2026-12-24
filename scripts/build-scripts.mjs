// Nexus Realm
// File: build-scripts.mjs
// Purpose: Puts definitions.json, transaction.ps1 and common.ps1 into setup.ps1, update.ps1 and uninstall.ps1, because each is downloaded on its own.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = dirname(fileURLToPath(import.meta.url));
const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const checkOnly = process.argv.includes("--check");
const definitions = JSON.parse(read(join(folder, "definitions.json")));
let outdated = 0;

const quote = value => `"${String(value).replace(/[`"$]/g, "`$&")}"`;
const list = values => `@(${values.map(quote).join(", ")})`;
const value = item => typeof item === "boolean" ? `$${item}` : Array.isArray(item) ? list(item) : quote(item);
const table = entries => `@{ ${Object.entries(entries).map(([key, item]) => `${key} = ${value(item)}`).join("; ")} }`;
const pascal = entry => Object.fromEntries(Object.entries(entry).map(([key, item]) => [key[0].toUpperCase() + key.slice(1), item]));

function definitionsBlock() {
    const { plugin } = definitions;
    return [
        `$PLUGIN_NAME    = ${quote(plugin.name)}`,
        `$PLUGIN_URL     = ${quote(plugin.repo)}`,
        `$RELEASE_API    = ${quote(plugin.releaseApi)}`,
        `$RELEASE_ASSET  = ${quote(plugin.releaseAsset)}`,
        `$SETUP_ASSET    = ${quote(plugin.setupAsset)}`,
        `$CHECKSUM_ASSET = ${quote(plugin.checksumAsset)}`,
        `$SCRIPT_ASSETS  = ${list(plugin.scriptAssets)}`,
        `$SCRIPT_VERSION = ${quote(JSON.parse(read(join(folder, "..", "version.json"))).version)}`,
        `$PLUGIN_SUBPATH = ${quote(plugin.subpath)}`,
        `$DATA_FOLDER    = Join-Path $env:APPDATA ${quote(plugin.dataFolder)}`,
        `$CONFIG_FILE    = Join-Path $DATA_FOLDER ${quote(plugin.configFile)}`,
        `$BACKUP_ROOT    = Join-Path $DATA_FOLDER ${quote(plugin.backupFolder)}`,
        `$TOOL_FOLDER    = Join-Path $env:LOCALAPPDATA ${quote(`${plugin.dataFolder}\\${definitions.tools.folder}`)}`,
        `$RUNTIME_FILES  = ${list(definitions.runtimeFiles)}`,
        `$PACKAGE_RULES  = @{ ManifestVersion = ${definitions.package.manifestVersion}; ManifestFile = ${quote(definitions.package.manifestFile)}; Files = ${list(definitions.package.files)}; Folders = @(${definitions.package.folders.map(folder => table({ Path: folder.path, Extensions: folder.extensions })).join(", ")}); Exclude = ${list(definitions.package.exclude)} }`,
        "",
        "$MODS = @{",
        ...definitions.mods.map(({ id, ...mod }) => `    ${id} = ${table(pascal(mod))}`),
        "}",
        "$TARGETS = [ordered]@{",
        ...definitions.targets.map(target => `    ${target.id} = ${quote(target.label)}`),
        "}",
        `$MOD_FILES   = ${list(definitions.modFiles)}`,
        `$BUILD_FILES = ${list(definitions.buildFiles)}`,
        "$TOOLS = @{",
        ...definitions.tools.items.map(({ id, ...tool }) => `    ${id} = ${table(pascal({ id, ...tool }))}`),
        "}",
        "$APPS = @(",
        ...definitions.apps.map(app => `    ${table(pascal(app))}`),
        ")"
    ].join("\n");
}

let common = read(join(folder, "src", "common.ps1")).trim();
for (const [name, block] of [["definitions.ps1", definitionsBlock()], ["transaction.ps1", read(join(folder, "src", "transaction.ps1")).trim()]]) {
    const parts = common.split(`\n. ${name}\n`);
    if (parts.length !== 2) throw new Error(`common.ps1 must load ${name} exactly once.`);
    common = parts.join(`\n${block}\n`);
}

for (const name of ["setup.ps1", "update.ps1", "uninstall.ps1"]) {
    const target = join(folder, "..", name);
    const script = read(join(folder, "src", name));
    if (script.split("\n. common.ps1\n").length !== 2) throw new Error(`${name} must load common.ps1 exactly once.`);
    const text = script.replace("\n. common.ps1\n", () => `\n${common}\n`);
    if (/[^\x00-\x7f]/.test(text)) throw new Error(`${name} must be plain ASCII, because Windows PowerShell 5.1 reads it without a BOM.`);
    if (checkOnly) outdated += Number(read(target) !== text);
    else writeFileSync(target, text.replace(/\n/g, "\r\n"));
}

if (outdated) {
    console.error(`${outdated} scripts are out of date. Run: node scripts/build-scripts.mjs`);
    process.exit(1);
}
console.log(checkOnly ? "Scripts are up to date." : "Scripts were written.");
