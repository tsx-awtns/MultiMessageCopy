// Nexus Realm
// File: sync-package.mjs
// Purpose: Puts the plugin package, and only the package, into the userplugins folder of a Vencord or Equicord source folder for development.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { definitions, repository, writePackage } from "./package.mjs";

const folder = process.argv[2];
if (!folder) {
    console.log("node scripts/sync-package.mjs <Vencord or Equicord source folder>");
    process.exit(2);
}
const root = resolve(folder);
const mod = existsSync(join(root, "package.json")) ? JSON.parse(readFileSync(join(root, "package.json"), "utf8")).name : undefined;
if (!definitions.mods.some(item => item.id === mod)) {
    console.error(`${root} is not a Vencord or Equicord source folder.`);
    process.exit(1);
}
const target = join(root, ...definitions.plugin.subpath.split("\\"));
if (resolve(target) === resolve(repository)) {
    console.error("The repository itself is the plugin folder. Keep the repository somewhere else and run this again.");
    process.exit(1);
}
const manifest = writePackage(target, repository, { source: repository });
console.log(`Wrote the MultiMessageCopy ${manifest.version} package (${manifest.files.length} files) to ${target}. Build ${mod} again to use it.`);
