// Nexus Realm
// File: updater.ts
// Purpose: The one place that knows the update state. The startup window, the settings, the manual check and the installer all use it.

import { getCapabilities } from "./client";
import { PLUGIN_NAME, PLUGIN_VERSION, RAW_HOST, RAW_PATH, RELEASE_API } from "./constants";
import { type Activity, type DiskState, type InstallerAction, readRelease, summarize, type UpdateFacts, type UpdateSummary } from "./core/updateState";
import { t } from "./i18n";
import { Native } from "./nativeBridge";
import { relaunch } from "./vencord";

export type { InstallerAction } from "./core/updateState";

export interface UpdateState extends UpdateSummary {
    latest?: string;
    changelog?: string;
    checking: boolean;
    checkFailed: boolean;
    activity?: Activity;
}

export interface InstallerResult {
    ok: boolean;
    message: string;
    notes: string[];
}

const JOB_INTERVAL_MS = 700;
const LOCK_INTERVAL_MS = 1500;
const UP_TO_DATE = 10;

export const canInstallUpdates = getCapabilities().installUpdates;
export const canRestart = getCapabilities().restart;

const facts: UpdateFacts & { changelog?: string; checking: boolean; checkFailed: boolean; } = { loaded: PLUGIN_VERSION, checking: false, checkFailed: false };
const listeners = new Set<() => void>();
let checkRun: Promise<UpdateState> | undefined;
let diskRun: Promise<UpdateState> | undefined;
let lockTimer: ReturnType<typeof setTimeout> | undefined;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function getUpdateState(): UpdateState {
    const { latest, changelog, checking, checkFailed, activity } = facts;
    return { ...summarize(facts), latest, changelog, checking, checkFailed, activity };
}

export function onUpdateState(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

function change(values: Partial<typeof facts>) {
    Object.assign(facts, values);
    for (const listener of [...listeners]) listener();
}

export function stopUpdateWatch() {
    clearTimeout(lockTimer);
    lockTimer = undefined;
}

async function readDisk(): Promise<DiskState | undefined> {
    if (!Native) return undefined;
    if (!Native.readInstallState) return { installed: PLUGIN_VERSION, intact: true, rebuilt: false, busy: false };
    const result = await Native.readInstallState();
    if (!result.ok) return facts.disk;
    const { job, ...disk } = result.value;
    if (job && !facts.activity) {
        change({ activity: { action: job.action, percent: 0 } });
        void followJob(job.action, job.id, facts.disk?.installed).catch(() => { });
    }
    return disk;
}

async function loadDisk(): Promise<UpdateState> {
    const disk = await readDisk();
    const outdated = disk && !disk.busy && facts.failure && facts.failure.installedBefore !== disk.installed;
    change(outdated ? { disk, failure: undefined } : { disk });
    stopUpdateWatch();
    if (facts.disk?.busy && !facts.activity) lockTimer = setTimeout(() => void refreshInstallState(), LOCK_INTERVAL_MS);
    return getUpdateState();
}

export function refreshInstallState(): Promise<UpdateState> {
    diskRun ??= loadDisk().finally(() => { diskRun = undefined; });
    return diskRun;
}

async function fetchJson(url: string) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`GitHub: ${response.status}`);
    return response.json();
}

async function readNewest(): Promise<{ version: string; changelog?: string; }> {
    if (Native) {
        const result = await Native.fetchRemoteVersion();
        if (!result.ok) throw new Error(result.error);
        return result.value;
    }
    const version = readRelease(await fetchJson(RELEASE_API));
    const json = await fetchJson(`https://${RAW_HOST}${RAW_PATH}/${version}/version.json`);
    if (json?.name !== PLUGIN_NAME || json.version !== version) throw new Error(t("checkFailed"));
    return { version, changelog: typeof json.changelog === "string" ? json.changelog : undefined };
}

async function runCheck(): Promise<UpdateState> {
    change({ checking: true });
    const [newest] = await Promise.allSettled([readNewest(), refreshInstallState()]);
    if (newest.status === "fulfilled") change({ checking: false, checkFailed: false, latest: newest.value.version, changelog: newest.value.changelog });
    else change({ checking: false, checkFailed: true });
    return getUpdateState();
}

export function checkForUpdate(): Promise<UpdateState> {
    checkRun ??= runCheck().finally(() => { checkRun = undefined; });
    return checkRun;
}

export function dismissFailure() {
    if (facts.failure) change({ failure: undefined });
}

async function readJob(action: InstallerAction, id: string) {
    while (true) {
        await sleep(JOB_INTERVAL_MS);
        const job = await Native!.readInstallerJob(id);
        if (!job.ok) throw new Error(job.error);
        const { state, step, percent, result } = job.value;
        if (state === "missing") {
            const disk = await Native!.readInstallState();
            if (!disk.ok || disk.value.job?.id !== id) throw new Error(t("updaterFailed"));
            continue;
        }
        change({ activity: { action, step, percent: percent ?? 0 } });
        if (state !== "running") return result ?? { ok: false, code: 1, message: t("updaterFailed"), notes: [] };
    }
}

async function finish(work: Promise<InstallerResult>, action: InstallerAction, installedBefore?: string | null): Promise<InstallerResult> {
    try {
        const result = await work;
        if (!result.ok) change({ failure: { action, message: result.message, installedBefore } });
        return result;
    } catch (error) {
        change({ failure: { action, message: error instanceof Error ? error.message : String(error), installedBefore } });
        throw error;
    } finally {
        await diskRun;
        await refreshInstallState();
        change({ activity: undefined });
        if (facts.disk?.busy) void refreshInstallState();
    }
}

function followJob(action: InstallerAction, id: string, installedBefore?: string | null): Promise<InstallerResult> {
    return finish((async () => {
        const { ok, code, message, notes, version } = await readJob(action, id);
        if (!ok || action !== "update" || code === UP_TO_DATE) return { ok, message, notes };
        const disk = await Native!.readInstallState();
        const confirmed = disk.ok && disk.value.intact && disk.value.installed === version;
        return confirmed ? { ok, message, notes } : { ok: false, message: t("notConfirmed", { version: version ?? "?" }), notes };
    })(), action, installedBefore);
}

async function openPowerShellUpdater(): Promise<InstallerResult> {
    const result = await Native!.runUpdater();
    if (!result.ok) throw new Error(result.error === "BUSY" ? t("alreadyRunning") : result.error);
    return { ok: true, message: t("updaterOpened"), notes: [] };
}

export async function openInstallationManager(): Promise<void> {
    if (!Native || !canInstallUpdates) throw new Error(t("installerBrowser"));
    const started = await Native.startInstallerAction("manage", false);
    if (!started.ok) throw new Error(started.error === "NO_INSTALLER" ? t("updateManual") : started.error);
}

export async function runInstallerAction(action: Exclude<InstallerAction, "manage">, restart: boolean): Promise<InstallerResult> {
    if (!Native || !canInstallUpdates) throw new Error(t("installerBrowser"));
    if (!Native.readInstallState) throw new Error(t("restartRequired"));
    if (facts.activity) throw new Error(t("alreadyRunning"));
    change({ activity: { action, percent: 0 }, failure: undefined });
    let state: UpdateState;
    let installedBefore: string | null | undefined;
    try {
        await diskRun;
        state = await refreshInstallState();
        installedBefore = facts.disk?.installed;
        if (facts.disk?.busy) throw new Error(t("alreadyRunning"));
    } catch (error) {
        change({ activity: undefined });
        void refreshInstallState();
        throw error;
    }
    if (action === "update" && !state.available) {
        change({ activity: undefined });
        const { restartPending } = getUpdateState();
        return { ok: true, message: t(restartPending ? "restartRequired" : "upToDate"), notes: [] };
    }
    const started = await Native.startInstallerAction(action, restart).catch(error => ({ ok: false as const, error: String(error) }));
    if (started.ok) return followJob(action, started.value, installedBefore);
    if (started.error === "BUSY") {
        change({ activity: undefined });
        await refreshInstallState();
        throw new Error(t("alreadyRunning"));
    }
    return finish(started.error === "NO_INSTALLER" && action === "update"
        ? openPowerShellUpdater()
        : Promise.reject(new Error(started.error === "NO_INSTALLER" ? t("updateManual") : started.error)), action, installedBefore);
}

export async function restartClient(): Promise<boolean> {
    if (!canRestart || facts.activity || (await refreshInstallState()).status === "updating") return false;
    relaunch();
    return true;
}
