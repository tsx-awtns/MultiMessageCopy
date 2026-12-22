// Nexus Realm
// File: index.tsx
// Purpose: Plugin entry point with menus, buttons and lifecycle.

import { getClient } from "./src/client";
import { setPlatform, t } from "./src/i18n";
import { getChannel, isPrivateChannel } from "./src/platform";
import settings from "./src/settings";
import { removeAppearance, watchAppearance } from "./src/ui/appearance";
import { forgetLastCopy } from "./src/ui/copyFlow";
import { closeAllDialogs } from "./src/ui/dialog";
import { cancelExport, openExportDialog } from "./src/ui/exportDialog";
import { enterSelectionMode, exitSelectionMode, isSelecting } from "./src/ui/selectionMode";
import { closeSound } from "./src/ui/sound";
import { removeToasts } from "./src/ui/toast";
import { removeTooltip } from "./src/ui/tooltip";
import { checkAtStartup, checkManually } from "./src/ui/updateDialog";
import { stopUpdateWatch } from "./src/updater";
import { definePlugin, findGroupChildrenByChildId, type IconComponent, Menu, type NavContextMenuPatchCallback } from "./src/vencord";
import managedStyle from "./styles.css?managed";

const SelectIcon: IconComponent = ({ height = 24, width = 24, className }) => (
    <svg viewBox="0 0 24 24" width={width} height={height} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M3.5 4.5h6v6h-6zM3.5 17l2.2 2.2L10 14.5M13.5 7.5h7M13.5 17h7" />
    </svg>
);

const ExportIcon: IconComponent = ({ height = 24, width = 24, className }) => (
    <svg viewBox="0 0 24 24" width={width} height={height} className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
    </svg>
);

const messageMenu: NavContextMenuPatchCallback = (children, { message }) => {
    if (!message?.id) return;
    const group = findGroupChildrenByChildId("copy-text", children) ?? children;
    group.push(
        <Menu.MenuItem
            id="mmc-select"
            key="mmc-select"
            label={t("selectMessages")}
            icon={SelectIcon}
            leadingAccessory={{ type: "icon", icon: SelectIcon }}
            action={() => enterSelectionMode(message.channel_id, message.id)}
        />
    );
};

const exportMenu: NavContextMenuPatchCallback = (children, { channel }) => {
    if (!settings.store.exportChatEnabled || !isPrivateChannel(channel)) return;
    children.push(
        <Menu.MenuGroup key="mmc-export-group">
            <Menu.MenuItem
                id="mmc-export"
                label={t("exportChat")}
                icon={ExportIcon}
                leadingAccessory={{ type: "icon", icon: ExportIcon }}
                action={() => void openExportDialog({ channelId: channel.id })}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "MultiMessageCopy",
    get description() {
        return t("about");
    },
    authors: [{ name: "Eiris", id: 1569096077053788482n }],
    settings,
    managedStyle,

    contextMenus: {
        "message": messageMenu,
        "gdm-context": exportMenu,
        "user-context": exportMenu
    },

    messagePopoverButton: {
        icon: SelectIcon,
        render(message) {
            const channel = getChannel(message.channel_id);
            if (!channel) return null;
            return {
                label: t("selectMessages"),
                icon: SelectIcon,
                message,
                channel,
                onClick: () => enterSelectionMode(message.channel_id, message.id)
            };
        }
    },

    get toolboxActions() {
        return {
            [t("selectMessages")]: () => enterSelectionMode(),
            [`MultiMessageCopy: ${t("checkUpdates")}`]: checkManually
        };
    },

    flux: {
        CHANNEL_SELECT({ channelId }: { channelId?: string; }) {
            if (isSelecting() && !isSelecting(channelId ?? "none")) exitSelectionMode();
        },
        LOGOUT() {
            exitSelectionMode();
            cancelExport();
            closeAllDialogs();
        }
    },

    start() {
        watchAppearance();
        const { mod, app } = getClient();
        setPlatform(mod, app === "Vesktop" || app === "Equibop" ? app : "Discord");
        void checkAtStartup();
    },

    stop() {
        stopUpdateWatch();
        exitSelectionMode();
        cancelExport();
        closeAllDialogs();
        removeToasts();
        removeTooltip();
        removeAppearance();
        closeSound();
        forgetLastCopy();
    }
});
