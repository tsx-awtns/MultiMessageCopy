// Nexus Realm
// File: native.ts
// Purpose: Desktop helpers for updates, media downloads and PDF rendering.

import { execFile, spawn } from "child_process";
import { createHash, randomUUID } from "crypto";
import * as electron from "electron";
import { app, BrowserWindow, type IpcMainInvokeEvent, nativeImage, session, type WebContents } from "electron";
import { access, lstat, mkdir, mkdtemp, open, readdir, readFile, rename, rm, writeFile } from "fs/promises";
import { readFile as readFromDisk } from "original-fs";
import { dirname, join } from "path";
import { pathToFileURL } from "url";
import { promisify } from "util";

import { CHECKSUM_ASSET, isNewerVersion, PLUGIN_NAME, PLUGIN_VERSION, RAW_HOST, RAW_PATH, RELEASE_ASSETS, RELEASE_URL, REPO_URL } from "./src/constants";
import { type ByteBudget, createBudget, type Download, downloadLimited } from "./src/export/download";

export interface RemoteVersion {
    version: string;
    changelog?: string;
}

export interface RenderedImage {
    png: Uint8Array;
    width: number;
    height: number;
    tops: number[];
    cut: boolean;
}

type Result<T> = { ok: true; value: T; } | { ok: false; error: string; };

export type InstallerAction = "update" | "repair" | "uninstall" | "manage";

export interface InstallerJob {
    state: "running" | "done" | "failed" | "missing";
    step?: string;
    percent?: number;
    result?: { ok: boolean; code: number; message: string; notes: string[]; version?: string; };
}

export interface InstallState {
    running: string;
    installed: string | null;
    intact: boolean;
    rebuilt: boolean;
    busy: boolean;
    job?: { id: string; action: InstallerAction; };
}

const INSTALLER_ACTIONS = new Set<InstallerAction>(["update", "repair", "uninstall", "manage"]);
const SETUP_ASSET = "MultiMessageCopy-Setup.exe";
const MAX_SETUP_BYTES = 64 * 1024 ** 2;
const RELEASE_HOSTS = /^(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)$/;

const MOD_NAMES = new Set(["vencord", "equicord"]);
const APPS = new Set(["vesktop", "equibop"]);

function getTarget(): { MMC_TARGET: string; MMC_APP: string; } {
    const name = app.getName().toLowerCase();
    return APPS.has(name) ? { MMC_TARGET: "app", MMC_APP: name } : { MMC_TARGET: "desktop", MMC_APP: "" };
}
const MAX_MEDIA_BYTES = 1024 ** 3;
const MAX_TEXT_BYTES = 512 * 1024;
const PDF_LOAD_TIMEOUT_MS = 90_000;
const PDF_PRINT_TIMEOUT_MS = 300_000;
const IMAGE_WIDTH = 1440;
const IMAGE_TILE = 1800;
const IMAGE_PAGE_HEIGHT = 3600;
const IMAGE_MAX_HEIGHT = 24_000;
const IMAGE_LOAD_TIMEOUT_MS = 30_000;
const IMAGE_DRAW_TIMEOUT_MS = 60_000;
const ISOLATED_WORLD = 1000;
const MEDIA_HOSTS = /^(cdn\.discordapp\.com|(media|images-ext-\d+)\.discordapp\.net)$/;

async function guarded<T>(work: () => Promise<T>): Promise<Result<T>> {
    try {
        return { ok: true, value: await work() };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}

const REQUEST: RequestInit = { redirect: "error", cache: "no-store" };

async function downloadText(url: string): Promise<string> {
    const { data } = await downloadLimited(url, { budget: createBudget(MAX_TEXT_BYTES), init: REQUEST, timeoutMs: 15_000 });
    return Buffer.from(data).toString("utf8").replace(/^\uFEFF/, "");
}

async function findSourceFolder(): Promise<string | undefined> {
    let folder = __dirname;
    for (let depth = 0; depth < 4; depth++) {
        folder = dirname(folder);
        try {
            const { name } = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
            if (!MOD_NAMES.has(name)) continue;
            await access(join(folder, "src", "userplugins"));
            return folder;
        } catch {
            continue;
        }
    }
    return undefined;
}

const readContainer = promisify(readFromDisk) as (file: string) => Promise<Buffer>;
const BUILT_VERSION = /"(\d+\.\d+\.\d+)"[,;]\s*(?:(?:var|let|const)\s+)?[\w$]+\s*=\s*"https:\/\/github\.com\/tsx-awtns\/MultiMessageCopy"/g;

function buildFiles(): string[] {
    if (__dirname.toLowerCase().endsWith(".asar")) return [__dirname];
    const names = { vesktop: ["vencordDesktopMain.js", "vencordDesktopRenderer.js"], equibop: ["main.js", "renderer.js"], "": ["patcher.js", "renderer.js"] };
    return names[getTarget().MMC_APP as keyof typeof names].map(name => join(__dirname, name));
}

async function readBuild(): Promise<{ installed: string | null; intact: boolean; }> {
    const found = await Promise.all(buildFiles().map(async file => {
        const text = (await readContainer(file)).toString("latin1");
        return [...new Set([...text.matchAll(BUILT_VERSION)].map(match => match[1]))];
    })).catch(() => undefined);
    if (!found) return { installed: null, intact: false };
    const versions = new Set(found.flat());
    if (!versions.size) return { installed: null, intact: true };
    return { installed: [...versions][0], intact: versions.size === 1 && found.every(list => list.length === 1) };
}

async function readSourceVersion(root: string): Promise<string | undefined> {
    const text = await readFile(join(root, "src", "userplugins", PLUGIN_NAME, "src", "constants.ts"), "utf8").catch(() => "");
    return /PLUGIN_VERSION = "([^"]+)"/.exec(text)?.[1];
}

function lockFile(root: string): string {
    const id = createHash("sha256").update(`lock||${root.toLowerCase()}`).digest("hex").slice(0, 12);
    return join(roamingFolder(), PLUGIN_NAME, "locks", `${id}.lock`);
}

async function isLocked(root: string): Promise<boolean> {
    try {
        await (await open(lockFile(root), "r+")).close();
        return false;
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EBUSY";
    }
}

async function isOldInstallerRunning(): Promise<boolean> {
    if (process.platform !== "win32") return false;
    const names = await readdir(app.getPath("temp")).catch(() => [] as string[]);
    const ids = names.flatMap(name => /^mmc-setup-(\d+)-/.exec(name)?.[1] ?? []);
    if (!ids.length) return false;
    const list = await new Promise<string>(resolve => execFile("tasklist.exe", ["/FI", "IMAGENAME eq MultiMessageCopy-Setup*", "/FO", "CSV", "/NH"], { windowsHide: true }, (_, output) => resolve(String(output ?? ""))));
    return ids.some(id => list.includes(`","${id}","`));
}

const isBusy = async (root: string | undefined) => Boolean(root && await isLocked(root)) || await isOldInstallerRunning();

let starting = false;
let rebuilt = false;
let activeJob: { id: string; action: InstallerAction; exited: boolean; } | undefined;

export function readInstallState(_: IpcMainInvokeEvent): Promise<Result<InstallState>> {
    return guarded(async () => {
        const root = await findSourceFolder();
        const build = await readBuild();
        const source = root && await readSourceVersion(root);
        const busy = starting || Boolean(activeJob) || await isBusy(root);
        return {
            running: PLUGIN_VERSION,
            installed: build.installed,
            intact: build.intact && (!source || source === build.installed),
            rebuilt,
            busy,
            job: activeJob && { id: activeJob.id, action: activeJob.action }
        };
    });
}

async function findNewestRelease(): Promise<string> {
    const response = await fetch(RELEASE_URL, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const version = /\/releases\/tag\/(\d+\.\d+\.\d+)$/.exec(response.headers.get("location") ?? "")?.[1];
    if (!version) throw new Error("GitHub did not name the newest version.");
    return version;
}

const releaseAsset = (version: string, name: string) => `${REPO_URL}/releases/download/${version}/${name}`;
const releaseFiles = (version: string) => `https://${RAW_HOST}${RAW_PATH}/${version}`;

async function readRemoteVersion(version: string): Promise<RemoteVersion> {
    const json = JSON.parse(await downloadText(`${releaseFiles(version)}/version.json`));
    if (json?.name !== PLUGIN_NAME || json.version !== version) {
        throw new Error("The version file on GitHub is not valid.");
    }
    return { version: json.version, changelog: typeof json.changelog === "string" ? json.changelog.slice(0, 4000) : undefined };
}

async function assertComplete(version: string) {
    const checksums = await releaseChecksums(version);
    await Promise.all(RELEASE_ASSETS.map(async name => {
        const response = await fetch(releaseAsset(version, name), { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000) });
        if (!checksums.has(name) || response.status >= 400) throw new Error(`Release ${version} is not complete: ${name} is missing.`);
    }));
}

async function findUpdate(): Promise<RemoteVersion> {
    const version = await findNewestRelease();
    if (isNewerVersion(version, PLUGIN_VERSION)) await assertComplete(version);
    return readRemoteVersion(version);
}

export function fetchRemoteVersion(_: IpcMainInvokeEvent): Promise<Result<RemoteVersion>> {
    return guarded(findUpdate);
}

export function runUpdater(_: IpcMainInvokeEvent): Promise<Result<string>> {
    return guarded(async () => {
        if (process.platform !== "win32") throw new Error("The updater script runs on Windows only. Update the plugin folder from GitHub.");
        const sourceFolder = await findSourceFolder();
        if (starting || activeJob || await isBusy(sourceFolder)) throw new Error("BUSY");
        const remote = await findUpdate();
        if (!isNewerVersion(remote.version, PLUGIN_VERSION)) throw new Error(`Version ${PLUGIN_VERSION} is already up to date. GitHub has ${remote.version}.`);
        const script = await downloadText(`${releaseFiles(remote.version)}/update.ps1`);
        if (!script.includes("#Requires") || !script.includes(PLUGIN_NAME)) throw new Error("The updater script on GitHub is not valid.");

        const folder = await mkdtemp(join(app.getPath("temp"), "mmc-update-"));
        const file = join(folder, "update.ps1");
        await writeFile(file, `\uFEFF${script}`, "utf8");
        await new Promise<void>((resolve, reject) => {
            const child = spawn("cmd.exe", ["/d", "/c", "start", "", "powershell.exe", "-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file], {
                detached: true,
                stdio: "ignore",
                env: { ...process.env, MMC_SOURCE_PATH: sourceFolder ?? "", ...getTarget() }
            });
            child.once("error", reject);
            child.once("spawn", () => {
                child.unref();
                resolve();
            });
        });
        return remote.version;
    });
}

const roamingFolder = () => process.env.APPDATA || app.getPath("appData");
const localFolder = () => process.env.LOCALAPPDATA || join(app.getPath("home"), "AppData", "Local");
const setupPath = () => join(localFolder(), PLUGIN_NAME, "Setup", SETUP_ASSET);
const jobFile = (id: string) => join(roamingFolder(), PLUGIN_NAME, "jobs", `${id}.json`);
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

async function downloadRelease(url: string, maxBytes: number): Promise<Uint8Array> {
    const response = await fetch(url, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(180_000) });
    if (!RELEASE_HOSTS.test(new URL(response.url).hostname)) throw new Error("The download left GitHub.");
    if (!response.ok || !response.body) throw new Error(`GitHub answered with status ${response.status}.`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > maxBytes) throw new Error("The file is larger than allowed.");
        chunks.push(chunk);
    }
    return new Uint8Array(Buffer.concat(chunks));
}

async function releaseChecksums(version: string): Promise<Map<string, string>> {
    const list = Buffer.from(await downloadRelease(releaseAsset(version, CHECKSUM_ASSET), 1024 * 1024)).toString("utf8");
    const lines = list.split(/\r?\n/).map(line => line.trim().split(/\s+\*?/));
    return new Map(lines.filter(([hash]) => /^[0-9a-f]{64}$/i.test(hash)).map(([hash, name]) => [name, hash.toLowerCase()]));
}

async function ensureInstaller(): Promise<string> {
    if (process.platform !== "win32") throw new Error("The installation manager runs on Windows only.");
    const newest = await findNewestRelease();
    const allowed = new Map<string, string>();
    for (const version of new Set([newest, PLUGIN_VERSION])) {
        const hash = await releaseChecksums(version).then(list => list.get(SETUP_ASSET), () => undefined);
        if (hash) allowed.set(hash, version);
    }
    if (!allowed.size) throw new Error("NO_INSTALLER");
    const file = setupPath();
    const current = await readFile(file).then(data => sha256(data), () => undefined);
    if (current && allowed.has(current)) return file;
    const [hash, version] = [...allowed].find(([, item]) => item === newest) ?? [...allowed][0];
    const data = await downloadRelease(releaseAsset(version, SETUP_ASSET), MAX_SETUP_BYTES);
    if (sha256(data) !== hash) throw new Error("The installer from GitHub does not match its checksum. Nothing was started.");
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.new`, data);
    await rm(`${file}.old`, { force: true });
    await rename(file, `${file}.old`).catch(() => undefined);
    await rename(`${file}.new`, file);
    return file;
}

async function launchInstaller(action: InstallerAction, restart: boolean): Promise<string> {
    const root = await findSourceFolder();
    if (!root) throw new Error("This build was not made from a Vencord or Equicord source folder.");
    if (action !== "manage" && await isBusy(root)) throw new Error("BUSY");
    const installer = await ensureInstaller();
    const { MMC_TARGET, MMC_APP } = getTarget();
    const where = ["--source-path", root, "--target", MMC_TARGET, ...MMC_APP ? ["--app", MMC_APP] : []];
    const job = action === "manage" ? "" : randomUUID();
    const args = action === "manage" ? ["--manage", ...where] : [`--${action}`, ...where, "--silent", "--job", job, ...restart === true ? ["--restart"] : []];
    await new Promise<void>((resolve, reject) => {
        const child = spawn(installer, args, { detached: true, stdio: "ignore", windowsHide: true });
        child.once("error", reject);
        if (job) child.once("exit", () => {
            if (activeJob?.id === job) activeJob.exited = true;
        });
        child.once("spawn", () => {
            if (job) activeJob = { id: job, action, exited: false };
            child.unref();
            resolve();
        });
    });
    return job;
}

export function startInstallerAction(_: IpcMainInvokeEvent, action: InstallerAction, restart: boolean): Promise<Result<string>> {
    return guarded(async () => {
        if (!INSTALLER_ACTIONS.has(action)) throw new Error("This action is not allowed.");
        if (action === "manage") return launchInstaller(action, false);
        if (starting || activeJob) throw new Error("BUSY");
        starting = true;
        try {
            return await launchInstaller(action, restart);
        } finally {
            starting = false;
        }
    });
}

export function readInstallerJob(_: IpcMainInvokeEvent, id: string): Promise<Result<InstallerJob>> {
    return guarded(async () => {
        if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("This is not a job of the installer.");
        const mine = activeJob?.id === id ? activeJob : undefined;
        const exited = mine?.exited;
        const text = await readFile(jobFile(id), "utf8").catch(() => undefined);
        const json = text ? JSON.parse(text.replace(/^\uFEFF/, "")) : undefined;
        if (exited && (!json || json.state === "running")) {
            activeJob = undefined;
            await rm(jobFile(id), { force: true });
            return { state: "failed", result: { ok: false, code: 1, message: "The installer ended without a result.", notes: [] } };
        }
        if (!json) return { state: "missing" };
        const steps = Array.isArray(json.events) ? json.events.filter((event: { level?: string; }) => event?.level === "step") : [];
        const last = steps.at(-1);
        const result = json.result && typeof json.result === "object" ? { ok: json.result.ok === true, code: Number(json.result.code) || 0, message: String(json.result.message ?? ""), notes: Array.isArray(json.result.notes) ? json.result.notes.map(String) : [], version: typeof json.result.version === "string" ? json.result.version : undefined } : undefined;
        if (json.state !== "running") {
            if (mine) activeJob = undefined;
            if (json.state === "done" && result?.ok && mine?.action === "repair") rebuilt = true;
            await rm(jobFile(id), { force: true });
        }
        return { state: json.state === "done" || json.state === "failed" ? json.state : "running", step: last ? String(last.text) : undefined, percent: last ? Number(last.percent) || 0 : 0, result };
    });
}

export type StoredFilesKind = "logs" | "backups" | "temp";

export interface StoredFiles {
    kind: StoredFilesKind;
    count: number;
    bytes: number;
    folder: string;
}

const LEFTOVER_AGE_MS = 24 * 60 * 60 * 1000;
const STORED_FILES: Record<StoredFilesKind, { folder: string; shown: string; name: RegExp; minimumAge: number; }> = {
    logs: { folder: join(PLUGIN_NAME, "logs"), shown: "%APPDATA%\\MultiMessageCopy\\logs", name: /^installer-\d{4}-\d{2}-\d{2}\.log$/, minimumAge: 0 },
    backups: { folder: join(PLUGIN_NAME, "backups"), shown: "%APPDATA%\\MultiMessageCopy\\backups", name: /^(MultiMessageCopy-[\w-]+|(vesktop|equibop)-state-[\w-]+\.json)$/, minimumAge: 0 },
    temp: { folder: "", shown: "%TEMP%", name: /^mmc-(page|update|work)-[\w-]+$/, minimumAge: LEFTOVER_AGE_MS }
};
const storedKinds = (): StoredFilesKind[] => process.platform === "win32" ? ["logs", "backups", "temp"] : ["temp"];
const storedFolder = (kind: StoredFilesKind) => kind === "temp" ? app.getPath("temp") : join(roamingFolder(), STORED_FILES[kind].folder);

async function sizeOf(path: string): Promise<number> {
    const info = await lstat(path);
    if (!info.isDirectory()) return info.size;
    const sizes = await Promise.all((await readdir(path)).map(name => sizeOf(join(path, name))));
    return sizes.reduce((sum, size) => sum + size, 0);
}

const CLOSED_STATES = new Set(["COMMITTED", "ROLLED_BACK", "FAILED"]);

async function readRecord(folder: string): Promise<string | undefined> {
    const copies = await Promise.all(["journal.json", "journal.next.json", "journal.previous.json"].map(async name => {
        const { body, sha256: hash } = JSON.parse((await readFile(join(folder, name), "utf8")).replace(/^\uFEFF/, ""));
        if (sha256(Buffer.from(body)) !== hash) throw new Error("This copy is damaged.");
        const { sequence, state } = JSON.parse(body);
        return { body: String(body), sequence: Number(sequence), state: String(state) };
    }).map(copy => copy.catch(() => undefined)));
    const newest = copies.reduce((best, copy) => copy && (!best || copy.sequence > best.sequence) ? copy : best, undefined);
    if (!newest) return undefined;
    return CLOSED_STATES.has(newest.state) ? "" : newest.body;
}

async function findNeededBackups(names: string[]): Promise<Set<string>> {
    const folder = join(roamingFolder(), PLUGIN_NAME, "transactions");
    const records = await Promise.all((await readdir(folder).catch(() => [] as string[])).map(name => readRecord(join(folder, name))));
    const unfinished = await Promise.all(names.map(name => access(join(storedFolder("backups"), name, "unfinished-rollback.json")).then(() => true, () => false)));
    return new Set(names.filter((name, index) => unfinished[index] || records.some(record => record === undefined || record.includes(`"${name}"`))));
}

async function findStoredFiles(kind: StoredFilesKind): Promise<string[]> {
    const { name, minimumAge } = STORED_FILES[kind];
    const folder = storedFolder(kind);
    const all = await readdir(folder).catch(() => [] as string[]);
    const needed = kind === "backups" ? await findNeededBackups(all) : new Set<string>();
    const names = all.filter(item => !needed.has(item));
    const found = await Promise.all(names.filter(item => name.test(item)).map(async item => {
        const path = join(folder, item);
        const info = await lstat(path).catch(() => undefined);
        return info && !info.isSymbolicLink() && (!minimumAge || Date.now() - info.mtimeMs >= minimumAge) ? [path] : [];
    }));
    return found.flat();
}

async function isAnyInstallationLocked(): Promise<boolean> {
    const folder = join(roamingFolder(), PLUGIN_NAME, "locks");
    const names = await readdir(folder).catch(() => [] as string[]);
    const states = await Promise.all(names.map(name => open(join(folder, name), "r+").then(file => file.close().then(() => false), error => error.code === "EBUSY")));
    return states.includes(true);
}

export function readStoredFiles(_: IpcMainInvokeEvent): Promise<Result<{ items: StoredFiles[]; accent?: string; }>> {
    return guarded(async () => {
        const items = await Promise.all(storedKinds().map(async kind => {
            const paths = await findStoredFiles(kind);
            const sizes = await Promise.all(paths.map(path => sizeOf(path).catch(() => 0)));
            return { kind, count: paths.length, bytes: sizes.reduce((sum, size) => sum + size, 0), folder: process.platform === "win32" ? STORED_FILES[kind].shown : storedFolder(kind) };
        }));
        const accent = process.platform === "win32" ? electron.systemPreferences?.getAccentColor?.() : undefined;
        return { items, accent: accent && /^[0-9a-f]{6}/i.test(accent) ? `#${accent.slice(0, 6)}` : undefined };
    });
}

export function deleteStoredFiles(_: IpcMainInvokeEvent, kind: StoredFilesKind): Promise<Result<number>> {
    return guarded(async () => {
        if (!storedKinds().includes(kind)) throw new Error("This data is not managed by the plugin.");
        if (starting || activeJob || await isAnyInstallationLocked()) throw new Error("BUSY");
        const paths = await findStoredFiles(kind);
        for (const path of paths) await rm(path, { recursive: true, force: true });
        return paths.length;
    });
}

const mediaJobs = new Map<string, { budget: ByteBudget; stop: AbortController; }>();

export function fetchMedia(_: IpcMainInvokeEvent, url: string, maxBytes: number, jobId: string): Promise<Result<Download>> {
    return guarded(async () => {
        const target = new URL(url);
        if (target.protocol !== "https:" || target.port || !MEDIA_HOSTS.test(target.hostname)) throw new Error("Only Discord media can be downloaded.");
        const job = mediaJobs.get(jobId) ?? { budget: createBudget(Math.min(Number(maxBytes) || 0, MAX_MEDIA_BYTES)), stop: new AbortController() };
        mediaJobs.set(jobId, job);
        return downloadLimited(target.href, { budget: job.budget, init: REQUEST, signals: [job.stop.signal], timeoutMs: 120_000 });
    });
}

export function endMedia(_: IpcMainInvokeEvent, jobId: string) {
    mediaJobs.get(jobId)?.stop.abort();
    mediaJobs.delete(jobId);
}

function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export interface PagePicture {
    url: string;
    data: Uint8Array;
    contentType: string;
}

interface PageOptions {
    width: number;
    height: number;
    javascript: boolean;
    offscreen: boolean;
    loadTimeoutMs: number;
    signal?: AbortSignal;
    pictures?: PagePicture[];
}

function stopOn<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return work;
    return Promise.race([work, new Promise<never>((_, reject) => {
        const stop = () => reject(new Error("Cancelled"));
        if (signal.aborted) stop();
        else signal.addEventListener("abort", stop, { once: true });
    })]);
}

async function withPage<T>(html: string, options: PageOptions, work: (contents: WebContents) => Promise<T>): Promise<T> {
    if (typeof html !== "string" || !html.startsWith("<!DOCTYPE html>")) throw new Error("The page source is not valid.");
    const folder = await mkdtemp(join(app.getPath("temp"), "mmc-page-"));
    const file = join(folder, "chat.html");
    const fileUrl = pathToFileURL(file).href;
    const isolated = session.fromPartition(`mmc-page-${randomUUID()}`);
    const pictures = options.pictures && new Map(options.pictures.map(picture => [new URL(picture.url).href, picture]));
    let window: BrowserWindow | undefined;
    try {
        await writeFile(file, html, "utf8");
        isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
        if (pictures) isolated.protocol.handle("https", ({ url }) => {
            const picture = pictures.get(url);
            return picture ? new Response(new Uint8Array(picture.data), { headers: { "content-type": picture.contentType } }) : new Response(null, { status: 404 });
        });
        isolated.webRequest.onBeforeRequest((details, respond) => {
            const target = new URL(details.url);
            const allowed = target.protocol === "data:" || details.url === fileUrl || target.protocol === "https:" && (pictures ? pictures.has(details.url) : MEDIA_HOSTS.test(target.hostname));
            respond({ cancel: !allowed });
        });
        window = new BrowserWindow({
            show: false,
            width: options.width,
            height: options.height,
            useContentSize: true,
            enableLargerThanScreen: true,
            webPreferences: {
                session: isolated, javascript: options.javascript, offscreen: options.offscreen, backgroundThrottling: !options.offscreen,
                sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false
            }
        });
        window.setContentSize(options.width, options.height);
        const { webContents } = window;
        webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        await withTimeout(stopOn(window.loadURL(fileUrl), options.signal), options.loadTimeoutMs, "timeout").catch(error => {
            if (error.message !== "timeout") throw error;
            webContents.stop();
        });
        return await stopOn(work(webContents), options.signal);
    } finally {
        window?.destroy();
        await isolated.clearStorageData().catch(() => { });
        await rm(folder, { recursive: true, force: true }).catch(() => { });
    }
}

const FIT_PAGE = `(() => {
    const main = document.querySelector("main");
    const { top, width } = main.getBoundingClientRect();
    const scale = ${IMAGE_WIDTH} / width;
    const rows = [...main.querySelectorAll(".msg")];
    const overflow = rows.findIndex((row, index) => index > 0 && (row.getBoundingClientRect().bottom - top) * scale > ${IMAGE_PAGE_HEIGHT});
    const kept = overflow < 0 ? rows : rows.slice(0, overflow);
    const last = kept.at(-1);
    if (!last) return { height: 0, tops: [] };
    while (last.nextSibling) last.nextSibling.remove();
    return {
        height: Math.ceil(main.getBoundingClientRect().height * scale),
        tops: kept.map(row => Math.round((row.getBoundingClientRect().top - top) * scale))
    };
})()`;

async function drawImage(contents: WebContents): Promise<RenderedImage> {
    const run = (code: string) => contents.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code }]);
    const layout: { height: number; tops: number[]; } = await run(FIT_PAGE);
    const height = Math.min(layout.height, IMAGE_MAX_HEIGHT);
    const rows: Buffer[] = [];
    let width = 0;
    let pixels = 0;
    for (let top = 0; top < height; top += IMAGE_TILE) {
        await run(`new Promise(done => { document.body.style.marginTop = "${-top / 2}px"; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))); })`);
        const tile = await contents.capturePage({ x: 0, y: 0, width: IMAGE_WIDTH, height: Math.min(IMAGE_TILE, height - top) });
        if (tile.isEmpty()) throw new Error("image-failed");
        const size = tile.getSize();
        width = size.width;
        pixels += size.height;
        rows.push(tile.toBitmap());
    }
    if (!rows.length) throw new Error("image-failed");
    const png = new Uint8Array(nativeImage.createFromBitmap(Buffer.concat(rows), { width, height: pixels }).toPNG());
    return { png, width, height: pixels, tops: layout.tops, cut: layout.height > height };
}

const imageJobs = new Map<string, AbortController>();

export function renderImage(_: IpcMainInvokeEvent, html: string, jobId: string): Promise<Result<RenderedImage>> {
    const job = new AbortController();
    imageJobs.set(jobId, job);
    return guarded(() => withPage(html, {
        width: IMAGE_WIDTH, height: IMAGE_TILE, javascript: true, offscreen: true, loadTimeoutMs: IMAGE_LOAD_TIMEOUT_MS, signal: job.signal
    }, contents => withTimeout(drawImage(contents), IMAGE_DRAW_TIMEOUT_MS, "image-failed"))).finally(() => imageJobs.delete(jobId));
}

export function cancelImage(_: IpcMainInvokeEvent, jobId: string) {
    imageJobs.get(jobId)?.abort();
}

export function copyImage(_: IpcMainInvokeEvent, png: Uint8Array): Promise<Result<boolean>> {
    return guarded(async () => {
        const image = nativeImage.createFromBuffer(Buffer.from(png));
        if (image.isEmpty()) throw new Error("The image is not valid.");
        const { clipboard, ClipboardItem } = electron as any;
        if (typeof clipboard.writeImage === "function") clipboard.writeImage(image);
        else await clipboard.write([new ClipboardItem({ "image/png": new Blob([new Uint8Array(image.toPNG())], { type: "image/png" }) })]);
        return true;
    });
}

export function renderPdf(_: IpcMainInvokeEvent, html: string, pictures: PagePicture[]): Promise<Result<Uint8Array>> {
    return guarded(() => withPage(html, { width: 900, height: 1200, javascript: false, offscreen: false, loadTimeoutMs: PDF_LOAD_TIMEOUT_MS, pictures: Array.isArray(pictures) ? pictures : [] }, async webContents => {
        const pdf = await withTimeout(webContents.printToPDF({
            printBackground: true,
            preferCSSPageSize: true,
            pageSize: "A4",
            displayHeaderFooter: true,
            headerTemplate: "<span></span>",
            footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#5d616b;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
        }), PDF_PRINT_TIMEOUT_MS, "pdf-too-large");
        return new Uint8Array(pdf);
    }));
}
