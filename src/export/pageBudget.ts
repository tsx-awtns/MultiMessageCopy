// Nexus Realm
// File: export/pageBudget.ts
// Purpose: Decides how many messages fit on one image, so that the pictures shown together stay within one memory limit.

import { decodedBytes, MAX_PAGE_DECODED_BYTES, type PictureSize } from "./limits";

export interface PageChoice {
    pictures: string[];
    refused: string[];
    rows: number;
}

export function choosePictures(rows: string[][], usable: Set<string>, files: Map<string, { picture: PictureSize | null; }>, limit = MAX_PAGE_DECODED_BYTES): PageChoice {
    const pictures = new Set<string>();
    const refused: string[] = [];
    let used = 0;
    for (const [index, urls] of rows.entries()) {
        const added = [...new Set(urls)].filter(url => usable.has(url) && !pictures.has(url)).map(url => ({ url, bytes: decodedBytes(files.get(url)!.picture!) }));
        const needed = added.reduce((sum, { bytes }) => sum + bytes, 0);
        if (index && used + needed > limit) return { pictures: [...pictures], refused, rows: index };
        for (const { url, bytes } of added) {
            if (used + bytes > limit) refused.push(url);
            else {
                pictures.add(url);
                used += bytes;
            }
        }
    }
    return { pictures: [...pictures], refused, rows: rows.length };
}
