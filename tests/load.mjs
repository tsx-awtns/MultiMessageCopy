// Nexus Realm
// File: load.mjs
// Purpose: Bundles the plugin modules for Node and replaces Discord with small stand-ins.

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const modFolders = [process.env.MMC_MOD_FOLDER, root, join(root, "..", "..", ".."), join(root, "..", "Equicord"), join(root, "..", "Vencord")].filter(Boolean);
export const modFolder = modFolders.find(folder => existsSync(join(folder, "node_modules", "esbuild")));
if (!modFolder) throw new Error("Set MMC_MOD_FOLDER to a Vencord or Equicord folder with installed dependencies.");
export const modRequire = createRequire(join(modFolder, "package.json"));
const { build } = modRequire("esbuild");

const ENTRY = `
export * as anonymize from "./src/core/anonymize";
export * as copyFormats from "./src/core/copyFormats";
export * as history from "./src/core/history";
export * as ids from "./src/core/ids";
export * as lastExport from "./src/core/lastExport";
export * as normalize from "./src/core/normalize";
export * as selection from "./src/core/selection";
export * as formats from "./src/export/formats";
export * as imageBook from "./src/export/imageBook";
export * as runner from "./src/export/runner";
export * as documents from "./src/export/document";
export * as i18n from "./src/i18n";
export * as languages from "./src/i18n/languages";
export { default as en } from "./src/i18n/en";
export * as platform from "./src/platform";
export { default as settings } from "./src/settings";
export * as updateState from "./src/core/updateState";
export * as updater from "./src/updater";
export * as client from "./src/client";
export * as constants from "./src/constants";
export * as privacy from "./src/privacy";
export * as policyDocuments from "./src/privacy/documents";
export * as storedData from "./src/privacy/storedData";
`;

const VENCORD = `
const { stores } = globalThis.mmcTest;
export const { ChannelStore, ClientThemesBackgroundStore, GuildMemberStore, GuildRoleStore, GuildStore, LocaleStore, MessageStore, ReferencedMessageStore, RelationshipStore, RestAPI, SelectedChannelStore, UserStore, DataStore } = stores;
export const Menu = {}, Button = () => null, Link = () => null, ErrorBoundary = { wrap: component => component };
export const OptionType = { STRING: 0, NUMBER: 1, BIGINT: 2, BOOLEAN: 3, SELECT: 4, SLIDER: 5, COMPONENT: 6, CUSTOM: 7 };
export const definePlugin = plugin => plugin, findGroupChildrenByChildId = () => null, copyToClipboard = async () => {}, saveFile = () => {}, relaunch = () => { globalThis.mmcRelaunches = (globalThis.mmcRelaunches ?? 0) + 1; }, useEffect = () => {}, useState = value => [typeof value === "function" ? value() : value, () => {}];
export function definePluginSettings(def) {
    const store = Object.fromEntries(Object.entries(def).map(([key, option]) => [key, option.options ? option.options.find(o => o.default)?.value : option.default]));
    return { def, store, use: () => store, withPrivateSettings() { return this; } };
}
`;

async function bundle(options) {
    const folder = mkdtempSync(join(tmpdir(), "mmc-test-"));
    process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
    const outfile = join(folder, options.format === "cjs" ? "bundle.cjs" : "bundle.mjs");
    await build({ bundle: true, platform: "node", target: "esnext", logLevel: "error", outfile, absWorkingDir: root, nodePaths: [join(modFolder, "node_modules")], ...options });
    return outfile;
}

const replace = (filter, contents) => ({
    name: String(filter),
    setup(context) {
        context.onResolve({ filter }, () => ({ path: "stand-in", namespace: String(filter) }));
        context.onLoad({ filter: /.*/, namespace: String(filter) }, () => ({ contents, loader: "js" }));
    }
});

export async function loadPlugin({ stores, native, web = false }) {
    globalThis.mmcTest = { stores };
    globalThis.VencordNative = { pluginHelpers: { MultiMessageCopy: native } };
    globalThis.VencordCreateElement = () => null;
    const outfile = await bundle({
        stdin: { contents: ENTRY, resolveDir: root, loader: "ts" },
        format: "esm", define: { IS_WEB: String(web), IS_USERSCRIPT: "false", VERSION: '"1.15.22"' }, jsx: "transform", jsxFactory: "VencordCreateElement", jsxFragment: "null",
        plugins: [replace(/\/vencord$/, VENCORD), replace(/\/ui\/(appearance|UpdaterPanel|PrivacyPanel)$/, "export const applyAppearance = () => {}, UpdaterPanel = () => null, PrivacyPanel = () => null;")]
    });
    return import(pathToFileURL(outfile).href);
}

export async function loadClient(defines, globals, native) {
    const outfile = await bundle({ entryPoints: [join(root, "src", "client.ts")], format: "cjs", define: { VERSION: '"1.15.22"', IS_WEB: "false", IS_USERSCRIPT: "false", globalThis: "globalThis.mmcGlobals", ...defines } });
    globalThis.mmcGlobals = globals;
    globalThis.VencordNative = { pluginHelpers: { MultiMessageCopy: native } };
    return createRequire(import.meta.url)(outfile);
}

export async function loadNative(dirname, electron) {
    globalThis.mmcElectron = electron;
    const outfile = await bundle({
        entryPoints: [join(root, "native.ts")], format: "cjs", define: { __dirname: "globalThis.mmcDirname" },
        plugins: [replace(/^original-fs$/, "module.exports = require('node:fs');"), replace(/^electron$/, "module.exports = globalThis.mmcElectron;"), replace(/^child_process$/, "module.exports = { execFile: require('node:child_process').execFile, spawn: (...args) => globalThis.mmcSpawn(...args) };")]
    });
    globalThis.mmcDirname = dirname;
    return createRequire(import.meta.url)(outfile);
}

export function writeTree(folder, files, mkdir) {
    for (const [name, text] of Object.entries(files)) {
        mkdir(dirname(join(folder, name)), { recursive: true });
        writeFileSync(join(folder, name), text);
    }
}
