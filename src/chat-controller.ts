import type { ChatTransport } from './n8n-client';
import { validateSettings } from './settings';
import type {
	N8nConnectionSettings,
	ObsidianMessageMetadata,
	StreamFrame,
} from './types';
import { ConversationStore } from './conversation-store';

type Listener = () => void;

function frameBaseKey(frame: StreamFrame): string {
	return `${frame.metadata?.nodeId ?? 'unknown'}:${frame.metadata?.runIndex ?? 0}`;
}

function isAbortError(error: unknown): boolean {
	return error instanceof DOMException
		? error.name === 'AbortError'
		: error instanceof Error && error.name === 'AbortError';
}

export class ChatController {
	private readonly listeners = new Set<Listener>();
	private abortController: AbortController | null = null;
	private operation = 0;
	private busy = false;

	constructor(
		readonly store: ConversationStore,
		private readonly transport: ChatTransport,
		private readonly getSettings: () => N8nConnectionSettings,
		private readonly getMetadata: () => ObsidianMessageMetadata,
		private readonly requestPersist: () => void,
	) {
		this.store.subscribe(() => {
			this.requestPersist();
			this.emit();
		});
	}

	get isBusy(): boolean {
		return this.busy;
	}

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	async send(rawMessage: string): Promise<void> {
		const message = rawMessage.trim();
		if (!message || this.busy) return;

		const settings = this.getSettings();
		const settingsError = validateSettings(settings);
		if (settingsError) {
			this.store.addMessage({
				role: 'assistant',
				content: settingsError,
				status: 'error',
				retryText: message,
			});
			return;
		}

		const operation = ++this.operation;
		const abortController = new AbortController();
		this.abortController = abortController;
		this.busy = true;
		this.emit();
		this.store.addMessage({ role: 'user', content: message, status: 'complete' });

		const segmentCounts = new Map<string, number>();
		const activeSegments = new Map<string, string>();
		const messageIds = new Map<string, string>();
		let receivedContent = false;
		let sawFrameError = false;

		const createSegmentKey = (frame: StreamFrame): string => {
			const base = frameBaseKey(frame);
			if (frame.type === 'begin') {
				const segment = segmentCounts.get(base) ?? 0;
				segmentCounts.set(base, segment + 1);
				const key = `${base}:${segment}`;
				activeSegments.set(base, key);
				return key;
			}
			return activeSegments.get(base) ?? `${base}:0`;
		};

		const ensureAssistant = (key: string) => {
			const existingId = messageIds.get(key);
			if (existingId) return existingId;
			const created = this.store.addMessage({
				role: 'assistant',
				content: '',
				status: 'streaming',
				retryText: message,
			});
			messageIds.set(key, created.id);
			return created.id;
		};

		const onFrame = (frame: StreamFrame): void => {
			if (operation !== this.operation) return;
			const key = createSegmentKey(frame);
			if (frame.type === 'begin') return;

			if (frame.type === 'item') {
				if (!frame.content) return;
				receivedContent = true;
				const id = ensureAssistant(key);
				const current = this.store.snapshot.messages.find((item) => item.id === id);
				this.store.updateMessage(id, {
					content: `${current?.content ?? ''}${frame.content}`,
					status: 'streaming',
				});
				return;
			}

			if (frame.type === 'error') {
				sawFrameError = true;
				receivedContent = true;
				const id = ensureAssistant(key);
				this.store.updateMessage(id, {
					content: frame.content || 'n8n returned an unknown streaming error.',
					status: 'error',
					retryText: message,
				});
				return;
			}

			const id = messageIds.get(key);
			if (id) this.store.updateMessage(id, { status: 'complete', retryText: undefined });
			activeSegments.delete(frameBaseKey(frame));
		};

		try {
			const result = await this.transport.send(
				{
					settings,
					sessionId: this.store.snapshot.sessionId,
					message,
					metadata: this.getMetadata(),
					signal: abortController.signal,
				},
				{ onFrame },
			);

			if (operation !== this.operation) return;
			if (result.responseText) {
				receivedContent = true;
				this.store.addMessage({
					role: 'assistant',
					content: result.responseText,
					status: 'complete',
				});
			}

			for (const id of messageIds.values()) {
				const current = this.store.snapshot.messages.find((item) => item.id === id);
				if (current?.status === 'streaming') {
					this.store.updateMessage(id, { status: 'complete', retryText: undefined });
				}
			}

			if (!receivedContent && !sawFrameError) {
				this.store.addMessage({
					role: 'assistant',
					content:
						'No response was received. Check that streaming is enabled consistently on the Chat Trigger and agent.',
					status: 'error',
					retryText: message,
				});
			}
		} catch (error) {
			if (operation !== this.operation) return;
			if (isAbortError(error)) {
				this.store.markStreamingInterrupted(message);
				if (messageIds.size === 0) {
					this.store.addMessage({
						role: 'assistant',
						content: 'Response stopped.',
						status: 'interrupted',
						retryText: message,
					});
				}
			} else {
				this.store.markStreamingInterrupted(message);
				this.store.addMessage({
					role: 'assistant',
					content: error instanceof Error ? error.message : 'Failed to receive a response from n8n.',
					status: 'error',
					retryText: message,
				});
			}
		} finally {
			if (operation === this.operation) {
				this.busy = false;
				this.abortController = null;
				this.emit();
			}
		}
	}

	stop(): void {
		this.abortController?.abort();
	}

	retry(message: string): Promise<void> {
		return this.send(message);
	}

	newConversation(): void {
		this.operation += 1;
		this.abortController?.abort();
		this.abortController = null;
		this.busy = false;
		this.store.newConversation();
		this.emit();
	}

	destroy(): void {
		this.operation += 1;
		this.abortController?.abort();
		this.abortController = null;
		this.busy = false;
		this.listeners.clear();
	}

	private emit(): void {
		for (const listener of this.listeners) listener();
	}
}
