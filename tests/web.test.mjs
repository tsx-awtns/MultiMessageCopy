// Nexus Realm
// File: web.test.mjs
// Purpose: Tests the shared plugin as the browser build sees it: no desktop helpers, browser downloads and fetch instead.

import assert from "node:assert/strict";
import { test } from "node:test";

import { loadPlugin, takeFile } from "./load.mjs";

const CHANNEL = "1100000000000000000";
const alice = { id: "200000000000000001", username: "alice", global_name: "Alice" };
const message = n => ({
    id: String((BigInt(Date.UTC(2026, 0, 5, 12) - 1420070400000) << 22n) + BigInt(n)), channel_id: CHANNEL, type: 0, author: alice,
    content: `web message ${n}`, timestamp: new Date(Date.UTC(2026, 0, 5, 12) + n * 1000).toISOString(),
    attachments: n === 1 ? [{ id: "400000000000000001", filename: "cat.png", url: "https://cdn.discordapp.com/attachments/1/2/cat.png", size: 3, content_type: "image/png" }] : [],
    embeds: [], reactions: [], mentions: []
});
const stores = {
    ChannelStore: { getChannel: id => ({ id, name: "general", type: 1, recipients: [alice.id] }) },
    ClientThemesBackgroundStore: {}, GuildMemberStore: {}, GuildRoleStore: {}, GuildStore: {}, ReferencedMessageStore: {}, RelationshipStore: {},
    LocaleStore: { locale: "en-US" }, MessageStore: { getMessages: () => undefined, getMessage: () => undefined }, SelectedChannelStore: { getChannelId: () => CHANNEL },
    UserStore: { getUser: () => alice, getCurrentUser: () => alice },
    RestAPI: { get: async () => ({ body: [] }) },
    DataStore: { get: async () => undefined, update: async () => { } }
};

const fetched = [];
globalThis.fetch = async url => {
    fetched.push(String(url));
    return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
};

const plugin = await loadPlugin({ stores, native: { renderPdf() { throw new Error("must not be used"); } }, web: true });
const selected = [1, 2].map(n => plugin.platform.toChatMessage(message(n), CHANNEL));
const run = (formats, extra = {}) => plugin.runner.runExport({ channelId: CHANNEL, messages: selected, formats, media: false, speed: "fast", ...extra }, { signal: new AbortController().signal }, () => { });

test("the browser build never uses desktop helpers, even when a page defines some", () => {
    assert.deepEqual(plugin.client.getCapabilities(), { desktopHelpers: false, pdf: false, image: false, installUpdates: false, restart: false });
    assert.equal(plugin.client.getClient().app, "Discord Web");
    assert.equal(plugin.updater.canInstallUpdates, false);
});

test("in the browser only PDF is turned off, with a way to get a PDF anyway", () => {
    const off = Object.entries(plugin.formats.EXPORT_FORMATS).filter(([, format]) => format.unavailable).map(([id, format]) => [id, format.unavailable]);
    assert.deepEqual(off, [["pdf", "pdfBrowser"]]);
    assert.match(plugin.i18n.t("pdfBrowser"), /HTML/);
});

for (const id of ["html", "docx", "xlsx", "json", "sql", "csv", "md", "txt", "xml", "jsonl"]) {
    test(`${id} export works in the browser`, async () => {
        const outcome = await run([id]);
        const { state, name, bytes } = await takeFile(outcome);
        assert.equal(state, "started");
        assert.equal(bytes.length, outcome.size);
        assert.ok(bytes.length > 0 && name.endsWith(`.${id}`));
    });
}

test("attachments are loaded with fetch in the browser", async () => {
    const outcome = await run(["json"], { media: true });
    assert.ok(fetched.some(url => url.includes("cat.png")), fetched.join("\n"));
    assert.ok((await takeFile(outcome)).bytes.length > 0);
});

test("PDF in the browser fails with the explanation instead of crashing", async () => {
    await assert.rejects(plugin.formats.EXPORT_FORMATS.pdf.run({}, {}), new RegExp(plugin.i18n.t("desktopOnly").split(":")[0]));
});

const NEWEST = "99.0.0";
const complete = () => ({
    tag_name: NEWEST, draft: false, prerelease: false,
    assets: ["MultiMessageCopy.zip", "MultiMessageCopy-Setup.exe", "SHA256SUMS.txt", "setup.ps1", "update.ps1", "uninstall.ps1"].map(name => ({ name, state: "uploaded", size: 1, browser_download_url: `https://github.com/tsx-awtns/MultiMessageCopy/releases/download/${NEWEST}/${name}` }))
});

test("the browser build only offers a complete published release", async () => {
    const plain = globalThis.fetch;
    let release, file, asked;
    globalThis.fetch = async url => {
        asked.push(url);
        if (url === "https://api.github.com/repos/tsx-awtns/MultiMessageCopy/releases/latest") return release ? Response.json(release) : new Response("", { status: 404 });
        return Response.json(file);
    };
    const check = async (change = () => { }) => {
        release = complete();
        file = { name: "MultiMessageCopy", version: NEWEST, changelog: "- New" };
        asked = [];
        change();
        return plugin.updater.checkForUpdate();
    };
    const good = await check();
    assert.deepEqual([good.available, good.latest, good.changelog, good.checkFailed], [true, NEWEST, "- New", false]);
    assert.ok(asked.every(url => !url.includes("/main/")) && asked[1].endsWith(`/${NEWEST}/version.json`));
    const wrong = {
        "main is newer, but nothing is published": () => { release = undefined; },
        "a draft": () => { release.draft = true; },
        "a pre-release": () => { release.prerelease = true; },
        "a missing file": () => { release.assets.pop(); },
        "a file that is still uploaded": () => { release.assets[0].state = "starter"; },
        "an empty file": () => { release.assets[1].size = 0; },
        "files of another version": () => { release.assets[0].browser_download_url = release.assets[0].browser_download_url.replace(NEWEST, "98.0.0"); },
        "the version file of another version": () => { file.version = "98.0.0"; }
    };
    for (const [name, change] of Object.entries(wrong)) assert.equal((await check(change)).checkFailed, true, name);
    globalThis.fetch = async () => { throw new TypeError("offline"); };
    assert.equal((await plugin.updater.checkForUpdate()).checkFailed, true);
    globalThis.fetch = plain;
});
