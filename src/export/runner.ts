// Nexus Realm
// File: export/runner.ts
// Purpose: Runs one export from loading history to the finished file.

import { anonymizeMessages, replaceFileUrls } from "../core/anonymize";
import { type LoadControl, loadHistory } from "../core/history";
import { dateToId, idToDate } from "../core/ids";
import { formatDate } from "../core/text";
import { count, errorText, t } from "../i18n";
import { Native } from "../nativeBridge";
import { describeChannel, getCurrentUserId, getKnownPeople, requestMessages, toChatMessage } from "../platform";
import settings from "../settings";
import type { ChatDocument, ChatMessage } from "../types";
import { createTicker, type ExportContext, type MediaFile, type Part } from "./context";
import { buildDocument, exportBaseName } from "./document";
import { createBudget, type Download, downloadLimited } from "./download";
import { EXPORT_FORMATS } from "./formats";
import { type Asset, downloadMedia, isDiscordMedia, listAssets, type MediaResult } from "./media";
import { buildZip, type ZipEntry } from "./zip";

export interface ExportRequest {
    channelId: string;
    messages?: ChatMessage[];
    from?: Date;
    to?: Date;
    afterId?: string;
    limit?: number;
    hideNames?: boolean;
    hiddenWords?: string[];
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

export class NothingNewError extends Error {
    constructor() {
        super(t("nothingNewText"));
    }
}

export interface ExportOutcome {
    file: File;
    messages: number;
    complete: boolean;
    warnings: string[];
    newestId?: string;
}

const INTERVALS: Record<string, number> = { careful: 900, balanced: 300, fast: 120 };

async function withDownloads<T>(maxBytes: number, signal: AbortSignal, work: (download: (url: string) => Promise<Download>) => Promise<T>): Promise<T> {
    if (!Native) {
        const budget = createBudget(maxBytes);
        return work(url => downloadLimited(url, { budget, signals: [signal] }));
    }
    const native = Native;
    const jobId = crypto.randomUUID();
    const end = () => void native.endMedia(jobId);
    signal.addEventListener("abort", end, { once: true });
    try {
        return await work(async url => {
            const result = await native.fetchMedia(url, maxBytes, jobId);
            if (!result.ok) throw new Error(result.error);
            return result.value;
        });
    } finally {
        signal.removeEventListener("abort", end);
        end();
    }
}

async function loadMessages(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void) {
    if (request.messages) return { messages: request.messages, complete: true, error: undefined };
    const newest = Math.min(request.to?.getTime() ?? Date.now(), Date.now());
    const oldest = Math.max(request.from?.getTime() ?? 0, request.afterId ? idToDate(request.afterId).getTime() : 0, idToDate(request.channelId).getTime());
    let loaded = 0;
    let fraction = 0;
    const report = (detail: string) => onProgress({ stage: "history", text: t("loading"), detail, fraction, messages: loaded });
    report("");
    return loadHistory({
        before: request.to && dateToId(new Date(request.to.getTime() + 1)),
        after: request.afterId ? String(BigInt(request.afterId) + 1n) : request.from && dateToId(request.from),
        limit: request.limit,
        intervalMs: INTERVALS[request.speed] ?? INTERVALS.balanced,
        request: query => requestMessages(request.channelId, query),
        convert: raw => toChatMessage(raw, request.channelId),
        onPage(total, message) {
            loaded = total;
            const reached = new Date(message.timestamp);
            const byTime = newest > oldest ? (newest - reached.getTime()) / (newest - oldest) : 1;
            fraction = Math.min(0.99, Math.max(fraction, byTime, request.limit ? total / request.limit : 0));
            report(t("reached", { date: formatDate(reached, "DD.MM.YYYY") }));
        },
        onWait: seconds => report(t("slowDown", { seconds }))
    }, control);
}

function withLocalFiles(doc: ChatDocument, files: Map<string, MediaFile>) {
    const media = new Map(files);
    for (const file of files.values()) media.set(file.path, file);
    return { doc: { ...doc, messages: replaceFileUrls(doc.messages, url => files.get(url)?.path ?? "") }, media };
}

export async function runExport(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void): Promise<ExportOutcome> {
    const history = await loadMessages(request, control, onProgress);
    if (!history.messages.length && request.afterId && history.complete) throw new NothingNewError();
    const messages = request.hideNames ? anonymizeMessages(history.messages, request.hiddenWords, getKnownPeople(request.channelId, history.messages)) : history.messages;
    if (!messages.length) throw new Error(history.error ?? t("noMessages"));

    const channel = describeChannel(request.channelId);
    const stopped = !history.complete && !history.error;
    const note = history.error ? `${t("stoppedByUser")} ${history.error}` : stopped ? t("stoppedByUser") : undefined;
    const doc = buildDocument({
        channel: request.hideNames ? { id: "", name: "Chat", type: channel.type, recipientNames: [] } : channel,
        currentUserId: request.hideNames ? undefined : getCurrentUserId(),
        anonymous: request.hideNames,
        messages,
        source: request.messages ? "selection" : "history",
        complete: history.complete,
        note,
        range: { from: request.from?.toISOString(), to: request.to?.toISOString(), limit: request.limit }
    });
    const warnings: string[] = note ? [`${note} ${t("partialFile")}`] : [];
    const cutOff = Boolean(request.afterId && request.limit && messages.length >= request.limit);
    if (cutOff) warnings.push(t("limitReached"));
    const tick = createTicker(control.signal);
    const report = (stage: "media" | "format", text: string, detail: string, fraction: number) =>
        onProgress({ stage, text, detail, fraction, messages: doc.messageCount });

    const maxBytes = settings.store.mediaLimitMb * 1024 ** 2;
    const missing = { failed: 0, skipped: 0 };
    let loadedBytes = 0;
    let announce = () => { };
    const load = async (assets: Asset[]): Promise<MediaResult> => {
        report("media", t("downloadingMedia"), "", 0);
        const remaining = maxBytes - loadedBytes;
        const result = await withDownloads(remaining, control.signal, download => downloadMedia(assets, {
            maxBytes: remaining,
            signal: control.signal,
            download,
            onProgress: (done, total, bytes) => report("media", t("downloadingMedia"), `${count(done)} / ${count(total)} · ${(bytes / 1024 ** 2).toFixed(1)} MB`, done / total)
        }));
        for (const { data } of result.files.values()) loadedBytes += data.byteLength;
        missing.failed += result.failed;
        missing.skipped += result.skipped;
        return result;
    };
    const assets = request.media ? listAssets(doc) : [];
    const media = assets.length ? (await load(assets)).files : new Map<string, MediaFile>();
    const loadPictures = async (urls: string[]) => {
        const tried = new Set(assets.map(({ url }) => url));
        const wanted = urls.filter(url => !tried.has(url) && isDiscordMedia(url)).map(url => ({ url, path: "", size: 0 }));
        const more = wanted.length ? (await load(wanted)).files : new Map<string, MediaFile>();
        announce();
        return urls.flatMap(url => {
            const file = media.get(url) ?? more.get(url);
            return file ? [[url, file] as [string, MediaFile]] : [];
        });
    };

    const context: ExportContext = {
        dateFormat: settings.store.dateFormat,
        sqlDialect: settings.store.sqlDialect as ExportContext["sqlDialect"],
        media,
        tick,
        loadPictures
    };
    const shared = request.hideNames ? withLocalFiles(doc, media) : { doc, media };
    const baseName = exportBaseName(doc);
    const results: { id: string; parts: Part[]; }[] = [];
    const failures: string[] = [];
    for (const [index, id] of request.formats.entries()) {
        const format = EXPORT_FORMATS[id];
        announce = () => report("format", t("creatingFormat", { format: format.label }), `${index + 1} / ${request.formats.length}`, index / request.formats.length);
        announce();
        try {
            results.push({ id, parts: await (id === "pdf" ? format.run(doc, context) : format.run(shared.doc, { ...context, media: shared.media })) });
        } catch (error) {
            if (control.signal.aborted) throw error;
            failures.push(t("formatFailed", { format: format.label, error: errorText(error) }));
        }
        await tick();
    }
    if (!results.length) throw new Error(failures.join(" "));
    if (missing.failed) warnings.push(t("mediaFailed", { count: count(missing.failed) }));
    if (missing.skipped) warnings.push(t("mediaSkipped", { count: count(missing.skipped), limit: settings.store.mediaLimitMb }));
    warnings.push(...failures);

    const outcome = { messages: doc.messageCount, complete: history.complete && !failures.length, warnings, newestId: request.messages || request.to || cutOff ? undefined : history.messages.at(-1)?.id };
    const [first] = results;
    if (results.length === 1 && !media.size) {
        return { ...outcome, file: new File(first.parts, `${baseName}.${first.id}`, { type: EXPORT_FORMATS[first.id].mime }) };
    }
    report("format", t("packing"), "", 0.95);
    const entries: ZipEntry[] = [
        ...results.map(({ id, parts }) => ({ path: `${baseName}.${id}`, parts, store: ["pdf", "docx", "xlsx"].includes(id) })),
        ...[...media.values()].map(file => ({ path: file.path, parts: [file.data], store: true }))
    ];
    return { ...outcome, file: new File(await buildZip(entries, tick), `${baseName}.zip`, { type: "application/zip" }) };
}
