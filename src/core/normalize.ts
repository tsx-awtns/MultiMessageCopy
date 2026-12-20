// Nexus Realm
// File: core/normalize.ts
// Purpose: Converts raw API messages and Discord store records into one model without losing data.

import { t } from "../i18n";
import type { ChatAttachment, ChatAuthor, ChatBody, ChatEmbed, ChatEmbedMedia, ChatForward, ChatMessage, ChatPoll, ChatReaction, ChatReply, ChatSticker, MentionNames, NameResolver } from "../types";
import { idToDate } from "./ids";
import { formatDuration } from "./text";

const USER_MESSAGE_TYPES = new Set([0, 19, 20, 21, 23]);
const FORWARD_REFERENCE = 1;

const text = (value: unknown) => value == null || value === "" ? undefined : String(value);
const number = (value: unknown) => value != null && Number.isFinite(Number(value)) ? Number(value) : undefined;
const list = (value: unknown): any[] => Array.isArray(value) ? value : [];

function toIso(value: any): string | undefined {
    if (value == null || value === "") return undefined;
    const date = new Date(typeof value === "string" ? value : Number(value));
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function normalizeAuthor(raw: any): ChatAuthor {
    const id = String(raw?.id ?? "");
    const username = String(raw?.username ?? t("unknown"));
    const avatar = text(raw?.avatar);
    const isWebhookUrl = avatar?.startsWith("http");
    return {
        id,
        username,
        displayName: text(raw?.global_name ?? raw?.globalName) ?? username,
        avatarUrl: avatar && id
            ? isWebhookUrl ? avatar : `https://cdn.discordapp.com/avatars/${id}/${avatar}.${avatar.startsWith("a_") ? "gif" : "png"}?size=128`
            : undefined,
        bot: Boolean(raw?.bot)
    };
}

function normalizeAttachment(raw: any): ChatAttachment {
    const filename = String(raw.filename ?? "file");
    return {
        id: String(raw.id ?? ""),
        filename,
        url: String(raw.url ?? raw.proxy_url ?? ""),
        size: number(raw.size) ?? 0,
        contentType: text(raw.content_type ?? raw.contentType),
        width: number(raw.width),
        height: number(raw.height),
        duration: number(raw.duration_secs ?? raw.durationSecs),
        description: text(raw.description),
        spoiler: Boolean(raw.spoiler) || filename.startsWith("SPOILER_") || Boolean((raw.flags ?? 0) & 8)
    };
}

function normalizeMedia(raw: any): ChatEmbedMedia | undefined {
    const url = text(raw?.url);
    if (!url) return undefined;
    return { url, proxyUrl: text(raw.proxy_url ?? raw.proxyURL), width: number(raw.width), height: number(raw.height) };
}

function normalizeColor(value: unknown): string | undefined {
    if (typeof value === "number") return `#${(value & 0xffffff).toString(16).padStart(6, "0")}`;
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
}

function normalizeEmbed(raw: any): ChatEmbed {
    return {
        type: String(raw.type ?? "rich"),
        url: text(raw.url),
        title: text(raw.rawTitle ?? raw.title),
        description: text(raw.rawDescription ?? raw.description),
        color: normalizeColor(raw.color),
        provider: text(raw.provider?.name),
        author: text(raw.author?.name),
        footer: text(raw.footer?.text),
        timestamp: toIso(raw.timestamp),
        fields: list(raw.fields).map(field => ({
            name: String(field.rawName ?? field.name ?? ""),
            value: String(field.rawValue ?? field.value ?? "")
        })),
        image: normalizeMedia(raw.image ?? raw.images?.[0]),
        thumbnail: normalizeMedia(raw.thumbnail),
        video: normalizeMedia(raw.video)
    };
}

function normalizeSticker(raw: any): ChatSticker {
    const id = String(raw.id ?? "");
    const format = Number(raw.format_type ?? 1);
    return {
        id,
        name: String(raw.name ?? "sticker"),
        url: id && format !== 3 ? `https://media.discordapp.net/stickers/${id}.${format === 4 ? "gif" : "png"}` : undefined
    };
}

const isPollVote = (raw: any): boolean => raw.count_details?.vote != null;

function normalizeReaction(raw: any, superCounted: boolean): ChatReaction {
    const superReactions = superCounted ? 0 : number(raw.burst_count) ?? 0;
    return {
        emoji: String(raw.emoji?.name ?? "?"),
        emojiId: text(raw.emoji?.id),
        animated: Boolean(raw.emoji?.animated),
        count: (number(raw.count) ?? 1) + superReactions,
        me: Boolean(raw.me || raw.me_burst)
    };
}

function readComponents(components: any[], lines: string[], media: ChatAttachment[]): void {
    for (const component of components) {
        if (!component || typeof component !== "object") continue;
        if (component.type === 10 && component.content) lines.push(String(component.content));
        if (component.type === 2 && component.url) lines.push(`${component.label ?? "Link"}: ${component.url}`);
        for (const item of component.type === 12 ? list(component.items) : component.type === 11 || component.type === 13 ? [component] : []) {
            const source = item.media ?? item.file;
            const url = text(source?.url);
            if (!url) continue;
            media.push(normalizeAttachment({
                ...source,
                id: source.attachment_id ?? `c${media.length}`,
                url,
                filename: url.split(/[?#]/)[0].split("/").pop() || "media",
                description: item.description,
                spoiler: item.spoiler
            }));
        }
        readComponents(list(component.components), lines, media);
        if (component.accessory) readComponents([component.accessory], lines, media);
    }
}

function normalizeBody(raw: any): ChatBody {
    const lines: string[] = [];
    const componentMedia: ChatAttachment[] = [];
    readComponents(list(raw.components), lines, componentMedia);
    const attachments = list(raw.attachments).map(normalizeAttachment);
    const knownUrls = new Set(attachments.map(a => a.url));
    return {
        content: [text(raw.content), ...lines].filter(Boolean).join("\n"),
        attachments: [...attachments, ...componentMedia.filter(a => !knownUrls.has(a.url))],
        embeds: list(raw.embeds).map(normalizeEmbed),
        stickers: list(raw.sticker_items ?? raw.stickerItems ?? raw.stickers).map(normalizeSticker)
    };
}

function normalizeReply(raw: any, reference: any, resolver: NameResolver): ChatReply | undefined {
    if (!reference || Number(raw.type) !== 19) return undefined;
    const channelId = text(reference.channel_id);
    const messageId = text(reference.message_id);
    const isRaw = "referenced_message" in raw;
    const target = raw.referenced_message ?? (channelId && messageId ? resolver.message(channelId, messageId) : undefined);
    if (!target) return { channelId, messageId, state: isRaw ? "deleted" : "unknown", hasMedia: false };
    const body = normalizeBody(target);
    const snapshot = list(target.message_snapshots ?? target.messageSnapshots)[0]?.message;
    return {
        channelId,
        messageId,
        state: "loaded",
        author: normalizeAuthor(target.author),
        content: body.content || text(snapshot?.content),
        hasMedia: body.attachments.length + body.embeds.length + body.stickers.length > 0
    };
}

function normalizeForward(raw: any, reference: any, resolver: NameResolver): ChatForward | undefined {
    const snapshots = list(raw.message_snapshots ?? raw.messageSnapshots);
    if (!snapshots.length && Number(reference?.type) !== FORWARD_REFERENCE) return undefined;
    const snapshot = snapshots[0]?.message ?? {};
    const channelId = text(reference?.channel_id);
    return {
        ...normalizeBody(snapshot),
        messageId: text(reference?.message_id),
        channelId,
        guildId: text(reference?.guild_id),
        source: channelId ? resolver.channel(channelId) : undefined,
        timestamp: toIso(snapshot.timestamp)
    };
}

function normalizePoll(raw: any): ChatPoll | undefined {
    if (!raw) return undefined;
    const counts = new Map(list(raw.results?.answer_counts).map(count => [Number(count.id), Number(count.count)]));
    return {
        question: String(raw.question?.text ?? ""),
        multiselect: Boolean(raw.allow_multiselect),
        expiry: toIso(raw.expiry),
        finalized: Boolean(raw.results?.is_finalized),
        answers: list(raw.answers).map(answer => ({
            text: [answer.poll_media?.emoji?.name, answer.poll_media?.text].filter(Boolean).join(" "),
            votes: raw.results ? counts.get(Number(answer.answer_id)) ?? 0 : undefined
        }))
    };
}

const withTitle = (sentence: string, title: unknown) => title ? `${sentence.replace(/[.。।]$/, "")}: ${title}` : sentence;

function describeSystem(raw: any, author: ChatAuthor, resolver: NameResolver): string | undefined {
    const type = Number(raw.type ?? 0);
    if (USER_MESSAGE_TYPES.has(type)) return undefined;
    const who = author.displayName;
    const mention = list(raw.mentions)[0];
    const target = typeof mention === "object" ? normalizeAuthor(mention).displayName : mention ? resolver.user(String(mention)) ?? String(mention) : t("unknown");
    switch (type) {
        case 1: return t("sysAdded", { name: who, target });
        case 2: return target === who ? t("sysLeft", { name: who }) : t("sysRemoved", { name: who, target });
        case 3: {
            const start = toIso(raw.timestamp);
            const end = toIso(raw.call?.ended_timestamp ?? raw.call?.endedTimestamp);
            const length = start && end ? ` (${formatDuration((Date.parse(end) - Date.parse(start)) / 1000)})` : "";
            return t("sysCall", { name: who }) + length;
        }
        case 4: return withTitle(t("sysChannelName", { name: who }), raw.content);
        case 5: return t("sysChannelIcon", { name: who });
        case 6: return t("sysPinned", { name: who });
        case 7: return t("sysJoined", { name: who });
        case 8: case 9: case 10: case 11: return t("sysBoosted", { name: who });
        case 18: return withTitle(t("sysThread", { name: who }), raw.content);
        case 46: return t("sysPollEnded", { name: who });
        default: return raw.content ? undefined : `${t("sysOther")} (${type})`;
    }
}

function collectNames(raw: any, contents: string[], guildId: string | undefined, resolver: NameResolver): MentionNames {
    const names: MentionNames = { users: {}, channels: {}, roles: {} };
    for (const mention of list(raw.mentions)) {
        if (mention && typeof mention === "object") names.users[mention.id] = normalizeAuthor(mention).displayName;
        else if (mention) names.users[mention] = resolver.user(String(mention)) ?? String(mention);
    }
    for (const content of contents) {
        for (const [, kind, id] of content.matchAll(/<(@!?|#|@&)(\d{15,21})>/g)) {
            if (kind === "#") {
                const name = resolver.channel(id);
                if (name) names.channels[id] = name;
            } else if (kind === "@&") {
                const name = resolver.role(id, guildId);
                if (name) names.roles[id] = name;
            } else if (!names.users[id]) {
                const name = resolver.user(id);
                if (name) names.users[id] = name;
            }
        }
    }
    return names;
}

export function normalizeMessage(raw: any, channelId: string, guildId: string | undefined, resolver: NameResolver): ChatMessage {
    const id = String(raw.id ?? "");
    const author = normalizeAuthor(raw.author);
    const reference = raw.message_reference ?? raw.messageReference;
    const body = normalizeBody(raw);
    const forward = normalizeForward(raw, reference, resolver);
    const reply = normalizeReply(raw, reference, resolver);
    const isApiMessage = typeof raw.timestamp === "string";
    const embedTexts = [...body.embeds, ...forward?.embeds ?? []].flatMap(e => [e.description ?? "", ...e.fields.map(f => f.value)]);
    return {
        ...body,
        id,
        channelId,
        guildId,
        type: Number(raw.type ?? 0),
        system: describeSystem(raw, author, resolver),
        author,
        timestamp: toIso(raw.timestamp) ?? idToDate(id).toISOString(),
        editedTimestamp: toIso(raw.edited_timestamp ?? raw.editedTimestamp),
        pinned: Boolean(raw.pinned),
        reactions: list(raw.reactions).filter(reaction => !isPollVote(reaction)).map(reaction => normalizeReaction(reaction, isApiMessage)),
        reply,
        forward,
        poll: normalizePoll(raw.poll),
        names: collectNames(raw, [body.content, forward?.content ?? "", reply?.content ?? "", ...embedTexts], guildId, resolver)
    };
}
