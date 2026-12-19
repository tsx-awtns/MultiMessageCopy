// Nexus Realm
// File: export/imageBook.ts
// Purpose: Splits long chats into readable images and packs them with a searchable index.

import { MAX_IMAGE_MESSAGES } from "../constants";
import { formatDate, toPlainText } from "../core/text";
import type { ChatDocument, ChatMessage } from "../types";
import { exportBaseName } from "./document";
import { messageKinds } from "./formats/html";
import { buildZip, type ZipEntry } from "./zip";

export interface DrawnImage {
    png: Uint8Array<ArrayBuffer>;
    width: number;
    height: number;
    tops: number[];
    cut: boolean;
}

export interface ImagePage extends DrawnImage {
    messages: ChatMessage[];
}

interface IndexedPage {
    number: number;
    file: string;
    page: ImagePage;
}

const localTime = (message: ChatMessage) => formatDate(message.timestamp, "YYYY-MM-DD HH:mm:ss");

export async function drawPage(messages: ChatMessage[], start: number, draw: (messages: ChatMessage[]) => Promise<DrawnImage>): Promise<ImagePage> {
    const batch = messages.slice(start, start + MAX_IMAGE_MESSAGES);
    const image = await draw(batch);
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
            ...body.embeds.flatMap(embed => [embed.title, embed.description && toPlainText(embed.description, message.names)]),
            ...body.stickers.map(sticker => sticker.name)
        ]),
        message.poll?.question,
        ...message.poll?.answers.map(answer => answer.text) ?? []
    ].filter(Boolean).join("\n");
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
                    files: files.length ? files : undefined,
                    contains: messageKinds(message) || undefined,
                    top: page.tops[position]
                };
            })
        }))
    };
}

export async function packImageBook(doc: ChatDocument, pages: ImagePage[], tick: () => Promise<void> | void): Promise<File> {
    const entries = new Map<string, ZipEntry>();
    const indexed: IndexedPage[] = [];
    for (const [position, page] of pages.entries()) {
        const file = `images/${(await sha256(page.png)).slice(0, 16)}.png`;
        entries.set(file, { path: file, parts: [page.png], store: true });
        indexed.push({ number: position + 1, file, page });
    }
    const index: ZipEntry = { path: "index.json", parts: [JSON.stringify(buildIndex(doc, indexed), null, 2)] };
    return new File(await buildZip([index, ...entries.values()], tick), `${exportBaseName(doc)} images.zip`, { type: "application/zip" });
}
