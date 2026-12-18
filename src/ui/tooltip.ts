// Nexus Realm
// File: ui/tooltip.ts
// Purpose: Hover and focus hints in the colors of the Discord theme.

const DELAY_MS = 350;
const GAP = 8;

const texts = new WeakMap<HTMLElement, string>();
let host: HTMLElement | null = null;
let owner: HTMLElement | null = null;
let timer = 0;

export function hideTooltip() {
    clearTimeout(timer);
    owner = null;
    if (host?.matches(":popover-open")) host.hidePopover();
    window.removeEventListener("keydown", hideTooltip, true);
    window.removeEventListener("wheel", hideTooltip, true);
}

function show(target: HTMLElement) {
    const text = texts.get(target);
    if (!text || !target.isConnected || owner !== target) return;
    if (!host) {
        host = document.createElement("div");
        host.className = "mmc-tooltip";
        host.popover = "manual";
        host.setAttribute("role", "tooltip");
    }
    if (!host.isConnected) document.body.append(host);
    host.textContent = text;
    if (host.matches(":popover-open")) host.hidePopover();
    host.showPopover();
    const box = target.getBoundingClientRect();
    const below = box.bottom + GAP + host.offsetHeight <= innerHeight - GAP;
    const left = box.left + (box.width - host.offsetWidth) / 2;
    host.style.left = `${Math.max(GAP, Math.min(left, innerWidth - host.offsetWidth - GAP))}px`;
    host.style.top = `${below ? box.bottom + GAP : box.top - GAP - host.offsetHeight}px`;
    window.addEventListener("keydown", hideTooltip, true);
    window.addEventListener("wheel", hideTooltip, { capture: true, passive: true });
}

export function setTooltip(element: HTMLElement, text: string) {
    const isNew = !texts.has(element);
    texts.set(element, text);
    if (owner === element && host?.matches(":popover-open")) show(element);
    if (!isNew) return;
    const start = (delay: number) => {
        hideTooltip();
        owner = element;
        timer = window.setTimeout(() => show(element), delay);
    };
    element.addEventListener("pointerenter", () => start(DELAY_MS));
    element.addEventListener("focus", () => element.matches(":focus-visible") && start(0));
    for (const type of ["pointerleave", "pointerdown", "blur"]) element.addEventListener(type, hideTooltip);
}

export function removeTooltip() {
    hideTooltip();
    host?.remove();
    host = null;
}
