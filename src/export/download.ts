// Nexus Realm
// File: export/download.ts
// Purpose: Reads downloads in small parts and stops as soon as the shared byte budget is used up, in browsers and in the desktop helper.

export const LIMIT_ERROR = "The file is larger than allowed.";

export interface Download {
    data: Uint8Array<ArrayBuffer>;
    contentType: string;
}

export interface ByteBudget {
    take(bytes: number): void;
    giveBack(bytes: number): void;
}

export interface DownloadOptions {
    budget: ByteBudget;
    init?: RequestInit;
    signals?: AbortSignal[];
    timeoutMs?: number;
}

export function createBudget(limit: number): ByteBudget {
    let used = 0;
    return {
        take(bytes) {
            if (bytes > limit - used) throw new Error(LIMIT_ERROR);
            used += bytes;
        },
        giveBack(bytes) {
            used -= bytes;
        }
    };
}

function announcedSize({ headers }: Response): number {
    const length = headers.get("content-length") ?? "";
    const encoding = headers.get("content-encoding") ?? "identity";
    return /^\d{1,15}$/.test(length) && encoding === "identity" ? Number(length) : 0;
}

async function readBody(response: Response, budget: ByteBudget): Promise<Uint8Array<ArrayBuffer>> {
    const reader = response.body?.getReader();
    if (!reader) throw new Error("The server sent no readable file.");
    let taken = 0;
    const take = (bytes: number) => {
        budget.take(bytes);
        taken += bytes;
    };
    try {
        take(announcedSize(response));
        const announced = new Uint8Array(taken);
        const more: Uint8Array[] = [];
        let filled = 0;
        let size = 0;
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
            const chunk = part.value;
            size += chunk.byteLength;
            if (size > taken) take(size - taken);
            if (!more.length && size <= announced.byteLength) {
                announced.set(chunk, filled);
                filled = size;
            } else more.push(chunk);
        }
        let data = announced;
        if (size !== announced.byteLength) {
            data = new Uint8Array(size);
            data.set(announced.subarray(0, filled));
            for (const chunk of more) {
                data.set(chunk, filled);
                filled += chunk.byteLength;
            }
        }
        budget.giveBack(taken - size);
        return data;
    } catch (error) {
        budget.giveBack(taken);
        reader.cancel().catch(() => { });
        throw error;
    }
}

export async function downloadLimited(url: string, { budget, init, signals = [], timeoutMs }: DownloadOptions): Promise<Download> {
    const stop = new AbortController();
    const abort = () => stop.abort();
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => stop.abort(new Error("The download took too long.")), timeoutMs);
    for (const signal of signals) {
        if (signal.aborted) abort();
        else signal.addEventListener("abort", abort, { once: true });
    }
    try {
        const response = await fetch(url, { ...init, signal: stop.signal });
        if (!response.ok) {
            response.body?.cancel().catch(() => { });
            throw new Error(`The server answered with status ${response.status}.`);
        }
        return { data: await readBody(response, budget), contentType: response.headers.get("content-type")?.split(";")[0].trim() ?? "" };
    } finally {
        clearTimeout(timer);
        for (const signal of signals) signal.removeEventListener("abort", abort);
    }
}
