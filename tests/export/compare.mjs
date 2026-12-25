// Nexus Realm
// File: tests/export/compare.mjs
// Purpose: Exports the same made-up chat with 6.5.1 and with this version, and compares the content of every format.

import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

import { createDesktop, modRequire } from "../load.mjs";
import { CHANNEL, fakeFetch, rawMessages, stores } from "./sample.mjs";
import { openNative, openPlugin, prepare, read, saveTo } from "./version.mjs";

const { unzipSync } = modRequire("fflate");
const NOW = Date.UTC(2026, 5, 1, 12);
const RealDate = Date;
globalThis.Date = class extends RealDate {
    constructor(...values) { super(...values.length ? values : [NOW]); }
    static now() { return NOW; }
};
globalThis.fetch = fakeFetch();
const folder = mkdtempSync(join(tmpdir(), "mmc-compare-"));
const decoder = new TextDecoder();

async function openHtml(html) {
    const decode = value => Uint8Array.from(Buffer.from(value, "base64"));
    const key = await webcrypto.subtle.importKey("raw", decode(/id="key">([^<]+)</.exec(html)[1]), "AES-GCM", false, ["decrypt"]);
    const blocks = [...html.matchAll(/class="block">([^<]+)</g)].map(match => match[1]);
    const texts = [];
    for (const [index, block] of blocks.entries()) {
        const additionalData = new TextEncoder().encode(`${index}/${blocks.length}`);
        texts.push(gunzipSync(new Uint8Array(await webcrypto.subtle.decrypt({ name: "AES-GCM", iv: decode(block.slice(0, 16)), additionalData }, key, decode(block.slice(16))))).toString());
    }
    return { frame: html.replace(/(id="key"|class="block")>[^<]+</g, "$1><"), texts };
}

async function describe(name, bytes) {
    if (name.endsWith(".html")) return openHtml(decoder.decode(bytes));
    if (/\.(docx|xlsx)$/.test(name)) return Object.fromEntries(Object.entries(unzipSync(bytes)).map(([path, data]) => [path, /\.(xml|rels)$/.test(path) ? decoder.decode(data) : Buffer.from(data).toString("base64")]));
    if (name.endsWith(".pdf")) return decoder.decode(bytes);
    return name.startsWith("media/") ? Buffer.from(bytes).toString("base64") : decoder.decode(bytes);
}

async function exportWith(version, web, request) {
    const place = join(folder, `${version}-${web}`);
    mkdirSync(place, { recursive: true });
    const { plugin: file, native } = await prepare(version, web);
    const desktop = createDesktop(place);
    const plugin = await openPlugin(`${file}`, stores, web ? {} : desktop.connect(openNative(native, place, desktop.electron)));
    const results = {};
    for (const [title, extra] of Object.entries(request)) {
        const { count, attachments, ...options } = extra;
        const messages = rawMessages(count, attachments).map(raw => plugin.platform.toChatMessage(raw, CHANNEL));
        for (const dialect of options.formats.includes("sql") ? ["sqlite", "postgres", "mysql"] : ["sqlite"]) {
            plugin.settings.store.sqlDialect = dialect;
            const outcome = await plugin.runner.runExport({ channelId: CHANNEL, messages, speed: "fast", ...options }, { signal: new AbortController().signal }, () => { });
            const { path } = await saveTo(outcome, desktop.state.places.downloads);
            const files = path.endsWith(".zip") ? Object.entries(unzipSync(read(path))) : [[path.split(/[\\/]/).at(-1), read(path)]];
            const content = {};
            for (const [name, bytes] of files) content[name] = await describe(name, bytes);
            results[`${title}, ${dialect}`] = { warnings: outcome.warnings, messages: outcome.messages, complete: outcome.complete, printed: web ? undefined : desktop.state.printed.at(-1), content };
        }
    }
    return results;
}

const all = ["html", "docx", "xlsx", "json", "sql", "csv", "md", "txt", "xml", "jsonl"];
const attachments = { attachmentEvery: 20, attachmentBytes: 70_000 };
const requests = {
    "all formats": { count: 1500, formats: all, media: false },
    "all formats with media": { count: 1500, formats: all, media: true, attachments },
    "hidden names with media": { count: 1500, formats: all, media: true, attachments, hideNames: true, hiddenWords: ["dolor"] },
    "one file": { count: 30, formats: ["json"], media: false }
};
try {
    for (const web of [false, true]) {
        const request = web ? requests : { ...requests, "PDF page": { count: 300, formats: ["pdf"], media: false, attachments }, "PDF page without names": { count: 300, formats: ["pdf", "txt"], media: true, attachments, hideNames: true } };
        const [before, now] = [await exportWith("old", web, request), await exportWith("new", web, request)];
        assert.deepEqual(Object.keys(now), Object.keys(before));
        for (const [title, expected] of Object.entries(before)) {
            assert.deepEqual(Object.keys(now[title].content).sort(), Object.keys(expected.content).sort(), title);
            for (const [name, content] of Object.entries(expected.content)) assert.deepEqual(now[title].content[name], content, `${title}: ${name}`);
            assert.deepEqual({ ...now[title], printed: undefined }, { ...expected, printed: undefined }, title);
            if (/PDF/.test(title)) assert.equal(now[title].printed, expected.printed ?? now[title].printed, title);
            console.log(`same content: ${web ? "browser" : "desktop"}, ${title}, ${Object.keys(expected.content).length} files`);
        }
    }
} finally {
    rmSync(folder, { recursive: true, force: true });
}
process.exit(0);
