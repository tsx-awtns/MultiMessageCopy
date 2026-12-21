// Nexus Realm
// File: ui/installerDialog.ts
// Purpose: Asks before every installer action, then shows its progress and result inside Discord.

import { getClient } from "../client";
import { t } from "../i18n";
import { type InstallerAction, runInstallerAction } from "../updater";
import { openDialog } from "./dialog";
import { button, checkbox, h, setButtonLabel } from "./dom";
import { toast } from "./toast";

const QUESTIONS: Record<Exclude<InstallerAction, "manage">, (version?: string) => string> = {
    update: version => t("confirmUpdate", { version: version ?? "" }),
    repair: () => t("confirmRepair"),
    uninstall: () => t("confirmUninstall")
};

const LABELS: Record<Exclude<InstallerAction, "manage">, () => string> = {
    update: () => t("updateNow"),
    repair: () => t("repairInstall"),
    uninstall: () => t("uninstallPlugin")
};

export async function openManager() {
    try {
        await runInstallerAction("manage", false, () => { });
    } catch (error) {
        toast(t("installerFailed", { error: error instanceof Error ? error.message : String(error) }), "error", 8000);
    }
}

export function openInstallerDialog(action: Exclude<InstallerAction, "manage">, version?: string) {
    const app = getClient().app;
    let restart = false;
    let running = false;
    const title = h("div", "mmc-progress-title", { attrs: { "aria-live": "polite" } }, QUESTIONS[action](version));
    const bar = h("div", "mmc-progress-bar");
    const track = h("div", "mmc-progress-track", { attrs: { role: "progressbar", "aria-label": t("installerTitle"), "aria-valuemin": "0", "aria-valuemax": "100" } }, bar);
    const detail = h("p", "mmc-footnote", {}, t("updateExplainInstaller"));
    const box = h("div", "mmc-progress", {}, title, detail);
    const option = checkbox(t("restartAfter", { app }), restart, value => { restart = value; });
    const cancel = button({ label: t("cancel"), kind: "ghost", onClick: () => dialog.close() });
    const confirm = button({
        label: LABELS[action](), kind: action === "uninstall" ? "danger" : "primary", icon: action === "update" ? "download" : undefined, async onClick() {
            running = true;
            option.remove();
            confirm.remove();
            cancel.disabled = true;
            box.insertBefore(track, detail);
            box.dataset.state = "running";
            title.textContent = t("installerWorking", { step: "…" });
            detail.textContent = "";
            try {
                const result = await runInstallerAction(action, restart, progress => {
                    title.textContent = t("installerWorking", { step: progress.step ?? "…" });
                    bar.style.setProperty("--mmc-progress", String(progress.percent / 100));
                    track.setAttribute("aria-valuenow", String(Math.round(progress.percent)));
                });
                box.dataset.state = result.ok ? "done" : "error";
                bar.style.setProperty("--mmc-progress", "1");
                title.textContent = result.ok ? result.message : t("installerFailed", { error: result.message });
                detail.textContent = result.ok && !restart ? [t("installerDone", { app }), ...result.notes].join(" ") : result.notes.join(" ");
            } catch (error) {
                box.dataset.state = "error";
                title.textContent = t("installerFailed", { error: error instanceof Error ? error.message : String(error) });
            } finally {
                running = false;
                cancel.disabled = false;
                setButtonLabel(cancel, t("close"));
            }
        }
    });
    const dialog = openDialog({
        title: `MultiMessageCopy: ${t("installerTitle")}`,
        subtitle: LABELS[action](),
        body: [box, option],
        actions: [cancel, confirm],
        beforeClose: () => !running
    });
}
