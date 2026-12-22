// Nexus Realm
// File: ui/UpdaterPanel.tsx
// Purpose: Update state, manual update buttons and compatibility status in the plugin settings.

import { type Capabilities, describeClient, getCapabilities } from "../client";
import { PLUGIN_VERSION, REPO_URL } from "../constants";
import { t } from "../i18n";
import { getMissingCapabilities } from "../platform";
import { canInstallUpdates, canRestart, checkForUpdate, dismissFailure, getUpdateState, onUpdateState, refreshInstallState, type UpdateState } from "../updater";
import { Button, ErrorBoundary, Link, useEffect, useState } from "../vencord";
import { describeRestart, openInstallerDialog, openManager, restartNow } from "./installerDialog";
import { startInstall } from "./updateDialog";

const FEATURES: [keyof Capabilities, () => string][] = [["pdf", () => "PDF"], ["image", () => t("image")], ["installUpdates", () => t("autoUpdate")]];

function describeMissing(): string {
    const capabilities = getCapabilities();
    const missing = FEATURES.filter(([name]) => !capabilities[name]).map(([, label]) => label());
    return missing.length ? t("notAvailableHere", { list: missing.join(", ") }) : "";
}

export function describeStatus(state: UpdateState): string {
    if (state.status === "updating") return t("installerWorking", { step: state.activity?.step ?? "…" });
    if (state.status === "failed") return state.failure ? t("installerFailed", { error: state.failure.message }) : t("buildMismatch");
    if (state.status === "available") return t("updateAvailable", { version: state.latest ?? "" });
    if (state.status === "restart") return t("restartRequired");
    if (state.checking) return `${t("checking")}…`;
    return state.checkFailed ? t("checkFailed") : t("upToDate");
}

function useUpdateState(): UpdateState {
    const [state, setState] = useState(getUpdateState);
    useEffect(() => {
        const stop = onUpdateState(() => setState(getUpdateState()));
        const refresh = () => void refreshInstallState();
        window.addEventListener("focus", refresh);
        void checkForUpdate();
        return () => {
            stop();
            window.removeEventListener("focus", refresh);
        };
    }, []);
    return state;
}

function checkAgain() {
    dismissFailure();
    void checkForUpdate();
}

function Panel() {
    const state = useUpdateState();
    const { status, available, restartPending, running, installed, changelog, checking } = state;
    const missing = getMissingCapabilities();
    const updating = status === "updating";
    const offer = available && !updating;

    return (
        <div className="mmc-updater" data-status={status}>
            <p><strong>MultiMessageCopy {running ?? PLUGIN_VERSION}</strong><br />{describeClient()}<br />{describeStatus(state)}</p>
            {running && installed && running !== installed && <small>{t("versionState", { running, installed })}</small>}
            {restartPending && <small>{describeRestart(state)}</small>}
            {describeMissing() && <small>{describeMissing()}</small>}
            {offer && changelog && <small>{changelog}</small>}
            <div className="mmc-row">
                <Button size="small" variant={offer || restartPending ? "secondary" : "primary"} disabled={checking || updating} onClick={checkAgain}>{t("checkUpdates")}</Button>
                {offer && canInstallUpdates && <Button size="small" onClick={() => void startInstall()}>{t("updateNow")}</Button>}
                {restartPending && canRestart && <Button size="small" variant={offer ? "secondary" : "primary"} onClick={() => void restartNow()}>{t("restartNow")}</Button>}
                <Link href={REPO_URL}>GitHub</Link>
            </div>
            {canInstallUpdates
                ? <div className="mmc-row">
                    <Button size="small" variant="secondary" disabled={updating} onClick={() => openInstallerDialog("repair")}>{t("repairInstall")}</Button>
                    <Button size="small" variant="secondary" onClick={openManager}>{t("openManager")}</Button>
                    <Button size="small" variant="dangerPrimary" disabled={updating} onClick={() => openInstallerDialog("uninstall")}>{t("uninstallPlugin")}</Button>
                </div>
                : <small>{t("installerBrowser")}</small>}
            <small>{missing.length
                ? `${t("incompatible")} (${missing.join(", ")})`
                : t("compatible")}</small>
        </div>
    );
}

export const UpdaterPanel = ErrorBoundary.wrap(Panel, { noop: true });
