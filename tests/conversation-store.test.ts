import { describe, expect, it } from 'vitest';

import {
	ConversationStore,
	createEmptyConversation,
	normalizeConversation,
} from '../src/conversation-store';

describe('conversation persistence', () => {
	it('marks an in-flight persisted response as interrupted', () => {
		const normalized = normalizeConversation({
			sessionId: 'session',
			messages: [
				{
					id: 'message',
					role: 'assistant',
					content: 'partial',
					createdAt: 1,
					status: 'streaming',
				},
			],
		});
		expect(normalized.messages[0]?.status).toBe('interrupted');
	});

	it('starts a new session and clears messages', () => {
		const state = createEmptyConversation();
		const store = new ConversationStore(state);
		store.addMessage({ role: 'user', content: 'hello', status: 'complete' });
		const oldSession = store.snapshot.sessionId;
		store.newConversation();
		expect(store.snapshot.sessionId).not.toBe(oldSession);
		expect(store.snapshot.messages).toEqual([]);
	});

	it('notifies persistence subscribers when state changes', () => {
		const store = new ConversationStore(createEmptyConversation());
		let changes = 0;
		store.subscribe(() => changes++);
		const message = store.addMessage({ role: 'assistant', content: '', status: 'streaming' });
		store.updateMessage(message.id, { content: 'done', status: 'complete' });
		expect(changes).toBe(2);
	});
});
