import { describe, expect, it, vi } from 'vitest';

import { ChatController } from '../src/chat-controller';
import { ConversationStore, createEmptyConversation } from '../src/conversation-store';
import type { ChatTransport, SendChatRequest, SendChatResult } from '../src/n8n-client';

const settings = {
	webhookUrl: 'https://n8n.example.com/webhook/1/chat',
	username: 'luka',
	password: 'secret',
	enableStreaming: true,
};

const metadata = {
	source: 'obsidian' as const,
	vault: 'Vault',
	activeFilePath: 'Note.md',
	selection: 'selected',
	selectionTruncated: false,
	platform: 'desktop' as const,
	pluginVersion: '0.1.0',
};

describe('chat controller', () => {
	it('streams multiple chunks into one assistant message', async () => {
		const transport: ChatTransport = {
			async send(_request, handlers) {
				handlers.onFrame({ type: 'begin', metadata: { nodeId: 'agent', runIndex: 0 } });
				handlers.onFrame({ type: 'item', content: 'Hello ', metadata: { nodeId: 'agent', runIndex: 0 } });
				handlers.onFrame({ type: 'item', content: 'world', metadata: { nodeId: 'agent', runIndex: 0 } });
				handlers.onFrame({ type: 'end', metadata: { nodeId: 'agent', runIndex: 0 } });
				return { responseText: '', receivedFrames: true };
			},
		};
		const store = new ConversationStore(createEmptyConversation());
		const persist = vi.fn();
		const controller = new ChatController(store, transport, () => settings, () => metadata, persist);

		await controller.send('Hi');
		expect(store.snapshot.messages.map(({ role, content, status }) => ({ role, content, status }))).toEqual([
			{ role: 'user', content: 'Hi', status: 'complete' },
			{ role: 'assistant', content: 'Hello world', status: 'complete' },
		]);
		expect(persist).toHaveBeenCalled();
	});

	it('prevents concurrent sends', async () => {
		let resolve!: (result: SendChatResult) => void;
		const send = vi.fn(() => new Promise<SendChatResult>((done) => {
			resolve = done;
		}));
		const transport: ChatTransport = {
			send,
		};
		const store = new ConversationStore(createEmptyConversation());
		const controller = new ChatController(store, transport, () => settings, () => metadata, vi.fn());
		const first = controller.send('first');
		await controller.send('second');
		expect(send).toHaveBeenCalledTimes(1);
		resolve({ responseText: 'done', receivedFrames: false });
		await first;
	});

	it('aborts an active response and offers retry', async () => {
		let capturedRequest: SendChatRequest | null = null;
		const transport: ChatTransport = {
			send: (request) => {
				capturedRequest = request;
				return new Promise((_resolve, reject) => {
					request.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
				});
			},
		};
		const store = new ConversationStore(createEmptyConversation());
		const controller = new ChatController(store, transport, () => settings, () => metadata, vi.fn());
		const pending = controller.send('stop me');
		expect(capturedRequest).not.toBeNull();
		controller.stop();
		await pending;
		const last = store.snapshot.messages.at(-1);
		expect(last).toMatchObject({ status: 'interrupted', retryText: 'stop me' });
		expect(controller.isBusy).toBe(false);
	});
});
