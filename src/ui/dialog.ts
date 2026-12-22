// Nexus Realm
// File: ui/dialog.ts
// Purpose: Native dialogs that do not depend on Discord's modal system.

import { t } from "../i18n";
import { applyAppearance } from "./appearance";
import { button, h } from "./dom";
import { hideTooltip } from "./tooltip";

export interface DialogHandle {
    element: HTMLDialogElement;
    close(): void;
}

export interface DialogOptions {
    key?: string;
    title: string;
    subtitle?: string;
    wide?: boolean;
    className?: string;
    body: Node[];
    actions: Node[];
    beforeClose?(): boolean;
    onClose?(): void;
}

const openDialogs = new Set<DialogHandle>();
const keyed = new Map<string, DialogHandle>();

export function isDialogOpen() {
    return openDialogs.size > 0;
}

export function closeAllDialogs() {
    for (const dialog of [...openDialogs]) dialog.close();
}

export function openDialog(options: DialogOptions): DialogHandle {
    const same = options.key && keyed.get(options.key);
    if (same) {
        options.onClose?.();
        return same;
    }
    applyAppearance();
    let closed = false;
    const requestClose = () => {
        if (options.beforeClose?.() !== false) handle.close();
    };
    const element = h("dialog", `mmc-dialog${options.wide ? " mmc-dialog-wide" : ""}${options.className ? ` ${options.className}` : ""}`, { attrs: { "aria-label": options.title } },
        h("header", "mmc-dialog-header", {},
            h("div", "", {}, h("h2", "", {}, options.title), options.subtitle && h("p", "", {}, options.subtitle)),
            button({ label: t("close"), icon: "close", kind: "ghost", iconOnly: true, onClick: requestClose })),
        h("div", "mmc-dialog-body", {}, ...options.body),
        h("footer", "mmc-dialog-footer", {}, ...options.actions));

    const handle: DialogHandle = {
        element,
        close() {
            if (closed) return;
            closed = true;
            hideTooltip();
            openDialogs.delete(handle);
            if (options.key) keyed.delete(options.key);
            element.classList.add("mmc-leaving");
            setTimeout(() => {
                element.close();
                element.remove();
            }, 140);
            options.onClose?.();
        }
    };

    element.addEventListener("cancel", event => {
        event.preventDefault();
        requestClose();
    });
    element.addEventListener("pointerdown", event => {
        if (event.target === element) requestClose();
    });
    for (const type of ["keydown", "keyup", "keypress", "paste", "click"]) {
        element.addEventListener(type, event => event.stopPropagation());
    }

    document.body.append(element);
    element.showModal();
    hideTooltip();
    openDialogs.add(handle);
    if (options.key) keyed.set(options.key, handle);
    return handle;
}
