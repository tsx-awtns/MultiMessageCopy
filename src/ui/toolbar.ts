// Nexus Realm
// File: ui/toolbar.ts
// Purpose: Selection bar that takes the place of the chat header, so no message is covered.

import { copyFormatNames } from "../core/copyFormats";
import { count as number, t } from "../i18n";
import { button, h, select, setButtonLabel } from "./dom";
import { hideTooltip, setTooltip } from "./tooltip";

export interface ToolbarActions {
    selectAll(): void;
    invert(): void;
    clear(): void;
    copy(): void;
    export(): void;
    image(): void;
    exit(): void;
    setFormat(format: string): void;
    setHideNames(hide: boolean): void;
}

export interface ToolbarState {
    count: number;
    busy: boolean;
    limit: number;
    hasAnchor: boolean;
}

export interface Toolbar {
    update(state: ToolbarState): void;
    remove(): void;
}

const CHAT_SELECTOR = '[data-list-id="chat-messages"]';

function findHeader(chat: DOMRect): DOMRect | undefined {
    return [...document.querySelectorAll("section")]
        .map(section => section.getBoundingClientRect())
        .find(box => box.height >= 36 && box.height <= 72 && Math.abs(box.bottom - chat.top) <= 8 && box.left <= chat.left + 8 && box.right >= chat.right - 8);
}

export function createToolbar(format: string, hideNames: boolean, actions: ToolbarActions): Toolbar {
    const count = h("span", "mmc-count", {}, "0");
    const [beforeCount, afterCount] = t("selected", { count: "\n" }).split("\n");
    const hint = h("span", "mmc-hint");
    const all = button({ label: t("selectAll"), icon: "all", kind: "ghost", onClick: actions.selectAll });
    const invert = button({ label: `${t("invert")} (Ctrl+I)`, icon: "invert", kind: "ghost", iconOnly: true, onClick: actions.invert });
    const clear = button({ label: `${t("clear")} (Ctrl+D)`, icon: "clear", kind: "ghost", iconOnly: true, onClick: actions.clear });
    const save = button({ label: t("export"), icon: "download", title: `${t("export")} (Ctrl+E)`, onClick: actions.export });
    const names = button({
        label: t("hideNames"), icon: "mask", kind: "ghost", iconOnly: true, title: t("hideNamesTip"), onClick() {
            const hide = names.getAttribute("aria-pressed") !== "true";
            showNames(hide);
            actions.setHideNames(hide);
        }
    });
    const showNames = (hide: boolean) => names.setAttribute("aria-pressed", String(hide));
    showNames(hideNames);
    const image = button({ label: t("image"), icon: "image", title: `${t("image")} (Ctrl+P)`, onClick: actions.image });
    const copy = button({ label: t("copy"), icon: "copy", kind: "primary", title: `${t("copy")} (Ctrl+C)`, onClick: actions.copy });
    const element = h("div", "mmc-toolbar", { attrs: { role: "toolbar", "aria-label": t("selectedMessages") } },
        h("div", "mmc-toolbar-status", {}, h("span", "mmc-count-wrap", { attrs: { "aria-live": "polite" } }, beforeCount, count, afterCount), hint),
        h("div", "mmc-toolbar-group", {}, all, invert, clear),
        h("div", "mmc-toolbar-group", {}, names, select(t("format"), copyFormatNames(), format, actions.setFormat), image, save, copy),
        button({ label: `${t("close")} (Esc)`, icon: "close", kind: "ghost", iconOnly: true, onClick: actions.exit }));

    const place = () => {
        const list = document.querySelector(CHAT_SELECTOR);
        const chat = (list?.closest("main") ?? list)?.getBoundingClientRect();
        if (!chat?.width) return;
        const header = findHeader(chat);
        const box = header ?? new DOMRect(chat.left + 8, chat.top + 8, chat.width - 16, 48);
        element.toggleAttribute("data-floating", !header);
        element.style.left = `${box.left}px`;
        element.style.top = `${box.top}px`;
        element.style.width = `${box.width}px`;
        element.style.height = `${box.height}px`;
    };
    const resize = new ResizeObserver(place);
    const chat = document.querySelector(CHAT_SELECTOR);
    if (chat) resize.observe(chat);
    window.addEventListener("resize", place);
    document.body.append(element);
    place();

    return {
        update({ count: size, busy, limit, hasAnchor }) {
            const value = number(size);
            if (count.textContent !== value) {
                count.textContent = value;
                count.getAnimations().forEach(animation => animation.cancel());
                count.classList.remove("mmc-bump");
                void count.offsetWidth;
                count.classList.add("mmc-bump");
            }
            hint.textContent = busy ? `${t("loading")}…` : t(hasAnchor ? "hintRange" : "hintStart");
            setTooltip(hint, hint.textContent);
            element.toggleAttribute("data-busy", busy);
            setButtonLabel(all, t(busy ? "stop" : "selectAll"));
            setTooltip(all, busy ? t("stop") : `${t("selectAllTip", { limit: number(limit) })} (Ctrl+A)`);
            for (const item of [clear, image, save, copy]) item.disabled = busy || size === 0;
            invert.disabled = busy;
        },
        remove() {
            hideTooltip();
            resize.disconnect();
            window.removeEventListener("resize", place);
            element.classList.add("mmc-leaving");
            setTimeout(() => element.remove(), 180);
        }
    };
}
