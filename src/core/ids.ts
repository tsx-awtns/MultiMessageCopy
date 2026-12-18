// Nexus Realm
// File: core/ids.ts
// Purpose: Snowflake comparison and conversion helpers.

const DISCORD_EPOCH = 1420070400000n;

export function compareIds(a: string, b: string): number {
    if (a.length !== b.length) return a.length - b.length;
    if (a === b) return 0;
    return a < b ? -1 : 1;
}

export function isSnowflake(value: unknown): value is string {
    return typeof value === "string" && /^\d{1,20}$/.test(value);
}

export function idToDate(id: string): Date {
    return isSnowflake(id) ? new Date(Number((BigInt(id) >> 22n) + DISCORD_EPOCH)) : new Date(0);
}

export function dateToId(date: Date): string {
    const offset = BigInt(date.getTime()) - DISCORD_EPOCH;
    return offset > 0n ? String(offset << 22n) : "0";
}

export function sortById<T extends { id: string; }>(messages: Iterable<T>): T[] {
    const unique = new Map<string, T>();
    for (const message of messages) unique.set(message.id, message);
    return [...unique.values()].sort((a, b) => compareIds(a.id, b.id));
}
