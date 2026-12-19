// Nexus Realm
// File: nativeBridge.ts
// Purpose: Typed access to the desktop helpers, which do not exist in browsers.

import type { PluginNative } from "./vencord";

export const Native = IS_WEB
    ? undefined
    : VencordNative.pluginHelpers.MultiMessageCopy as PluginNative<typeof import("../native")> | undefined;
