// Nexus Realm
// File: settings.tsx
// Purpose: All user-facing options of the plugin.

import { MAX_SELECTION } from "./constants";
import { copyFormatNames } from "./core/copyFormats";
import { connectLanguage, count, t } from "./i18n";
import type { TextKey } from "./i18n/en";
import { LANGUAGE_NAMES } from "./i18n/languages";
import { applyAppearance } from "./ui/appearance";
import { PrivacyPanel } from "./ui/PrivacyPanel";
import { UpdaterPanel } from "./ui/UpdaterPanel";
import { definePluginSettings, LocaleStore, OptionType } from "./vencord";

const settings = definePluginSettings({
    updater: {
        type: OptionType.COMPONENT,
        component: () => <UpdaterPanel />
    },
    privacy: {
        type: OptionType.COMPONENT,
        component: () => <PrivacyPanel />
    },
    language: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "", value: "auto", default: true },
            ...Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ label, value }))
        ]
    },
    selectAllLimit: {
        type: OptionType.NUMBER,
        description: "",
        default: 100,
        min: 1,
        max: MAX_SELECTION,
        isValid: (value: number | string) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= MAX_SELECTION || t("limitRange", { min: 1, max: count(MAX_SELECTION) })
    },
    selectAllLoadsHistory: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeSystemMessages: {
        type: OptionType.BOOLEAN,
        description: "",
        default: false
    },
    exitAfterCopy: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    preventDuplicateCopies: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    showPreview: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    copyFormat: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "Plain", value: "plain", default: true },
            { label: "Discord", value: "discord" },
            { label: "WhatsApp", value: "whatsapp" },
            { label: "Markdown", value: "markdown" },
            { label: "Compact", value: "compact" },
            { label: "JSON", value: "json" },
            { label: "Custom", value: "custom" }
        ]
    },
    customTemplate: {
        type: OptionType.STRING,
        description: "",
        default: "{author} ({date}): {content}"
    },
    separatorStyle: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "Blank line", value: "blank", default: true },
            { label: "Horizontal line (---)", value: "line" },
            { label: "New line only", value: "compact" }
        ]
    },
    dateFormat: {
        type: OptionType.STRING,
        description: "",
        default: "DD.MM.YYYY, HH:mm:ss"
    },
    mediaFormat: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "Inline with the text", value: "inline" },
            { label: "On separate lines", value: "separate", default: true },
            { label: "Collected at the end", value: "end" }
        ]
    },
    includeTimestamps: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeReplies: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeAttachments: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeEmbeds: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeStickers: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeReactions: {
        type: OptionType.BOOLEAN,
        description: "",
        default: false
    },
    includeMentionsAsText: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    includeAuthorIds: {
        type: OptionType.BOOLEAN,
        description: "",
        default: false
    },
    includeMessageLinks: {
        type: OptionType.BOOLEAN,
        description: "",
        default: false
    },
    hideNames: {
        type: OptionType.BOOLEAN,
        description: "",
        default: false
    },
    imageStyle: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "Discord theme", value: "theme", default: true },
            { label: "Light", value: "light" },
            { label: "Dark", value: "dark" }
        ]
    },
    exportChatEnabled: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    exportSpeed: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "Careful", value: "careful" },
            { label: "Balanced", value: "balanced", default: true },
            { label: "Fast", value: "fast" }
        ]
    },
    mediaLimitMb: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "100 MB", value: 100 },
            { label: "250 MB", value: 250, default: true },
            { label: "500 MB", value: 500 },
            { label: "1 GB", value: 1024 }
        ]
    },
    sqlDialect: {
        type: OptionType.SELECT,
        description: "",
        options: [
            { label: "SQLite", value: "sqlite", default: true },
            { label: "PostgreSQL", value: "postgres" },
            { label: "MySQL / MariaDB", value: "mysql" }
        ]
    },
    accentColor: {
        type: OptionType.SELECT,
        description: "",
        onChange: () => applyAppearance(),
        options: [
            { label: "Follow Discord theme", value: "theme", default: true },
            { label: "Blurple", value: "blurple" },
            { label: "Green", value: "green" },
            { label: "Fuchsia", value: "fuchsia" },
            { label: "Orange", value: "orange" },
            { label: "Red", value: "red" }
        ]
    },
    animationSpeed: {
        type: OptionType.SELECT,
        description: "",
        onChange: () => applyAppearance(),
        options: [
            { label: "Fast", value: "fast" },
            { label: "Normal", value: "normal", default: true },
            { label: "Slow", value: "slow" },
            { label: "Off", value: "off" }
        ]
    },
    enableSoundEffects: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    checkForUpdates: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    },
    showUpdateNotifications: {
        type: OptionType.BOOLEAN,
        description: "",
        default: true
    }
}).withPrivateSettings<{
    dismissedVersion?: string;
    lastExportFormats?: string[];
    lastExportMedia?: boolean;
}>();

export const LABELS: Partial<Record<keyof typeof settings.def, () => string>> = {
    language: () => t("language"),
    selectAllLimit: () => t("selectAllLimit"),
    selectAllLoadsHistory: () => t("loadsHistory"),
    includeSystemMessages: () => t("systemMessages"),
    exitAfterCopy: () => t("exitAfterCopy"),
    preventDuplicateCopies: () => t("ignoreDuplicates"),
    showPreview: () => t("showPreview"),
    copyFormat: () => `${t("copy")}: ${t("format")}`,
    customTemplate: () => t("template"),
    separatorStyle: () => t("separator"),
    dateFormat: () => t("dateFormat"),
    mediaFormat: () => t("mediaPosition"),
    includeTimestamps: () => t("copyPart", { part: t("time") }),
    includeReplies: () => t("copyPart", { part: t("replies") }),
    includeAttachments: () => t("copyPart", { part: t("files") }),
    includeEmbeds: () => t("copyPart", { part: t("embeds") }),
    includeStickers: () => t("copyPart", { part: t("sticker") }),
    includeReactions: () => t("copyPart", { part: t("reactions") }),
    includeMentionsAsText: () => t("mentionsAsNames"),
    includeAuthorIds: () => t("copyPart", { part: t("authorIds") }),
    includeMessageLinks: () => t("copyPart", { part: t("links") }),
    hideNames: () => t("hideByDefault"),
    imageStyle: () => `${t("image")}: ${t("colors")}`,
    exportChatEnabled: () => t("showInMenu"),
    exportSpeed: () => `${t("export")}: ${t("speed")}`,
    mediaLimitMb: () => t("mediaLimit"),
    sqlDialect: () => t("sqlDatabase"),
    accentColor: () => t("accentColor"),
    animationSpeed: () => t("animationSpeed"),
    enableSoundEffects: () => t("sounds"),
    checkForUpdates: () => t("checkAtStart"),
    showUpdateNotifications: () => t("updateWindow")
};

const HINTS: Partial<Record<keyof typeof settings.def, () => string>> = {
    language: () => t("languageHint"),
    customTemplate: () => t("placeholders", { list: "{author} {username} {id} {date} {content} {link} {channel}" }),
    hideNames: () => t("hideNamesTip")
};

const OPTIONS: Partial<Record<keyof typeof settings.def, Record<string, TextKey>>> = {
    language: { auto: "automatic" },
    separatorStyle: { blank: "blankLine", line: "horizontalLine", compact: "newLine" },
    mediaFormat: { inline: "inText", separate: "separateLines", end: "atEnd" },
    imageStyle: { theme: "discordTheme", light: "light", dark: "dark" },
    exportSpeed: { careful: "careful", balanced: "balanced", fast: "fast" },
    accentColor: { theme: "discordTheme", green: "green", fuchsia: "pink", orange: "orange", red: "red" },
    animationSpeed: { fast: "fast", normal: "normal", slow: "slow", off: "off" }
};

const define = (target: object, name: string, get: () => string) => Object.defineProperty(target, name, { get, enumerable: true, configurable: true });

for (const [key, setting] of Object.entries(settings.def)) {
    const name = key as keyof typeof settings.def;
    const label = LABELS[name];
    if (label) define(setting, "displayName", label);
    define(setting, "description", HINTS[name] ?? (() => ""));
    if (!("options" in setting)) continue;
    for (const option of setting.options) {
        const text = OPTIONS[name]?.[option.value];
        if (text) define(option, "label", () => t(text));
        else if (name === "copyFormat") define(option, "label", () => copyFormatNames()[option.value as keyof ReturnType<typeof copyFormatNames>]);
    }
}

connectLanguage(() => {
    const chosen = settings.pluginName ? settings.plain.language : undefined;
    return chosen && chosen !== "auto" ? chosen : LocaleStore?.locale;
});

export default settings;
