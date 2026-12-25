// Nexus Realm
// File: plugin.test.mjs
// Purpose: Tests reactions, all export formats, history loading, hiding names, images and languages.

import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { gunzipSync } from "node:zlib";

import { createDesktop, loadNative, loadPlugin, modRequire, pngBytes, root, takeFile } from "./load.mjs";

const { unzipSync, strFromU8 } = modRequire("fflate");

const CHANNEL = "1100000000000000000";
const EPOCH = 1420070400000n;
const idAt = (time, n = 0) => String(((BigInt(time) - EPOCH) << 22n) + BigInt(n));
const START = Date.UTC(2026, 0, 5, 12);
const alice = { id: "200000000000000001", username: "alice", global_name: "Alice" };
const bob = { id: "200000000000000002", username: "bob", global_name: "Bob" };

function rawMessage(n, extra = {}) {
    const time = START + n * 60_000;
    return { id: idAt(time, n), channel_id: CHANNEL, type: 0, author: n % 2 ? bob : alice, content: `message number ${n}`, timestamp: new Date(time).toISOString(), attachments: [], embeds: [], reactions: [], mentions: [], ...extra };
}

const apiReactions = [
    { emoji: { id: null, name: "🔥" }, count: 35, burst_count: 6, count_details: { burst: 6, normal: 29 }, me: false, me_burst: false },
    { emoji: { id: "300000000000000001", name: "blob" }, count: 1, burst_count: 1, count_details: { burst: 1, normal: 0 }, me: false, me_burst: true },
    { emoji: { id: null, name: "👍" }, count: 4, burst_count: 0, count_details: { burst: 0, normal: 4 }, me: true, me_burst: false }
];
const storeReactions = apiReactions.map(reaction => ({ ...reaction, count: reaction.count_details.normal }));

const server = { messages: [], requests: [] };
const saved = new Map();
const stores = {
    ChannelStore: { getChannel: id => ({ id, name: "general", type: 1, recipients: [alice.id, bob.id] }) },
    ClientThemesBackgroundStore: {}, GuildMemberStore: {}, GuildRoleStore: {}, GuildStore: {}, ReferencedMessageStore: {}, RelationshipStore: {},
    LocaleStore: { locale: "en-US" }, MessageStore: { getMessages: () => undefined, getMessage: () => undefined }, SelectedChannelStore: { getChannelId: () => CHANNEL },
    UserStore: { getUser: id => [alice, bob].find(user => user.id === id), getCurrentUser: () => alice },
    RestAPI: {
        async get({ query }) {
            server.requests.push(query);
            const before = query.before ? BigInt(query.before) : 1n << 63n;
            return { body: server.messages.filter(message => BigInt(message.id) < before).sort((a, b) => BigInt(a.id) < BigInt(b.id) ? 1 : -1).slice(0, query.limit) };
        }
    },
    DataStore: { get: async key => saved.get(key), update: async (key, change) => void saved.set(key, change(saved.get(key))) }
};
const folder = mkdtempSync(join(tmpdir(), "mmc-plugin-"));
after(() => rmSync(folder, { recursive: true, force: true }));
globalThis.fetch = async () => new Response(pngBytes(), { headers: { "content-type": "image/png" } });
const desktop = createDesktop(folder);

const plugin = await loadPlugin({ stores, native: desktop.connect(await loadNative(folder, desktop.electron)) });
const { runExport } = plugin.runner;
const control = () => ({ signal: new AbortController().signal });
const convert = raw => plugin.platform.toChatMessage(raw, CHANNEL);

const rich = rawMessage(3, {
    content: 'Hello <@200000000000000002> & "quotes", commas; ünïcode 🎉\nsecond line',
    edited_timestamp: new Date(START + 999_000).toISOString(),
    pinned: true,
    mentions: [bob],
    attachments: [{ id: "400000000000000001", filename: "cat.png", url: "https://cdn.discordapp.com/attachments/1/2/cat.png", size: 3, content_type: "image/png", width: 10, height: 10 }],
    embeds: [{ type: "rich", title: "Embed title", description: "Embed text", url: "https://example.com", fields: [{ name: "Field", value: "Value" }] }],
    sticker_items: [{ id: "500000000000000001", name: "Wave", format_type: 1 }],
    reactions: apiReactions,
    poll: { question: { text: "Lunch?" }, answers: [{ answer_id: 1, poll_media: { text: "Pizza" } }], results: { answer_counts: [{ id: 1, count: 2 }] } }
});
const chat = [rawMessage(1), rawMessage(2, { type: 19, message_reference: { message_id: rawMessage(1).id, channel_id: CHANNEL }, referenced_message: rawMessage(1) }), rich, rawMessage(4, { content: "=SUM(A1)" })];
const selected = chat.map(convert);

async function exportAs(id, extra = {}) {
    const outcome = await runExport({ channelId: CHANNEL, messages: selected, formats: [id], media: false, speed: "fast", ...extra }, control(), () => { });
    return { outcome, ...await takeFile(outcome, desktop) };
}

function assertXml(text) {
    const open = [];
    for (const [, close, name, empty] of text.replace(/<\?.*?\?>/gs, "").matchAll(/<(\/?)([\w:.-]+)(?:\s+[\w:.-]+="[^"<]*")*\s*(\/?)>/g)) {
        if (close) assert.equal(open.pop(), name);
        else if (!empty) open.push(name);
    }
    assert.deepEqual(open, []);
    assert.doesNotMatch(text, /&(?!(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/i);
}

async function unlock(html) {
    const decode = value => Uint8Array.from(Buffer.from(value, "base64"));
    const secret = /id="key">([^<]+)</.exec(html)[1];
    const blocks = [...html.matchAll(/class="block">([^<]+)</g)].map(match => match[1]);
    const key = await webcrypto.subtle.importKey("raw", decode(secret), "AES-GCM", false, ["decrypt"]);
    const texts = [];
    for (const [index, block] of blocks.entries()) {
        const additionalData = new TextEncoder().encode(`${index}/${blocks.length}`);
        const data = await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: decode(block.slice(0, 16)), additionalData }, key, decode(block.slice(16)));
        texts.push(gunzipSync(new Uint8Array(data)).toString());
    }
    return texts.join("");
}

test("super reactions are counted once, from the API and from the client", () => {
    const fromApi = convert({ ...rich, reactions: apiReactions }).reactions;
    const fromClient = convert({ ...rich, timestamp: new Date(rich.timestamp), reactions: storeReactions }).reactions;
    assert.deepEqual(fromApi.map(r => r.count), [35, 1, 4]);
    assert.deepEqual(fromClient, fromApi);
    assert.deepEqual(fromApi.map(r => r.me), [false, true, true]);
});

test("reactions without super reaction fields keep their count", () => {
    const reactions = [{ emoji: { name: "x" }, count: 7 }, { emoji: { name: "y" } }];
    assert.deepEqual(convert({ ...rich, timestamp: new Date(), reactions }).reactions.map(r => r.count), [7, 1]);
});

test("poll votes, which the client stores as reactions, are left out", () => {
    const votes = [{ emoji: { name: "" }, count: 0, burst_count: 0, count_details: { vote: 76 } }];
    const message = convert({ ...rich, timestamp: new Date(rich.timestamp), reactions: [...votes, ...storeReactions] });
    assert.deepEqual(message.reactions.map(r => r.count), [35, 1, 4]);
});

test("copied text shows the full number of super reactions", () => {
    const message = convert({ ...rich, timestamp: new Date(rich.timestamp), reactions: storeReactions });
    assert.equal(plugin.copyFormats.describeReactions(message), "🔥 35  :blob: 1  👍 4");
});

test("there are eleven export formats", () => {
    assert.deepEqual(Object.keys(plugin.formats.EXPORT_FORMATS), ["html", "pdf", "docx", "xlsx", "json", "sql", "csv", "md", "txt", "xml", "jsonl"]);
});

test("HTML is encrypted, opens with its key and fails after a change", async () => {
    const { text } = await exportAs("html");
    assert.ok(text.startsWith("<!DOCTYPE html>"));
    assert.ok(!text.includes("message number 1"));
    const content = await unlock(text);
    for (const part of ["message number 1", "ünïcode 🎉", "cat.png", "Embed title", "Wave", "Lunch?", "35"]) assert.ok(content.includes(part), part);
    const block = /class="block">([^<]+)</.exec(text)[1];
    await assert.rejects(unlock(text.replace(block, block.slice(0, 40) + (block[40] === "A" ? "B" : "A") + block.slice(41))));
});

test("PDF hands a complete page to the desktop helper", async () => {
    const { text } = await exportAs("pdf");
    assert.ok(text.startsWith("%PDF-"));
    const printed = desktop.state.printed.at(-1);
    assert.ok(printed.startsWith("<!DOCTYPE html>") && printed.includes("message number 1") && printed.includes("35"));
});

test("Word and Excel are valid archives with valid XML", async () => {
    for (const [id, main] of [["docx", "word/document.xml"], ["xlsx", "xl/workbook.xml"]]) {
        const files = unzipSync((await exportAs(id)).bytes);
        assert.ok(files["[Content_Types].xml"] && files[main], id);
        const parts = Object.entries(files).filter(([name]) => /\.(xml|rels)$/.test(name)).map(([, data]) => strFromU8(data));
        parts.forEach(assertXml);
        const all = parts.join("");
        assert.ok(all.includes("message number 1") && all.includes("ünïcode 🎉") && all.includes("🔥 35"), id);
    }
});

test("JSON and JSON Lines contain every message", async () => {
    const json = JSON.parse((await exportAs("json")).text);
    assert.equal(json.exportVersion, 2);
    assert.equal(json.messageCount, 4);
    assert.deepEqual(json.messages[2].reactions.map(r => r.count), [35, 1, 4]);
    const lines = (await exportAs("jsonl")).text.trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(lines, json.messages);
});

test("SQL runs in SQLite", async () => {
    const { text } = await exportAs("sql");
    const database = new DatabaseSync(":memory:");
    database.exec(text);
    assert.equal(database.prepare("SELECT COUNT(*) AS n FROM discord_messages").get().n, 4);
    assert.deepEqual(database.prepare("SELECT count FROM discord_reactions ORDER BY position").all().map(row => row.count), [35, 1, 4]);
    for (const dialect of ["postgres", "mysql"]) {
        plugin.settings.store.sqlDialect = dialect;
        assert.ok((await exportAs("sql")).text.includes("message number 1"));
    }
    plugin.settings.store.sqlDialect = "sqlite";
});

test("CSV has one row per message and no active formulas", async () => {
    const { text } = await exportAs("csv");
    const rows = [...text.slice(text.charCodeAt(0) === 0xfeff ? 1 : 0).matchAll(/(?:"(?:[^"]|"")*"|[^",\r\n]*)(,|\r\n)/g)].filter(match => match[1] === "\r\n");
    assert.equal(rows.length, 5);
    assert.ok(text.includes("'=SUM(A1)") && text.includes("🔥 35"));
});

test("XML, Markdown and Text are complete", async () => {
    const xml = (await exportAs("xml")).text;
    assertXml(xml);
    for (const text of [xml, (await exportAs("md")).text, (await exportAs("txt")).text]) {
        for (const part of ["message number 1", "ünïcode 🎉", "cat.png", "Wave", "35"]) assert.ok(text.includes(part), part);
    }
});

test("several formats and media become one ZIP", async () => {
    const { outcome, bytes } = await exportAs("json", { formats: ["json", "txt", "html"], media: true });
    const files = Object.keys(unzipSync(bytes));
    assert.ok(outcome.name.endsWith(".zip"));
    assert.equal(files.filter(name => /\.(json|txt|html)$/.test(name)).length, 3);
    assert.ok(files.some(name => name.startsWith("media/") && name.endsWith("cat.png")));
});

test("long chats load page by page, without gaps or duplicates", async () => {
    server.messages = Array.from({ length: 250 }, (_, n) => rawMessage(n));
    server.requests.length = 0;
    const { outcome, text } = await exportAs("json", { messages: undefined });
    const ids = JSON.parse(text).messages.map(message => message.id);
    assert.equal(server.requests.length, 3);
    assert.equal(new Set(ids).size, 250);
    assert.deepEqual(ids, server.messages.map(message => message.id));
    assert.ok(outcome.complete);
    assert.equal(outcome.newestId, ids.at(-1));
});

test("only new messages continue after the saved checkpoint", async () => {
    server.messages = Array.from({ length: 30 }, (_, n) => rawMessage(n));
    await plugin.lastExport.rememberExport(CHANNEL, rawMessage(19).id);
    await plugin.lastExport.rememberExport(CHANNEL, rawMessage(5).id);
    const { messageId } = await plugin.lastExport.readLastExport(CHANNEL);
    assert.equal(messageId, rawMessage(19).id);
    const { text } = await exportAs("json", { messages: undefined, afterId: messageId });
    assert.deepEqual(JSON.parse(text).messages.map(message => message.id), server.messages.slice(20).map(message => message.id));
    await assert.rejects(exportAs("json", { messages: undefined, afterId: rawMessage(29).id }), error => error.constructor.name === "NothingNewError");
});

test("hidden names leave no trace in any text format", async () => {
    for (const id of ["json", "jsonl", "csv", "sql", "xml", "md", "txt"]) {
        const { text } = await exportAs(id, { hideNames: true, hiddenWords: ["second"] });
        assert.doesNotMatch(text, /alice|\bbob\b|20000000000000000|second line/i, id);
        assert.ok(text.includes("Person A") && text.includes("35"), id);
    }
});

test("image books have hash names, every message and an index", async () => {
    const messages = Array.from({ length: 60 }, (_, n) => convert(rawMessage(n)));
    const target = await plugin.targets.openTarget({ kind: "image", mediaBytes: 0, signal: new AbortController().signal });
    const book = plugin.imageBook.openImageBook(target);
    let start = 0;
    let page = 0;
    while (start < messages.length) {
        const drawn = await plugin.imageBook.drawPage(messages, start, async batch => ({ png: new Uint8Array([137, 80, 78, 71, ++page]), width: 10, height: 10, tops: batch.map((_, n) => n), cut: false }));
        await book.add(drawn);
        start += drawn.messages.length;
    }
    const doc = plugin.documents.buildDocument({ channel: { id: CHANNEL, name: "general", type: 1, recipientNames: [] }, messages, source: "selection", complete: true });
    const { key, name } = await book.finish(doc);
    const { bytes } = await takeFile({ save: () => target.save(key, name, "application/zip"), close: () => target.end() }, desktop);
    const files = unzipSync(bytes);
    const index = JSON.parse(strFromU8(files["index.json"]));
    assert.equal(index.imageCount, 3);
    assert.deepEqual(index.images.flatMap(image => image.content.map(entry => entry.id)), messages.map(message => message.id));
    for (const { file } of index.images) assert.ok(file.includes(createHash("sha256").update(files[file]).digest("hex").slice(0, 16)));
});

test("ranges select everything between two messages", async () => {
    const messages = Array.from({ length: 20 }, (_, n) => convert(rawMessage(n)));
    const selection = new plugin.selection.Selection(
        { cached: () => ({ messages, atStart: true, atEnd: true }), newest: async () => messages, between: async () => messages },
        { maxSelection: 5000, selectAllLimit: () => 10, loadsHistory: () => true, includeSystem: () => true }
    );
    selection.enter(CHANNEL);
    selection.toggle(messages[3].id);
    await selection.selectRange(messages[8].id);
    assert.deepEqual(selection.messages().map(m => m.id), messages.slice(3, 9).map(m => m.id));
    selection.clear();
    await selection.selectAll();
    assert.equal(selection.size, 10);
});

test("all seven copy formats contain the messages", () => {
    const formats = Object.keys(plugin.copyFormats.copyFormatNames());
    assert.equal(formats.length, 7);
    for (const format of formats) {
        const text = plugin.copyFormats.formatMessages(selected, {
            format, template: "{author} ({date}): {content}", separator: "\n\n", dateFormat: "DD.MM.YYYY, HH:mm:ss", mediaFormat: "separate",
            timestamps: true, replies: true, attachments: true, embeds: true, stickers: true, reactions: true, mentionsAsText: true, authorIds: true, links: true
        });
        for (const part of ["message number 1", "ünïcode 🎉", "cat.png", "Alice", "35"]) assert.ok(text.includes(part), `${format}: ${part}`);
    }
});

test("every language is complete and names the right mod", () => {
    const keys = Object.keys(plugin.en).sort();
    const languages = Object.entries(plugin.languages.TRANSLATIONS);
    assert.ok(languages.length >= 32);
    for (const [language, texts] of languages) {
        for (const key of keys) {
            assert.ok(texts[key], `${language}: ${key}`);
            const placeholders = value => [...value.matchAll(/\{\w+\}/g)].map(String).sort();
            assert.deepEqual([...new Set(placeholders(texts[key]))], [...new Set(placeholders(plugin.en[key]))], `${language}: ${key}`);
        }
        plugin.i18n.connectLanguage(() => language);
        plugin.i18n.setPlatform("Equicord", "Equibop");
        assert.match(plugin.i18n.t("updateManual"), /Equicord/, language);
        assert.doesNotMatch(plugin.i18n.t("updateExplain"), /Vencord/, language);
        plugin.i18n.setPlatform("Vencord", "Discord");
        assert.equal(plugin.i18n.t("updateManual"), texts.updateManual);
    }
    plugin.i18n.connectLanguage(() => "en-US");
});
