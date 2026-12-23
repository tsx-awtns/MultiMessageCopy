// Nexus Realm
// File: export/context.ts
// Purpose: Cooperative scheduling and shared services for all export formats.

import { CancelledError } from "../core/history";
import type { ChatDocument } from "../types";

export type Part = string | Uint8Array<ArrayBuffer>;

export interface MediaFile {
    path: string;
    data: Uint8Array<ArrayBuffer>;
    contentType: string;
}

export interface ExportContext {
    dateFormat: string;
    sqlDialect: "sqlite" | "postgres" | "mysql";
    media: Map<string, MediaFile>;
    tick(): Promise<void> | void;
    loadPictures(urls: string[]): Promise<[string, MediaFile][]>;
}

export type Exporter = (doc: ChatDocument, context: ExportContext) => Promise<Part[]>;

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
