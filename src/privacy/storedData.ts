// Nexus Realm
// File: privacy/storedData.ts
// Purpose: Finds and deletes only what MultiMessageCopy itself stored on this device.

import { countLastExports, forgetLastExports } from "../core/lastExport";
import type { PluginNative } from "../vencord";

const Native = IS_WEB ? undefined : VencordNative.pluginHelpers.MultiMessageCopy as PluginNative<typeof import("../../native")>;

export type StoredKind = "exports" | "logs" | "backups" | "temp";

export interface StoredAmount {
    kind: StoredKind;
    count: number;
    bytes?: number;
    folder?: string;
}

export interface StoredData {
    items: StoredAmount[];
    accent?: string;
}

export async function readStoredData(): Promise<StoredData> {
    const [exports, files] = await Promise.all([countLastExports().catch(() => undefined), Native?.readStoredFiles?.()]);
    return {
        items: [
            ...exports === undefined ? [] : [{ kind: "exports" as const, count: exports }],
            ...files?.ok ? files.value.items : []
        ],
        accent: files?.ok ? files.value.accent : undefined
    };
}

export async function deleteStoredData(kind: StoredKind): Promise<void> {
    if (kind === "exports") return forgetLastExports();
    const result = await Native!.deleteStoredFiles(kind);
    if (!result.ok) throw new Error(result.error);
}
