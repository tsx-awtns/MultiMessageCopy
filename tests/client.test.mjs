// Nexus Realm
// File: client.test.mjs
// Purpose: Tests the platform adapter: which app and client mod run and which functions they really offer.

import assert from "node:assert/strict";
import { test } from "node:test";

import { loadClient } from "./load.mjs";

const desktop = version => ({ VesktopNative: { app: { getVersion: () => version } } });
const discord = channel => ({ DiscordNative: { app: { getVersion: () => "1.0.9275", getReleaseChannel: () => channel } } });
const VENCORD = {};
const EQUICORD = { IS_EQUIBOP: "false" };
const EQUIBOP = { IS_EQUIBOP: "true" };
const WEB = { IS_WEB: "true" };
const HELPERS = { renderPdf() {}, renderImage() {} };
const onWindows = process.platform === "win32";

for (const [name, defines, globals, expected, text] of [
    ["Discord with Vencord", VENCORD, discord("stable"), { app: "Discord Desktop", appVersion: "1.0.9275", mod: "Vencord", modVersion: "1.15.22" }, "Discord Desktop 1.0.9275 · Vencord 1.15.22"],
    ["Discord Canary with Equicord", EQUICORD, discord("canary"), { app: "Discord Canary", appVersion: "1.0.9275", mod: "Equicord", modVersion: "1.15.22" }, "Discord Canary 1.0.9275 · Equicord 1.15.22"],
    ["Vesktop", VENCORD, desktop("1.7.3"), { app: "Vesktop", appVersion: "1.7.3", mod: "Vencord", modVersion: "1.15.22" }, "Vesktop 1.7.3 · Vencord 1.15.22"],
    ["Equibop", EQUIBOP, desktop("3.3.8"), { app: "Equibop", appVersion: "3.3.8", mod: "Equicord", modVersion: "1.15.22" }, "Equibop 3.3.8 · Equicord 1.15.22"],
    ["the Vencord browser extension", { ...VENCORD, ...WEB }, {}, { app: "Discord Web", web: "extension", mod: "Vencord", modVersion: "1.15.22" }, "Discord Web (extension) · Vencord 1.15.22"],
    ["the Equicord userscript", { ...EQUICORD, ...WEB, IS_USERSCRIPT: "true" }, {}, { app: "Discord Web", web: "userscript", mod: "Equicord", modVersion: "1.15.22" }, "Discord Web (userscript) · Equicord 1.15.22"],
    ["an app that does not tell its version", VENCORD, { VesktopNative: { app: { getVersion() { throw new Error("no"); } } } }, { app: "Vesktop", appVersion: undefined, mod: "Vencord", modVersion: "1.15.22" }, "Vesktop · Vencord 1.15.22"]
]) {
    test(`recognizes ${name}`, async () => {
        const client = await loadClient(defines, globals, HELPERS);
        assert.deepEqual(client.getClient(), expected);
        assert.equal(client.describeClient(), text);
    });
}

for (const [name, defines, globals] of [["Discord", EQUICORD, discord("stable")], ["Vesktop", VENCORD, desktop("1.7.3")], ["Equibop", EQUIBOP, desktop("3.3.8")]]) {
    test(`${name} with the desktop helpers offers PDF, images and, on Windows, the updater`, async () => {
        const client = await loadClient(defines, globals, HELPERS);
        assert.deepEqual(client.getCapabilities(), { desktopHelpers: true, pdf: true, image: true, installUpdates: onWindows, restart: true });
    });
}

test("the browser has no desktop helpers, even if a page pretends to have them", async () => {
    const client = await loadClient({ ...VENCORD, ...WEB }, {}, HELPERS);
    assert.deepEqual(client.getCapabilities(), { desktopHelpers: false, pdf: false, image: false, installUpdates: false, restart: false });
});

test("a desktop build whose helpers are missing turns the native functions off instead of failing", async () => {
    const client = await loadClient(VENCORD, discord("stable"), undefined);
    assert.deepEqual(client.getCapabilities(), { desktopHelpers: false, pdf: false, image: false, installUpdates: false, restart: false });
});
