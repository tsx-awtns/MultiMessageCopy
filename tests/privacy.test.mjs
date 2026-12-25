// Nexus Realm
// File: privacy.test.mjs
// Purpose: Tests the bundled privacy policy, its fallback, and that only data of the plugin can be found and deleted.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { loadNative, loadPlugin, root, writeTree } from "./load.mjs";

const folder = mkdtempSync(join(tmpdir(), "mmc privacy "));
after(() => rmSync(folder, { recursive: true, force: true }));
const saved = new Map([["OtherPlugin_data", { keep: true }]]);
const requests = [];
globalThis.fetch = async url => { requests.push(url); throw new Error("no network in this test"); };

const native = await loadNative(folder, { app: { getPath: () => join(folder, "Temp"), getName: () => "discord" }, BrowserWindow: class { }, nativeImage: {}, session: {}, systemPreferences: { getAccentColor: () => "0078d4ff" } });
const stores = {
    LocaleStore: { locale: "en-US" },
    DataStore: { get: async key => saved.get(key), del: async key => void saved.delete(key), update: async (key, change) => void saved.set(key, change(saved.get(key))) }
};
const bridge = { readStoredFiles: () => native.readStoredFiles({}), deleteStoredFiles: kind => native.deleteStoredFiles({}, kind) };
const plugin = await loadPlugin({ stores, native: bridge });
const { choosePolicy } = plugin.privacy;
const { POLICIES, POLICY_VERSION } = plugin.policyDocuments;

const onWindows = { skip: process.platform !== "win32" };
const roaming = process.env.APPDATA;
process.env.APPDATA = join(folder, "Roaming");
after(() => { process.env.APPDATA = roaming; });

const old = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
function fill() {
    writeTree(folder, {
        "Roaming/MultiMessageCopy/mmc-config.json": "{}",
        "Roaming/MultiMessageCopy/logs/installer-2026-12-01.log": "x".repeat(2048),
        "Roaming/MultiMessageCopy/logs/my notes.log": "mine",
        "Roaming/MultiMessageCopy/backups/MultiMessageCopy-a976390742ad-20261201-101010/index.tsx": "x",
        "Roaming/MultiMessageCopy/backups/vesktop-state-20261201-101010.json": "{}",
        "Roaming/MultiMessageCopy/backups/OtherPlugin/index.tsx": "other",
        "Roaming/vesktop/settings/settings.json": "{}",
        "Temp/mmc-page-old/chat.html": "x",
        "Temp/mmc-page-new/chat.html": "x",
        "Temp/other-old/file": "x"
    }, mkdirSync);
    utimesSync(join(folder, "Temp", "mmc-page-old"), old, old);
    utimesSync(join(folder, "Temp", "other-old"), old, old);
}
const amounts = async () => Object.fromEntries((await plugin.storedData.readStoredData()).items.map(item => [item.kind, item.count]));

test("the generated privacy documents match their source", () => {
    execFileSync(process.execPath, [join(root, "scripts", "build-privacy.mjs"), "--check"]);
});

test("the policy is complete in every language of the plugin", () => {
    const { TRANSLATIONS } = plugin.languages;
    const languages = [...new Set(["en", ...Object.keys(TRANSLATIONS).filter(name => name !== "en-US")])];
    assert.equal(languages.length, 33);
    assert.deepEqual(Object.keys(POLICIES).sort(), [...languages].sort());
    const shape = policy => policy.sections.map(section => `${section.id}:${section.blocks.map(block => block.p ? "p" : block.ul.length)}`);
    for (const language of languages) {
        const { language: shown, isFallback, policy } = choosePolicy(language);
        assert.deepEqual([shown, isFallback], [language, false]);
        assert.deepEqual(shape(policy), shape(POLICIES.en), language);
        for (const word of ["discord.com", "github.com", "registry.npmjs.org", "nodejs.org", "%APPDATA%", "%LOCALAPPDATA%", "Eiris"]) assert.ok(JSON.stringify(policy).includes(word), `${language}: ${word}`);
        if (!language.startsWith("en")) {
            const english = new Set(POLICIES.en.sections.flatMap(section => section.blocks.flatMap(block => block.p ?? block.ul)));
            const same = policy.sections.flatMap(section => section.blocks.flatMap(block => block.p ?? block.ul)).filter(text => english.has(text));
            assert.deepEqual(same, [], language);
        }
    }
    assert.deepEqual([choosePolicy("en-US").language, choosePolicy("en-US").isFallback], ["en", false]);
    for (const odd of ["", "constructor", "__proto__", "xx-YY"]) assert.deepEqual([choosePolicy(odd).language, choosePolicy(odd).isFallback], ["en", true], odd);
});

test("a translation of an older version is not shown as current", () => {
    const german = POLICIES.de.basedOn;
    POLICIES.de.basedOn = "0.9";
    try {
        assert.deepEqual([choosePolicy("de").language, choosePolicy("de").isFallback], ["en", true]);
    } finally {
        POLICIES.de.basedOn = german;
    }
    assert.equal(german, POLICY_VERSION);
});

test("the policy covers every subject and names the real connections", () => {
    const text = JSON.stringify(POLICIES.en);
    for (const word of ["discord.com", "cdn.discordapp.com", "media.discordapp.net", "github.com", "raw.githubusercontent.com", "registry.npmjs.org", "nodejs.org", "clipboard", "reactions", "polls", "avatars", "%APPDATA%", "%LOCALAPPDATA%", "30 days"]) assert.ok(text.includes(word), word);
    const source = readFileSync(join(root, "native.ts"), "utf8") + readFileSync(join(root, "src", "constants.ts"), "utf8");
    for (const [, host] of source.matchAll(/https:\/\/([a-z.]+)\//g)) assert.ok(text.includes(host), host);
});

test("the privacy dialogs build plain elements and load nothing from the network", () => {
    for (const file of ["src/ui/privacyDialog.ts", "src/ui/PrivacyPanel.tsx", "src/privacy/index.ts", "src/privacy/storedData.ts"]) {
        const text = readFileSync(join(root, file), "utf8");
        assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|DOMParser|dangerouslySetInnerHTML|\beval\b|\bfetch\(|https?:\/\/|localStorage/, file);
    }
    assert.doesNotMatch(readFileSync(join(root, "styles.css"), "utf8"), /@import|url\(/);
});

test("the last exports can be counted and forgotten, other data stays", async () => {
    await plugin.lastExport.rememberExport("1", "10");
    await plugin.lastExport.rememberExport("2", "20");
    assert.equal(await plugin.lastExport.countLastExports(), 2);
    await plugin.storedData.deleteStoredData("exports");
    assert.equal(await plugin.lastExport.countLastExports(), 0);
    assert.deepEqual([...saved.keys()], ["OtherPlugin_data"]);
});

test("only files of MultiMessageCopy are found and deleted", onWindows, async () => {
    fill();
    assert.deepEqual(await amounts(), { exports: 0, logs: 1, backups: 2, temp: 1 });
    const { items, accent } = await plugin.storedData.readStoredData();
    assert.equal(accent, "#0078d4");
    assert.equal(items.find(item => item.kind === "logs").bytes, 2048);
    for (const { folder: shown } of items.slice(1)) assert.match(shown, /^%(APPDATA|TEMP)%/);
    await plugin.storedData.deleteStoredData("logs");
    assert.deepEqual(await amounts(), { exports: 0, logs: 0, backups: 2, temp: 1 });
    await plugin.storedData.deleteStoredData("backups");
    await plugin.storedData.deleteStoredData("temp");
    assert.deepEqual(await amounts(), { exports: 0, logs: 0, backups: 0, temp: 0 });
    for (const kept of ["Roaming/MultiMessageCopy/mmc-config.json", "Roaming/MultiMessageCopy/logs/my notes.log", "Roaming/MultiMessageCopy/backups/OtherPlugin/index.tsx", "Roaming/vesktop/settings/settings.json", "Temp/mmc-page-new/chat.html", "Temp/other-old/file"]) assert.ok(existsSync(join(folder, kept)), kept);
});

test("a backup that is newer than the clock of this moment is found too", onWindows, async () => {
    fill();
    const next = new Date(Date.now() + 60_000);
    utimesSync(join(folder, "Roaming", "MultiMessageCopy", "backups", "MultiMessageCopy-a976390742ad-20261201-101010"), next, next);
    assert.equal((await amounts()).backups, 2);
    await plugin.storedData.deleteStoredData("backups");
    assert.equal((await amounts()).backups, 0);
});

test("backups of an unfinished change are neither offered nor deleted", onWindows, async () => {
    const backups = join(folder, "Roaming", "MultiMessageCopy", "backups");
    const record = join(folder, "Roaming", "MultiMessageCopy", "transactions", "20261224_101010-0123456789ab-01234567");
    const names = ["MultiMessageCopy-a976390742ad-20261201-101010", "MultiMessageCopy-build-a976390742ad-20261201-101010"];
    const write = (state, sequence = 1, name = "journal.json") => {
        const body = JSON.stringify({ sequence, state, plugin: { backup: names[0] }, build: { backup: names[1] } });
        writeTree(record, { [name]: JSON.stringify({ format: "mmc-transaction", formatVersion: 1, sha256: createHash("sha256").update(body).digest("hex"), body }) }, mkdirSync);
    };
    const left = async () => {
        fill();
        writeTree(backups, { [`${names[1]}/patcher.js`]: "x", "MultiMessageCopy-0000-20261201-101010/index.tsx": "x" }, mkdirSync);
        await plugin.storedData.deleteStoredData("backups");
        return names.filter(name => existsSync(join(backups, name))).length;
    };
    for (const state of ["PREPARED", "BUILDING", "ROLLING_BACK", "RECOVERY_REQUIRED"]) {
        write(state);
        assert.equal(await left(), 2, state);
        assert.ok(!existsSync(join(backups, "MultiMessageCopy-0000-20261201-101010")));
    }
    write("COMMITTED", 2, "journal.next.json");
    assert.equal(await left(), 0);
    rmSync(join(record, "journal.next.json"));
    writeTree(record, { "journal.json": "damaged" }, mkdirSync);
    assert.equal(await left(), 2);
    rmSync(record, { recursive: true });
    writeTree(backups, { [`${names[1]}/unfinished-rollback.json`]: "{}" }, mkdirSync);
    assert.equal(await left(), 1);
    rmSync(join(backups, names[1]), { recursive: true });
});

test("a link is not followed when backups are deleted", onWindows, async () => {
    fill();
    symlinkSync(join(folder, "Temp", "other-old"), join(folder, "Roaming", "MultiMessageCopy", "backups", "MultiMessageCopy-linked-1"), "junction");
    await plugin.storedData.deleteStoredData("backups");
    assert.ok(existsSync(join(folder, "Temp", "other-old", "file")));
});

test("unknown kinds of data are refused", async () => {
    for (const kind of ["settings", "..", "constructor"]) await assert.rejects(plugin.storedData.deleteStoredData(kind), /not managed/);
});

test("the browser only offers what is stored there", async () => {
    const web = await loadPlugin({ stores, web: true });
    assert.deepEqual((await web.storedData.readStoredData()).items.map(item => item.kind), ["exports"]);
});

test("nothing of this used the network", () => assert.deepEqual(requests, []));
