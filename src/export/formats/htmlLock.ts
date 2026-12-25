// Nexus Realm
// File: export/formats/htmlLock.ts
// Purpose: Encrypts the content of HTML exports, so a changed file no longer opens. Until then it only keeps compressed blocks.

import { gzipSync, strToU8 } from "fflate";

import type { ExportContext } from "../context";
import type { Output } from "../output";

const BLOCK_LENGTH = 1024 * 1024;

function toBase64(bytes: Uint8Array): string {
    const pieces: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += 0x6000) pieces.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + 0x6000))));
    return pieces.join("");
}

export function createLock(shell: string) {
    const blocks: Uint8Array[] = [];
    let pending: string[] = [];
    let length = 0;
    const press = (text: string) => void blocks.push(gzipSync(strToU8(text)));
    const finishBlock = () => {
        press(pending.join(""));
        pending = [];
        length = 0;
    };
    press(shell);
    return {
        add(part: string) {
            pending.push(part);
            length += part.length;
            if (length >= BLOCK_LENGTH) finishBlock();
        },
        async write(output: Output, pause: ExportContext["pause"]) {
            if (pending.length) finishBlock();
            const secret = crypto.getRandomValues(new Uint8Array(32));
            const key = await crypto.subtle.importKey("raw", secret, "AES-GCM", false, ["encrypt"]);
            await output.write(`<script type="text/plain" id="key">${toBase64(secret)}</script>\n`);
            for (const [index, block] of blocks.entries()) {
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const additionalData = strToU8(`${index}/${blocks.length}`);
                const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, block as Uint8Array<ArrayBuffer>);
                blocks[index] = new Uint8Array(0);
                await output.write(`<script type="text/plain" class="block">${toBase64(iv)}${toBase64(new Uint8Array(data))}</script>\n`);
                await pause();
            }
        }
    };
}
