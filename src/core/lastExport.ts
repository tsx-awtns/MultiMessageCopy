// Nexus Realm
// File: core/lastExport.ts
// Purpose: Remembers on this device where the last complete export of each chat ended.

import { DataStore } from "../vencord";
import { compareIds } from "./ids";

const STORE_KEY = "MultiMessageCopy_lastExports";

export interface LastExport {
    messageId: string;
    at: number;
}

export async function readLastExport(channelId: string): Promise<LastExport | undefined> {
    try {
        return (await DataStore.get<Record<string, LastExport>>(STORE_KEY))?.[channelId];
    } catch {
        return undefined;
    }
}

export async function rememberExport(channelId: string, messageId: string) {
    await DataStore.update<Record<string, LastExport>>(STORE_KEY, (saved = {}) => {
        const known = saved[channelId];
        const newest = known && compareIds(known.messageId, messageId) > 0 ? known.messageId : messageId;
        return { ...saved, [channelId]: { messageId: newest, at: Date.now() } };
    });
}

export async function countLastExports(): Promise<number> {
    return Object.keys(await DataStore.get<Record<string, LastExport>>(STORE_KEY) ?? {}).length;
}

export async function forgetLastExports() {
    await DataStore.del(STORE_KEY);
}
