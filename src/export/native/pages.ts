// Nexus Realm
// File: export/native/pages.ts
// Purpose: Prints a PDF or draws an image in a hidden, isolated window. The window has no network access and only gets pictures that were handed over.

import { randomUUID } from "crypto";
import { BrowserWindow, nativeImage, session, type WebContents } from "electron";
import { readFile } from "fs/promises";
import { pathToFileURL } from "url";

import type { DrawnImage } from "../target";
import { stopOn, withTimeout } from "./common";

const PDF_LOAD_TIMEOUT_MS = 90_000;
const PDF_PRINT_TIMEOUT_MS = 300_000;
const IMAGE_WIDTH = 1440;
const IMAGE_TILE = 1800;
const IMAGE_PAGE_HEIGHT = 3600;
const IMAGE_MAX_HEIGHT = 24_000;
const IMAGE_LOAD_TIMEOUT_MS = 30_000;
const IMAGE_DRAW_TIMEOUT_MS = 60_000;
const ISOLATED_WORLD = 1000;
const BYTES_PER_PIXEL = 4;

export type Pictures = Map<string, { path: string; contentType: string; }>;

interface PageOptions {
    file: string;
    pictures: Pictures;
    signal: AbortSignal;
    width: number;
    height: number;
    image: boolean;
    loadTimeoutMs: number;
}

async function withPage<T>({ file, pictures, signal, width, height, image, loadTimeoutMs }: PageOptions, work: (contents: WebContents) => Promise<T>): Promise<T> {
    const fileUrl = pathToFileURL(file).href;
    const isolated = session.fromPartition(`mmc-page-${randomUUID()}`);
    let window: BrowserWindow | undefined;
    try {
        signal.throwIfAborted();
        isolated.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
        isolated.protocol.handle("https", async ({ url }) => {
            const picture = pictures.get(url);
            return picture ? new Response(new Uint8Array(await readFile(picture.path)), { headers: { "content-type": picture.contentType } }) : new Response(null, { status: 404 });
        });
        isolated.webRequest.onBeforeRequest((details, respond) => {
            const allowed = details.url === fileUrl || details.url.startsWith("data:") || pictures.has(details.url);
            respond({ cancel: !allowed });
        });
        window = new BrowserWindow({
            show: false,
            width,
            height,
            useContentSize: true,
            enableLargerThanScreen: true,
            webPreferences: {
                session: isolated, javascript: image, offscreen: image, backgroundThrottling: !image,
                sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false
            }
        });
        window.setContentSize(width, height);
        const { webContents } = window;
        webContents.setWindowOpenHandler(() => ({ action: "deny" }));
        await withTimeout(stopOn(window.loadURL(fileUrl), signal), loadTimeoutMs, "timeout").catch(error => {
            if (error.message !== "timeout") throw error;
            webContents.stop();
        });
        return await stopOn(work(webContents), signal);
    } finally {
        window?.destroy();
        await isolated.clearStorageData().catch(() => { });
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

async function drawTiles(contents: WebContents): Promise<DrawnImage> {
    const run = (code: string) => contents.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code }]);
    const layout: { height: number; tops: number[]; } = await run(FIT_PAGE);
    const height = Math.min(layout.height, IMAGE_MAX_HEIGHT);
    let bitmap = Buffer.alloc(0);
    let filled = 0;
    let width = 0;
    let pixels = 0;
    for (let top = 0; top < height; top += IMAGE_TILE) {
        await run(`new Promise(done => { document.body.style.marginTop = "${-top / 2}px"; requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))); })`);
        const tile = await contents.capturePage({ x: 0, y: 0, width: IMAGE_WIDTH, height: Math.min(IMAGE_TILE, height - top) });
        if (tile.isEmpty()) throw new Error("image-failed");
        const size = tile.getSize();
        const data = tile.toBitmap();
        if (!width) {
            width = size.width;
            const tiles = Math.ceil(height / IMAGE_TILE);
            bitmap = Buffer.allocUnsafe(width * BYTES_PER_PIXEL * (Math.ceil(height * width / IMAGE_WIDTH) + tiles));
        }
        if (size.width !== width || filled + data.byteLength > bitmap.byteLength) throw new Error("image-failed");
        data.copy(bitmap, filled);
        filled += data.byteLength;
        pixels += size.height;
    }
    if (!pixels) throw new Error("image-failed");
    const png = new Uint8Array(nativeImage.createFromBitmap(bitmap.subarray(0, filled), { width, height: pixels }).toPNG());
    return { png, width, height: pixels, tops: layout.tops, cut: layout.height > height };
}

export function drawPage(file: string, pictures: Pictures, signal: AbortSignal): Promise<DrawnImage> {
    return withPage({ file, pictures, signal, width: IMAGE_WIDTH, height: IMAGE_TILE, image: true, loadTimeoutMs: IMAGE_LOAD_TIMEOUT_MS },
        contents => withTimeout(drawTiles(contents), IMAGE_DRAW_TIMEOUT_MS, "image-failed"));
}

export function printPage(file: string, pictures: Pictures, signal: AbortSignal): Promise<Buffer> {
    return withPage({ file, pictures, signal, width: 900, height: 1200, image: false, loadTimeoutMs: PDF_LOAD_TIMEOUT_MS }, contents => withTimeout(contents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        pageSize: "A4",
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#5d616b;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
    }), PDF_PRINT_TIMEOUT_MS, "pdf-too-large"));
}
