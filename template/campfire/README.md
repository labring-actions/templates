# Deploy and Host Campfire on Sealos

Campfire is a self-hosted collaborative web platform for AI coding agents, with multi-agent sessions, real-time collaboration, permission voting, session replay, scheduled tasks, prompt profiles, environment profiles, and a shared collective-intelligence layer. This Sealos template runs Campfire `v0.4.2` as one StatefulSet replica with persistent storage, password protection, generated HTTPS access, and dedicated WebSocket routing.

![Campfire website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/campfire/website-screenshot.webp)

## About Hosting Campfire

The template creates one Campfire StatefulSet, one `1Gi` ReadWriteOnce volume mounted at `/home/campfire/.campfire`, one ClusterIP Service, two TLS Ingress resources, and one Sealos App entry. The root Ingress publishes the SPA and REST API, while the `/ws` Ingress enables long-lived WebSocket connections for browser sessions, agent processes, and the embedded terminal. The Bun server listens on port `4567` and serves both the production frontend and the API from the same container.

Authentication is enabled by the required `admin_password` input, which is injected as `CAMPFIRE_PASSWORD`. The login page uses a single password field and has no username, email address, signup form, or preseeded default credential. The server issues seven-day session tokens, stores them in `/home/campfire/.campfire/auth.json`, and protects every `/api/*` route and WebSocket upgrade. The template also sets `CAMPFIRE_PUBLIC_URL` to the generated HTTPS origin so share links, invites, gallery cards, and replay links use the public Sealos address.

Campfire keeps sessions, recordings, settings, environment profiles, prompts, agent definitions, webhooks, gallery entries, and collective-intelligence data inside `/home/campfire/.campfire`. The official image includes Bun and the Campfire server, frontend, and WebSocket bridge. Agent CLIs such as Claude Code, Codex, Goose, Aider, OpenHands, OpenClaw, and OpenCode are installed separately; an extended image is required when sessions should execute an agent CLI inside Kubernetes. The template itself provides a faithful standalone deployment of the official image with persistent storage, authentication, probes, and WebSocket support.

## Common Use Cases

- **Private AI engineering workspace**: Run a self-hosted browser workspace for coding-agent sessions with one shared session history, prompt library, and environment configuration.
- **Collaborative agent review**: Invite collaborators, spectators, or reviewers into a live session, share permission votes for risky tool calls, and keep a replayable record of every turn.
- **Governed agent operations**: Centralize provider tokens, environment profiles, scheduled runs, webhooks, and permission policies inside one workspace owned by your team.
- **Session replay and audit**: Record protocol traffic in JSONL, replay sessions at different speeds, fork from earlier messages, and inspect cost and tool-call history.
- **Low-cost persistent control plane**: Start with the validated `100m / 12Mi` requests and `1 / 128Mi` limits while keeping the `1Gi` data claim that preserves configuration and session state.

## Dependencies for Campfire Hosting

- A Sealos workspace able to schedule one Campfire replica at `1` CPU and `128Mi` memory.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/home/campfire/.campfire`.
- A public HTTPS hostname for the generated TLS Ingress, WebSocket connection, and `CAMPFIRE_PUBLIC_URL`. Sealos supplies the hostname and wildcard certificate.
- A modern browser with WebSocket support for the Campfire UI, session timeline, collaboration features, and replay controls.
- Outbound HTTPS access from the Pod to configured model providers and integrations such as Anthropic, OpenAI, OpenRouter, Ollama, GitHub, or Linear.
- A strong random `admin_password` of at least 16 characters. The server accepts a minimum of 4 characters through the `CAMPFIRE_PASSWORD` environment variable.
- An extended image with at least one supported agent CLI plus its API or OAuth credentials when live agent execution is required. The official image ships without those CLIs.

### Deployment Dependencies

- [Campfire official website](https://the-campfire.dev/) - Product overview, feature reels, and quickstart.
- [Campfire GitHub repository](https://github.com/stretchcloud/campfire) - Source code, releases, issues, and feature documentation.
- [Campfire v0.4.2 README](https://github.com/stretchcloud/campfire/blob/v0.4.2/README.md) - Full feature reference, authentication behavior, environment variables, and Docker guidance.
- [Official Docker Compose file](https://github.com/stretchcloud/campfire/blob/v0.4.2/docker-compose.yml) - Single-service topology, port `4567`, and the `/home/campfire/.campfire` volume.
- [Official Dockerfile](https://github.com/stretchcloud/campfire/blob/v0.4.2/Dockerfile) - Bun production runtime, non-root user, exposed port, and upstream Docker health check.
- [Campfire security guide](https://github.com/stretchcloud/campfire/blob/v0.4.2/SECURITY.md) - Authentication, password protection, and deployment hardening recommendations.
- [Campfire license](https://github.com/stretchcloud/campfire/blob/v0.4.2/LICENSE) - MIT license text.
- [Campfire GitHub issues](https://github.com/stretchcloud/campfire/issues) - Upstream bugs, agent CLI behavior, and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/campfire`)**: Defines the title, website, repository, localized descriptions, README links, icon, screenshot, generated `app_name`, generated `app_host`, and the required `admin_password` input with a Simplified Chinese description.
- **Campfire StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, fixed single-replica Launchpad annotations, and one Campfire container. StatefulSet identity keeps the ReadWriteOnce storage claim attached to a stable Pod identity.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/stretchcloud/campfire:0.4.2@sha256:ef141ff1cde8980af10f076eb5b48ae5193c5798d2e82cb57947e41d9500ced4`, listens on `4567/tcp`, serves the built SPA, REST API, and WebSocket bridge, and stores durable state under `/home/campfire/.campfire`.
- **Persistent volume (`vn-homevn-campfirevn-campfire-${{ defaults.app_name }}-0`)**: A `volumeClaimTemplates` claim named `vn-homevn-campfirevn-campfire` requests `1Gi` ReadWriteOnce from `openebs-backup`, mounts at `/home/campfire/.campfire`, and survives Pod replacement when the application name stays unchanged.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service publishes `80/tcp` and forwards traffic to the named `http` port on `4567`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` to the Service with managed TLS, HTTPS redirect, a `32m` body limit, 64k request and proxy buffers, HTTP/1.1 upstream support, disabled proxy buffering, 300-second proxy read and send timeouts, and 30-day caching for scripts, styles, and images.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: Publishes the `/ws` path on the same HTTPS host with `backend-protocol: WS`, upgrade headers, disabled proxy buffering, and 3600-second read and send timeouts. This ingress carries `/ws/browser/:sessionId`, `/ws/cli/:sessionId`, and `/ws/terminal/:terminalId` traffic.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: One StatefulSet with one Pod, one `1Gi` PVC, one Service, two Ingress resources, one App entry, and one user input. The template creates no KubeBlocks database, Redis, message broker, object-storage bucket, init container, or background Job.

**Configuration:**

- **Image and port**: `ghcr.io/stretchcloud/campfire:0.4.2@sha256:ef141ff1cde8980af10f076eb5b48ae5193c5798d2e82cb57947e41d9500ced4` with `imagePullPolicy: IfNotPresent`. The container listens on `0.0.0.0:4567`.
- **Public routing**: The public HTTPS origin reaches the Service on port `80`, which forwards to the named `http` port on `4567`. `/ws` uses the dedicated WebSocket Ingress, while `/` and `/api/*` use the root Ingress.
- **Runtime variables**: `NODE_ENV=production`, `PORT=4567`, `CAMPFIRE_PASSWORD=${{ inputs.admin_password }}`, and `CAMPFIRE_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Administrator input**: The required `admin_password` input becomes the container's `CAMPFIRE_PASSWORD`. Use a strong random value of at least 16 characters; the login endpoint compares passwords in constant time and accepts the configured value directly. The template contains no default password.
- **Authentication boundary**: When `CAMPFIRE_PASSWORD` is set, all `/api/*` routes require `Authorization: Bearer <token>` or `?token=<token>`, and WebSocket upgrades require `?auth_token=<token>` or the `Authorization` header. `/api/auth/status` remains public so health probes and the login page can read auth state.
- **Session tokens**: Successful login returns a random token and stores its SHA-256 digest with a timestamp in `/home/campfire/.campfire/auth.json`. Tokens expire after seven days, survive Pod replacement, and remain valid until expiry or logout. The browser keeps the active token in `localStorage`.
- **Public origin**: `CAMPFIRE_PUBLIC_URL` sets the generated origin for share links, invitation links, gallery replay URLs, and webhook-derived links. Keep it aligned with `defaults.app_host` and `SEALOS_CLOUD_DOMAIN`.
- **Persistence layout**: `/home/campfire/.campfire` holds `auth.json`, `sessions/`, `recordings/`, `envs/`, prompts, settings, agent profiles, webhooks, gallery state, and `memory/lancedb` collective-intelligence data. The container has no other persistent mount.
- **Health probes**: Startup, readiness, and liveness call `GET /api/auth/status` on the named `http` port. Startup runs every 5 seconds with failure threshold `60` (a 300-second window), readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`. The endpoint returns HTTP `200` with `enabled`, `hasPassword`, `activeSessions`, and `isLoggedIn`.
- **Upstream health-check difference**: The official Dockerfile uses `GET /api/sessions` for Docker `HEALTHCHECK`. With password authentication enabled, that endpoint returns HTTP `401` without a bearer token. Kubernetes probes in this template use `/api/auth/status` so they stay reachable while password protection remains active.
- **Recording behavior**: Protocol recording is enabled by default (`CAMPFIRE_RECORD=1`), writes JSONL files under `/home/campfire/.campfire/recordings`, and auto-rotates at `100000` lines (`CAMPFIRE_RECORDINGS_MAX_LINES`).
- **Rate limiting**: `/api/*` responses carry `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. The default policy allows `120` requests per `60`-second window (`CAMPFIRE_RATE_LIMIT_MAX`, `CAMPFIRE_RATE_LIMIT_WINDOW_MS`) and returns HTTP `429` with `Retry-After` when exceeded.
- **Runtime identity**: The Pod runs as non-root UID/GID/fsGroup `999` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Agent CLI boundary**: The official production image installs Bun and Campfire dependencies, while agent CLI binaries remain external. A live session shows `Disconnected` and logs `[cli-launcher] Binary "claude" not found in PATH` until an extended image supplies a supported CLI and credentials.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Campfire StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-18 tested the resource ladder from a clean rollout. A `200m / 128Mi` tier failed the CPU headroom policy with `51.85%` cold-start CFS throttling (`14/27` periods). The `500m / 128Mi` tier completed actions with zero OOM kills and a `26.4Mi` memory peak, while cold-start throttling varied from `7.14%` to `23.08%` across fresh rollouts and failed the 10% threshold on the final template run. The selected `1` CPU / `128Mi` tier, with `100m / 12Mi` requests, reached Ready in `8.3s` on a bound volume, recorded `0%` cold-start throttling (`0/9`) and `0%` window throttling (`0/301`), peaked at `0.0391` CPU cores and `28.1Mi` memory, passed login, wrong-password `401`, prompt create/delete, environment profile create/delete, settings, and authenticated session checks across the cold start, actions, and 72-second stability window, and finished with zero OOM kills and zero restarts. The earlier `500m / 256Mi` tier settled near `28Mi` memory and also showed zero steady-state throttling, confirming that memory demand is low while CPU headroom controls reliable cold starts.

## Why Deploy Campfire on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, persistent storage, public HTTPS, and operations layer for a self-hosted Campfire control plane:

- **One-click deployment**: Create the StatefulSet, persistent volume claim, Service, root and WebSocket Ingress resources, and App entry from one template.
- **Managed Kubernetes foundation**: Let Sealos handle StatefulSet rollout status, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS and WebSocket access**: Use the generated hostname and certificate for the SPA, API, collaboration invites, and long-lived agent connections.
- **Persistent storage**: Keep sessions, recordings, prompts, environment profiles, provider settings, and the auth database on a `1Gi` claim that survives Pod replacement.
- **Pay-as-you-go resources**: Start from the validated `100m / 12Mi` request and `1 / 128Mi` limit profile, then raise CPU, memory, or storage for heavier agent workloads and longer session retention.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, logs, events, PVCs, Service endpoints, and both Ingress resources inside the same Sealos workspace.

## Deployment Guide

1. Open the [Campfire template](https://sealos.io/products/app-store/campfire) and click **Deploy Now**.
2. Keep the generated application name and public host, enter a strong random `admin_password` of at least 16 characters, and submit the deployment.
3. A typical deployment completes in 2-3 minutes. First-time deployment includes image pull and volume binding; follow the StatefulSet, Pod, PVC, Service, Ingresses, and App resources in Canvas.
4. Wait for the StatefulSet Pod to report `1/1 Running` with zero restarts and the `1Gi` claim to report `Bound`.
5. Open the App card or generated HTTPS address. Enter the supplied `admin_password` on **Enter password to continue** and click **Sign In**.
6. If the **Campfire setup wizard** appears, complete **Get Started** or click **Skip setup — I'll configure later in Settings**. Open **Settings → Providers** to add Claude, OpenAI, or Anthropic tokens when an extended agent image is in use.
7. Open **Prompts** in the left navigation, click **+ New Prompt**, save a prompt, and confirm it appears in the Prompt Library. Open **Settings → Environments → Manage**, click **New Profile**, create a profile with one variable, and confirm the profile appears.
8. Open **New Session** and verify the session panel and WebSocket connection. The default official image logs `[cli-launcher] Binary "claude" not found in PATH` and shows `Disconnected` because agent CLIs are absent; use an extended image with at least one supported CLI and its credentials for live agent execution.
9. Replace the Pod with the same application name and confirm the authenticated browser session, prompt, environment profile, and saved session remain present after recovery.
10. Run the health and permission checks below, then inspect the Pod log for persistent tracebacks or crash loops.
11. Before relying on the instance for production data, confirm the `1Gi` claim health and configure a backup routine.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. The first screen is **Campfire** with **Enter password to continue**. The credential comes from the required `admin_password` input and is supplied to the container as `CAMPFIRE_PASSWORD`. The template ships no default credential, no username field, no account registration, and no email recovery flow.

1. Open the generated HTTPS URL.
2. Enter the exact `admin_password` value supplied during deployment and click **Sign In**.
3. A correct password returns a session token and opens the Campfire workspace; an incorrect password stays on the login page with **Invalid password** and HTTP `401`.
4. If the setup wizard appears, click **Get Started** to configure initial providers or **Skip setup — I'll configure later in Settings** to continue.
5. Use the session sidebar for new sessions, prompts, environments, gallery entries, webhooks, recordings, agents, and router or collective features. The browser stores the token in `localStorage` and attaches it to API and WebSocket requests.

To rotate the password, update the `admin_password` input or the StatefulSet's `CAMPFIRE_PASSWORD` environment value and restart the Pod. `CAMPFIRE_PASSWORD` takes priority over the password saved in `auth.json`, so the environment value is the effective login password for this template. Existing seven-day tokens remain in `auth.json` until expiry; sign out, clear active sessions, or replace the `auth.json` session list when immediate token revocation is required.

The server also records the last known auth configuration in `/home/campfire/.campfire/auth.json`. Because the environment variable takes precedence, changing the Security tab in Settings does not override `CAMPFIRE_PASSWORD`. Rotate the password through the deployment input and Pod restart, and keep the environment value in a password manager. If the password is lost, update `CAMPFIRE_PASSWORD` in the StatefulSet or redeploy with a new `admin_password`, then restart the Pod.

## Using Campfire

### Sessions, agent backends, and WebSocket collaboration

The home screen opens **New Session**, where you choose a backend, model, working directory, permission mode, and environment profile. When an agent CLI is available in the container, browser and CLI WebSocket connections meet at `/ws/browser/:sessionId` and `/ws/cli/:sessionId`, and the embedded terminal uses `/ws/terminal/:terminalId`. Live validation confirmed the browser WebSocket connected as `role=owner` through the `/ws` Ingress.

The official image intentionally excludes agent CLIs. Upstream documents seven supported backends: Claude Code, Codex, Goose, Aider, OpenHands, OpenClaw, and OpenCode. To run live sessions on Sealos, build an extended image that starts from `ghcr.io/stretchcloud/campfire:0.4.2`, installs the CLI package required by the chosen backend, and stores its API key, OAuth token, or model endpoint configuration in the deployment environment or Settings → Providers. Keep the agent binary on `PATH` for UID `999`.

Campfire records protocol traffic as JSONL under `/home/campfire/.campfire/recordings`, supports replay at multiple speeds, and can fork a session from an earlier message. Collaboration invites follow the upstream `/#/join/<token>` route; valid invite tokens grant collaborator or spectator access and bypass the main password for that session while the invite remains valid.

### Prompt library and environment profiles

The **Prompt Library** stores reusable prompts globally or per project. In live validation, **+ New Prompt** saved `Sealos QA Prompt` and displayed its global scope and content after a Pod replacement. The composer can insert saved prompts with `@`.

**Settings → Environments** stores named sets of environment variables for new sessions. In live validation, **New Profile** created the `Sealos QA` profile with `SEALOS_QA_MODE=persisted`; the profile survived Pod replacement. Environment profiles take precedence over provider tokens stored in Settings when a variable name overlaps.

### Settings, providers, and API keys

The Settings workspace contains General, Providers, API Keys, Memory, Security, Notifications, Appearance, and Updates tabs. **Providers** injects Claude Code OAuth tokens, OpenAI API keys, and Anthropic API keys into matching agent sessions. **API Keys** stores an OpenRouter key for automatic session naming and an optional Moltbook key for gallery publishing. **Security** reports auth status and active session count; with this template, `CAMPFIRE_PASSWORD` remains authoritative.

Data tools include **Environments**, **Scheduled**, **Gallery**, **Webhooks**, and **Recordings**. Configuration tools include **Adapters**, **Commands**, **Agents**, **Prompts**, **Skills**, **Integrations**, **Memory**, **Router**, **Collective**, and **ClawHub**. These views load without a backend CLI and are useful for configuring an instance before attaching an agent-capable image.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/auth/status
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/sessions
curl -s -X POST https://<app-host>.<Sealos domain>/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"<admin_password>"}'
```

`GET /api/auth/status` returns HTTP `200` with `"enabled":true` and `"hasPassword":true`. An unauthenticated `GET /api/sessions` returns HTTP `401`. A correct `POST /api/auth/login` returns HTTP `200` with a token, and an incorrect password returns HTTP `401`. Use the token as `Authorization: Bearer <token>` for API calls and `?auth_token=<token>` on WebSocket URLs.

Inspect cluster state and logs with:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

A healthy startup log shows session persistence, recording initialization, `Server running on http://localhost:4567`, the CLI and browser WebSocket routes, and probe responses from `/api/auth/status`. An agent-capable deployment additionally shows the selected backend binary starting; the default image shows `Binary "claude" not found in PATH` when a session requests Claude.

## Data Persistence and Backup

All durable state lives in `/home/campfire/.campfire` on the `1Gi` ReadWriteOnce PVC. This includes authentication and token digests in `auth.json`, persisted sessions, JSONL recordings, environment profiles, prompts, settings, provider configuration, agent profiles, webhooks, gallery entries, and the local LanceDB memory store under `memory/lancedb`. Replacing the Pod, restarting the StatefulSet, or upgrading the image with the same application name reuses the claim.

Campfire has no built-in cluster backup controller in this template. Before an upgrade or storage expansion, stop writes by scaling the StatefulSet to zero or waiting for an idle window, snapshot the `1Gi` claim with the cluster's volume snapshot mechanism, then restore the snapshot and recreate the Pod. Keep the exact image digest, application name, and `admin_password` source with the backup metadata. The `1Gi` claim fits a personal low-load workspace; monitor growth in Canvas when recordings, long sessions, gallery artifacts, or collective-memory data accumulate, and expand the claim through its StorageClass before it fills. Recordings auto-rotate at `100000` lines by default, so lower `CAMPFIRE_RECORDINGS_MAX_LINES` or disable recording with `CAMPFIRE_RECORD=0` when disk usage matters more than replay depth.

## Scaling

This template fixes Campfire to one replica through `spec.replicas: 1` and matching Launchpad minimum and maximum replica annotations. The application stores its state in one ReadWriteOnce volume, uses local files and an embedded LanceDB store, and keeps WebSocket bridges and agent processes bound to the same container. Horizontal scaling would split session state and WebSocket ownership across replicas, so use the single-replica topology and scale vertically.

Scale through the StatefulSet resource card. The validated low-load profile uses `cpu: 100m`, `memory: 12Mi` requests and `cpu: 1`, `memory: 128Mi` limits. Raise one dimension by one Sealos ladder step at a time, restart the rollout, and repeat login, prompt and environment actions, a browser session check, `/api/auth/status`, log inspection, OOM checks, CFS throttling measurements, and a 60-second stability window. When you install agent CLIs and run real coding sessions, image builds, or large context streams, increase memory to `256Mi` or `512Mi` and CPU to `2` as needed, then revalidate the workload. Expand the `1Gi` claim through its StorageClass after a backup when session recordings or repository work grows.

## Troubleshooting

### Sign-in returns HTTP 401 or rejects the supplied password

Confirm the exact value passed to the deployment's `admin_password` input and compare it with the StatefulSet environment variable:

```bash
kubectl -n <namespace> get statefulset <app-name> \
  -o jsonpath='{.spec.template.spec.containers[0].env[?(@.name=="CAMPFIRE_PASSWORD")].value}'
```

The field is case-sensitive and accepts the configured value directly. After updating the input or environment variable, restart the Pod so Bun reads the new value. The login page also shows **Set via CAMPFIRE_PASSWORD env var or Settings**. If you changed or disabled authentication through Settings, remember that `CAMPFIRE_PASSWORD` takes priority over the saved `auth.json` configuration. Existing tokens remain valid until they expire unless you log out or clear the session entries in `auth.json`.

### A new session shows Disconnected and the log says `Binary "claude" not found`

The official Campfire image includes the server and browser UI but omits agent CLIs. Inspect the Pod log:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -E 'cli-launcher|Binary|ws-bridge'
```

`[ws-bridge] Browser connected ... role=owner` confirms the WebSocket bridge works; `[cli-launcher] Binary "claude" not found in PATH` identifies the missing backend binary. Build an extended image from the pinned `0.4.2` digest, install a supported CLI as a package visible in `PATH`, inject its API or OAuth credential, and redeploy the StatefulSet with that image. Alternatively, keep the default image for configuration and review workflows that do not launch an agent process.

### WebSocket connections fail behind the Ingress or drop after a short time

Confirm that both Ingress resources exist: the root ingress for `/` and `/api/*`, and the `-ws` ingress for `/ws`. The WebSocket ingress must use `nginx.ingress.kubernetes.io/backend-protocol: WS`, HTTP/1.1 upgrade headers, and long read and send timeouts. A healthy browser connection writes `Browser connected` to the Pod log and receives events on `/ws/browser/<sessionId>`. When placing another proxy in front of Sealos, preserve `Upgrade`, `Connection`, `X-Forwarded-Proto`, and long idle timeouts. With password auth enabled, append `?auth_token=<session-token>` to the WebSocket URL or send `Authorization: Bearer <session-token>`.

### The Pod is OOMKilled, restarts, or is throttled during cold start

Inspect Pod status and events:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

The validated `1` CPU / `128Mi` profile produced zero OOM kills and zero restarts in the final 72-second run. The `200m` tier failed at `51.85%` cold-start throttling, and `500m` showed variable cold-start throttling across fresh rollouts. Keep at least `1` CPU for the default image. If an extended image adds Claude, Codex, Goose, Aider, or heavy build tools, memory and CPU demand can rise substantially; raise limits to `2` CPU and `512Mi` or higher, restart, and repeat the 60-second stability test.

### The PVC stays Pending or Campfire cannot write to `/home/campfire/.campfire`

Check the claim and its StorageClass:

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pvc <pvc-name>
```

The template requests `1Gi` ReadWriteOnce on `openebs-backup` and mounts it at `/home/campfire/.campfire`. Ensure the cluster exposes that StorageClass and enough capacity. The Pod runs as non-root UID/GID/fsGroup `999` with `fsGroupChangePolicy: OnRootMismatch`; if you change the security context or image user, ensure the data directory is writable by the new UID/GID. Avoid deleting the PVC while diagnosing, because it stores `auth.json`, settings, prompts, environments, and sessions.

### Docker health check returns 401 after password auth is enabled

The upstream Dockerfile runs `curl -f http://localhost:4567/api/sessions`, and `/api/sessions` correctly returns HTTP `401` without a bearer token when `CAMPFIRE_PASSWORD` is set. The Kubernetes template avoids this conflict by probing the public `/api/auth/status` endpoint for startup, readiness, and liveness. If you run the image in plain Docker or a separate orchestrator with authentication enabled, change the health check to `GET /api/auth/status` or supply a valid token.

### API requests return HTTP 429 Too Many Requests

Campfire rate-limits `/api/*` to `120` requests per `60`-second window by default. The response includes `Retry-After` plus `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Wait for the window to reset or increase `CAMPFIRE_RATE_LIMIT_MAX` on the StatefulSet when automation requires a higher burst rate. Keep the limit bounded on internet-facing deployments to reduce brute-force risk against the shared login password.

### Getting Help

Review the [Campfire v0.4.2 README](https://github.com/stretchcloud/campfire/blob/v0.4.2/README.md), the [security guide](https://github.com/stretchcloud/campfire/blob/v0.4.2/SECURITY.md), and the [official website](https://the-campfire.dev/). For upstream product bugs, unsupported agent backends, or browser errors, open an issue in the [Campfire GitHub repository](https://github.com/stretchcloud/campfire/issues) with the Campfire version, selected backend, Pod log excerpt, and reverse-proxy details.

## License

Campfire is released under the [MIT License](https://github.com/stretchcloud/campfire/blob/v0.4.2/LICENSE). Review the upstream license and the licenses of any agent CLI, model provider, or integration you add to an extended image before redistribution or production use.
