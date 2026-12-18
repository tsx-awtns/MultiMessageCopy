// Nexus Realm
// File: constants.ts
// Purpose: Shared constants for the renderer and the native process.

export const PLUGIN_NAME = "MultiMessageCopy";
export const PLUGIN_VERSION = "6.1.0";
export const REPO_URL = "https://github.com/tsx-awtns/MultiMessageCopy";
export const RAW_HOST = "raw.githubusercontent.com";
export const VERSION_PATH = "/tsx-awtns/MultiMessageCopy/main/version.json";
export const UPDATER_PATH = "/tsx-awtns/MultiMessageCopy/main/update.ps1";
export const MAX_SELECTION = 5000;
export const MAX_IMAGE_MESSAGES = 200;
export const PAGE_SIZE = 100;
export const DUPLICATE_COPY_WINDOW_MS = 10_000;

export function isNewerVersion(remote: string, local: string): boolean {
    const parse = (version: string) => version.trim().replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map(part => Number.parseInt(part, 10) || 0);
    const [a, b] = [parse(remote), parse(local)];
    for (let i = 0; i < 3; i++) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return diff > 0;
    }
    return false;
}
