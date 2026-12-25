// Nexus Realm
// File: session.test.mjs
// Purpose: Tests the export on the disk: who may use it, what it may write, saving, cleaning up and the limits for pictures and browsers.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";

import { createDesktop, loadNative, loadPlugin, modRequire, pngBytes } from "./load.mjs";

const { unzipSync } = modRequire("fflate");
const MB = 1024 ** 2;
const folder = mkdtempSync(join(tmpdir(), "mmc-session-"));
after(() => rmSync(folder, { recursive: true, force: true }));
const desktop = createDesktop(folder);
const { state, sender, createSender } = desktop;
const native = await loadNative(folder, desktop.electron);
const call = (name, ...args) => native[name]({ sender }, ...args);
const value = async answer => {
    const result = await answer;
    assert.equal(result.ok, true, result.error);
    return result.value;
};
const refused = async (answer, reason) => {
    const result = await answer;
    assert.equal(result.ok, false);
    if (reason) assert.match(result.error, reason);
};
const begin = (kind = "export", media = 10 * MB) => value(call("beginExport", kind, media));
const put = async (id, key, text) => {
    await value(call("createExportFile", id, key));
    await value(call("writeExportFile", id, key, new TextEncoder().encode(text)));
    return value(call("closeExportFile", id, key));
};
const folders = () => readdirSync(state.places.temp);
const ask = state.choose;
beforeEach(() => {
    state.choose = ask;
    globalThis.fetch = async () => new Response(pngBytes(5000), { headers: { "content-type": "image/png" } });
});

describe("export session", () => {
    test("belongs to one window and has its own folder until it ends", async () => {
        const id = await begin();
        assert.match(id, /^[0-9a-f-]{36}$/);
        assert.equal(folders().length, 1);
        assert.match(folders()[0], /^mmc-work-export-/);
        await refused(native.createExportFile({ sender: createSender(2) }, id, "json"), /not open/);
        await native.endExport({ sender: createSender(2) }, id);
        assert.equal(folders().length, 1);
        await refused(call("beginExport", "export", 1), /export-busy/);
        await call("endExport", id);
        assert.deepEqual(folders(), []);
        await refused(call("createExportFile", id, "json"), /not open/);
    });

    test("ends when its window reloads, crashes or closes", async () => {
        for (const event of ["did-navigate", "render-process-gone", "destroyed"]) {
            const id = await begin();
            await put(id, "json", "text");
            sender.emit(event);
            for (let i = 0; i < 100 && folders().length; i++) await new Promise(done => setTimeout(done, 20));
            assert.deepEqual(folders(), [], event);
            await refused(call("closeExportFile", id, "json"));
        }
        assert.equal(sender.eventNames().length, 0);
    });

    test("only takes known names and blocks of a limited size, one at a time", async () => {
        const id = await begin();
        for (const key of ["../x", "a/b", "a\\b", "", "A", "result", "pdf", "media-1", "c:", "x".repeat(40), null, {}]) await refused(call("createExportFile", id, key));
        await value(call("createExportFile", id, "json"));
        await refused(call("createExportFile", id, "json"), /exists already/);
        for (const data of [new Uint8Array(MB + 1), new Uint8Array(0), "text", [1], null]) await refused(call("writeExportFile", id, "json", data), /wrong size/);
        const block = new Uint8Array(MB).fill(1);
        const answers = await Promise.all([call("writeExportFile", id, "json", block), call("writeExportFile", id, "json", block)]);
        assert.deepEqual(answers.map(({ ok }) => ok), [true, false]);
        await refused(call("readExportFile", id, "json", 0), /not finished/);
        assert.equal(await value(call("closeExportFile", id, "json")), MB);
        await refused(call("writeExportFile", id, "json", block), /finished already/);
        for (const offset of [-1, 1.5, MB, "0"]) await refused(call("readExportFile", id, "json", offset));
        assert.equal((await value(call("readExportFile", id, "json", MB - 10))).byteLength, 10);
        await call("endExport", id);
    });

    test("only downloads from Discord, once per address, within the limit", async () => {
        const id = await begin("export", 12_000);
        for (const url of ["http://cdn.discordapp.com/a", "https://cdn.discordapp.com.evil.test/a", "https://example.com/a", "file:///c:/a", ["https://user", "cdn.discordapp.com/a"].join("@")]) await refused(call("loadExportMedia", id, url));
        const url = "https://cdn.discordapp.com/attachments/1/2/a.png";
        const [first, second] = await Promise.all([value(call("loadExportMedia", id, url)), value(call("loadExportMedia", id, url))]);
        assert.equal(first.key, second.key);
        assert.deepEqual(first.picture, { width: 10, height: 10, animated: false });
        await refused(call("loadExportMedia", id, `${url}?2`, 100), /larger than allowed/);
        await value(call("loadExportMedia", id, `${url}?3`));
        await refused(call("loadExportMedia", id, `${url}?4`), /larger than allowed/);
        await call("endExport", id);
    });

    test("packs a complete ZIP and refuses paths that leave it", async () => {
        const id = await begin();
        await put(id, "json", "{\"a\":1}".repeat(50_000));
        await put(id, "txt", "ünïcode 🎉");
        for (const path of ["../x", "/x", "a//b", "a/../b", "c:\\x", "", ".", "a\u0000"]) await refused(call("packExport", id, [{ key: "json", path, store: false }], "result"), /not valid/);
        await refused(call("packExport", id, [{ key: "json", path: "a" }, { key: "txt", path: "a" }], "result"), /not valid/);
        await refused(call("packExport", id, [{ key: "none", path: "a" }], "result"));
        await refused(call("packExport", id, [{ key: "json", path: "a" }], "json"), /not allowed/);
        const size = await value(call("packExport", id, [{ key: "json", path: "a.json", store: false }, { key: "txt", path: "media/b.txt", store: true }], "result"));
        const { name } = await value(call("saveExport", id, "result", "chat.zip"));
        const bytes = readFileSync(join(state.places.downloads, name));
        assert.equal(bytes.length, size);
        const files = unzipSync(new Uint8Array(bytes));
        assert.equal(Buffer.from(files["a.json"]).toString(), "{\"a\":1}".repeat(50_000));
        assert.equal(Buffer.from(files["media/b.txt"]).toString(), "ünïcode 🎉");
        await call("endExport", id);
    });
});

describe("saving", () => {
    const place = name => join(state.places.downloads, name);
    const parts = () => readdirSync(state.places.downloads).filter(name => name.endsWith(".mmc-part"));

    test("a cancelled dialog saves nothing and can be repeated", async () => {
        const id = await begin();
        await put(id, "txt", "content");
        state.choose = () => ({ canceled: true, filePath: "" });
        assert.equal((await value(call("saveExport", id, "txt", "one.txt"))).state, "cancelled");
        assert.equal(existsSync(place("one.txt")), false);
        state.choose = ask;
        assert.deepEqual(await value(call("saveExport", id, "txt", "one.txt")), { state: "saved", name: "one.txt" });
        assert.equal(readFileSync(place("one.txt"), "utf8"), "content");
        assert.ok(state.asked.at(-1).properties.includes("showOverwriteConfirmation"));
        await call("endExport", id);
        assert.equal(readFileSync(place("one.txt"), "utf8"), "content");
    });

    test("a confirmed file is replaced, a file that appeared meanwhile is not", async () => {
        const id = await begin();
        await put(id, "txt", "new content");
        writeFileSync(place("old.txt"), "old");
        await value(call("saveExport", id, "txt", "old.txt"));
        assert.equal(readFileSync(place("old.txt"), "utf8"), "new content");
        await value(call("createExportFile", id, "json"));
        for (let i = 0; i < 64; i++) await value(call("writeExportFile", id, "json", new Uint8Array(MB)));
        await value(call("closeExportFile", id, "json"));
        const saving = call("saveExport", id, "json", "appeared.json");
        while (!parts().length) await new Promise(done => setImmediate(done));
        writeFileSync(place("appeared.json"), "mine");
        await refused(saving, /file-exists/);
        assert.equal(readFileSync(place("appeared.json"), "utf8"), "mine");
        assert.deepEqual(parts(), []);
        await call("endExport", id);
    });

    test("a failed save leaves no half file and the export can be saved elsewhere", async () => {
        const id = await begin();
        await put(id, "txt", "content");
        state.choose = () => ({ canceled: false, filePath: join(folder, "missing", "two.txt") });
        await refused(call("saveExport", id, "txt", "two.txt"), /save-failed/);
        mkdirSync(place("folder.txt"));
        state.choose = () => ({ canceled: false, filePath: place("folder.txt") });
        await refused(call("saveExport", id, "txt", "two.txt"), /save-failed/);
        assert.deepEqual(parts(), []);
        state.choose = ask;
        assert.equal((await value(call("saveExport", id, "txt", "two.txt"))).state, "saved");
        for (const name of ["../x.txt", "a\\b.txt", "", "a:b", null]) await refused(call("saveExport", id, "txt", name));
        await call("endExport", id);
    });

    test("ending the export while the dialog is open does not wait for it", async () => {
        const id = await begin();
        await put(id, "txt", "content");
        state.choose = () => new Promise(() => { });
        const saving = call("saveExport", id, "txt", "three.txt");
        await new Promise(done => setTimeout(done, 20));
        await call("endExport", id);
        await refused(saving);
        assert.deepEqual(folders(), []);
        assert.equal(existsSync(place("three.txt")), false);
    });
});

describe("leftovers", () => {
    const old = (name, marker) => {
        const path = join(state.places.temp, name);
        mkdirSync(path);
        writeFileSync(join(path, "json.part"), "private");
        if (marker) writeFileSync(join(path, "export.json"), typeof marker === "string" ? marker : JSON.stringify(marker));
        return path;
    };

    test("only own folders of programs that ended are removed", async () => {
        const gone = old("mmc-work-export-AAAAAA", { format: "mmc-export", pid: 2 ** 22 + 12_345 });
        const running = old("mmc-work-export-BBBBBB", { format: "mmc-export", pid: process.ppid });
        const kept = [running, old("mmc-work-export-CCCCCC"), old("mmc-work-export-DDDDDD", "damaged"), old("mmc-work-export-EEEEEE", { format: "other", pid: 1 }), old("mmc-work-other", { format: "mmc-export", pid: 2 ** 22 + 12_345 }), old("someone else")];
        const outside = join(folder, "outside");
        mkdirSync(outside);
        writeFileSync(join(outside, "export.json"), JSON.stringify({ format: "mmc-export", pid: 2 ** 22 + 12_345 }));
        symlinkSync(outside, join(state.places.temp, "mmc-work-export-FFFFFF"), "junction");
        const id = await begin();
        assert.equal(existsSync(gone), false);
        for (const path of kept) assert.ok(existsSync(join(path, "json.part")), path);
        assert.ok(existsSync(join(outside, "export.json")));
        await call("endExport", id);
        for (const name of folders()) rmSync(join(state.places.temp, name), { recursive: true, force: true });
        assert.ok(existsSync(join(outside, "export.json")));
    });
});

const plugin = await loadPlugin({ stores: { LocaleStore: { locale: "en-US" } }, native: {}, web: true });

describe("pictures", () => {
    const { readPictureSize } = plugin.pictureSize;
    const { isDrawable, decodedBytes } = plugin.limits;
    const bytes = (...parts) => Uint8Array.from(parts.flatMap(part => typeof part === "string" ? [...part].map(c => c.charCodeAt(0)) : part));
    const be32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
    const box = (width, height) => [...bytes(be32(0), "ispe", be32(0), be32(width), be32(height))];

    test("sizes are read from the header of every format", () => {
        const sizes = {
            png: pngBytes(100, 300, 200),
            gif: bytes("GIF89a", [44, 1, 200, 0, 0, 0, 0], [0x21, 0xf9, 1, 0, 0], [0x2c, 0, 0, 0, 0, 44, 1, 200, 0, 0]),
            webpLossy: bytes("RIFF", be32(0), "WEBPVP8 ", be32(0), [0, 0, 0, 0x9d, 1, 0x2a, 44, 1, 200, 0]),
            webpLossless: bytes("RIFF", be32(0), "WEBPVP8L", be32(0), [0x2f, 0x2b, 0xc1, 0x31, 0, 0]),
            webpExtended: bytes("RIFF", be32(0), "WEBPVP8X", be32(0), [0, 0, 0, 0, 0x2b, 1, 0, 199, 0, 0]),
            jpeg: bytes([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc2, 0, 17, 8, 0, 200, 1, 44, 3, 0, 0]),
            avif: bytes(be32(28), "ftypavif", be32(0), box(10, 10), box(300, 200), be32(0))
        };
        for (const [name, data] of Object.entries(sizes)) {
            const size = readPictureSize(data);
            assert.deepEqual([size?.width, size?.height], [300, 200], name);
        }
        assert.equal(readPictureSize(sizes.gif).animated, true);
    });

    test("damaged, cut off and unknown files have no size", () => {
        for (const data of [new Uint8Array(0), new Uint8Array(500), bytes("<svg width='9'>"), pngBytes(100, 0, 5), pngBytes(100).slice(0, 18), bytes([0xff, 0xd8, 0xff, 0xda, 0, 0, 0, 0, 0, 0, 0, 0]), bytes("GIF89a")]) assert.equal(readPictureSize(data), null);
    });

    test("a frame that is larger than its GIF counts", () => {
        assert.equal(readPictureSize(bytes("GIF89a", [1, 0, 1, 0, 0, 0, 0], [0x2c, 0, 0, 0, 0, 0x50, 0xc3, 0x50, 0xc3, 0])).width, 50_000);
    });

    test("the limits count pixels, sides, bytes and animation", () => {
        const picture = (width, height, animated = false) => ({ width, height, animated });
        assert.ok(isDrawable({ size: 1000, picture: picture(5000, 5000) }));
        for (const file of [{ size: 1000, picture: picture(5001, 5000) }, { size: 1000, picture: picture(16_385, 1) }, { size: 65 * MB, picture: picture(10, 10) }, { size: 10, picture: null }]) assert.equal(isDrawable(file), false);
        assert.equal(decodedBytes(picture(1000, 1000, true)), 2 * decodedBytes(picture(1000, 1000)));
    });

    test("an image page takes fewer messages instead of dropping their pictures", () => {
        const files = new Map(["a", "b", "c", "d"].map(url => [url, { picture: { width: 10, height: 10, animated: false } }]));
        const choose = (rows, limit) => plugin.pageBudget.choosePictures(rows, new Set(files.keys()), files, limit);
        assert.deepEqual(choose([["a", "a"], ["a", "b"], ["c"]], 800), { pictures: ["a", "b"], refused: [], rows: 2 });
        assert.deepEqual(choose([["a", "b", "c"], ["d"]], 800), { pictures: ["a", "b"], refused: ["c"], rows: 1 });
        assert.deepEqual(choose([["x"], []], 800), { pictures: [], refused: [], rows: 2 });
    });
});

describe("browser", () => {
    const open = (limit, mediaBytes = 10 * MB) => plugin.memoryTarget.openMemoryTarget({ kind: "export", mediaBytes, signal: new AbortController().signal }, limit);

    test("the whole export has one limit, and removed parts are given back", async () => {
        const target = open(3 * MB);
        await target.create("json");
        await target.write("json", new Uint8Array(2 * MB));
        await target.create("txt");
        await assert.rejects(target.write("txt", new Uint8Array(2 * MB)), /browser-full/);
        assert.match(plugin.i18n.errorText(new Error("browser-full")), /1536 MB/);
        await target.drop("json");
        await target.write("txt", new Uint8Array(2 * MB));
        assert.equal(await target.close("txt"), 2 * MB);
    });

    test("media stay within their own limit and the ZIP is complete", async () => {
        const target = open(5 * MB, 8000);
        const media = await target.load("https://cdn.discordapp.com/a.png");
        assert.deepEqual([media.size, media.picture.width], [5000, 10]);
        await assert.rejects(target.load("https://cdn.discordapp.com/b.png"), /larger than allowed/);
        await target.pack([{ key: media.key, path: "media/a.png", store: true }], "result");
        assert.deepEqual(await target.save("result", "chat.zip", "application/zip"), { state: "started", name: "chat.zip" });
        assert.equal(unzipSync(new Uint8Array(await globalThis.mmcSaved.arrayBuffer()))["media/a.png"].length, 5000);
        await target.end();
    });

    test("text is passed on in blocks of one size, without losing a byte", async () => {
        const sizes = [];
        const pieces = [];
        const output = plugin.output.createOutput(async block => {
            await new Promise(done => setImmediate(done));
            sizes.push(block.length);
            pieces.push(Buffer.from(block));
        });
        const lines = Array.from({ length: 30_000 }, (_, n) => `${n} ünïcode 🎉 ${"x".repeat(n % 90)}\n`);
        for (const line of lines) await output.write(line);
        await output.write(new Uint8Array([1, 2, 3]));
        await output.close();
        assert.ok(sizes.slice(0, -1).every(size => size === MB) && sizes.length > 1);
        assert.ok(Buffer.concat(pieces).equals(Buffer.concat([Buffer.from(lines.join("")), Buffer.from([1, 2, 3])])));
    });
});
