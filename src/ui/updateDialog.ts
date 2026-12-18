// Nexus Realm
// File: ui/updateDialog.ts
// Purpose: Window that offers a new version, opened manually or at startup.

import { PLUGIN_VERSION, REPO_URL } from "../constants";
import settings from "../settings";
import { canInstallUpdates, checkForUpdate, installUpdate, type UpdateInfo } from "../updater";
import { openDialog } from "./dialog";
import { button, h, icon } from "./dom";
import { toast } from "./toast";

export async function startInstall() {
    try {
        await installUpdate();
        toast("The updater opened in a PowerShell window. Restart Discord when it is done.", "success", 8000);
    } catch (error) {
        toast(error instanceof Error ? error.message : "The updater could not start.", "error", 7000);
    }
}

export function openUpdateDialog(info: UpdateInfo) {
    const dialog = openDialog({
        title: `MultiMessageCopy ${info.version} is available`,
        subtitle: `You have ${PLUGIN_VERSION}.`,
        body: [
            h("div", "mmc-note", {}, icon("info"), h("p", "", {}, info.changelog || "The release notes are on GitHub.")),
            h("p", "mmc-footnote", {}, canInstallUpdates
                ? "Update now opens a PowerShell window. It backs up the plugin, replaces its files and builds Vencord again."
                : "Download the new version from GitHub and build Vencord again.")
        ],
        actions: [
            button({
                label: "Skip this version", kind: "ghost", onClick() {
                    settings.store.dismissedVersion = info.version;
                    dialog.close();
                }
            }),
            button({ label: "Open GitHub", onClick: () => VencordNative.native.openExternal(REPO_URL) }),
            canInstallUpdates ? button({
                label: "Update now", icon: "download", kind: "primary", onClick() {
                    dialog.close();
                    void startInstall();
                }
            }) : button({ label: "Later", kind: "primary", onClick: () => dialog.close() })
        ]
    });
}

export async function checkManually() {
    toast("Checking for updates…", "info", 1500);
    try {
        const info = await checkForUpdate();
        if (info.available) openUpdateDialog(info);
        else toast(`MultiMessageCopy ${PLUGIN_VERSION} is up to date.`, "success");
    } catch (error) {
        toast(`The update check failed. ${error instanceof Error ? error.message : ""}`, "error");
    }
}

export async function checkAtStartup() {
    if (!settings.store.checkForUpdates) return;
    const info = await checkForUpdate().catch(() => null);
    if (!info?.available || info.version === settings.store.dismissedVersion) return;
    if (settings.store.showUpdateNotifications) openUpdateDialog(info);
    else toast(`MultiMessageCopy ${info.version} is available in the plugin settings.`, "info", 6000);
}
