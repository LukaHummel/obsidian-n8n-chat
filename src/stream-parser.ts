import type { NonStreamingResponse, StreamFrame } from './types';

export type ParsedStreamEvent =
	| { kind: 'frame'; frame: StreamFrame }
	| { kind: 'response'; response: NonStreamingResponse };

const PROXY_ERROR_MESSAGE =
	'A proxy timeout occurred while waiting for n8n. The workflow may still be running.';

function isStreamFrame(value: unknown): value is StreamFrame {
	if (!value || typeof value !== 'object') return false;
	const type = (value as { type?: unknown }).type;
	return type === 'begin' || type === 'item' || type === 'end' || type === 'error';
}

function isHtml(value: string): boolean {
	const normalized = value.toLowerCase();
	return normalized.includes('<!doctype') || normalized.includes('<html');
}

export class ResponseStreamParser {
	private readonly decoder = new TextDecoder();
	private buffer = '';
	private insideHtmlError = false;
	private htmlErrorEmitted = false;

	push(chunk: Uint8Array): ParsedStreamEvent[] {
		this.buffer += this.decoder.decode(chunk, { stream: true });
		return this.drainCompleteLines();
	}

	finish(): ParsedStreamEvent[] {
		this.buffer += this.decoder.decode();
		const events = this.drainCompleteLines();
		if (this.buffer.trim()) {
			events.push(...this.parseLine(this.buffer));
		}
		this.buffer = '';
		return events;
	}

	private drainCompleteLines(): ParsedStreamEvent[] {
		const lines = this.buffer.split('\n');
		this.buffer = lines.pop() ?? '';
		const events: ParsedStreamEvent[] = [];
		for (const line of lines) {
			if (line.trim()) events.push(...this.parseLine(line));
		}
		return events;
	}

	private parseLine(line: string): ParsedStreamEvent[] {
		try {
			const parsed: unknown = JSON.parse(line);
			this.insideHtmlError = false;
			if (isStreamFrame(parsed)) return [{ kind: 'frame', frame: parsed }];
			if (parsed && typeof parsed === 'object') {
				return [{ kind: 'response', response: parsed as NonStreamingResponse }];
			}
			const content =
				typeof parsed === 'string' || typeof parsed === 'number' || typeof parsed === 'boolean'
					? String(parsed)
					: '';
			return [{ kind: 'frame', frame: { type: 'item', content } }];
		} catch {
			if (isHtml(line)) this.insideHtmlError = true;
			if (this.insideHtmlError) {
				if (this.htmlErrorEmitted) return [];
				this.htmlErrorEmitted = true;
				return [{ kind: 'frame', frame: { type: 'error', content: PROXY_ERROR_MESSAGE } }];
			}
			return [{ kind: 'frame', frame: { type: 'item', content: line } }];
		}
	}
}

export function extractResponseText(response: NonStreamingResponse): string {
	const value = response.output ?? response.text ?? response.message;
	if (typeof value === 'string') return value;
	if (value && typeof value === 'object' && typeof value.text === 'string') return value.text;
	if (Object.keys(response).length === 0) return '';
	return JSON.stringify(response, null, 2);
}

export function parseNonStreamingBody(body: string): string {
	if (!body.trim()) return '';
	try {
		const parsed: unknown = JSON.parse(body);
		if (parsed && typeof parsed === 'object') {
			return extractResponseText(parsed as NonStreamingResponse);
		}
		if (typeof parsed === 'string' || typeof parsed === 'number' || typeof parsed === 'boolean') {
			return String(parsed);
		}
		return '';
	} catch {
		return body;
	}
}
