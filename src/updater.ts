// Nexus Realm
// File: updater.ts
// Purpose: Finds new versions and starts the updater only when it is safe.

import { getCapabilities } from "./client";
import { isNewerVersion, PLUGIN_VERSION, RAW_HOST, RAW_PATH } from "./constants";
import { t } from "./i18n";
import { Native } from "./nativeBridge";

export interface UpdateInfo {
    version: string;
    changelog?: string;
    available: boolean;
}

export const canInstallUpdates = getCapabilities().installUpdates;

async function readVersion(): Promise<{ version: string; changelog?: string; }> {
    if (Native) {
        const result = await Native.fetchRemoteVersion();
        if (!result.ok) throw new Error(result.error);
        return result.value;
    }
    const response = await fetch(`https://${RAW_HOST}${RAW_PATH}/main/version.json`, { cache: "no-store" });
    if (!response.ok) throw new Error(`GitHub: ${response.status}`);
    const json = await response.json();
    if (typeof json?.version !== "string") throw new Error(t("checkFailed"));
    return json;
}

export async function checkForUpdate(): Promise<UpdateInfo> {
    const { version, changelog } = await readVersion();
    return { version, changelog, available: isNewerVersion(version, PLUGIN_VERSION) };
}

export async function installUpdate(): Promise<void> {
    if (!Native) throw new Error(t("desktopOnly"));
    const result = await Native.runUpdater();
    if (!result.ok) throw new Error(result.error);
}
