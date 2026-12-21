// Nexus Realm
// File: package.mjs
// Purpose: The one place that decides which files make up the plugin package, for releases, development copies and tests.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const repository = join(dirname(fileURLToPath(import.meta.url)), "..");
export const definitions = JSON.parse(readFileSync(join(repository, "scripts", "definitions.json"), "utf8"));
const rules = definitions.package;

export const MARKER = ".generated-package.json";

export function isPackageFile(path) {
    const name = path.replaceAll("\\", "/");
    if (name.split("/").some(part => part === "" || part === "." || part === ".." || part.startsWith("."))) return false;
    if (rules.exclude.some(part => name.includes(part))) return false;
    if (rules.files.includes(name)) return true;
    return rules.folders.some(folder => name.startsWith(`${folder.path}/`) && folder.extensions.some(extension => name.endsWith(extension)));
}

function walk(root, folder) {
    const full = join(root, folder);
    return readdirSync(full).sort().flatMap(name => {
        const path = `${folder}/${name}`;
        const info = lstatSync(join(root, path));
        if (info.isSymbolicLink()) return [];
        return info.isDirectory() ? walk(root, path) : [path];
    });
}

export function packageFiles(root = repository) {
    const missing = rules.files.filter(file => !existsSync(join(root, file)));
    if (missing.length) throw new Error(`The plugin package is incomplete: ${missing.join(", ")}`);
    const files = [...rules.files];
    for (const folder of rules.folders) files.push(...walk(root, folder.path).filter(isPackageFile));
    return files.sort();
}

export function sha256(data) {
    return createHash("sha256").update(data).digest("hex");
}

export function pluginVersion(root = repository) {
    return /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "src", "constants.ts"), "utf8"))?.[1];
}

export function packageManifest(root = repository) {
    return {
        name: definitions.plugin.name,
        version: pluginVersion(root),
        manifestVersion: rules.manifestVersion,
        files: packageFiles(root).map(path => {
            const data = readFileSync(join(root, path));
            return { path, size: data.length, sha256: sha256(data) };
        })
    };
}

export function disallowedEntries(names) {
    const manifest = rules.manifestFile;
    return names.filter(name => !name.endsWith("/") && name !== manifest && !isPackageFile(name));
}

export function writePackage(target, root = repository, note = {}) {
    if (existsSync(join(target, ".git"))) throw new Error(`${target} is a Git repository and is left alone.`);
    if (existsSync(target) && readdirSync(target).length && !existsSync(join(target, MARKER)) && !existsSync(join(target, ".generated-from-central.json"))) throw new Error(`${target} was not made from the package. Remove it yourself if it is not needed.`);
    const manifest = packageManifest(root);
    rmSync(target, { recursive: true, force: true });
    for (const file of manifest.files) {
        mkdirSync(dirname(join(target, file.path)), { recursive: true });
        copyFileSync(join(root, file.path), join(target, file.path));
    }
    writeFileSync(join(target, rules.manifestFile), JSON.stringify(manifest, null, 2));
    writeFileSync(join(target, MARKER), JSON.stringify({ note: "Generated from the MultiMessageCopy repository. Do not edit here.", ...note, version: manifest.version, files: manifest.files.length }, null, 2));
    const check = verifyFolder(target);
    if (check.length) throw new Error(`The package in ${target} is not right: ${check.join("; ")}`);
    return manifest;
}

export function verifyFolder(folder) {
    const problems = [];
    const manifestPath = join(folder, rules.manifestFile);
    if (!existsSync(manifestPath)) return [`${rules.manifestFile} is missing`];
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const listed = new Set(manifest.files.map(file => file.path));
    for (const file of manifest.files) {
        if (!isPackageFile(file.path)) problems.push(`${file.path} is not allowed in the package`);
        else if (!existsSync(join(folder, file.path))) problems.push(`${file.path} is missing`);
        else if (sha256(readFileSync(join(folder, file.path))) !== file.sha256) problems.push(`${file.path} does not match its checksum`);
    }
    const present = readdirSync(folder).sort().flatMap(name => lstatSync(join(folder, name)).isDirectory() ? walk(folder, name) : [name]);
    for (const name of present) {
        if (name === rules.manifestFile || name === MARKER || name === "installed-version.json") continue;
        if (!listed.has(name)) problems.push(`${name} does not belong to the package`);
    }
    return problems;
}
