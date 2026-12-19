// Nexus Realm
// File: ui/selectionMode.ts
// Purpose: Connects the selection logic to the chat, the toolbar and the keyboard.

import { MAX_SELECTION } from "../constants";
import { type HistoryResult, loadHistory } from "../core/history";
import { dateToId, idToDate } from "../core/ids";
import { Selection, type SelectionChange } from "../core/selection";
import { count, errorText, t } from "../i18n";
import { getCachedMessages, getCurrentChannelId, requestMessages, toChatMessage } from "../platform";
import settings from "../settings";
import type { ChatMessage } from "../types";
import { applyAppearance } from "./appearance";
import { copyMessages } from "./copyFlow";
import { isDialogOpen } from "./dialog";
import { isMenuOpen } from "./dom";
import { openExportDialog } from "./exportDialog";
import { openImageDialog } from "./imageDialog";
import { playSound } from "./sound";
import { toast } from "./toast";
import { createToolbar, type Toolbar } from "./toolbar";

const ROW_SELECTOR = '[id^="chat-messages-"]';
const LIST_SELECTOR = '[data-list-id="chat-messages"]';
const ROW_ID = /^chat-messages-(\d+)-(\d+)$/;
const ROW_ATTRIBUTE = "data-mmc-row";

let convertCache = new WeakMap<object, ChatMessage>();

function convert(raw: any, channelId: string): ChatMessage {
    let message = convertCache.get(raw);
    if (!message) {
        message = toChatMessage(raw, channelId);
        convertCache.set(raw, message);
    }
    return message;
}

async function load(channelId: string, signal: AbortSignal, range: { before?: string; after?: string; limit: number; }): Promise<ChatMessage[]> {
    const result: HistoryResult = await loadHistory({
        ...range,
        intervalMs: 250,
        request: query => requestMessages(channelId, query),
        convert: raw => toChatMessage(raw, channelId)
    }, { signal });
    if (result.error) throw new Error(result.error);
    return result.messages;
}

const selection = new Selection<ChatMessage>({
    cached(channelId) {
        const cache = getCachedMessages(channelId);
        return { ...cache, messages: cache.messages.map(raw => convert(raw, channelId)) };
    },
    newest: (channelId, limit, signal) => load(channelId, signal, { limit }),
    between: (channelId, from, to, limit, signal) => load(channelId, signal, {
        after: from,
        before: dateToId(new Date(idToDate(to).getTime() + 1)),
        limit
    }).then(messages => messages.filter(m => BigInt(m.id) <= BigInt(to)))
}, {
    maxSelection: MAX_SELECTION,
    selectAllLimit: () => settings.store.selectAllLimit,
    loadsHistory: () => settings.store.selectAllLoadsHistory,
    includeSystem: () => settings.store.includeSystemMessages
});

let toolbar: Toolbar | null = null;
let observer: MutationObserver | null = null;
let frame = 0;
let scrollFrame = 0;
let scrollRest = 0;

function findRow(target: EventTarget | null) {
    const element = target instanceof Element ? target.closest<HTMLElement>(ROW_SELECTOR) : null;
    const match = element && ROW_ID.exec(element.id);
    return match && match[1] === selection.channelId ? { element, id: match[2] } : null;
}

function syncRows(change?: SelectionChange) {
    const order = new Map(change?.added.map((id, index) => [id, index]));
    for (const element of document.querySelectorAll<HTMLElement>(ROW_SELECTOR)) {
        const match = ROW_ID.exec(element.id);
        if (!match || match[1] !== selection.channelId) continue;
        const state = selection.has(match[2]) ? match[2] === selection.anchorId ? "anchor" : "on" : "off";
        if (element.getAttribute(ROW_ATTRIBUTE) === state) continue;
        element.style.setProperty("--mmc-delay", `${Math.min((order.get(match[2]) ?? 0) * 16, 260)}ms`);
        element.setAttribute(ROW_ATTRIBUTE, state);
    }
}

function clearRows() {
    for (const element of document.querySelectorAll<HTMLElement>(`[${ROW_ATTRIBUTE}]`)) {
        element.removeAttribute(ROW_ATTRIBUTE);
        element.style.removeProperty("--mmc-delay");
    }
}

function scheduleSync() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
        frame = 0;
        if (selection.active) syncRows();
    });
}

function report(change: SelectionChange, tone: "select" | "range") {
    if (change.truncated) {
        playSound("error");
        toast(t("selectionFull", { limit: count(MAX_SELECTION) }), "error");
    } else if (change.added.length) playSound(tone);
    else if (change.removed.length) playSound("deselect");
}

function reportError(error: unknown) {
    playSound("error");
    toast(`${t("loadFailed")} ${errorText(error)}`, "error");
}

async function selectRange(id: string) {
    try {
        report(await selection.selectRange(id), "range");
    } catch (error) {
        reportError(error);
    }
}

async function selectAll() {
    if (selection.busy) {
        selection.clear();
        return;
    }
    try {
        const change = await selection.selectAll();
        if (!change || !selection.active) return;
        report(change, "range");
        if (!selection.size) toast(t("emptyChat"), "info");
        else if (!change.added.length && !change.truncated) toast(t("alreadySelected", { limit: count(settings.store.selectAllLimit) }), "info");
    } catch (error) {
        reportError(error);
    }
}

function activate(id: string, event: MouseEvent | KeyboardEvent) {
    if (event.shiftKey) void selectRange(id);
    else if (event.altKey) report(selection.selectAuthor(id), "range");
    else report(selection.toggle(id), "select");
}

function onClick(event: MouseEvent) {
    const row = findRow(event.target);
    if (!row) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.detail <= 1 || event.shiftKey) activate(row.id, event);
}

function onPointer(event: MouseEvent) {
    if (event.button !== 0 || !findRow(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

function findScroller(target: EventTarget | null): HTMLElement | null {
    const list = document.querySelector(LIST_SELECTOR);
    let element = list?.parentElement ?? null;
    while (element && !(element.scrollHeight > element.clientHeight && /auto|scroll/.test(getComputedStyle(element).overflowY))) element = element.parentElement;
    return element && target instanceof Node && element.contains(target) ? element : null;
}

function onWheel(event: WheelEvent) {
    if (!event.shiftKey || event.ctrlKey) return;
    const scroller = findScroller(event.target);
    if (!scroller) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 40 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroller.clientHeight : 1;
    scrollRest += (event.deltaY || event.deltaX) * unit;
    if (scrollFrame) return;
    const step = () => {
        const distance = Math.abs(scrollRest) < 2 ? scrollRest : scrollRest * 0.3;
        scroller.scrollTop += distance;
        scrollRest -= distance;
        scrollFrame = scrollRest ? requestAnimationFrame(step) : 0;
    };
    scrollFrame = requestAnimationFrame(step);
}

function stopScrolling() {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    scrollRest = 0;
}

function onKeyDown(event: KeyboardEvent) {
    if (isDialogOpen() || isMenuOpen()) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const typing = Boolean(target?.isContentEditable || target?.matches("input, textarea, select"));
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    let action: (() => void) | undefined;

    if (key === "escape") action = exitSelectionMode;
    else if (!typing && modifier && !event.shiftKey && !event.altKey) {
        action = ({ a: () => void selectAll(), c: copySelection, d: () => report(selection.clear(), "select"), e: exportSelection, enter: copySelection, i: () => report(selection.invert(), "range"), p: imageSelection } as Record<string, () => void>)[key];
    } else if (!typing && (key === "enter" || key === " ")) {
        const row = findRow(target);
        if (row) action = () => activate(row.id, event);
    }
    if (!action) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) action();
}

function copySelection() {
    copyMessages(selection.messages(), () => {
        if (settings.store.exitAfterCopy) exitSelectionMode();
    });
}

function exportSelection() {
    if (selection.size) void openExportDialog({ channelId: selection.channelId, messages: selection.messages() });
    else toast(t("nothingSelected"), "error");
}

function imageSelection() {
    openImageDialog(selection.messages(), () => {
        if (settings.store.exitAfterCopy) exitSelectionMode();
    });
}

selection.subscribe(change => {
    if (!selection.active) return;
    syncRows(change);
    toolbar?.update({
        count: selection.size,
        busy: selection.busy,
        limit: settings.store.selectAllLimit,
        hasAnchor: selection.anchorId !== null
    });
});

export function isSelecting(channelId?: string) {
    return selection.active && (!channelId || selection.channelId === channelId);
}

export function enterSelectionMode(channelId = getCurrentChannelId(), firstMessageId?: string) {
    if (!channelId) return toast(t("openChatFirst"), "error");
    if (!isSelecting(channelId)) {
        exitSelectionMode();
        applyAppearance();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        toolbar = createToolbar(settings.store.copyFormat as string, settings.store.hideNames, {
            selectAll: () => void selectAll(),
            invert: () => report(selection.invert(), "range"),
            clear: () => report(selection.clear(), "select"),
            copy: copySelection,
            export: exportSelection,
            image: imageSelection,
            exit: exitSelectionMode,
            setFormat: format => { settings.store.copyFormat = format; },
            setHideNames: hide => { settings.store.hideNames = hide; }
        });
        document.addEventListener("click", onClick, true);
        document.addEventListener("mousedown", onPointer, true);
        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("wheel", onWheel, { capture: true, passive: false });
        observer = new MutationObserver(scheduleSync);
        observer.observe(document.querySelector(LIST_SELECTOR)?.closest("main") ?? document.body, { childList: true, subtree: true });
        selection.enter(channelId);
    }
    if (firstMessageId && !selection.has(firstMessageId)) report(selection.toggle(firstMessageId), "select");
}

export function exitSelectionMode() {
    if (!selection.active) return;
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("mousedown", onPointer, true);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("wheel", onWheel, true);
    stopScrolling();
    observer?.disconnect();
    observer = null;
    cancelAnimationFrame(frame);
    frame = 0;
    selection.exit();
    convertCache = new WeakMap();
    clearRows();
    toolbar?.remove();
    toolbar = null;
}
