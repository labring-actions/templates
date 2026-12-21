# Deploy and Host Hivekeep on Sealos

Hivekeep is a self-hosted platform for persistent personal AI agents with long-term memory, tools, channels, workspaces, and multi-user collaboration. It runs as one Bun process over SQLite and keeps conversations, agents, workspace files, plugins, and encrypted secrets on your own infrastructure.

![Hivekeep official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hivekeep/website-screenshot.webp)

## About Hosting Hivekeep

This Sealos template deploys the pinned `ghcr.io/marlburrow/hivekeep:1.10.0@sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6` image as one hardened, single-replica StatefulSet. A `1Gi` ReadWriteOnce volume mounted at `/app/data` stores the SQLite database, encryption key, agent workspaces, uploads, plugins, temporary files, and Git runtime. The main container runs as non-root UID/GID `1001` with a read-only root filesystem, `RuntimeDefault` seccomp, all Linux capabilities dropped, and no service-account token mounted. A ClusterIP Service, root TLS Ingress, and Sealos App entry publish the generated HTTPS address.

Upstream `v1.10.0` publishes a single-container image without the `git` executable. This template adds a versioned `install-git-runtime` init container that copies Git `2.56.1`, its shared libraries, and OpenSSL modules from a pinned Chainguard image into `/app/data/git`. That durable runtime fix resolves `Executable not found in $PATH: "git"` and HTTP `500` responses from `/api/workspace/.../git-status` on the Files page.

Live validation on 2026-12-21 covered root-page sign-up and first-admin onboarding, logout and sign-in, provider configuration with a temporary OpenAI-compatible mock endpoint, model activation, Agent `Verifier` creation, chat and reply delivery, Projects, Models, Files, Settings, and Providers pages, workspace file and Git status checks, and persistence across Pod restarts. A real external provider account and messaging-channel credentials were not available for end-to-end testing; add your own provider keys and channel credentials after deployment. The template needs no external PostgreSQL, Redis, MongoDB, object storage, or message queue.

## Common Use Cases

- **Persistent personal AI assistant**: Give one or more Agents a continuous conversation, hybrid long-term memory, scheduled tasks, and a durable workspace instead of resetting in every chat.
- **Household or small-team shared agents**: Invite several people into one instance so everyone can talk to the same Agents while each person keeps individual credentials and preferences.
- **Self-hosted automation workspace**: Let Agents manage projects, files, Git repositories, browsing, custom tools, mini-apps, and plugins on infrastructure you control.
- **Omnichannel assistant**: Connect Agents to Telegram, Discord, Slack, WhatsApp, Signal, or Matrix and control new contacts through explicit approval.
- **Private credential and integration hub**: Keep API keys and bot tokens in the AES-256-GCM Vault, expose Agents through the external HTTP API, and retain all data on a persistent volume.

## Dependencies for Hivekeep Hosting

- A Sealos namespace with capacity for one StatefulSet, one application container, two short-lived init containers, and one `1Gi` ReadWriteOnce volume. The validated profile uses requests of `400m` CPU and `51Mi` memory with limits of `4` CPU and `512Mi` memory.
- A generated public HTTPS hostname backed by the Sealos wildcard certificate. The root TLS Ingress exposes the PWA, API, webhooks, invitation links, and external API on `https://<app-host>.<Sealos domain>`.
- A modern browser for onboarding and the PWA. Authentication uses email and password with HTTP-only sessions; the first user to sign up and complete onboarding becomes the admin.
- An LLM provider API key or reachable OpenAI-compatible endpoint for Agent conversations and tool use. Built-in providers include Anthropic, OpenAI, Google Gemini, OpenRouter, xAI, DeepSeek, MiniMax, Kimi, and a generic OpenAI-compatible connector.
- An embedding-capable provider, such as OpenAI or an OpenAI-compatible local endpoint, for semantic memory and retrieval. Chat and configuration still work before embeddings are configured.
- Outbound HTTPS access for provider APIs, messaging channels, plugin marketplace or npm installs, Git remotes, web browsing, and connected accounts. The test cluster reached GitHub and external HTTPS endpoints; your cluster must be able to reach the services you configure.
- Optional credentials for Telegram, Discord, Slack, WhatsApp, Signal, Matrix, search providers, or OAuth connected accounts when those integrations are used.

No external PostgreSQL, MySQL, MongoDB, Redis, Kafka, object storage bucket, or message broker is required.

### Deployment Dependencies

- [Hivekeep website](https://hivekeep.app/) — Product overview, walkthrough, and feature tour.
- [Hivekeep documentation](https://hivekeep.app/docs/) — Official guides for installation, configuration, agents, memory, providers, channels, plugins, and mini-apps.
- [Installation guide](https://hivekeep.app/docs/getting-started/installation/) — Docker, Docker Compose, and native installation instructions.
- [Configuration reference](https://hivekeep.app/docs/getting-started/configuration/) — Data directory, ports, encryption key, `PUBLIC_URL`, workspace limits, and runtime settings.
- [GitHub repository](https://github.com/MarlBurroW/hivekeep) — Source code, releases, container package, discussions, and issue tracker.
- [Hivekeep v1.10.0 source tree](https://github.com/MarlBurroW/hivekeep/tree/v1.10.0) — Pinned upstream release corresponding to commit `89ba936162f8ed7cff23b4551341fe4ca078435e`.
- [Official Dockerfile](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/Dockerfile) — Multi-stage Bun build and production image definition.
- [Docker Compose file](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/docker/docker-compose.yml) — Single-service reference with the `/app/data` volume and health check.
- [Upstream README](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/README.md) — Architecture, memory model, provider matrix, hardware expectations, and recovery commands.
- [Multi-user and household guide](https://hivekeep.app/docs/features/multi-user/) — First-admin onboarding, invitations, shared Agents, and per-user profiles.
- [Vault and secrets guide](https://hivekeep.app/docs/features/vault/) — AES-256-GCM storage, placeholders, tool and host restrictions, and backup requirements.
- [Supported providers](https://hivekeep.app/docs/providers/supported/) — Built-in LLM, embedding, image, search, speech-to-text, and text-to-speech providers.
- [Channels overview](https://hivekeep.app/docs/channels/overview/) — Telegram, Discord, Slack, WhatsApp, Signal, and Matrix behavior and contact approval.
- [External API guide](https://hivekeep.app/docs/guides/external-api/) — API client creation, `hk_` bearer keys, main timelines, isolated threads, and polling.
- [Container image](https://github.com/MarlBurroW/hivekeep/pkgs/container/hivekeep) — Published GHCR tags and digests.
- [Troubleshooting guide](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/TROUBLESHOOTING.md) — Upstream diagnostics and common failure recovery.
- [GitHub issues](https://github.com/MarlBurroW/hivekeep/issues) — Bug reports and community support.
- [MIT license](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/LICENSE) — Full upstream open-source license text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/hivekeep`)**: Declares the `Hivekeep` title, website, GitHub repository, author `MarlburroW`, bilingual descriptions and README links, template logo, website screenshot, `ai` and `tool` categories, and generated `app_name` and `app_host` defaults.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It sets `automountServiceAccountToken: false`, `terminationGracePeriodSeconds: 30`, non-root UID/GID `1001`, `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the `vn-tmpvn-installvn-gitvn-sh` shell script mounted read-only at `/tmp/install-git.sh` in the Git runtime init container.
- **Init container `prepare-data-layout`**: Runs the pinned Hivekeep image as UID `1001`, creates `/app/data/plugins`, `/app/data/tmp`, and `/app/data/git` on the persistent volume, and exits before the Git install starts.
- **Init container `install-git-runtime`**: Runs `cgr.dev/chainguard/git@sha256:cb65157af20552ead19a72ed2c119ba6862242bb96ce6b31595bc844e7e40c03`, copies Git `2.56.1`, its shared libraries, `git-core`, templates, and OpenSSL modules into `/app/data/git`, and records the installed version in `/app/data/git/.version`. Repeated starts skip the copy when the version file matches the init image's Git version.
- **Application container (`${{ defaults.app_name }}`)**: Runs the pinned Hivekeep image with `bun src/server/index.ts` on `0.0.0.0:3000`, serves the PWA and API, carries the Git runtime on `PATH` and `LD_LIBRARY_PATH`, and keeps the root filesystem read-only.
- **Persistent volume claim (`vn-appvn-data-${{ defaults.app_name }}-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/app/data`. The same claim is also mounted through `subPath: plugins` at `/app/plugins` and `subPath: tmp` at `/tmp` for plugin dependencies and temporary runtime files.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` and forwards it to the named container port `http` (`3000`).
- **TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to Service port `80`, uses `${{ SEALOS_CERT_SECRET_NAME }}`, redirects HTTP to HTTPS, allows `32m` request bodies, uses 64k proxy buffers, disables request and response buffering, sets 300-second proxy read and send timeouts, and caches JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Hivekeep` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One StatefulSet, one application container, two init containers, one ConfigMap, one `1Gi` ReadWriteOnce volume, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no separate database, cache, ObjectStorageBucket, Job, CronJob, HorizontalPodAutoscaler, or custom Secret resource.

**Configuration:**

- **Pinned runtime images**: The application and data-layout init container use `ghcr.io/marlburrow/hivekeep:1.10.0@sha256:3017d6b05b7bb780216e43f8d4f75a5ba42a745d021c4edf04f5d8023bc275f6`, built from tag `v1.10.0` at commit `89ba936162f8ed7cff23b4551341fe4ca078435e`. The Git init container uses `cgr.dev/chainguard/git@sha256:cb65157af20552ead19a72ed2c119ba6862242bb96ce6b31595bc844e7e40c03` and installs Git `2.56.1`.
- **Generated names and public origin**: `app_name` and `app_host` default to `hivekeep-${{ random(8) }}`. `PUBLIC_URL` is set to `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` so invitation links, webhooks, and generated URLs use the public Ingress address; sign-in itself works from the same origin.
- **Bind address and port**: `HOST=0.0.0.0`, `PORT=3000`, and `HIVEKEEP_DATA_DIR=/app/data`. The Service maps port `80` to `3000`, and the Ingress routes the root path to the Service.
- **Health probes**: Startup, readiness, and liveness probes all issue HTTP `GET /api/health` on named port `http`. Startup checks run every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 6; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Persistent data layout**: `/app/data` contains `/app/data/hivekeep.db` for SQLite conversations, Agents, settings, and memories; `/app/data/.encryption-key`; `/app/data/workspaces`; `/app/data/uploads`; `/app/data/plugins`; `/app/data/tmp`; `/app/data/.plugin-install`; and `/app/data/git`. `HOME=/app/data`, `TMPDIR=/app/data/tmp`, `TMUX_TMPDIR=/app/data/tmp`, and `XDG_CACHE_HOME`, `XDG_CONFIG_HOME`, and `XDG_DATA_HOME` all point inside the volume.
- **Vault encryption**: Hivekeep encrypts Vault entries, provider configurations, and file attachments with AES-256-GCM using a 256-bit key. The template leaves `ENCRYPTION_KEY` unset, so the server generates `/app/data/.encryption-key` with `0600` permissions on first boot and reuses it across restarts. `BETTER_AUTH_SECRET` also falls back to this key. Changing or losing the key makes existing encrypted data unreadable and invalidates active sessions.
- **Git runtime environment**: `PATH` prepends `/app/data/git/bin`; `LD_LIBRARY_PATH=/app/data/git/lib`; `GIT_EXEC_PATH=/app/data/git/libexec/git-core`; `GIT_TEMPLATE_DIR=/app/data/git/share/git-core/templates`; `OPENSSL_MODULES=/app/data/git/lib/ossl-modules-4`; `SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt`. These variables let the Files workspace run `git status`, `git diff`, and remote Git operations without modifying the upstream image.
- **Logging and version metadata**: `NODE_ENV=production`, `LOG_LEVEL=info`, and `HIVEKEEP_VERSION=1.10.0`. The UI displays `v1.10.0`; automatic GitHub release checks are left at upstream's default of disabled.
- **Ingress streaming and upload settings**: The Ingress sets `32m` `proxy-body-size`, 64k client and proxy buffers, a 64k header buffer with four 128k large header buffers, disabled proxy and request buffering, and 300-second read and send timeouts for streaming responses and long-running requests. Upstream's default workspace file upload limit is 100 MB; raise the Ingress body limit when importing larger single files.
- **Runtime security**: Every container runs as UID/GID `1001`, sets `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, drops all Linux capabilities, and uses the `RuntimeDefault` seccomp profile. The Pod disables service-account token mounting.
- **First-boot behavior**: A new deployment starts with an empty SQLite database and no preset user, Agent, or provider. The root URL opens the authentication page; the first account created through sign-up and onboarding receives the admin role, after which public onboarding closes.
- **Authentication and invitations**: Accounts use email and password with Better Auth HTTP-only cookie sessions and a minimum password length of 8 characters. Additional accounts join through invitation links created in Settings > Users; every onboarded account currently receives the `admin` role. The template creates no default credentials and injects no admin password.
- **Provider configuration**: LLM, embedding, image, search, speech-to-text, and text-to-speech providers are configured in Settings > Providers. Keys and OAuth tokens are stored in the encrypted Vault or encrypted provider configurations. The OpenAI-compatible connector accepts a custom base URL for Ollama, llama.cpp, LM Studio, vLLM, LiteLLM, NewAPI, or similar endpoints; enable LLM and/or embedding capability for that provider.
- **Channels and external API**: Telegram, Discord, Slack, WhatsApp, Signal, and Matrix channels are configured in Settings > Channels, with credentials encrypted in the Vault and new contacts requiring approval by default. Settings > External API creates `hk_` bearer keys and exposes `/api/v1/*` for main-timeline or isolated-thread requests.
- **Timezone**: The template sets neither `HIVEKEEP_TIMEZONE` nor `TZ`, so the container uses the system-resolved timezone, normally UTC. Set `HIVEKEEP_TIMEZONE` to an IANA timezone when cron schedules must follow local time.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hivekeep container (`${{ defaults.app_name }}`) | 400m | 4 | 51Mi | 512Mi | Shared `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/app/data`, `/app/plugins`, and `/tmp` |
| `prepare-data-layout` init container | 50m | 500m | 12Mi | 128Mi | Shared `1Gi` claim at `/app/data` |
| `install-git-runtime` init container | 50m | 500m | 12Mi | 128Mi | Shared `1Gi` claim at `/app/data`; writes the Git runtime under `/app/data/git` |

Live tuning on 2026-12-21 used fresh StatefulSet rollouts and container cgroup metrics. The `256Mi` memory limit was `OOMKilled` during Bun TypeScript startup (peak `253.88Mi`, exit `137`, 4 restarts). CPU tests at `500m` peaked at `0.5102` cores (`102.0%`) with `41/713` throttled CFS periods (`5.75%`); `1` CPU peaked at `0.9348` cores (`93.5%`); `2` CPU exceeded the 70% cold-start acceptance line; and `3` CPU averaged `2.4617` cores (`82.1%`) over the first startup window. The final `4` CPU / `512Mi` tier averaged `2.0331` cores (`50.8%`) during the cold-start window, peaked at `0.4048` cores (`10.1%`) and `275.29Mi` memory in steady state, recorded `0/604` throttled CFS periods after Ready, and had zero OOM kills and zero restarts. The final fixed template then ran for 65 seconds across 38 samples with the validation mock provider: CPU peaked at `0.0512` cores, memory peaked at `291.32Mi`, CFS throttling stayed at `0/384`, and the Pod remained Ready with zero restarts.

## Why Deploy Hivekeep on Sealos?

- **One-click deployment**: Create the hardened StatefulSet, init containers, persistent volume, Service, TLS Ingress, and App entry from one reviewable template.
- **Persistent Agents and memory**: SQLite history, agent workspaces, uploads, plugins, and Git runtime stay on a persistent volume across restarts.
- **Zero external infrastructure**: One Bun process and one SQLite database replace a separate application stack, database, cache, and broker.
- **Provider flexibility**: Use built-in commercial providers or point the OpenAI-compatible connector at a local or self-hosted endpoint.
- **Private secrets**: Vault entries, provider keys, and channel tokens are encrypted with AES-256-GCM and kept out of model prompts through secret placeholders.
- **Multi-user collaboration**: Invite household members or teammates, keep individual credentials and profiles, and share Agents with a continuous conversation.
- **Public HTTPS access**: Receive a generated TLS hostname with automatic HTTP-to-HTTPS redirects, streaming-friendly Ingress timeouts, and buffering disabled.
- **Kubernetes-native operations**: Inspect the StatefulSet, init containers, Pod, Service, Ingress, ConfigMap, and PVC through Canvas and standard Kubernetes controls.
- **Measured resource baseline**: Start from the tested `400m / 51Mi` requests and `4` CPU / `512Mi` limits that keep cold-start CPU below 70% with zero CFS throttling and zero OOM kills.
- **Pay-as-you-go resources**: Adjust CPU, memory, and storage through Canvas resource cards as Agents, workspaces, plugins, and history grow.
- **Canvas, AI dialog, and resource cards**: Review topology, logs, events, and resource health in one workspace and act on issues directly.
- **Open-source control**: Run the MIT-licensed platform on infrastructure you control.

## Deployment Guide

1. Open the [Hivekeep template](https://sealos.io/products/app-store/hivekeep) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. The template has no required credential inputs at deploy time because the first account and all providers are configured in the web UI. Pulling the pinned images, installing the Git runtime, and passing all probes typically takes 2-3 minutes.
3. Open Canvas after deployment and confirm the StatefulSet is `1/1 Ready`, the Hivekeep Pod is `Running` with zero restarts, the `vn-appvn-data-<app-name>-0` PVC is `Bound`, and the ConfigMap, Service, Ingress, and App entry exist.
4. Check the startup logs and confirm the public health endpoint responds:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
curl -fsS "https://<app-host>.<Sealos domain>/api/health"
curl -fsSI "https://<app-host>.<Sealos domain>/"
```

5. Open `https://<app-host>.<Sealos domain>/` in a browser. The root path opens the sign-in page. Choose sign-up, enter an email address and a password of at least 8 characters, and complete the onboarding profile. The first account to complete onboarding becomes the administrator, and public sign-up closes afterward.
6. Open **Settings > Providers** and add an LLM provider and an embedding-capable provider. For a self-hosted or local endpoint, choose **OpenAI-compatible**, enter its reachable base URL such as `http://host:8000/v1` and optional API key, enable the required capabilities, and test the connection. For hosted providers, paste the API key; it is stored encrypted in the Vault.
7. Open **Models** or the provider page and enable the models your Agents should use. Create a first Agent such as `Verifier`, choose its model, open its conversation, and send a test message to confirm the app can reach the provider and return a reply.
8. Visit **Projects**, **Files**, and **Settings** to confirm the workspace, file browser, and configuration pages load. On the Files page, open a workspace's Git controls and confirm `git status` works; the template's init container supplies Git `2.56.1` in `/app/data/git`.
9. To add teammates, open **Settings > Users**, create an invitation with a label and expiry, and share the generated link. The invited person signs up, completes onboarding, and currently receives the `admin` role.
10. Optional integrations can be added from **Settings > Vault** for secrets, **Settings > Channels** for messaging platforms, and **Settings > External API** for programmatic `hk_` bearer keys.
11. Before deleting the Instance, back up `/app/data`, including `hivekeep.db` and `.encryption-key`, and export any workspace files you need. Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App entry, and derived PVC.

## Using Hivekeep

### Sign-in and access

Hivekeep uses email-and-password authentication with Better Auth HTTP-only cookie sessions. The template does not inject a default administrator or environment-provided password.

1. Open the public root URL `https://<app-host>.<Sealos domain>/`. When no administrator exists, the sign-in page exposes the first-user sign-up and onboarding flow.
2. Sign up with an email address and a password of at least 8 characters, then complete the onboarding profile. The first person to complete onboarding becomes the `admin`.
3. Once the first administrator exists, public onboarding closes. Existing users create invitation links under **Settings > Users**; the invited user opens the link, creates an account, and completes onboarding. In `v1.10.0`, invited accounts also receive the `admin` role.
4. Sign in at the root URL with your email and password. Sessions use HTTP-only cookies signed with `BETTER_AUTH_SECRET` or the fallback encryption key.
5. Change a password after sign-in from the **Account** page. There is no self-service email password reset in this template or upstream release; the sign-in page directs locked-out users to the workspace administrator. Keep at least one administrator credential and the `/app/data` backup available.
6. If `ENCRYPTION_KEY` or `/app/data/.encryption-key` changes, existing Vault values cannot be decrypted and active sessions are invalidated. Restore the original key together with `hivekeep.db`.

Live browser validation confirmed first-user sign-up, admin onboarding, sign-out, re-login, provider setup with an OpenAI-compatible mock endpoint, model activation, Agent `Verifier` creation, a successful chat reply, and retention of the account, Agent, chat, and workspace files after Pod replacement.

### Agents, memory, and Queenie

Each Agent has a persistent identity, model, and one continuous session shared by everyone on the instance. Conversations do not reset into disposable threads; messages are tagged with the speaker so the Agent can tell household members apart. The built-in Queenie Agent guides initial configuration and can connect providers and create Agents through conversation.

Long-term memory combines extraction during compaction with explicit memory tools and hybrid retrieval using sqlite-vec KNN, SQLite FTS5 keyword search, reciprocal rank fusion, importance, and temporal decay. Add an embedding-capable provider before relying on semantic recall. Compaction keeps originals in history so older details remain searchable.

### Providers and models

Configure providers in **Settings > Providers**, then enable models in the model settings. Built-in provider families include Anthropic, OpenAI, Google Gemini, OpenRouter, xAI, DeepSeek, MiniMax, Kimi, Brave Search, SerpAPI, Tavily, Perplexity Sonar, ElevenLabs, and OpenAI-compatible endpoints. A single OpenAI or OpenAI-compatible configuration can supply LLM and embedding capabilities when both are enabled.

Provider credentials are encrypted in the Vault or encrypted provider configuration; the model does not receive raw keys. Connected accounts for mail, calendar, or contacts use OAuth or encrypted credentials. For a local Ollama or llama.cpp service, use a URL reachable from the Hivekeep Pod; `localhost` inside the Pod refers to Hivekeep itself.

The live deployment was verified with a temporary in-Pod OpenAI-compatible mock endpoint, so the full UI, storage, Agent creation, message path, and memory-provider registration worked without external API keys. Add real provider credentials for production responses.

### Files, workspaces, projects, and Git

Agents and users work inside `/app/data/workspaces`. The Files page browses and edits workspace files, while the Projects area tracks shared projects and tickets. When an Agent runs a Git command in a workspace, the template's `install-git-runtime` init container provides Git `2.56.1` at `/app/data/git/bin/git`, along with shared libraries and OpenSSL modules.

Live validation confirmed `git --version`, `git ls-remote https://github.com/MarlBurroW/hivekeep.git HEAD`, `/api/workspace/.../git-status`, and `git-changes` returned successfully after the init container fix. Without this fix, the upstream image reports `Executable not found in $PATH: "git"` and `git-status` returns HTTP `500`.

The Ingress allows `32m` request bodies, matching upstream's per-request settings while supporting normal workspace operations. Upstream's default workspace text-edit limit is 5 MB and single-file upload limit is 100 MB; increase `nginx.ingress.kubernetes.io/proxy-body-size` when your workload needs to upload a larger single file. Writes to workspaces, plugins, and temporary files remain on the `1Gi` volume.

### Vault and secrets

Open **Settings > Vault** as an administrator to create text, credential, card, note, identity, or custom-typed entries and optional encrypted attachments. Values are encrypted with AES-256-GCM using a fresh 12-byte IV per encryption. Agents receive placeholders such as `{{secret:GITHUB_TOKEN}}`; Hivekeep substitutes the real value only when an allowed tool runs and scrubs it from tool output.

Secrets can be restricted to specific tools and destination hosts. Revealing a raw value requires an explicit approval card, and the value is redacted from the turn afterward. Plugins receive a scoped Vault view, and mini-app backends require explicit per-secret permission.

### Channels and external API

**Settings > Channels** connects Telegram, Discord, Slack, WhatsApp (Cloud API or QR pairing), Signal, and Matrix. Channel credentials are encrypted in the Vault. New senders are held for approval by default, with a buffered backlog that is replayed after approval; disabling approval lets unknown senders trigger the Agent immediately.

**Settings > External API** creates admin-managed clients and `hk_...` bearer keys for `/api/v1/*`. Requests can use the Agent's main timeline or isolated conversation threads, with `wait`, asynchronous polling, per-client rate limits, and key revocation. The whole external API can be disabled with `HIVEKEEP_EXTERNAL_API_ENABLED=false` if it is not needed.

### Persistence and backup

All writable state lives on the `1Gi` claim mounted at `/app/data`:

- `/app/data/hivekeep.db` — SQLite database for messages, Agents, profiles, settings, memories, jobs, and channel state.
- `/app/data/.encryption-key` — auto-generated AES-256-GCM key; back it up with `hivekeep.db` or encrypted Vault data becomes unrecoverable.
- `/app/data/workspaces/` — Agent workspaces, repositories, files, and Git metadata.
- `/app/data/uploads/` and `/app/data/storage/` — uploaded files and stored attachments when created.
- `/app/data/plugins/` and `/app/data/.plugin-install/` — installed plugins and package state; `/app/plugins` shares the same `plugins` subPath.
- `/app/data/tmp/` — temporary files and tmux session state; `/tmp` shares the same `tmp` subPath.
- `/app/data/git/` — installed Git `2.56.1`, shared libraries, templates, and OpenSSL modules (about 82 MB).

To back up the instance, copy or snapshot `/app/data` while keeping `.encryption-key` and `hivekeep.db` together. Restoring the database with a different or missing `.encryption-key` prevents Hivekeep from decrypting Vault secrets, provider configurations, and encrypted attachments.

## Scaling

The template intentionally fixes the StatefulSet to one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. SQLite, in-process queues, and a ReadWriteOnce `/app/data` volume are coupled to a single Pod, so adding replicas would not provide safe shared storage or session coordination. No HorizontalPodAutoscaler is included.

Adjust CPU and memory vertically through Canvas resource cards or by editing the StatefulSet, changing one dimension at a time and waiting for the replacement Pod to become Ready. The validated starting profile is:

- **Requests**: `400m` CPU and `51Mi` memory.
- **Limits**: `4` CPU and `512Mi` memory.

Keep at least `512Mi` memory: `256Mi` was `OOMKilled` during cold startup. Keep at least `4` CPU when using the cold-start profile: `500m`, `1` CPU, `2` CPU, and `3` CPU exceeded the 70% CPU acceptance line during startup. After any change, verify `/api/health`, first-page load, provider calls, Agent chat, Files Git status, zero OOM kills, zero restarts, and zero readiness flaps, then sample for at least 60 seconds to confirm CPU stays below 70% of the limit and CFS throttling stays below 10%.

The initial `1Gi` volume holds the SQLite database, `/app/data/git` (about 82 MB), workspaces, uploads, plugins, and temporary files. Extend the PVC when history, repositories, or uploads grow. If `openebs-backup` supports online expansion, update the claim and restart the Pod; otherwise back up `/app/data`, create a larger claim, restore the data, and update the StatefulSet volume claim. For larger datasets, keep database growth, workspace repositories, and retained uploads in the sizing plan.

## Troubleshooting

### Files page reports missing `git` or `git-status` returns HTTP 500

**Symptom:** The Files page shows `Executable not found in $PATH: "git"`, Git actions fail, or `/api/workspace/.../git-status` returns HTTP `500`.

**Cause and fix:** The upstream `v1.10.0` image does not include Git. This template installs Git `2.56.1` through the `install-git-runtime` init container into `/app/data/git` and points `PATH`, `LD_LIBRARY_PATH`, `GIT_EXEC_PATH`, and `GIT_TEMPLATE_DIR` there. Confirm the init container succeeded and the runtime exists:

```bash
kubectl -n <namespace> logs <app-name>-0 -c install-git-runtime
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- git --version
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- git ls-remote https://github.com/MarlBurroW/hivekeep.git HEAD
```

If the version file in `/app/data/git/.version` is missing or corrupt, delete the Pod so the StatefulSet recreates it and reruns the init container. Ensure the `1Gi` PVC is writable by UID/GID `1001`.

### Pod restarts with OOMKilled or stays unready during startup

**Symptom:** `kubectl describe pod` reports `OOMKilled` with exit code `137`, the Pod restarts during cold start, or the Ingress returns `502`/`503`.

**Cause and fix:** Hivekeep compiles and starts a Bun TypeScript server on first boot. A `256Mi` limit was observed to OOM, and `500m`, `1` CPU, `2` CPU, and `3` CPU limits exceeded the startup CPU acceptance line. Keep `512Mi` memory and `4` CPU with the validated `400m / 51Mi` requests. Check events, logs, and current cgroup metrics:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=120
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

Also confirm the `vn-appvn-data-<app-name>-0` PVC is `Bound` and the Ingress host matches `PUBLIC_URL`.

### Cannot sign in, sign-up is missing, or password reset is needed

**Symptom:** The root page shows only sign-in, sign-up returns forbidden or unavailable, or a user forgets their password.

**Cause and fix:** Public onboarding is available only while no admin exists. After the first admin completes onboarding, additional users join through **Settings > Users** invitation links. Invitations can be listed and revoked before use. Passwords require at least 8 characters, and there is no self-service email reset in this version; a signed-in user can change the password on the **Account** page, while a locked-out user needs an existing administrator to issue a new invitation. If the encryption key or session secret changed, restore the original `/app/data/.encryption-key` or sign in again with valid credentials.

### Provider test fails, model list is empty, or Agent replies fail

**Symptom:** **Settings > Providers** cannot validate a provider, **Models** is empty, or a chat returns an authentication, timeout, or model-not-found error.

**Cause and fix:** Verify the API key or OpenAI-compatible base URL, confirm the model exists on the provider, and enable the LLM capability plus an embedding capability for semantic memory. For a local provider, use an address reachable from the Hivekeep Pod and bind the provider to `0.0.0.0`; `127.0.0.1` inside the Pod points back to Hivekeep. Check outbound HTTPS and DNS from the namespace, and inspect logs for provider HTTP errors. The template validation used an in-Pod mock OpenAI-compatible endpoint; external credentials must be supplied by you.

### Uploads fail with HTTP 413 or long responses disconnect

**Symptom:** A file upload returns HTTP `413`, or a long model response or streaming request times out.

**Cause and fix:** The Ingress sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`, disables request and response buffering, and uses 300-second proxy read and send timeouts. Raise `proxy-body-size` through Ingress annotations when a single upload needs to exceed 32 MB; upstream's workspace per-file upload default is 100 MB. Keep buffering disabled and keep the 300-second timeouts so streamed responses and long tool calls complete. Check free space on the `1Gi` `/app/data` volume with `kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- df -h /app/data`.

### Plugins, marketplace, channels, or Git remotes cannot reach the network

**Symptom:** Plugin installs fail, npm lookups time out, a messaging channel cannot connect, or `git ls-remote` fails with DNS or TLS errors.

**Cause and fix:** Plugin installation uses `npm`, channels and webhooks require outbound HTTPS to their platforms, and Git remotes use the installed Git runtime. Confirm the namespace can resolve and reach the required hosts over HTTPS, verify channel tokens in the Vault, and confirm `PUBLIC_URL` matches the public HTTPS address because generated invitation and webhook links rely on it. For private Git remotes, add credentials through the Vault or workspace environment and verify certificates with the `SSL_CERT_FILE` path.

### Vault entries or provider keys cannot be decrypted

**Symptom:** Vault entries fail to open, provider credentials cannot be decrypted, or existing logins are invalid after restoring data.

**Cause and fix:** Hivekeep encrypts Vault data, provider configurations, and attachments with AES-256-GCM using a single key stored at `/app/data/.encryption-key` or supplied through `ENCRYPTION_KEY`. Restore `.encryption-key` and `hivekeep.db` together from the same backup. If the key was replaced, restore the original key and restart the Pod; data encrypted with a lost key cannot be recovered. Back up `.encryption-key` whenever you back up the database.

For more help, consult the [Hivekeep documentation](https://hivekeep.app/docs/), [upstream README](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/README.md), [troubleshooting guide](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/TROUBLESHOOTING.md), and [GitHub issues](https://github.com/MarlBurroW/hivekeep/issues).

## License

Hivekeep is released under the [MIT License](https://github.com/MarlBurroW/hivekeep/blob/v1.10.0/LICENSE). Plugins, providers, channels, and optional upstream dependencies may carry their own licenses; review their respective repositories before production use.
