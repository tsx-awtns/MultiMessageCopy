// Nexus Realm
// File: export/formats/htmlLock.ts
// Purpose: Encrypts the content of HTML exports, so a changed file no longer opens.

import { gzipSync, strToU8 } from "fflate";

import type { ExportContext, Part } from "../context";

const BLOCK_LENGTH = 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
    const pieces: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += 0x6000) pieces.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 0x6000))));
    return pieces.join("");
}

function joinBlocks(parts: string[]): string[] {
    const blocks: string[] = [];
    let pending: string[] = [];
    let length = 0;
    for (const part of parts) {
        pending.push(part);
        length += part.length;
        if (length < BLOCK_LENGTH) continue;
        blocks.push(pending.join(""));
        pending = [];
        length = 0;
    }
    if (pending.length) blocks.push(pending.join(""));
    return blocks;
}

export async function lockHtml(shell: string, messages: string[], tick: ExportContext["tick"]): Promise<Part[]> {
    const secret = crypto.getRandomValues(new Uint8Array(32));
    const key = await crypto.subtle.importKey("raw", secret, "AES-GCM", false, ["encrypt"]);
    const blocks = [shell, ...joinBlocks(messages)];
    const output: Part[] = [`<script type="text/plain" id="key">${toBase64(secret)}</script>\n`];
    for (const [index, block] of blocks.entries()) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const additionalData = strToU8(`${index}/${blocks.length}`);
        const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, gzipSync(strToU8(block)) as Uint8Array<ArrayBuffer>);
        output.push(`<script type="text/plain" class="block">${toBase64(iv)}${toBase64(new Uint8Array(data))}</script>\n`);
        await tick();
    }
    return output;
}
