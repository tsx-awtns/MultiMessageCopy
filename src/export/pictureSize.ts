// Nexus Realm
// File: export/pictureSize.ts
// Purpose: Reads the dimensions of PNG, GIF, WebP, JPEG and AVIF from the first bytes, without decoding the picture.

import type { PictureSize } from "./limits";

interface Source {
    bytes: Uint8Array;
    view: DataView;
}

const letters = ({ bytes }: Source, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
const number24 = ({ bytes }: Source, at: number) => bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16;

function readPng(source: Source): PictureSize | null {
    const { view } = source;
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a || letters(source, 12, 4) !== "IHDR") return null;
    let animated = false;
    for (let at = 8; at + 8 <= view.byteLength; at += 12 + view.getUint32(at)) {
        const type = letters(source, at + 4, 4);
        if (type === "acTL") animated = true;
        if (type === "IDAT" || animated) break;
    }
    return { width: view.getUint32(16), height: view.getUint32(20), animated };
}

function readGif(source: Source): PictureSize | null {
    const { bytes, view } = source;
    if (!/^GIF8[79]a$/.test(letters(source, 0, 6))) return null;
    const size = { width: view.getUint16(6, true), height: view.getUint16(8, true), animated: true };
    let at = 13 + (bytes[10] & 0x80 ? 3 * 2 ** ((bytes[10] & 7) + 1) : 0);
    while (bytes[at] === 0x21) {
        at += 2;
        while (bytes[at]) at += bytes[at] + 1;
        at++;
    }
    if (bytes[at] !== 0x2c) return size;
    return {
        width: Math.max(size.width, view.getUint16(at + 1, true) + view.getUint16(at + 5, true)),
        height: Math.max(size.height, view.getUint16(at + 3, true) + view.getUint16(at + 7, true)),
        animated: true
    };
}

function readWebp(source: Source): PictureSize | null {
    const { bytes, view } = source;
    if (letters(source, 0, 4) !== "RIFF" || letters(source, 8, 4) !== "WEBP") return null;
    switch (letters(source, 12, 4)) {
        case "VP8X": return { width: number24(source, 24) + 1, height: number24(source, 27) + 1, animated: Boolean(bytes[20] & 2) };
        case "VP8L": {
            if (bytes[20] !== 0x2f) return null;
            const bits = view.getUint32(21, true);
            return { width: (bits & 0x3fff) + 1, height: (bits >>> 14 & 0x3fff) + 1, animated: false };
        }
        case "VP8 ": return number24(source, 23) === 0x2a019d ? { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, animated: false } : null;
        default: return null;
    }
}

function readJpeg({ bytes, view }: Source): PictureSize | null {
    if (view.getUint16(0) !== 0xffd8) return null;
    for (let at = 2; at + 9 <= bytes.length;) {
        if (bytes[at] !== 0xff) return null;
        const marker = bytes[at + 1];
        if (marker === 0xff) at++;
        else if (marker === 0x01 || marker >= 0xd0 && marker <= 0xd8) at += 2;
        else if (marker === 0xd9 || marker === 0xda) return null;
        else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5), animated: false };
        else {
            const length = view.getUint16(at + 2);
            if (length < 2) return null;
            at += 2 + length;
        }
    }
    return null;
}

function readAvif(source: Source): PictureSize | null {
    const { bytes, view } = source;
    if (letters(source, 4, 4) !== "ftyp") return null;
    let found: PictureSize | null = null;
    for (let at = bytes.indexOf(0x69); at >= 0 && at + 16 <= bytes.length; at = bytes.indexOf(0x69, at + 1)) {
        if (letters(source, at, 4) !== "ispe") continue;
        const size = { width: view.getUint32(at + 8), height: view.getUint32(at + 12), animated: letters(source, 8, 4) === "avis" };
        if (!found || size.width * size.height > found.width * found.height) found = size;
    }
    return found;
}

export function readPictureSize(bytes: Uint8Array): PictureSize | null {
    const source = { bytes, view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength) };
    try {
        const size = readPng(source) ?? readGif(source) ?? readWebp(source) ?? readJpeg(source) ?? readAvif(source);
        return size && size.width > 0 && size.height > 0 ? size : null;
    } catch {
        return null;
    }
}
