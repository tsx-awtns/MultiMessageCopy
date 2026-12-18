// Nexus Realm
// File: ui/toolbar.ts
// Purpose: Selection bar that takes the place of the chat header, so no message is covered.

import { COPY_FORMATS } from "../core/copyFormats";
import { button, h, select, setButtonLabel } from "./dom";

export interface ToolbarActions {
    selectAll(): void;
    invert(): void;
    clear(): void;
    copy(): void;
    export(): void;
    exit(): void;
    setFormat(format: string): void;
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

export function createToolbar(format: string, actions: ToolbarActions): Toolbar {
    const count = h("span", "mmc-count", {}, "0");
    const hint = h("span", "mmc-hint");
    const all = button({ label: "Select all", icon: "all", kind: "ghost", onClick: actions.selectAll });
    const invert = button({ label: "Invert selection (Ctrl+I)", icon: "invert", kind: "ghost", iconOnly: true, onClick: actions.invert });
    const clear = button({ label: "Clear selection (Ctrl+D)", icon: "clear", kind: "ghost", iconOnly: true, onClick: actions.clear });
    const save = button({ label: "Export", icon: "download", title: "Export the selected messages (Ctrl+E)", onClick: actions.export });
    const copy = button({ label: "Copy", icon: "copy", kind: "primary", title: "Copy (Ctrl+C)", onClick: actions.copy });
    const element = h("div", "mmc-toolbar", { attrs: { role: "toolbar", "aria-label": "Selected messages" } },
        h("div", "mmc-toolbar-status", {}, h("span", "mmc-count-wrap", { attrs: { "aria-live": "polite" } }, count, " selected"), hint),
        h("div", "mmc-toolbar-group", {}, all, invert, clear),
        h("div", "mmc-toolbar-group", {}, select("Copy format", COPY_FORMATS, format, actions.setFormat), save, copy),
        button({ label: "Exit (Esc)", icon: "close", kind: "ghost", iconOnly: true, onClick: actions.exit }));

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
            const value = size.toLocaleString();
            if (count.textContent !== value) {
                count.textContent = value;
                count.getAnimations().forEach(animation => animation.cancel());
                count.classList.remove("mmc-bump");
                void count.offsetWidth;
                count.classList.add("mmc-bump");
            }
            hint.textContent = busy ? "Loading messages…" : hasAnchor ? "Shift+click selects everything between" : "Click a message to start";
            element.toggleAttribute("data-busy", busy);
            setButtonLabel(all, busy ? "Stop" : "Select all");
            all.title = busy ? "Stop loading" : `Select the newest ${limit.toLocaleString()} messages (Ctrl+A). Change the limit in the plugin settings.`;
            for (const item of [clear, save, copy]) item.disabled = busy || size === 0;
            invert.disabled = busy;
        },
        remove() {
            resize.disconnect();
            window.removeEventListener("resize", place);
            element.classList.add("mmc-leaving");
            setTimeout(() => element.remove(), 180);
        }
    };
}
