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

export type InstallerAction = "update" | "repair" | "uninstall" | "manage";

export interface InstallerResult {
    ok: boolean;
    message: string;
    notes: string[];
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function installUpdate(): Promise<void> {
    if (!Native) throw new Error(t("desktopOnly"));
    const result = await Native.runUpdater();
    if (!result.ok) throw new Error(result.error);
}

export async function runInstallerAction(action: InstallerAction, restart: boolean, onProgress: (progress: { step?: string; percent: number; }) => void): Promise<InstallerResult> {
    if (!Native || !canInstallUpdates) throw new Error(t("installerBrowser"));
    const started = await Native.startInstallerAction(action, restart);
    if (!started.ok) {
        if (started.error === "NO_INSTALLER" && action === "update") {
            await installUpdate();
            return { ok: true, message: t("updaterOpened"), notes: [] };
        }
        throw new Error(started.error === "NO_INSTALLER" ? t("updateManual") : started.error);
    }
    if (action === "manage") return { ok: true, message: "", notes: [] };
    const deadline = Date.now() + 45 * 60_000;
    let missing = 0;
    while (Date.now() < deadline) {
        await sleep(700);
        const job = await Native.readInstallerJob(started.value);
        if (!job.ok) throw new Error(job.error);
        const { state, step, percent, result } = job.value;
        if (state === "missing") {
            if (++missing > 40) throw new Error(t("updaterFailed"));
            continue;
        }
        onProgress({ step, percent: percent ?? 0 });
        if (state !== "running") return result ?? { ok: state === "done", message: "", notes: [] };
    }
    throw new Error(t("updaterFailed"));
}
