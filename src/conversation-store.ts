import type { ChatMessage, ConversationState } from './types';

function createId(): string {
	return crypto.randomUUID();
}

export function createEmptyConversation(): ConversationState {
	return {
		sessionId: createId(),
		messages: [],
	};
}

function isMessage(value: unknown): value is ChatMessage {
	if (!value || typeof value !== 'object') return false;
	const message = value as Partial<ChatMessage>;
	return (
		typeof message.id === 'string' &&
		(message.role === 'user' || message.role === 'assistant') &&
		typeof message.content === 'string' &&
		typeof message.createdAt === 'number' &&
		['complete', 'streaming', 'error', 'interrupted'].includes(message.status ?? '')
	);
}

export function normalizeConversation(value: unknown): ConversationState {
	if (!value || typeof value !== 'object') return createEmptyConversation();
	const candidate = value as Partial<ConversationState>;
	const messages = Array.isArray(candidate.messages)
		? candidate.messages.filter(isMessage).map((message) => ({
				...message,
				status: message.status === 'streaming' ? ('interrupted' as const) : message.status,
			}))
		: [];

	return {
		sessionId: typeof candidate.sessionId === 'string' && candidate.sessionId
			? candidate.sessionId
			: createId(),
		messages,
	};
}

export class ConversationStore {
	private state: ConversationState;
	private readonly listeners = new Set<() => void>();

	constructor(initialState: ConversationState) {
		this.state = initialState;
	}

	get snapshot(): ConversationState {
		return this.state;
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	newConversation(): void {
		this.state = createEmptyConversation();
		this.emit();
	}

	addMessage(message: Omit<ChatMessage, 'id' | 'createdAt'>): ChatMessage {
		const created: ChatMessage = {
			...message,
			id: createId(),
			createdAt: Date.now(),
		};
		this.state.messages.push(created);
		this.emit();
		return created;
	}

	updateMessage(id: string, update: Partial<Omit<ChatMessage, 'id' | 'role' | 'createdAt'>>): void {
		const message = this.state.messages.find((item) => item.id === id);
		if (!message) return;
		Object.assign(message, update);
		this.emit();
	}

	markStreamingInterrupted(retryText: string): void {
		let changed = false;
		for (const message of this.state.messages) {
			if (message.status === 'streaming') {
				message.status = 'interrupted';
				message.retryText = retryText;
				changed = true;
			}
		}
		if (changed) this.emit();
	}

	private emit(): void {
		for (const listener of this.listeners) listener();
	}
}
