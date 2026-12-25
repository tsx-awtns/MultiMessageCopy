// Nexus Realm
// File: tests/export/version.mjs
// Purpose: Loads the export of 6.5.1 or of this version and hides that they return their file in different ways.

import { createWriteStream, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

import { bundleNative, bundlePlugin, connectPlugin, root } from "../load.mjs";

const OLD_ENTRY = `
export * as runner from "./src/export/runner";
export * as platform from "./src/platform";
export * as constants from "./src/constants";
export { default as settings } from "./src/settings";
`;

export const oldFolder = process.env.MMC_OLD_FOLDER;
export const folderOf = version => version === "old" ? oldFolder : root;

export async function prepare(version, web) {
    const folder = folderOf(version);
    return { plugin: await bundlePlugin({ folder, web, entry: OLD_ENTRY }), native: web ? undefined : await bundleNative({ folder }) };
}

export function openNative(file, dirname, electron) {
    globalThis.mmcElectron = electron;
    globalThis.mmcDirname = dirname;
    return createRequire(import.meta.url)(file);
}

export async function openPlugin(file, stores, native) {
    connectPlugin({ stores, native });
    return import(pathToFileURL(file).href);
}

export async function saveTo(outcome, folder) {
    if (outcome.file) {
        const path = join(folder, outcome.file.name);
        await pipeline(Readable.fromWeb(outcome.file.stream()), createWriteStream(path));
        return { path, size: outcome.file.size };
    }
    const { state, name } = await outcome.save();
    const path = join(folder, name);
    if (state === "started") await pipeline(Readable.fromWeb(globalThis.mmcSaved.stream()), createWriteStream(path));
    await outcome.close();
    return { path, size: statSync(path).size };
}

export const read = path => new Uint8Array(readFileSync(path));
