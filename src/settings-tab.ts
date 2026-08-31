import { Notice, PluginSettingTab, Setting } from 'obsidian';

import type N8nAgentChatPlugin from './main';
import { validateSettings } from './settings';

export class N8nAgentChatSettingTab extends PluginSettingTab {
	constructor(private readonly plugin: N8nAgentChatPlugin) {
		super(plugin.app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		new Setting(containerEl).setName('Connection').setHeading();
		containerEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Connect this vault to an Embedded Chat Trigger in your self-hosted n8n instance.',
		});

		new Setting(containerEl)
			.setName('Webhook URL')
			.setDesc('The production URL shown by the n8n Chat Trigger node.')
			.addText((text) =>
				text
					.setPlaceholder('https://n8n.example.com/webhook/…/chat')
					.setValue(this.plugin.settings.webhookUrl)
					.onChange(async (value) => {
						this.plugin.settings.webhookUrl = value.trim();
						await this.plugin.saveImmediately();
					}),
			);

		new Setting(containerEl)
			.setName('Basic Auth username')
			.setDesc('Must match the Basic Auth credential configured on the Chat Trigger.')
			.addText((text) =>
				text.setValue(this.plugin.settings.username).onChange(async (value) => {
					this.plugin.settings.username = value;
					await this.plugin.saveImmediately();
				}),
			);

		new Setting(containerEl)
			.setName('Basic Auth password')
			.setDesc('Stored in this plugin’s data.json file and potentially included in Obsidian configuration sync.')
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setValue(this.plugin.settings.password).onChange(async (value) => {
					this.plugin.settings.password = value;
					await this.plugin.saveImmediately();
				});
			});

		new Setting(containerEl)
			.setName('Streaming responses')
			.setDesc('Enable when the Chat Trigger response mode is set to Streaming.')
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.enableStreaming).onChange(async (value) => {
					this.plugin.settings.enableStreaming = value;
					await this.plugin.saveImmediately();
				}),
			);

		new Setting(containerEl)
			.setName('Validate configuration')
			.setDesc('Checks the local settings without sending a workflow execution.')
			.addButton((button) =>
				button.setButtonText('Validate').onClick(() => {
					const error = validateSettings(this.plugin.settings);
					new Notice(error ?? 'n8n Agent Chat settings are valid.');
				}),
			);

		const warning = containerEl.createDiv({ cls: 'n8n-agent-chat-settings-warning' });
		warning.createEl('strong', { text: 'Security note: ' });
		warning.appendText(
			`Obsidian does not provide a cross-platform keychain API for community plugins. Use HTTPS, restrict the Chat Trigger, and protect access to the vault’s ${this.plugin.app.vault.configDir} folder.`,
		);
	}
}
