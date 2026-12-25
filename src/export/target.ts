// Nexus Realm
// File: export/target.ts
// Purpose: Where an export keeps its files until it is saved: on the disk in desktop apps, in Blobs in browsers.

import { Native } from "../nativeBridge";
import { openDesktopTarget } from "./desktopTarget";
import type { PictureSize } from "./limits";
import { openMemoryTarget } from "./memoryTarget";

export type Bytes = Uint8Array<ArrayBuffer>;

export interface LoadedMedia {
    key: string;
    size: number;
    contentType: string;
    picture: PictureSize | null;
}

export interface PackEntry {
    key: string;
    path: string;
    store: boolean;
}

export type PackKey = "result" | "docx";

export interface SaveResult {
    state: "saved" | "cancelled" | "started";
    name: string;
}

export interface DrawnImage {
    png: Bytes;
    width: number;
    height: number;
    tops: number[];
    cut: boolean;
}

export interface ExportTarget {
    create(key: string): Promise<void>;
    write(key: string, block: Bytes): Promise<void>;
    close(key: string): Promise<number>;
    drop(key: string): Promise<void>;
    read(key: string): AsyncIterable<Bytes>;
    load(url: string, maxBytes?: number): Promise<LoadedMedia>;
    pack(entries: PackEntry[], key: PackKey): Promise<number>;
    save(key: string, name: string, type: string): Promise<SaveResult>;
    end(): Promise<void>;
    print?(source: string, pictures: string[]): Promise<void>;
    draw?(html: string, pictures: string[], signal: AbortSignal): Promise<DrawnImage>;
}

export type ExportKind = "export" | "image";

export interface TargetOptions {
    kind: ExportKind;
    mediaBytes: number;
    signal: AbortSignal;
}

export function openTarget(options: TargetOptions): Promise<ExportTarget> {
    return Native ? openDesktopTarget(Native, options) : Promise.resolve(openMemoryTarget(options));
}
