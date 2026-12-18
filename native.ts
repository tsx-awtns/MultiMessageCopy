// Nexus Realm
// File: native.ts
// Purpose: Desktop helpers for updates, media downloads and PDF rendering.

import { spawn } from "child_process";
import { app, BrowserWindow, type IpcMainInvokeEvent, session } from "electron";
import { mkdtemp, rm, writeFile } from "fs/promises";
import { join } from "path";
import { pathToFileURL } from "url";

import { isNewerVersion, PLUGIN_NAME, PLUGIN_VERSION, RAW_HOST, UPDATER_PATH, VERSION_PATH } from "./src/constants";

export interface RemoteVersion {
    version: string;
    changelog?: string;
}

type Result<T> = { ok: true; value: T; } | { ok: false; error: string; };

const MAX_MEDIA_BYTES = 1024 ** 3;
const MAX_TEXT_BYTES = 512 * 1024;
const PDF_LOAD_TIMEOUT_MS = 90_000;
const PDF_PRINT_TIMEOUT_MS = 300_000;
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

async function downloadText(path: string): Promise<string> {
    const { data } = await download(`https://${RAW_HOST}${path}?t=${Date.now()}`, MAX_TEXT_BYTES, 15_000);
    return Buffer.from(data).toString("utf8").replace(/^\uFEFF/, "");
}

async function readRemoteVersion(): Promise<RemoteVersion> {
    const json = JSON.parse(await downloadText(VERSION_PATH));
    if (json?.name !== PLUGIN_NAME || typeof json.version !== "string" || !/^\d+\.\d+\.\d+$/.test(json.version)) {
        throw new Error("The version file on GitHub is not valid.");
    }
    return { version: json.version, changelog: typeof json.changelog === "string" ? json.changelog.slice(0, 4000) : undefined };
}

export function fetchRemoteVersion(_: IpcMainInvokeEvent): Promise<Result<RemoteVersion>> {
    return guarded(readRemoteVersion);
}

export function runUpdater(_: IpcMainInvokeEvent): Promise<Result<string>> {
    return guarded(async () => {
        if (process.platform !== "win32") throw new Error("The updater script runs on Windows only. Update the plugin folder from GitHub.");
        const remote = await readRemoteVersion();
        if (!isNewerVersion(remote.version, PLUGIN_VERSION)) throw new Error(`Version ${PLUGIN_VERSION} is already up to date. GitHub has ${remote.version}.`);
        const script = await downloadText(UPDATER_PATH);
        if (!script.includes("#Requires") || !script.includes(PLUGIN_NAME)) throw new Error("The updater script on GitHub is not valid.");

        const folder = await mkdtemp(join(app.getPath("temp"), "mmc-update-"));
        const file = join(folder, "update.ps1");
        await writeFile(file, `\uFEFF${script}`, "utf8");
        await new Promise<void>((resolve, reject) => {
            const child = spawn("cmd.exe", ["/d", "/c", "start", "", "powershell.exe", "-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file], {
                detached: true,
                stdio: "ignore"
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

export function renderPdf(_: IpcMainInvokeEvent, html: string): Promise<Result<Uint8Array>> {
    return guarded(async () => {
        if (typeof html !== "string" || !html.startsWith("<!DOCTYPE html>")) throw new Error("The PDF source is not valid.");
        const folder = await mkdtemp(join(app.getPath("temp"), "mmc-pdf-"));
        const file = join(folder, "chat.html");
        const fileUrl = pathToFileURL(file).href;
        const isolated = session.fromPartition(`mmc-pdf-${Date.now()}`);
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
                width: 900,
                height: 1200,
                webPreferences: { session: isolated, javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false }
            });
            window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
            const { webContents } = window;
            await withTimeout(window.loadURL(fileUrl), PDF_LOAD_TIMEOUT_MS, "timeout").catch(error => {
                if (error.message !== "timeout") throw error;
                webContents.stop();
            });
            const pdf = await withTimeout(webContents.printToPDF({
                printBackground: true,
                preferCSSPageSize: true,
                pageSize: "A4",
                displayHeaderFooter: true,
                headerTemplate: "<span></span>",
                footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#5d616b;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
            }), PDF_PRINT_TIMEOUT_MS, "The chat is too large for one PDF. Choose a shorter range.");
            return new Uint8Array(pdf);
        } finally {
            window?.destroy();
            await isolated.clearStorageData().catch(() => { });
            await rm(folder, { recursive: true, force: true }).catch(() => { });
        }
    });
}
