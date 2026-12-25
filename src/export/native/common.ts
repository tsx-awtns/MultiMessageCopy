// Nexus Realm
// File: export/native/common.ts
// Purpose: Small helpers shared by the desktop side of the plugin.

export type Result<T> = { ok: true; value: T; } | { ok: false; error: string; };

export const REQUEST: RequestInit = { redirect: "error", cache: "no-store" };
export const MEDIA_HOSTS = /^(cdn\.discordapp\.com|(media|images-ext-\d+)\.discordapp\.net)$/;

export async function guarded<T>(work: () => Promise<T>): Promise<Result<T>> {
    try {
        return { ok: true, value: await work() };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}

export function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function stopOn<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
    let stop: () => void;
    const stopped = new Promise<never>((_, reject) => {
        stop = () => reject(new Error("Cancelled"));
        if (signal.aborted) stop();
        else signal.addEventListener("abort", stop, { once: true });
    });
    return Promise.race([work, stopped]).finally(() => signal.removeEventListener("abort", stop));
}
