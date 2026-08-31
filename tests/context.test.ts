import { describe, expect, it } from 'vitest';

import { buildMessageMetadata, MAX_SELECTION_LENGTH } from '../src/metadata';

describe('message context', () => {
	it('serializes vault, file, selection, platform, and version', () => {
		expect(
			buildMessageMetadata(
				{
					vault: 'Work',
					activeFilePath: 'Projects/Test.md',
					selection: 'hello',
					platform: 'desktop',
				},
				'0.1.0',
			),
		).toEqual({
			source: 'obsidian',
			vault: 'Work',
			activeFilePath: 'Projects/Test.md',
			selection: 'hello',
			selectionTruncated: false,
			platform: 'desktop',
			pluginVersion: '0.1.0',
		});
	});

	it('caps selected text and reports truncation', () => {
		const metadata = buildMessageMetadata(
			{
				vault: 'Work',
				activeFilePath: null,
				selection: 'x'.repeat(MAX_SELECTION_LENGTH + 10),
				platform: 'ios',
			},
			'0.1.0',
		);
		expect(metadata.selection).toHaveLength(MAX_SELECTION_LENGTH);
		expect(metadata.selectionTruncated).toBe(true);
	});
});
