// Nexus Realm
// File: load.mjs
// Purpose: Bundles the plugin modules for Node and replaces Discord with small stand-ins.

import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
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
export * as targets from "./src/export/target";
export * as memoryTarget from "./src/export/memoryTarget";
export * as mediaStore from "./src/export/media";
export * as limits from "./src/export/limits";
export * as pictureSize from "./src/export/pictureSize";
export * as pageBudget from "./src/export/pageBudget";
export * as output from "./src/export/output";
export * as html from "./src/export/formats/html";
export * as context from "./src/export/context";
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
export const definePlugin = plugin => plugin, findGroupChildrenByChildId = () => null, copyToClipboard = async () => {}, saveFile = file => { globalThis.mmcSaved = file; }, relaunch = () => { globalThis.mmcRelaunches = (globalThis.mmcRelaunches ?? 0) + 1; }, useEffect = () => {}, useState = value => [typeof value === "function" ? value() : value, () => {}];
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

export function connectPlugin({ stores, native }) {
    globalThis.mmcTest = { stores };
    globalThis.VencordNative = { pluginHelpers: { MultiMessageCopy: native } };
    globalThis.VencordCreateElement = () => null;
}

export function bundlePlugin({ web = false, entry = ENTRY, folder = root } = {}) {
    return bundle({
        absWorkingDir: folder,
        stdin: { contents: entry, resolveDir: folder, loader: "ts" },
        format: "esm", define: { IS_WEB: String(web), IS_USERSCRIPT: "false", VERSION: '"1.15.22"' }, jsx: "transform", jsxFactory: "VencordCreateElement", jsxFragment: "null",
        plugins: [replace(/\/vencord$/, VENCORD), replace(/\/ui\/(appearance|UpdaterPanel|PrivacyPanel)$/, "export const applyAppearance = () => {}, UpdaterPanel = () => null, PrivacyPanel = () => null;")]
    });
}

export async function loadPlugin({ stores, native, web = false }) {
    connectPlugin({ stores, native });
    return import(pathToFileURL(await bundlePlugin({ web })).href);
}

export async function loadClient(defines, globals, native) {
    const outfile = await bundle({ entryPoints: [join(root, "src", "client.ts")], format: "cjs", define: { VERSION: '"1.15.22"', IS_WEB: "false", IS_USERSCRIPT: "false", globalThis: "globalThis.mmcGlobals", ...defines } });
    globalThis.mmcGlobals = globals;
    globalThis.VencordNative = { pluginHelpers: { MultiMessageCopy: native } };
    return createRequire(import.meta.url)(outfile);
}

export function bundleNative({ realElectron = false, folder = root } = {}) {
    return bundle({
        absWorkingDir: folder,
        entryPoints: [join(folder, "native.ts")], format: "cjs", define: { __dirname: "globalThis.mmcDirname" }, external: realElectron ? ["electron"] : [],
        plugins: [replace(/^original-fs$/, "module.exports = require('node:fs');"), ...realElectron ? [] : [replace(/^electron$/, "module.exports = globalThis.mmcElectron;")], replace(/^child_process$/, "module.exports = { execFile: require('node:child_process').execFile, spawn: (...args) => globalThis.mmcSpawn(...args) };")]
    });
}

export async function loadNative(dirname, electron) {
    globalThis.mmcElectron = electron;
    const outfile = await bundleNative();
    globalThis.mmcDirname = dirname;
    return createRequire(import.meta.url)(outfile);
}

export function writeTree(folder, files, mkdir) {
    for (const [name, text] of Object.entries(files)) {
        mkdir(dirname(join(folder, name)), { recursive: true });
        writeFileSync(join(folder, name), text);
    }
}

export function pngBytes(size = 1000, width = 10, height = 10) {
    const data = new Uint8Array(Math.max(size, 41));
    const view = new DataView(data.buffer);
    data.set([137, 80, 78, 71, 13, 10, 26, 10]);
    view.setUint32(8, 13);
    data.set([73, 72, 68, 82], 12);
    view.setUint32(16, width);
    view.setUint32(20, height);
    data.set([73, 68, 65, 84], 37);
    return data;
}

export function createDesktop(folder) {
    const places = { temp: join(folder, "temp"), downloads: join(folder, "downloads") };
    for (const place of Object.values(places)) mkdirSync(place, { recursive: true });
    const state = { places, choose: ({ defaultPath }) => ({ canceled: false, filePath: defaultPath }), asked: [], windows: [], page: {}, printed: [], print: async () => Buffer.from("%PDF-1.7 test") };
    const isolated = {
        protocol: { handle: (scheme, answer) => Object.assign(state.page, { scheme, answer }) },
        webRequest: { onBeforeRequest: check => { state.page.check = check; } },
        setPermissionRequestHandler() { },
        clearStorageData: async () => { }
    };
    class HiddenWindow {
        static fromWebContents = () => null;
        destroyed = false;
        webContents = { setWindowOpenHandler() { }, stop() { }, printToPDF: () => state.print() };
        constructor(options) {
            this.options = options;
            state.windows.push(this);
        }
        setContentSize() { }
        async loadURL(url) { state.printed.push(readFileSync(fileURLToPath(url), "utf8")); }
        destroy() { this.destroyed = true; }
    }
    const createSender = id => Object.assign(new EventEmitter(), { id });
    const sender = createSender(1);
    const electron = {
        app: { getPath: name => places[name] ?? folder, getName: () => "discord" },
        BrowserWindow: HiddenWindow, nativeImage: {}, session: { fromPartition: () => isolated },
        dialog: { showSaveDialog: async (...args) => { state.asked.push(args.at(-1)); return state.choose(args.at(-1)); } }
    };
    const connect = native => new Proxy({}, { get: (_, name) => typeof native[name] === "function" ? (...args) => native[name]({ sender }, ...args) : undefined });
    return { state, electron, sender, createSender, connect };
}

export async function takeFile(outcome, desktop) {
    const { state, name } = await outcome.save();
    const bytes = state === "saved" ? new Uint8Array(readFileSync(join(desktop.state.places.downloads, basename(name)))) : new Uint8Array(await globalThis.mmcSaved.arrayBuffer());
    await outcome.close();
    return { state, name, bytes, text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes) };
}
