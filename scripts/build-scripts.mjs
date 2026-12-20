// Nexus Realm
// File: build-scripts.mjs
// Purpose: Puts common.ps1 into setup.ps1, update.ps1 and uninstall.ps1, because each is downloaded on its own.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = dirname(fileURLToPath(import.meta.url));
const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const common = read(join(folder, "src", "common.ps1")).trim();
const checkOnly = process.argv.includes("--check");
let outdated = 0;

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
