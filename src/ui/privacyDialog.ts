// Nexus Realm
// File: ui/privacyDialog.ts
// Purpose: Shows the bundled privacy policy and what MultiMessageCopy stored, in the look of the installer.

import { dateLocale, getLanguage, t } from "../i18n";
import type { TextKey } from "../i18n/en";
import { LANGUAGE_NAMES } from "../i18n/languages";
import { choosePolicy } from "../privacy";
import { POLICY_DATE, POLICY_ORIGINAL, POLICY_VERSION } from "../privacy/documents";
import { deleteStoredData, readStoredData, type StoredAmount, type StoredKind } from "../privacy/storedData";
import settings, { LABELS } from "../settings";
import { openDialog } from "./dialog";
import { button, h } from "./dom";

const POLICY_DIALOG = "privacy-policy";
const DATA_DIALOG = "privacy-data";

const GLYPHS = { policy: "\ue8a5", options: "\ue713", stored: "\ueda2", connections: "\ue774" } as const;
const PRIVACY_OPTIONS = ["hideNames", "includeAuthorIds", "includeMessageLinks", "includeMentionsAsText", "selectAllLoadsHistory", "checkForUpdates", "showUpdateNotifications"] as const;
const STORED: Record<StoredKind, [TextKey, TextKey]> = {
    exports: ["lastExports", "lastExportsHint"],
    logs: ["setupLogs", "setupLogsHint"],
    backups: ["setupBackups", "setupBackupsHint"],
    temp: ["tempFiles", "tempFilesHint"]
};

const isWindows = () => navigator.userAgent.includes("Windows");
const glyph = (name: keyof typeof GLYPHS) => isWindows() && h("span", "mmc-glyph", { attrs: { "aria-hidden": "true" } }, GLYPHS[name]);

function formatBytes(bytes: number): string {
    const [value, unit] = bytes < 1024 ** 2 ? [bytes / 1024, "KB"] : [bytes / 1024 ** 2, "MB"];
    return `${value.toLocaleString(dateLocale(), { maximumFractionDigits: 1 })} ${unit}`;
}

function applyAccent(element: HTMLElement, accent?: string) {
    if (!accent) return;
    const [red, green, blue] = [1, 3, 5].map(start => Number.parseInt(accent.slice(start, start + 2), 16) * 0.85);
    element.style.setProperty("--mmc-system", accent);
    element.style.setProperty("--mmc-on-system", 0.299 * red + 0.587 * green + 0.114 * blue > 150 ? "#000" : "#fff");
}

function group(title: string, icon: keyof typeof GLYPHS, ...children: (Node | false)[]) {
    return h("section", "mmc-group", {}, h("h3", "", {}, glyph(icon), title), ...children);
}

function row(title: string, detail: string, ...end: (Node | string)[]) {
    return h("li", "", {}, h("div", "", {}, h("span", "mmc-list-title", {}, title), h("small", "", {}, detail)), ...end);
}

function policyText(language: string) {
    const { policy, isFallback, language: shown } = choosePolicy(language);
    const sections = policy.sections.map(section => h("section", "", { attrs: { tabindex: "-1" } }, h("h3", "", {}, section.title),
        ...section.blocks.map(block => block.p ? h("p", "", {}, block.p) : h("ul", "", {}, ...block.ul!.map(item => h("li", "", {}, item))))));
    const contents = h("nav", "mmc-contents", { attrs: { "aria-label": policy.title } }, ...policy.sections.map((section, index) => {
        const entry = h("button", "", { type: "button" }, section.title);
        entry.addEventListener("click", () => {
            sections[index].scrollIntoView({ block: "start" });
            sections[index].focus({ preventScroll: true });
        });
        return entry;
    }));
    return h("div", "mmc-policy", { lang: shown }, contents,
        h("article", "", {},
            isFallback && h("p", "mmc-note", { lang: getLanguage() }, `${t("documentFallback")} ${t("privacySummary")}`),
            h("p", "", {}, policy.intro), ...sections));
}

export function openPrivacyPolicy() {
    const date = new Date(`${POLICY_DATE}T12:00:00`).toLocaleDateString(dateLocale(), { dateStyle: "long" });
    let content = policyText(getLanguage());
    const start = choosePolicy(getLanguage()).language;
    const switches = (start === POLICY_ORIGINAL ? [] : [start, POLICY_ORIGINAL]).map(language => {
        const choice = button({
            label: LANGUAGE_NAMES[language] ?? "English", kind: "ghost", onClick() {
                const next = policyText(language);
                content.replaceWith(next);
                content = next;
                for (const other of switches) other.setAttribute("aria-pressed", String(other === choice));
                dialog.element.querySelector(".mmc-dialog-body")?.scrollTo(0, 0);
            }
        });
        choice.lang = language;
        choice.setAttribute("aria-pressed", String(language === start));
        return choice;
    });
    const dialog = openDialog({
        key: POLICY_DIALOG,
        title: t("privacyPolicy"),
        subtitle: `MultiMessageCopy · ${t("documentVersion", { version: POLICY_VERSION, date })}`,
        wide: true,
        className: "mmc-native",
        body: [content],
        actions: [h("div", "mmc-languages", { attrs: { role: "group", "aria-label": t("language") } }, ...switches), button({ label: t("close"), kind: "primary", onClick: () => dialog.close() })]
    });
    void readStoredData().then(({ accent }) => applyAccent(dialog.element, accent)).catch(() => { });
}

const amountOf = ({ count, bytes }: StoredAmount) => count ? `${count.toLocaleString(dateLocale())}${bytes === undefined ? "" : ` (${formatBytes(bytes)})`}` : t("nothingStored");

function storedRow(item: StoredAmount, refresh: () => void): HTMLElement {
    const [title, hint] = STORED[item.kind];
    const detail = [t(hint), item.folder].filter(Boolean).join(" ");
    const amount = h("span", "mmc-amount", {}, amountOf(item));
    if (!item.count) return row(t(title), detail, amount);
    const ask = button({
        label: t("remove"), title: `${t("remove")}: ${t(title)}`, onClick() {
            const question = h("div", "mmc-question", { attrs: { role: "alertdialog", "aria-label": t("remove"), tabindex: "-1" } },
                h("p", "", {}, t("confirmRemove", { what: t(title), amount: amountOf(item) })),
                h("div", "mmc-row", {},
                    button({ label: t("cancel"), onClick: refresh }),
                    button({ label: t("remove"), kind: "danger", async onClick() {
                        for (const control of question.querySelectorAll("button")) control.disabled = true;
                        try {
                            await deleteStoredData(item.kind);
                            refresh();
                        } catch (error) {
                            const reason = error instanceof Error ? error.message : String(error);
                            question.replaceChildren(h("p", "", { attrs: { role: "alert" } }, t("removeFailed", { error: reason === "BUSY" ? t("alreadyRunning") : reason })),
                                button({ label: t("close"), onClick: refresh }));
                        }
                    } })));
            line.append(question);
            ask.disabled = true;
            question.focus();
        }
    });
    const line = row(t(title), detail, amount, ask);
    return line;
}

export async function openPrivacyData() {
    const stored = h("ul", "mmc-list", { attrs: { "aria-live": "polite" } }, h("li", "", {}, `${t("loading")}…`));
    const refresh = async () => {
        const { items, accent } = await readStoredData();
        applyAccent(dialog.element, accent);
        stored.replaceChildren(...items.map(item => storedRow(item, () => void refresh())),
            row(t("exportedFiles"), t("exportedFilesHint")), row(t("pluginSettings"), t("pluginSettingsHint")));
    };
    const options = PRIVACY_OPTIONS.map(name => h("li", "", {}, h("span", "mmc-list-title", {}, LABELS[name]!()), h("span", "mmc-amount", {}, t(settings.store[name] ? "on" : "off"))));
    const dialog = openDialog({
        key: DATA_DIALOG,
        title: t("privacyData"),
        subtitle: "MultiMessageCopy",
        wide: true,
        className: "mmc-native",
        body: [
            h("p", "mmc-lead", {}, t("privacySummary")),
            group(t("privacyOptions"), "options", h("p", "", {}, t("privacyOptionsHint")), h("ul", "mmc-list", {}, ...options)),
            group(t("storedHere"), "stored", stored),
            group(t("connections"), "connections", h("ul", "mmc-list", {}, row("Discord", t("connectionDiscord")), row("GitHub", t("connectionGithub"))))
        ],
        actions: [button({ label: t("privacyPolicy"), onClick: openPrivacyPolicy }), button({ label: t("close"), kind: "primary", onClick: () => dialog.close() })]
    });
    await refresh();
}
