// Nexus Realm
// File: build-release.mjs
// Purpose: Builds the release files of one version into release/<version>: the installer, the plugin archive, the scripts and SHA256SUMS.txt.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const definitions = JSON.parse(readFileSync(join(root, "scripts", "definitions.json"), "utf8"));
const read = path => readFileSync(join(root, path), "utf8");

const versions = {
    "src/constants.ts": /PLUGIN_VERSION = "([^"]+)"/.exec(read("src/constants.ts"))?.[1],
    "version.json": JSON.parse(read("version.json")).version,
    "installer/Cargo.toml": /^version = "([^"]+)"/m.exec(read("installer/Cargo.toml"))?.[1]
};
const version = versions["src/constants.ts"];
for (const [file, found] of Object.entries(versions)) {
    if (found !== version) throw new Error(`${file} says ${found}, but src/constants.ts says ${version}.`);
}

execFileSync(process.execPath, [join(root, "scripts", "build-scripts.mjs"), "--check"], { stdio: "inherit" });
if (!process.argv.includes("--skip-installer")) execFileSync("cargo", ["build", "--release", "--locked"], { cwd: join(root, "installer"), stdio: "inherit" });

function filesOf(path) {
    const full = join(root, path);
    if (!statSync(full).isDirectory()) return [path];
    return readdirSync(full).sort().flatMap(name => filesOf(join(path, name)));
}

function zip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    const time = ((12 << 11) | (0 << 5)) & 0xffff;
    const date = (((2026 - 1980) << 9) | (12 << 5) | 21) & 0xffff;
    for (const [name, data] of entries) {
        const nameBytes = Buffer.from(name, "utf8");
        const packed = deflateRawSync(data, { level: 9 });
        const crc = crc32(data);
        const header = Buffer.alloc(30);
        header.writeUInt32LE(0x04034b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(0x0800, 6);
        header.writeUInt16LE(8, 8);
        header.writeUInt16LE(time, 10);
        header.writeUInt16LE(date, 12);
        header.writeUInt32LE(crc, 14);
        header.writeUInt32LE(packed.length, 18);
        header.writeUInt32LE(data.length, 22);
        header.writeUInt16LE(nameBytes.length, 26);
        locals.push(header, nameBytes, packed);
        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(8, 10);
        central.writeUInt16LE(time, 12);
        central.writeUInt16LE(date, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(packed.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(nameBytes.length, 28);
        central.writeUInt32LE(offset, 42);
        centrals.push(central, nameBytes);
        offset += header.length + nameBytes.length + packed.length;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
}

const output = join(root, "release", version);
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });

const name = definitions.plugin.name;
const entries = definitions.runtimeFiles.flatMap(filesOf).map(file => [`${name}/${relative(root, join(root, file)).replaceAll("\\", "/")}`, readFileSync(join(root, file))]);
writeFileSync(join(output, definitions.plugin.releaseAsset), zip(entries));
for (const script of ["setup.ps1", "update.ps1", "uninstall.ps1"]) copyFileSync(join(root, script), join(output, script));
if (!process.argv.includes("--skip-installer")) copyFileSync(join(root, "installer", "target", "release", definitions.plugin.setupAsset), join(output, definitions.plugin.setupAsset));

const sums = readdirSync(output).filter(file => file !== definitions.plugin.checksumAsset).sort().map(file => `${createHash("sha256").update(readFileSync(join(output, file))).digest("hex")}  ${file}`);
writeFileSync(join(output, definitions.plugin.checksumAsset), `${sums.join("\n")}\n`);
console.log(`Release ${version} is in ${output}`);
for (const line of sums) console.log(`  ${line}`);
