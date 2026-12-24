# Deploy and Host humux on Sealos

humux is a self-hosted personal AI agent that combines a web administration console, persistent conversations and memory, multi-provider LLM support, Telegram/email/calendar/contacts integrations, scheduled jobs, encrypted secrets vaults, and a coding workspace in one application. This Sealos template runs humux `v0.47` as one StatefulSet replica with a `1Gi` persistent volume, a generated HTTPS address, and a public base URL for artifacts and secure links.

![humux website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/humux/website-screenshot.webp)

## About Hosting humux

The template creates one humux StatefulSet, one `1Gi` ReadWriteOnce volume mounted at `/app/data`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The Python FastAPI server listens on port `8000` and serves the setup wizard, `/login`, the HTMX/Alpine.js admin dashboard, the agent lifecycle API, and the artifact routes from the same container. The `HUMUX_BASE_URL` environment variable is set to the generated HTTPS origin so secure secret links and published web artifacts use the public Sealos address.

On first boot the application starts in setup-only mode at `/setup`. The wizard stores configuration in SQLite databases and creates the admin credential used by `/login`. The template uses the official image's local SQLite and local filesystem mode; KubeBlocks databases, Redis, object storage, and the optional Docker Compose sidecars for browser automation, embeddings, speech-to-text, text-to-speech, and SearXNG are not deployed. The image already bundles its local embedding model under `/app/models`, and provider keys, bot tokens, email accounts, calendars, search, and browser CDP endpoints can be configured later in the admin UI.

## Common Use Cases

- **Personal AI agent control plane**: Run a private home for one or more agent identities with persistent conversation history, long-term memory, skills, permissions, and scheduled tasks.
- **Multi-model assistant**: Connect Anthropic, OpenAI, Grok, Google, DeepSeek, or OpenRouter providers and switch models without changing the deployment topology.
- **Messaging and daily-office automation**: Route Telegram, email, calendar, and contact workflows through an agent that applies explicit `ALWAYS`, `ASK`, and `NEVER` permission rules.
- **Encrypted credential management**: Keep provider keys and login secrets in machine-key or admin-password vaults instead of pasting them into prompts or configuration files.
- **Low-cost self-hosted lab and personal workspace**: Start with the validated personal low-load resources, keep all state on one persistent volume, and use the built-in coding workspace tools for file and repository tasks.

## Dependencies for humux Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `2` CPU and `256Mi` memory limits.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/app/data`.
- A public HTTPS hostname and wildcard certificate provided by Sealos for the TLS Ingress and generated `HUMUX_BASE_URL`.
- A modern browser with JavaScript enabled for the setup wizard, admin dashboard, HTMX partial updates, and local storage of the admin token.
- Outbound HTTPS access to model providers and any optional integrations you configure, such as Anthropic, OpenAI, OpenRouter, Telegram, Tavily, or GitHub.
- A password manager or secure note for the admin password generated during the first-run wizard and for the `/app/data/master.key` machine key created on the Secrets step.

### Deployment Dependencies

- [humux official website](https://humux.dev/) - Product overview, positioning, and project information.
- [humux GitHub repository](https://github.com/mattmezza/humux) - Source code, releases, issues, and documentation.
- [humux v0.47 README](https://github.com/mattmezza/humux/blob/v0.47/README.md) - Feature list, architecture, admin UI, providers, memory, tools, and setup overview.
- [humux documentation](https://docs.humux.dev/) - Official admin UI, deployment, configuration, agents, memory, permissions, secrets, scheduler, voice, and workspace guides.
- [Official Docker Compose file](https://github.com/mattmezza/humux/blob/v0.47/humux/docker-compose.yml) - Single-agent topology, `/app/data` volume, port `8000`, and optional sidecar profiles.
- [Official Dockerfile](https://github.com/mattmezza/humux/blob/v0.47/humux/Dockerfile) - Python 3.14 runtime, humux non-root user, bundled CLI tools, and `/app` layout.
- [Deployment guide](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/deployment.mdx) - Docker deployment, volume layout, persistence, and security considerations.
- [Configuration reference](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/configuration.mdx) - Environment variables, config sections, and dual-layer SQLite configuration.
- [humux license](https://github.com/mattmezza/humux/blob/v0.47/LICENSE) - MIT license text.
- [humux GitHub issues](https://github.com/mattmezza/humux/issues) - Upstream bug reports, feature requests, and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/humux`)**: Defines the English and Chinese metadata, official website, GitHub repository, icon, website screenshot, generated `app_name`, generated `app_host`, and the Sealos App entry. The template defines no user inputs; the application's own setup wizard collects initial identity, provider, and admin credentials.
- **humux StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, single-replica Launchpad min/max annotations, a stable StatefulSet identity, and one container named after the generated application name. The StatefulSet keeps the ReadWriteOnce data claim attached to the same workload identity across Pod replacement.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/mattmezza/humux:v0.47@sha256:4299c9e475a3f265c4d08a594bfef8338323c83c20c7b015d000b92010f24997`, listens on `8000/tcp` with the named `http` port, runs as UID/GID `10001`, and mounts the persistent volume at `/app/data`. The image includes the Python agent, FastAPI admin server, HTMX/Alpine.js templates, SQLite libraries, bundled embedding model, and coding toolchains described by upstream.
- **Persistent volume claim (`vn-appvn-data-${{ defaults.app_name }}-0`)**: The `volumeClaimTemplates` entry named `vn-appvn-data` requests `1Gi` ReadWriteOnce from `openebs-backup`, carries the standard application and Launchpad labels, and mounts at `/app/data`. It stores `config.db`, `agents.db`, `skills.db`, `jobs.db`, `master.key`, and other runtime state; changing only the Pod preserves the claim.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `8000`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, 64k request/proxy buffers, HTTP/1.1 upstream, disabled proxy buffering, 300-second read and send timeouts, and 30-day caching for scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet with one Pod, one `1Gi` PVC, one Service, one Ingress, and one App entry. The template creates no KubeBlocks cluster, Redis, message broker, ObjectStorageBucket, Secret, ConfigMap, init container, or Job.

**Configuration:**

- **Image and port**: `ghcr.io/mattmezza/humux:v0.47@sha256:4299c9e475a3f265c4d08a594bfef8338323c83c20c7b015d000b92010f24997` with `imagePullPolicy: IfNotPresent`. The Uvicorn server listens on `0.0.0.0:8000` and exposes `/health`, `/setup`, `/login`, `/admin`, and the API routes.
- **Runtime variables**: `PORT=8000`, `PYTHONUNBUFFERED=1`, and `HUMUX_BASE_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. `HUMUX_BASE_URL` is injected into artifact links, secure secret request links, and other generated public URLs.
- **Public routing**: The root TLS Ingress forwards all paths to the Service on port `80`, which forwards to `http` on port `8000`. The Ingress applies TLS, proxy buffering settings, 300-second timeouts, and static-asset caching; the application itself receives plain HTTP from the cluster ingress controller.
- **First-run behavior**: With empty `/app/data`, the process starts in setup-only mode and `/` redirects to `/setup`. The wizard walks through Welcome, LLM, Identity, Agent, Telegram, Email, Calendar, Search, Browser, Image generation, Admin Password, Secrets vault, and Done. Optional provider and integration steps can be left blank; the wizard saves values to `/app/data/config.db`.
- **Admin credential lifecycle**: On the **Admin Password** wizard step, click **Generate random key** to create a 48-character hexadecimal password or paste your own value, then save it before continuing. The wizard writes it temporarily as `admin.api_key` and stores it in browser `localStorage`; on the first Pod restart, `ensure_admin_password()` migrates it to `admin.password_hash` and `admin.password_salt` and removes `admin.api_key`. From that point, admin partials and API routes require `Authorization: Bearer <admin password>`.
- **Authentication boundary**: `/health`, `/setup`, `/login`, static assets, and the HTML shells for `/admin` remain publicly reachable. Protected data routes such as `/partials/dashboard`, `/partials/status`, `/agent/status`, `/agents`, `/skills`, `/permissions`, and `/jobs` return HTTP `401` without the correct bearer token and HTTP `200` with it. `/openapi.json` and `/docs` return HTTP `404` in this release.
- **Secrets vaults**: The wizard's **Secrets vault** step can create `/app/data/master.key` with **Generate & save key**. That key encrypts the infra vault used for provider keys and bot tokens at boot; it is distinct from the admin login password. Agent/login secrets use an envelope-encrypted data key wrapped by a key derived from the admin password, so the password must be retained separately. Live validation generated both the admin password and `master.key`.
- **Persistence layout**: `/app/data` contains `config.db` (identity, admin hashes, agent configuration, permissions, jobs, vault metadata), `agents.db` (agent definitions), `skills.db` (seed and user skills), `jobs.db` (scheduled jobs), and `master.key` (`0600` permissions). Conversation history, memory databases, installed skills, workspace files, and Go module/build caches also live under `/app/data` when used. No other persistent mount is defined.
- **Timezone**: The template does not set a container `TZ`; the setup wizard stores the selected agent timezone (validated with `Asia/Shanghai`) in `config.db` and the UI formats agent activity with that timezone.
- **Health probes**: Startup, readiness, and liveness call `GET /health` on the named `http` port. Startup runs every 5 seconds with failure threshold `60` (up to a 300-second startup window), readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Health response nuance**: `/health` returns HTTP `200` with `{"status":"ok","setup_complete":true,"agent_running":false}` when no messaging channel is connected, because upstream sets `agent_running` from the presence of active channels. With no Telegram or WhatsApp channel configured, `/agent/status` still reports `{"running":true,"status":"RUNNING","channels":[],"scheduler_jobs":1}` after authentication.
- **Security context**: The Pod runs as non-root UID/GID/fsGroup `10001` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Optional integrations**: The template runs only the main image. Browser automation requires a separately deployed CDP target configured under Tools; Whisper/faster-whisper or an external STT endpoint, Kokoro TTS, SearXNG, Telegram, email, CalDAV, and image generation are configured in the admin UI rather than provisioned as extra pods. Live logs showed the expected informational warnings `Web search disabled` and `faster-whisper not installed and no stt_api_base_url — STT unavailable` while the core agent remained healthy.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| humux StatefulSet | 200m | 2 | 25Mi | 256Mi | 1Gi ReadWriteOnce |

Live Sealos resource tuning on 2026-12-18 rolled the Pod from cold start through authentication, admin page access, skill create/get/delete, permission create/delete, scheduled job create/pause/delete, missing-route checks, and a 60-second stability window. The initial `500m / 256Mi` tier failed CPU headroom with a `0.5169`-core sampled peak and `31.6%` CFS throttling; `1 / 256Mi` also hit the cold-start limit with `14.81%` initial CFS throttling (`4/27` periods). The `2 / 128Mi` tier was terminated with `OOMKilled` (`exitCode: 137`, `restartCount: 1`) during representative operations, proving that `128Mi` is insufficient. The selected `2 / 256Mi` tier, with `200m / 25Mi` requests, reached Ready in about `14.1s` on a bound volume, recorded a `1.3335`-core peak (`66.7%` of the 2-core limit, below the 70% headroom bound), `3/384` CFS throttled periods (`0.78%`, below the 10% bound), `0/33` cold-start throttled periods, and a `166.86Mi` memory peak, with zero OOM kills, zero restarts, zero readiness flaps, and no error tracebacks.

## Why Deploy humux on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, supplying the compute, storage, public HTTPS, and operations layer for a self-hosted personal agent:

- **One-click deployment**: Create the StatefulSet, persistent volume claim, Service, TLS Ingress, and App entry from a single template.
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rolling updates, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS and generated origins**: Receive a certificate-backed hostname for the setup wizard, admin console, login page, secure secret links, and published web artifacts.
- **Persistent storage**: Keep configuration, agents, skills, jobs, vault metadata, and `master.key` on a `1Gi` claim that survives Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `200m / 25Mi` requests and `2 / 256Mi` limits, then raise CPU, memory, or storage as tools, model workloads, or retained history grow.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same Sealos workspace and resource cards.

## Deployment Guide

1. Open the [humux template](https://sealos.io/products/app-store/humux) and click **Deploy Now**.
2. Keep the generated application name and public host, and submit the deployment. The template has no extra deployment inputs because humux collects its initial configuration in the built-in setup wizard.
3. A typical deployment completes in 2-3 minutes. After deployment, use Canvas to follow the StatefulSet, Pod, PVC, Service, Ingress, and App resources while the image is pulled and the claim binds.
4. Wait for the StatefulSet Pod to report `1/1 Running` with zero restarts and the `1Gi` claim to report `Bound`.
5. Open the App card or generated HTTPS address. Before setup, `/` redirects to `/setup`.
6. Complete the **Agent Setup** wizard. On **Admin Password**, click **Generate random key** (or paste your own password) and save it immediately; on the optional **Secrets vault** step, click **Generate & save key** to create `/app/data/master.key`. Click **Finish**, then **Start agent**.
7. Restart the Pod once with the same application name, for example `kubectl -n <namespace> rollout restart statefulset/<app-name>`, and wait for it to become Ready. This converts the wizard's `admin.api_key` into a salted password hash and enables bearer authentication on the admin API.
8. Open `https://<app-host>.<Sealos domain>/login`, enter the saved admin password, and click **Log in**. A wrong password shows **Invalid API key**; the correct password opens `/admin?tab=overview` and shows the agent as **RUNNING**.
9. Open **Skills**, click **Create new skill**, save a skill, and confirm it appears in the list. Open **Permissions**, click **+ Add rule**, add a rule, and confirm it appears. Open **Jobs**, click **+ Add new job**, save a job, and confirm it appears with a next-run time.
10. Run the health and permission checks below, then inspect the Pod log for persistent tracebacks or crash loops.
11. Before storing production data, confirm the PVC health and establish a backup routine for `/app/data`, your admin password, and `master.key`.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. After setup is complete, `/` redirects to `/admin`, and the dedicated sign-in page is `https://<app-host>.<Sealos domain>/login`. There is no username field, no default account, no public registration, and no email-based password reset. The credential is the **Admin Password** created on the wizard's **Admin Password** step: clicking **Generate random key** produces a 48-character hexadecimal password, and the value is shown only on that step, so save it before leaving.

The wizard temporarily stores the password as `admin.api_key`. Before the first Pod restart after setup, the admin endpoints may not yet enforce bearer authentication. Restart the StatefulSet Pod immediately after completing the wizard: on boot, humux replaces `admin.api_key` with `admin.password_hash` and `admin.password_salt`, deletes the plaintext key, and requires the password on protected admin routes. The first restart also automatically starts the agent because `setup_complete` is true.

1. Complete the setup wizard, click **Finish**, and click **Start agent**.
2. Restart the Pod once and wait for `1/1 Running` with zero restarts.
3. Open `/login` and paste the saved admin password into **Admin password**.
4. Click **Log in**. A correct value stores `admin_api_key` in the browser's `localStorage` and navigates to `/admin?tab=overview`; an incorrect value shows **Invalid API key** and returns HTTP `401` from the authentication check.
5. Use the navigation bar to open **Overview**, **Agents**, **LLM**, **Tools**, **Permissions**, **Skills**, **Jobs**, **Vaults**, **Inspect**, and **Admin**.

To rotate the password, open **Admin → Change password**, enter the current password, the new password, and the confirmation, and click **Update password**. This updates the stored hash and re-wraps the agent vault data key. There is no email recovery flow; keep the password and a PVC backup in a secure place. The **Secrets vault** machine key (`master.key`) is separate from the admin password and protects infrastructure secrets at boot.

## Using humux

### First-run setup and agent control

The setup wizard is intentionally lightweight for a first deployment: provider keys, Telegram, email, calendar, search, browser, and image generation can all be configured later from the dashboard. Identity settings in live validation were saved as agent name `Clio`, owner `Sealos QA`, and timezone `Asia/Shanghai`; they remained present after Pod replacement. The top-left status control shows `STOPPED`, `STARTING`, or `RUNNING`, and the **Overview → Manage** control opens agent start, stop, and restart actions. After the setup is complete and the Pod is restarted, `/agent/status` returns `RUNNING` with the scheduler job count.

### Admin console: agents, skills, permissions, and jobs

- **Overview** shows agent state, inference spend, token usage, and recent activity links into **Inspect → Logs**.
- **Agents** lists the default `Clio` identity and allows creating additional agents, editing character, skills, tools, voice, secret scope, and account bindings, or disabling an agent with its kill switch.
- **Skills** starts with 15 seeded skills and supports creating, editing, deleting, validating, installing from a Git repository, and resetting seeded skills. Live validation created and persisted `sealos-qa-skill`.
- **Permissions** displays the seeded glob rules and lets you add or edit `ALWAYS`, `ASK`, and `NEVER` rules per agent scope. Live validation added `tool:sealos_qa_test` at `ALWAYS` and confirmed it after restart.
- **Jobs** supports cron and one-time jobs, pause/resume, immediate task runs, and a subagents view. Live validation created `sealos-qa-job` (`0 0 1 1 *`), paused and deleted it, and confirmed persistence of the original job before cleanup.
- **Vaults**, **LLM**, **Tools**, **Accounts**, **Workspace**, and **Inspect** expose provider keys, encrypted secrets, integrations, workspace confinement, and live logs.

### Providers, integrations, and optional sidecars

humux supports Anthropic, OpenAI, xAI Grok, Google Gemini, DeepSeek, and OpenRouter. Set the provider and model in the wizard or **LLM → Providers/Inference**; provider keys saved after a machine key exists are stored as `${vault:...}` references in the infra vault rather than plaintext configuration. Telegram, Himalaya email, CalDAV calendars, CardDAV/Google contacts, Tavily or SearXNG search, image generation, GitHub CLI, and a workspace directory are optional. The official Compose file documents optional browserless, embeddings, Whistle, Kokoro, and SearXNG services; this template intentionally runs only the main container, so configure an external CDP browser URL or STT/TTS endpoint if you need those capabilities. Basic chat and admin workflows do not require those sidecars.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/partials/dashboard
curl -fsS -H "Authorization: Bearer <ADMIN_PASSWORD>" https://<app-host>.<Sealos domain>/agent/status
```

The health endpoint returns HTTP `200`; without a configured messaging channel it reports `setup_complete:true` and `agent_running:false`, while the authenticated status endpoint reports `RUNNING` and the scheduler count. Protected dashboard data returns HTTP `401` with no token or a wrong token and HTTP `200` with the correct password. Logs can be viewed with:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

Normal startup logs include `Setup complete — starting agent`, `Scheduler started`, `Application startup complete`, and periodic `GET /health HTTP/1.1 200` probe lines. Optional-provider warnings about disabled web search or unavailable STT are expected until those integrations are configured; check for `Traceback`, `500 Internal Server Error`, or repeated OOM kills instead.

## Data Persistence and Backup

All durable state is stored under `/app/data` on the single `1Gi` ReadWriteOnce claim. Live validation confirmed that `config.db`, `agents.db`, `skills.db`, `jobs.db`, and `master.key` survive Pod deletion and replacement when the StatefulSet and application name stay unchanged. The admin password hash and salt, identity values, created skill, permission rule, and scheduled job all survived two Pod replacements.

`master.key` is a 44-byte machine key created by the Secrets vault wizard step and is used to decrypt the infra vault at boot. Back it up with the admin password; losing either credential can make the corresponding vault entries unrecoverable. Use the `openebs-backup` claim snapshot or a consistent copy of `/app/data` while the application is stopped, and preserve the exact image digest, application name, admin password, and `master.key` in the backup record. Deploying with a new application name creates a new empty PVC; reusing the same name reuses the existing claim and its state.

The upstream deployment guide describes the data volume as SQLite databases, sessions, skill files, and Go module/build caches. Monitor free space as conversation history, installed skills, workspace repositories, and memory databases grow, and expand the PVC through its StorageClass before it fills. Do not delete the PVC while troubleshooting unless you have a verified backup.

## Scaling

This template is intentionally a single-replica StatefulSet: `spec.replicas: 1`, Launchpad min/max replicas `1`, SQLite databases, a ReadWriteOnce volume, and in-process channel bots and APScheduler jobs. Running multiple replicas would create competing SQLite writers, duplicate scheduled jobs and bot replies, and split access to the same claim. Keep one replica and scale vertically instead.

Adjust resources on the StatefulSet through the Sealos resource card or `kubectl set resources`, changing one dimension and one Sealos ladder step at a time. The validated personal low-load profile is `requests: cpu 200m, memory 25Mi` and `limits: cpu 2, memory 256Mi`. Live testing showed that `500m` and `1` CPU fail the cold-start CPU headroom/CFS bounds and that `128Mi` memory is OOM-killed during representative actions; use `2 / 256Mi` as the starting point. After every change, roll out a fresh Pod and verify `/health`, `/login`, `/agent/status`, skill and job operations, CFS throttling, OOM kills, restart count, and a 60-second stability window. Raise memory for a larger workspace, bundled coding toolchains, long history retention, or any future sidecar; raise CPU if actions approach 70% of the selected limit. Expand the `1Gi` PVC through its StorageClass when persistent data grows.

## Troubleshooting

### Admin data loads without a password after setup or `/login` rejects the key

Complete the wizard and restart the Pod once after setup. Before that restart, the temporary `admin.api_key` value is still in `config.db` and bearer enforcement is not yet active. After the restart, verify that `admin.api_key` is gone and `admin.password_hash` and `admin.password_salt` exist:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- python3 -c \
  'import sqlite3; c=sqlite3.connect("/app/data/config.db"); print(dict(c.execute("select key,value from config where key like \"admin.%\"")))'
```

Do not print the stored hash or password to shared logs. If `/login` returns **Invalid API key**, confirm you are entering the password generated on the **Admin Password** step, not the separately generated `master.key` from the Secrets vault step and not a provider API key. Clear an old `admin_api_key` value from browser `localStorage` and log in again; after authentication, `/partials/dashboard` should return HTTP `401` without a token and HTTP `200` with `Authorization: Bearer <ADMIN_PASSWORD>`.

### Pod is OOMKilled, restarts, or lacks CPU headroom

Inspect the Pod event and container state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

In validation, `2 / 128Mi` terminated with `reason: OOMKilled` and exit code `137`, while `500m / 256Mi` and `1 / 256Mi` exceeded the CPU headroom or CFS throttling threshold. Restore or set `cpu: 2`, `memory: 256Mi` limits and `200m / 25Mi` requests, then restart the StatefulSet. If you add external tools or larger workloads, move one ladder step up at a time and re-run the 60-second validation. If you see repeated `Error`, `Traceback`, or `500` lines in `kubectl logs`, inspect the enabled integration and configure or disable it in the admin UI.

### Web search, voice STT, or browser tools are unavailable

The default deployment has no sidecars and no provider credentials. Log messages such as `Web search disabled` and `faster-whisper not installed and no stt_api_base_url — STT unavailable` are expected until configured. Open **Tools** to enable and configure Tavily or SearXNG search and browser automation, or configure an external browserless CDP endpoint and set the browser CDP URL. For voice, deploy a STT/TTS sidecar or point the voice settings at a compatible endpoint. The main agent and admin console remain usable without these optional tools.

### `/health` shows `agent_running:false` while the dashboard shows RUNNING

In humux `v0.47`, `/health` computes `agent_running` from active messaging channels, while `/agent/status` reports the agent lifecycle state and scheduler. A fresh deployment with no Telegram or WhatsApp credentials therefore returns `{"status":"ok","setup_complete":true,"agent_running":false}` even while the authenticated `/agent/status` returns `{"running":true,"status":"RUNNING",...}`. Configure a channel in the wizard or **Tools/Agents** if you want the health flag to reflect an active channel; use `/agent/status` with a bearer token as the authoritative runtime check.

### PVC stays Pending or humux cannot write to `/app/data`

Check that the namespace exposes the `openebs-backup` StorageClass and inspect the claim:

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc <pvc-name>
```

The Pod runs as UID/GID `10001` with `fsGroup: 10001` and `fsGroupChangePolicy: OnRootMismatch`; keep `/app/data` writable by that identity if you change the security context. Do not delete the claim to resolve a mount problem, because it contains the databases and `master.key`. A new application name creates a new claim; reuse the original name to reconnect existing data.

### Published artifact or secret-request links use localhost

The template sets `HUMUX_BASE_URL` to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. If you change the hostname or expose the app through a custom domain, update `HUMUX_BASE_URL` on the StatefulSet and restart the Pod so artifact links, `/vault/fill/...` secure links, and Telegram links point to the reachable address. Keep the Ingress host, `app_host`, and `HUMUX_BASE_URL` aligned.

### Setup is incomplete or the first wizard page keeps appearing

Verify `GET /health` and the config database:

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
kubectl -n <namespace> logs statefulset/<app-name> --tail=150
```

If `setup_complete` is false, open `/setup`, finish the remaining required wizard steps, click **Finish**, and then **Start agent**. If the wizard was completed but the Pod is still in setup-only mode, restart the Pod so the application loads the saved SQLite state. Inspect the logs for the exact step or provider error returned by the wizard; optional integration failures can be skipped and configured later.

### Getting Help

Review the [official humux documentation](https://docs.humux.dev/), the [v0.47 deployment guide](https://github.com/mattmezza/humux/blob/v0.47/docs/content/docs/deployment.mdx), and the [humux GitHub issues](https://github.com/mattmezza/humux/issues). When reporting a problem, include the deployment namespace, image tag, Pod status, recent logs with secrets redacted, the relevant wizard step, and the exact HTTP status returned by the affected route.

## License

humux is released under the [MIT License](https://github.com/mattmezza/humux/blob/v0.47/LICENSE), copyright 2026 Merola Software & Services. Review the license and the terms of any optional model provider, Telegram, email, calendar, search, browser, or voice services you connect before redistributing or using this template in production.
