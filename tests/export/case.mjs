// Nexus Realm
// File: tests/export/case.mjs
// Purpose: Measures one export in a fresh process. The desktop helper runs in a second process.

import { fork } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { CHANNEL, fakeFetch, rawMessages, stores } from "./sample.mjs";
import { openPlugin, saveTo } from "./version.mjs";

const { files, web, count, formats, attachments, cancelAfter, hideNames } = JSON.parse(process.argv[2]);
const folder = mkdtempSync(join(tmpdir(), "mmc-case-"));
const downloads = join(folder, "downloads");
mkdirSync(downloads);
const delay = cancelAfter ? 20 : 0;
globalThis.fetch = fakeFetch(delay);

let helper;
let ask;
if (!web) {
    helper = fork(join(dirname(fileURLToPath(import.meta.url)), "nativeProcess.mjs"), [files.native, folder, String(delay)], { serialization: "advanced", stdio: ["ignore", "inherit", "inherit", "ipc"] });
    const open = new Map();
    let next = 0;
    await new Promise(done => helper.on("message", ({ ready, id, value }) => {
        if (ready) return done();
        open.get(id)(value);
        open.delete(id);
    }));
    ask = (name, ...args) => new Promise(done => {
        open.set(++next, done);
        helper.send({ id: next, name, args });
    });
}
const native = web ? {} : new Proxy({}, { get: (_, name) => (...args) => ask(name, ...args) });
const plugin = await openPlugin(files.plugin, stores, native);
const messages = rawMessages(count, attachments).map(raw => plugin.platform.toChatMessage(raw, CHANNEL));
globalThis.gc();
await new Promise(done => setTimeout(done, 100));
const start = process.memoryUsage();
const peak = { heap: 0, buffers: 0, rss: 0 };
const sample = () => {
    const { heapUsed, arrayBuffers, rss } = process.memoryUsage();
    peak.heap = Math.max(peak.heap, heapUsed - start.heapUsed);
    peak.buffers = Math.max(peak.buffers, arrayBuffers - start.arrayBuffers);
    peak.rss = Math.max(peak.rss, rss - start.rss);
};
const timer = setInterval(sample, 5);
const control = new AbortController();
const began = performance.now();
let stoppedAt = 0;
let blocked = 0;
let last = began;
const beat = setInterval(() => {
    const now = performance.now();
    blocked = Math.max(blocked, now - last);
    last = now;
}, 5);
if (cancelAfter) setTimeout(() => {
    stoppedAt = performance.now();
    control.abort();
}, cancelAfter);

const result = {};
try {
    const outcome = await plugin.runner.runExport({ channelId: CHANNEL, messages, formats, media: Boolean(attachments), speed: "fast", hideNames }, { signal: control.signal }, sample);
    result.exportMs = performance.now() - began;
    sample();
    const { size } = await saveTo(outcome, downloads);
    result.totalMs = performance.now() - began;
    result.messages = outcome.messages;
    result.size = size;
    if (cancelAfter) result.tooLate = true;
} catch (error) {
    if (!cancelAfter) throw error;
    result.cancelMs = performance.now() - stoppedAt;
}
sample();
clearInterval(timer);
clearInterval(beat);
const main = web ? undefined : await ask("memory");
Object.assign(result, { heap: peak.heap, buffers: peak.buffers, rss: peak.rss, blocked, native: main && main.peak - main.base });
helper?.kill();
rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
process.stdout.write(`RESULT ${JSON.stringify(result)}\n`);
process.exit(0);
