// Nexus Realm
// File: tests/export/electronMain.mjs
// Purpose: Prints PDFs and draws images with the real desktop helper: content, cancelling, cleaning up and memory.

import { app, BrowserWindow, dialog, nativeImage } from "electron";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

import { connectPlugin } from "../load.mjs";
import { CHANNEL, rawMessages, stores } from "./sample.mjs";

const { checks, folder, plugin: pluginFile, native: nativeFile } = JSON.parse(process.env.MMC_FILES);
const results = [];
const is = (title, passed, found = "") => {
    results.push(passed);
    console.log(`${passed ? "PASS" : "FAIL"} ${title}${passed ? "" : ` [${found}]`}`);
};
for (const name of ["temp", "downloads", "userData"]) {
    mkdirSync(join(folder, name), { recursive: true });
    app.setPath(name, join(folder, name));
}
app.on("window-all-closed", () => { });

async function run() {
    const red = nativeImage.createFromBitmap(Buffer.alloc(640 * 480 * 4, Buffer.from([0, 0, 255, 255])), { width: 640, height: 480 }).toPNG();
    let requests = 0;
    globalThis.fetch = async (_, { signal } = {}) => {
        signal?.throwIfAborted();
        requests++;
        return new Response(new Uint8Array(red), { headers: { "content-type": "image/png" } });
    };
    dialog.showSaveDialog = async (...args) => ({ canceled: false, filePath: args.at(-1).defaultPath });
    const owner = new BrowserWindow({ show: false });
    await owner.loadURL("about:blank");
    const native = createRequire(import.meta.url)(nativeFile);
    const helper = new Proxy({}, { get: (_, name) => (...args) => native[name]({ sender: owner.webContents }, ...args) });
    connectPlugin({ stores, native: helper });
    const plugin = await import(pathToFileURL(pluginFile).href);
    const convert = (count, attachments) => rawMessages(count, attachments).map(raw => plugin.platform.toChatMessage(raw, CHANNEL));
    const pictures = { attachmentEvery: 10, attachmentBytes: red.length };
    const windows = () => BrowserWindow.getAllWindows().length;
    const exportPdf = (messages, signal = new AbortController().signal) => plugin.runner.runExport({ channelId: CHANNEL, messages, formats: ["pdf"], media: false, speed: "fast" }, { signal }, () => { });

    const peak = {};
    const timer = setInterval(() => {
        for (const { type, memory } of app.getAppMetrics()) peak[type] = Math.max(peak[type] ?? 0, memory.workingSetSize);
    }, 50);
    const before = process.memoryUsage().rss;
    const began = performance.now();
    const outcome = await exportPdf(convert(1000, pictures));
    const took = performance.now() - began;
    clearInterval(timer);
    let bytes;
    if (outcome.file) bytes = Buffer.from(await outcome.file.arrayBuffer());
    else {
        const { state, name } = await outcome.save();
        is("The PDF is saved", state === "saved");
        bytes = readFileSync(join(app.getPath("downloads"), basename(name)));
        await outcome.close();
    }
    is("The PDF is complete and has pictures", bytes.subarray(0, 5).toString() === "%PDF-" && bytes.subarray(-20).toString().includes("%%EOF") && bytes.includes("/Subtype /Image"), bytes.length);
    is("No picture is reported as missing", outcome.warnings.length === 0, outcome.warnings.join());
    console.log(`INFO PDF of 1000 messages with 100 pictures: ${Math.round(took)} ms, ${Math.round(bytes.length / 1024)} KB, main process +${Math.round((peak.Browser * 1024 - before) / 1024 ** 2)} MB, hidden window ${Math.round((peak.Tab ?? 0) / 1024)} MB at most`);
    console.log(`INFO measured ${JSON.stringify({ ms: Math.round(took), main: Math.round((peak.Browser * 1024 - before) / 1024 ** 2), window: Math.round((peak.Tab ?? 0) / 1024) })}`);
    if (!checks) return;

    is("The temporary folder is empty and the hidden window is gone", !readdirSync(app.getPath("temp")).some(name => name.startsWith("mmc-")) && windows() === 1, `${readdirSync(app.getPath("temp"))} ${windows()}`);

    const signal = new AbortController().signal;
    const target = await plugin.targets.openTarget({ kind: "image", mediaBytes: 50 * 1024 ** 2, signal });
    const store = plugin.mediaStore.createMediaStore({ target, maxBytes: 50 * 1024 ** 2 });
    const messages = convert(4, { attachmentEvery: 2, attachmentBytes: red.length });
    const style = { variables: {}, background: "#ffffff", scheme: "light" };
    const page = await plugin.html.renderImageHtml(messages, style, () => { });
    const usable = new Set(await store.loadPictures(page.pictures.flat(), signal));
    const loaded = requests;
    const choice = plugin.pageBudget.choosePictures(page.pictures, usable, store.files);
    const countRed = png => {
        const bitmap = nativeImage.createFromBuffer(Buffer.from(png)).toBitmap();
        let found = 0;
        for (let at = 0; at < bitmap.length; at += 4) if (bitmap[at] < 30 && bitmap[at + 1] < 30 && bitmap[at + 2] > 225) found++;
        return found;
    };
    const image = await target.draw(page.html, choice.pictures, signal);
    is("The image has the size of the page and shows its pictures", image.width === 1440 && image.height > 200 && image.tops.length === 4 && countRed(image.png) > 50_000, `${image.width}x${image.height} ${image.tops.length} ${countRed(image.png)}`);
    const empty = await target.draw(page.html, [], signal);
    is("Pictures that were not handed over are not loaded", countRed(empty.png) === 0 && requests === loaded, `${countRed(empty.png)} ${requests - loaded}`);
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 30);
    const stopped = await target.draw(page.html, choice.pictures, stop.signal).then(() => false, () => true);
    is("Drawing can be cancelled and works again afterwards", stopped && windows() === 1 && (await target.draw(page.html, choice.pictures, signal)).height > 200, `${stopped} ${windows()}`);
    await target.end();

    const cancel = new AbortController();
    const large = convert(4000);
    let cancelled = 0;
    setTimeout(() => {
        cancelled = performance.now();
        cancel.abort();
    }, 1500);
    const ended = await exportPdf(large, cancel.signal).then(() => "finished", error => error.constructor.name);
    const waited = performance.now() - cancelled;
    is("Cancelling a PDF ends its window and removes its files", ended === "CancelledError" && windows() === 1 && !readdirSync(app.getPath("temp")).some(name => name.startsWith("mmc-")), `${ended} ${windows()}`);
    console.log(`INFO cancelling a PDF of 4000 messages: ${Math.round(waited)} ms`);

    const open = await plugin.targets.openTarget({ kind: "export", mediaBytes: 0, signal });
    await open.create("json");
    await owner.loadURL("data:text/html,reloaded");
    for (let i = 0; i < 100 && readdirSync(app.getPath("temp")).some(name => name.startsWith("mmc-")); i++) await new Promise(done => setTimeout(done, 50));
    is("A reload of the app ends its export", !readdirSync(app.getPath("temp")).some(name => name.startsWith("mmc-")) && await open.close("json").then(() => false, () => true));
    is("The saved file is not empty", statSync(join(app.getPath("downloads"), readdirSync(app.getPath("downloads"))[0])).size > 1000);
}

app.whenReady().then(run).then(() => app.exit(results.every(Boolean) ? 0 : 1), error => {
    console.log(`FAIL ${error.stack}`);
    app.exit(1);
});
