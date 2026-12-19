// Nexus Realm
// File: ui/imageDialog.ts
// Purpose: Preview, copy and save the selected messages as one or more pictures.

import { saveFile } from "@utils/web";

import { MAX_IMAGE_MESSAGES } from "../constants";
import { anonymizeMessages, splitWords } from "../core/anonymize";
import { sortById } from "../core/ids";
import { formatDate, formatSize } from "../core/text";
import { createTicker } from "../export/context";
import { buildDocument } from "../export/document";
import { renderImageHtml } from "../export/formats/html";
import { drawPage, type ImagePage, openImageBook } from "../export/imageBook";
import { count, errorText, t } from "../i18n";
import { Native } from "../nativeBridge";
import { describeChannel, getKnownPeople } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, select } from "./dom";
import { hiddenWords } from "./hiddenWords";
import { readImageStyle } from "./imageStyle";
import { playSound } from "./sound";
import { toast } from "./toast";

const RENDER_DELAY_MS = 350;

interface Preview {
    messages: ChatMessage[];
    hideNames: boolean;
    first: ImagePage;
    draw(start: number, signal: AbortSignal): Promise<ImagePage>;
}

export function openImageDialog(input: ChatMessage[], onDone: () => void) {
    const native = Native;
    if (!native) return toast(t("desktopOnly"), "error");
    if (!input.length) return toast(t("nothingSelected"), "error");

    const messages = sortById(input);
    const people = getKnownPeople(messages[0].channelId, messages);
    const control = new AbortController();
    let style = settings.store.imageStyle as string;
    let hideNames = settings.store.hideNames;
    let reactions = true;
    let words = "";
    let preview: Preview | null = null;
    let saving: AbortController | null = null;
    let previewing: AbortController | null = null;
    let previewUrl = "";
    let timer = 0;
    let version = 0;
    let running = false;

    const picture = h("img", "mmc-image", { alt: t("image"), hidden: true });
    const status = h("p", "mmc-image-status", { attrs: { role: "status" } }, `${t("creatingImage")}…`);
    const frame = h("div", "mmc-image-frame", { tabIndex: 0, attrs: { role: "region", "aria-label": t("image") } }, status, picture);
    const info = h("span", "mmc-footnote", { attrs: { role: "status" } });
    const note = h("p", "mmc-image-note");

    const hasMore = () => preview ? preview.first.messages.length < messages.length : messages.length > MAX_IMAGE_MESSAGES;
    const isCut = () => Boolean(preview?.first.cut);
    const describePreview = () => hasMore() ? t("firstImage") : preview ? formatSize(preview.first.png.byteLength) : "";
    const update = () => {
        const long = hasMore() || isCut();
        save.hidden = long || Boolean(saving);
        copy.hidden = long || Boolean(saving);
        saveAll.hidden = !long || Boolean(saving);
        cancel.hidden = !saving;
        note.hidden = !long;
        note.textContent = isCut() ? t("imageTooLong") : t("imageLimit", { limit: count(MAX_IMAGE_MESSAGES) });
        save.disabled = copy.disabled = saveAll.disabled = !preview;
        options.inert = wordField.inert = Boolean(saving);
        frame.toggleAttribute("data-busy", !preview);
    };
    const prepare = async (signal: AbortSignal): Promise<Preview> => {
        const shown = (hideNames ? anonymizeMessages(messages, splitWords(words), people) : messages).map(message => reactions ? message : { ...message, reactions: [] });
        const colors = readImageStyle(style);
        const avatarColors = new Map<string, string>();
        const draw = (start: number, signal: AbortSignal) => drawPage(shown, start, async batch => {
            const html = await renderImageHtml(batch, colors, createTicker(signal), avatarColors);
            signal.throwIfAborted();
            const jobId = crypto.randomUUID();
            const stop = () => void native.cancelImage(jobId);
            signal.addEventListener("abort", stop, { once: true });
            const result = await native.renderImage(html, jobId).finally(() => signal.removeEventListener("abort", stop));
            signal.throwIfAborted();
            if (!result.ok) throw new Error(result.error);
            return { ...result.value, png: new Uint8Array(result.value.png) };
        });
        return { messages: shown, hideNames, first: await draw(0, signal), draw };
    };
    const render = async () => {
        if (running) return;
        running = true;
        const current = version;
        previewing = new AbortController();
        try {
            const result = await prepare(previewing.signal);
            if (control.signal.aborted || current !== version) return;
            preview = result;
            URL.revokeObjectURL(previewUrl);
            previewUrl = URL.createObjectURL(new Blob([result.first.png], { type: "image/png" }));
            picture.src = previewUrl;
            picture.hidden = false;
            status.hidden = true;
            info.textContent = describePreview();
            update();
        } catch (error) {
            if (control.signal.aborted || current !== version) return;
            picture.hidden = true;
            status.hidden = false;
            status.textContent = errorText(error);
            frame.removeAttribute("data-busy");
        } finally {
            running = false;
            if (!control.signal.aborted && current !== version && !timer) void render();
        }
    };
    const refresh = () => {
        version++;
        preview = null;
        previewing?.abort();
        update();
        clearTimeout(timer);
        timer = window.setTimeout(() => {
            timer = 0;
            void render();
        }, RENDER_DELAY_MS);
    };
    const saveBook = async (source: Preview) => {
        const { signal } = saving = new AbortController();
        update();
        try {
            const book = openImageBook(createTicker(signal));
            await book.add(source.first);
            let images = 1;
            let { cut } = source.first;
            let drawn = source.first.messages.length;
            while (drawn < source.messages.length) {
                info.textContent = `${t("messages")}: ${count(drawn)} / ${count(source.messages.length)}`;
                const page = await source.draw(drawn, signal);
                signal.throwIfAborted();
                await book.add(page);
                images++;
                cut ||= page.cut;
                drawn += page.messages.length;
            }
            info.textContent = `${t("packing")}…`;
            const channel = describeChannel(messages[0].channelId);
            const doc = buildDocument({
                channel: source.hideNames ? { id: "", name: "Chat", type: channel.type, recipientNames: [] } : channel,
                messages: source.messages,
                source: "selection",
                complete: true,
                anonymous: source.hideNames
            });
            const file = await book.finish(doc);
            saveFile(file);
            playSound("copy");
            info.textContent = `${t("imagesSaved", { count: count(images) })} ${formatSize(file.size)}`;
            toast(cut ? t("imageTooLong") : t("imagesSaved", { count: count(images) }), "success");
        } catch (error) {
            if (signal.aborted) {
                info.textContent = describePreview();
                return;
            }
            info.textContent = "";
            playSound("error");
            toast(errorText(error), "error");
        } finally {
            saving = null;
            update();
        }
    };

    const save = button({
        label: t("saveImage"), icon: "download", onClick() {
            if (!preview) return;
            saveFile(new File([preview.first.png], `discord-messages ${formatDate(new Date(), "YYYY-MM-DD HH-mm-ss")}.png`, { type: "image/png" }));
        }
    });
    const saveAll = button({
        label: t("saveImages"), icon: "download", kind: "primary", onClick() {
            if (preview && !saving) void saveBook(preview);
        }
    });
    const cancel = button({ label: t("cancel"), onClick: () => saving?.abort() });
    const copy = button({
        label: t("copyImage"), icon: "copy", kind: "primary", async onClick() {
            if (!preview) return;
            copy.disabled = true;
            const result = await native.copyImage(preview.first.png);
            copy.disabled = !preview;
            if (!result.ok) {
                playSound("error");
                toast(`${t("clipboardFailed")} ${result.error}`, "error");
                return;
            }
            playSound("copy");
            toast(t("imageCopied"), "success");
            dialog.close();
            onDone();
        }
    });
    const wordField = hiddenWords(value => {
        words = value;
        refresh();
    });
    wordField.hidden = !hideNames;
    const options = h("div", "mmc-row", {},
        select(t("colors"), { theme: t("discordTheme"), light: t("light"), dark: t("dark") }, style, value => {
            style = value;
            settings.store.imageStyle = value;
            refresh();
        }),
        checkbox(t("reactions"), reactions, value => {
            reactions = value;
            refresh();
        }),
        checkbox(t("hideNames"), hideNames, value => {
            hideNames = value;
            wordField.hidden = !value;
            refresh();
        }));

    const dialog = openDialog({
        title: `${t("image")} (${count(messages.length)})`,
        wide: true,
        body: [options, wordField, note, frame],
        actions: [info, save, copy, saveAll, cancel],
        beforeClose() {
            if (!saving) return true;
            toast(t("exportRunning"), "info");
            return false;
        },
        onClose() {
            control.abort();
            previewing?.abort();
            saving?.abort();
            clearTimeout(timer);
            setTimeout(() => URL.revokeObjectURL(previewUrl), 1000);
        }
    });
    update();
    void render();
}
