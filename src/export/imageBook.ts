// Nexus Realm
// File: export/imageBook.ts
// Purpose: Splits long chats into readable images and packs them with a searchable index.

import { MAX_IMAGE_MESSAGES } from "../constants";
import { formatDate, toPlainText } from "../core/text";
import type { ChatDocument, ChatMessage } from "../types";
import { exportBaseName } from "./document";
import { messageKinds } from "./formats/html";
import { PACKED } from "./limits";
import { openStage, storeBytes } from "./output";
import type { DrawnImage, ExportTarget, PackEntry } from "./target";

export interface ImagePage extends DrawnImage {
    messages: ChatMessage[];
}

interface IndexedPage {
    number: number;
    file: string;
    page: Omit<ImagePage, "png">;
}

const INDEX = "index";

const localTime = (message: ChatMessage) => formatDate(message.timestamp, "YYYY-MM-DD HH:mm:ss");

export async function drawPage(messages: ChatMessage[], start: number, draw: (messages: ChatMessage[]) => Promise<DrawnImage>): Promise<ImagePage> {
    const batch = messages.slice(start, start + MAX_IMAGE_MESSAGES);
    const image = await draw(batch);
    const drawn = image.tops.length;
    if (!image.png.byteLength || !(image.width > 0 && image.height > 0) || !drawn || drawn > batch.length) throw new Error("image-failed");
    return { ...image, messages: batch.slice(0, image.tops.length) };
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function searchText(message: ChatMessage): string {
    const bodies = message.forward ? [message, message.forward] : [message];
    return [
        message.system,
        ...bodies.flatMap(body => [
            toPlainText(body.content, message.names),
            ...body.attachments.map(attachment => attachment.description),
            ...body.embeds.flatMap(embed => [
                embed.provider, embed.author, embed.title, embed.url,
                ...[embed.description, ...embed.fields.flatMap(field => [field.name, field.value])].map(text => text && toPlainText(text, message.names)),
                embed.footer
            ]),
            ...body.stickers.map(sticker => sticker.name)
        ]),
        message.poll?.question,
        ...message.poll?.answers.map(answer => answer.text) ?? []
    ].filter(Boolean).join("\n");
}

function replyInfo({ reply, names }: ChatMessage) {
    if (!reply?.author && !reply?.content) return undefined;
    return { id: reply.messageId, author: reply.author?.displayName, text: reply.content && toPlainText(reply.content, names) };
}

function span(messages: ChatMessage[]) {
    return { from: localTime(messages[0]), to: localTime(messages.at(-1)!), messages: messages.length };
}

function groupBy(pages: IndexedPage[], key: (message: ChatMessage) => string) {
    const groups = new Map<string, { messages: ChatMessage[]; images: Set<number>; }>();
    for (const { number, page } of pages) {
        for (const message of page.messages) {
            const id = key(message);
            const group = groups.get(id) ?? { messages: [], images: new Set() };
            group.messages.push(message);
            group.images.add(number);
            groups.set(id, group);
        }
    }
    return groups;
}

function buildIndex(doc: ChatDocument, pages: IndexedPage[]) {
    return {
        indexVersion: 1,
        chat: doc.channel.name,
        server: doc.channel.guildName,
        createdAt: formatDate(doc.exportedAt, "YYYY-MM-DD HH:mm:ss"),
        timeZone: doc.anonymous ? undefined : Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...span(doc.messages),
        imageCount: pages.length,
        days: [...groupBy(pages, message => formatDate(message.timestamp, "YYYY-MM-DD"))]
            .map(([date, { messages, images }]) => ({ date, ...span(messages), images: [...images] })),
        people: [...groupBy(pages, message => message.author.id).values()]
            .map(({ messages, images }) => ({ name: messages[0].author.displayName, ...span(messages), images: [...images] })),
        images: pages.map(({ number, file, page }) => ({
            number,
            file,
            ...span(page.messages),
            people: [...new Set(page.messages.map(message => message.author.displayName))],
            width: page.width,
            height: page.height,
            cut: page.cut || undefined,
            content: page.messages.map((message, position) => {
                const files = [message, message.forward].flatMap(body => body?.attachments.map(attachment => attachment.filename) ?? []);
                return {
                    id: message.id,
                    time: localTime(message),
                    author: message.author.displayName,
                    text: searchText(message),
                    replyTo: replyInfo(message),
                    files: files.length ? files : undefined,
                    contains: messageKinds(message) || undefined,
                    top: page.tops[position]
                };
            })
        }))
    };
}

export function openImageBook(target: ExportTarget) {
    const pages: IndexedPage[] = [];
    const entries: PackEntry[] = [];
    const files = new Set<string>();
    return {
        async add({ png, ...page }: ImagePage) {
            const file = `images/${(await sha256(png)).slice(0, 16)}.png`;
            pages.push({ number: pages.length + 1, file, page });
            if (files.has(file)) return;
            files.add(file);
            const key = `image-${files.size}`;
            await storeBytes(target, key, png);
            entries.push({ key, path: file, store: true });
        },
        async finish(doc: ChatDocument): Promise<{ key: string; name: string; size: number; }> {
            await target.drop(INDEX);
            const index = await openStage(target, INDEX);
            await index.write(JSON.stringify(buildIndex(doc, pages), null, 2));
            await index.close();
            const size = await target.pack([...entries, { key: INDEX, path: "index.json", store: false }], PACKED);
            await this.drop();
            return { key: PACKED, name: `${exportBaseName(doc)} images.zip`, size };
        },
        async drop() {
            for (const { key } of entries.splice(0)) await target.drop(key);
            await target.drop(INDEX);
        }
    };
}
