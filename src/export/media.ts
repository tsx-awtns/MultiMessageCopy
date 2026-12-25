// Nexus Realm
// File: export/media.ts
// Purpose: Downloads attachments, stickers, avatars and emoji for offline exports.

import { CancelledError } from "../core/history";
import type { ChatBody, ChatDocument } from "../types";
import type { MediaFile } from "./context";
import { safeFileName } from "./document";
import { LIMIT_ERROR } from "./download";
import { isDrawable, MAX_PICTURE_BYTES, PARALLEL_DOWNLOADS } from "./limits";
import type { ExportTarget, LoadedMedia } from "./target";

const FATAL_ERRORS = new Set(["browser-full", "no-space"]);

export interface Asset {
    url: string;
    path: string;
    size: number;
}

export interface MediaResult {
    files: Map<string, MediaFile>;
    failed: number;
    skipped: number;
}

export interface MediaOptions {
    maxBytes: number;
    signal: AbortSignal;
    download(url: string): Promise<LoadedMedia>;
    onProgress(done: number, total: number, bytes: number): void;
}

export const emojiUrl = (id: string, animated: boolean) => `https://cdn.discordapp.com/emojis/${id}.${animated ? "gif" : "webp"}?size=48`;

export function isDiscordMedia(url: string): boolean {
    try {
        const { protocol, hostname } = new URL(url);
        return protocol === "https:" && /^(cdn\.discordapp\.com|(media|images-ext-\d+)\.discordapp\.net)$/.test(hostname);
    } catch {
        return false;
    }
}

export function listAssets(doc: ChatDocument): Asset[] {
    const assets = new Map<string, Asset>();
    const add = (url: string | undefined, path: string, size = 0) => {
        if (url && !assets.has(url) && isDiscordMedia(url)) assets.set(url, { url, path: `media/${path}`, size });
    };
    const addBody = (body: ChatBody, messageId: string) => {
        body.attachments.forEach((a, index) => add(a.url, `${a.id || `${messageId}-${index}`}-${safeFileName(a.filename, "file")}`, a.size));
        for (const s of body.stickers) add(s.url, `sticker-${s.id}.${s.url?.endsWith("gif") ? "gif" : "png"}`);
        for (const [, animated, id] of body.content.matchAll(/<(a?):\w{1,32}:(\d{15,21})>/g)) {
            add(emojiUrl(id, animated === "a"), `emoji-${id}.${animated ? "gif" : "webp"}`);
        }
    };
    for (const p of doc.participants) add(p.avatarUrl, `avatar-${p.id}.${p.avatarUrl?.includes(".gif") ? "gif" : "png"}`);
    for (const message of doc.messages) {
        addBody(message, message.id);
        if (message.forward) addBody(message.forward, `${message.id}-forward`);
        for (const r of message.reactions) if (r.emojiId) add(emojiUrl(r.emojiId, r.animated), `emoji-${r.emojiId}.${r.animated ? "gif" : "webp"}`);
    }
    return [...assets.values()];
}

export async function downloadMedia(assets: Asset[], options: MediaOptions): Promise<MediaResult> {
    const queue = [...assets].sort((a, b) => a.size - b.size);
    const result: MediaResult = { files: new Map(), failed: 0, skipped: 0 };
    let next = 0;
    let done = 0;
    let bytes = 0;
    let reserved = 0;

    const work = async () => {
        while (next < queue.length) {
            if (options.signal.aborted) throw new CancelledError();
            const asset = queue[next++];
            const remaining = options.maxBytes - bytes - reserved;
            if (remaining <= 0 || asset.size > remaining) result.skipped++;
            else {
                reserved += asset.size;
                try {
                    const media = await options.download(asset.url);
                    bytes += media.size;
                    result.files.set(asset.url, { ...media, path: asset.path });
                } catch (error) {
                    if (error instanceof Error && FATAL_ERRORS.has(error.message)) throw error;
                    if (error instanceof Error && error.message === LIMIT_ERROR) result.skipped++;
                    else result.failed++;
                } finally {
                    reserved -= asset.size;
                }
            }
            options.onProgress(++done, queue.length, bytes);
        }
    };
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, work));
    if (options.signal.aborted) throw new CancelledError();
    return result;
}

export interface MediaStoreOptions {
    target: ExportTarget;
    maxBytes: number;
    onProgress?(done: number, total: number, bytes: number): void;
}

export function createMediaStore({ target, maxBytes, onProgress = () => { } }: MediaStoreOptions) {
    const files = new Map<string, MediaFile>();
    const tried = new Set<string>();
    const refused = new Set<string>();
    const missing = { failed: 0, skipped: 0 };
    let loadedBytes = 0;

    const load = async (assets: Asset[], signal: AbortSignal, maxFileBytes?: number) => {
        const remaining = maxBytes - loadedBytes;
        const result = await downloadMedia(assets, { maxBytes: remaining, signal, onProgress, download: url => target.load(url, maxFileBytes) });
        for (const { url } of assets) tried.add(url);
        for (const [url, file] of result.files) {
            files.set(url, file);
            loadedBytes += file.size;
        }
        missing.failed += result.failed;
        missing.skipped += result.skipped;
        return result.files;
    };
    const canDraw = (url: string, file: MediaFile): boolean => {
        if (isDrawable(file)) return true;
        refused.add(url);
        return false;
    };
    return {
        files,
        missing,
        refused,
        load,
        canDraw,
        async loadPictures(urls: string[], signal: AbortSignal): Promise<string[]> {
            const wanted = [...new Set(urls)].filter(url => !tried.has(url) && isDiscordMedia(url));
            if (wanted.length) await load(wanted.map(url => ({ url, path: "", size: 0 })), signal, MAX_PICTURE_BYTES);
            return urls.filter(url => {
                const file = files.get(url);
                return file !== undefined && canDraw(url, file);
            });
        }
    };
}

export type MediaStore = ReturnType<typeof createMediaStore>;
