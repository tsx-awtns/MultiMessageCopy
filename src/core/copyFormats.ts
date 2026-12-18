// Nexus Realm
// File: core/copyFormats.ts
// Purpose: Turns messages into text for the clipboard and the text based exports.

import { t } from "../i18n";
import type { ChatBody, ChatMessage } from "../types";
import { formatDate, toPlainText } from "./text";

export const copyFormatNames = () => ({
    plain: t("plain"),
    discord: "Discord",
    whatsapp: "WhatsApp",
    markdown: "Markdown",
    compact: t("compact"),
    json: "JSON",
    custom: t("custom")
});

export type CopyFormat = keyof ReturnType<typeof copyFormatNames>;

export interface CopyOptions {
    format: CopyFormat;
    template: string;
    separator: string;
    dateFormat: string;
    mediaFormat: string;
    timestamps: boolean;
    replies: boolean;
    attachments: boolean;
    embeds: boolean;
    stickers: boolean;
    reactions: boolean;
    mentionsAsText: boolean;
    authorIds: boolean;
    links: boolean;
}

export function messageLink(message: ChatMessage): string {
    if (!message.channelId) return "";
    return `https://discord.com/channels/${message.guildId ?? "@me"}/${message.channelId}/${message.id}`;
}

function mediaLines(body: ChatBody, options: CopyOptions): string[] {
    const lines: string[] = [];
    if (options.attachments) lines.push(...body.attachments.map(a => a.url ? `${a.filename}: ${a.url}` : `[${t("file")}: ${a.filename}]`));
    if (options.embeds) {
        for (const embed of body.embeds) {
            const url = embed.url ?? embed.video?.url ?? embed.image?.url ?? embed.thumbnail?.url;
            const title = embed.title ?? embed.author ?? embed.provider;
            if (title && url) lines.push(`${title}: ${url}`);
            else if (url && !body.content.includes(url)) lines.push(`Embed: ${url}`);
            else if (!url && (title || embed.description)) lines.push(`Embed: ${title ?? embed.description}`);
        }
    }
    if (options.stickers) lines.push(...body.stickers.map(s => `[${t("sticker")}: ${s.name}]`));
    return lines;
}

export function describeForward(source?: string): string {
    return source ? t("forwardedFrom", { source }) : t("forwarded");
}

export function describePoll(message: ChatMessage): string[] {
    const { poll } = message;
    if (!poll) return [];
    return [`[${t("poll")}: ${poll.question}]`, ...poll.answers.map(a => `  - ${a.text}${a.votes == null ? "" : ` (${a.votes})`}`)];
}

export function describeReactions(message: ChatMessage): string {
    return message.reactions.map(r => `${r.emojiId ? `:${r.emoji}:` : r.emoji} ${r.count}`).join("  ");
}

export function messageText(message: ChatMessage, options: CopyOptions): string {
    const read = (content: string) => options.mentionsAsText ? toPlainText(content, message.names) : content;
    const lines: string[] = [];
    const media = mediaLines(message, options);

    if (options.replies && message.reply) {
        const { reply } = message;
        const quote = reply.content ? read(reply.content).replace(/\s+/g, " ").slice(0, 80) : reply.hasMedia ? `[${t("media")}]` : "";
        lines.push(reply.state === "loaded"
            ? `[${t("replyTo", { name: reply.author?.displayName ?? t("unknown") })}${quote ? `: ${quote}` : ""}]`
            : `[${t(reply.state === "deleted" ? "replyDeleted" : "replyMissing")}]`);
    }
    if (message.system ?? message.content) lines.push(message.system ?? read(message.content));
    if (message.forward) {
        lines.push(`[${describeForward(message.forward.source)}]`);
        if (message.forward.content) lines.push(read(message.forward.content));
        media.push(...mediaLines(message.forward, options));
    }

    const extra = describePoll(message);
    if (options.reactions && message.reactions.length) extra.push(`[${t("reactions")}: ${describeReactions(message)}]`);
    if (media.length) {
        if (options.mediaFormat === "inline") return [[lines.join("\n"), ...media].filter(Boolean).join(" | "), ...extra].join("\n");
        if (options.mediaFormat === "end") extra.push(`${t("media")}: ${media.join(" | ")}`);
        else extra.unshift(...media.map(line => lines.length ? `    ${line}` : line));
    }
    return [...lines, ...extra].join("\n");
}

function toJson(message: ChatMessage, options: CopyOptions) {
    const { forward, reply } = message;
    const read = (content: string) => options.mentionsAsText ? toPlainText(content, message.names) : content;
    const attachments = [...message.attachments, ...forward?.attachments ?? []];
    const embeds = [...message.embeds, ...forward?.embeds ?? []];
    const stickers = [...message.stickers, ...forward?.stickers ?? []];
    return {
        id: message.id,
        author: message.author.displayName,
        author_id: options.authorIds ? message.author.id : undefined,
        timestamp: options.timestamps ? message.timestamp : undefined,
        edited: message.editedTimestamp,
        content: message.system ?? read(message.content),
        reply_to: options.replies && reply ? { message_id: reply.messageId, author: reply.author?.displayName, content: reply.content && read(reply.content) } : undefined,
        forwarded: forward ? { channel_id: forward.channelId, message_id: forward.messageId, source: forward.source, content: read(forward.content) } : undefined,
        attachments: options.attachments && attachments.length ? attachments.map(a => ({ filename: a.filename, url: a.url || undefined, size: a.size })) : undefined,
        embeds: options.embeds && embeds.length ? embeds : undefined,
        stickers: options.stickers && stickers.length ? stickers.map(s => s.name) : undefined,
        reactions: options.reactions && message.reactions.length ? message.reactions : undefined,
        poll: message.poll,
        link: options.links && messageLink(message) || undefined
    };
}

function formatOne(message: ChatMessage, options: CopyOptions): string {
    const { author } = message;
    const text = messageText(message, options);
    const name = author.displayName + (options.authorIds ? ` (${author.id})` : "");
    const url = options.links && messageLink(message);
    const link = url ? `\n${url}` : "";
    const stamp = (pattern: string) => options.timestamps ? `[${formatDate(message.timestamp, pattern)}] ` : "";
    const dash = options.timestamps ? ` — ${formatDate(message.timestamp, "DD.MM.YYYY HH:mm")}` : "";

    switch (options.format) {
        case "discord": return `${name}${dash}\n${text}${link}`;
        case "markdown": return `**${name}**${dash}\n${text}${link}`;
        case "whatsapp": return `${stamp("DD.MM.YYYY, HH:mm:ss")}${name}: ${text}${link}`;
        case "compact": return `${name}: ${text}${link}`;
        case "custom": {
            const values: Record<string, string> = {
                author: name,
                username: author.username,
                id: message.id,
                date: formatDate(message.timestamp, options.dateFormat),
                content: text,
                link: messageLink(message),
                channel: message.channelId
            };
            return options.template.replace(/\{(\w+)\}/g, (whole, key) => Object.hasOwn(values, key) ? values[key] : whole);
        }
        default: return `${stamp(options.dateFormat)}${name}: ${text}${link}`;
    }
}

export function formatMessages(messages: ChatMessage[], options: CopyOptions): string {
    if (options.format === "json") return JSON.stringify(messages.map(message => toJson(message, options)), null, 2);
    return messages.map(message => formatOne(message, options)).join(options.separator);
}
