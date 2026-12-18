// Nexus Realm
// File: export/runner.ts
// Purpose: Runs one export from loading history to the finished file.

import { type LoadControl, loadHistory } from "../core/history";
import { dateToId, idToDate } from "../core/ids";
import { plural } from "../core/text";
import { Native } from "../nativeBridge";
import { describeChannel, getCurrentUserId, requestMessages, toChatMessage } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { createTicker, type ExportContext, type Part } from "./context";
import { buildDocument, exportBaseName } from "./document";
import { EXPORT_FORMATS } from "./formats";
import { downloadMedia, type MediaResult } from "./media";
import { buildZip, type ZipEntry } from "./zip";

export interface ExportRequest {
    channelId: string;
    messages?: ChatMessage[];
    from?: Date;
    to?: Date;
    limit?: number;
    formats: string[];
    media: boolean;
    speed: string;
}

export interface ExportProgress {
    stage: "history" | "media" | "format";
    text: string;
    detail: string;
    fraction: number;
    messages: number;
}

export interface ExportOutcome {
    file: File;
    messages: number;
    complete: boolean;
    warnings: string[];
}

const INTERVALS: Record<string, number> = { careful: 900, balanced: 300, fast: 120 };

async function fetchAsset(url: string, maxBytes: number): Promise<{ data: Uint8Array<ArrayBuffer>; contentType: string; }> {
    if (Native) {
        const result = await Native.fetchMedia(url, maxBytes);
        if (!result.ok) throw new Error(result.error);
        return { data: new Uint8Array(result.value.data), contentType: result.value.contentType };
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Status ${response.status}`);
    return { data: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get("content-type")?.split(";")[0] ?? "" };
}

async function loadMessages(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void) {
    if (request.messages) return { messages: request.messages, complete: true, error: undefined };
    const newest = Math.min(request.to?.getTime() ?? Date.now(), Date.now());
    const oldest = Math.max(request.from?.getTime() ?? 0, idToDate(request.channelId).getTime());
    let loaded = 0;
    let fraction = 0;
    const report = (detail: string) => onProgress({ stage: "history", text: "Loading messages", detail, fraction, messages: loaded });
    report("Starting");
    return loadHistory({
        before: request.to && dateToId(new Date(request.to.getTime() + 1)),
        after: request.from && dateToId(request.from),
        limit: request.limit,
        intervalMs: INTERVALS[request.speed] ?? INTERVALS.balanced,
        request: query => requestMessages(request.channelId, query),
        convert: raw => toChatMessage(raw, request.channelId),
        onPage(count, message) {
            loaded = count;
            const reached = new Date(message.timestamp);
            const byTime = newest > oldest ? (newest - reached.getTime()) / (newest - oldest) : 1;
            fraction = Math.min(0.99, Math.max(fraction, byTime, request.limit ? count / request.limit : 0));
            report(`Reached ${reached.toLocaleDateString()}`);
        },
        onWait: seconds => report(`Discord asked to slow down. Continuing in ${seconds} s`)
    }, control);
}

export async function runExport(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void): Promise<ExportOutcome> {
    const history = await loadMessages(request, control, onProgress);
    const { messages } = history;
    if (!messages.length) throw new Error(history.error ?? "There are no messages in this range.");

    const stopped = !history.complete && !history.error;
    const note = history.error ? `Loading stopped early: ${history.error}` : stopped ? "Stopped early by the user." : undefined;
    const doc = buildDocument({
        channel: describeChannel(request.channelId),
        currentUserId: getCurrentUserId(),
        messages,
        source: request.messages ? "selection" : "history",
        complete: history.complete,
        note,
        range: { from: request.from?.toISOString(), to: request.to?.toISOString(), limit: request.limit }
    });
    const warnings: string[] = note ? [`${note} The file contains everything loaded until then.`] : [];
    const tick = createTicker(control.signal);
    const report = (stage: "media" | "format", text: string, detail: string, fraction: number) =>
        onProgress({ stage, text, detail, fraction, messages: doc.messageCount });

    let media: MediaResult = { files: new Map(), failed: 0, skipped: 0 };
    if (request.media) {
        report("media", "Downloading media", "Starting", 0);
        media = await downloadMedia(doc, {
            maxBytes: settings.store.mediaLimitMb * 1024 ** 2,
            signal: control.signal,
            download: fetchAsset,
            onProgress: (done, total, bytes) => report("media", "Downloading media", `${done.toLocaleString()} of ${plural(total, "file")}, ${(bytes / 1024 ** 2).toFixed(1)} MB`, done / total)
        });
        if (media.failed) warnings.push(`${plural(media.failed, "media file")} could not be downloaded. Their links are still in the export.`);
        if (media.skipped) warnings.push(`${plural(media.skipped, "media file")} did not fit into the ${settings.store.mediaLimitMb} MB limit. You can raise it in the plugin settings.`);
    }

    const context: ExportContext = {
        dateFormat: settings.store.dateFormat,
        sqlDialect: settings.store.sqlDialect as ExportContext["sqlDialect"],
        media: media.files,
        tick
    };
    const baseName = exportBaseName(doc);
    const results: { id: string; parts: Part[]; }[] = [];
    const failures: string[] = [];
    for (const [index, id] of request.formats.entries()) {
        const format = EXPORT_FORMATS[id];
        report("format", `Creating ${format.label}`, `Format ${index + 1} of ${request.formats.length}`, index / request.formats.length);
        try {
            results.push({ id, parts: await format.run(doc, context) });
        } catch (error) {
            if (control.signal.aborted) throw error;
            failures.push(`${format.label} failed: ${error instanceof Error ? error.message : String(error)}`);
        }
        await tick();
    }
    if (!results.length) throw new Error(failures.join(" "));
    warnings.push(...failures);

    const outcome = { messages: doc.messageCount, complete: history.complete && !failures.length, warnings };
    const [first] = results;
    if (results.length === 1 && !media.files.size) {
        return { ...outcome, file: new File(first.parts, `${baseName}.${first.id}`, { type: EXPORT_FORMATS[first.id].mime }) };
    }
    report("format", "Packing ZIP", "Last step", 0.95);
    const entries: ZipEntry[] = [
        ...results.map(({ id, parts }) => ({ path: `${baseName}.${id}`, parts, store: ["pdf", "docx", "xlsx"].includes(id) })),
        ...[...media.files.values()].map(file => ({ path: file.path, parts: [file.data], store: true }))
    ];
    return { ...outcome, file: new File(await buildZip(entries, tick), `${baseName}.zip`, { type: "application/zip" }) };
}
