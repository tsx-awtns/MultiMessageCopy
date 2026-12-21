// Nexus Realm
// File: ui/UpdaterPanel.tsx
// Purpose: Manual update buttons and compatibility status in the plugin settings.

import { type Capabilities, describeClient, getCapabilities } from "../client";
import { PLUGIN_VERSION, REPO_URL } from "../constants";
import { t } from "../i18n";
import { getMissingCapabilities } from "../platform";
import { canInstallUpdates, checkForUpdate } from "../updater";
import { Button, ErrorBoundary, Link, useAwaiter, useState } from "../vencord";
import { openInstallerDialog, openManager } from "./installerDialog";
import { startInstall } from "./updateDialog";

const FEATURES: [keyof Capabilities, () => string][] = [["pdf", () => "PDF"], ["image", () => t("image")], ["installUpdates", () => t("autoUpdate")]];

function describeMissing(): string {
    const capabilities = getCapabilities();
    const missing = FEATURES.filter(([name]) => !capabilities[name]).map(([, label]) => label());
    return missing.length ? t("notAvailableHere", { list: missing.join(", ") }) : "";
}

function Panel() {
    const [attempt, setAttempt] = useState(0);
    const [info, error, pending] = useAwaiter(checkForUpdate, { fallbackValue: null, deps: [attempt] });
    const missing = getMissingCapabilities();
    const status = pending ? `${t("checking")}…`
        : error ? t("checkFailed")
            : info?.available ? t("updateAvailable", { version: info.version }) : t("upToDate");

    return (
        <div className="mmc-updater">
            <p><strong>MultiMessageCopy {PLUGIN_VERSION}</strong><br />{describeClient()}<br />{status}</p>
            {describeMissing() && <small>{describeMissing()}</small>}
            {info?.available && info.changelog && <small>{info.changelog}</small>}
            <div className="mmc-row">
                <Button size="small" variant={info?.available ? "secondary" : "primary"} disabled={pending} onClick={() => setAttempt(n => n + 1)}>{t("checkUpdates")}</Button>
                {info?.available && canInstallUpdates && <Button size="small" onClick={() => startInstall(info.version)}>{t("updateNow")}</Button>}
                <Link href={REPO_URL}>GitHub</Link>
            </div>
            {canInstallUpdates
                ? <div className="mmc-row">
                    <Button size="small" variant="secondary" onClick={() => openInstallerDialog("repair")}>{t("repairInstall")}</Button>
                    <Button size="small" variant="secondary" onClick={openManager}>{t("openManager")}</Button>
                    <Button size="small" variant="dangerPrimary" onClick={() => openInstallerDialog("uninstall")}>{t("uninstallPlugin")}</Button>
                </div>
                : <small>{t("installerBrowser")}</small>}
            <small>{missing.length
                ? `${t("incompatible")} (${missing.join(", ")})`
                : t("compatible")}</small>
        </div>
    );
}

export const UpdaterPanel = ErrorBoundary.wrap(Panel, { noop: true });
