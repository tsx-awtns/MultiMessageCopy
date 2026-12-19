// Nexus Realm
// File: platform.ts
// Purpose: The only place that touches Discord internals, so a new client needs changes here alone.

import { ChannelStore, ClientThemesBackgroundStore, GuildMemberStore, GuildRoleStore, GuildStore, MessageStore, ReferencedMessageStore, RelationshipStore, RestAPI, SelectedChannelStore, UserStore } from "@webpack/common";

import { normalizeMessage } from "./core/normalize";
import type { ChannelInfo, ChatMessage, KnownPerson, NameResolver } from "./types";

const PRIVATE_CHANNEL_TYPES = new Set([1, 3]);

function attempt<T>(read: () => T): T | undefined {
    try {
        return read();
    } catch {
        return undefined;
    }
}

export const resolver: NameResolver = {
    user: id => attempt(() => {
        const user = UserStore.getUser(id) as any;
        return user?.globalName || user?.username || undefined;
    }),
    channel: id => attempt(() => ChannelStore.getChannel(id)?.name || undefined),
    role: (id, guildId) => attempt(() => guildId ? (GuildRoleStore as any).getRole(guildId, id)?.name : undefined),
    message: (channelId, messageId) => attempt(() =>
        MessageStore.getMessage(channelId, messageId) ?? (ReferencedMessageStore as any).getMessage(channelId, messageId)?.message
    )
};

export function isPrivateChannel(channel: any): boolean {
    return Boolean(channel) && PRIVATE_CHANNEL_TYPES.has(channel.type) && !channel.guild_id;
}

export function getChannel(channelId: string): any {
    return attempt(() => ChannelStore.getChannel(channelId));
}

export function getCurrentChannelId(): string | undefined {
    return attempt(() => SelectedChannelStore.getChannelId()) || undefined;
}

export function getCurrentUserId(): string | undefined {
    return attempt(() => UserStore.getCurrentUser()?.id);
}

export function getThemeGradient(): string | null {
    return attempt(() => ClientThemesBackgroundStore.getLinearGradient()) ?? null;
}

export function describeChannel(channelId: string): ChannelInfo {
    const channel = getChannel(channelId);
    const guildId = channel?.guild_id || undefined;
    const recipientNames = (Array.isArray(channel?.recipients) ? channel.recipients : [])
        .map((entry: any) => typeof entry === "string" ? resolver.user(entry) ?? entry : entry?.username)
        .filter(Boolean);
    return {
        id: channelId,
        name: channel?.name || recipientNames.join(", ") || channelId,
        type: Number(channel?.type ?? -1),
        guildId,
        guildName: guildId ? attempt(() => GuildStore.getGuild(guildId)?.name) : undefined,
        recipientNames
    };
}

export function toChatMessage(raw: any, channelId: string): ChatMessage {
    return normalizeMessage(raw, channelId, getChannel(channelId)?.guild_id || undefined, resolver);
}

export interface CachedMessages {
    messages: any[];
    atStart: boolean;
    atEnd: boolean;
}

export function getCachedMessages(channelId: string): CachedMessages {
    const cache = attempt(() => MessageStore.getMessages(channelId));
    const messages = (cache?._array ?? []).filter((message: any) => !message.state || message.state === "SENT");
    return {
        messages,
        atStart: cache ? !cache.hasMoreBefore : false,
        atEnd: cache ? !cache.hasMoreAfter : false
    };
}

export async function isChatEmpty(channelId: string): Promise<boolean> {
    return !getCachedMessages(channelId).messages.length && !(await requestMessages(channelId, { limit: 1 })).length;
}

export function getKnownPeople(channelId: string, messages: ChatMessage[]): KnownPerson[] {
    const channel = getChannel(channelId);
    const ids = new Set<string>(messages.flatMap(message => [message.author.id, ...Object.keys(message.names.users)]));
    for (const { author } of getCachedMessages(channelId).messages) if (author?.id) ids.add(author.id);
    for (const entry of Array.isArray(channel?.recipients) ? channel.recipients : []) ids.add(typeof entry === "string" ? entry : entry.id);
    const ownId = getCurrentUserId();
    if (ownId) ids.add(ownId);
    return [...ids].map(id => {
        const user = attempt(() => UserStore.getUser(id)) as any;
        const names = [
            user?.globalName,
            user?.username,
            attempt(() => RelationshipStore.getNickname(id)),
            channel?.guild_id && attempt(() => GuildMemberStore.getNick(channel.guild_id, id))
        ];
        return { id, names: names.filter(Boolean) };
    });
}

export async function requestMessages(channelId: string, query: Record<string, string | number>): Promise<any[]> {
    const response = await RestAPI.get({ url: `/channels/${channelId}/messages`, query } as any);
    if (!Array.isArray(response?.body)) throw new Error("Discord returned an unexpected response.");
    return response.body;
}

export function getMissingCapabilities(): string[] {
    const checks: [string, () => unknown][] = [
        ["message cache", () => MessageStore.getMessages],
        ["channel data", () => ChannelStore.getChannel],
        ["user data", () => UserStore.getUser],
        ["message history", () => RestAPI.get]
    ];
    return checks.filter(([, check]) => typeof attempt(check) !== "function").map(([label]) => label);
}
