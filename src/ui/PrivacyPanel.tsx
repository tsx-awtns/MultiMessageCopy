// Nexus Realm
// File: ui/PrivacyPanel.tsx
// Purpose: The two privacy buttons in the plugin settings.

import { t } from "../i18n";
import { Button, ErrorBoundary } from "../vencord";
import { openPrivacyData, openPrivacyPolicy } from "./privacyDialog";

function Panel() {
    return (
        <div className="mmc-updater">
            <small>{t("privacyAbout")}</small>
            <div className="mmc-row">
                <Button size="small" variant="secondary" onClick={() => openPrivacyPolicy()}>{t("privacyPolicy")}</Button>
                <Button size="small" variant="secondary" onClick={() => void openPrivacyData()}>{t("privacyData")}</Button>
            </div>
        </div>
    );
}

export const PrivacyPanel = ErrorBoundary.wrap(Panel, { noop: true });
