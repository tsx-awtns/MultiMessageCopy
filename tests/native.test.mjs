// Nexus Realm
// File: native.test.mjs
// Purpose: Tests how the desktop helper finds updates, starts the updater and limits downloads.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";

import { loadNative, root as pluginRoot, writeTree } from "./load.mjs";

const CURRENT = /PLUGIN_VERSION = "([^"]+)"/.exec(readFileSync(join(pluginRoot, "src", "constants.ts"), "utf8"))[1];
const NEXT = CURRENT.replace(/\d+$/, patch => Number(patch) + 1);

const folder = mkdtempSync(join(tmpdir(), "mmc native & ü "));
after(() => rmSync(folder, { recursive: true, force: true }));
const native = await loadNative(folder, { app: { getPath: () => folder, getName: () => globalThis.mmcAppName ?? "discord" }, BrowserWindow: class { }, nativeImage: {}, session: {} });

const tree = (name, files) => {
    writeTree(join(folder, name), files, mkdirSync);
    return join(folder, name);
};
const requests = [];
let location;
let versionFile;
beforeEach(() => {
    requests.length = 0;
    location = `https://github.com/tsx-awtns/MultiMessageCopy/releases/tag/${NEXT}`;
    versionFile = { name: "MultiMessageCopy", version: NEXT, changelog: "- New" };
});
globalThis.fetch = async (url, options) => {
    requests.push([url, options.redirect]);
    if (url.endsWith("/releases/latest")) return new Response(null, { status: 302, headers: location ? { location } : {} });
    if (url.endsWith("/update.ps1")) return new Response("#Requires -Version 5.1 MultiMessageCopy");
    if (url.endsWith("/version.json")) return new Response(JSON.stringify(versionFile));
    return new Response("", { status: 404 });
};

async function startUpdater(dirname) {
    globalThis.mmcDirname = dirname;
    let call;
    globalThis.mmcSpawn = (file, args, options) => {
        call = { file, args, options };
        return { once: (event, done) => event === "spawn" && done(), unref() { } };
    };
    assert.deepEqual(await native.runUpdater(), { ok: true, value: NEXT });
    return call;
}

const onWindows = { skip: process.platform !== "win32" };

test("the updater gets the Vencord folder, for Discord and Vesktop", onWindows, async () => {
    const root = tree("My Vencord", { "package.json": '{"name":"vencord","version":"1.15.22"}', "src/userplugins/x": "", "dist/patcher.js": "" });
    const { file, args, options } = await startUpdater(join(root, "dist"));
    assert.equal(file, "cmd.exe");
    assert.match(args.at(-1), /mmc-update-.*update\.ps1$/);
    assert.equal(options.env.MMC_SOURCE_PATH, root);
});

test("the updater gets the Equicord folder, for Discord and Equibop", onWindows, async () => {
    const root = tree("My Equicord", {
        "package.json": '{"name":"equicord","version":"1.15.22.5"}', "src/userplugins/x": "",
        "dist/desktop/package.json": '{"name":"equicord","main":"patcher.js"}', "dist/equibop/package.json": '{"name":"equicord","main":"main.js"}'
    });
    for (const name of ["desktop", "desktop.asar", "equibop"]) assert.equal((await startUpdater(join(root, "dist", name))).options.env.MMC_SOURCE_PATH, root, name);
});

test("the updater is told which app runs, so it only restarts that one", onWindows, async () => {
    const root = tree("Target Vencord", { "package.json": '{"name":"vencord","version":"1.15.22"}', "src/userplugins/x": "", "dist/patcher.js": "" });
    for (const [name, target, appName] of [["discord", "desktop", ""], ["vesktop", "app", "vesktop"], ["Equibop", "app", "equibop"]]) {
        globalThis.mmcAppName = name;
        const { env } = (await startUpdater(join(root, "dist"))).options;
        assert.deepEqual([env.MMC_TARGET, env.MMC_APP], [target, appName], name);
    }
    globalThis.mmcAppName = undefined;
});

test("other programs are not mistaken for a mod", onWindows, async () => {
    const root = tree("other", { "package.json": '{"name":"constructor","version":"1"}', "src/userplugins/x": "", "dist/x": "" });
    assert.equal((await startUpdater(join(root, "dist"))).options.env.MMC_SOURCE_PATH, "");
});

test("the update check follows the official release", async () => {
    assert.deepEqual(await native.fetchRemoteVersion(), { ok: true, value: { version: NEXT, changelog: "- New" } });
    assert.deepEqual(requests, [
        ["https://github.com/tsx-awtns/MultiMessageCopy/releases/latest", "manual"],
        [`https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/${NEXT}/version.json`, "error"]
    ]);
});

test("a missing release or a wrong version file is refused", async () => {
    versionFile.version = `${NEXT}1`;
    assert.equal((await native.fetchRemoteVersion()).ok, false);
    location = `https://example.com/${NEXT}`;
    assert.equal((await native.fetchRemoteVersion()).ok, false);
    location = undefined;
    assert.equal((await native.fetchRemoteVersion()).ok, false);
});

test("the updater does not start without a newer version", { skip: process.platform !== "win32" }, async () => {
    location = location.replace(NEXT, CURRENT);
    versionFile.version = CURRENT;
    const result = await native.runUpdater();
    assert.equal(result.ok, false);
    assert.match(result.error, /already up to date/);
});

test("media is only downloaded from Discord", async () => {
    for (const url of ["http://cdn.discordapp.com/a", "https://cdn.discordapp.com.evil.test/a", "https://example.com/a", "file:///c:/a"]) assert.equal((await native.fetchMedia(null, url, 10)).ok, false, url);
});

const setupBytes = new TextEncoder().encode("fake installer");
const { createHash } = await import("node:crypto");
const setupHash = createHash("sha256").update(setupBytes).digest("hex");
let sums;
const plainFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
    const reply = (body, status = 200) => Object.defineProperty(new Response(body, { status }), "url", { value: url });
    if (url.endsWith("/SHA256SUMS.txt")) return sums === undefined ? reply("", 404) : reply(sums);
    if (url.endsWith("/MultiMessageCopy-Setup.exe")) return reply(setupBytes);
    return plainFetch(url, options);
};

async function startInstaller(action, restart = false) {
    const root = tree(`Installer ${action} ${Math.random()}`, { "package.json": '{"name":"equicord","version":"1.15.22"}', "src/userplugins/x": "", "dist/desktop/patcher.js": "" });
    globalThis.mmcDirname = join(root, "dist", "desktop");
    process.env.LOCALAPPDATA = join(folder, "local");
    process.env.APPDATA = join(folder, "roaming");
    let call;
    globalThis.mmcSpawn = (file, args, options) => {
        call = { file, args, options };
        return { once: (event, done) => event === "spawn" && done(), unref() { } };
    };
    return { result: await native.startInstallerAction(undefined, action, restart), call, root };
}

test("only the fixed installer actions can be started", onWindows, async () => {
    sums = `${setupHash}  MultiMessageCopy-Setup.exe`;
    const { result, call } = await startInstaller("rm -rf");
    assert.equal(result.ok, false);
    assert.match(result.error, /not allowed/);
    assert.equal(call, undefined);
});

test("the installer is checked against the release checksum and started with fixed arguments", onWindows, async () => {
    sums = `${setupHash}  MultiMessageCopy-Setup.exe\n${"a".repeat(64)}  MultiMessageCopy.zip`;
    const { result, call, root } = await startInstaller("update", true);
    assert.equal(result.ok, true);
    assert.equal(call.file, join(folder, "local", "MultiMessageCopy", "Setup", "MultiMessageCopy-Setup.exe"));
    assert.deepEqual(call.args.slice(0, 6), ["--update", "--source-path", root, "--target", "desktop", "--silent"]);
    assert.deepEqual(call.args.slice(6, 7), ["--job"]);
    assert.match(call.args[7], /^[0-9a-f-]{36}$/);
    assert.equal(call.args.at(-1), "--restart");
    assert.equal(call.options.windowsHide, true);
    assert.equal(call.options.shell, undefined);
    assert.deepEqual(readFileSync(call.file), Buffer.from(setupBytes));
});

test("an installer that does not match its checksum is never started", onWindows, async () => {
    rmSync(join(folder, "local"), { recursive: true, force: true });
    sums = `${"b".repeat(64)}  MultiMessageCopy-Setup.exe`;
    const { result, call } = await startInstaller("repair");
    assert.equal(result.ok, false);
    assert.match(result.error, /checksum/);
    assert.equal(call, undefined);
});

test("a release without the installer keeps the PowerShell updater", onWindows, async () => {
    sums = undefined;
    const { result, call } = await startInstaller("update");
    assert.deepEqual(result, { ok: false, error: "NO_INSTALLER" });
    assert.equal(call, undefined);
});

test("installer jobs are read by their ID only and removed when finished", async () => {
    process.env.APPDATA = join(folder, "roaming");
    assert.equal((await native.readInstallerJob(undefined, "..\\..\\secret")).ok, false);
    const id = "12345678-1234-1234-1234-123456789abc";
    mkdirSync(join(folder, "roaming", "MultiMessageCopy", "jobs"), { recursive: true });
    const file = join(folder, "roaming", "MultiMessageCopy", "jobs", `${id}.json`);
    const { writeFileSync, existsSync } = await import("node:fs");
    writeFileSync(file, JSON.stringify({ state: "done", events: [{ level: "step", text: "Building Equicord", percent: 45 }], result: { ok: true, code: 0, message: "Done.", notes: ["n"] } }));
    const job = await native.readInstallerJob(undefined, id);
    assert.deepEqual(job, { ok: true, value: { state: "done", step: "Building Equicord", percent: 45, result: { ok: true, code: 0, message: "Done.", notes: ["n"] } } });
    assert.equal(existsSync(file), false);
    assert.deepEqual(await native.readInstallerJob(undefined, id), { ok: true, value: { state: "missing" } });
});
