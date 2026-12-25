// Nexus Realm
// File: core/anonymize.ts
// Purpose: Replaces people, IDs, file names and Discord links with neutral labels.

import { t } from "../i18n";
import type { ChatAttachment, ChatAuthor, ChatBody, ChatEmbed, ChatEmbedMedia, ChatMessage, KnownPerson, MentionNames } from "../types";
import { sortById } from "./ids";

const MIN_NAME_LENGTH = 3;
const CHANNEL_RENAMED = 4;
const DISCORD_LINK = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:discord(?:app)?\.(?:com|net|gg)|discord\.(?:gg|media|new))\/[^\s<>)\]]*/gi;
const LOOSE_ID = /(?<![\w/=?&.-])\d{17,20}(?!\w)/g;
const TOKENS = /(<a?:\w{1,32}:\d+>|<(?:@[!&]?|#)\d+>|<\/[^:>]{1,100}:\d+>|<t:-?\d{1,13}(?::[a-zA-Z])?>)/;

const UNSPACED = "[\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Hangul}\\p{scx=Thai}\\p{scx=Lao}\\p{scx=Khmer}\\p{scx=Myanmar}]";
const SPACED = `(?!${UNSPACED})[\\p{L}\\p{N}]`;
const STARTS_UNSPACED = new RegExp(`^${UNSPACED}`, "u");
const ENDS_UNSPACED = new RegExp(`${UNSPACED}$`, "u");

const escapePattern = (value: string) => value.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
const sameText = (value: string) => value.normalize("NFC").toLowerCase();

const wholeName = (name: string) => `${STARTS_UNSPACED.test(name) ? "" : `(?<!${SPACED})`}${escapePattern(name)}${ENDS_UNSPACED.test(name) ? "" : `(?!${SPACED})`}`;

function letters(index: number): string {
    let label = "";
    for (let rest = index + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) label = String.fromCharCode(65 + (rest - 1) % 26) + label;
    return label;
}

function numbered() {
    const known = new Map<string, number>();
    return (id: string) => {
        if (!known.has(id)) known.set(id, known.size + 1);
        return known.get(id)!;
    };
}

function replacer(values: Map<string, string>): (text: string) => string {
    if (!values.size) return text => text;
    const names = [...values.keys()].sort((a, b) => b.length - a.length).map(wholeName).join("|");
    const pattern = new RegExp(names, "giu");
    return text => text.normalize("NFC").replace(pattern, match => values.get(sameText(match)) ?? `[${t("hidden")}]`);
}

function createAnonymizer(messages: ChatMessage[], words: string[], people: KnownPerson[]): (message: ChatMessage) => ChatMessage {
    const person = numbered();
    const messageNumber = numbered();
    const channel = numbered();
    const role = numbered();
    const file = numbered();
    const label = (id: string) => t("person", { letter: letters(person(id) - 1) });
    const allNames = new Map<string, string>();
    const longNames = new Map<string, string>();

    const learn = (id: string, ...names: string[]) => {
        const alias = label(id);
        for (const name of names) {
            const key = sameText(name).trim();
            if (!key || allNames.has(key)) continue;
            allNames.set(key, alias);
            if ([...key].length >= MIN_NAME_LENGTH) longNames.set(key, alias);
        }
    };
    for (const { id, author } of messages) {
        messageNumber(id);
        learn(author.id, author.displayName, author.username);
    }
    for (const { reply, names } of messages) {
        if (reply?.author) learn(reply.author.id, reply.author.displayName, reply.author.username);
        for (const [id, name] of Object.entries(names.users)) learn(id, name);
    }
    for (const { id, names } of people) if (names.length) learn(id, ...names);
    for (const word of words) {
        const key = sameText(word).trim();
        if (!key) continue;
        for (const names of [allNames, longNames]) if (!names.has(key)) names.set(key, `[${t("hidden")}]`);
    }
    const replaceAny = replacer(allNames);
    const replaceLong = replacer(longNames);

    let mentioned: MentionNames = { users: {}, channels: {}, roles: {} };

    const readMention = (kind: string, id: string) => {
        const [number, group, name] = kind === "#" ? [channel(id), "channels", `channel-${channel(id)}`] as const
            : kind === "@&" ? [role(id), "roles", `Role ${role(id)}`] as const
                : [person(id), "users", label(id)] as const;
        mentioned[group][number] = name;
        return `<${kind}${number}>`;
    };
    const emojiName = (name: string) => replaceLong(name) === name.normalize("NFC") ? name : "emoji";
    const scrub = (text: string, replace = replaceLong) => text.split(TOKENS).map((part, index) => {
        if (!(index % 2)) return replace(part.replace(DISCORD_LINK, "[Discord link]").replace(LOOSE_ID, "[ID]"));
        const mention = /^<(@!?|@&|#)(\d+)>$/.exec(part);
        if (mention) return readMention(mention[1], mention[2]);
        const emoji = /^<(a?):(\w+):(\d+)>$/.exec(part);
        if (emoji) return `<${emoji[1]}:${emojiName(emoji[2])}:${emoji[3]}>`;
        return part.startsWith("</") ? part.slice(1, part.lastIndexOf(":")) : part;
    }).join("");
    const optional = (text?: string) => text === undefined ? undefined : scrub(text);
    const safeUrl = (url?: string) => url !== undefined && scrub(url) === url.normalize("NFC") ? url : undefined;

    const hideAuthor = ({ id, bot }: ChatAuthor): ChatAuthor => ({
        id: String(person(id)),
        username: label(id).toLowerCase().replace(" ", "-"),
        displayName: label(id),
        bot
    });
    const hideFile = (attachment: ChatAttachment): ChatAttachment => {
        const number = file(attachment.id + attachment.url);
        const kind = /^(image|video|audio)\//.exec(attachment.contentType ?? "")?.[1] ?? "file";
        const extension = /\.[a-z0-9]{1,8}$/i.exec(attachment.filename)?.[0].toLowerCase() ?? "";
        return { ...attachment, id: String(number), filename: `${kind}-${number}${extension}`, description: optional(attachment.description) };
    };
    const hideMedia = (media?: ChatEmbedMedia): ChatEmbedMedia | undefined => {
        const url = safeUrl(media?.url);
        return media && url ? { ...media, url, proxyUrl: media.proxyUrl && !/\/attachments\//.test(media.proxyUrl) ? media.proxyUrl : undefined } : undefined;
    };
    const hideEmbed = (embed: ChatEmbed): ChatEmbed => ({
        ...embed,
        url: safeUrl(embed.url),
        title: optional(embed.title),
        description: optional(embed.description),
        provider: optional(embed.provider),
        author: optional(embed.author),
        footer: optional(embed.footer),
        fields: embed.fields.map(field => ({ name: scrub(field.name), value: scrub(field.value) })),
        image: hideMedia(embed.image),
        thumbnail: hideMedia(embed.thumbnail),
        video: hideMedia(embed.video)
    });
    const hideBody = (body: ChatBody): ChatBody => ({
        content: scrub(body.content),
        attachments: body.attachments.map(hideFile),
        embeds: body.embeds.map(hideEmbed),
        stickers: body.stickers.map(sticker => ({ ...sticker, name: scrub(sticker.name) }))
    });

    const known = new Set(messages.map(message => message.id));
    return message => {
        const { reply, forward, poll } = message;
        mentioned = { users: {}, channels: {}, roles: {} };
        return {
            ...message,
            ...hideBody(message),
            id: String(messageNumber(message.id)),
            content: message.type === CHANNEL_RENAMED ? "" : scrub(message.content),
            channelId: "",
            guildId: undefined,
            system: message.system && (message.type === CHANNEL_RENAMED ? t("sysChannelName", { name: label(message.author.id) }) : scrub(message.system, replaceAny)),
            author: hideAuthor(message.author),
            reactions: message.reactions.map(reaction => ({ ...reaction, emoji: reaction.emojiId ? emojiName(reaction.emoji) : reaction.emoji })),
            reply: reply && {
                state: reply.state,
                hasMedia: reply.hasMedia,
                messageId: reply.messageId && known.has(reply.messageId) ? String(messageNumber(reply.messageId)) : undefined,
                author: reply.author && hideAuthor(reply.author),
                content: optional(reply.content)
            },
            forward: forward && { ...hideBody(forward), timestamp: forward.timestamp },
            poll: poll && { ...poll, question: scrub(poll.question), answers: poll.answers.map(answer => ({ ...answer, text: scrub(answer.text) })) },
            names: mentioned
        };
    };
}

export function anonymizeMessages(input: ChatMessage[], words: string[] = [], people: KnownPerson[] = []): ChatMessage[] {
    const messages = sortById(input);
    return messages.map(createAnonymizer(messages, words, people));
}

export async function anonymizeInSteps(input: ChatMessage[], words: string[], people: KnownPerson[], tick: () => Promise<void> | void): Promise<ChatMessage[]> {
    const messages = sortById(input);
    const hide = createAnonymizer(messages, words, people);
    const hidden: ChatMessage[] = [];
    for (const message of messages) {
        hidden.push(hide(message));
        await tick();
    }
    return hidden;
}

export function replaceFileUrls(messages: ChatMessage[], replace: (url: string) => string): ChatMessage[] {
    const update = <T extends ChatBody>(body: T): T => ({ ...body, attachments: body.attachments.map(file => ({ ...file, url: replace(file.url) })) });
    return messages.map(message => ({ ...update(message), forward: message.forward && update(message.forward) }));
}

export function splitWords(value: string): string[] {
    return value.split(",").map(word => word.trim()).filter(Boolean);
}
