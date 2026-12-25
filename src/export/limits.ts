// Nexus Realm
// File: export/limits.ts
// Purpose: All size limits of the export in one place. The reasons are in the README under "Export limits".

export const PACKED = "result" as const;

export const MIB = 1024 ** 2;
export const BLOCK_BYTES = MIB;
export const TEXT_BLOCK_LENGTH = 256 * 1024;
export const PARALLEL_DOWNLOADS = 5;
export const MAX_SESSION_BYTES = 8 * 1024 * MIB;
export const MAX_BROWSER_BYTES = 1536 * MIB;
export const FREE_SPACE_RESERVE = 64 * MIB;

export const PICTURE_HEADER_BYTES = MIB;
export const MAX_PICTURE_BYTES = 64 * MIB;
export const MAX_PICTURE_SIDE = 16_384;
export const MAX_PICTURE_PIXELS = 25_000_000;
export const MAX_PAGE_DECODED_BYTES = 512 * MIB;
const BYTES_PER_PIXEL = 4;

export interface PictureSize {
    width: number;
    height: number;
    animated: boolean;
}

export function decodedBytes({ width, height, animated }: PictureSize): number {
    return width * height * BYTES_PER_PIXEL * (animated ? 2 : 1);
}

export function isDrawable(file: { size: number; picture: PictureSize | null; }): file is { size: number; picture: PictureSize; } {
    const { size, picture } = file;
    return picture !== null && size <= MAX_PICTURE_BYTES && Math.max(picture.width, picture.height) <= MAX_PICTURE_SIDE && picture.width * picture.height <= MAX_PICTURE_PIXELS;
}
