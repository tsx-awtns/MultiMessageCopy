// Nexus Realm
// File: core/text.ts
// Purpose: Date formatting, mention resolution and size formatting.

import type { MentionNames } from "../types";

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

export function formatDate(input: string | Date, pattern = "DD.MM.YYYY, HH:mm:ss"): string {
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) return String(input);
    const hours = date.getHours();
    const tokens: Record<string, () => string> = {
        YYYY: () => String(date.getFullYear()),
        YY: () => pad(date.getFullYear() % 100),
        MMMM: () => date.toLocaleDateString(undefined, { month: "long" }),
        MMM: () => date.toLocaleDateString(undefined, { month: "short" }),
        MM: () => pad(date.getMonth() + 1),
        M: () => String(date.getMonth() + 1),
        dddd: () => date.toLocaleDateString(undefined, { weekday: "long" }),
        ddd: () => date.toLocaleDateString(undefined, { weekday: "short" }),
        DD: () => pad(date.getDate()),
        D: () => String(date.getDate()),
        HH: () => pad(hours),
        H: () => String(hours),
        hh: () => pad(hours % 12 || 12),
        h: () => String(hours % 12 || 12),
        mm: () => pad(date.getMinutes()),
        m: () => String(date.getMinutes()),
        ss: () => pad(date.getSeconds()),
        s: () => String(date.getSeconds()),
        SSS: () => pad(date.getMilliseconds(), 3),
        A: () => hours < 12 ? "AM" : "PM",
        a: () => hours < 12 ? "am" : "pm"
    };
    return pattern.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|dddd|ddd|DD|D|HH|H|hh|h|mm|m|SSS|ss|s|A|a/g, (token, literal) => literal ?? tokens[token]());
}

export function toPlainText(content: string, names: MentionNames): string {
    return content
        .replace(/<@!?(\d+)>/g, (_, id) => `@${names.users[id] ?? id}`)
        .replace(/<#(\d+)>/g, (_, id) => `#${names.channels[id] ?? id}`)
        .replace(/<@&(\d+)>/g, (_, id) => `@${names.roles[id] ?? id}`)
        .replace(/<a?:(\w{1,32}):\d+>/g, ":$1:")
        .replace(/<t:(-?\d{1,13})(?::[a-zA-Z])?>/g, (_, unix) => formatDate(new Date(Number(unix) * 1000), "DD.MM.YYYY HH:mm"))
        .replace(/<\/([^:>]{1,100}):\d+>/g, "/$1");
}

export function formatSize(bytes: number): string {
    if (!(bytes > 0)) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const index = Math.min(Math.floor(Math.log2(bytes) / 10), units.length - 1);
    const value = bytes / 1024 ** index;
    return `${index === 0 ? value : value.toFixed(1)} ${units[index]}`;
}

export function formatDuration(seconds: number): string {
    const total = Math.max(0, Math.round(seconds));
    const hours = Math.floor(total / 3600);
    const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    return hours ? `${hours}:${rest}` : rest;
}

export function plural(count: number, word: string): string {
    return `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
}
