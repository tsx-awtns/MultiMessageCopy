// Nexus Realm
// File: settings.tsx
// Purpose: All user-facing options of the plugin.

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { MAX_SELECTION } from "./constants";
import { applyAppearance } from "./ui/appearance";
import { UpdaterPanel } from "./ui/UpdaterPanel";

const settings = definePluginSettings({
    updater: {
        type: OptionType.COMPONENT,
        component: () => <UpdaterPanel />
    },
    selectAllLimit: {
        type: OptionType.NUMBER,
        displayName: "Select All limit",
        description: `How many of the newest messages Select All may select (1 to ${MAX_SELECTION}).`,
        default: 100,
        min: 1,
        max: MAX_SELECTION,
        isValid: (value: number | string) => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= MAX_SELECTION || `Enter a whole number from 1 to ${MAX_SELECTION}.`
    },
    selectAllLoadsHistory: {
        type: OptionType.BOOLEAN,
        description: "Let Select All load older messages when fewer than the limit are loaded.",
        default: true
    },
    includeSystemMessages: {
        type: OptionType.BOOLEAN,
        description: "Also select system messages such as calls, pins and joins.",
        default: false
    },
    exitAfterCopy: {
        type: OptionType.BOOLEAN,
        description: "Leave selection mode after copying.",
        default: true
    },
    preventDuplicateCopies: {
        type: OptionType.BOOLEAN,
        description: "Ignore a second copy of the same text within 10 seconds.",
        default: true
    },
    showPreview: {
        type: OptionType.BOOLEAN,
        description: "Show a preview before copying more than one message.",
        default: true
    },
    copyFormat: {
        type: OptionType.SELECT,
        description: "Format used when copying messages.",
        options: [
            { label: "Plain: [date] User: message", value: "plain", default: true },
            { label: "Discord: User — date, message below", value: "discord" },
            { label: "WhatsApp: [date, time] User: message", value: "whatsapp" },
            { label: "Markdown: **User** — date, message below", value: "markdown" },
            { label: "Compact: User: message", value: "compact" },
            { label: "JSON: structured data", value: "json" },
            { label: "Custom: your own template", value: "custom" }
        ]
    },
    customTemplate: {
        type: OptionType.STRING,
        description: "Template for the Custom format. Placeholders: {author} {username} {id} {date} {content} {link} {channel}",
        default: "{author} ({date}): {content}"
    },
    separatorStyle: {
        type: OptionType.SELECT,
        description: "Separator between copied messages.",
        options: [
            { label: "Blank line", value: "blank", default: true },
            { label: "Horizontal line (---)", value: "line" },
            { label: "New line only", value: "compact" }
        ]
    },
    dateFormat: {
        type: OptionType.STRING,
        description: "Date format for copied messages and text exports.",
        default: "DD.MM.YYYY, HH:mm:ss"
    },
    mediaFormat: {
        type: OptionType.SELECT,
        description: "Where attachments, embeds and stickers appear in copied messages.",
        options: [
            { label: "Inline with the text", value: "inline" },
            { label: "On separate lines", value: "separate", default: true },
            { label: "Collected at the end", value: "end" }
        ]
    },
    includeTimestamps: {
        type: OptionType.BOOLEAN,
        description: "Copy timestamps.",
        default: true
    },
    includeReplies: {
        type: OptionType.BOOLEAN,
        description: "Copy which message a reply refers to.",
        default: true
    },
    includeAttachments: {
        type: OptionType.BOOLEAN,
        description: "Copy attachment names and links, including files such as PDF and ZIP.",
        default: true
    },
    includeEmbeds: {
        type: OptionType.BOOLEAN,
        description: "Copy embed titles and links.",
        default: true
    },
    includeStickers: {
        type: OptionType.BOOLEAN,
        description: "Copy sticker names.",
        default: true
    },
    includeReactions: {
        type: OptionType.BOOLEAN,
        description: "Copy reactions.",
        default: false
    },
    includeMentionsAsText: {
        type: OptionType.BOOLEAN,
        description: "Copy mentions, channels, roles and emoji as readable names instead of IDs.",
        default: true
    },
    includeAuthorIds: {
        type: OptionType.BOOLEAN,
        description: "Copy author IDs.",
        default: false
    },
    includeMessageLinks: {
        type: OptionType.BOOLEAN,
        description: "Copy a link to each message.",
        default: false
    },
    exportChatEnabled: {
        type: OptionType.BOOLEAN,
        description: "Show Export Chat in the context menu of DMs and Group DMs.",
        default: true
    },
    exportSpeed: {
        type: OptionType.SELECT,
        description: "How fast the export loads history. Every speed slows down when Discord asks for it.",
        options: [
            { label: "Careful: about 1 page per second", value: "careful" },
            { label: "Balanced: up to 3 pages per second", value: "balanced", default: true },
            { label: "Fast: up to 8 pages per second", value: "fast" }
        ]
    },
    mediaLimitMb: {
        type: OptionType.SELECT,
        description: "Total size limit when an export also downloads media.",
        options: [
            { label: "100 MB", value: 100 },
            { label: "250 MB", value: 250, default: true },
            { label: "500 MB", value: 500 },
            { label: "1 GB", value: 1024 }
        ]
    },
    sqlDialect: {
        type: OptionType.SELECT,
        description: "Database type for SQL exports.",
        options: [
            { label: "SQLite", value: "sqlite", default: true },
            { label: "PostgreSQL", value: "postgres" },
            { label: "MySQL / MariaDB", value: "mysql" }
        ]
    },
    accentColor: {
        type: OptionType.SELECT,
        description: "Accent color of the plugin. Everything else follows your Discord theme.",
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
        description: "Animation speed. Your system's reduced motion setting always wins.",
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
        description: "Play short tones when selecting and copying.",
        default: true
    },
    checkForUpdates: {
        type: OptionType.BOOLEAN,
        description: "Check for a new version when Discord starts.",
        default: true
    },
    showUpdateNotifications: {
        type: OptionType.BOOLEAN,
        description: "Show a window when a new version is found at startup.",
        default: true
    }
}).withPrivateSettings<{
    dismissedVersion?: string;
    lastExportFormats?: string[];
    lastExportMedia?: boolean;
}>();

export default settings;
