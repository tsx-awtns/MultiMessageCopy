// Nexus Realm
// File: updateState.test.mjs
// Purpose: Tests the update state after updates with and without a restart, external changes, failures and parallel requests.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { loadPlugin, root } from "./load.mjs";

Object.defineProperty(globalThis, "navigator", { value: { platform: "Win32" }, configurable: true });

const LOADED = /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(root, "src", "constants.ts"), "utf8"))[1];
const step = (version, by) => version.replace(/\d+$/, patch => Number(patch) + by);
const NEXT = step(LOADED, 1);
const LATER = step(LOADED, 2);
const OLDER = "6.0.0";
const pause = ms => new Promise(done => setTimeout(done, ms));

async function start({ web = false, oldHelpers = false, latest = NEXT } = {}) {
    const pc = { installed: LOADED, intact: true, rebuilt: false, busy: false, running: LOADED, latest, online: true, starts: [], outcome: undefined, job: undefined, checks: 0 };
    const native = {
        async fetchRemoteVersion() {
            pc.checks++;
            return pc.online ? { ok: true, value: { version: pc.latest, changelog: "- New" } } : { ok: false, error: "offline" };
        },
        async readInstallState() {
            const { running, installed, intact, rebuilt, busy, job } = pc;
            return { ok: true, value: { running, installed, intact, rebuilt, busy: busy || Boolean(job), job } };
        },
        async startInstallerAction(action, restart) {
            if (pc.job || pc.busy) return { ok: false, error: "BUSY" };
            pc.starts.push([action, restart]);
            if (pc.startError) return { ok: false, error: pc.startError };
            pc.job = { id: `job-${pc.starts.length}`, action };
            return { ok: true, value: pc.job.id };
        },
        async readInstallerJob(id) {
            if (pc.job?.id !== id) return { ok: true, value: { state: "missing" } };
            if (!pc.outcome) return { ok: true, value: { state: "running", step: "Building", percent: 45 } };
            const result = pc.outcome();
            pc.job = undefined;
            pc.outcome = undefined;
            return { ok: true, value: { state: result.ok ? "done" : "failed", percent: 100, result: { code: 0, message: "", notes: [], ...result } } };
        }
    };
    if (oldHelpers) delete native.readInstallState;
    const load = async () => (await loadPlugin({ stores: { LocaleStore: { locale: "en-US" } }, native, web })).updater;
    return { pc, updater: await load(), reload: load };
}

const succeed = (pc, version = pc.latest) => () => {
    pc.installed = version;
    return { ok: true, message: "Installed.", version };
};
const view = ({ status, running, installed, available, restartPending }) => ({ status, running, installed, available, restartPending });

test("without a newer release the plugin is up to date", async () => {
    const { updater } = await start({ latest: LOADED });
    assert.deepEqual(view(await updater.checkForUpdate()), { status: "current", running: LOADED, installed: LOADED, available: false, restartPending: false });
});

test("an update without a restart leads to Restart required and is not offered again", async () => {
    const { pc, updater } = await start();
    assert.equal((await updater.checkForUpdate()).status, "available");
    const seen = new Set();
    updater.onUpdateState(() => seen.add(updater.getUpdateState().status));
    pc.outcome = succeed(pc);
    assert.equal((await updater.runInstallerAction("update", false)).ok, true);
    const expected = { status: "restart", running: LOADED, installed: NEXT, available: false, restartPending: true };
    assert.deepEqual(view(updater.getUpdateState()), expected);
    assert.deepEqual([...seen], ["updating", "restart"], "the update is never offered in between");
    for (let opened = 0; opened < 3; opened++) assert.deepEqual(view(await updater.checkForUpdate()), expected, "settings opened again");
    assert.equal((await updater.runInstallerAction("update", false)).ok, true);
    assert.equal(pc.starts.length, 1, "nothing is installed twice");
});

test("after the restart the state is up to date again", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = succeed(pc);
    await updater.runInstallerAction("update", true);
    assert.deepEqual(pc.starts, [["update", true]]);
    const { updateState } = await loadPlugin({ stores: { LocaleStore: { locale: "en-US" } }, native: {} });
    const fresh = updateState.summarize({ loaded: NEXT, latest: NEXT, disk: { running: NEXT, installed: NEXT, intact: true, rebuilt: false, busy: false } });
    assert.deepEqual(view(fresh), { status: "current", running: NEXT, installed: NEXT, available: false, restartPending: false });
});

test("the state survives a reload of the window while the update runs and after it", async () => {
    const { pc, updater, reload } = await start();
    await updater.checkForUpdate();
    const first = updater.runInstallerAction("update", false);
    await pause(20);
    const reloaded = await reload();
    assert.equal((await reloaded.checkForUpdate()).status, "updating");
    await assert.rejects(reloaded.runInstallerAction("update", false), /already running/);
    pc.outcome = succeed(pc);
    await Promise.allSettled([first, pause(1600)]);
    assert.equal(pc.starts.length, 1);
    const again = await reload();
    assert.equal((await again.checkForUpdate()).status, "restart");
});

test("parallel update requests start one installation", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = succeed(pc);
    const runs = await Promise.allSettled([updater.runInstallerAction("update", false), updater.runInstallerAction("update", false), updater.runInstallerAction("repair", false)]);
    assert.deepEqual(runs.map(run => run.status), ["fulfilled", "rejected", "rejected"]);
    assert.match(runs[1].reason.message, /already running/);
    assert.equal(pc.starts.length, 1);
    pc.checks = 0;
    await Promise.all([updater.checkForUpdate(), updater.checkForUpdate(), updater.checkForUpdate()]);
    assert.equal(pc.checks, 1, "parallel checks share one request");
});

test("a failed update that was rolled back never counts as installed", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = () => ({ ok: false, code: 6, message: "The build failed." });
    assert.equal((await updater.runInstallerAction("update", false)).ok, false);
    const state = await updater.checkForUpdate();
    assert.deepEqual(view(state), { status: "failed", running: LOADED, installed: LOADED, available: true, restartPending: false });
    assert.equal(state.failure.message, "The build failed.");
    updater.dismissFailure();
    assert.equal(updater.getUpdateState().status, "available");
    pc.outcome = succeed(pc);
    await updater.runInstallerAction("update", false);
    assert.equal(updater.getUpdateState().status, "restart");
});

test("a reported success is not believed when the build does not contain the version", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = () => ({ ok: true, message: "Installed.", version: NEXT });
    const result = await updater.runInstallerAction("update", false);
    assert.equal(result.ok, false);
    assert.match(result.message, new RegExp(NEXT.replaceAll(".", "\\.")));
    assert.equal(updater.getUpdateState().status, "failed");
});

test("files and build that do not match are shown as failed, not as installed", async () => {
    const { pc, updater } = await start({ latest: LOADED });
    Object.assign(pc, { installed: NEXT, intact: false });
    const state = await updater.checkForUpdate();
    assert.deepEqual([state.status, state.damaged, state.restartPending], ["failed", true, false]);
});

test("an update by Setup.exe is recognized and a newer release is still offered", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.installed = NEXT;
    assert.equal((await updater.refreshInstallState()).status, "restart");
    pc.latest = LATER;
    assert.deepEqual(view(await updater.checkForUpdate()), { status: "available", running: LOADED, installed: NEXT, available: true, restartPending: true });
    pc.outcome = succeed(pc);
    await updater.runInstallerAction("update", false);
    assert.deepEqual(view(updater.getUpdateState()), { status: "restart", running: LOADED, installed: LATER, available: false, restartPending: true });
});

test("a downgrade or an uninstall by Setup.exe needs a restart and offers nothing", async () => {
    const { pc, updater } = await start({ latest: LOADED });
    pc.installed = OLDER;
    assert.deepEqual(view(await updater.checkForUpdate()), { status: "restart", running: LOADED, installed: OLDER, available: false, restartPending: true });
    pc.installed = LOADED;
    assert.equal((await updater.refreshInstallState()).status, "current", "back to the loaded version");
    pc.installed = null;
    pc.latest = NEXT;
    assert.deepEqual(view(await updater.checkForUpdate()), { status: "restart", running: LOADED, installed: null, available: false, restartPending: true });
});

test("a failure is forgotten once another program changed the installation", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = () => ({ ok: false, code: 6, message: "The build failed." });
    await updater.runInstallerAction("update", false);
    pc.installed = NEXT;
    assert.equal((await updater.refreshInstallState()).status, "restart");
    pc.installed = LOADED;
    assert.equal((await updater.refreshInstallState()).status, "available");
});

test("a change by another program is shown as updating until it is done", async () => {
    const { pc, updater } = await start();
    pc.busy = true;
    assert.equal((await updater.checkForUpdate()).status, "updating");
    await assert.rejects(updater.runInstallerAction("update", false), /already running/);
    assert.equal(await updater.restartClient(), false, "no restart in the middle");
    pc.busy = false;
    pc.installed = NEXT;
    await pause(1700);
    assert.equal(updater.getUpdateState().status, "restart");
    updater.stopUpdateWatch();
});

test("a repair needs a restart although the version is the same", async () => {
    const { pc, updater } = await start({ latest: LOADED });
    await updater.checkForUpdate();
    pc.outcome = () => { pc.rebuilt = true; return { ok: true }; };
    await updater.runInstallerAction("repair", false);
    assert.equal(updater.getUpdateState().status, "restart");
});

test("a reloaded window with the older desktop helpers asks for a restart", async () => {
    const { updater } = await start({ oldHelpers: true, latest: LOADED });
    assert.deepEqual(view(await updater.checkForUpdate()), { status: "restart", running: undefined, installed: LOADED, available: false, restartPending: true });
    await assert.rejects(updater.runInstallerAction("repair", false), /Restart required/);
});

test("a failed check keeps what is known about the installation", async () => {
    const { pc, updater } = await start();
    pc.online = false;
    pc.installed = NEXT;
    const state = await updater.checkForUpdate();
    assert.deepEqual([state.checkFailed, state.status], [true, "restart"]);
});

test("Restart now restarts the client", async () => {
    const { pc, updater } = await start();
    pc.installed = NEXT;
    globalThis.mmcRelaunches = 0;
    assert.equal(await updater.restartClient(), true);
    assert.equal(globalThis.mmcRelaunches, 1);
});

test("the browser only knows its loaded version and never offers a restart or an installation", async () => {
    const plainFetch = globalThis.fetch;
    const names = ["MultiMessageCopy.zip", "MultiMessageCopy-Setup.exe", "SHA256SUMS.txt", "setup.ps1", "update.ps1", "uninstall.ps1"];
    const release = { tag_name: NEXT, draft: false, prerelease: false, assets: names.map(name => ({ name, state: "uploaded", size: 1, browser_download_url: `https://github.com/tsx-awtns/MultiMessageCopy/releases/download/${NEXT}/${name}` })) };
    globalThis.fetch = async url => Response.json(url.startsWith("https://api.github.com/") ? release : { name: "MultiMessageCopy", version: NEXT });
    try {
        const { updater } = await start({ web: true });
        assert.deepEqual(view(await updater.checkForUpdate()), { status: "available", running: LOADED, installed: LOADED, available: true, restartPending: false });
        assert.deepEqual([updater.canInstallUpdates, updater.canRestart, await updater.restartClient()], [false, false, false]);
        await assert.rejects(updater.runInstallerAction("update", false));
    } finally {
        globalThis.fetch = plainFetch;
    }
});

test("a failed build or rollback never leads to Restart required, whatever it left behind", async () => {
    const { updateState } = await loadPlugin({ stores: { LocaleStore: { locale: "en-US" } }, native: {} });
    const versions = [OLDER, LOADED, NEXT, null];
    const failure = installedBefore => ({ action: "update", message: "x", installedBefore });
    for (const installed of versions) for (const latest of [undefined, LOADED, NEXT, LATER]) for (const rebuilt of [false, true]) {
        const damaged = updateState.summarize({ loaded: LOADED, latest, failure: failure(LOADED), disk: { running: LOADED, installed, intact: false, rebuilt, busy: false } });
        assert.deepEqual([damaged.status, damaged.restartPending], ["failed", false], `half finished build ${installed}`);
    }
    for (const latest of [LOADED, NEXT, LATER]) {
        const restored = updateState.summarize({ loaded: LOADED, latest, failure: failure(LOADED), disk: { running: LOADED, installed: LOADED, intact: true, rebuilt: false, busy: false } });
        assert.deepEqual([restored.status, restored.restartPending, restored.installed], ["failed", false, LOADED]);
    }
});

test("a rollback that fails too is shown as failed and repaired without a false restart", async () => {
    const { pc, updater } = await start();
    await updater.checkForUpdate();
    pc.outcome = () => {
        pc.intact = false;
        pc.installed = NEXT;
        return { ok: false, code: 7, message: "The rollback needs your help." };
    };
    await updater.runInstallerAction("update", false);
    for (let opened = 0; opened < 2; opened++) {
        const state = await updater.checkForUpdate();
        assert.deepEqual([state.status, state.restartPending, state.damaged], ["failed", false, true]);
    }
    updater.dismissFailure();
    assert.equal(updater.getUpdateState().restartPending, false);
});
