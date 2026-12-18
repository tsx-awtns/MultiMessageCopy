// Nexus Realm
// File: ui/appearance.ts
// Purpose: Publishes accent and animation choices to the stylesheet and follows theme changes.

import { getThemeGradient } from "../platform";
import settings from "../settings";
import { readThemeAccent } from "./themeAccent";

const PROPERTIES = { base: "--mmc-accent", hover: "--mmc-accent-hover", text: "--mmc-on-accent" } as const;

let observer: MutationObserver | null = null;
let timer = 0;

export function applyAppearance() {
    const { body } = document;
    const choice = settings.store.accentColor as string;
    body.dataset.mmcAccent = choice;
    body.dataset.mmcMotion = settings.store.animationSpeed as string;
    const accent = choice === "theme" ? readThemeAccent(getThemeGradient()) : null;
    for (const key of ["base", "hover", "text"] as const) {
        if (accent) body.style.setProperty(PROPERTIES[key], accent[key]);
        else body.style.removeProperty(PROPERTIES[key]);
    }
}

export function watchAppearance() {
    applyAppearance();
    observer = new MutationObserver(() => {
        clearTimeout(timer);
        timer = window.setTimeout(applyAppearance, 250);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
}

export function removeAppearance() {
    observer?.disconnect();
    observer = null;
    clearTimeout(timer);
    delete document.body.dataset.mmcAccent;
    delete document.body.dataset.mmcMotion;
    for (const property of Object.values(PROPERTIES)) document.body.style.removeProperty(property);
}
