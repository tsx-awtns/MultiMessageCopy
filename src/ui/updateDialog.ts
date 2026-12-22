// Nexus Realm
// File: ui/updateDialog.ts
// Purpose: Window that offers a new version, opened manually or at startup.

import { describeClient } from "../client";
import { REPO_URL } from "../constants";
import { t } from "../i18n";
import settings from "../settings";
import { canInstallUpdates, checkForUpdate, dismissFailure, refreshInstallState, type UpdateState } from "../updater";
import { openDialog } from "./dialog";
import { button, h, icon } from "./dom";
import { describeRestart, openInstallerDialog, openRestartDialog, UPDATE_DIALOG } from "./installerDialog";
import { toast } from "./toast";

export async function startInstall() {
    const { status, available, restartPending, latest } = await refreshInstallState();
    if (status !== "updating" && !available) {
        if (restartPending) openRestartDialog();
        else toast(t("upToDate"), "success");
        return;
    }
    openInstallerDialog("update", latest);
}

export function openUpdateDialog(state: UpdateState) {
    const version = state.latest ?? "";
    const dialog = openDialog({
        key: UPDATE_DIALOG,
        title: `MultiMessageCopy: ${t("updateAvailable", { version })}`,
        subtitle: `${t("youHave", { version: state.installed ?? "" })} ${describeClient()}`,
        body: [
            ...state.changelog ? [h("div", "mmc-note", {}, icon("info"), h("p", "", {}, state.changelog))] : [],
            ...state.restartPending ? [h("p", "mmc-footnote", {}, describeRestart(state))] : [],
            h("p", "mmc-footnote", {}, t(canInstallUpdates ? "updateExplainInstaller" : "updateManual"))
        ],
        actions: [
            button({
                label: t("skipVersion"), kind: "ghost", onClick() {
                    settings.store.dismissedVersion = version;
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
    dismissFailure();
    const state = await checkForUpdate();
    if (state.status === "updating") openInstallerDialog("update", state.latest);
    else if (state.available) openUpdateDialog(state);
    else if (state.restartPending) openRestartDialog();
    else if (state.damaged) toast(t("buildMismatch"), "error", 8000);
    else if (state.checkFailed) toast(t("checkFailed"), "error");
    else toast(t("upToDate"), "success");
}

export async function checkAtStartup() {
    if (!settings.store.checkForUpdates) return;
    const state = await checkForUpdate();
    if (state.status !== "available" || state.latest === settings.store.dismissedVersion) return;
    if (settings.store.showUpdateNotifications) openUpdateDialog(state);
    else toast(`MultiMessageCopy: ${t("updateAvailable", { version: state.latest ?? "" })}`, "info", 6000);
}
