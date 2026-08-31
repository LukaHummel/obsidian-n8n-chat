import type { ObsidianMessageMetadata } from './types';

export const MAX_SELECTION_LENGTH = 20_000;

export interface ContextValues {
	vault: string;
	activeFilePath: string | null;
	selection: string;
	platform: ObsidianMessageMetadata['platform'];
}

export function buildMessageMetadata(
	values: ContextValues,
	pluginVersion: string,
): ObsidianMessageMetadata {
	const selectionTruncated = values.selection.length > MAX_SELECTION_LENGTH;
	return {
		source: 'obsidian',
		vault: values.vault,
		activeFilePath: values.activeFilePath,
		selection: values.selection.slice(0, MAX_SELECTION_LENGTH),
		selectionTruncated,
		platform: values.platform,
		pluginVersion,
	};
}
