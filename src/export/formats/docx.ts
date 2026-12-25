// Nexus Realm
// File: export/formats/docx.ts
// Purpose: Word document with headings, links, quotes and embedded images.

import { describeForward, describePoll, describeReactions } from "../../core/copyFormats";
import { formatDate, formatSize, toPlainText } from "../../core/text";
import { formatDay, t } from "../../i18n";
import type { ChatAttachment, ChatBody, ChatMessage } from "../../types";
import { type ExportContext, type Exporter, type MediaFile, xmlText } from "../context";
import { openStage } from "../output";
import type { Bytes, PackEntry } from "../target";
import { describeExport } from "./text";

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const RELS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
const DRAWING = "http://schemas.openxmlformats.org/drawingml/2006";
const CONTENT = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const EMU = 9525;
const MAX_WIDTH = 420;
const MAX_HEIGHT = 460;
const MAX_PIXELS = 1400;
const NATIVE_IMAGES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpeg", "image/gif": "gif" };

const paragraphStyle = (id: string, name: string, paragraph: string, text: string) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:pPr>${paragraph}</w:pPr><w:rPr>${text}</w:rPr></w:style>`;

const STYLES = [
    `${XML}<w:styles xmlns:w="${WORD}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`,
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>',
    paragraphStyle("Title", "Title", "", '<w:b/><w:sz w:val="44"/>'),
    paragraphStyle("Heading1", "heading 1", '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="3" w:color="BFC3CC"/></w:pBdr><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="26"/>'),
    paragraphStyle("Author", "Message Author", '<w:keepNext/><w:spacing w:before="160" w:after="0"/>', "<w:b/>"),
    paragraphStyle("Quoted", "Quoted Message", '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BFC3CC"/></w:pBdr><w:ind w:left="240"/>', ""),
    '<w:style w:type="character" w:styleId="Meta"><w:name w:val="Message Meta"/><w:rPr><w:b w:val="0"/><w:color w:val="5D616B"/><w:sz w:val="18"/></w:rPr></w:style>',
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0059C9"/><w:u w:val="single"/></w:rPr></w:style></w:styles>'
].join("");

interface WordImage {
    key: string;
    extension: string;
    converted: boolean;
}

async function toWordImage(file: MediaFile, { target, keep }: ExportContext): Promise<WordImage | null> {
    const extension = NATIVE_IMAGES[file.contentType];
    if (extension) return { key: file.key, extension, converted: false };
    if (typeof OffscreenCanvas === "undefined") return null;
    try {
        const blocks: Bytes[] = [];
        for await (const block of target.read(file.key)) blocks.push(block);
        const bitmap = await createImageBitmap(new Blob(blocks, { type: file.contentType }));
        const scale = Math.min(1, MAX_PIXELS / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const blob = await canvas.convertToBlob({ type: "image/png" });
        return { key: await keep(new Uint8Array(await blob.arrayBuffer())), extension: "png", converted: true };
    } catch {
        return null;
    }
}

function drawing(id: string, number: number, attachment: ChatAttachment, width: number, height: number): string {
    const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
    const size = `cx="${Math.max(1, Math.round(width * scale * EMU))}" cy="${Math.max(1, Math.round(height * scale * EMU))}"`;
    const name = xmlText(attachment.filename);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${number}" name="${name}" descr="${xmlText(attachment.description ?? attachment.filename)}"/><a:graphic xmlns:a="${DRAWING}/main"><a:graphicData uri="${DRAWING}/picture"><pic:pic xmlns:pic="${DRAWING}/picture"><pic:nvPicPr><pic:cNvPr id="${number}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

export const exportDocx: Exporter = async (doc, context) => {
    const { tick, media, dateFormat, target } = context;
    const links = new Map<string, string>();
    const relations = [`<Relationship Id="rId1" Type="${RELS}/styles" Target="styles.xml"/>`];
    const images: (WordImage & { path: string; })[] = [];

    const relate = (type: string, target: string, external = false) => {
        const id = `rId${relations.length + 1}`;
        relations.push(`<Relationship Id="${id}" Type="${RELS}/${type}" Target="${xmlText(target)}"${external ? ' TargetMode="External"' : ""}/>`);
        return id;
    };
    const run = (text: string, style = "") => {
        const properties = style ? `<w:rPr><w:rStyle w:val="${style}"/></w:rPr>` : "";
        return `<w:r>${properties}${text.split("\n").map(line => `<w:t xml:space="preserve">${xmlText(line)}</w:t>`).join("<w:br/>")}</w:r>`;
    };
    const paragraph = (content: string, style = "") => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${content}</w:p>`;
    const hyperlink = (url: string, label: string) => {
        if (!/^https?:/i.test(url) || !URL.canParse(url)) return run(label);
        const id = links.get(url) ?? relate("hyperlink", new URL(url).href, true);
        links.set(url, id);
        return `<w:hyperlink r:id="${id}">${run(label, "Hyperlink")}</w:hyperlink>`;
    };
    const richText = (text: string) => text.split(/(https?:\/\/[^\s<>]+)/)
        .map((part, i) => i % 2 ? hyperlink(part, part) : part && run(part)).join("");

    const picture = async (attachment: ChatAttachment): Promise<string | null> => {
        const file = media.get(attachment.url);
        if (!file?.contentType.startsWith("image/") || !attachment.width || !attachment.height) return null;
        if (!context.canDraw(attachment.url, file)) return null;
        const image = await toWordImage(file, context);
        if (!image) return null;
        const number = images.length + 1;
        const place = `media/image${number}.${image.extension}`;
        images.push({ ...image, path: `word/${place}` });
        return drawing(relate("image", place), number, attachment, attachment.width, attachment.height);
    };

    const renderBody = async (body: ChatBody, message: ChatMessage, style: string): Promise<string> => {
        const blocks: string[] = [];
        if (body.content) blocks.push(paragraph(richText(toPlainText(body.content, message.names)), style));
        for (const attachment of body.attachments) {
            const image = await picture(attachment);
            if (image) blocks.push(paragraph(image, style));
            blocks.push(paragraph(hyperlink(attachment.url, attachment.filename) + run(`  ${formatSize(attachment.size)}`, "Meta"), style));
        }
        for (const embed of body.embeds) {
            const label = embed.title ?? embed.author ?? embed.provider ?? embed.url;
            const details = [embed.description, ...embed.fields.map(f => `${f.name}: ${f.value}`), embed.footer].filter(Boolean).join("\n");
            if (label) blocks.push(paragraph(embed.url ? hyperlink(embed.url, label) : run(label), "Quoted"));
            if (details) blocks.push(paragraph(run(toPlainText(details, message.names)), "Quoted"));
        }
        for (const sticker of body.stickers) {
            const label = `${t("sticker")}: ${sticker.name}`;
            blocks.push(paragraph(sticker.url ? hyperlink(sticker.url, label) : run(label), style));
        }
        return blocks.join("");
    };

    const imageTypes = Object.entries(NATIVE_IMAGES).map(([type, extension]) => `<Default Extension="${extension}" ContentType="${type}"/>`).join("");
    const entries: PackEntry[] = [];
    const stage = async (path: string) => {
        const key = `docx-${entries.length + 1}`;
        entries.push({ key, path, store: false });
        return openStage(target, key);
    };
    const add = async (path: string, text: string) => {
        const part = await stage(path);
        await part.write(text);
        await part.close();
    };
    await add("[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imageTypes}<Override PartName="/word/document.xml" ContentType="${CONTENT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CONTENT}.styles+xml"/></Types>`);
    await add("_rels/.rels", `${XML}<Relationships xmlns="${PACKAGE_RELS}"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="word/document.xml"/></Relationships>`);
    const text = await stage("word/document.xml");
    await text.write([
        `${XML}<w:document xmlns:w="${WORD}" xmlns:r="${RELS}" xmlns:wp="${DRAWING}/wordprocessingDrawing"><w:body>`,
        paragraph(run(doc.channel.name), "Title"),
        paragraph(run(describeExport(doc, dateFormat), "Meta")),
        paragraph(run(doc.participants.map(p => `${p.displayName} (${p.messageCount})`).join(", "), "Meta"))
    ].join(""));
    let day = "";
    for (const message of doc.messages) {
        const parts: string[] = [];
        const messageDay = formatDay(message.timestamp);
        if (messageDay !== day) {
            day = messageDay;
            parts.push(paragraph(run(day), "Heading1"));
        }
        const { reply, forward, names } = message;
        const meta = [formatDate(message.timestamp, "HH:mm"), message.editedTimestamp && t("edited"), message.pinned && t("pinned")].filter(Boolean).join(", ");
        parts.push(paragraph(run(message.author.displayName) + run(`  ${meta}`, "Meta"), "Author"));
        if (reply) {
            const quote = reply.content ? toPlainText(reply.content, names).replace(/\s+/g, " ").slice(0, 200) : reply.hasMedia ? t("media") : "";
            parts.push(paragraph(run(reply.state === "loaded" ? `${t("replyTo", { name: reply.author?.displayName ?? t("unknown") })}: ${quote}` : t(reply.state === "deleted" ? "replyDeleted" : "replyMissing"), "Meta"), "Quoted"));
        }
        if (message.system) parts.push(paragraph(run(message.system, "Meta")));
        parts.push(await renderBody(message.system ? { ...message, content: "" } : message, message, ""));
        if (forward) {
            parts.push(paragraph(run(describeForward(forward.source), "Meta"), "Quoted"), await renderBody(forward, message, "Quoted"));
        }
        const poll = describePoll(message);
        if (poll.length) parts.push(paragraph(run(poll.join("\n")), "Quoted"));
        if (message.reactions.length) parts.push(paragraph(run(describeReactions(message), "Meta")));
        await text.write(parts.join(""));
        await tick();
    }
    await text.write('<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>');
    await text.close();
    await add("word/styles.xml", STYLES);
    await add("word/_rels/document.xml.rels", `${XML}<Relationships xmlns="${PACKAGE_RELS}">${relations.join("")}</Relationships>`);
    await target.pack([...entries, ...images.map(({ key, path }) => ({ key, path, store: true }))], "docx");
    const temporary = [...entries, ...images.filter(({ converted }) => converted)];
    for (const { key } of temporary) await target.drop(key);
};
