// Nexus Realm
// File: export/formats/html.ts
// Purpose: Searchable HTML transcript and the print layout used for PDF.

import { formatDate, formatDuration, formatSize, plural, toPlainText } from "../../core/text";
import type { ChatAttachment, ChatAuthor, ChatBody, ChatDocument, ChatEmbed, ChatMessage } from "../../types";
import { type ExportContext, type Exporter, type Part, xmlText } from "../context";
import { emojiUrl, isDiscordMedia } from "../media";
import { HTML_SCRIPT, HTML_STYLE, PRINT_STYLE } from "./htmlAssets";
import { link, toHtml } from "./markup";
import { describeScope } from "./text";

const GROUP_WINDOW_MS = 7 * 60_000;
const MEDIA_SOURCES = "'self' https://cdn.discordapp.com https://*.discordapp.net file: data:";
const FILTERS = { image: "Images", video: "Video and audio", file: "Files", link: "Links", reply: "Replies", forward: "Forwards", sticker: "Stickers", pinned: "Pinned" };

interface View {
    print: boolean;
    loading: string;
    known: Set<string>;
    asset(url: string): string;
}

async function scriptHash(): Promise<string> {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(HTML_SCRIPT)));
    return btoa(String.fromCharCode(...digest));
}

const sizeAttributes = (width?: number, height?: number) => width && height ? ` width="${Number(width)}" height="${Number(height)}"` : "";

const markupFor = (view: View, message: ChatMessage) => ({
    names: message.names,
    emoji: (id: string, animated: boolean) => view.asset(emojiUrl(id, animated))
});

function image(view: View, url: string, alt: string, width?: number, height?: number, spoiler = false): string {
    const source = xmlText(view.asset(url));
    return `<a class="shot${spoiler ? " hide" : ""}" href="${source}" target="_blank" rel="noopener noreferrer"><img src="${source}" alt="${xmlText(alt)}" loading="${view.loading}"${sizeAttributes(width, height)}></a>`;
}

function avatar(view: View, author: ChatAuthor): string {
    const initial = xmlText([...author.displayName][0] ?? "?");
    const img = author.avatarUrl ? `<img src="${xmlText(view.asset(author.avatarUrl))}" alt="" loading="${view.loading}">` : "";
    return `<span class="avatar" aria-hidden="true">${initial}${img}</span>`;
}

function attachment(view: View, file: ChatAttachment): string {
    const type = file.contentType ?? "";
    const source = xmlText(view.asset(file.url));
    if (type.startsWith("image/")) return image(view, file.url, file.description ?? file.filename, file.width, file.height, file.spoiler);
    if (!view.print && type.startsWith("video/")) return `<video controls preload="none" src="${source}"${sizeAttributes(file.width, file.height)}></video>`;
    if (!view.print && type.startsWith("audio/")) return `<audio controls preload="none" src="${source}"></audio>`;
    const details = [formatSize(file.size), file.duration ? formatDuration(file.duration) : ""].filter(Boolean).join(", ");
    return `<span class="file"><a href="${source}" target="_blank" rel="noopener noreferrer">${xmlText(file.filename)}</a><small>${xmlText(details)}</small></span>`;
}

function embed(view: View, item: ChatEmbed, message: ChatMessage): string {
    const markup = markupFor(view, message);
    const picture = item.image ?? item.thumbnail;
    const pictureUrl = picture && [picture.proxyUrl, picture.url].find(url => url && isDiscordMedia(url));
    const shot = picture && pictureUrl ? image(view, pictureUrl, item.title ?? "Preview", picture.width, picture.height) : "";
    if (shot && !item.title && !item.description && !item.fields.length) return `<div class="media">${shot}</div>`;

    const color = item.color && /^#[0-9a-f]{6}$/i.test(item.color) ? `<span class="bullet" style="background:${item.color}"></span>` : "";
    const provider = [item.provider, item.author].filter(Boolean).join(" · ");
    const footer = [item.footer, item.timestamp && formatDate(item.timestamp, "DD.MM.YYYY HH:mm")].filter(Boolean).join(" · ");
    const title = item.title
        ? `<strong>${item.url ? link(item.url, xmlText(item.title)) : xmlText(item.title)}</strong>`
        : item.url ? link(item.url, xmlText(item.url)) : "";
    const fields = item.fields.map(f => `<div><strong>${xmlText(toPlainText(f.name, message.names))}</strong><div class="text">${toHtml(f.value, markup)}</div></div>`).join("");
    return [
        '<div class="embed">',
        provider || color ? `<small>${color}${xmlText(provider)}</small>` : "",
        title,
        item.description ? `<div class="text">${toHtml(item.description, markup)}</div>` : "",
        fields ? `<div class="fields">${fields}</div>` : "",
        shot,
        footer ? `<small>${xmlText(footer)}</small>` : "",
        "</div>"
    ].join("");
}

function renderBody(view: View, body: ChatBody, message: ChatMessage): string {
    const text = body.content ? `<div class="text">${toHtml(body.content, markupFor(view, message))}</div>` : "";
    const files = body.attachments.length ? `<div class="media">${body.attachments.map(file => attachment(view, file)).join("")}</div>` : "";
    const stickers = body.stickers.map(s => s.url
        ? `<img class="sticker" src="${xmlText(view.asset(s.url))}" alt="Sticker: ${xmlText(s.name)}" title="${xmlText(s.name)}" loading="${view.loading}">`
        : `<span class="tag">Sticker: ${xmlText(s.name)}</span>`).join("");
    return text + files + body.embeds.map(item => embed(view, item, message)).join("") + stickers;
}

function replyLine(view: View, message: ChatMessage): string {
    const { reply } = message;
    if (!reply) return "";
    if (reply.state !== "loaded") return `<span class="reply">↪ Original message ${reply.state === "deleted" ? "was deleted" : "is not available"}</span>`;
    const preview = reply.content ? toPlainText(reply.content, message.names).replace(/\s+/g, " ").slice(0, 180) : reply.hasMedia ? "Media" : "";
    const label = `↪ <b>${xmlText(reply.author?.displayName ?? "Unknown")}</b> ${xmlText(preview)}`;
    return reply.messageId && view.known.has(reply.messageId) ? `<a class="reply" href="#m${reply.messageId}">${label}</a>` : `<span class="reply">${label}</span>`;
}

function kinds(message: ChatMessage): string {
    const bodies: ChatBody[] = message.forward ? [message, message.forward] : [message];
    const types = bodies.flatMap(b => b.attachments.map(a => a.contentType ?? ""));
    return [
        types.some(t => t.startsWith("image/")) && "image",
        types.some(t => /^(video|audio)\//.test(t)) && "video",
        types.some(t => !/^(image|video|audio)\//.test(t)) && "file",
        bodies.some(b => /https?:\/\//.test(b.content)) && "link",
        message.reply && "reply",
        message.forward && "forward",
        bodies.some(b => b.stickers.length) && "sticker",
        message.pinned && "pinned"
    ].filter(Boolean).join(" ");
}

function head(message: ChatMessage): string {
    const { author, timestamp } = message;
    const tags = [author.bot && "Bot", message.editedTimestamp && "edited", message.pinned && "pinned"].filter(Boolean);
    const title = formatDate(timestamp, "dddd, DD.MM.YYYY HH:mm:ss");
    return `<div class="head"><b>${xmlText(author.displayName)}</b><time datetime="${xmlText(timestamp)}" title="${xmlText(title)}">${formatDate(timestamp, "HH:mm")}</time>${tags.map(tag => `<span class="tag">${tag}</span>`).join("")}</div>`;
}

function forwarded(view: View, message: ChatMessage): string {
    const { forward } = message;
    if (!forward) return "";
    const origin = [`Forwarded${forward.source ? ` from ${forward.source}` : ""}`, forward.timestamp && formatDate(forward.timestamp, "DD.MM.YYYY HH:mm")].filter(Boolean).join(", ");
    return `<div class="forward"><small>${xmlText(origin)}</small>${renderBody(view, forward, message)}</div>`;
}

function poll({ poll: item }: ChatMessage): string {
    if (!item) return "";
    const answers = item.answers.map(a => `<li>${xmlText(a.text)}${a.votes == null ? "" : `, ${plural(a.votes, "vote")}`}</li>`).join("");
    return `<div class="poll"><strong>${xmlText(item.question)}</strong><ul>${answers}</ul></div>`;
}

function reactions(view: View, message: ChatMessage): string {
    if (!message.reactions.length) return "";
    return `<div class="reactions">${message.reactions.map(r => {
        const emoji = r.emojiId ? `<img class="emoji" src="${xmlText(view.asset(emojiUrl(r.emojiId, r.animated)))}" alt=":${xmlText(r.emoji)}:">` : xmlText(r.emoji);
        return `<span${r.me ? ' class="mine"' : ""}>${emoji} ${r.count}</span>`;
    }).join("")}</div>`;
}

function renderMessage(view: View, message: ChatMessage, previous: ChatMessage | undefined, day: string): string {
    const follows = previous && previous.author.id === message.author.id && !previous.system && !message.system && !message.reply && !message.forward
        && Date.parse(message.timestamp) - Date.parse(previous.timestamp) < GROUP_WINDOW_MS;
    const content = message.system
        ? `<div class="system">${xmlText(message.system)}</div>${renderBody(view, { ...message, content: "" }, message)}`
        : renderBody(view, message, message);
    return [
        `<article class="msg${follows ? " follow" : ""}" id="m${xmlText(message.id)}" data-author="${xmlText(message.author.id)}" data-day="${day}" data-has="${kinds(message)}">`,
        avatar(view, message.author),
        '<div class="body">', replyLine(view, message), head(message), content, forwarded(view, message), poll(message), reactions(view, message),
        "</div></article>\n"
    ].join("");
}

function intro(view: View, doc: ChatDocument, context: ExportContext): string {
    const people = doc.participants.slice(0, 200)
        .map(p => `<li>${avatar(view, p)}<span>${xmlText(p.displayName)}<small>${xmlText(p.username)}, ${plural(p.messageCount, "message")}</small></span></li>`).join("");
    const [first, last] = [doc.messages[0], doc.messages.at(-1)];
    const period = first && last ? `${formatDate(first.timestamp, "DD.MM.YYYY")} to ${formatDate(last.timestamp, "DD.MM.YYYY")}` : "";
    const facts = [doc.channel.guildName, plural(doc.messageCount, "message"), period].filter(Boolean).join(", ");
    return `<header class="intro"><h1>${xmlText(doc.channel.name)}</h1><p>${xmlText(facts)}</p><p>Exported ${xmlText(formatDate(doc.exportedAt, context.dateFormat))}. ${xmlText(describeScope(doc))}</p><details${view.print ? " open" : ""}><summary>${plural(doc.participants.length, "participant")}</summary><ul class="people">${people}</ul></details></header>\n`;
}

function toolbar(doc: ChatDocument): string {
    const option = (value: string, label: string) => `<option value="${xmlText(value)}">${xmlText(label)}</option>`;
    const people = doc.participants.map(p => option(p.id, p.displayName)).join("");
    const filters = Object.entries(FILTERS).map(([key, label]) => option(key, label)).join("");
    return `<div class="top"><div class="bar"><strong>${xmlText(doc.channel.name)}</strong><span id="count" role="status"></span><input id="search" type="search" placeholder="Search messages" aria-label="Search messages"><select id="person" aria-label="Filter by person">${option("", "Everyone")}${people}</select><select id="kind" aria-label="Filter by type">${option("", "All messages")}${filters}</select><button id="theme" type="button">Light / dark</button></div></div>\n`;
}

async function render(doc: ChatDocument, context: ExportContext, print: boolean): Promise<Part[]> {
    const view: View = {
        print,
        loading: print ? "eager" : "lazy",
        known: new Set(doc.messages.map(m => m.id)),
        asset: url => {
            const file = print ? undefined : context.media.get(url);
            return file ? file.path.split("/").map(encodeURIComponent).join("/") : url;
        }
    };
    const scripts = print ? "'none'" : `'sha256-${await scriptHash()}'`;
    const policy = `default-src 'none'; img-src ${MEDIA_SOURCES}; media-src ${MEDIA_SOURCES}; style-src 'unsafe-inline'; script-src ${scripts}; base-uri 'none'; form-action 'none'`;
    const parts: Part[] = [
        `<!DOCTYPE html>\n<html lang="en"${print ? ' data-theme="light"' : ""}><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${xmlText(doc.channel.name)}</title><style>${HTML_STYLE}${print ? PRINT_STYLE : ""}</style></head><body>\n`,
        print ? "" : toolbar(doc),
        "<main>",
        intro(view, doc, context)
    ];
    let previous: ChatMessage | undefined;
    let day = "";
    for (const message of doc.messages) {
        const messageDay = formatDate(message.timestamp, "YYYY-MM-DD");
        if (messageDay !== day) {
            day = messageDay;
            previous = undefined;
            parts.push(`<div class="day" data-day="${day}">${xmlText(formatDate(message.timestamp, "dddd, D MMMM YYYY"))}</div>\n`);
        }
        parts.push(renderMessage(view, message, previous, day));
        previous = message;
        await context.tick();
    }
    if (!print) parts.push('<p class="empty" id="empty" hidden>No messages match this search.</p>');
    parts.push("</main>\n");
    if (!print) parts.push(`<dialog id="viewer" aria-label="Image"><img alt=""></dialog>\n<script>${HTML_SCRIPT}</script>\n`);
    parts.push("</body></html>\n");
    return parts;
}

export const exportHtml: Exporter = (doc, context) => render(doc, context, false);

export async function renderPrintHtml(doc: ChatDocument, context: ExportContext): Promise<string> {
    return (await render(doc, context, true)).join("");
}
