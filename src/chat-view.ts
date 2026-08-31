import { Component, ItemView, MarkdownRenderer, Notice, WorkspaceLeaf, setIcon } from 'obsidian';

import type N8nAgentChatPlugin from './main';
import type { ChatMessage } from './types';

export const CHAT_VIEW_TYPE = 'n8n-agent-chat-view';

export class N8nAgentChatView extends ItemView {
	private messagesEl: HTMLElement | null = null;
	private composerEl: HTMLTextAreaElement | null = null;
	private sendButtonEl: HTMLButtonElement | null = null;
	private contextEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private unsubscribe: (() => void) | null = null;
	private renderFrame: number | null = null;
	private messageComponents: Component[] = [];

	constructor(
		leaf: WorkspaceLeaf,
		private readonly plugin: N8nAgentChatPlugin,
	) {
		super(leaf);
	}

	getViewType(): string {
		return CHAT_VIEW_TYPE;
	}

	getDisplayText(): string {
		return 'n8n Agent Chat';
	}

	getIcon(): string {
		return 'bot-message-square';
	}

	async onOpen(): Promise<void> {
		this.buildView();
		this.unsubscribe = this.plugin.controller.subscribe(() => this.scheduleRender());
		this.render();
		await Promise.resolve();
	}

	async onClose(): Promise<void> {
		this.unsubscribe?.();
		this.unsubscribe = null;
		if (this.renderFrame !== null) this.containerEl.win.cancelAnimationFrame(this.renderFrame);
		this.renderFrame = null;
		this.unloadMessageComponents();
		await Promise.resolve();
	}

	refreshContext(): void {
		if (!this.contextEl) return;
		this.contextEl.setText(this.plugin.contextProvider.getLabel());
	}

	private buildView(): void {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		container.addClass('n8n-agent-chat');

		const header = container.createDiv({ cls: 'n8n-agent-chat__header' });
		const heading = header.createDiv({ cls: 'n8n-agent-chat__heading' });
		heading.createEl('h2', { text: 'n8n Agent Chat' });
		const newChatButton = heading.createEl('button', {
			cls: 'clickable-icon n8n-agent-chat__icon-button',
			attr: { 'aria-label': 'Start new chat', title: 'Start new chat' },
		});
		setIcon(newChatButton, 'message-square-plus');
		newChatButton.addEventListener('click', () => {
			this.plugin.controller.newConversation();
			if (this.composerEl) this.composerEl.value = '';
			new Notice('Started a new n8n chat session.');
		});

		const contextRow = header.createDiv({ cls: 'n8n-agent-chat__context' });
		const contextIcon = contextRow.createSpan({ cls: 'n8n-agent-chat__context-icon' });
		setIcon(contextIcon, 'file-text');
		this.contextEl = contextRow.createSpan();
		this.refreshContext();

		this.messagesEl = container.createDiv({
			cls: 'n8n-agent-chat__messages',
			attr: { role: 'log', 'aria-live': 'polite', 'aria-label': 'Chat messages' },
		});

		const footer = container.createDiv({ cls: 'n8n-agent-chat__footer' });
		this.statusEl = footer.createDiv({ cls: 'n8n-agent-chat__status' });
		const composer = footer.createDiv({ cls: 'n8n-agent-chat__composer' });
		this.composerEl = composer.createEl('textarea', {
			cls: 'n8n-agent-chat__input',
			attr: {
				rows: '3',
				placeholder: 'Message the n8n agent…',
				'aria-label': 'Message the n8n agent',
			},
		});
		this.composerEl.addEventListener('keydown', (event) => {
			if (
				event.key === 'Enter' &&
				!event.shiftKey &&
				!event.isComposing &&
				!event.ctrlKey &&
				!event.metaKey
			) {
				event.preventDefault();
				this.submit();
			}
		});

		this.sendButtonEl = composer.createEl('button', {
			cls: 'mod-cta n8n-agent-chat__send',
			attr: { 'aria-label': 'Send message', title: 'Send message' },
		});
		this.sendButtonEl.addEventListener('click', () => {
			if (this.plugin.controller.isBusy) this.plugin.controller.stop();
			else this.submit();
		});
	}

	private submit(): void {
		if (!this.composerEl || this.plugin.controller.isBusy) return;
		const message = this.composerEl.value.trim();
		if (!message) return;
		this.composerEl.value = '';
		void this.plugin.controller.send(message);
	}

	private scheduleRender(): void {
		if (this.renderFrame !== null) return;
		this.renderFrame = this.containerEl.win.requestAnimationFrame(() => {
			this.renderFrame = null;
			this.render();
		});
	}

	private render(): void {
		if (!this.messagesEl || !this.sendButtonEl || !this.statusEl || !this.composerEl) return;
		this.renderMessages(this.plugin.controller.store.snapshot.messages);
		this.refreshContext();

		const busy = this.plugin.controller.isBusy;
		this.composerEl.disabled = busy;
		this.sendButtonEl.empty();
		setIcon(this.sendButtonEl, busy ? 'square' : 'send-horizontal');
		this.sendButtonEl.setAttr('aria-label', busy ? 'Stop response' : 'Send message');
		this.sendButtonEl.setAttr('title', busy ? 'Stop response' : 'Send message');
		this.sendButtonEl.toggleClass('is-stop', busy);
		this.statusEl.setText(busy ? 'Waiting for n8n…' : 'Ready');
		this.statusEl.toggleClass('is-busy', busy);
	}

	private renderMessages(messages: ChatMessage[]): void {
		if (!this.messagesEl) return;
		this.unloadMessageComponents();
		this.messagesEl.empty();

		if (messages.length === 0) {
			const empty = this.messagesEl.createDiv({ cls: 'n8n-agent-chat__empty' });
			const icon = empty.createDiv({ cls: 'n8n-agent-chat__empty-icon' });
			setIcon(icon, 'bot-message-square');
			empty.createEl('h3', { text: 'Start a conversation' });
			empty.createEl('p', {
				text: 'The active note path and selected text will be sent as context. Full notes stay on the headless-synced vault unless the agent reads them.',
			});
			return;
		}

		for (const message of messages) this.renderMessage(message);
		this.containerEl.win.requestAnimationFrame(() => {
			if (this.messagesEl) this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
		});
	}

	private renderMessage(message: ChatMessage): void {
		if (!this.messagesEl) return;
		const row = this.messagesEl.createDiv({
			cls: `n8n-agent-chat__message-row is-${message.role}`,
		});
		const messageEl = row.createDiv({
			cls: `n8n-agent-chat__message is-${message.role} is-${message.status}`,
		});
		const body = messageEl.createDiv({ cls: 'n8n-agent-chat__message-body markdown-rendered' });
		const component = new Component();
		component.load();
		this.messageComponents.push(component);
		const sourcePath = this.plugin.contextProvider.getMetadata().activeFilePath ?? '';
		void MarkdownRenderer.render(
			this.app,
			message.content || (message.status === 'streaming' ? '…' : ''),
			body,
			sourcePath,
			component,
		);

		const meta = messageEl.createDiv({ cls: 'n8n-agent-chat__message-meta' });
		meta.createSpan({ text: new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
		if (message.status !== 'complete') {
			meta.createSpan({ text: message.status, cls: 'n8n-agent-chat__message-status' });
		}

		if (message.retryText && (message.status === 'error' || message.status === 'interrupted')) {
			const retry = meta.createEl('button', { cls: 'n8n-agent-chat__retry', text: 'Retry' });
			retry.addEventListener('click', () => void this.plugin.controller.retry(message.retryText ?? ''));
		}
	}

	private unloadMessageComponents(): void {
		for (const component of this.messageComponents) component.unload();
		this.messageComponents = [];
	}
}
