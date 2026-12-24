# Deploy and Host OpenMausBot on Sealos

OpenMausBot is an open-source team chat workspace for AI bots featuring persistent memory, a built-in Chromium browser, webhooks, and pairing-based remote access. This Sealos template deploys the digest-pinned `ghcr.io/milind-soni/openmausbot` server alongside a Caddy Unix-socket reverse-proxy sidecar as a single-replica StatefulSet with three `1Gi` persistent volumes.

![OpenMausBot official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openmausbot/website-screenshot.webp)

## About Hosting OpenMausBot

The deployment runs one StatefulSet containing the main OpenMausBot server container (`v0.1.216`, UID/GID `1001` `maus`) and a lightweight `caddy:2.10.2-alpine` sidecar communicating strictly over shared Unix sockets (`/run/openmausbot/http.sock` and `/run/openmausbot/hooks.sock`). Keeping the upstream server bound to `127.0.0.1` preserves its remote-request security model so every browser or desktop connection arriving through the public Ingress must pair with a one-time code. A ConfigMap supplies the Caddyfile (blocking internal platform-admin routes and disabling response buffering for streaming chat events), a ClusterIP Service exposes port `80`, an HTTPS Ingress publishes the workspace and `/hooks/*` endpoints, and a Sealos App entry opens the public URL.

Live Sealos validation confirmed two container-specific adaptations: setting `fsGroup: 1001` (`fsGroupChangePolicy: OnRootMismatch`) gives the `maus` runtime user write access to `/data`, and using `exec` probes against `http://127.0.0.1:8799/api/health` matches the server's loopback bind. Removing `encode zstd gzip` from the sidecar Caddyfile eliminated `zstd` dictionary memory pressure observed during initial testing (where Caddy hit `127.9MiB/128MiB` and `98.7%` CFS throttling under `200m/128Mi`). With final limits of `2` CPU / `1024Mi` on the main container and `500m` CPU / `256Mi` on Caddy, cold start and a 60-second stability window passed cleanly at `1.58%` and `2.59%` throttled periods respectively, with zero OOM kills and zero restarts across Pod replacement.

## Common Use Cases

- **Always-on AI bot team workspace**: Run persistent chats, rooms, routines, and bot-to-bot coordination that stay active around the clock on Kubernetes.
- **Headless browser automation for bots**: Use the bundled Chromium 159 browser engine inside the container so each bot can browse with an isolated session.
- **Webhook-driven automations**: Receive external triggers at `https://<app_host>.<Sealos domain>/hooks/*` without exposing the main control API or loopback owner port.
- **Remote desktop and phone companion**: Generate one-time pairing codes to connect browsers, desktop clients, or phones to a single persistent server workspace.

## Dependencies for OpenMausBot Hosting

- A Sealos workspace with capacity for one two-container StatefulSet (`2.5` CPU and `1280Mi` combined limits, plus `2Gi` ephemeral storage limit on the main container) and three `1Gi` ReadWriteOnce claims on `openebs-backup`.
- Outbound HTTPS connectivity to reach your chosen AI provider APIs, MCP servers, or CLI sign-in endpoints.
- Optional SMTP configuration inside Settings or additional `OMB_*` variables if you plan to add email-based sign-in for shared access.

### Deployment Dependencies

- [OpenMausBot official website](https://mausbot.com) - Product overview and documentation portal.
- [OpenMausBot GitHub repository](https://github.com/milind-soni/OpenMausBot) - Source code, releases, and container definitions.
- [OpenMausBot self-hosting guide](https://github.com/milind-soni/OpenMausBot/blob/v0.1.216/docs/self-hosting.md) - Pairing flow, proxy requirements, and container resource sizing.
- [OpenMausBot Docker Compose reference](https://github.com/milind-soni/OpenMausBot/blob/v0.1.216/deploy/docker-compose.yml) - Upstream dual-container socket architecture.

## Implementation Details

### Architecture Components

- **StatefulSet (`${{ defaults.app_name }}`, main container)**: Runs `ghcr.io/milind-soni/openmausbot:v0.1.216` with its built-in `tini` init, loopback HTTP server (`127.0.0.1:8799`), webhook listener (`127.0.0.1:8800`), Unix socket listeners, and bundled Chromium 159.
- **StatefulSet sidecar (`caddy`)**: Runs `public.ecr.aws/docker/library/caddy:2.10.2-alpine` on `:80`, proxies `/hooks/*` to `unix//run/openmausbot/hooks.sock`, returns `404` on `/api/bots/*/bot-api/platform`, and proxies all remaining traffic to `unix//run/openmausbot/http.sock` with `X-Forwarded-Proto: https`, stripped `Accept-Encoding`, and `flush_interval -1`.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the sidecar Caddyfile under key `vn-etcvn-caddyvn-caddyfile`, mounted at `/etc/caddy/Caddyfile`.
- **Persistent volumes (`openebs-backup`, `ReadWriteOnce`)**: Three `1Gi` claims mounted at `/data` (workspace state, SQLite databases, engine logins, and browser profiles), `/run/openmausbot` (shared Unix sockets between server and Caddy), and `/dev/shm` (shared memory for Chromium, reported at `973 MB` usable).
- **Service (`${{ defaults.app_name }}`)**: ClusterIP forwarding port `80` to the Caddy container port `80` (`http`).
- **Ingress (`${{ defaults.app_name }}`)**: Managed TLS HTTPS route on `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `32m` body limit and `300s` proxy read/send timeouts for streaming responses.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Main image**: `ghcr.io/milind-soni/openmausbot:v0.1.216@sha256:c918ac06f6c30a683afbdbf3b221f7e86b51640642199a49bca27322507eb1aa`.
- **Proxy image**: `public.ecr.aws/docker/library/caddy:2.10.2-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d`.
- **Ports and sockets**: Caddy exposes TCP `80`; main listens on `OMB_PORT=8799`, `OMB_WEBHOOK_PORT=8800`, `OMB_TUNNEL_SOCKET=/run/openmausbot/http.sock`, and `OMB_WEBHOOK_SOCKET=/run/openmausbot/hooks.sock`.
- **Public URLs and timezone**: `OMB_PUBLIC_URL` and `OMB_WEBHOOK_PUBLIC_URL` match `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`; `OMB_SERVER_NAME` equals `${{ defaults.app_name }}`; `TZ` defaults to `Asia/Shanghai`; `HOME` is set to `/data`.
- **Sidecar environment**: `XDG_DATA_HOME=/tmp/caddy-data` and `XDG_CONFIG_HOME=/tmp/caddy-config` keep Caddy runtime state writable in container tmpfs/overlay.
- **Runtime user and security**: Main runs as `maus` (`UID/GID 1001`) with Pod `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, `automountServiceAccountToken: false`, `enableServiceLinks: false`, and `terminationGracePeriodSeconds: 30`.
- **Health probes**: Main uses `exec` (`curl -sf http://127.0.0.1:8799/api/health`) for startup (`periodSeconds: 5`, `timeoutSeconds: 5`, `failureThreshold: 36`), readiness (`10s/5s/3`), and liveness (`30s/5s/3`). Caddy uses `tcpSocket` probes on port `http`.
- **Persistence and first boot**: All application state initializes under `/data/.openmausbot` (`config.json`, `bots.json`, `bursts.db`, attachments, and browser data). Standard unprivileged Kubernetes pods log `bot box: off (userns-refused)` because nested user namespaces are disabled by the cluster runtime. No license key is required for the open-source edition.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| OpenMausBot (`${{ defaults.app_name }}`) | `200m` | `2` | `102Mi` | `1024Mi` | `1Gi` `/data`, `1Gi` `/run/openmausbot`, `1Gi` `/dev/shm` (`openebs-backup`), `512Mi/2Gi` ephemeral |
| Caddy sidecar (`caddy`) | `50m` | `500m` | `25Mi` | `256Mi` | Shares `1Gi` `/run/openmausbot` + ConfigMap `/etc/caddy/Caddyfile` |

Live Sealos validation measured the main container at `252.7MiB` / `7/176` (`3.98%`) CFS throttled periods on cold start and `267.7MiB` / `8/507` (`1.58%`) after a 60-second stability window (`253.2ms` total throttle time), while Caddy measured `64.3MiB` / `2/34` (`5.88%`) on cold start and `69.0MiB` / `3/116` (`2.59%`) after 60 seconds (`28.9ms` total throttle time), with zero OOM kills and zero restarts across Pod replacement.

## Why Deploy OpenMausBot on Sealos?

- **One-click deployment**: Launch the full dual-container OpenMausBot + Caddy Unix-socket stack with managed HTTPS from a single [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Uses a StatefulSet with explicit `fsGroup` ownership, loopback `exec` health probes, and isolated Unix socket routing between proxy and server.
- **Pay-as-you-go resources**: Requests only `250m` CPU and `127Mi` memory combined while allowing burst headroom up to `2.5` CPU and `1280Mi` RAM for Node.js, Chromium, and Caddy.
- **Persistent storage**: Stores chats, bot definitions, engine logins, and SQLite databases on `/data` so state survives Pod restarts and replacements.

## Deployment Guide

1. Open the [OpenMausBot template](https://sealos.io/products/app-store/openmausbot) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. No manual secret inputs are required.
3. A typical deployment completes in 2-3 minutes once both container images finish pulling. Wait for the StatefulSet to show `1/1 Running` (both containers ready, `0` restarts) and confirm all three `openebs-backup` PVCs are `Bound`.
4. Open the container Terminal for the main OpenMausBot container in Sealos Canvas and run `openmausbot pair` to generate a one-time pairing link (`https://<app_host>.<Sealos domain>/pair#code=XXXX-XXXX-XXXX`).
5. Open that pairing link in your browser (or paste it into the desktop app under **＋ → Connect to another computer**) to finish pairing and enter the chat workspace.
6. Dismiss the initial welcome dialog if prompted, configure your AI provider or engine CLI inside **Settings**, and start creating bots or connecting apps.

## Login and Access

OpenMausBot authenticates remote browsers and desktop clients strictly through one-time pairing codes rather than a preseeded default username or password. Unauthenticated API calls (verified with `/api/nonexistent-qa`) return HTTP `403`, while `/api/health` returns `{"app":"openmausbot"}` (`200`).

1. Run `openmausbot pair` inside the main container terminal (add `--phone` for a chat-and-approvals-only mobile session, or `--label "<device>"` to name the device).
2. Open the printed link `https://<app_host>.<Sealos domain>/pair#code=XXXX-XXXX-XXXX` within its 10-minute validity window. Each code works once.
3. To revoke or inspect paired devices, run `openmausbot devices` inside the container or manage them under **Settings → Devices**.
4. To recover access after losing a browser session, run `openmausbot pair` again from the Sealos container terminal; there is no default password to reset.

## Using OpenMausBot

### Pairing, Models, and Webhooks

Once paired, the dashboard opens the chat workspace where you can connect AI engines/apps, review routines, and manage bots. New webhooks created in the UI automatically advertise `https://<app_host>.<Sealos domain>/hooks/...` because `OMB_WEBHOOK_PUBLIC_URL` matches your Ingress origin, and Caddy routes `/hooks/*` directly to the dedicated webhook Unix socket.

## Storage and Persistence

All durable server state resides on the `1Gi` `vn-data` claim mounted at `/data`, including `/data/.openmausbot/config.json`, `bots.json`, `bursts.db` (WAL mode), attachments, and Chromium profile files. Live Pod replacement confirmed `openmausbot-yqfczwrm-0` returned to `Running` with `0` restarts, `/api/health` `200`, `/` `200`, and `/data/.openmausbot` contents intact.

## Scaling

OpenMausBot stores SQLite databases (`bursts.db`), bot configurations, and Unix sockets on `ReadWriteOnce` volumes, so this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`). Do not scale the StatefulSet beyond one replica.

To support concurrent bot engines or open Chromium tabs:

- Raise CPU and memory limits from Sealos Canvas along the resource ladder (upstream guidance recommends roughly `1 GB` for the server, `700 MB` per active bot engine, and `400 MB` per open browser).
- Set `OMB_TURNS_MAX_RUNNING` if you want an explicit cap on concurrent bot turns.
- Expand `/data` beyond `1Gi` if you retain large attachments, browser profiles, or installed engine CLIs.

## Troubleshooting

### Public URL times out while `127.0.0.1:8799/api/health` returns `200`

During early testing with `encode zstd gzip` enabled in the Caddyfile and a `200m/128Mi` Caddy limit, Caddy reached `127.9MiB/128MiB` memory and `98.7%` CFS throttling, stalling proxied requests. Keep compression disabled in the Caddyfile (upstream already strips `Accept-Encoding` toward the backend socket) and keep Caddy sized at `500m/256Mi` or higher.

### Pod fails startup with `EACCES: mkdir '/data/.openmausbot'` or probe connection refused

Verify the Pod spec retains `securityContext.fsGroup: 1001` (`maus` UID/GID) so newly mounted `/data` claims are writable, and keep `startupProbe`, `readinessProbe`, and `livenessProbe` using `exec` against `http://127.0.0.1:8799/api/health` because the server listens on loopback and Unix sockets rather than the Pod IP.

### Startup logs print `bot box: off (userns-refused)`

Standard unprivileged Kubernetes pods disallow nested user namespaces needed by bubblewrap, so bots execute inside the container boundary beside `/data`. Run trusted bots only, or rely on cluster/workspace isolation for untrusted workloads.

### Getting Help

- [OpenMausBot Documentation](https://docs.openmausbot.com)
- [OpenMausBot GitHub Issues](https://github.com/milind-soni/OpenMausBot/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

OpenMausBot is released under the [Apache-2.0 License](https://github.com/milind-soni/OpenMausBot/blob/main/LICENSE).
