// Nexus Realm
// File: client.ts
// Purpose: The one place that tells which app and client mod are running and which functions they offer.

import { Native } from "./nativeBridge";

declare const IS_EQUIBOP: boolean | undefined;

export type AppName = "Discord Desktop" | "Discord PTB" | "Discord Canary" | "Vesktop" | "Equibop" | "Discord Web";

export interface ClientInfo {
    app: AppName;
    appVersion?: string;
    web?: "extension" | "userscript";
    mod: "Vencord" | "Equicord";
    modVersion: string;
}

export interface Capabilities {
    desktopHelpers: boolean;
    pdf: boolean;
    image: boolean;
    installUpdates: boolean;
    restart: boolean;
}

const CHANNELS: Record<string, AppName> = { ptb: "Discord PTB", canary: "Discord Canary" };

function read(value: () => unknown): string | undefined {
    try {
        const text = value();
        return typeof text === "string" && text ? text : undefined;
    } catch {
        return undefined;
    }
}

function getApp(): Pick<ClientInfo, "app" | "appVersion" | "web"> {
    const { VesktopNative: desktop, DiscordNative: discord } = globalThis as any;
    if (desktop?.app) return { app: typeof IS_EQUIBOP !== "undefined" && IS_EQUIBOP ? "Equibop" : "Vesktop", appVersion: read(() => desktop.app.getVersion()) };
    if (discord?.app) return { app: CHANNELS[read(() => discord.app.getReleaseChannel()) ?? ""] ?? "Discord Desktop", appVersion: read(() => discord.app.getVersion()) };
    return { app: "Discord Web", web: IS_USERSCRIPT ? "userscript" : "extension" };
}

export function getClient(): ClientInfo {
    return { ...getApp(), mod: typeof IS_EQUIBOP === "undefined" ? "Vencord" : "Equicord", modVersion: VERSION };
}

export function getCapabilities(): Capabilities {
    const desktopHelpers = Boolean(Native);
    return {
        desktopHelpers,
        pdf: desktopHelpers,
        image: desktopHelpers,
        installUpdates: desktopHelpers && navigator.platform.startsWith("Win"),
        restart: desktopHelpers
    };
}

export function describeClient({ app, appVersion, web, mod, modVersion }: ClientInfo = getClient()): string {
    return `${[app, appVersion, web && `(${web})`].filter(Boolean).join(" ")} · ${mod} ${modVersion}`;
}
