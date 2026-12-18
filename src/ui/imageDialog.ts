// Nexus Realm
// File: ui/imageDialog.ts
// Purpose: Preview, copy and save the selected messages as one picture.

import { saveFile } from "@utils/web";

import { MAX_IMAGE_MESSAGES } from "../constants";
import { anonymizeMessages, splitWords } from "../core/anonymize";
import { sortById } from "../core/ids";
import { formatDate, formatSize } from "../core/text";
import { createTicker } from "../export/context";
import { renderImageHtml } from "../export/formats/html";
import { Native } from "../nativeBridge";
import { count, errorText, t } from "../i18n";
import { getKnownPeople } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { openDialog } from "./dialog";
import { button, checkbox, h, select } from "./dom";
import { hiddenWords } from "./hiddenWords";
import { readImageStyle } from "./imageStyle";
import { playSound } from "./sound";
import { toast } from "./toast";

const RENDER_DELAY_MS = 350;

export function openImageDialog(input: ChatMessage[], onDone: () => void) {
    const native = Native;
    if (!native) return toast(t("desktopOnly"), "error");
    if (!input.length) return toast(t("nothingSelected"), "error");
    if (input.length > MAX_IMAGE_MESSAGES) return toast(t("imageLimit", { limit: count(MAX_IMAGE_MESSAGES) }), "error");

    const messages = sortById(input);
    const people = getKnownPeople(messages[0].channelId, messages);
    const control = new AbortController();
    let style = settings.store.imageStyle as string;
    let hideNames = settings.store.hideNames;
    let reactions = true;
    let words = "";
    let png: Uint8Array<ArrayBuffer> | null = null;
    let previewUrl = "";
    let timer = 0;
    let version = 0;
    let running = false;

    const picture = h("img", "mmc-image", { alt: t("image"), hidden: true });
    const status = h("p", "mmc-image-status", { attrs: { role: "status" } }, `${t("creatingImage")}…`);
    const frame = h("div", "mmc-image-frame", { tabIndex: 0, attrs: { role: "region", "aria-label": t("image") } }, status, picture);
    const info = h("span", "mmc-footnote");

    const setReady = (data: Uint8Array<ArrayBuffer> | null) => {
        png = data;
        save.disabled = copy.disabled = !data;
        frame.toggleAttribute("data-busy", !data);
    };
    const render = async () => {
        if (running) return;
        running = true;
        const current = version;
        try {
            const shown = (hideNames ? anonymizeMessages(messages, splitWords(words), people) : messages).map(message => reactions ? message : { ...message, reactions: [] });
            const html = await renderImageHtml(shown, readImageStyle(style), createTicker(control.signal));
            const result = await native.renderImage(html);
            if (control.signal.aborted || current !== version) return;
            if (!result.ok) throw new Error(result.error);
            const data = new Uint8Array(result.value);
            URL.revokeObjectURL(previewUrl);
            previewUrl = URL.createObjectURL(new Blob([data], { type: "image/png" }));
            picture.src = previewUrl;
            picture.hidden = false;
            status.hidden = true;
            info.textContent = formatSize(data.byteLength);
            setReady(data);
        } catch (error) {
            if (control.signal.aborted || current !== version) return;
            picture.hidden = true;
            status.hidden = false;
            status.textContent = errorText(error);
            frame.removeAttribute("data-busy");
        } finally {
            running = false;
            if (!control.signal.aborted && current !== version) void render();
        }
    };
    const refresh = () => {
        version++;
        setReady(null);
        clearTimeout(timer);
        timer = window.setTimeout(render, RENDER_DELAY_MS);
    };

    const save = button({
        label: t("saveImage"), icon: "download", onClick() {
            if (!png) return;
            saveFile(new File([png], `discord-messages ${formatDate(new Date(), "YYYY-MM-DD HH-mm-ss")}.png`, { type: "image/png" }));
        }
    });
    const copy = button({
        label: t("copyImage"), icon: "copy", kind: "primary", async onClick() {
            if (!png) return;
            copy.disabled = true;
            const result = await native.copyImage(png);
            copy.disabled = !png;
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

    const dialog = openDialog({
        title: `${t("image")} (${count(messages.length)})`,
        wide: true,
        body: [
            h("div", "mmc-row", {},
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
                })),
            wordField,
            frame
        ],
        actions: [info, save, copy],
        onClose() {
            control.abort();
            clearTimeout(timer);
            setTimeout(() => URL.revokeObjectURL(previewUrl), 1000);
        }
    });
    setReady(null);
    void render();
}
