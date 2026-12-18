// Nexus Realm
// File: updater.ts
// Purpose: Finds new versions and starts the updater only when it is safe.

import { isNewerVersion, PLUGIN_VERSION, RAW_HOST, VERSION_PATH } from "./constants";
import { Native } from "./nativeBridge";

export interface UpdateInfo {
    version: string;
    changelog?: string;
    available: boolean;
}

export const canInstallUpdates = Boolean(Native) && navigator.platform.startsWith("Win");

async function readVersion(): Promise<{ version: string; changelog?: string; }> {
    if (Native) {
        const result = await Native.fetchRemoteVersion();
        if (!result.ok) throw new Error(result.error);
        return result.value;
    }
    const response = await fetch(`https://${RAW_HOST}${VERSION_PATH}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`GitHub answered with status ${response.status}.`);
    const json = await response.json();
    if (typeof json?.version !== "string") throw new Error("The version file on GitHub is not valid.");
    return json;
}

export async function checkForUpdate(): Promise<UpdateInfo> {
    const { version, changelog } = await readVersion();
    return { version, changelog, available: isNewerVersion(version, PLUGIN_VERSION) };
}

export async function installUpdate(): Promise<void> {
    if (!Native) throw new Error("Updates can be installed in the desktop app only.");
    const result = await Native.runUpdater();
    if (!result.ok) throw new Error(result.error);
}
