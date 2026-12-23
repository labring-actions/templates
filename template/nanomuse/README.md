# Deploy and Host nanoMuse on Sealos

nanoMuse is an open-source personal AI agent server and mobile-first web console with persistent memory, goals, Sentinel approvals, MCP connectors, and bring-your-own model keys or nanoMuse Cloud relay support. This Sealos template runs the digest-pinned multi-arch `ghcr.io/nano-muse/nanomuse:1.0.12` server image as a hardened single-replica StatefulSet with two `1Gi` ReadWriteOnce volumes (`/data` and `/workspace`), publishes HTTP and WebSocket routes over two TLS Ingresses, secures access with a generated `NANOMUSE_SERVER_TOKEN`, and keeps `NANOMUSE_CLOUD_REQUIRED=false` by default for standalone self-hosted setup.

![nanoMuse official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/nanomuse/website-screenshot.webp)

## About Hosting nanoMuse

nanoMuse is a personal AI agent designed to run across Android, iPhone and iPad, desktop (macOS, Windows, Linux), and the browser. The Python runtime server (`nanomuse serve`) powers the self-hosted web console, REST API, WebSocket event bus, background goal scheduler, reminders, triggers, memory store, credential vault, and Sentinel approval gatekeeper. Users can connect any OpenAI-compatible provider key, Anthropic, Google Gemini, OpenRouter, DeepSeek, Alibaba Cloud Bailian, Ollama, or sign in to a nanoMuse Cloud relay (community or self-hosted) for cross-device hub coordination and conversation sync.

This template packages the official `ghcr.io/nano-muse/nanomuse:1.0.12@sha256:072a28931a6b8dfc26022aa463eb62c83821dce6e289460521dacf33eba8af2d` image (`linux/amd64` and `linux/arm64`) with no external database or object-storage dependency. State is persisted in SQLite, JSON, and JSONL files under `/data`, while workspace files and uploaded attachments live under `/workspace`. Both mounts are backed by `1Gi` ReadWriteOnce PVCs on `openebs-backup`. The container runs as non-root UID/GID `1000:1000` with all Linux capabilities dropped, `RuntimeDefault` seccomp, and `automountServiceAccountToken: false`.

Live validation on 2026-12-22 in Sealos namespace `ns-kc811077` verified the bare-URL token gate, `#token=<server_token>` fragment login, onboarding checklist, workspace tabs (**Chat**, **Feed**, **Ideas**, **Goals**, **Library**, **Settings**), WebSocket first-frame authentication and legacy `?token=` rejection, a 15MB file upload/download with matching SHA-256 digest, persistence of goals, memory entries, and workspace files across Pod replacement, clean startup and runtime logs, and ladder tuning down to the validated `1` CPU / `256Mi` profile with zero restarts and zero OOM kills. Re-validation of `v1.0.12` on 2026-12-24 in `ns-pt2kqczm` confirmed `/api/health` (`1.0.12`), `#token=` login, onboarding skip, navigation across all main tabs, WebSocket first-frame auth (`hello`) and legacy `?token=` close (`4401`), negative `404` routes, `0/547` throttled CFS periods, and `118.0MiB` memory after a 60-second stability window with zero restarts and zero OOM kills. Real model chat responses were not exercised because the validation deployment supplied no external LLM API key.

## Common Use Cases

- **Self-hosted personal AI workspace**: Run an always-on agent web console and REST/WebSocket backend on your own namespace with persistent memory, goals, routines, and an encrypted local credential vault.
- **Bring-your-own model gateway**: Plug in DeepSeek, Alibaba Cloud Bailian, OpenRouter, OpenAI, Anthropic, Gemini, Ollama, or any OpenAI-compatible endpoint through template inputs or the in-app **Connections** screen.
- **Safe tool execution with Sentinel**: Review sensitive actions with approval cards and keep API keys inside the Fernet-encrypted vault rather than exposing them in prompts or logs.
- **Cross-device hub node**: Sign in to `https://cloud.nanomuse.cn` or a self-hosted `nanomuse-cloud` relay so your phone or desktop can reach this always-on runtime over the hub.
- **Mobile-first PWA access**: Open the generated HTTPS link from a phone browser and install it to the home screen with Web Push notifications for approvals, questions, and goal check-ins.

## Dependencies for nanoMuse Hosting

- A Sealos namespace with capacity for one single-replica StatefulSet, two `1Gi` ReadWriteOnce PVCs, one ClusterIP Service, two TLS Ingresses, and one App entry. The validated main container requests `100m` CPU and `25Mi` memory and limits to `1` CPU and `256Mi` memory.
- The namespace's `openebs-backup` StorageClass or a compatible replacement. The StatefulSet creates `vn-data-<app-name>-0` at `/data` and `vn-workspace-<app-name>-0` at `/workspace`, each requesting `1Gi`.
- Outbound HTTPS egress to your configured model provider endpoint (and optionally `https://cloud.nanomuse.cn` or a self-hosted relay for account sign-in, hub, and sync, plus update checks and search providers). The interface deploys and runs without an API key or relay account.
- A modern browser with JavaScript and WebSocket support for the web console, onboarding checklist, and live updates.
- An LLM API key (entered at deploy time via `llm_api_key` or later inside **Connections**), or a nanoMuse Cloud account, to run live agent conversations.

### Deployment Dependencies

- [nanoMuse official website](https://nanomuse.cn/) — Product overview, browser demo, downloads, and documentation links.
- [nanoMuse GitHub repository](https://github.com/nano-muse/nanoMuse) — Source code, releases, issues, and community links.
- [Official deployment guide](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/deployment.md) — Docker deployment instructions, published GHCR image tags, volumes, and TLS proxy notes.
- [Self-hosting guide](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/self-hosting.md) — Comparison of own-key, self-hosted relay, and self-hosted Python runtime modes.
- [Official Dockerfile](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/Dockerfile) — Python 3.12 image running as UID `1000` (`muse`), exposing port `8787`, with `/data` and `/workspace` volumes.
- [Official docker-compose.yml](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docker-compose.yml) — Upstream `app`, `muse`, and `daemon` container definitions.
- [Bring-your-own-key guide](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/own-key.md) — Supported providers, capabilities, and API key setup steps.
- [GPL-3.0-or-later license](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/LICENSE) — Upstream open-source license.
- [nanoMuse issues](https://github.com/nano-muse/nanoMuse/issues) — Upstream bug reports and community support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/nanomuse`)**: Declares the `nanoMuse` title, official website (`https://nanomuse.cn/`), Git repository, author `nano-muse`, bilingual descriptions and README links, square SVG logo, website screenshot, `ai` and `tool` categories, generated `app_name`, `app_host`, and `server_token`, and six optional inputs (`llm_provider`, `llm_model`, `llm_base_url`, `llm_api_key`, `cloud_base_url`, `cloud_required`).
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, a 30-second termination grace period, `automountServiceAccountToken: false`, non-root UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the pinned `ghcr.io/nano-muse/nanomuse:1.0.12` image with `args: ["serve", "--host", "0.0.0.0", "--no-qr"]`, listens on named port `http` (`8787`), serves the React SPA, FastAPI REST endpoints (`/api/*`), health check (`/api/health`), and WebSocket endpoint (`/ws`).
- **Data volume claim template (`vn-data`)**: Requests `1Gi` `ReadWriteOnce` on `openebs-backup`, creates `vn-data-<app-name>-0`, and mounts it at `/data` for `app-settings.json`, `goals.db`, `memory.db`, `reminders.db`, `scheduled-deliveries.db`, `triggers.db`, `push-vapid.json`, `logs/`, and `threads/`.
- **Workspace volume claim template (`vn-workspace`)**: Requests `1Gi` `ReadWriteOnce` on `openebs-backup`, creates `vn-workspace-<app-name>-0`, and mounts it at `/workspace` for agent files and uploaded attachments (`attachments/<date>/`).
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`8787`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, a `32m` request-body limit (covering the app's `25 MB` attachment cap), `64k` client-body and proxy buffers, `64k` header buffers with four `128k` large headers, 300-second proxy timeouts, and 30-day caching for static image/script assets.
- **WebSocket TLS Ingress (`${{ defaults.app_name }}-ws`)**: Routes `/ws` on the same TLS host to Service port `80` with `nginx.ingress.kubernetes.io/backend-protocol: WS`, buffering disabled, HTTP/1.1, 3600-second proxy read/send timeouts, and explicit `Upgrade`, `Connection`, `Host`, and `X-Forwarded-Proto` headers.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `nanoMuse` with `displayType: normal`, the template icon, and URL `https://<app-host>.<Sealos domain>/#token=<server_token>` so clicking the desktop icon authenticates automatically without sending the token in HTTP request URLs or access logs.
- **Runtime inventory**: One StatefulSet, one main container, two PVCs, one ClusterIP Service, two TLS Ingresses, and one App entry. No external database, Redis, ObjectStorageBucket, ConfigMap, Secret, init container, or Job is created.

**Configuration:**

- **Image and tag**: `ghcr.io/nano-muse/nanomuse:1.0.12@sha256:072a28931a6b8dfc26022aa463eb62c83821dce6e289460521dacf33eba8af2d` (`linux/amd64` and `linux/arm64`) with `imagePullPolicy: IfNotPresent`. This standard runtime omits bundled Chromium (`NANOMUSE_BROWSER_ENABLED=0` in the image) to keep footprint small.
- **Generated names and token**: `app_name` and `app_host` default to `nanomuse-${{ random(8) }}`. `server_token` defaults to `${{ random(32) }}` and is passed into `NANOMUSE_SERVER_TOKEN` and the App URL fragment (`#token=...`).
- **Optional inputs**:
  - `llm_provider` (`default: ''`): Model provider protocol or catalogue ID (`openai`, `openai_responses`, `deepseek`, `bailian`, `openrouter`, `anthropic`, etc.) mapped to `NANOMUSE_LLM_PROVIDER`.
  - `llm_model` (`default: ''`): Default chat model ID (for example `deepseek-flash` or `gpt-5.4-mini`) mapped to `NANOMUSE_LLM_MODEL`.
  - `llm_base_url` (`default: ''`): Optional OpenAI-compatible API base URL mapped to `NANOMUSE_LLM_BASE_URL`.
  - `llm_api_key` (`default: ''`): Optional provider API key mapped to `NANOMUSE_LLM_API_KEY`.
  - `cloud_base_url` (`default: 'https://cloud.nanomuse.cn'`): Relay URL mapped to `NANOMUSE_CLOUD_BASE_URL`.
  - `cloud_required` (`default: 'false'`): Boolean string mapped to `NANOMUSE_CLOUD_REQUIRED` (quoted in YAML so it always renders as a Kubernetes env string).
- **Ports and public routes**: Service port `80` forwards to container port `8787` (`http`). Verified live responses: `GET /api/health` → `200 {"ok":true,"version":"1.0.12","auth":true}`, anonymous `GET /api/state` → `401`, legacy `GET /api/state?token=...` → `401`, authenticated `GET /api/state` → `200`, missing `GET /api/does-not-exist-xyz` → `404`, missing static asset → `404`, `WS /ws?token=...` → `101` then `legacy_token` error frame and close, bad-token `WS /ws` → `101` then close `4401`, and valid first-frame-auth `WS /ws` → `101` then `hello` snapshot.
- **Persistence paths and sizes**: `/data` (`1Gi`) stores `app-settings.json`, `goals.db`, `memory.db`, `reminders.db`, `scheduled-deliveries.db`, `triggers.db`, `push-vapid.json`, `logs/`, and `threads/`. `/workspace` (`1Gi`) stores workspace files and uploaded attachments under `attachments/<date>/`.
- **Health probes**: Startup calls `GET /api/health` on port `http` every 5 seconds (timeout 5s, failure threshold 24, 120s window); readiness runs every 10 seconds (timeout 5s, failure threshold 6); liveness runs every 30 seconds (timeout 5s, failure threshold 3).
- **Runtime user, security, and timezone**: Runs as non-root UID/GID `1000:1000` (`muse`) with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `seccompProfile: RuntimeDefault`, and `automountServiceAccountToken: false`. `NANOMUSE_IN_CONTAINER=1` informs nanoMuse that commands run inside the container sandbox. No `TZ` variable is set, so container time remains UTC while the browser formats times in your locale.
- **First-boot behavior**: On an empty `/data` volume, nanoMuse initializes its SQLite databases, generates `push-vapid.json`, writes `app-settings.json`, prints the ready banner with `http://<pod-ip>:8787/#token=<server_token>`, and opens directly into the Onboarding checklist when `cloud_required` is `false`. Choices saved in **Connections** and **Settings** persist to `/data/app-settings.json` and layer over `config.toml` on later starts.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| nanoMuse main container (`${{ defaults.app_name }}`) | 100m | 1 | 25Mi | 256Mi | `1Gi` ReadWriteOnce at `/data` plus `1Gi` ReadWriteOnce at `/workspace` |

Live tuning on 2026-12-22 (`v1.0.11`) showed that `500m` CPU / `256Mi` throttled `61/130` CFS periods (`46.92%`) during cold start, failing the `10%` throttling limit, while `1` CPU / `128Mi` rose to `125.21MiB` on a 5MB upload and was `OOMKilled` (`exitCode 137`, HTTP `503`) on a 15MB upload (within `server.max_upload_mb=25`). On 2026-12-24, `v1.0.12` at the same `1` CPU / `256Mi` profile (`100m` / `25Mi` requests) recorded `0/547` throttled periods, `118.0MiB` memory after a 60-second tab tour, zero OOM kills, and zero restarts.

## Why Deploy nanoMuse on Sealos?

- **One-click personal agent server**: Deploy the pinned multi-arch StatefulSet, two persistent volumes, Service, HTTP and WebSocket Ingresses, and auto-authenticated App card from one template.
- **Kubernetes foundation**: Inspect Pods, PVCs, Services, Ingresses, events, and logs directly from Canvas or `kubectl` inside your own namespace.
- **Pay-as-you-go resources**: Start at the live-validated `1` CPU / `256Mi` tier and adjust compute or storage only when your workload grows.
- **Persistent storage**: Keep SQLite databases, memories, goals, conversation threads, encrypted vault entries, and uploaded files across Pod replacements on two `1Gi` volumes.
- **Public HTTPS and WebSocket**: Terminate TLS automatically with a Sealos-managed certificate and keep long-lived `/ws` connections open with dedicated 3600-second timeouts.
- **Canvas operations**: View, restart, configure environment variables, and monitor resource usage for the StatefulSet and volumes from a visual graph.
- **Sealos AI dialog**: Use the built-in assistant to inspect events, logs, and storage health when troubleshooting deployments.
- **Resource cards**: Resize CPU, memory, and volume requests directly in the Sealos console and track historical usage curves.

## Deployment Guide

1. Open the [nanoMuse template](https://sealos.io/products/app-store/nanomuse) and click **Deploy Now**.
2. Keep or customize `app_name` and `app_host`. Optionally fill `llm_provider`, `llm_model`, `llm_base_url`, and `llm_api_key` to preconfigure a model provider, or leave them empty and add keys later in the web console. Keep `cloud_required` set to `false` for standalone self-hosted usage. Image pull and startup probe verification typically complete in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, `vn-data-<app-name>-0` and `vn-workspace-<app-name>-0` are `Bound`, and the Service, both Ingresses, and the App card exist.
4. Inspect the deployed resources, public host, and startup logs:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=60
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/api/health"
```

The health endpoint returns `{"ok":true,"version":"1.0.12","auth":true}`.
5. Click the **nanoMuse** App card in Sealos to open `$BASE/#token=<server_token>`. The console stores the token in `localStorage` and strips `#token=...` from the address bar automatically.
6. Follow the onboarding checklist to add a model key (or click **Skip setup** to explore the workspace first). If you want cross-device sync or community relay models, open **Account** / **Connections** and sign in to `cloud_base_url`.
7. When you no longer need the deployment, delete the Sealos Instance and any retained PVCs:

```bash
kubectl -n <namespace> delete instance <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0 vn-workspace-<app-name>-0
```

Deleting a PVC permanently removes all databases, memories, vault entries, and workspace attachments.

## Accessing nanoMuse and First Login

nanoMuse has two distinct authentication layers:

1. **Runtime Access Token (required)**: Every REST API call (`Authorization: Bearer <token>`) and WebSocket session (first frame `{"kind":"auth","token":"<token>"}`) requires `NANOMUSE_SERVER_TOKEN`. Legacy `?token=` query parameters are rejected with HTTP `401` and WebSocket close code `4401`.
   - **Recommended login**: Click the **nanoMuse** App card on Sealos. Its URL already contains `/#token=<server_token>`, which never travels to HTTP servers or access logs. The browser saves the token to `localStorage` and cleans the URL bar immediately.
   - **Manual login (bare URL)**: Opening `https://<app-host>.<Sealos domain>/` directly without `#token=` displays the **Connect to your nanoMuse** screen asking for the access token. Paste the value of `NANOMUSE_SERVER_TOKEN` from the StatefulSet environment variables in Canvas or from the startup log:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=50 | grep '#token='
```

   - **Note on same-tab navigation**: If you already opened the bare URL and then paste `#token=<token>` into the same browser tab's address bar, press reload once (`F5` / `Cmd+R`) so the web app re-reads the fragment on startup (or open the `#token=` link in a new tab).
   - **Token rotation / recovery**: Because this template injects `NANOMUSE_SERVER_TOKEN` from `defaults.server_token`, rotating or recovering the token is done by reading or updating the `NANOMUSE_SERVER_TOKEN` env var in Canvas and restarting the Pod.

2. **Optional nanoMuse Cloud Account (`cloud_required=false` by default)**:
   - There is no local username/password registration inside the Python runtime itself.
   - When `cloud_required` is `false` (template default), the console skips the cloud sign-in door and opens the onboarding checklist directly (**Add a model → Connect mail, calendar, contacts (optional) → Start**, or **Skip setup**).
   - When `cloud_required` is `true`, the first visit shows the **Sign in to nanoMuse** gate backed by `cloud_base_url` (default `https://cloud.nanomuse.cn`), where you register or sign in with an email address or mainland China phone verification code, or click **Use your own API key instead** to bypass sign-in.

## Using nanoMuse

- **Chat**: One main conversation plus side chats, streaming replies, tool-call cards, file attachments (up to `25 MB` per file), and Sentinel approval prompts before sensitive actions.
- **Feed**: Daily briefs, upcoming reminders, deadline cards, and **While you were away** activity summaries.
- **Ideas**: Suggested prompts based on goals, memories, and recent conversations.
- **Goals**: Create and track active goals with categories, target dates, plans, and scheduled check-ins.
- **Library**: Browse, preview, and manage files saved in `/workspace`, including uploaded attachments under `attachments/<date>/`.
- **Settings and Connections**: Configure model providers, custom OpenAI-compatible endpoints, MCP servers, email/calendar/contacts connectors, encrypted vault secret names, Sentinel mode (`ask` / `strict` / `auto`), proactivity, notifications, and UI language (English and 简体中文).

## Scaling

This template runs exactly one StatefulSet replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). nanoMuse stores mutable state in local SQLite databases (`goals.db`, `memory.db`, `reminders.db`, `scheduled-deliveries.db`, `triggers.db`) and JSON/JSONL files under `/data`, and runs its scheduler and approval queue in-process. Both PVCs use `ReadWriteOnce`, so keep one replica and scale vertically.

Adjust CPU and memory on the StatefulSet resource card in Canvas. The validated baseline is `100m` CPU / `25Mi` memory requests and `1` CPU / `256Mi` memory limits. If you run heavy concurrent file uploads, large MCP servers, or switch to the upstream `-browser` image (which bundles Chromium and requires extra memory and `/dev/shm` sizing), step up along the Sealos resource ladder (`2` CPU / `512Mi` or `1024Mi`) and verify zero OOM kills and `< 10%` CFS throttling after a fresh rollout.

Both PVCs start at `1Gi`. Expand `vn-data-<app-name>-0` or `vn-workspace-<app-name>-0` in Canvas when conversation history, logs, or uploaded workspace files approach capacity. Back up data before resizing or replacing volumes.

## Troubleshooting

### Web Console Prompts for Access Token After Opening `#token=`

**Symptoms:** Opening `https://<app-host>.<Sealos domain>/` shows **Connect to your nanoMuse**, or pasting `#token=<token>` into an already-open tab does not enter the app.

**Cause and fix:** The web app reads `#token=` during initial page mount. Open the App card in a new tab, or reload the page once after pasting `#token=<token>` into the address bar. Retrieve the token from the StatefulSet env var `NANOMUSE_SERVER_TOKEN` or Pod logs (`kubectl -n <namespace> logs statefulset/<app-name> --tail=50 | grep '#token='`). Confirm you did not pass `?token=` in the query string, which nanoMuse intentionally rejects with HTTP `401`.

### Pod Is OOMKilled (Exit Code 137) on Large Uploads or Cold Start Throttles

**Symptoms:** Large attachment uploads return HTTP `503`, `kubectl describe pod` reports `OOMKilled` (`exitCode: 137`), or cold startup takes much longer than ~15 seconds.

**Cause and fix:** Live testing showed `128Mi` memory was OOMKilled on a 15MB upload and `500m` CPU throttled `46.92%` of CFS periods during cold start. Keep at least the validated `1` CPU / `256Mi` limits (`100m` / `25Mi` requests). If your attachments routinely reach the `25 MB` limit or multiple heavy MCP tools run together, raise memory to `512Mi` and inspect `/sys/fs/cgroup/memory.events` and `cpu.stat`.

### Chat Replies Do Not Start or "No model yet" Appears in Logs

**Symptoms:** The startup log reports `No model yet`, or the **Start** button on onboarding stays locked behind **Add a model**.

**Cause and fix:** The template ships without model API credentials. Add a provider key via **Connections** in the web console (saved to the encrypted vault and `/data/app-settings.json`), sign in to a nanoMuse Cloud relay under **Account**, or set `llm_provider`, `llm_model`, `llm_base_url`, and `llm_api_key` in the deployment.

### WebSocket Shows "Reconnecting to your nanoMuse…"

**Symptoms:** The UI loads over HTTPS, and a banner stays stuck on **Reconnecting to your nanoMuse…**.

**Cause and fix:** Verify that the secondary `-ws` Ingress exists, shares the exact same host and TLS secret as the root Ingress, and uses `backend-protocol: WS` with `3600` read/send timeouts. Test `kubectl -n <namespace> get ingress | grep <app-name>` and confirm the Pod is `1/1 Ready`.

For upstream behavior and bugs, see the [nanoMuse self-hosting guide](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/docs/self-hosting.md) and [nanoMuse issues](https://github.com/nano-muse/nanoMuse/issues). For platform help, see [Sealos documentation](https://sealos.io/docs).

## License

nanoMuse is licensed under [GPL-3.0-or-later](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/LICENSE). Third-party components and notices are listed in [THIRD_PARTY_NOTICES.md](https://github.com/nano-muse/nanoMuse/blob/v1.0.12/THIRD_PARTY_NOTICES.md). This Sealos template follows the license of the `labring-actions/templates` repository.
