// Nexus Realm
// File: ui/toast.ts
// Purpose: Short status messages above every Discord layer.

import { h, icon } from "./dom";

export type ToastKind = "success" | "error" | "info";

const KIND_ICONS = { success: "check", error: "warning", info: "info" } as const;

let host: HTMLElement | null = null;

export function toast(message: string, kind: ToastKind = "info", duration = 3500) {
    host ??= h("div", "mmc-toasts", { attrs: { popover: "manual", role: "status", "aria-live": "polite" } });
    if (!host.isConnected) document.body.append(host);
    if (host.matches(":popover-open")) host.hidePopover();
    host.showPopover();

    for (const old of [...host.children].slice(0, -2)) old.remove();
    const item = h("div", `mmc-toast mmc-toast-${kind}`, {}, icon(KIND_ICONS[kind], 16), h("span", "", {}, message));
    host.append(item);
    setTimeout(() => {
        item.classList.add("mmc-leaving");
        setTimeout(() => item.remove(), 160);
    }, duration);
}

export function removeToasts() {
    host?.remove();
    host = null;
}
