// Nexus Realm
// File: ui/copyFlow.ts
// Purpose: Preview, clipboard writing and protection against accidental double copies.

import { copyToClipboard } from "@utils/clipboard";
import { saveFile } from "@utils/web";

import { DUPLICATE_COPY_WINDOW_MS } from "../constants";
import { COPY_FORMATS, type CopyFormat, type CopyOptions, formatMessages } from "../core/copyFormats";
import { plural } from "../core/text";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, select } from "./dom";
import { playSound } from "./sound";
import { toast } from "./toast";

const SEPARATORS: Record<string, string> = { blank: "\n\n", line: "\n---\n", compact: "\n" };
const PREVIEW_LIMIT = 60_000;
const DISCORD_MESSAGE_LIMIT = 2000;

let lastCopy = { text: "", at: 0 };
let writing = false;

export function readCopyOptions(): CopyOptions {
    const { store } = settings;
    return {
        format: store.copyFormat as CopyFormat,
        template: store.customTemplate,
        separator: SEPARATORS[store.separatorStyle as string] ?? SEPARATORS.blank,
        dateFormat: store.dateFormat,
        mediaFormat: store.mediaFormat as string,
        timestamps: store.includeTimestamps,
        replies: store.includeReplies,
        attachments: store.includeAttachments,
        embeds: store.includeEmbeds,
        stickers: store.includeStickers,
        reactions: store.includeReactions,
        mentionsAsText: store.includeMentionsAsText,
        authorIds: store.includeAuthorIds,
        links: store.includeMessageLinks
    };
}

async function writeText(text: string, count: number): Promise<boolean> {
    if (writing) return false;
    if (settings.store.preventDuplicateCopies && text === lastCopy.text && Date.now() - lastCopy.at < DUPLICATE_COPY_WINDOW_MS) {
        toast("Already copied. These messages are in your clipboard.", "info");
        return false;
    }
    writing = true;
    try {
        await copyToClipboard(text);
        lastCopy = { text, at: Date.now() };
        playSound("copy");
        toast(`Copied ${plural(count, "message")}.`, "success");
        return true;
    } catch {
        playSound("error");
        toast("Discord could not write to the clipboard. Click into the window and try again.", "error");
        return false;
    } finally {
        writing = false;
    }
}

export function forgetLastCopy() {
    lastCopy = { text: "", at: 0 };
}

function openPreview(messages: ChatMessage[], onCopied: () => void) {
    const options = readCopyOptions();
    const output = h("pre", "mmc-preview", { tabIndex: 0 });
    const info = h("span", "mmc-footnote");
    let text = "";

    const render = () => {
        text = formatMessages(messages, options);
        output.textContent = text.length > PREVIEW_LIMIT ? `${text.slice(0, PREVIEW_LIMIT)}\n…` : text;
        const parts = Math.ceil(text.length / DISCORD_MESSAGE_LIMIT);
        info.textContent = `${plural(text.length, "character")}${parts > 1 ? `, more than one Discord message (${DISCORD_MESSAGE_LIMIT.toLocaleString()} each)` : ""}`;
    };
    const option = (label: string, key: "timestamps" | "replies" | "attachments" | "embeds" | "reactions" | "links") =>
        checkbox(label, options[key], value => {
            options[key] = value;
            render();
        });

    const confirm = async () => {
        if (!await writeText(text, messages.length)) return;
        dialog.close();
        onCopied();
    };
    render();

    const dialog = openDialog({
        title: `Copy ${plural(messages.length, "message")}`,
        wide: true,
        body: [
            h("div", "mmc-row", {},
                select("Format", COPY_FORMATS, options.format, value => {
                    options.format = value as CopyFormat;
                    render();
                }),
                option("Time", "timestamps"), option("Replies", "replies"), option("Files", "attachments"),
                option("Embeds", "embeds"), option("Reactions", "reactions"), option("Links", "links")),
            output
        ],
        actions: [
            info,
            button({
                label: "Save as file", icon: "download", onClick: () => {
                    const isJson = options.format === "json";
                    saveFile(new File([text], `discord-messages.${isJson ? "json" : "txt"}`, { type: isJson ? "application/json" : "text/plain" }));
                }
            }),
            button({ label: "Copy", icon: "copy", kind: "primary", title: "Ctrl+Enter", onClick: confirm })
        ]
    });
    dialog.element.addEventListener("keydown", event => {
        if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.repeat) return;
        event.preventDefault();
        void confirm();
    });
}

export function copyMessages(messages: ChatMessage[], onCopied: () => void) {
    if (!messages.length) {
        playSound("error");
        toast("Select at least one message first.", "error");
        return;
    }
    if (settings.store.showPreview && messages.length > 1) return openPreview(messages, onCopied);
    void writeText(formatMessages(messages, readCopyOptions()), messages.length).then(copied => copied && onCopied());
}
