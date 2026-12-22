// Nexus Realm
// File: core/updateState.ts
// Purpose: Decides from the loaded, installed and newest version which update state the plugin is in.

import { isNewerVersion } from "../constants";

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
