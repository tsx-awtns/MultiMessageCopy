// Nexus Realm
// File: private-paths.mjs
// Purpose: Finds folder paths and the user name of the build computer in release files.

import { homedir, userInfo } from "node:os";
import { basename } from "node:path";

export function localTraces(...folders) {
    const names = new Set([userInfo().username, basename(homedir())]);
    return [homedir(), ...folders, ...[...names].flatMap(name => [`\\Users\\${name}\\`, `/home/${name}/`])];
}

export function findTraces(data, traces) {
    const contents = [data.toString("latin1"), data.toString("utf8"), data.toString("utf16le"), data.subarray(1).toString("utf16le")].map(text => text.toLowerCase().replaceAll("\\\\", "/").replaceAll("\\", "/"));
    return traces.filter(trace => contents.some(text => text.includes(trace.toLowerCase().replaceAll("\\", "/"))));
}
