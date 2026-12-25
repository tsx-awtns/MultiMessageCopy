// Nexus Realm
// File: tests/export/nativeProcess.mjs
// Purpose: Runs the desktop helper in a process of its own, like the main process of the app, and measures its memory.

import { join } from "node:path";

import { createDesktop } from "../load.mjs";
import { fakeFetch } from "./sample.mjs";
import { openNative } from "./version.mjs";

const [file, folder, delay] = process.argv.slice(2);
globalThis.fetch = fakeFetch(Number(delay));
const desktop = createDesktop(join(folder));
const helper = desktop.connect(openNative(file, folder, desktop.electron));
const base = process.memoryUsage().rss;
let peak = base;
setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 10).unref();

process.on("message", async ({ id, name, args }) => {
    if (name === "memory") return process.send({ id, value: { base, peak: Math.max(peak, process.resourceUsage().maxRSS * 1024) } });
    process.send({ id, value: await helper[name](...args) });
});
process.send({ ready: true });
