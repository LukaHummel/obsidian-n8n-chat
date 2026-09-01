# n8n Agent Chat for Obsidian

n8n Agent Chat adds an Obsidian sidebar for talking to a self-hosted n8n agent. Each message can include the current vault name, active note path, and selected text. The plugin never sends the full note automatically and never writes vault files itself.

Vault changes happen on the server: [Obsidian Headless](https://github.com/obsidianmd/obsidian-headless) keeps a server-side copy of the vault synchronized, while a restricted filesystem or MCP bridge gives the n8n agent explicit note tools.

## Requirements

- Obsidian 1.11.4 or newer on desktop, iOS, or Android.
- A self-hosted n8n 2.x instance reachable from every device that runs the plugin.
- An active n8n workflow beginning with an **Embedded Chat** Chat Trigger.
- Basic Auth enabled on the Chat Trigger.
- Trusted HTTPS for any endpoint outside localhost or a private network.
- Obsidian Sync and `obsidian-headless` if the agent should edit the same vault remotely.

## Install for development

```bash
npm install
npm run build
```

Copy `main.js`, `manifest.json`, and `styles.css` into:

```text
<vault>/.obsidian/plugins/n8n-agent-chat/
```

Enable **n8n Agent Chat** under Obsidian → Settings → Community plugins. Open its settings and enter the production Chat Trigger webhook URL and Basic Auth credential.

## n8n workflow configuration

Configure the Chat Trigger as follows:

1. Turn on **Make Chat Publicly Available**.
2. Select **Embedded Chat**.
3. Select **Basic Auth** and configure the same username/password used by the plugin.
4. Set **Response Mode** to **Streaming** and leave streaming enabled in the plugin. For a non-streaming workflow, disable streaming in the plugin.
5. Connect the Chat Trigger to an AI Agent. Connect the agent to a memory node that uses the incoming `sessionId`.
6. Configure Allowed Origins for the Obsidian desktop and mobile clients. For a private deployment, `*` is the simplest compatible value; rely on HTTPS, Basic Auth, network controls, and a restricted agent bridge for security.
7. Activate the workflow and copy its production Chat URL into the plugin settings.

The plugin sends this request shape:

```json
{
  "action": "sendMessage",
  "chatInput": "Summarize the selected section",
  "sessionId": "uuid",
  "metadata": {
    "source": "obsidian",
    "vault": "My Vault",
    "activeFilePath": "Projects/Example.md",
    "selection": "Selected text, capped at 20,000 characters",
    "selectionTruncated": false,
    "platform": "desktop",
    "pluginVersion": "0.1.0"
  }
}
```

## Headless editing architecture

Obsidian Headless synchronizes files but does not expose note-editing APIs. Run it continuously beside a separate restricted bridge:

```text
Obsidian plugin ──HTTPS──> n8n Chat Trigger ──> AI Agent ──> restricted vault tools
                                                                  │
                                                           local vault copy
                                                                  │
                                                     obsidian-headless sync
                                                                  │
                                                           Obsidian Sync
```

Recommended server boundaries:

- Run n8n, the bridge, and `obsidian-headless` on a private Docker network.
- Mount the headless vault only into the bridge, not arbitrary workflow containers.
- Expose allow-listed operations such as read, search, create, update-with-version-check, move, and delete.
- Reject paths outside the vault and protect `.obsidian` unless configuration edits are intentional.
- Add size limits, audit logs, and optimistic concurrency checks to the bridge.
- Treat the bridge’s allowed paths and operations as the agent’s autonomous authority boundary.

The bridge and Docker deployment are deliberately not included in this repository.

## Security

The Basic Auth password is stored in Obsidian Secret Storage. Only the selected secret ID and conversation history are stored in `.obsidian/plugins/n8n-agent-chat/data.json`. Secret values are vault-local and device-local, so configure the password secret separately on every desktop or mobile device that uses the plugin. Existing plaintext passwords from earlier plugin versions are moved into Secret Storage and removed from plugin data on the next load.

## Commands

- **n8n Agent Chat: Open chat**
- **n8n Agent Chat: Start new chat**

The ribbon bot icon also opens the chat sidebar.

## Development checks

```bash
npm run lint
npm test
npm run build
```

## License

MIT © LukaHummel
