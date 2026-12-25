// Nexus Realm
// File: export/formats/html.ts
// Purpose: Searchable HTML transcript and the print layout used for PDF.

import { describeForward } from "../../core/copyFormats";
import { formatDate, formatDuration, formatSize, toPlainText } from "../../core/text";
import { count, formatDay, getLanguage, t } from "../../i18n";
import type { TextKey } from "../../i18n/en";
import type { ChatAttachment, ChatAuthor, ChatBody, ChatDocument, ChatEmbed, ChatMessage } from "../../types";
import { type ExportContext, type Exporter, xmlText } from "../context";
import { emojiUrl, isDiscordMedia } from "../media";
import type { Output } from "../output";
import { HTML_SCRIPT, HTML_STYLE, IMAGE_STYLE, PRINT_STYLE } from "./htmlAssets";
import { createLock } from "./htmlLock";
import { link, toHtml } from "./markup";
import { describeScope } from "./text";

const GROUP_WINDOW_MS = 7 * 60_000;
const MEDIA_SOURCES = "'self' https://cdn.discordapp.com https://*.discordapp.net file: data:";
const FILTERS: Record<string, TextKey> = { image: "images", video: "videoAudio", file: "files", link: "links", reply: "replies", forward: "forwarded", sticker: "sticker", pinned: "pinned" };

export interface ImageStyle {
    variables: Record<string, string>;
    background: string;
    scheme: "light" | "dark";
}

const AVATAR_COLORS = ["#4f5bd5", "#1f7a5c", "#a8571b", "#a8325e", "#2b6ea6", "#7a4bb0", "#80630f", "#b03a3a"];

interface View {
    print: boolean;
    links: boolean;
    avatarColors?: Map<string, string>;
    loading: string;
    known: Set<string>;
    asset(url: string): string;
    picture(url: string): string;
}

async function scriptHash(): Promise<string> {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(HTML_SCRIPT)));
    return btoa(String.fromCharCode(...digest));
}

const sizeAttributes = (width?: number, height?: number) => width && height ? ` width="${Number(width)}" height="${Number(height)}"` : "";

const markupFor = (view: View, message: ChatMessage) => ({
    names: message.names,
    emoji: (id: string, animated: boolean) => view.picture(emojiUrl(id, animated))
});

function image(view: View, url: string, alt: string, width?: number, height?: number, spoiler = false): string {
    const source = xmlText(view.picture(url));
    const picture = `<img src="${source}" alt="${xmlText(alt)}" loading="${view.loading}"${sizeAttributes(width, height)}>`;
    const className = `shot${spoiler ? " hide" : ""}`;
    return view.links ? `<a class="${className}" href="${source}" target="_blank" rel="noopener noreferrer">${picture}</a>` : `<span class="${className}">${picture}</span>`;
}

function personLetter(name: string): string | undefined {
    const [before, after] = t("person", { letter: "\n" }).split("\n");
    const letter = name.slice(before.length, name.length - after.length);
    return /^[A-Z]{1,2}$/.test(letter) && name === before + letter + after ? letter : undefined;
}

function avatar(view: View, author: ChatAuthor): string {
    const initial = xmlText(personLetter(author.displayName) ?? [...author.displayName][0] ?? "?");
    const img = author.avatarUrl ? `<img src="${xmlText(view.picture(author.avatarUrl))}" alt="" loading="${view.loading}">` : "";
    const color = view.avatarColors?.get(author.id);
    return `<span class="avatar" aria-hidden="true"${color ? ` style="background:${color}"` : ""}>${initial}${img}</span>`;
}

function attachment(view: View, file: ChatAttachment): string {
    const type = file.contentType ?? "";
    const source = xmlText(view.asset(file.url));
    if (file.url && type.startsWith("image/")) return image(view, file.url, file.description ?? file.filename, file.width, file.height, file.spoiler);
    if (file.url && !view.print && type.startsWith("video/")) return `<video controls preload="none" src="${source}"${sizeAttributes(file.width, file.height)}></video>`;
    if (file.url && !view.print && type.startsWith("audio/")) return `<audio controls preload="none" src="${source}"></audio>`;
    const details = [formatSize(file.size), file.duration ? formatDuration(file.duration) : ""].filter(Boolean).join(", ");
    const name = xmlText(file.filename);
    return `<span class="file">${file.url && view.links ? `<a href="${source}" target="_blank" rel="noopener noreferrer">${name}</a>` : name}<small>${xmlText(details)}</small></span>`;
}

function embed(view: View, item: ChatEmbed, message: ChatMessage): string {
    const markup = markupFor(view, message);
    const picture = item.image ?? item.thumbnail;
    const pictureUrl = picture && [picture.proxyUrl, picture.url].find(url => url && isDiscordMedia(url));
    const shot = picture && pictureUrl ? image(view, pictureUrl, item.title ?? t("image"), picture.width, picture.height) : "";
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
        ? `<img class="sticker" src="${xmlText(view.picture(s.url))}" alt="${xmlText(t("sticker"))}: ${xmlText(s.name)}" title="${xmlText(s.name)}" loading="${view.loading}">`
        : `<span class="tag">${xmlText(t("sticker"))}: ${xmlText(s.name)}</span>`).join("");
    return text + files + body.embeds.map(item => embed(view, item, message)).join("") + stickers;
}

function replyLine(view: View, message: ChatMessage): string {
    const { reply } = message;
    if (!reply) return "";
    if (reply.state !== "loaded") return `<span class="reply">↪ ${xmlText(t(reply.state === "deleted" ? "replyDeleted" : "replyMissing"))}</span>`;
    const preview = reply.content ? toPlainText(reply.content, message.names).replace(/\s+/g, " ").slice(0, 180) : reply.hasMedia ? t("media") : "";
    const label = `↪ <b>${xmlText(reply.author?.displayName ?? t("unknown"))}</b> ${xmlText(preview)}`;
    return reply.messageId && view.known.has(reply.messageId) ? `<a class="reply" href="#m${reply.messageId}">${label}</a>` : `<span class="reply">${label}</span>`;
}

export function messageKinds(message: ChatMessage): string {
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
    const tags = [author.bot && "Bot", message.editedTimestamp && t("edited"), message.pinned && t("pinned")].filter(tag => typeof tag === "string");
    const title = formatDate(timestamp, "dddd, DD.MM.YYYY HH:mm:ss");
    return `<div class="head"><b>${xmlText(author.displayName)}</b><time datetime="${xmlText(timestamp)}" title="${xmlText(title)}">${formatDate(timestamp, "HH:mm")}</time>${tags.map(tag => `<span class="tag">${xmlText(tag)}</span>`).join("")}</div>`;
}

function forwarded(view: View, message: ChatMessage): string {
    const { forward } = message;
    if (!forward) return "";
    const origin = [describeForward(forward.source), forward.timestamp && formatDate(forward.timestamp, "DD.MM.YYYY HH:mm")].filter(Boolean).join(", ");
    return `<div class="forward"><small>${xmlText(origin)}</small>${renderBody(view, forward, message)}</div>`;
}

function poll({ poll: item }: ChatMessage): string {
    if (!item) return "";
    const answers = item.answers.map(a => `<li>${xmlText(a.text)}${a.votes == null ? "" : ` (${count(a.votes)})`}</li>`).join("");
    return `<div class="poll"><strong>${xmlText(item.question)}</strong><ul>${answers}</ul></div>`;
}

function reactions(view: View, message: ChatMessage): string {
    if (!message.reactions.length) return "";
    return `<div class="reactions">${message.reactions.map(r => {
        const emoji = r.emojiId ? `<img class="emoji" src="${xmlText(view.picture(emojiUrl(r.emojiId, r.animated)))}" alt=":${xmlText(r.emoji)}:">` : xmlText(r.emoji);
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
        `<article class="msg${follows ? " follow" : ""}" id="m${xmlText(message.id)}" data-author="${xmlText(message.author.id)}" data-day="${day}" data-has="${messageKinds(message)}">`,
        avatar(view, message.author),
        '<div class="body">', replyLine(view, message), head(message), content, forwarded(view, message), poll(message), reactions(view, message),
        "</div></article>\n"
    ].join("");
}

function intro(view: View, doc: ChatDocument, context: ExportContext): string {
    const people = doc.participants.slice(0, 200)
        .map(p => `<li>${avatar(view, p)}<span>${xmlText(p.displayName)}<small>${xmlText(p.username)} · ${count(p.messageCount)}</small></span></li>`).join("");
    const [first, last] = [doc.messages[0], doc.messages.at(-1)];
    const period = first && last ? `${formatDate(first.timestamp, "DD.MM.YYYY")} – ${formatDate(last.timestamp, "DD.MM.YYYY")}` : "";
    const facts = [doc.channel.guildName, `${t("messages")}: ${count(doc.messageCount)}`, period].filter(Boolean).join(" · ");
    return `<header class="intro"><h1>${xmlText(doc.channel.name)}</h1><p>${xmlText(facts)}</p><p>${xmlText(t("exportedAt", { date: formatDate(doc.exportedAt, context.dateFormat) }))} · ${xmlText(describeScope(doc))}</p><details${view.print ? " open" : ""}><summary>${xmlText(t("people"))}: ${count(doc.participants.length)}</summary><ul class="people">${people}</ul></details></header>\n`;
}

function toolbar(doc: ChatDocument): string {
    const option = (value: string, label: string) => `<option value="${xmlText(value)}">${xmlText(label)}</option>`;
    const people = doc.participants.map(p => option(p.id, p.displayName)).join("");
    const filters = Object.entries(FILTERS).map(([key, label]) => option(key, t(label))).join("");
    return `<div class="top"><div class="bar"><strong>${xmlText(doc.channel.name)}</strong><span id="count" role="status"></span><input id="search" type="search" placeholder="${xmlText(t("searchMessages"))}" aria-label="${xmlText(t("searchMessages"))}"><select id="person" aria-label="${xmlText(t("people"))}">${option("", t("everyone"))}${people}</select><select id="kind" aria-label="${xmlText(t("messages"))}">${option("", t("allMessages"))}${filters}</select><button id="theme" type="button">${xmlText(t("light"))} / ${xmlText(t("dark"))}</button></div></div>\n`;
}

async function renderMessages(view: View, messages: ChatMessage[], tick: ExportContext["tick"], write: (html: string, last: boolean) => Promise<void> | void) {
    let previous: ChatMessage | undefined;
    let day = "";
    for (const message of messages) {
        const messageDay = formatDate(message.timestamp, "YYYY-MM-DD");
        if (messageDay !== day) {
            day = messageDay;
            previous = undefined;
            await write(`<div class="day" data-day="${day}">${xmlText(formatDay(message.timestamp))}</div>\n`, false);
        }
        await write(renderMessage(view, message, previous, day), true);
        previous = message;
        await tick();
    }
}

function pageHead(title: string, scripts: string, style: string, theme = ""): string {
    const policy = `default-src 'none'; img-src ${MEDIA_SOURCES}; media-src ${MEDIA_SOURCES}; style-src 'unsafe-inline'; script-src ${scripts}; base-uri 'none'; form-action 'none'`;
    return `<!DOCTYPE html>\n<html lang="${getLanguage()}"${theme}><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${xmlText(title)}</title><style>${style}</style></head><body>\n`;
}

export const exportHtml: Exporter = async (doc, context, output) => {
    const asset = (url: string) => context.media.get(url)?.path.split("/").map(encodeURIComponent).join("/") ?? url;
    const view: View = {
        print: false,
        links: true,
        loading: "lazy",
        known: new Set(doc.messages.map(m => m.id)),
        asset,
        picture: asset
    };
    const shell = `${toolbar(doc)}<p class="empty" id="empty" hidden>${xmlText(t("noMatch"))}</p><main>${intro(view, doc, context)}</main>\n<dialog id="viewer" aria-label="${xmlText(t("image"))}"><img alt=""></dialog>`;
    const lock = createLock(shell);
    await renderMessages(view, doc.messages, context.tick, lock.add);
    const notice = xmlText(t("fileChanged"));
    await output.write(pageHead("Discord", `'sha256-${await scriptHash()}'`, HTML_STYLE));
    await output.write(`<p class="empty" id="locked" role="alert" hidden>${notice}</p><noscript><p class="empty">${notice}</p></noscript>\n`);
    await lock.write(output, context.pause);
    await output.write(`<script>${HTML_SCRIPT}</script>\n</body></html>\n`);
};

export interface ImagePageSource {
    html: string;
    pictures: string[][];
}

export async function renderImageHtml(messages: ChatMessage[], style: ImageStyle, tick: ExportContext["tick"], avatarColors = new Map<string, string>()): Promise<ImagePageSource> {
    for (const { author } of messages) if (!avatarColors.has(author.id)) avatarColors.set(author.id, AVATAR_COLORS[avatarColors.size % AVATAR_COLORS.length]);
    const pictures: string[][] = [];
    let current: string[] = [];
    const view: View = {
        print: true, links: false, loading: "eager", known: new Set(), avatarColors, asset: url => url,
        picture(url) {
            current.push(url);
            return url;
        }
    };
    const variables = Object.entries(style.variables).map(([name, value]) => `${name}:${value}`).join(";");
    const policy = `default-src 'none'; img-src ${MEDIA_SOURCES}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`;
    const parts = [`<!DOCTYPE html>\n<html lang="${getLanguage()}" data-theme="${style.scheme}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><style>${HTML_STYLE}${IMAGE_STYLE}:root[data-theme]{${variables}}main{background:${style.background}}</style></head><body><main>`];
    await renderMessages(view, messages, tick, (html, last) => {
        parts.push(html);
        if (!last) return;
        pictures.push(current);
        current = [];
    });
    parts.push("</main></body></html>");
    return { html: parts.join(""), pictures };
}

export async function writePrintHtml(doc: ChatDocument, context: ExportContext, output: Output): Promise<string[]> {
    const pictures = new Set<string>();
    const view: View = {
        print: true,
        links: !doc.anonymous,
        loading: "eager",
        known: new Set(doc.messages.map(m => m.id)),
        asset: url => url,
        picture(url) {
            pictures.add(url);
            return url;
        }
    };
    await output.write(`${pageHead(doc.channel.name, "'none'", HTML_STYLE + PRINT_STYLE, ' data-theme="light"')}<main>${intro(view, doc, context)}`);
    await renderMessages(view, doc.messages, context.tick, html => output.write(html));
    await output.write("</main>\n</body></html>\n");
    return [...pictures];
}
