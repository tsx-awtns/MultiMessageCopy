// Nexus Realm
// File: types.ts
// Purpose: The single message model shared by copying and exporting.

export interface ChatAuthor {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
    bot: boolean;
}

export interface ChatAttachment {
    id: string;
    filename: string;
    url: string;
    size: number;
    contentType?: string;
    width?: number;
    height?: number;
    duration?: number;
    description?: string;
    spoiler: boolean;
}

export interface ChatEmbedMedia {
    url: string;
    proxyUrl?: string;
    width?: number;
    height?: number;
}

export interface ChatEmbed {
    type: string;
    url?: string;
    title?: string;
    description?: string;
    color?: string;
    provider?: string;
    author?: string;
    footer?: string;
    timestamp?: string;
    fields: { name: string; value: string; }[];
    image?: ChatEmbedMedia;
    thumbnail?: ChatEmbedMedia;
    video?: ChatEmbedMedia;
}

export interface ChatSticker {
    id: string;
    name: string;
    url?: string;
}

export interface ChatReaction {
    emoji: string;
    emojiId?: string;
    animated: boolean;
    count: number;
    me: boolean;
}

export interface ChatReply {
    messageId?: string;
    channelId?: string;
    state: "loaded" | "deleted" | "unknown";
    author?: ChatAuthor;
    content?: string;
    hasMedia: boolean;
}

export interface ChatBody {
    content: string;
    attachments: ChatAttachment[];
    embeds: ChatEmbed[];
    stickers: ChatSticker[];
}

export interface ChatForward extends ChatBody {
    messageId?: string;
    channelId?: string;
    guildId?: string;
    source?: string;
    timestamp?: string;
}

export interface ChatPoll {
    question: string;
    multiselect: boolean;
    expiry?: string;
    finalized: boolean;
    answers: { text: string; votes?: number; }[];
}

export interface MentionNames {
    users: Record<string, string>;
    channels: Record<string, string>;
    roles: Record<string, string>;
}

export interface ChatMessage extends ChatBody {
    id: string;
    channelId: string;
    guildId?: string;
    type: number;
    system?: string;
    author: ChatAuthor;
    timestamp: string;
    editedTimestamp?: string;
    pinned: boolean;
    reactions: ChatReaction[];
    reply?: ChatReply;
    forward?: ChatForward;
    poll?: ChatPoll;
    names: MentionNames;
}

export interface ChannelInfo {
    id: string;
    name: string;
    type: number;
    guildId?: string;
    guildName?: string;
    recipientNames: string[];
}

export interface KnownPerson {
    id: string;
    names: string[];
}

export interface ChatParticipant extends ChatAuthor {
    messageCount: number;
}

export interface ChatDocument {
    exportVersion: 2;
    exportedAt: string;
    source: "history" | "selection";
    complete: boolean;
    anonymous?: boolean;
    note?: string;
    channel: ChannelInfo;
    currentUserId?: string;
    range: { from?: string; to?: string; limit?: number; };
    messageCount: number;
    participants: ChatParticipant[];
    messages: ChatMessage[];
}

export interface NameResolver {
    user(id: string): string | undefined;
    channel(id: string): string | undefined;
    role(id: string, guildId?: string): string | undefined;
    message(channelId: string, messageId: string): any;
}
