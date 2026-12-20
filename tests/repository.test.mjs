// Nexus Realm
// File: repository.test.mjs
// Purpose: Keeps generated scripts current and private data out of the repository.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { root } from "./load.mjs";

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(name => !name.endsWith(".png"));
const read = name => readFileSync(join(root, name), "utf8");

test("generated scripts are up to date", () => {
    execFileSync(process.execPath, [join(root, "scripts", "build-scripts.mjs"), "--check"]);
});

test("no file names a private folder or contains a key", () => {
    for (const name of files) {
        const text = read(name);
        assert.doesNotMatch(text, /[a-z]:\\{1,2}(users\\{1,2}(?!you\b)\w+|development)/i, name);
        assert.doesNotMatch(text, /\b(sk-[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,})/, name);
    }
});

test("links and pictures inside the repository exist", () => {
    for (const name of files.filter(file => file.endsWith(".md"))) {
        const text = read(name);
        const headings = new Set([...text.matchAll(/^#+ (.+)$/gm)].map(match => match[1].toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-")));
        for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
            const own = link.replace(/^https:\/\/(raw\.githubusercontent\.com\/tsx-awtns\/MultiMessageCopy|github\.com\/tsx-awtns\/MultiMessageCopy\/blob)\/main\//, "");
            if (own.startsWith("#")) assert.ok(headings.has(own.slice(1)), `${name}: ${link}`);
            else if (!/^https?:/.test(own)) assert.ok(existsSync(join(root, own.split("#")[0])), `${name}: ${link}`);
        }
    }
});

test("only vencord.ts imports from the mod", () => {
    for (const name of files.filter(file => /\.tsx?$/.test(file) && file !== "src/vencord.ts")) assert.doesNotMatch(read(name), /from "@(api|components|utils|webpack|vencord)/, name);
});

test("the version is the same everywhere", () => {
    const { version } = JSON.parse(read("version.json"));
    assert.ok(read("src/constants.ts").includes(`PLUGIN_VERSION = "${version}"`));
    assert.equal(/^## (\d+\.\d+\.\d+)/m.exec(read("CHANGELOG.md"))[1], version);
});
