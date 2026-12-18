// Nexus Realm
// File: export/formats/text.ts
// Purpose: Plain text and Markdown exports.

import { type CopyOptions, describeForward, describePoll, describeReactions, messageText } from "../../core/copyFormats";
import { formatDate, toPlainText } from "../../core/text";
import { count, t } from "../../i18n";
import type { ChatBody, ChatDocument } from "../../types";
import type { ExportContext, Exporter, Part } from "../context";

const FULL_TEXT: CopyOptions = {
    format: "plain", template: "", separator: "\n\n", dateFormat: "", mediaFormat: "separate", timestamps: true, replies: true,
    attachments: true, embeds: true, stickers: true, reactions: true, mentionsAsText: true, authorIds: false, links: false
};

export function describeScope(doc: ChatDocument): string {
    const scope = doc.source === "selection" ? t("selectedMessages") : t(doc.complete ? "fullRange" : "partialExport");
    return [scope, doc.note].filter(Boolean).join(". ");
}

export function describeExport(doc: ChatDocument, dateFormat: string): string {
    return [`${t("messages")}: ${count(doc.messageCount)}`, t("exportedAt", { date: formatDate(doc.exportedAt, dateFormat) }), describeScope(doc)].join(" · ");
}

export const exportTxt: Exporter = async (doc, { tick, dateFormat }) => {
    const parts: Part[] = [[
        doc.channel.name,
        "=".repeat(Math.min(60, doc.channel.name.length)),
        ...doc.channel.id ? [`ID: ${doc.channel.id}`] : [],
        t("exportedAt", { date: formatDate(doc.exportedAt, dateFormat) }),
        `${t("messages")}: ${count(doc.messageCount)}`,
        describeScope(doc),
        `${t("people")}: ${doc.participants.map(p => `${p.displayName} (${p.messageCount})`).join(", ")}`,
        "", ""
    ].join("\n")];
    for (const message of doc.messages) {
        const edited = message.editedTimestamp ? ` (${t("edited")})` : "";
        parts.push(`[${formatDate(message.timestamp, dateFormat)}] ${message.author.displayName}${edited}:\n${messageText(message, FULL_TEXT)}\n\n`);
        await tick();
    }
    return parts;
};

const mdText = (value: string) => value.replace(/([\\[\]<])/g, "\\$1").replace(/\s+/g, " ");
const hardBreaks = (value: string) => value.split(/(```[^]*?```)/).map((part, i) => i % 2 ? part : part.replace(/\n(?=.)/g, "  \n")).join("");
const mdUrl = (url: string) => `<${url.replace(/[<>\s]/g, encodeURIComponent)}>`;

function markdownMedia(body: ChatBody, context: ExportContext): string[] {
    const local = (url: string) => {
        const file = context.media.get(url);
        return file ? file.path.split("/").map(encodeURIComponent).join("/") : url;
    };
    return [
        ...body.attachments.map(a => !a.url ? `*${t("file")}: ${mdText(a.filename)}*` : `${a.contentType?.startsWith("image/") ? "!" : ""}[${mdText(a.filename)}](${mdUrl(local(a.url))})`),
        ...body.embeds.map(e => e.url ? `[${mdText(e.title ?? e.provider ?? e.url)}](${mdUrl(e.url)})` : `> ${mdText(e.title ?? e.description ?? e.type)}`),
        ...body.stickers.map(s => s.url ? `![${mdText(s.name)}](${mdUrl(local(s.url))})` : `*${t("sticker")}: ${mdText(s.name)}*`)
    ];
}

const quote = (value: string) => value.split("\n").map(line => `> ${line}`).join("\n");

export const exportMarkdown: Exporter = async (doc, context) => {
    const bare: CopyOptions = { ...FULL_TEXT, attachments: false, embeds: false, stickers: false, reactions: false, replies: false };
    const parts: Part[] = [`# ${mdText(doc.channel.name)}\n\n${describeExport(doc, context.dateFormat)}\n`];
    let day = "";
    for (const message of doc.messages) {
        const messageDay = formatDate(message.timestamp, "YYYY-MM-DD");
        if (messageDay !== day) {
            day = messageDay;
            parts.push(`\n## ${day}\n`);
        }
        const { reply, forward } = message;
        const blocks = [`**${mdText(message.author.displayName)}** · ${formatDate(message.timestamp, "HH:mm")}${message.editedTimestamp ? ` · ${t("edited")}` : ""}`];
        if (reply) {
            blocks.push(quote(reply.state === "loaded"
                ? `↪ **${mdText(reply.author?.displayName ?? t("unknown"))}** ${mdText(reply.content ? toPlainText(reply.content, message.names).slice(0, 160) : t("media"))}`
                : `↪ ${t(reply.state === "deleted" ? "replyDeleted" : "replyMissing")}`));
        }
        const text = messageText({ ...message, forward: undefined, poll: undefined }, bare);
        if (text) blocks.push(message.system ? `*${text}*` : hardBreaks(text));
        blocks.push(...markdownMedia(message, context));
        if (forward) {
            const content = messageText({ ...message, ...forward, system: undefined, forward: undefined, poll: undefined, reply: undefined }, bare);
            blocks.push(quote([`*${mdText(describeForward(forward.source))}*`, content, ...markdownMedia(forward, context)].filter(Boolean).join("\n\n")));
        }
        const poll = describePoll(message);
        if (poll.length) blocks.push(poll.map(line => line.trim()).join("\n"));
        if (message.reactions.length) blocks.push(describeReactions(message));
        parts.push(`\n${blocks.join("\n\n")}\n`);
        await context.tick();
    }
    return parts;
};
