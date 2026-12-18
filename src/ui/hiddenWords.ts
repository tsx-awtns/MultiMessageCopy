// Nexus Realm
// File: ui/hiddenWords.ts
// Purpose: Text field for extra words that must not appear when names are hidden.

import { t } from "../i18n";
import { h } from "./dom";

export function hiddenWords(onChange: (value: string) => void): HTMLElement {
    const input = h("input", "mmc-input", { type: "text", placeholder: t("hideWordsExample"), spellcheck: false });
    input.addEventListener("input", () => onChange(input.value));
    return h("label", "mmc-hidden-words", {}, h("span", "", {}, t("hideWords")), input,
        h("small", "", {}, t("hideWordsHint")));
}
