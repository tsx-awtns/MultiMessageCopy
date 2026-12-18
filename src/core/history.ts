// Nexus Realm
// File: core/history.ts
// Purpose: Adaptive, retrying and duplicate-free history loading.

import { PAGE_SIZE } from "../constants";
import { t } from "../i18n";
import type { ChatMessage } from "../types";
import { compareIds, sortById } from "./ids";

export class CancelledError extends Error {
    constructor() {
        super("Cancelled");
    }
}

export interface LoadControl {
    signal: AbortSignal;
    finishEarly?(): boolean;
}

export interface HistoryOptions {
    before?: string;
    after?: string;
    limit?: number;
    intervalMs: number;
    request(query: Record<string, string | number>): Promise<any[]>;
    convert(raw: any): ChatMessage;
    onPage?(count: number, oldest: ChatMessage): void;
    onWait?(seconds: number): void;
}

export interface HistoryResult {
    messages: ChatMessage[];
    complete: boolean;
    error?: string;
}

const MAX_RETRIES = 5;
const MAX_REPEATED_PAGES = 3;

export function wait(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(new CancelledError());
        const onAbort = () => {
            clearTimeout(timer);
            reject(new CancelledError());
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, ms);
        signal?.addEventListener("abort", onAbort, { once: true });
    });
}

function describeError(error: any): string {
    if (error?.status === 403) return t("accessDenied");
    if (error?.status === 404) return t("channelGone");
    if (error?.status) return t("statusError", { status: error.status });
    return error?.message ? String(error.message) : t("connectionFailed");
}

export async function loadHistory(options: HistoryOptions, control: LoadControl): Promise<HistoryResult> {
    const found = new Map<string, ChatMessage>();
    const limit = options.limit ?? Infinity;
    let cursor = options.before;
    let interval = options.intervalMs;
    let retries = 0;
    let repeatedPages = 0;

    const finish = (complete: boolean, error?: string): HistoryResult => {
        const sorted = sortById(found.values());
        return { messages: sorted.length > limit ? sorted.slice(-limit) : sorted, complete, error };
    };

    while (found.size < limit) {
        if (control.signal.aborted) throw new CancelledError();
        if (control.finishEarly?.()) return finish(false);
        const startedAt = performance.now();
        let page: any[];
        try {
            const query: Record<string, string | number> = { limit: PAGE_SIZE };
            if (cursor) query.before = cursor;
            page = await options.request(query);
            retries = 0;
        } catch (error: any) {
            const status = Number(error?.status ?? 0);
            const fatal = status >= 400 && status < 500 && status !== 429 && status !== 408;
            if (fatal || retries >= MAX_RETRIES) return finish(false, describeError(error));
            retries++;
            const retryAfter = Number(error?.body?.retry_after);
            const pause = status === 429 && retryAfter > 0 ? retryAfter * 1000 + 250 : Math.min(1000 * 2 ** retries, 20_000);
            if (status === 429) interval = Math.min(Math.max(interval * 2, 400), 2000);
            options.onWait?.(Math.ceil(pause / 1000));
            await wait(pause, control.signal);
            continue;
        }

        if (control.signal.aborted) throw new CancelledError();

        let oldest = cursor;
        let reachedStart = page.length < PAGE_SIZE;
        let oldestMessage: ChatMessage | undefined;
        for (const raw of page) {
            const id = String(raw.id);
            if (!oldest || compareIds(id, oldest) < 0) oldest = id;
            if (options.after && compareIds(id, options.after) < 0) {
                reachedStart = true;
                continue;
            }
            const message = options.convert(raw);
            found.set(id, message);
            if (!oldestMessage || compareIds(id, oldestMessage.id) < 0) oldestMessage = message;
        }
        if (oldestMessage) options.onPage?.(Math.min(found.size, limit), oldestMessage);
        if (reachedStart) return finish(true);
        if (oldest === cursor) {
            if (repeatedPages >= MAX_REPEATED_PAGES) return finish(false, t("loadFailed"));
            repeatedPages++;
            await wait(1000 * 2 ** repeatedPages, control.signal);
            continue;
        }
        repeatedPages = 0;
        cursor = oldest;
        if (found.size < limit) await wait(Math.max(0, interval - (performance.now() - startedAt)), control.signal);
    }
    return finish(true);
}
