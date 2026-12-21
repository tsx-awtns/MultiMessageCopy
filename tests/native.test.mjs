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
