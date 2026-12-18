// Nexus Realm
// File: ui/copyFlow.ts
// Purpose: Preview, clipboard writing and protection against accidental double copies.

import { copyToClipboard } from "@utils/clipboard";
import { saveFile } from "@utils/web";

import { DUPLICATE_COPY_WINDOW_MS } from "../constants";
import { anonymizeMessages, replaceFileUrls, splitWords } from "../core/anonymize";
import { copyFormatNames, type CopyFormat, type CopyOptions, formatMessages } from "../core/copyFormats";
import { count as number, t } from "../i18n";
import { getKnownPeople } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, select } from "./dom";
import { hiddenWords } from "./hiddenWords";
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

async function writeText(text: string, count: number, namesHidden: boolean): Promise<boolean> {
    if (writing) return false;
    if (settings.store.preventDuplicateCopies && text === lastCopy.text && Date.now() - lastCopy.at < DUPLICATE_COPY_WINDOW_MS) {
        toast(t("alreadyCopied"), "info");
        return false;
    }
    writing = true;
    try {
        await copyToClipboard(text);
        lastCopy = { text, at: Date.now() };
        playSound("copy");
        toast(t(namesHidden ? "copiedWithoutNames" : "copied", { count: number(count) }), "success");
        return true;
    } catch {
        playSound("error");
        toast(t("clipboardFailed"), "error");
        return false;
    } finally {
        writing = false;
    }
}

export function forgetLastCopy() {
    lastCopy = { text: "", at: 0 };
}

const withoutNames = (messages: ChatMessage[], words = "") => replaceFileUrls(anonymizeMessages(messages, splitWords(words), getKnownPeople(messages[0].channelId, messages)), () => "");

function openPreview(messages: ChatMessage[], onCopied: () => void) {
    const options = readCopyOptions();
    const output = h("pre", "mmc-preview", { tabIndex: 0 });
    const info = h("span", "mmc-footnote");
    let text = "";
    let hideNames = settings.store.hideNames;
    let words = "";
    let shown = messages;

    const render = () => {
        text = formatMessages(shown, options);
        output.textContent = text.length > PREVIEW_LIMIT ? `${text.slice(0, PREVIEW_LIMIT)}\n…` : text;
        info.textContent = t(text.length > DISCORD_MESSAGE_LIMIT ? "overLimit" : "characters", { count: number(text.length), limit: number(DISCORD_MESSAGE_LIMIT) });
    };
    const refreshNames = () => {
        shown = hideNames ? withoutNames(messages, words) : messages;
        render();
    };
    const wordField = hiddenWords(value => {
        words = value;
        refreshNames();
    });
    wordField.hidden = !hideNames;
    const option = (label: string, key: "timestamps" | "replies" | "attachments" | "embeds" | "reactions" | "links") =>
        checkbox(label, options[key], value => {
            options[key] = value;
            render();
        });

    const confirm = async () => {
        if (!await writeText(text, messages.length, hideNames)) return;
        dialog.close();
        onCopied();
    };
    refreshNames();

    const dialog = openDialog({
        title: `${t("copy")} (${number(messages.length)})`,
        wide: true,
        body: [
            h("div", "mmc-row", {},
                select(t("format"), copyFormatNames(), options.format, value => {
                    options.format = value as CopyFormat;
                    render();
                }),
                option(t("time"), "timestamps"), option(t("replies"), "replies"), option(t("files"), "attachments"),
                option(t("embeds"), "embeds"), option(t("reactions"), "reactions"), option(t("links"), "links"),
                checkbox(t("hideNames"), hideNames, value => {
                    hideNames = value;
                    wordField.hidden = !value;
                    refreshNames();
                })),
            wordField,
            output
        ],
        actions: [
            info,
            button({
                label: t("saveAsFile"), icon: "download", onClick: () => {
                    const isJson = options.format === "json";
                    saveFile(new File([text], `discord-messages.${isJson ? "json" : "txt"}`, { type: isJson ? "application/json" : "text/plain" }));
                }
            }),
            button({ label: t("copy"), icon: "copy", kind: "primary", title: "Ctrl+Enter", onClick: confirm })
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
        toast(t("nothingSelected"), "error");
        return;
    }
    if (settings.store.showPreview && messages.length > 1) return openPreview(messages, onCopied);
    void writeText(formatMessages(settings.store.hideNames ? withoutNames(messages) : messages, readCopyOptions()), messages.length, settings.store.hideNames).then(copied => copied && onCopied());
}
