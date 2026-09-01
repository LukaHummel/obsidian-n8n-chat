import { describe, expect, it } from 'vitest';

import { encodeBasicAuth } from '../src/auth';
import {
	getLegacyPassword,
	isLocalOrPrivateHostname,
	mergeSettings,
	validateSettings,
} from '../src/settings';

describe('settings', () => {
	it('accepts trusted HTTPS configuration', () => {
		expect(
			validateSettings({
				webhookUrl: 'https://n8n.example.com/webhook/123/chat',
				username: 'luka',
				password: 'secret',
				enableStreaming: true,
			}),
		).toBeNull();
	});

	it('allows HTTP only on local and private hosts', () => {
		for (const hostname of ['localhost', '127.0.0.1', '10.0.0.2', '172.16.2.4', '192.168.1.5', 'vault.local']) {
			expect(isLocalOrPrivateHostname(hostname)).toBe(true);
		}
		expect(isLocalOrPrivateHostname('n8n.example.com')).toBe(false);
		expect(isLocalOrPrivateHostname('10.0.0.2evil')).toBe(false);
		expect(
			validateSettings({
				webhookUrl: 'http://n8n.example.com/chat',
				username: 'user',
				password: 'pass',
				enableStreaming: true,
			}),
		).toContain('HTTPS');
	});

	it('rejects credentials embedded in the webhook URL', () => {
		expect(
			validateSettings({
				webhookUrl: 'https://user:pass@n8n.example.com/chat',
				username: 'user',
				password: 'pass',
				enableStreaming: true,
			}),
		).toContain('credentials out of the webhook URL');
	});

	it('migrates incomplete settings safely', () => {
		expect(mergeSettings({ webhookUrl: 'https://example.com/chat' })).toEqual({
			webhookUrl: 'https://example.com/chat',
			username: '',
			passwordSecretId: '',
			enableStreaming: true,
		});
	});

	it('extracts a legacy password without retaining it in merged settings', () => {
		const legacy = { webhookUrl: 'https://example.com/chat', password: 'old-secret' };
		expect(getLegacyPassword(legacy)).toBe('old-secret');
		expect(mergeSettings(legacy)).not.toHaveProperty('password');
	});

	it('encodes UTF-8 Basic Auth credentials', () => {
		expect(encodeBasicAuth('lüka', 'päss')).toBe('Basic bMO8a2E6cMOkc3M=');
	});
});
