// Nexus Realm
// File: export/zip.ts
// Purpose: Builds ZIP containers in small steps, in the plugin and in the desktop helper, and passes every piece on at once.

import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";

import type { ClosableOutput, Part } from "./output";

export interface ZipSource {
    path: string;
    store?: boolean;
    blocks: AsyncIterable<Uint8Array> | Iterable<Part>;
}

const STEP = 64 * 1024;
const STORED_STEP = 256 * 1024;

export function openZip(write: (data: Uint8Array) => Promise<void> | void, tick: () => Promise<void> | void) {
    let failure: Error | null = null;
    let ready: Uint8Array[] = [];
    const zip = new Zip((error, data) => {
        if (error) failure = error;
        else ready.push(data);
    });
    const passOn = async () => {
        if (failure) throw failure;
        const pieces = ready;
        ready = [];
        for (const piece of pieces) await write(piece);
    };
    const open = (path: string, store = false): ClosableOutput => {
        const file = store ? new ZipPassThrough(path) : new ZipDeflate(path, { level: 6 });
        const step = store ? STORED_STEP : STEP;
        zip.add(file);
        return {
            async write(part) {
                const data = typeof part === "string" ? strToU8(part) : part;
                for (let offset = 0; offset < data.length; offset += step) {
                    file.push(data.subarray(offset, offset + step));
                    await passOn();
                    await tick();
                }
            },
            async close() {
                file.push(new Uint8Array(0), true);
                await passOn();
            }
        };
    };
    return {
        open,
        async add({ path, store, blocks }: ZipSource) {
            const file = open(path, store);
            for await (const block of blocks) await file.write(block);
            await file.close();
        },
        async end() {
            zip.end();
            await passOn();
        }
    };
}
