// Nexus Realm
// File: export/media.ts
// Purpose: Downloads attachments, stickers, avatars and emoji for offline exports.

import { CancelledError } from "../core/history";
import type { ChatBody, ChatDocument } from "../types";
import type { MediaFile } from "./context";
import { safeFileName } from "./document";

const WORKERS = 5;

interface Asset {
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
    download(url: string, maxBytes: number): Promise<{ data: Uint8Array<ArrayBuffer>; contentType: string; }>;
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

export async function downloadMedia(doc: ChatDocument, options: MediaOptions): Promise<MediaResult> {
    const queue = listAssets(doc).sort((a, b) => a.size - b.size);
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
                    const { data, contentType } = await options.download(asset.url, remaining);
                    if (bytes + data.byteLength > options.maxBytes) result.skipped++;
                    else {
                        bytes += data.byteLength;
                        result.files.set(asset.url, { path: asset.path, data, contentType });
                    }
                } catch {
                    result.failed++;
                } finally {
                    reserved -= asset.size;
                }
            }
            options.onProgress(++done, queue.length, bytes);
        }
    };
    await Promise.all(Array.from({ length: WORKERS }, work));
    if (options.signal.aborted) throw new CancelledError();
    return result;
}
