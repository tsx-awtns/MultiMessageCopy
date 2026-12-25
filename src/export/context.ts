// Nexus Realm
// File: export/context.ts
// Purpose: Cooperative scheduling and shared services for all export formats.

import { CancelledError } from "../core/history";
import type { ChatDocument } from "../types";
import type { Output } from "./output";
import type { Bytes, ExportTarget, LoadedMedia } from "./target";

export interface MediaFile extends LoadedMedia {
    path: string;
}

export interface Kept {
    key: string;
    blocks: AsyncIterable<Bytes>;
}

export interface ExportContext {
    dateFormat: string;
    sqlDialect: "sqlite" | "postgres" | "mysql";
    media: Map<string, MediaFile>;
    target: ExportTarget;
    tick(): Promise<void> | void;
    pause(): Promise<void> | void;
    canDraw(url: string, file: MediaFile): boolean;
    loadPictures(urls: string[]): Promise<string[]>;
    keep(data: Bytes): Promise<Kept>;
}

export type Exporter = (doc: ChatDocument, context: ExportContext, output: Output) => Promise<void>;

const SLICE_MS = 12;

function yieldToInterface(): Promise<void> {
    return new Promise(resolve => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
            port1.close();
            resolve();
        };
        port2.postMessage(null);
    });
}

export function createTicker(signal: AbortSignal): () => Promise<void> | void {
    let sliceStart = performance.now();
    return () => {
        if (signal.aborted) throw new CancelledError();
        if (performance.now() - sliceStart < SLICE_MS) return;
        return yieldToInterface().then(() => {
            if (signal.aborted) throw new CancelledError();
            sliceStart = performance.now();
        });
    };
}

export function xmlText(value: unknown): string {
    return String(value ?? "")
        .replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
