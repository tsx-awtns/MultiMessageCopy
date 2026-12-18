// Nexus Realm
// File: ui/dom.ts
// Purpose: Small safe DOM builder that never parses user content as HTML.

import { setTooltip } from "./tooltip";

const SVG_NS = "http://www.w3.org/2000/svg";

const ICONS = {
    check: "M4 12.5 9.5 18 20 7",
    copy: "M9 9h11v11H9zM15 9V4H4v11h5",
    close: "M6 6l12 12M18 6 6 18",
    invert: "M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4",
    clear: "M5 5h14v14H5zM9 12h6",
    all: "M2 12l4 4 8-9M10 15l1 1 9-9",
    download: "M12 4v11M7 11l5 5 5-5M5 20h14",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9v.5",
    mask: "M3 3l18 18M8.5 5.5a4 4 0 0 1 6.8 4.6M4 20c0-3.5 3-6 7-6M15.5 15.5c2.7.8 4.5 2.5 4.5 4.5",
    refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
    chevron: "M6 9l6 6 6-6",
    warning: "M12 4 2.5 20h19zM12 10v4M12 17v.5",
    info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 8v.5"
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 18): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    for (const [key, value] of Object.entries({
        width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
        "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true"
    })) svg.setAttribute(key, String(value));
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
}

type Child = Node | string | null | undefined | false;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], "style">> & { attrs?: Record<string, string>; };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", props: Props<K> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    const { attrs, ...rest } = props;
    if (className) element.className = className;
    Object.assign(element, rest);
    for (const [key, value] of Object.entries(attrs ?? {})) element.setAttribute(key, value);
    element.append(...children.filter((child): child is Node | string => Boolean(child)));
    return element;
}

export interface ButtonOptions {
    label: string;
    icon?: IconName;
    kind?: "primary" | "secondary" | "ghost" | "danger";
    iconOnly?: boolean;
    title?: string;
    onClick(): void;
}

export function button(options: ButtonOptions): HTMLButtonElement {
    const element = h("button", `mmc-button mmc-button-${options.kind ?? "secondary"}${options.iconOnly ? " mmc-button-icon" : ""}`, {
        type: "button",
        attrs: options.iconOnly ? { "aria-label": options.label } : {}
    }, options.icon && icon(options.icon), !options.iconOnly && h("span", "mmc-button-label", {}, options.label));
    const hint = options.title ?? (options.iconOnly && options.label);
    if (hint) setTooltip(element, hint);
    element.addEventListener("click", options.onClick);
    return element;
}

export function setButtonLabel(element: HTMLButtonElement, label: string) {
    const target = element.querySelector(".mmc-button-label");
    if (target && target.textContent !== label) target.textContent = label;
}

export function checkbox(label: string, checked: boolean, onChange: (checked: boolean) => void, hint?: string): HTMLLabelElement {
    const input = h("input", "mmc-check-input", { type: "checkbox", checked });
    input.addEventListener("change", () => onChange(input.checked));
    return h("label", "mmc-check", {}, input, h("span", "mmc-check-box", {}, icon("check", 14)),
        h("span", "mmc-check-text", {}, label, hint && h("small", "", {}, hint)));
}

export function select(label: string, options: Record<string, string>, value: string, onChange: (value: string) => void): HTMLElement {
    const text = h("span", "mmc-select-value", {}, options[value]);
    const trigger = h("button", "mmc-select", { type: "button", attrs: { "aria-label": `${label}: ${options[value]}`, "aria-haspopup": "listbox", "aria-expanded": "false" } }, text, icon("chevron", 16));
    const items = Object.entries(options).map(([key, name]) => {
        const item = h("button", "mmc-option", { type: "button", tabIndex: -1, attrs: { role: "option", "aria-selected": String(key === value) } }, h("span", "", {}, name), icon("check", 16));
        item.addEventListener("click", () => {
            text.textContent = name;
            trigger.setAttribute("aria-label", `${label}: ${name}`);
            for (const other of items) other.setAttribute("aria-selected", String(other === item));
            menu.hidePopover();
            trigger.focus();
            onChange(key);
        });
        return item;
    });
    const menu = h("div", "mmc-menu", { popover: "auto", attrs: { role: "listbox", "aria-label": label } }, ...items);
    const open = () => {
        if (menu.matches(":popover-open")) return;
        menu.showPopover({ source: trigger });
        const box = trigger.getBoundingClientRect();
        const below = innerHeight - box.bottom - 12;
        const above = box.top - 12;
        const up = below < Math.min(menu.scrollHeight + 2, 240) && above > below;
        menu.style.minWidth = `${box.width}px`;
        menu.style.maxHeight = `${Math.min(up ? above : below, 360)}px`;
        menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${up ? box.top - menu.offsetHeight - 4 : box.bottom + 4}px`;
        (items.find(item => item.getAttribute("aria-selected") === "true") ?? items[0]).focus();
    };
    menu.addEventListener("toggle", event => trigger.setAttribute("aria-expanded", String((event as ToggleEvent).newState === "open")));
    trigger.popoverTargetElement = menu;
    trigger.addEventListener("click", event => {
        event.preventDefault();
        if (menu.matches(":popover-open")) menu.hidePopover();
        else open();
    });
    trigger.addEventListener("keydown", event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        open();
    });
    menu.addEventListener("keydown", event => {
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        items[(target + items.length) % items.length].focus();
    });
    return h("span", "mmc-select-wrap", {}, trigger, menu);
}

export function isMenuOpen() {
    return document.querySelector(".mmc-menu:popover-open") !== null;
}
