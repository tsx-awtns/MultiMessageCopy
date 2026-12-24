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
let missingAsset;
let sums;
let releaseSums;
const ASSETS = ["MultiMessageCopy.zip", "MultiMessageCopy-Setup.exe", "setup.ps1", "update.ps1", "uninstall.ps1"];
const listOf = names => names.map(name => `${"a".repeat(64)}  ${name}\n`).join("");
const official = `https://github.com/tsx-awtns/MultiMessageCopy/releases/download/${NEXT}`;
beforeEach(() => {
    requests.length = 0;
    missingAsset = undefined;
    releaseSums = listOf(ASSETS);
    location = `https://github.com/tsx-awtns/MultiMessageCopy/releases/tag/${NEXT}`;
    versionFile = { name: "MultiMessageCopy", version: NEXT, changelog: "- New" };
});
globalThis.fetch = async (url, options) => {
    requests.push([url, options.redirect]);
    if (options.method === "HEAD" && url.includes("/releases/download/")) return new Response(null, { status: url.endsWith(`/${missingAsset}`) ? 404 : 302 });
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
        [`${official}/SHA256SUMS.txt`, "follow"],
        ...ASSETS.map(name => [`${official}/${name}`, "manual"]),
        [`https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/${NEXT}/version.json`, "error"]
    ]);
});

test("a release without all its files is never offered", async () => {
    for (const name of ASSETS) {
        missingAsset = name;
        assert.match((await native.fetchRemoteVersion()).error, /is not complete/, name);
        missingAsset = undefined;
        releaseSums = listOf(ASSETS.filter(item => item !== name));
        assert.match((await native.fetchRemoteVersion()).error, /is not complete/, name);
        releaseSums = listOf(ASSETS);
    }
    releaseSums = undefined;
    assert.equal((await native.fetchRemoteVersion()).ok, false);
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

async function endJob({ result, call }, job) {
    const { writeFileSync } = await import("node:fs");
    const jobs = join(process.env.APPDATA, "MultiMessageCopy", "jobs");
    mkdirSync(jobs, { recursive: true });
    if (job) writeFileSync(join(jobs, `${result.value}.json`), JSON.stringify(job));
    call.exit?.();
    return (await native.readInstallerJob(undefined, result.value)).value;
}

const setupBytes = new TextEncoder().encode("fake installer");
const { createHash } = await import("node:crypto");
const setupHash = createHash("sha256").update(setupBytes).digest("hex");
const plainFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
    const reply = (body, status = 200) => Object.defineProperty(new Response(body, { status }), "url", { value: url });
    if (url.endsWith("/SHA256SUMS.txt")) {
        requests.push([url, options.redirect]);
        return (releaseSums ?? sums) === undefined ? reply("", 404) : reply(releaseSums ?? sums);
    }
    if (options.method !== "HEAD" && url.endsWith("/MultiMessageCopy-Setup.exe")) return reply(setupBytes);
    return plainFetch(url, options);
};

async function startInstaller(action, restart = false) {
    releaseSums = undefined;
    const root = tree(`Installer ${action} ${Math.random()}`, { "package.json": '{"name":"equicord","version":"1.15.22"}', "src/userplugins/x": "", "dist/desktop/patcher.js": "" });
    globalThis.mmcDirname = join(root, "dist", "desktop");
    process.env.LOCALAPPDATA = join(folder, "local");
    process.env.APPDATA = join(folder, "roaming");
    let call;
    globalThis.mmcSpawn = (file, args, options) => {
        call = { file, args, options };
        return { once: (event, done) => { if (event === "spawn") done(); else if (event === "exit") call.exit = done; }, unref() { } };
    };
    const result = await native.startInstallerAction(undefined, action, restart);
    return { result, call, root };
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
    const started = await startInstaller("update", true);
    const { result, call, root } = started;
    assert.equal(result.ok, true);
    await endJob(started, { state: "done", events: [], result: { ok: true, code: 0, message: "", notes: [] } });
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
    writeFileSync(file, JSON.stringify({ state: "done", events: [{ level: "step", text: "Building Equicord", percent: 45 }], result: { ok: true, code: 0, message: "Done.", notes: ["n"], version: "6.4.0" } }));
    const job = await native.readInstallerJob(undefined, id);
    assert.deepEqual(job, { ok: true, value: { state: "done", step: "Building Equicord", percent: 45, result: { ok: true, code: 0, message: "Done.", notes: ["n"], version: "6.4.0" } } });
    assert.equal(existsSync(file), false);
    assert.deepEqual(await native.readInstallerJob(undefined, id), { ok: true, value: { state: "missing" } });
});

const bundled = version => `var a="MultiMessageCopy",b="${version}",c="https://github.com/tsx-awtns/MultiMessageCopy",d=1;`;
const plain = version => `var PLUGIN_NAME = "MultiMessageCopy";\nvar PLUGIN_VERSION = "${version}";\nvar REPO_URL = "https://github.com/tsx-awtns/MultiMessageCopy";\n`;

function installation(name, { main, renderer, source, record, dist = "dist/desktop", files = ["patcher.js", "renderer.js"], app = "discord" }) {
    const root = tree(name, {
        "package.json": '{"name":"equicord","version":"1.15.22"}', "src/userplugins/x": "",
        ...main === undefined ? {} : { [`${dist}/${files[0]}`]: main },
        ...renderer === undefined ? {} : { [`${dist}/${files[1]}`]: renderer },
        ...source ? { "src/userplugins/MultiMessageCopy/src/constants.ts": `export const PLUGIN_VERSION = "${source}";` } : {},
        ...record ? { "src/userplugins/MultiMessageCopy/installed-version.json": JSON.stringify({ version: record }) } : {}
    });
    globalThis.mmcDirname = join(root, dist);
    globalThis.mmcAppName = app;
    return root;
}
const install = async () => (await native.readInstallState()).value;

test("the installed version comes from the build that the client loads, for every client", async () => {
    process.env.APPDATA = join(folder, "roaming");
    installation("State Discord", { main: bundled("6.9.0"), renderer: bundled("6.9.0"), source: "6.9.0", record: "6.9.0" });
    assert.deepEqual(await install(), { running: CURRENT, installed: "6.9.0", intact: true, rebuilt: false, busy: false, job: undefined });
    for (const [app, dist, files] of [["vesktop", "dist", ["vencordDesktopMain.js", "vencordDesktopRenderer.js"]], ["Equibop", "dist/equibop", ["main.js", "renderer.js"]]]) {
        installation(`State ${app}`, { main: plain("6.8.0"), renderer: bundled("6.8.0"), source: "6.8.0", dist, files, app });
        assert.equal((await install()).installed, "6.8.0", app);
    }
    const root = tree("State asar", { "package.json": '{"name":"equicord"}', "src/userplugins/x": "", "dist/desktop.asar": `header${bundled("6.7.0")}\n${bundled("6.7.0")}` });
    globalThis.mmcDirname = join(root, "dist", "desktop.asar");
    globalThis.mmcAppName = "discord";
    assert.deepEqual([(await install()).installed, (await install()).intact], ["6.7.0", true]);
});

test("a version file is never trusted when the build says something else", async () => {
    installation("Failed build", { main: bundled("6.3.0"), renderer: bundled("6.3.0"), source: "6.9.0", record: "6.9.0" });
    assert.deepEqual([(await install()).installed, (await install()).intact], ["6.3.0", false]);
    installation("Half build", { main: bundled("6.9.0"), renderer: bundled("6.3.0"), source: "6.9.0", record: "6.9.0" });
    assert.equal((await install()).intact, false);
    installation("No renderer", { main: bundled("6.9.0"), source: "6.9.0", record: "6.9.0" });
    assert.equal((await install()).intact, false);
    installation("Old record", { main: bundled("6.3.0"), renderer: bundled("6.3.0"), source: "6.3.0", record: "6.9.0" });
    assert.deepEqual([(await install()).installed, (await install()).intact], ["6.3.0", true]);
    installation("Removed", { main: "x", renderer: "y" });
    assert.deepEqual([(await install()).installed, (await install()).intact], [null, true]);
    globalThis.mmcAppName = undefined;
});

test("only one installation runs at a time", onWindows, async () => {
    sums = `${setupHash}  MultiMessageCopy-Setup.exe`;
    const first = await startInstaller("update");
    assert.equal(first.result.ok, true);
    assert.deepEqual((await install()).job, { id: first.result.value, action: "update" });
    assert.deepEqual((await startInstaller("repair")).result, { ok: false, error: "BUSY" });
    assert.deepEqual(await native.runUpdater(), { ok: false, error: "BUSY" });
    assert.equal((await endJob(first, { state: "done", events: [], result: { ok: true, code: 0, message: "", notes: [], version: NEXT } })).state, "done");
    assert.equal((await install()).busy, false);
    const both = await Promise.all([startInstaller("update"), startInstaller("update")]);
    assert.equal(both.filter(item => item.result.ok).length, 1);
    await endJob({ result: both.find(item => item.result.ok).result, call: {} }, { state: "failed", events: [], result: { ok: false, code: 6, message: "x", notes: [] } });
});

test("an installer that ends without a result counts as failed", onWindows, async () => {
    for (const job of [undefined, { state: "running", events: [], result: null }]) {
        const { state, result } = await endJob(await startInstaller("update"), job);
        assert.equal(state, "failed");
        assert.equal(result.ok, false);
        assert.equal((await install()).busy, false);
    }
});

test("a finished repair needs a restart although the version stays the same, a failed one does not", onWindows, async () => {
    await endJob(await startInstaller("repair"), { state: "failed", events: [], result: { ok: false, code: 6, message: "", notes: [] } });
    assert.equal((await install()).rebuilt, false);
    await endJob(await startInstaller("repair"), { state: "done", events: [], result: { ok: true, code: 0, message: "", notes: [] } });
    assert.equal((await install()).rebuilt, true);
});

test("a change by Setup.exe or a script is seen through its folder lock and blocks a second one", onWindows, async () => {
    const { spawn } = await import("node:child_process");
    const { result, call, root } = await startInstaller("update");
    await endJob({ result, call }, { state: "done", events: [], result: { ok: true, code: 0, message: "", notes: [] } });
    const id = createHash("sha256").update(`lock||${root.toLowerCase()}`).digest("hex").slice(0, 12);
    const locks = join(process.env.APPDATA, "MultiMessageCopy", "locks");
    mkdirSync(locks, { recursive: true });
    const holder = spawn("powershell.exe", ["-NoProfile", "-Command", "$f = [IO.File]::Open($env:MMC_LOCK, 'OpenOrCreate', 'ReadWrite', 'None'); 'locked'; [Console]::In.ReadLine() | Out-Null"], { env: { ...process.env, MMC_LOCK: join(locks, `${id}.lock`) }, stdio: ["pipe", "pipe", "ignore"] });
    try {
        await new Promise(done => holder.stdout.once("data", done));
        globalThis.mmcDirname = join(root, "dist", "desktop");
        assert.equal((await install()).busy, true);
        assert.deepEqual(await native.startInstallerAction(undefined, "update", false), { ok: false, error: "BUSY" });
    } finally {
        const closed = new Promise(done => holder.once("close", done));
        holder.kill();
        await closed;
    }
    assert.equal((await install()).busy, false);
});

test("an installer of 6.3.0 or 6.3.1, which does not know the lock, is noticed while it works", onWindows, async () => {
    const { spawn } = await import("node:child_process");
    const { copyFileSync } = await import("node:fs");
    const { join: joinPath } = await import("node:path");
    const program = join(folder, "MultiMessageCopy-Setup.exe");
    copyFileSync(joinPath(process.env.SystemRoot, "System32", "cmd.exe"), program);
    const old = spawn(program, ["/d", "/c", "pause"], { stdio: ["pipe", "ignore", "ignore"] });
    await new Promise(done => old.once("spawn", done));
    try {
        assert.equal((await install()).busy, false, "an open window that changes nothing does not block");
        const work = join(folder, `mmc-setup-${old.pid}-1a`);
        mkdirSync(work);
        assert.equal((await install()).busy, true);
        assert.deepEqual(await native.startInstallerAction(undefined, "update", false), { ok: false, error: "BUSY" });
        assert.deepEqual(await native.runUpdater(), { ok: false, error: "BUSY" });
    } finally {
        const closed = new Promise(done => old.once("close", done));
        old.kill();
        await closed;
    }
    assert.equal((await install()).busy, false, "a folder left behind by a crash does not block");
});
