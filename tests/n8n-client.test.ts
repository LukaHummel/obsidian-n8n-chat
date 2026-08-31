import { describe, expect, it, vi } from 'vitest';

import { N8nClient } from '../src/n8n-client';

describe('n8n client', () => {
	it('sends the documented authenticated request contract', async () => {
		let capturedRequest: RequestInit | undefined;
		const fetchMock = async (_input: RequestInfo | URL, request?: RequestInit): Promise<Response> => {
			capturedRequest = request;
			return new Response(JSON.stringify({ output: 'ok' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' },
			});
		};
		const client = new N8nClient(fetchMock);
		const controller = new AbortController();
		const result = await client.send(
			{
				settings: {
					webhookUrl: 'https://n8n.example.com/webhook/1/chat',
					username: 'luka',
					password: 'secret',
					enableStreaming: false,
				},
				sessionId: 'session-id',
				message: 'hello',
				metadata: {
					source: 'obsidian',
					vault: 'Vault',
					activeFilePath: 'Note.md',
					selection: 'selected',
					selectionTruncated: false,
					platform: 'desktop',
					pluginVersion: '0.1.0',
				},
				signal: controller.signal,
			},
			{ onFrame: vi.fn() },
		);

		expect(result.responseText).toBe('ok');
		expect(capturedRequest?.headers).toMatchObject({
			Authorization: 'Basic bHVrYTpzZWNyZXQ=',
			Accept: 'text/plain',
			'Content-Type': 'application/json',
		});
		const requestBody = capturedRequest?.body;
		expect(typeof requestBody).toBe('string');
		expect(JSON.parse(typeof requestBody === 'string' ? requestBody : '')).toMatchObject({
			action: 'sendMessage',
			chatInput: 'hello',
			sessionId: 'session-id',
			metadata: { activeFilePath: 'Note.md', selection: 'selected' },
		});
	});

	it('surfaces authentication failures without exposing the response body', async () => {
		const fetchMock: typeof fetch = async () =>
			new Response('internal secret detail', { status: 401 });
		const client = new N8nClient(fetchMock);
		await expect(
			client.send(
				{
					settings: {
						webhookUrl: 'https://n8n.example.com/chat',
						username: 'bad',
						password: 'bad',
						enableStreaming: false,
					},
					sessionId: 'session',
					message: 'hello',
					metadata: {
						source: 'obsidian',
						vault: 'Vault',
						activeFilePath: null,
						selection: '',
						selectionTruncated: false,
						platform: 'desktop',
						pluginVersion: '0.1.0',
					},
					signal: new AbortController().signal,
				},
				{ onFrame: vi.fn() },
			),
		).rejects.toThrow('rejected the Basic Auth credentials');
	});
});
