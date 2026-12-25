// Nexus Realm
// File: tests/export/benchmark.mjs
// Purpose: Compares duration and memory of the export in 6.5.1 and in this version. It only reports, times never fail the run.

import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { prepare } from "./version.mjs";

const RUNS = 3;
const TEXT = ["html", "docx", "xlsx", "json", "sql", "csv", "md", "txt", "xml", "jsonl"];
const media = { attachmentEvery: 10, attachmentBytes: 200_000 };
const cases = [
    ...[1000, 10_000, 50_000].flatMap(count => [
        { title: `${count} messages, JSON`, count, formats: ["json"] },
        { title: `${count} messages, HTML`, count, formats: ["html"] },
        { title: `${count} messages, ten formats`, count, formats: TEXT }
    ]),
    { title: "10000 messages, Excel", count: 10_000, formats: ["xlsx"] },
    { title: "10000 messages, names hidden, JSON", count: 10_000, formats: ["json"], hideNames: true },
    { title: "1000 messages, JSON, 100 pictures (19 MB)", count: 1000, formats: ["json"], attachments: media },
    { title: "10000 messages, JSON, 1000 pictures (191 MB)", count: 10_000, formats: ["json"], attachments: media },
    { title: "10000 messages, Word, 1000 pictures (191 MB)", count: 10_000, formats: ["docx"], attachments: media },
    { title: "cancelled while loading pictures", count: 10_000, formats: ["json"], attachments: media, cancelAfter: 700 }
];
const file = join(dirname(fileURLToPath(import.meta.url)), "case.mjs");
const bundles = {};
for (const web of [false, true]) for (const version of ["old", "new"]) bundles[`${version} ${web}`] = await prepare(version, web);

const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
function measure(version, web, options) {
    const results = [];
    for (let run = 0; run < RUNS; run++) {
        const { status, stdout, stderr } = spawnSync(process.execPath, ["--expose-gc", "--max-old-space-size=8192", file, JSON.stringify({ ...options, web, files: bundles[`${version} ${web}`] })], { encoding: "utf8", timeout: 600_000, maxBuffer: 1024 ** 3 });
        const line = stdout.split("\n").find(text => text.startsWith("RESULT "));
        if (status || !line) return { error: (stderr || stdout).trim().split("\n").slice(-4).join(" ").slice(0, 300) };
        results.push(JSON.parse(line.slice(7)));
    }
    return Object.fromEntries(Object.keys(results[0]).map(key => [key, median(results.map(result => result[key] ?? 0))]));
}

const mb = value => value === undefined ? "-" : `${Math.round(value / 1024 ** 2)}`;
const ms = value => value === undefined ? "-" : `${Math.round(value)}`;
const pair = (before, now, show) => `${show(before)} → ${show(now)}`;
const rows = [];
const failed = [];
for (const web of [false, true]) {
    for (const options of cases) {
        const [before, now] = ["old", "new"].map(version => measure(version, web, options));
        const place = web ? "browser" : "desktop";
        if (now.error) failed.push(`${place}, ${options.title}: ${now.error}`);
        const cells = before.error || now.error
            ? [before.error ? "6.5.1 failed" : "", now.error ? "6.6.0 failed" : "", "", "", "", "", ""]
            : [pair(before.cancelMs ?? before.totalMs, now.cancelMs ?? now.totalMs, ms), pair(before.heap, now.heap, mb), pair(before.buffers, now.buffers, mb), pair(before.rss, now.rss, mb), web ? "-" : pair(before.native, now.native, mb), pair(before.blocked, now.blocked, ms), pair(before.size, now.size, mb)];
        rows.push([place, options.title, ...cells]);
        console.log(rows.at(-1).join(" | "));
    }
}
const table = [["Place", "Case", "ms", "JS heap MB", "Buffers MB", "Process MB", "Helper process MB", "Longest pause ms", "File MB"], Array(9).fill("---"), ...rows].map(row => `| ${row.join(" | ")} |`);
const intro = `6.5.1 → 6.6.0, median of ${RUNS} runs, more memory than before the export. Node.js stands in for the app: Blobs stay in this process here, in Chromium they do not.`;
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Export benchmark\n\n${intro}\n\n${table.join("\n")}\n`);
for (const [name, part] of [["desktop", rows.filter(row => row[0] === "desktop")], ["browser", rows.filter(row => row[0] === "browser")]]) console.log(`::notice title=Benchmark ${name}::${[intro, "case | ms | heap | buffers | process | helper | pause | file", ...part.map(row => row.slice(1).join(" | "))].join("%0A")}`);
if (failed.length) {
    console.log(`::error title=Benchmark::${failed.join("%0A")}`);
    process.exit(1);
}
