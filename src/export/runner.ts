// Nexus Realm
// File: export/runner.ts
// Purpose: Runs one export from loading history to the finished file.

import { anonymizeInSteps, replaceFileUrls } from "../core/anonymize";
import { CancelledError, type HistoryResult, type LoadControl, loadHistory } from "../core/history";
import { dateToId, idToDate } from "../core/ids";
import { formatDate } from "../core/text";
import { count, errorText, t } from "../i18n";
import { describeChannel, getCurrentUserId, getKnownPeople, requestMessages, toChatMessage } from "../platform";
import settings from "../settings";
import type { ChatDocument, ChatMessage } from "../types";
import { createTicker, type ExportContext, type MediaFile } from "./context";
import { buildDocument, exportBaseName } from "./document";
import { EXPORT_FORMATS } from "./formats";
import { MAX_PICTURE_PIXELS, MIB, PACKED } from "./limits";
import { createMediaStore, listAssets } from "./media";
import { openStage, storeBytes } from "./output";
import { type ExportTarget, openTarget, type SaveResult } from "./target";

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
    stage: "history" | "prepare" | "media" | "format";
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
    name: string;
    size: number;
    messages: number;
    complete: boolean;
    warnings: string[];
    newestId?: string;
    save(): Promise<SaveResult>;
    close(): Promise<void>;
}

const UPDATE_MS = 100;
const INTERVALS: Record<string, number> = { careful: 900, balanced: 300, fast: 120 };

async function loadMessages(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void): Promise<HistoryResult> {
    if (request.messages) return { messages: request.messages, complete: true };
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

function limitUpdates(send: (progress: ExportProgress) => void): (progress: ExportProgress) => void {
    let shownAt = 0;
    let shown = "";
    return progress => {
        const now = performance.now();
        const title = `${progress.stage} ${progress.text}`;
        if (title === shown && now - shownAt < UPDATE_MS) return;
        shown = title;
        shownAt = now;
        send(progress);
    };
}

async function writeExport(request: ExportRequest, history: HistoryResult, target: ExportTarget, signal: AbortSignal, onProgress: (progress: ExportProgress) => void): Promise<ExportOutcome> {
    const update = limitUpdates(onProgress);
    let total = history.messages.length;
    const report = (stage: ExportProgress["stage"], text: string, detail: string, fraction: number) => update({ stage, text, detail, fraction, messages: total });
    const pause = createTicker(signal);
    report("prepare", t("preparingExport"), "", 0);

    const messages = request.hideNames
        ? await anonymizeInSteps(history.messages, request.hiddenWords ?? [], getKnownPeople(request.channelId, history.messages), pause)
        : history.messages;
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
    total = doc.messageCount;
    const warnings: string[] = note ? [`${note} ${t("partialFile")}`] : [];
    const cutOff = Boolean(request.afterId && request.limit && messages.length >= request.limit);
    if (cutOff) warnings.push(t("limitReached"));

    const store = createMediaStore({
        target,
        maxBytes: settings.store.mediaLimitMb * MIB,
        onProgress: (done, all, bytes) => report("media", t("downloadingMedia"), `${count(done)} / ${count(all)} · ${(bytes / MIB).toFixed(1)} MB`, done / all)
    });
    const assets = request.media ? listAssets(doc) : [];
    if (assets.length) {
        report("media", t("downloadingMedia"), "", 0);
        await store.load(assets, signal);
    }
    const media = new Map(store.files);
    const shared = request.hideNames ? withLocalFiles(doc, media) : { doc, media };
    const baseName = exportBaseName(doc);
    const results: { id: string; size: number; }[] = [];
    const failures: string[] = [];
    let kept = 0;
    for (const [index, id] of request.formats.entries()) {
        const format = EXPORT_FORMATS[id];
        let done = 0;
        const show = () => report("format", t("creatingFormat", { format: format.label }), `${index + 1} / ${request.formats.length}`, (index + Math.min(done / Math.max(1, total), 0.99)) / request.formats.length);
        const context: ExportContext = {
            dateFormat: settings.store.dateFormat,
            sqlDialect: settings.store.sqlDialect as ExportContext["sqlDialect"],
            media: id === "pdf" ? media : shared.media,
            target,
            pause,
            tick() {
                done++;
                show();
                return pause();
            },
            canDraw: store.canDraw,
            async loadPictures(urls) {
                const pictures = await store.loadPictures(urls, signal);
                show();
                return pictures;
            },
            async keep(data) {
                const key = `picture-${++kept}`;
                await storeBytes(target, key, data);
                return key;
            }
        };
        show();
        try {
            if (format.direct) await format.run(id === "pdf" ? doc : shared.doc, context, { write() { } });
            else {
                const stage = await openStage(target, id);
                await format.run(shared.doc, context, stage);
                await stage.close();
            }
            results.push({ id, size: await target.close(id) });
        } catch (error) {
            signal.throwIfAborted();
            await target.drop(id);
            failures.push(t("formatFailed", { format: format.label, error: errorText(error) }));
        }
        await pause();
    }
    if (!results.length) throw new Error(failures.join(" "));
    const { missing, refused } = store;
    if (missing.failed) warnings.push(t("mediaFailed", { count: count(missing.failed) }));
    if (missing.skipped) warnings.push(t("mediaSkipped", { count: count(missing.skipped), limit: settings.store.mediaLimitMb }));
    if (refused.size) warnings.push(t("picturesRefused", { count: count(refused.size), limit: MAX_PICTURE_PIXELS / 1_000_000 }));
    warnings.push(...failures);

    const outcome = {
        messages: doc.messageCount,
        complete: history.complete && !failures.length,
        warnings,
        newestId: request.messages || request.to || cutOff ? undefined : history.messages.at(-1)?.id,
        close: () => target.end()
    };
    const [first] = results;
    if (results.length === 1 && !media.size) {
        const name = `${baseName}.${first.id}`;
        return { ...outcome, name, size: first.size, save: () => target.save(first.id, name, EXPORT_FORMATS[first.id].mime) };
    }
    report("format", t("packing"), "", 0.99);
    const size = await target.pack([
        ...results.map(({ id }) => ({ key: id, path: `${baseName}.${id}`, store: ["pdf", "docx", "xlsx"].includes(id) })),
        ...[...media.values()].map(({ key, path }) => ({ key, path, store: true }))
    ], PACKED);
    const name = `${baseName}.zip`;
    return { ...outcome, name, size, save: () => target.save(PACKED, name, "application/zip") };
}

export async function runExport(request: ExportRequest, control: LoadControl, onProgress: (progress: ExportProgress) => void): Promise<ExportOutcome> {
    const { signal } = control;
    const history = await loadMessages(request, control, onProgress);
    if (!history.messages.length && request.afterId && history.complete) throw new NothingNewError();
    if (!history.messages.length) throw new Error(history.error ?? t("noMessages"));
    let target: ExportTarget | undefined;
    try {
        target = await openTarget({ kind: "export", mediaBytes: settings.store.mediaLimitMb * MIB, signal });
        const outcome = await writeExport(request, history, target, signal, onProgress);
        signal.throwIfAborted();
        return outcome;
    } catch (error) {
        await target?.end();
        if (signal.aborted) throw new CancelledError();
        throw error;
    }
}
