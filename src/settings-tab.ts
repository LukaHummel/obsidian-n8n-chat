import { Notice, PluginSettingTab, SecretComponent, Setting } from 'obsidian';

import type N8nAgentChatPlugin from './main';
import { validateSettings } from './settings';

export class N8nAgentChatSettingTab extends PluginSettingTab {
	private saveTimer: number | null = null;
	private saveStatusEl: HTMLElement | null = null;

	constructor(private readonly plugin: N8nAgentChatPlugin) {
		super(plugin.app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		new Setting(containerEl).setName('Connection').setHeading();
		const intro = containerEl.createDiv({ cls: 'n8n-agent-chat-settings-intro' });
		intro.createEl('p', {
			cls: 'setting-item-description',
			text: 'Connect this vault to an Embedded Chat Trigger in your self-hosted n8n instance.',
		});
		this.saveStatusEl = intro.createDiv({
			cls: 'n8n-agent-chat-settings-status is-saved',
			text: 'Settings saved',
			attr: { role: 'status', 'aria-live': 'polite' },
		});

		new Setting(containerEl)
			.setName('Webhook URL')
			.setDesc('The production URL shown by the n8n Chat Trigger node.')
			.addText((text) =>
				text
					.setPlaceholder('https://n8n.example.com/webhook/…/chat')
					.setValue(this.plugin.settings.webhookUrl)
					.onChange((value) => {
						this.plugin.settings.webhookUrl = value.trim();
						this.scheduleSettingsSave();
					}),
			);

		new Setting(containerEl)
			.setName('Basic Auth username')
			.setDesc('Must match the Basic Auth credential configured on the Chat Trigger.')
			.addText((text) =>
				text.setValue(this.plugin.settings.username).onChange((value) => {
					this.plugin.settings.username = value;
					this.scheduleSettingsSave();
				}),
			);

		new Setting(containerEl)
			.setName('Basic Auth password')
			.setDesc('Select or create a vault-local secret containing the Chat Trigger password.')
			.addComponent((secretContainerEl) =>
				new SecretComponent(this.app, secretContainerEl)
					.setValue(this.plugin.settings.passwordSecretId)
					.onChange((value) => {
						this.plugin.settings.passwordSecretId = value;
						this.scheduleSettingsSave();
					}),
			);

		new Setting(containerEl)
			.setName('Streaming responses')
			.setDesc('Enable when the Chat Trigger response mode is set to Streaming.')
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.enableStreaming).onChange((value) => {
					this.plugin.settings.enableStreaming = value;
					this.scheduleSettingsSave();
				}),
			);

		new Setting(containerEl)
			.setName('Validate configuration')
			.setDesc('Checks the local settings without sending a workflow execution.')
			.addButton((button) =>
				button.setButtonText('Validate').onClick(() => {
					const error = validateSettings(this.plugin.getConnectionSettings());
					new Notice(error ?? 'n8n Agent Chat settings are valid.');
				}),
			);

		const warning = containerEl.createDiv({ cls: 'n8n-agent-chat-settings-warning' });
		warning.createEl('strong', { text: 'Security note: ' });
		warning.appendText(
			'Passwords are stored in Obsidian Secret Storage and are local to this vault on this device. Configure the secret separately on every device that uses the plugin.',
		);
	}

	hide(): void {
		if (this.saveTimer !== null) {
			this.containerEl.win.clearTimeout(this.saveTimer);
			this.saveTimer = null;
			void this.commitSettings(false);
		}
		this.saveStatusEl = null;
		super.hide();
	}

	private scheduleSettingsSave(): void {
		if (this.saveTimer !== null) this.containerEl.win.clearTimeout(this.saveTimer);
		this.setSaveStatus('Saving…', 'is-saving');
		this.saveTimer = this.containerEl.win.setTimeout(() => {
			this.saveTimer = null;
			void this.commitSettings(true);
		}, 500);
	}

	private async commitSettings(showNotice: boolean): Promise<void> {
		try {
			await this.plugin.saveImmediately();
			this.setSaveStatus('Settings saved', 'is-saved');
			if (showNotice) new Notice('n8n Agent Chat settings saved.');
		} catch (error) {
			console.error('Failed to save n8n Agent Chat settings', error);
			this.setSaveStatus('Could not save settings', 'is-error');
			new Notice('Could not save n8n Agent Chat settings.');
		}
	}

	private setSaveStatus(text: string, stateClass: string): void {
		if (!this.saveStatusEl) return;
		this.saveStatusEl.setText(text);
		this.saveStatusEl.removeClass('is-saving', 'is-saved', 'is-error');
		this.saveStatusEl.addClass(stateClass);
	}
}
