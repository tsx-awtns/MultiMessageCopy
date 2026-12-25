// Nexus Realm
// File: export/output.ts
// Purpose: Collects text and bytes into blocks of one size and waits until each block was taken over.

import { BLOCK_BYTES, TEXT_BLOCK_LENGTH } from "./limits";
import type { Bytes, ExportTarget } from "./target";

export type Part = string | Uint8Array;

export interface Output {
    write(part: Part): Promise<void> | void;
}

export interface ClosableOutput extends Output {
    close(): Promise<void>;
}

const encoder = new TextEncoder();

export function createOutput(send: (block: Bytes) => Promise<void> | void): ClosableOutput {
    let texts: string[] = [];
    let length = 0;
    let block = new Uint8Array(0);
    let filled = 0;

    const makeRoom = (bytes: number) => {
        const needed = Math.min(BLOCK_BYTES, filled + bytes);
        if (needed <= block.length) return;
        const larger = new Uint8Array(Math.min(BLOCK_BYTES, Math.max(needed, block.length * 2)));
        larger.set(block.subarray(0, filled));
        block = larger;
    };
    const put = async (data: Uint8Array) => {
        for (let offset = 0; offset < data.length;) {
            const part = data.subarray(offset, offset + BLOCK_BYTES - filled);
            makeRoom(part.length);
            block.set(part, filled);
            filled += part.length;
            offset += part.length;
            if (filled < BLOCK_BYTES) continue;
            const full = block;
            block = new Uint8Array(0);
            filled = 0;
            await send(full);
        }
    };
    const putTexts = () => {
        const text = texts.join("");
        texts = [];
        length = 0;
        return put(encoder.encode(text));
    };
    return {
        write(part) {
            if (typeof part !== "string") return texts.length ? putTexts().then(() => put(part)) : put(part);
            texts.push(part);
            length += part.length;
            if (length >= TEXT_BLOCK_LENGTH) return putTexts();
        },
        async close() {
            await putTexts();
            if (filled) await send(block.slice(0, filled));
            filled = 0;
        }
    };
}

export async function openStage(target: ExportTarget, key: string): Promise<ClosableOutput> {
    await target.create(key);
    const output = createOutput(block => target.write(key, block));
    return {
        write: output.write,
        async close() {
            await output.close();
            await target.close(key);
        }
    };
}

export async function storeBytes(target: ExportTarget, key: string, data: Uint8Array): Promise<void> {
    await target.drop(key);
    const stage = await openStage(target, key);
    await stage.write(data);
    await stage.close();
}
