// Nexus Realm
// File: native.ts
// Purpose: Desktop helpers for updates, media downloads and PDF rendering.

import { spawn } from "child_process";
import { randomUUID } from "crypto";
import * as electron from "electron";
import { app, BrowserWindow, type IpcMainInvokeEvent, nativeImage, session, type WebContents } from "electron";
import { access, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { dirname, join } from "path";
import { pathToFileURL } from "url";

import { isNewerVersion, PLUGIN_NAME, PLUGIN_VERSION, RAW_HOST, RAW_PATH, RELEASE_URL } from "./src/constants";

export interface RemoteVersion {
    version: string;
    changelog?: string;
}

export interface Installation {
    mod: "Vencord" | "Equicord";
    modVersion: string;
}

export interface RenderedImage {
    png: Uint8Array;
    width: number;
    height: number;
    tops: number[];
    cut: boolean;
}

type Result<T> = { ok: true; value: T; } | { ok: false; error: string; };

const MOD_NAMES: Record<string, Installation["mod"]> = { vencord: "Vencord", equicord: "Equicord" };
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

async function download(url: string, maxBytes: number, timeoutMs: number) {
    const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok || !response.body) throw new Error(`The server answered with status ${response.status}.`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > maxBytes) throw new Error("The file is larger than allowed.");
        chunks.push(chunk);
    }
    return { data: new Uint8Array(Buffer.concat(chunks)), contentType: response.headers.get("content-type")?.split(";")[0].trim() ?? "" };
}

async function downloadText(url: string): Promise<string> {
    const { data } = await download(url, MAX_TEXT_BYTES, 15_000);
    return Buffer.from(data).toString("utf8").replace(/^\uFEFF/, "");
}

async function findInstallation(): Promise<Installation & { folder: string; } | undefined> {
    let folder = __dirname;
    for (let depth = 0; depth < 4; depth++) {
        folder = dirname(folder);
        try {
            const { name, version } = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
            const mod = Object.hasOwn(MOD_NAMES, name) ? MOD_NAMES[name] : undefined;
            if (!mod) continue;
            await access(join(folder, "src", "userplugins"));
            return { mod, modVersion: String(version), folder };
        } catch {
            continue;
        }
    }
    return undefined;
}

export async function getInstallation(_: IpcMainInvokeEvent): Promise<Installation | undefined> {
    const found = await findInstallation();
    return found && { mod: found.mod, modVersion: found.modVersion };
}

async function findNewestRelease(): Promise<string> {
    const response = await fetch(RELEASE_URL, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000) });
    const version = /\/releases\/tag\/(\d+\.\d+\.\d+)$/.exec(response.headers.get("location") ?? "")?.[1];
    if (!version) throw new Error("GitHub did not name the newest version.");
    return version;
}

const releaseFiles = (version: string) => `https://${RAW_HOST}${RAW_PATH}/${version}`;

async function readRemoteVersion(version: string): Promise<RemoteVersion> {
    const json = JSON.parse(await downloadText(`${releaseFiles(version)}/version.json`));
    if (json?.name !== PLUGIN_NAME || json.version !== version) {
        throw new Error("The version file on GitHub is not valid.");
    }
    return { version: json.version, changelog: typeof json.changelog === "string" ? json.changelog.slice(0, 4000) : undefined };
}

export function fetchRemoteVersion(_: IpcMainInvokeEvent): Promise<Result<RemoteVersion>> {
    return guarded(async () => readRemoteVersion(await findNewestRelease()));
}

export function runUpdater(_: IpcMainInvokeEvent): Promise<Result<string>> {
    return guarded(async () => {
        if (process.platform !== "win32") throw new Error("The updater script runs on Windows only. Update the plugin folder from GitHub.");
        const remote = await readRemoteVersion(await findNewestRelease());
        if (!isNewerVersion(remote.version, PLUGIN_VERSION)) throw new Error(`Version ${PLUGIN_VERSION} is already up to date. GitHub has ${remote.version}.`);
        const script = await downloadText(`${releaseFiles(remote.version)}/update.ps1`);
        if (!script.includes("#Requires") || !script.includes(PLUGIN_NAME)) throw new Error("The updater script on GitHub is not valid.");

        const installation = await findInstallation();
        const folder = await mkdtemp(join(app.getPath("temp"), "mmc-update-"));
        const file = join(folder, "update.ps1");
        await writeFile(file, `\uFEFF${script}`, "utf8");
        await new Promise<void>((resolve, reject) => {
            const child = spawn("cmd.exe", ["/d", "/c", "start", "", "powershell.exe", "-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file], {
                detached: true,
                stdio: "ignore",
                env: { ...process.env, MMC_SOURCE_PATH: installation?.folder ?? "" }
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

export function fetchMedia(_: IpcMainInvokeEvent, url: string, maxBytes: number): Promise<Result<{ data: Uint8Array; contentType: string; }>> {
    return guarded(async () => {
        const target = new URL(url);
        if (target.protocol !== "https:" || target.port || !MEDIA_HOSTS.test(target.hostname)) throw new Error("Only Discord media can be downloaded.");
        const limit = Math.min(Number(maxBytes) || 0, MAX_MEDIA_BYTES);
        return download(target.href, limit, 120_000);
    });
}

function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

interface PageOptions {
    width: number;
    height: number;
    javascript: boolean;
    offscreen: boolean;
    loadTimeoutMs: number;
    signal?: AbortSignal;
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
    let window: BrowserWindow | undefined;
    try {
        await writeFile(file, html, "utf8");
        isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
        isolated.webRequest.onBeforeRequest((details, respond) => {
            const target = new URL(details.url);
            const allowed = target.protocol === "data:" || details.url === fileUrl || target.protocol === "https:" && MEDIA_HOSTS.test(target.hostname);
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

export function renderPdf(_: IpcMainInvokeEvent, html: string): Promise<Result<Uint8Array>> {
    return guarded(() => withPage(html, { width: 900, height: 1200, javascript: false, offscreen: false, loadTimeoutMs: PDF_LOAD_TIMEOUT_MS }, async webContents => {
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
