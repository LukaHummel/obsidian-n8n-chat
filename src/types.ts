export type ChatRole = 'user' | 'assistant';
export type ChatMessageStatus = 'complete' | 'streaming' | 'error' | 'interrupted';

export interface ChatMessage {
	id: string;
	role: ChatRole;
	content: string;
	createdAt: number;
	status: ChatMessageStatus;
	retryText?: string;
}

export interface ConversationState {
	sessionId: string;
	messages: ChatMessage[];
}

export interface N8nAgentChatSettings {
	webhookUrl: string;
	username: string;
	passwordSecretId: string;
	enableStreaming: boolean;
}

export interface N8nConnectionSettings {
	webhookUrl: string;
	username: string;
	password: string;
	enableStreaming: boolean;
}

export interface PersistedPluginData {
	settings: N8nAgentChatSettings;
	conversation: ConversationState;
}

export interface ObsidianMessageMetadata {
	source: 'obsidian';
	vault: string;
	activeFilePath: string | null;
	selection: string;
	selectionTruncated: boolean;
	platform: 'desktop' | 'ios' | 'android' | 'mobile';
	pluginVersion: string;
}

export interface StreamMetadata {
	nodeId?: string;
	nodeName?: string;
	timestamp?: number;
	runIndex?: number;
	itemIndex?: number;
}

export type StreamFrameType = 'begin' | 'item' | 'end' | 'error';

export interface StreamFrame {
	type: StreamFrameType;
	content?: string;
	metadata?: StreamMetadata;
}

export interface NonStreamingResponse {
	output?: string;
	text?: string;
	message?: string | { type?: string; text?: string };
	[key: string]: unknown;
}
