// Nexus Realm
// File: export/memoryTarget.ts
// Purpose: Keeps an export in Blobs, for browsers without desktop helpers. The whole export has one size limit.

import { saveFile } from "../vencord";
import { createTicker } from "./context";
import { createBudget, downloadInto, joinBudgets } from "./download";
import { MAX_BROWSER_BYTES, PACKED, PICTURE_HEADER_BYTES } from "./limits";
import { createOutput } from "./output";
import { readPictureSize } from "./pictureSize";
import type { Bytes, ExportTarget, LoadedMedia, TargetOptions } from "./target";
import { openZip } from "./zip";

export const BROWSER_FULL = "browser-full";

interface Held {
    blobs: Blob[];
    size: number;
}

export function openMemoryTarget({ mediaBytes, signal }: TargetOptions, maxBytes = MAX_BROWSER_BYTES): ExportTarget {
    const held = createBudget(maxBytes, BROWSER_FULL);
    const media = createBudget(mediaBytes);
    const files = new Map<string, Held>();
    const loads = new Map<string, Promise<LoadedMedia>>();
    let loaded = 0;

    const find = (key: string): Held => {
        signal.throwIfAborted();
        const file = files.get(key);
        if (!file) throw new Error("This part of the export does not exist.");
        return file;
    };
    const add = (file: Held, block: Bytes) => {
        held.take(block.byteLength);
        file.blobs.push(new Blob([block]));
        file.size += block.byteLength;
    };
    const drop = (key: string) => {
        const file = files.get(key);
        if (file) held.giveBack(file.size);
        files.delete(key);
    };
    async function* read(key: string) {
        for (const blob of find(key).blobs) {
            signal.throwIfAborted();
            yield new Uint8Array(await blob.arrayBuffer());
        }
    }
    const download = async (url: string, maxBytes: number): Promise<LoadedMedia> => {
        const key = `media-${++loaded}`;
        const file: Held = { blobs: [], size: 0 };
        files.set(key, file);
        try {
            const output = createOutput(block => add(file, block));
            const { size, contentType } = await downloadInto(url, { budget: joinBudgets(media, createBudget(maxBytes)), signals: [signal] }, output.write);
            await output.close();
            return { key, size, contentType, picture: readPictureSize(new Uint8Array(await new Blob(file.blobs).slice(0, PICTURE_HEADER_BYTES).arrayBuffer())) };
        } catch (error) {
            drop(key);
            throw error;
        }
    };

    return {
        async create(key) {
            signal.throwIfAborted();
            if (files.has(key)) throw new Error("This part of the export exists already.");
            files.set(key, { blobs: [], size: 0 });
        },
        async write(key, block) {
            add(find(key), block);
        },
        close: async key => find(key).size,
        drop: async key => drop(key),
        read,
        load(url, maxBytes = Infinity) {
            const known = loads.get(url) ?? download(url, maxBytes);
            loads.set(url, known);
            known.catch(() => loads.delete(url));
            return known;
        },
        async pack(entries, target) {
            drop(target);
            const result: Held = { blobs: [], size: 0 };
            files.set(target, result);
            const output = createOutput(block => add(result, block));
            const zip = openZip(output.write, createTicker(signal));
            for (const { key, path, store } of entries) {
                await zip.add({ path, store, blocks: read(key) });
                if (target === PACKED) drop(key);
            }
            await zip.end();
            await output.close();
            return result.size;
        },
        async save(key, name, type) {
            saveFile(new File(find(key).blobs, name, { type }));
            return { state: "started", name };
        },
        async end() {
            for (const key of [...files.keys()]) drop(key);
            loads.clear();
        }
    };
}
