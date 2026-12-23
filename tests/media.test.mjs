// Nexus Realm
// File: media.test.mjs
// Purpose: Tests the download limits of the media and PDF export in the browser and in the desktop helper.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";

import { loadNative, loadPlugin, modRequire } from "./load.mjs";

const { unzipSync } = modRequire("fflate");
const MB = 1024 ** 2;
const CHANNEL = "1100000000000000000";
const alice = { id: "200000000000000001", username: "alice", global_name: "Alice" };
const stores = {
    ChannelStore: { getChannel: id => ({ id, name: "general", type: 1, recipients: [alice.id] }) },
    ClientThemesBackgroundStore: {}, GuildMemberStore: {}, GuildRoleStore: {}, GuildStore: {}, ReferencedMessageStore: {}, RelationshipStore: {},
    LocaleStore: { locale: "en-US" }, MessageStore: { getMessages: () => undefined, getMessage: () => undefined }, SelectedChannelStore: { getChannelId: () => CHANNEL },
    UserStore: { getUser: () => alice, getCurrentUser: () => alice }, RestAPI: { get: async () => ({ body: [] }) },
    DataStore: { get: async () => undefined, update: async () => { } }
};

const folder = mkdtempSync(join(tmpdir(), "mmc-media-"));
after(() => rmSync(folder, { recursive: true, force: true }));
const page = {};
const isolated = {
    protocol: { handle: (scheme, answer) => { page.schemes = [...page.schemes ?? [], scheme]; page.answer = answer; } },
    webRequest: { onBeforeRequest: check => { page.check = check; } },
    setPermissionRequestHandler() { },
    clearStorageData: async () => { }
};
class PrintWindow {
    webContents = { setWindowOpenHandler() { }, stop() { }, printToPDF: async () => new TextEncoder().encode("%PDF-1.7 test") };
    setContentSize() { }
    async loadURL() { }
    destroy() { }
}
const native = await loadNative(folder, { app: { getPath: () => folder, getName: () => "discord" }, BrowserWindow: PrintWindow, nativeImage: {}, session: { fromPartition: () => isolated } });
let printed;
const bridge = new Proxy({}, {
    get: (_, name) => (...args) => {
        if (name === "renderPdf") printed = args;
        return native[name](null, ...args);
    }
});
const platforms = { browser: await loadPlugin({ stores, native: {}, web: true }), desktop: await loadPlugin({ stores, native: bridge }) };

let files;
let net;
beforeEach(() => {
    files = {};
    net = { sent: 0, held: 0, peak: 0, open: 0, cancelled: 0, started: [] };
});

globalThis.fetch = async (url, options = {}) => {
    const name = new URL(url).pathname.split("/").at(-1);
    const file = files[name] ?? { size: 3 };
    options.signal?.throwIfAborted();
    net.started.push(name);
    net.open++;
    let left = file.size;
    let sent = 0;
    let ended = false;
    const end = (how, keep) => {
        if (ended) return;
        ended = true;
        net.open--;
        if (how) net[how]++;
        if (!keep) net.held -= sent;
    };
    const body = new ReadableStream({
        start(controller) {
            options.signal?.addEventListener("abort", () => {
                if (ended) return;
                end("cancelled");
                controller.error(options.signal.reason);
            }, { once: true });
        },
        async pull(controller) {
            await new Promise(done => setTimeout(done, file.delay ?? 1));
            if (ended) return;
            if (file.breakAfter && sent >= file.breakAfter) {
                end();
                return controller.error(new TypeError("terminated"));
            }
            if (!left) {
                end(undefined, true);
                return controller.close();
            }
            const chunk = new Uint8Array(Math.min(left, 256 * 1024));
            left -= chunk.length;
            sent += chunk.length;
            net.sent += chunk.length;
            net.held += chunk.length;
            net.peak = Math.max(net.peak, net.held);
            controller.enqueue(chunk);
        },
        cancel() { end("cancelled"); }
    }, { highWaterMark: 0 });
    return new Response(body, { headers: { "content-type": "image/png", ...file.length === undefined ? {} : { "content-length": String(file.length) } } });
};

function message(names) {
    return {
        id: "1457000000000000000", channel_id: CHANNEL, type: 0, author: alice, content: "files", timestamp: new Date(Date.UTC(2026, 0, 5)).toISOString(), embeds: [], reactions: [], mentions: [],
        attachments: names.map((name, index) => ({ id: `40000000000000000${index}`, filename: name, url: `https://cdn.discordapp.com/attachments/1/2/${name}`, size: files[name].declared ?? 0, content_type: "image/png" }))
    };
}

async function print(limitMb, media, extra = {}) {
    const plugin = platforms.desktop;
    plugin.settings.store.mediaLimitMb = limitMb;
    const selected = [plugin.platform.toChatMessage({ ...message(Object.keys(files).filter(name => !name.startsWith("embed"))), ...extra }, CHANNEL)];
    const outcome = await plugin.runner.runExport({ channelId: CHANNEL, messages: selected, formats: ["pdf"], media, speed: "fast" }, { signal: new AbortController().signal }, () => { });
    const [html, pictures] = printed;
    return { outcome, html, names: pictures.map(({ url }) => new URL(url).pathname.split("/").at(-1)).sort() };
}

async function run(plugin, limitMb, control = { signal: new AbortController().signal }) {
    plugin.settings.store.mediaLimitMb = limitMb;
    const selected = [plugin.platform.toChatMessage(message(Object.keys(files)), CHANNEL)];
    const outcome = await plugin.runner.runExport({ channelId: CHANNEL, messages: selected, formats: ["json"], media: true, speed: "fast" }, control, () => { });
    const entries = Object.entries(unzipSync(new Uint8Array(await outcome.file.arrayBuffer()))).filter(([name]) => name.startsWith("media/"));
    return { outcome, saved: name => entries.find(([path]) => path.endsWith(name))?.[1].length, count: entries.length };
}

const idle = async () => {
    for (let i = 0; i < 100 && net.open; i++) await new Promise(done => setTimeout(done, 10));
    return net.open;
};
const SLACK = 2 * MB;

for (const [name, plugin] of Object.entries(platforms)) {
    describe(name, () => {
        test("small files are saved completely", async () => {
            files = { "a.png": { size: 1000, declared: 1000, length: 1000 }, "b.png": { size: 2000 } };
            const { saved, outcome } = await run(plugin, 100);
            assert.deepEqual([saved("a.png"), saved("b.png")], [1000, 2000]);
            assert.deepEqual(outcome.warnings, []);
        });

        test("a file with a truthful Content-Length above the limit is not loaded", async () => {
            files = { "big.png": { size: 20 * MB, length: 20 * MB }, "small.png": { size: 1000 } };
            const { saved, outcome } = await run(plugin, 4);
            assert.equal(saved("big.png"), undefined);
            assert.equal(saved("small.png"), 1000);
            assert.ok(net.sent < MB, `${net.sent} bytes were sent`);
            assert.match(outcome.warnings.join(), /1/);
        });

        for (const [title, length] of [["without Content-Length", undefined], ["with a Content-Length that is too small", 10], ["with a Content-Length that is no number", "many"]]) {
            test(`a file ${title} stops at the limit`, async () => {
                files = { "big.png": { size: 40 * MB, length }, "small.png": { size: 1000 } };
                const { saved } = await run(plugin, 4);
                assert.equal(saved("big.png"), undefined);
                assert.equal(saved("small.png"), 1000);
                assert.ok(net.sent <= 4 * MB + SLACK, `${net.sent / MB} MB were sent`);
                assert.equal(await idle(), 0);
            });
        }

        test("parallel downloads of unknown size share one budget", async () => {
            files = Object.fromEntries(Array.from({ length: 5 }, (_, n) => [`f${n}.png`, { size: 8 * MB }]));
            const { count } = await run(plugin, 10);
            assert.ok(net.peak <= 10 * MB + SLACK, `${net.peak / MB} MB were held at once`);
            assert.ok(count <= 1);
        });

        test("a wrong size in the message does not get around the budget", async () => {
            files = Object.fromEntries(Array.from({ length: 5 }, (_, n) => [`f${n}.png`, { size: 8 * MB, declared: 10 }]));
            await run(plugin, 10);
            assert.ok(net.peak <= 10 * MB + SLACK, `${net.peak / MB} MB were held at once`);
        });

        test("a broken connection gives its share back", async () => {
            files = { "broken.png": { size: 9 * MB, breakAfter: 7 * MB, declared: 1 }, "good.png": { size: 9 * MB, declared: 9 * MB, length: 9 * MB, delay: 1 } };
            const first = await run(plugin, 10);
            assert.equal(first.saved("broken.png"), undefined);
            assert.equal(await idle(), 0);
            files = { "good.png": { size: 9 * MB, declared: 9 * MB, length: 9 * MB } };
            assert.equal((await run(plugin, 10)).saved("good.png"), 9 * MB);
        });

        test("cancelling stops running downloads at once", async () => {
            files = Object.fromEntries(Array.from({ length: 5 }, (_, n) => [`f${n}.png`, { size: 30 * MB, delay: 20 }]));
            const abort = new AbortController();
            const started = Date.now();
            const work = run(plugin, 1024, { signal: abort.signal });
            setTimeout(() => abort.abort(), 200);
            await assert.rejects(work);
            assert.ok(Date.now() - started < 1500, `${Date.now() - started} ms`);
            assert.equal(await idle(), 0);
            assert.equal(net.cancelled, 5);
            files = { "after.png": { size: 1000 } };
            assert.equal((await run(plugin, 100)).saved("after.png"), 1000);
        });
    });
}

describe("PDF", () => {
    const embeds = [{ type: "image", image: { url: "https://media.discordapp.net/embed.png", proxy_url: "https://media.discordapp.net/embed.png", width: 10, height: 10 } }];

    test("pictures stay within the media limit without the media download", async () => {
        files = { "big.png": { size: 40 * MB }, "small.png": { size: 1000 } };
        const { outcome, html, names } = await print(4, false);
        assert.ok(html.includes("big.png"));
        assert.deepEqual(names, ["small.png"]);
        assert.ok(net.sent <= 4 * MB + SLACK, `${net.sent / MB} MB were sent`);
        assert.match(outcome.warnings.join(), /4 MB: 1/);
        assert.ok(outcome.file.name.endsWith(".pdf"));
    });

    test("pictures and the media download share one limit and nothing is loaded twice", async () => {
        files = { "a.png": { size: 3 * MB }, "embed.png": { size: 3 * MB } };
        const { outcome, names } = await print(4, true, { embeds });
        assert.deepEqual(names, ["a.png"]);
        assert.deepEqual([...net.started].sort(), ["a.png", "embed.png"]);
        assert.match(outcome.warnings.join(), /4 MB: 1/);
        assert.deepEqual((await print(10, true, { embeds })).names, ["a.png", "embed.png"]);
    });

    test("the print window only gets pictures that were handed over", async () => {
        files = { "a.png": { size: 1000 }, "missing.png": { size: 9 * MB } };
        await print(1, false);
        const cancelled = url => {
            let result;
            page.check({ url }, answer => { result = answer.cancel; });
            return result;
        };
        const address = name => `https://cdn.discordapp.com/attachments/1/2/${name}`;
        assert.equal(cancelled(address("a.png")), false);
        for (const url of [address("missing.png"), address("other.png"), "https://example.com/a.png", "http://cdn.discordapp.com/a.png"]) assert.equal(cancelled(url), true, url);
        const sent = net.sent;
        const answer = page.answer(new Request(address("a.png")));
        assert.equal((await answer.arrayBuffer()).byteLength, 1000);
        assert.equal(page.answer(new Request(address("missing.png"))).status, 404);
        assert.equal(net.sent, sent);
        assert.deepEqual([...new Set(page.schemes)], ["https"]);
    });
});
