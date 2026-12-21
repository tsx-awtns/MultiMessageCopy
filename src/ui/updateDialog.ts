// Nexus Realm
// File: ui/updateDialog.ts
// Purpose: Window that offers a new version, opened manually or at startup.

import { describeClient } from "../client";
import { PLUGIN_VERSION, REPO_URL } from "../constants";
import { t } from "../i18n";
import settings from "../settings";
import { canInstallUpdates, checkForUpdate, installUpdate, type UpdateInfo } from "../updater";
import { openDialog } from "./dialog";
import { button, h, icon } from "./dom";
import { toast } from "./toast";

export async function startInstall() {
    try {
        await installUpdate();
        toast(t("updaterOpened"), "success", 8000);
    } catch (error) {
        toast(error instanceof Error ? error.message : t("updaterFailed"), "error", 7000);
    }
}

export function openUpdateDialog(info: UpdateInfo) {
    const dialog = openDialog({
        title: `MultiMessageCopy: ${t("updateAvailable", { version: info.version })}`,
        subtitle: `${t("youHave", { version: PLUGIN_VERSION })} ${describeClient()}`,
        body: [
            ...info.changelog ? [h("div", "mmc-note", {}, icon("info"), h("p", "", {}, info.changelog))] : [],
            h("p", "mmc-footnote", {}, t(canInstallUpdates ? "updateExplain" : "updateManual"))
        ],
        actions: [
            button({
                label: t("skipVersion"), kind: "ghost", onClick() {
                    settings.store.dismissedVersion = info.version;
                    dialog.close();
                }
            }),
            button({ label: t("openGithub"), onClick: () => VencordNative.native.openExternal(REPO_URL) }),
            canInstallUpdates ? button({
                label: t("updateNow"), icon: "download", kind: "primary", onClick() {
                    dialog.close();
                    void startInstall();
                }
            }) : button({ label: t("later"), kind: "primary", onClick: () => dialog.close() })
        ]
    });
}

export async function checkManually() {
    toast(`${t("checking")}…`, "info", 1500);
    try {
        const info = await checkForUpdate();
        if (info.available) openUpdateDialog(info);
        else toast(t("upToDate"), "success");
    } catch {
        toast(t("checkFailed"), "error");
    }
}

export async function checkAtStartup() {
    if (!settings.store.checkForUpdates) return;
    const info = await checkForUpdate().catch(() => null);
    if (!info?.available || info.version === settings.store.dismissedVersion) return;
    if (settings.store.showUpdateNotifications) openUpdateDialog(info);
    else toast(`MultiMessageCopy: ${t("updateAvailable", { version: info.version })}`, "info", 6000);
}
