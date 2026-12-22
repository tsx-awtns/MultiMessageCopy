// Nexus Realm
// File: ui/installerDialog.ts
// Purpose: Asks before every installer action, shows its progress and result, and offers the restart that is still needed.

import { getClient } from "../client";
import { t } from "../i18n";
import { canRestart, getUpdateState, type InstallerAction, type InstallerResult, onUpdateState, openInstallationManager, restartClient, runInstallerAction, type UpdateState } from "../updater";
import { openDialog } from "./dialog";
import { button, checkbox, h, setButtonLabel } from "./dom";
import { toast } from "./toast";

type DialogAction = Exclude<InstallerAction, "manage">;

export const UPDATE_DIALOG = "update";

const QUESTIONS: Record<DialogAction, (version?: string) => string> = {
    update: version => t("confirmUpdate", { version: version ?? "" }),
    repair: () => t("confirmRepair"),
    uninstall: () => t("confirmUninstall")
};

const LABELS: Record<DialogAction, () => string> = {
    update: () => t("updateNow"),
    repair: () => t("repairInstall"),
    uninstall: () => t("uninstallPlugin")
};

const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export async function openManager() {
    try {
        await openInstallationManager();
    } catch (error) {
        toast(t("installerFailed", { error: messageOf(error) }), "error", 8000);
    }
}

export function describeRestart({ running, installed }: UpdateState): string {
    const { app } = getClient();
    return running && installed && running !== installed ? t("restartExplain", { app, running, installed }) : t("installerDone", { app });
}

export async function restartNow() {
    if (!await restartClient()) toast(t("alreadyRunning"), "error");
}

export function openRestartDialog() {
    const dialog = openDialog({
        key: UPDATE_DIALOG,
        title: `MultiMessageCopy: ${t("restartRequired")}`,
        body: [h("p", "mmc-footnote", {}, describeRestart(getUpdateState()))],
        actions: [
            button({ label: t("later"), kind: canRestart ? "ghost" : "primary", onClick: () => dialog.close() }),
            ...canRestart ? [button({ label: t("restartNow"), kind: "primary", onClick: () => void restartNow() })] : []
        ]
    });
}

export function openInstallerDialog(action: DialogAction, version?: string) {
    const { app } = getClient();
    const joining = getUpdateState().status === "updating";
    let restart = false;
    let running = false;
    const title = h("div", "mmc-progress-title", { attrs: { "aria-live": "polite" } }, QUESTIONS[action](version));
    const bar = h("div", "mmc-progress-bar");
    const track = h("div", "mmc-progress-track", { attrs: { role: "progressbar", "aria-label": t("installerTitle"), "aria-valuemin": "0", "aria-valuemax": "100" } }, bar);
    const detail = h("p", "mmc-footnote", {}, t("updateExplainInstaller"));
    const box = h("div", "mmc-progress", {}, title, detail);
    const option = checkbox(t("restartAfter", { app }), restart, value => { restart = value; });
    const cancel = button({ label: t("cancel"), kind: "ghost", onClick: () => dialog.close() });

    const showProgress = () => {
        const { activity, status } = getUpdateState();
        if (status !== "updating") return;
        const percent = activity?.percent ?? 0;
        title.textContent = t("installerWorking", { step: activity?.step ?? "…" });
        bar.style.setProperty("--mmc-progress", String(percent / 100));
        track.setAttribute("aria-valuenow", String(Math.round(percent)));
    };
    const begin = () => {
        option.remove();
        confirm.remove();
        box.insertBefore(track, detail);
        box.dataset.state = "running";
        detail.textContent = "";
        showProgress();
    };
    const end = (ok: boolean, text: string, notes: string[] = []) => {
        const state = getUpdateState();
        const waiting = ok && state.restartPending;
        box.dataset.state = ok ? "done" : "error";
        bar.style.setProperty("--mmc-progress", "1");
        title.textContent = ok ? text : t("installerFailed", { error: text });
        detail.textContent = [...waiting ? [describeRestart(state)] : [], ...notes].join(" ");
        setButtonLabel(cancel, t(waiting && canRestart ? "later" : "close"));
        if (waiting && canRestart) cancel.after(button({ label: t("restartNow"), kind: "primary", onClick: () => void restartNow() }));
    };
    const confirm = button({
        label: LABELS[action](), kind: action === "uninstall" ? "danger" : "primary", icon: action === "update" ? "download" : undefined, async onClick() {
            if (running) return;
            running = true;
            cancel.disabled = true;
            const work = runInstallerAction(action, restart);
            begin();
            try {
                const result: InstallerResult = await work;
                end(result.ok, result.message, result.notes);
            } catch (error) {
                end(false, messageOf(error));
            } finally {
                running = false;
                cancel.disabled = false;
            }
        }
    });
    let joined = joining;
    const stopListening = onUpdateState(() => {
        showProgress();
        if (!joined || getUpdateState().status === "updating") return;
        joined = false;
        const state = getUpdateState();
        end(state.status !== "failed", state.failure?.message ?? t(state.damaged ? "buildMismatch" : state.restartPending ? "restartRequired" : "upToDate"));
    });
    const dialog = openDialog({
        key: UPDATE_DIALOG,
        title: `MultiMessageCopy: ${t("installerTitle")}`,
        subtitle: joining ? undefined : LABELS[action](),
        body: [box, option],
        actions: [cancel, confirm],
        beforeClose: () => !running,
        onClose: stopListening
    });
    if (joining) {
        begin();
        setButtonLabel(cancel, t("close"));
    }
}
