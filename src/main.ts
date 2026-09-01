import { Notice, Plugin } from 'obsidian';

import { ChatController } from './chat-controller';
import { CHAT_VIEW_TYPE, N8nAgentChatView } from './chat-view';
import { ConversationStore, normalizeConversation } from './conversation-store';
import { ObsidianContextProvider } from './context';
import { N8nClient } from './n8n-client';
import {
	DEFAULT_SETTINGS,
	getLegacyPassword,
	LEGACY_PASSWORD_SECRET_ID,
	mergeSettings,
} from './settings';
import { N8nAgentChatSettingTab } from './settings-tab';
import type {
	ConversationState,
	N8nAgentChatSettings,
	N8nConnectionSettings,
	PersistedPluginData,
} from './types';

export default class N8nAgentChatPlugin extends Plugin {
	settings: N8nAgentChatSettings = { ...DEFAULT_SETTINGS };
	conversation!: ConversationState;
	controller!: ChatController;
	contextProvider!: ObsidianContextProvider;
	private saveTimer: number | null = null;

	async onload(): Promise<void> {
		await this.loadPluginData();
		this.contextProvider = new ObsidianContextProvider(this.app, this.manifest.version);
		this.contextProvider.captureActiveView();
		const store = new ConversationStore(this.conversation);
		this.controller = new ChatController(
			store,
			new N8nClient(),
			() => this.getConnectionSettings(),
			() => this.contextProvider.getMetadata(),
			() => this.scheduleSave(),
		);

		this.registerView(CHAT_VIEW_TYPE, (leaf) => new N8nAgentChatView(leaf, this));
		this.addRibbonIcon('bot-message-square', 'Open n8n Agent Chat', () => {
			void this.activateChatView();
		});
		this.addCommand({
			id: 'open-chat',
			name: 'Open chat',
			callback: () => void this.activateChatView(),
		});
		this.addCommand({
			id: 'start-new-chat',
			name: 'Start new chat',
			callback: () => {
				this.controller.newConversation();
				void this.activateChatView();
				new Notice('Started a new n8n chat session.');
			},
		});
		this.addSettingTab(new N8nAgentChatSettingTab(this));

		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () => {
				this.contextProvider.captureActiveView();
				this.refreshViewContext();
			}),
		);
		this.registerEvent(
			this.app.workspace.on('file-open', () => {
				this.contextProvider.captureActiveView();
				this.refreshViewContext();
			}),
		);
	}

	onunload(): void {
		this.controller?.destroy();
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = null;
		void this.saveImmediately();
	}

	async activateChatView(): Promise<void> {
		try {
			let leaf = this.app.workspace.getLeavesOfType(CHAT_VIEW_TYPE)[0];
			if (!leaf) {
				leaf = this.app.workspace.getRightLeaf(false) ?? this.app.workspace.getLeaf(true);
				await leaf.setViewState({ type: CHAT_VIEW_TYPE, active: true });
			}
			await this.app.workspace.revealLeaf(leaf);
		} catch (error) {
			console.error('Failed to open n8n Agent Chat', error);
			new Notice('Could not open n8n Agent Chat. Check the developer console for details.');
		}
	}

	scheduleSave(): void {
		if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			void this.saveImmediately();
		}, 250);
	}

	async saveImmediately(): Promise<void> {
		if (!this.controller) return;
		this.conversation = this.controller.store.snapshot;
		const data: PersistedPluginData = {
			settings: this.settings,
			conversation: this.conversation,
		};
		await this.saveData(data);
	}

	getConnectionSettings(): N8nConnectionSettings {
		return {
			webhookUrl: this.settings.webhookUrl,
			username: this.settings.username,
			password: this.settings.passwordSecretId
				? (this.app.secretStorage.getSecret(this.settings.passwordSecretId) ?? '')
				: '',
			enableStreaming: this.settings.enableStreaming,
		};
	}

	private async loadPluginData(): Promise<void> {
		const raw: unknown = await this.loadData();
		const data = raw && typeof raw === 'object' ? (raw as Partial<PersistedPluginData>) : {};
		this.settings = mergeSettings(data.settings);
		this.conversation = normalizeConversation(data.conversation);

		const legacyPassword = getLegacyPassword(data.settings);
		if (legacyPassword && !this.settings.passwordSecretId) {
			this.app.secretStorage.setSecret(LEGACY_PASSWORD_SECRET_ID, legacyPassword);
			this.settings.passwordSecretId = LEGACY_PASSWORD_SECRET_ID;
			await this.saveData({ settings: this.settings, conversation: this.conversation });
			new Notice('Basic Auth password moved to Obsidian Secret Storage.');
		}
	}

	private refreshViewContext(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(CHAT_VIEW_TYPE)) {
			if (leaf.view instanceof N8nAgentChatView) leaf.view.refreshContext();
		}
	}
}
