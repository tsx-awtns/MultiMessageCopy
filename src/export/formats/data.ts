// Nexus Realm
// File: export/formats/data.ts
// Purpose: JSON, JSON Lines, CSV and XML exports.

import { describePoll, describeReactions, messageLink } from "../../core/copyFormats";
import { toPlainText } from "../../core/text";
import type { ChatBody, ChatMessage } from "../../types";
import { type Exporter, type Part, xmlText } from "../context";

export const exportJson: Exporter = async (doc, { tick }) => {
    const { messages, ...head } = doc;
    const parts: Part[] = [`${JSON.stringify(head, null, 2).slice(0, -2)},\n  "messages": [`];
    for (let i = 0; i < messages.length; i++) {
        parts.push(`${i ? "," : ""}\n    ${JSON.stringify(messages[i])}`);
        await tick();
    }
    parts.push("\n  ]\n}\n");
    return parts;
};

export const exportJsonLines: Exporter = async (doc, { tick }) => {
    const parts: Part[] = [];
    for (const message of doc.messages) {
        parts.push(`${JSON.stringify(message)}\n`);
        await tick();
    }
    return parts;
};

export const TABLE_COLUMNS = [
    "message_id", "timestamp", "edited", "author_id", "author", "username", "type", "content", "reply_to",
    "forwarded_from", "forwarded_content", "attachments", "embeds", "stickers", "reactions", "poll", "pinned", "link"
];

export function tableRow(message: ChatMessage): string[] {
    const { forward, reply, names } = message;
    const bodies: ChatBody[] = forward ? [message, forward] : [message];
    return [
        message.id,
        message.timestamp,
        message.editedTimestamp ?? "",
        message.author.id,
        message.author.displayName,
        message.author.username,
        message.system ? "system" : forward ? "forward" : reply ? "reply" : "message",
        message.system ?? toPlainText(message.content, names),
        reply?.messageId ?? "",
        forward ? [forward.source, forward.messageId].filter(Boolean).join(" ") || "unknown" : "",
        forward ? toPlainText(forward.content, names) : "",
        bodies.flatMap(b => b.attachments.map(a => a.url || a.filename)).join("\n"),
        bodies.flatMap(b => b.embeds.map(e => [e.title, e.url].filter(Boolean).join(" ") || e.description || e.type)).join("\n"),
        bodies.flatMap(b => b.stickers.map(s => s.name)).join("\n"),
        describeReactions(message),
        describePoll(message).join("\n"),
        message.pinned ? "yes" : "",
        messageLink(message)
    ];
}

function csvCell(value: string): string {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const exportCsv: Exporter = async (doc, { tick }) => {
    const parts: Part[] = [`\ufeff${TABLE_COLUMNS.join(",")}\r\n`];
    for (const message of doc.messages) {
        parts.push(`${tableRow(message).map(csvCell).join(",")}\r\n`);
        await tick();
    }
    return parts;
};

function toXml(tag: string, value: unknown): string {
    if (value == null) return "";
    if (Array.isArray(value)) return `<${tag}>${value.map(item => toXml("item", item)).join("")}</${tag}>`;
    if (typeof value === "object") {
        return `<${tag}>${Object.entries(value).map(([key, child]) => /^[A-Za-z_][\w.-]*$/.test(key)
            ? toXml(key, child)
            : `<entry key="${xmlText(key)}">${xmlText(child)}</entry>`).join("")}</${tag}>`;
    }
    return `<${tag}>${xmlText(value)}</${tag}>`;
}

export const exportXml: Exporter = async (doc, { tick }) => {
    const { messages, ...head } = doc;
    const parts: Part[] = [`<?xml version="1.0" encoding="UTF-8"?>\n<chat>\n${toXml("info", head)}\n<messages>\n`];
    for (const message of messages) {
        parts.push(`${toXml("message", message)}\n`);
        await tick();
    }
    parts.push("</messages>\n</chat>\n");
    return parts;
};
