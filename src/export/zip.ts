// Nexus Realm
// File: export/zip.ts
// Purpose: Builds ZIP containers in small steps so Discord stays responsive.

import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";

import type { Part } from "./context";

export interface ZipEntry {
    path: string;
    parts: Part[];
    store?: boolean;
}

const CHUNK = 256 * 1024;

export async function buildZip(entries: ZipEntry[], tick: () => Promise<void> | void): Promise<Uint8Array<ArrayBuffer>[]> {
    const output: Uint8Array<ArrayBuffer>[] = [];
    let failure: Error | null = null;
    const zip = new Zip((error, chunk) => {
        if (error) failure = error;
        else output.push(chunk as Uint8Array<ArrayBuffer>);
    });
    for (const entry of entries) {
        const file = entry.store ? new ZipPassThrough(entry.path) : new ZipDeflate(entry.path, { level: 6 });
        zip.add(file);
        for (const part of entry.parts) {
            const bytes = typeof part === "string" ? strToU8(part) : part;
            for (let offset = 0; offset < bytes.length; offset += CHUNK) {
                file.push(bytes.subarray(offset, offset + CHUNK));
                await tick();
            }
        }
        file.push(new Uint8Array(0), true);
        if (failure) throw failure;
    }
    zip.end();
    if (failure) throw failure;
    return output;
}
