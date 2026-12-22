// Nexus Realm
// File: web.test.mjs
// Purpose: Tests the shared plugin as the browser build sees it: no desktop helpers, browser downloads and fetch instead.

import assert from "node:assert/strict";
import { test } from "node:test";

import { loadPlugin } from "./load.mjs";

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
        assert.ok(outcome.file.size > 0);
        assert.ok(outcome.file.name.length > 0);
    });
}

test("attachments are loaded with fetch in the browser", async () => {
    const outcome = await run(["json"], { media: true });
    assert.ok(fetched.some(url => url.includes("cat.png")), fetched.join("\n"));
    assert.ok(outcome.file.size > 0);
});

test("PDF in the browser fails with the explanation instead of crashing", async () => {
    await assert.rejects(plugin.formats.EXPORT_FORMATS.pdf.run({}, {}), new RegExp(plugin.i18n.t("desktopOnly").split(":")[0]));
});
