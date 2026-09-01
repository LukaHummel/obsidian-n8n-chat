import type { N8nAgentChatSettings, N8nConnectionSettings } from './types';

export const DEFAULT_SETTINGS: N8nAgentChatSettings = {
	webhookUrl: '',
	username: '',
	passwordSecretId: '',
	enableStreaming: true,
};

export const LEGACY_PASSWORD_SECRET_ID = 'n8n-agent-chat-basic-auth-password';

function isPrivateIpv4(hostname: string): boolean {
	const rawParts = hostname.split('.');
	if (rawParts.some((part) => !/^\d+$/.test(part))) return false;
	const parts = rawParts.map((part) => Number.parseInt(part, 10));
	if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
		return false;
	}

	const [first, second] = parts;
	return (
		first === 10 ||
		(first === 172 && second !== undefined && second >= 16 && second <= 31) ||
		(first === 192 && second === 168) ||
		(first === 127) ||
		(first === 100 && second !== undefined && second >= 64 && second <= 127)
	);
}

export function isLocalOrPrivateHostname(hostname: string): boolean {
	const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
	return (
		normalized === 'localhost' ||
		normalized === '::1' ||
		normalized.endsWith('.localhost') ||
		normalized.endsWith('.local') ||
		isPrivateIpv4(normalized)
	);
}

export function validateSettings(settings: N8nConnectionSettings): string | null {
	if (!settings.webhookUrl.trim()) {
		return 'Configure the n8n Chat Trigger webhook URL in plugin settings.';
	}

	let url: URL;
	try {
		url = new URL(settings.webhookUrl.trim());
	} catch {
		return 'The n8n webhook URL is not valid.';
	}

	if (url.protocol !== 'https:' && url.protocol !== 'http:') {
		return 'The n8n webhook URL must use HTTPS or HTTP.';
	}
	if (url.username || url.password) {
		return 'Keep credentials out of the webhook URL and use the Basic Auth settings instead.';
	}

	if (url.protocol === 'http:' && !isLocalOrPrivateHostname(url.hostname)) {
		return 'Public n8n endpoints must use HTTPS to protect chat credentials.';
	}

	if (!settings.username || !settings.password) {
		return 'Configure both the Basic Auth username and password.';
	}

	return null;
}

export function mergeSettings(value: unknown): N8nAgentChatSettings {
	if (!value || typeof value !== 'object') {
		return { ...DEFAULT_SETTINGS };
	}

	const candidate = value as Partial<N8nAgentChatSettings>;
	return {
		webhookUrl: typeof candidate.webhookUrl === 'string' ? candidate.webhookUrl : '',
		username: typeof candidate.username === 'string' ? candidate.username : '',
		passwordSecretId:
			typeof candidate.passwordSecretId === 'string' ? candidate.passwordSecretId : '',
		enableStreaming:
			typeof candidate.enableStreaming === 'boolean' ? candidate.enableStreaming : true,
	};
}

export function getLegacyPassword(value: unknown): string {
	if (!value || typeof value !== 'object') return '';
	const password = (value as { password?: unknown }).password;
	return typeof password === 'string' ? password : '';
}
