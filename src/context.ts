import { App, MarkdownView, Platform } from 'obsidian';

import { buildMessageMetadata } from './metadata';
import type { ObsidianMessageMetadata } from './types';

function getPlatform(): ObsidianMessageMetadata['platform'] {
	if (Platform.isIosApp) return 'ios';
	if (Platform.isAndroidApp) return 'android';
	if (Platform.isDesktopApp) return 'desktop';
	return 'mobile';
}

export class ObsidianContextProvider {
	private lastMarkdownView: MarkdownView | null = null;

	constructor(
		private readonly app: App,
		private readonly pluginVersion: string,
	) {}

	captureActiveView(): void {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (view) this.lastMarkdownView = view;
	}

	getMetadata(): ObsidianMessageMetadata {
		this.captureActiveView();
		const view = this.lastMarkdownView;
		let selection = '';
		try {
			selection = view?.editor.getSelection() ?? '';
		} catch {
			selection = '';
		}

		return buildMessageMetadata(
			{
				vault: this.app.vault.getName(),
				activeFilePath: view?.file?.path ?? this.app.workspace.getActiveFile()?.path ?? null,
				selection,
				platform: getPlatform(),
			},
			this.pluginVersion,
		);
	}

	getLabel(): string {
		const metadata = this.getMetadata();
		if (!metadata.activeFilePath) return 'No active note';
		if (!metadata.selection) return metadata.activeFilePath;
		return `${metadata.activeFilePath} · ${metadata.selection.length.toLocaleString()} selected characters`;
	}
}
