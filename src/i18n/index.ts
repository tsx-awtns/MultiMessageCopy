// Nexus Realm
// File: i18n/index.ts
// Purpose: Picks the language and returns the matching texts.

import { MAX_BROWSER_BYTES, MIB } from "../export/limits";
import en, { type TextKey, type Translation } from "./en";
import { TRANSLATIONS } from "./languages";

const NATIVE_ERRORS: Record<string, TextKey> = {
    "pdf-too-large": "chatTooLarge",
    "image-failed": "imageFailed",
    "browser-full": "browserFull",
    "no-space": "noSpace",
    "file-exists": "fileExists",
    "save-failed": "saveFailed",
    "export-busy": "exportStopping"
};

const KURDISH_MONTHS = ["Rêbendan", "Reşemî", "Adar", "Avrêl", "Gulan", "Pûşper", "Tîrmeh", "Gelawêj", "Rezber", "Kewçêr", "Sermawez", "Berfanbar"];
const KURDISH_DAYS = ["Yekşem", "Duşem", "Sêşem", "Çarşem", "Pêncşem", "În", "Şemî"];

let modName = "Vencord";
let appName = "Discord";
let readLanguage: () => string | undefined = () => undefined;

export function connectLanguage(read: () => string | undefined) {
    readLanguage = read;
}

export function setPlatform(mod: string, app: string) {
    modName = mod;
    appName = app;
}

export function getLanguage(): string {
    const wanted = readLanguage() ?? "en-US";
    if (wanted in TRANSLATIONS || wanted.startsWith("en")) return wanted;
    const base = wanted.split("-")[0];
    return Object.keys(TRANSLATIONS).find(language => language.split("-")[0] === base) ?? "en-US";
}

export function t(key: TextKey, values: Record<string, string | number> = {}): string {
    const texts: Translation = TRANSLATIONS[getLanguage()] ?? en;
    const text = key === "updaterOpened" ? texts[key].replaceAll("Discord", appName) : texts[key];
    return text.replaceAll("Vencord", modName).replace(/\{(\w+)\}/g, (whole, name) => Object.hasOwn(values, name) ? String(values[name]) : whole);
}

export const dateLocale = () => getLanguage() === "ku" ? "tr" : getLanguage();

export function count(value: number): string {
    return value.toLocaleString(dateLocale());
}

export function readNames(part: "month" | "weekday", length: "long" | "short", date: Date): string {
    if (getLanguage() !== "ku") return date.toLocaleDateString(dateLocale(), { [part]: length });
    const name = part === "month" ? KURDISH_MONTHS[date.getMonth()] : KURDISH_DAYS[date.getDay()];
    return length === "short" ? name.slice(0, 3) : name;
}

export function formatDay(value: string): string {
    const date = new Date(value);
    if (getLanguage() !== "ku") return date.toLocaleDateString(dateLocale(), { dateStyle: "full" });
    return `${readNames("weekday", "long", date)}, ${date.getDate()} ${readNames("month", "long", date)} ${date.getFullYear()}`;
}

export function errorText(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);
    return Object.hasOwn(NATIVE_ERRORS, message) ? t(NATIVE_ERRORS[message], { limit: MAX_BROWSER_BYTES / MIB }) : message;
}
