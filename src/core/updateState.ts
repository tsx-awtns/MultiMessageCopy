// Nexus Realm
// File: core/updateState.ts
// Purpose: Decides from the loaded, installed and newest version which update state the plugin is in.

import { CHECKSUM_ASSET, isNewerVersion, RELEASE_ASSETS, REPO_URL } from "../constants";

export type UpdateStatus = "current" | "available" | "updating" | "restart" | "failed";
export type InstallerAction = "update" | "repair" | "uninstall" | "manage";

export interface DiskState {
    running?: string;
    installed: string | null;
    intact: boolean;
    rebuilt: boolean;
    busy: boolean;
}

export interface Activity {
    action: InstallerAction;
    step?: string;
    percent: number;
}

export interface UpdateFailure {
    action: InstallerAction;
    message: string;
    installedBefore?: string | null;
}

export interface UpdateFacts {
    loaded: string;
    disk?: DiskState;
    latest?: string;
    activity?: Activity;
    failure?: UpdateFailure;
}

export interface UpdateSummary {
    status: UpdateStatus;
    running?: string;
    installed: string | null;
    available: boolean;
    restartPending: boolean;
    damaged: boolean;
    failure?: UpdateFailure;
}

export function readRelease(release: any): string {
    const version = String(release?.tag_name);
    if (!/^\d+\.\d+\.\d+$/.test(version) || release.draft || release.prerelease) throw new Error("GitHub did not name the newest version.");
    const isReady = (name: string) => release.assets?.some((asset: any) => asset.name === name && asset.state === "uploaded" && asset.size > 0 && asset.browser_download_url === `${REPO_URL}/releases/download/${version}/${name}`);
    const missing = [...RELEASE_ASSETS, CHECKSUM_ASSET].find(name => !isReady(name));
    if (missing) throw new Error(`Release ${version} has no ${missing}.`);
    return version;
}

export function summarize({ loaded, disk, latest, activity, failure }: UpdateFacts): UpdateSummary {
    const busy = Boolean(activity || disk?.busy);
    const damaged = Boolean(disk && !busy && !disk.intact);
    const installed = disk && !damaged ? disk.installed : loaded;
    const nativeDiffers = Boolean(disk && disk.running !== loaded);
    const restartPending = Boolean(disk && !busy && !damaged && (installed !== loaded || nativeDiffers || disk.rebuilt));
    const available = Boolean(latest && installed !== null && isNewerVersion(latest, installed) && isNewerVersion(latest, loaded));
    const lastFailure = !busy && failure && failure.installedBefore === disk?.installed ? failure : undefined;
    const status = busy ? "updating"
        : lastFailure || damaged ? "failed"
            : available ? "available"
                : restartPending ? "restart" : "current";
    return { status, running: nativeDiffers ? disk?.running : loaded, installed, available, restartPending, damaged, failure: lastFailure };
}
