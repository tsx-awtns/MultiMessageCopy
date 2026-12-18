// Nexus Realm
// File: export/document.ts
// Purpose: Builds the export document and its safe file name.

import { sortById } from "../core/ids";
import { formatDate } from "../core/text";
import type { ChannelInfo, ChatDocument, ChatMessage, ChatParticipant } from "../types";

export function buildDocument(input: {
    channel: ChannelInfo;
    currentUserId?: string;
    messages: ChatMessage[];
    source: ChatDocument["source"];
    complete: boolean;
    anonymous?: boolean;
    note?: string;
    range?: ChatDocument["range"];
}): ChatDocument {
    const messages = sortById(input.messages);
    const participants = new Map<string, ChatParticipant>();
    for (const { author } of messages) {
        const known = participants.get(author.id);
        participants.set(author.id, { ...author, messageCount: (known?.messageCount ?? 0) + 1 });
    }
    return {
        exportVersion: 2,
        exportedAt: new Date().toISOString(),
        source: input.source,
        complete: input.complete,
        anonymous: input.anonymous || undefined,
        note: input.note,
        channel: input.channel,
        currentUserId: input.currentUserId,
        range: input.range ?? {},
        messageCount: messages.length,
        participants: [...participants.values()].sort((a, b) => b.messageCount - a.messageCount),
        messages
    };
}

export function safeFileName(value: string, fallback: string): string {
    const cleaned = value
        .normalize("NFC")
        .replace(/[\u0000-\u001f\u007f<>:"/\\|?*\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "-")
        .replace(/\s+/g, " ")
        .replace(/^[\s.-]+|[\s.-]+$/g, "");
    const short = [...cleaned].slice(0, 60).join("").trim();
    return !short || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(short) ? fallback : short;
}

export function exportBaseName(doc: ChatDocument): string {
    const name = safeFileName(doc.channel.name, doc.channel.id || "chat");
    return `Discord ${name} ${formatDate(doc.exportedAt, "YYYY-MM-DD HH-mm")}`;
}
