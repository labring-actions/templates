# Deploy and Host LangBot on Sealos

LangBot is an open-source platform for building AI chatbots that connect large language models, messaging platforms, knowledge bases, agents, and plugins. This Sealos template runs LangBot 4.11.9 with its Plugin Runtime, a persistent data volume, and a managed HTTPS endpoint.

![LangBot dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/langbot/website-screenshot.webp)

## About Hosting LangBot

LangBot gives one web workspace for creating bots, routing conversations through pipelines or agents, connecting model providers, and extending behavior with plugins. Its adapters cover Discord, Telegram, Slack, Lark, WeCom, QQ, WeChat, DingTalk, KOOK, LINE, Satori, Matrix, HTTP, and other messaging surfaces.

This template creates one StatefulSet with two containers. The main container runs the Quart web server, the bundled admin UI, platform adapters, the pipeline engine, SQLite persistence, and local vector data on port `5300`. The Plugin Runtime container runs `lbp rt` on port `5400` and connects to the main process over Pod-local WebSocket with a generated control token. Both containers share `/app/data`, so the database, configuration, plugins, and runtime state survive a Pod restart together.

The deployment publishes only the HTTPS Ingress on port `80` to the application's port `5300`. It does not start the high-privilege Box sandbox or expose the `2280-2285` platform reverse-connection ports. HTTP bots use the public webhook path `/bots/<bot-uuid>`, while platform connections that require a separately reachable reverse port need a network design suited to that protocol.

## Common Use Cases

- **Build multi-platform assistants**: Connect one model and conversation design to several messaging platforms.
- **Create RAG chatbots**: Upload knowledge documents, build vector collections, and ground answers in your own material.
- **Run agent workflows**: Use the pipeline editor, agent runners, tool calling, and MCP integrations for multi-step tasks.
- **Extend with plugins**: Install and manage Python plugins from the built-in marketplace and the Plugin Runtime.
- **Expose HTTP chatbots**: Create an HTTP bot and send signed or unsigned webhook events to a stable public URL.
- **Prototype model integrations**: Compare model providers and prompt or pipeline settings from one dashboard before publishing a bot.

## Dependencies for LangBot Hosting

The template includes the LangBot application, the Plugin Runtime, a generated runtime control token, one persistent volume, a Service, a managed HTTPS Ingress, and an App entry. A browser is required for first-time account creation and administration. Model calls, messaging-platform webhooks, knowledge ingestion, plugin installation, and other external integrations need outbound network access from the Pod.

### Deployment Dependencies

- [LangBot website](https://langbot.app) - Product overview, hosted service, and documentation
- [LangBot documentation](https://langbot.app/docs) - Installation, platform adapters, pipelines, and operations
- [LangBot source repository](https://github.com/langbot-app/LangBot) - Source code, releases, and issue tracker
- [LangBot container image](https://hub.docker.com/r/rockchin/langbot) - Official image used by this template
- [LangBot Kubernetes guide](https://langbot.app/docs) - Official manifest and deployment guidance
- [LangBot plugin SDK](https://github.com/langbot-app/langbot-plugin-sdk) - Plugin APIs and runtime implementation
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **LangBot StatefulSet**: One replica running `rockchin/langbot:v4.11.9` on port `5300`. It serves the web UI, HTTP API, webhook routes, platform adapters, pipeline and agent runtime, SQLite database, and local vector store.
- **Plugin Runtime sidecar**: The same image started with `uv run --no-sync -m langbot_plugin.cli.__init__ rt` on port `5400`. It discovers, installs, and runs plugins and connects to LangBot through `ws://127.0.0.1:5400/control/ws`.
- **Runtime control token**: Generated with `defaults.runtime_control_token` and injected into both containers as `LANGBOT_PLUGIN_RUNTIME_CONTROL_TOKEN`, authenticating the local control WebSocket.
- **Shared persistent storage**: Both containers mount the 1Gi `vn-appvn-data` volume at `/app/data`. This keeps `data/langbot.db`, configuration, logs, media cache, plugin sources, and Plugin Runtime environments together.
- **Box runtime**: `BOX__ENABLED=false`. The template omits the optional Box sandbox and its Docker socket mount; skills remain manageable, while sandbox execution tools are unavailable.
- **Service and Ingress**: ClusterIP port `80` forwards to LangBot on port `5300`. The managed Ingress provides TLS, a `32m` request-body limit, 300-second proxy timeouts, and larger header buffers.
- **Public URLs**: `API__WEBUI_URL` and `API__WEBHOOK_PREFIX` use `https://<generated-host>`. HTTP bots receive webhook URLs under `/bots/<bot-uuid>`.
- **App entry**: Opens the generated HTTPS address and lands on first-time setup or the sign-in page.

**Configuration:**

- **Application image**: `rockchin/langbot:v4.11.9`
- **Application port**: `5300`
- **Plugin Runtime port**: `5400`, reachable only inside the Pod network in this template
- **Database**: SQLite at `/app/data/langbot.db`
- **Vector store**: Chroma data under the shared `/app/data` volume
- **Timezone**: `Asia/Shanghai`
- **Replica policy**: One StatefulSet replica, enforced by the template annotations
- **Health checks**: `/healthz` on both the application and Plugin Runtime
- **Authentication**: The first local account is created through the setup flow and becomes the Workspace owner. The template ships no default password and stores password hashes in SQLite.
- **Box**: Disabled with `BOX__ENABLED=false`
- **Reverse-connection ports**: `2280-2285` are not published by the Service or Ingress

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| LangBot | 200m | 2 | 204Mi | 2048Mi | 1Gi shared |
| Plugin Runtime | 100m | 1 | 102Mi | 1024Mi | 1Gi shared |

The final template reached `2/2 Ready` with zero restarts. A 60-second workflow of 94 page transitions across dashboard, bots, pipelines, monitoring, agents, plugins, and settings added zero CFS throttled periods in both containers, averaged `14.7m` and `0.2m` CPU, and kept memory near `461Mi` and `137Mi`. A Pod restart preserved the administrator account, HTTP bot, event routes, and Plugin Runtime connection. Signed HTTP bot deliveries through `/bots/<uuid>` returned `202`, and a wrong inbound secret returned `401`.

## Why Deploy LangBot on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the runtime, persistent storage, networking, and operations layer for LangBot in one interface:

- **One-click deployment**: Create LangBot, Plugin Runtime, the control token, volume, Service, Ingress, and App entry from one template.
- **Kubernetes foundation**: Run the two LangBot processes as one StatefulSet with health checks and resource controls.
- **Pay-as-you-go resources**: Start with the measured request and limit profile and adjust CPU or memory from the Canvas resource cards.
- **Persistent storage**: Keep the database, configuration, plugins, and runtime state on one 1Gi volume across restarts.
- **Public HTTPS**: Publish the dashboard and bot webhooks through a managed TLS host with no separate reverse proxy.
- **Operational visibility**: Inspect Pods, logs, events, resource usage, and restarts from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [LangBot template](https://sealos.io/products/app-store/langbot) and click **Deploy Now**.
2. Review the generated application name and HTTPS host. The template needs no additional inputs.
3. Wait 2-3 minutes for the StatefulSet, Plugin Runtime, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. The first visit shows the LangBot setup flow.
5. Create the initial administrator account with an email address and password, then sign in.
6. Configure a model provider under **Models** and create a bot under **Bots**.
7. Choose a platform adapter, complete its credentials, and send a test message or webhook event.
8. Open **Extensions** to browse the plugin marketplace and confirm that the Plugin Runtime status shows connected.

### First Login and Administrator Creation

LangBot initializes a local account through its setup flow. Create the first account with an email address and a strong password; this account becomes the owner of the default Workspace. Later accounts require a Workspace invitation.

The template has no default administrator credentials. Save the first account in a password manager before leaving the setup page. A Pod restart preserves the account because both the SQLite database and LangBot configuration live on `/app/data`.

### Connecting a Bot

Create a bot under **Bots**, select an adapter, and fill in the credentials required by that platform. The dashboard shows the bot UUID and the webhook URL for adapters that support HTTP delivery.

For an HTTP bot, copy the generated `https://<host>/bots/<bot-uuid>` URL into the sending platform. Configure inbound signing or a shared secret when the adapter supports it, and keep the callback URL aligned with the public host. The template forwards only the application port, so adapters that require a dedicated reverse WebSocket port need another ingress path.

Inbound HTTP bot requests use `X-LB-Timestamp` and `X-LB-Signature`. The signature is `sha256=` followed by the hex HMAC-SHA256 of `<timestamp>.<raw-body>` keyed by the inbound secret. A valid delivery returns HTTP `202`; a reply depends on a configured model provider.

### Using the Plugin Runtime

The Plugin Runtime starts beside the main application and shares `/app/data`. Install a plugin from **Extensions**, then verify that its status moves from installing to running. Plugin package data, dependency environments, and per-installation state stay on the shared volume.

The control WebSocket uses a generated token and the loopback address inside the Pod. Do not expose port `5400` through the Service; the template intentionally keeps it private.

## Using LangBot

**Dashboard** summarizes executions, success rate, running work, failures, tokens, active sessions, and Plugin Runtime health. **Bots** manages platform connections, routing, and webhook endpoints. **Processors** organizes pipelines and agents. **Knowledge** manages document collections and vector retrieval. **Models** configures LLM providers. **Extensions** installs plugins. **API Integration** exposes keys and service endpoints for external clients.

A new bot begins with a default pipeline. Use **Debug Chat** to test prompts and model settings before connecting a live platform. Response rules, access control, rate limits, long-message handling, and agent bindings are configured from the bot and pipeline editors.

## Backups and Persistence

Back up the `/app/data` volume to preserve the SQLite database, configuration, plugin sources, Plugin Runtime environments, uploaded knowledge files, and vector data. Stop writes or use a volume snapshot for a consistent backup.

The generated runtime control token is supplied through the Pod environment and remains stable for the deployment lifetime. A backup restored to a new deployment needs matching application secrets when encrypted or signed values are involved. Keep the deployment values with the volume backup.

## Scaling

Scale vertically first. Increase the LangBot memory limit when loading large knowledge collections, running several concurrent pipelines, or using heavy agent workloads. Increase the Plugin Runtime limit when many plugins or dependency builds run at once.

The template uses one StatefulSet replica because SQLite, local vector data, and Plugin Runtime state live on a single ReadWriteOnce volume. Horizontal scaling requires an external database, shared vector storage, and a separate Plugin Runtime service before adding replicas.

## Troubleshooting

### A webhook is accepted but no reply arrives

HTTP `202` confirms that the signed event entered the Pipeline. Check the bot logs for the `message.received` route, then open the bound Processor and inspect its run log. A missing model provider API key produces `No API key is configured for this model provider`; add the key under **Models**, bind it to the Processor, and resend the event.

### The first visit does not show setup

An account already exists in the database, so LangBot opens the sign-in page. Use the saved administrator credentials or invite a new account from the existing Workspace. Removing the volume reinitializes the database and deletes all current bots and knowledge.

### The Plugin Runtime shows disconnected

Check the `plugin-runtime` container logs and the `/healthz` probe on port `5400`. Confirm that both containers use the same `LANGBOT_PLUGIN_RUNTIME_CONTROL_TOKEN` and that `PLUGIN__RUNTIME_WS_URL` points to `ws://127.0.0.1:5400/control/ws`. A token mismatch or a restarted sidecar leaves the main application unable to use plugins.

### The dashboard returns HTTP 502 or 503

The application starts the database, configuration, and web server before the Ingress can serve traffic. Check the startup probe, Pod events, and main-container logs for database migration or volume errors. The first image pull and initialization can take a few minutes.

### A webhook returns 404 or 403

Use the exact public URL shown for the bot. A disabled bot returns `403`, and an unknown UUID returns `404`. Confirm that the platform sends requests to `/bots/<bot-uuid>`, that the bot is enabled, and that the callback host matches `API__WEBHOOK_PREFIX`.

### A platform connection needs a reverse port

The template publishes only the HTTPS application port. Adapters that require an inbound reverse WebSocket on `2280-2285` need an additional Service and Ingress or a different connectivity model. HTTP webhooks on `/bots/<bot-uuid>` work through the managed HTTPS host.

### Sandbox execution tools are unavailable

`BOX__ENABLED=false` turns off the optional Box sandbox. Skill management and read-only skill resources remain available, while tools that need container execution are disabled. Enable Box only on a deployment that provides the required sandbox runtime and isolation.

### Plugin installation fails

Check outbound access to the plugin marketplace and package sources, then inspect both container logs. The Plugin Runtime needs writable space under `/app/data` and enough memory to build dependency environments. A failed build can be retried from the extension detail page.

### Getting Help

- [LangBot documentation](https://langbot.app/docs)
- [LangBot GitHub issues](https://github.com/langbot-app/LangBot/issues)
- [LangBot Discord](https://discord.gg/langbot)
- [Sealos documentation](https://sealos.io/docs)

## License

LangBot is released under the [Apache License 2.0](https://github.com/langbot-app/LangBot/blob/master/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
