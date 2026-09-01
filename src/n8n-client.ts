import { encodeBasicAuth } from './auth';
import {
	extractResponseText,
	parseNonStreamingBody,
	ResponseStreamParser,
	type ParsedStreamEvent,
} from './stream-parser';
import type {
	N8nConnectionSettings,
	ObsidianMessageMetadata,
	StreamFrame,
} from './types';

export interface SendChatRequest {
	settings: N8nConnectionSettings;
	sessionId: string;
	message: string;
	metadata: ObsidianMessageMetadata;
	signal: AbortSignal;
}

export interface SendChatHandlers {
	onFrame: (frame: StreamFrame) => void;
}

export interface SendChatResult {
	responseText: string;
	receivedFrames: boolean;
}

export interface ChatTransport {
	send(request: SendChatRequest, handlers: SendChatHandlers): Promise<SendChatResult>;
}

export class N8nHttpError extends Error {
	constructor(
		message: string,
		readonly status?: number,
	) {
		super(message);
		this.name = 'N8nHttpError';
	}
}

function describeHttpError(status: number, body: string): string {
	if (status === 401 || status === 403) {
		return 'n8n rejected the Basic Auth credentials.';
	}
	const detail = body.trim().replace(/\s+/g, ' ').slice(0, 300);
	return detail ? `n8n returned HTTP ${status}: ${detail}` : `n8n returned HTTP ${status}.`;
}

export class N8nClient implements ChatTransport {
	// Obsidian requestUrl buffers the full body, so browser fetch is required for incremental chat streaming.
	constructor(private readonly fetchImplementation: typeof fetch = window.fetch.bind(window)) {}

	async send(request: SendChatRequest, handlers: SendChatHandlers): Promise<SendChatResult> {
		const response = await this.fetchImplementation(request.settings.webhookUrl.trim(), {
			method: 'POST',
			headers: {
				Authorization: encodeBasicAuth(request.settings.username, request.settings.password),
				'Content-Type': 'application/json',
				Accept: 'text/plain',
			},
			body: JSON.stringify({
				action: 'sendMessage',
				chatInput: request.message,
				sessionId: request.sessionId,
				metadata: request.metadata,
			}),
			signal: request.signal,
			cache: 'no-cache',
			mode: 'cors',
		});

		if (!response.ok) {
			const body = await response.text();
			throw new N8nHttpError(describeHttpError(response.status, body), response.status);
		}

		if (!request.settings.enableStreaming) {
			return {
				responseText: parseNonStreamingBody(await response.text()),
				receivedFrames: false,
			};
		}

		if (!response.body) {
			return {
				responseText: parseNonStreamingBody(await response.text()),
				receivedFrames: false,
			};
		}

		return await this.consumeStream(response.body, handlers, request.signal);
	}

	private async consumeStream(
		body: ReadableStream<Uint8Array>,
		handlers: SendChatHandlers,
		signal: AbortSignal,
	): Promise<SendChatResult> {
		const reader = body.getReader();
		const parser = new ResponseStreamParser();
		let receivedFrames = false;
		let responseText = '';

		const processEvents = (events: ParsedStreamEvent[]): void => {
			for (const event of events) {
				if (event.kind === 'frame') {
					receivedFrames = true;
					handlers.onFrame(event.frame);
				} else {
					responseText = extractResponseText(event.response);
				}
			}
		};

		try {
			while (true) {
				if (signal.aborted) throw new DOMException('The request was aborted.', 'AbortError');
				const { done, value } = await reader.read();
				if (done) break;
				processEvents(parser.push(value));
			}
			processEvents(parser.finish());
		} finally {
			reader.releaseLock();
		}

		return { responseText, receivedFrames };
	}
}
