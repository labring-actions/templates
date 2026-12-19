# Deploy and Host Octop on Sealos

Octop is an open-source, self-hosted multi-user and multi-agent AI assistant that keeps conversations, expert workspaces, channels, credentials, and scheduled automation under your own control, with SQLite by default and optional KubeBlocks PostgreSQL 16.4 with pgvector.

![Octop official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/octop/website-screenshot.webp)

## About Hosting Octop

This Sealos template runs the pinned Octop `1.0.3b12` image as one hardened single-replica StatefulSet with a `1Gi` ReadWriteOnce volume mounted at `/data`, one ClusterIP Service, one public HTTPS Ingress, and one Sealos App entry. The default branch uses SQLite at `/data/.octop/octop.db`. Setting `enable_postgresql=true` adds a KubeBlocks PostgreSQL `16.4.0` Cluster with embedded pgvector, PostgreSQL RBAC, a one-shot `pg-init` Job, and a `wait-for-postgresql` init container; the application then stores database records in PostgreSQL while configuration, workspaces, credentials, and browser profiles remain on `/data`.

The required `admin_password` input seeds the initial `admin` account through `OCTOP_DEFAULT_PASSWORD` on first boot. The container records credentials in `/data/.octop/credential.txt`, and the public URL redirects to `/login`, where the administrator signs in after completing the slider verification. Live validation on 2026-12-20 covered both SQLite and PostgreSQL branches: administrator login, user management and user creation, agent creation, WebSocket `ping`/`pong`, authenticated API access, HTTP `401` for unauthenticated APIs, HTTP `404` for a missing authenticated route, Pod replacement with data retained, and clean application logs. The template bundles no model provider credentials; add an LLM provider under Administration → Model Configuration before using chat or starting an expert runtime.

The final resource profile uses requests of `200m` CPU / `51Mi` memory and limits of `2` CPU / `512Mi` memory for the main container. A `500m` CPU limit failed cold start with over `51%` CFS throttling, and a `1` CPU limit peaked at `1.034` cores and exceeded the `70%` CPU headroom bound. The final `2` CPU / `512Mi` profile recorded a `1.053`-core CPU peak, a `296.35MiB` memory peak, `2/618` throttled CFS periods (`0.32%`), zero OOM kills, and zero restarts across cold start and functional checks; the post-fix stability sample and the PostgreSQL branch also completed with zero OOM kills and zero restarts.

## Common Use Cases

- **Private family or team AI workspace**: Run one self-hosted assistant with separate members, personal experts, shared knowledge bases, and admin-controlled channels on your own domain.
- **Multi-agent expert teams**: Give operations, research, writing, coding, data analysis, and support specialists distinct agents, skills, tool permissions, and scheduled jobs from one deployment.
- **Privacy-sensitive AI operations**: Keep chats, workspaces, API credentials, browser profiles, and uploaded files on a persistent volume you control instead of a hosted SaaS tenant.
- **Self-hosted messaging and automation hub**: Connect supported messaging channels, connectors, skill packages, and automation jobs while keeping the control plane and user data in your Kubernetes namespace.
- **Evaluation and internal AI portal**: Add a managed PostgreSQL option for longer-lived multi-user deployments, verify browser and WebSocket access through HTTPS, and size the workload with Sealos resource controls.

## Dependencies for Octop Hosting

- A Sealos workspace able to schedule one single-replica StatefulSet with validated requests of `200m` CPU / `51Mi` memory and limits of `2` CPU / `512Mi` memory, plus one `1Gi` ReadWriteOnce volume on `openebs-backup`.
- The required `admin_password` deployment input. Use at least 8 characters with both letters and digits; common or weak passwords are rejected by Octop's password policy.
- An optional `enable_postgresql=true` deployment branch that adds one single-replica KubeBlocks PostgreSQL `16.4.0` Cluster, PostgreSQL RBAC, one `pg-init` Job, one `wait-for-postgresql` init container, and a second `1Gi` ReadWriteOnce volume on `openebs-backup`. The branch enables `KB_EMBEDDED_PGVECTOR=on` and verifies the PostgreSQL `vector` extension before the application starts.
- A public HTTPS hostname with TLS termination, HTTP/1.1 WebSocket upgrade support, request bodies up to `32m`, and long-lived proxy timeouts. The root Ingress publishes the SPA, REST API, and agent chat WebSocket endpoints on the same generated host.
- A modern browser with JavaScript, WebSocket, and local storage support. A slider verification appears on the login page; the web UI stores its language preference in `localStorage` under `octop:ui-locale` (`en` or `zh`).
- An external LLM provider connection for real chat and agent execution. Octop supports OpenAI-compatible APIs, DashScope, Ollama, and other presets configured in the administration UI; this template intentionally ships no API keys or provider secrets.
- Operator-managed backups for `/data`. The volume stores the SQLite database (default), Octop configuration, credentials, agent workspaces, uploaded files, and `/data/.octop-browser` browser recordings. When PostgreSQL is enabled, back up the PostgreSQL PVC together with the application volume as one recovery set.

### Deployment Dependencies

- [Octop official website](https://octop.cloud) — Product overview, feature summary, downloads, and self-hosted positioning.
- [Octop documentation](https://docs.octop.cloud/) — User guides, configuration, providers, channels, CLI, and administration references.
- [Octop GitHub repository](https://github.com/TencentCloud/Octop) — Source code, issue tracker, examples, and release history.
- [Octop v1.0.3b12 release](https://github.com/TencentCloud/Octop/releases/tag/v1.0.3b12) — Release matching the pinned container image.
- [Official Docker deployment guide](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/README.md) — First-boot admin bootstrap, environment variables, volumes, and password policy.
- [Official Docker Compose file](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/docker-compose.yml) — Upstream single-service Compose topology and runtime environment.
- [Official PostgreSQL Compose file](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/docker-compose.postgres.yml) — Upstream PostgreSQL 16 plus pgvector development topology.
- [Official Dockerfile](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/Dockerfile) — Container build and entrypoint definition for the published image.
- [Official Helm guide](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md) — Upstream multi-replica and shared PostgreSQL deployment reference.
- [Octop API documentation](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/docs/api.md) — Authentication, users, agents, chat, and WebSocket API contracts.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/octop`)**: Declares the `Octop` title, official website, GitHub repository, bilingual descriptions, logo, website screenshot, README links, `ai` and `tool` categories, generated `app_name` and `app_host` defaults, and the `admin_password` and `enable_postgresql` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one hardened replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated application name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token automounting, sets a 60-second termination grace period, runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp, and drops all Linux capabilities with privilege escalation disabled.
- **Octop main container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/tencentcloud/octop:1.0.3b12@sha256:4d01f034cf339e0446966e616494b2cb92eca263bb0fd3586277eeb279d2f60a` with `imagePullPolicy: IfNotPresent`. It uses the image entrypoint, binds `0.0.0.0:8088`, serves the dashboard and API, and exposes chat WebSockets under `/api/agents/<agent-id>/chat/ws`.
- **Application data volume (`vn-data`)**: A `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce from `openebs-backup`, carries `annotations.path: /data` and `annotations.value: '1'`, and mounts at `/data`. It produces PVC `vn-data-<app_name>-0`, which holds `/data/.octop` (SQLite database, configuration, credentials, agent workspaces, and uploaded files) and `/data/.octop-browser` (browser profiles and record-replay data).
- **Optional KubeBlocks PostgreSQL Cluster and RBAC (`${{ defaults.app_name }}-pg`)**: Created only when `enable_postgresql` is `true`. The template emits a `ServiceAccount`, `Role`, and `RoleBinding` named `<app_name>-pg`, plus an `apps.kubeblocks.io/v1alpha1` `Cluster` using `postgresql-16.4.0`, `clusterDefinitionRef: postgresql`, one `postgresql` component replica, `disableExporter: true`, `enabledLogs: [running]`, `switchPolicy.type: Noop`, `terminationPolicy: Delete`, preferred Pod anti-affinity, and the annotation `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'`.
- **Optional PostgreSQL data volume (`data`)**: The KubeBlocks Cluster requests `1Gi` ReadWriteOnce from `openebs-backup` and creates PVC `data-<app_name>-pg-postgresql-0` for database records, users, agents, conversations, knowledge metadata, and extension state.
- **Optional `pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: A hardened one-shot `batch/v1` Job running `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70`. It waits for `pg_isready` for up to 300 attempts, creates the `octop` database when absent, and runs `CREATE EXTENSION IF NOT EXISTS vector`. It uses `backoffLimit: 8`, `activeDeadlineSeconds: 900`, and `ttlSecondsAfterFinished: 300`.
- **Optional `wait-for-postgresql` init container**: Created in the StatefulSet only when `enable_postgresql` is `true`. It uses the same PostgreSQL `16.4` Alpine image to poll the `octop` database until `pg_extension` contains `vector`, then exits before the Octop container starts.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes named port `http` on port `80` and forwards it to container port `8088`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` using the platform certificate Secret, forces TLS redirect, uses HTTP backend protocol, accepts request bodies up to `32m`, configures `64k` buffers and `4 128k` large client headers, disables proxy buffering, uses HTTP/1.1, sets 300-second proxy read/send timeouts, and caches common static assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `Octop` with `displayType: normal` and the generated HTTPS URL, providing Launchpad, Desktop, and Canvas access.
- **Runtime inventory**: The default SQLite branch creates one StatefulSet with one main container, one `1Gi` PVC, one Service, one Ingress, and one App entry. The `enable_postgresql=true` branch additionally creates one KubeBlocks `Cluster`, PostgreSQL RBAC, one `pg-init` Job, one `wait-for-postgresql` init container, and a second `1Gi` PVC. No object storage bucket, Redis, message queue, ConfigMap, or custom Secret resource is created.

**Configuration:**

- **Pinned image and listener**: `ghcr.io/tencentcloud/octop:1.0.3b12@sha256:4d01f034cf339e0446966e616494b2cb92eca263bb0fd3586277eeb279d2f60a`, `imagePullPolicy: IfNotPresent`, `OCTOP_BIND_HOST=0.0.0.0`, `OCTOP_PORT=8088`. The Service maps port `80` to named port `http` (`8088`).
- **Generated names and public URL**: Defaults create `octop-${{ random(8) }}` for both `app_name` and `app_host`. `OCTOP_CORS_ORIGINS`, the Ingress host, and the App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Administrator bootstrap**: The required `admin_password` input maps to `OCTOP_DEFAULT_PASSWORD`; `OCTOP_ADMIN_USERNAME=admin` and `OCTOP_ADMIN_DISPLAY_NAME=Admin` set the initial account identity. The password must have at least 8 characters with both letters and digits and must not be a common weak password. A valid password runs `octop init` on first boot, writes `/data/.octop/credential.txt`, and creates the `/data/.octop/.initialized` marker; later Pod starts skip initialization. If the value is unset or rejected, no administrator is created and the setup wizard uses the unlock password in `/data/.octop/octop-login.txt`.
- **Database mode input**: `enable_postgresql` is a boolean input defaulting to `false`. With `false`, `OCTOP_DATABASE_DRIVER=sqlite` stores data in `/data/.octop/octop.db`. With `true`, `OCTOP_DATABASE_DRIVER=postgresql` and `OCTOP_DATABASE_NAME=octop` are set, while `OCTOP_DATABASE_HOST`, `OCTOP_DATABASE_PORT`, `OCTOP_DATABASE_USER`, and `OCTOP_DATABASE_PASSWORD` read the `host`, `port`, `username`, and `password` keys from the KubeBlocks-managed Secret `<app_name>-pg-conn-credential`.
- **PostgreSQL initialization**: The KubeBlocks Cluster enables embedded pgvector via `KB_EMBEDDED_PGVECTOR=on`. The `pg-init` Job waits for PostgreSQL readiness, creates database `octop`, and installs extension `vector`; the `wait-for-postgresql` init container blocks the application until extension `vector` is queryable.
- **Persistent storage paths**: The `vn-data` claim requests `1Gi` ReadWriteOnce on `openebs-backup` and mounts at `/data`, covering `HOME=/data` and `OCTOP_HOME=/data/.octop`. The template mounts the whole `/data` directory so Octop can create both `/data/.octop` and `/data/.octop-browser`; mounting only `/data/.octop` causes `GET /api/browser/record-replay/status` to fail with a `/data/.octop-browser` permission error. The optional PostgreSQL claim requests `1Gi` ReadWriteOnce on `openebs-backup`.
- **Runtime environment and locale**: `OCTOP_LOG_LEVEL=info`, `OCTOP_DEFAULT_TIMEZONE=Asia/Shanghai`, and `TZ=Asia/Shanghai` configure logging and timezone. The web UI stores the selected interface language in `localStorage` key `octop:ui-locale` with values `en` or `zh`.
- **Health probes**: Startup, readiness, and liveness all call `GET /api/health` on named port `http` with a 5-second timeout. Startup runs every 5 seconds with failure threshold `60` (up to 300 seconds), readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Runtime security**: The StatefulSet Pod and all containers run non-root with `allowPrivilegeEscalation: false`, all Linux capabilities dropped, `RuntimeDefault` seccomp, and ServiceAccount token automounting disabled. The main process runs as UID/GID `1000:1000`; PostgreSQL helper containers run as UID/GID `70:70`.
- **Ingress behavior**: The root Ingress sets `proxy-body-size: 32m`, `client_header_buffer_size 64k`, `large_client_header_buffers 4 128k`, `proxy-buffer-size: 64k`, `proxy-buffering: 'off'`, HTTP/1.1 proxying, and 300-second read/send timeouts. This also carries authenticated agent WebSocket traffic on the same hostname.
- **Model providers**: No provider credentials are injected by the template. After first login, an administrator adds and enables an LLM provider in Administration → Model Configuration. Without an enabled model, the dashboard prompts the administrator to configure a provider and agent execution reports `octop:agent_errors.no_models_configured`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Octop main container (`octop`) | 200m | 2 | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `vn-data` mounted at `/data` |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4` `postgresql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |

The final `2` CPU / `512Mi` main-container profile was selected after live tuning on 2026-12-20. An earlier `500m` CPU limit failed cold start with over `51%` CFS throttling, and a `1` CPU limit peaked at `1.034` cores, exceeding the `70%` headroom bound. Across a 131.92-second cold-start and functional sample (`59` observations), the final profile recorded a `1.053`-core CPU peak, `296.35MiB` memory peak, `2/618` throttled CFS periods (`0.32%`), zero OOM kills, and zero restarts. After the `/data` mount fix and Pod replacement, a 65.76-second stability sample (`30` observations) recorded `0.0227` CPU cores, `280.28MiB` memory, `0/255` CFS throttling, zero OOM kills, zero restarts, and continuous readiness. On the PostgreSQL branch, a 66.55-second application sample recorded `0.0191` CPU cores, `295.66MiB` memory, `0/249` CFS throttling, zero OOM kills, and zero restarts; a parallel 66.74-second `postgresql` container sample recorded `0.0303` CPU cores, `170.22MiB` memory, `2/143` CFS periods (`1.4%`), zero OOM kills, and zero restarts.

## Why Deploy Octop on Sealos?

Sealos combines Kubernetes compute, persistent storage, public HTTPS networking, and application operations into one platform for running a private multi-user AI assistant:

- **One-click deployment**: Create the StatefulSet, persistent volume, Service, HTTPS Ingress, App entry, and optional KubeBlocks PostgreSQL Cluster with pgvector from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect Pods, logs, events, PVCs, Jobs, Services, and Ingress resources in Canvas while the workload runs as a hardened non-root Pod.
- **Persistent self-hosted storage**: Keep SQLite data, configuration, credentials, expert workspaces, uploads, and browser profiles on a persistent volume, with an optional managed PostgreSQL `16.4` topology for heavier multi-user deployments.
- **Automatic public HTTPS and WebSocket routing**: Get a managed TLS hostname, HTTPS redirect, `32m` upload allowance, 300-second proxy timeouts, and WebSocket connectivity for agent chat endpoints without operating a separate reverse proxy.
- **Pay-as-you-go sizing**: Start from the measured `200m / 51Mi` requests and validated `2 / 512Mi` limits, monitor CPU, memory, and PVC usage, and adjust resources from Canvas or `kubectl`.
- **Canvas, AI dialog, and resource cards**: Review topology, stream logs, inspect resource pressure, and tune the deployment interactively from the Sealos desktop.
- **Open-source foundation**: Run the MIT-licensed Octop `1.0.3b12` server with full control over data, providers, extensions, and backup policy.

## Deployment Guide

1. Open the [Octop template](https://sealos.io/products/app-store/octop) and click **Deploy Now**.
2. Enter a strong `admin_password` with at least 8 characters containing letters and digits. Leave `enable_postgresql` disabled for the SQLite single-replica default, or set it to `true` to deploy a managed KubeBlocks PostgreSQL `16.4` Cluster with pgvector. Confirm the generated application name and host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the image and optional database are ready. Open Canvas to inspect the Octop StatefulSet, Pod, PVC, Service, Ingress, and App entry; in PostgreSQL mode also inspect the `<app_name>-pg` Cluster and RBAC, the `<app_name>-pg-init` Job, the `wait-for-postgresql` init container, and both PVCs.
4. Wait for the Octop Pod to report `1/1 Running` with zero restarts and for `vn-data-<app_name>-0` to report `Bound`. In PostgreSQL mode, also confirm the Cluster reports `Running`, the PostgreSQL Pod reports `4/4 Running`, `data-<app_name>-pg-postgresql-0` reports `Bound`, and the `pg-init` Job reports `1/1`. Confirm health returns HTTP `200`:

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/health
```

5. Open `https://<app-host>.<Sealos domain>/` in a browser. The page redirects to `/login`. Enter username `admin` and the `admin_password` from step 2, drag the verification slider to the far right until it shows verification complete, and click **Sign in**. Successful login opens `/chat`.
6. Open **Administration → Model Configuration**, add an LLM provider, enable at least one model, and test the connection. The template carries no model API key; chat and expert runs remain unavailable until a provider and model are configured.
7. Create an expert or agent, open a conversation, and confirm the interface and WebSocket connection remain active. Then open **Administration → User Management** at `/admin/users` to create member accounts, assign roles and permissions, and reset passwords when needed.
8. Before production use, remove QA users, agents, and conversations, review storage and sandbox settings, and configure backups for `/data` together with the PostgreSQL PVC when PostgreSQL mode is enabled.

## Login and First-Boot Setup

The public entry point is `https://<app-host>.<Sealos domain>/`. The template fixes the initial username as `admin` and requires the `admin_password` input, which becomes `OCTOP_DEFAULT_PASSWORD` for that account.

1. On first start with a valid `admin_password`, the container entrypoint runs `octop init`, creates the `admin` account with display name `Admin`, writes credentials to `/data/.octop/credential.txt`, and records `/data/.octop/.initialized`. Later Pod restarts reuse the initialized database and do not overwrite the stored password from deployment inputs.
2. Open `https://<app-host>.<Sealos domain>/`, which redirects to `/login`. Enter `admin` and the configured password. Complete the slider verification; the submit button becomes usable after the slider reaches the right edge. Successful login redirects to `/chat`.
3. If `admin_password` fails Octop's password policy (fewer than 8 characters, missing letters or digits, or a common weak password), no administrator is created. Open the dashboard and complete the setup wizard using the unlock password stored in `/data/.octop/octop-login.txt`.
4. The dashboard's **Forgot password?** link opens reset instructions. A signed-in administrator can reset another user's password from **Administration → User Management** or call `POST /api/users/<id>/reset-password`. An operator can reset a local account from inside the Pod with the documented command:

```bash
kubectl -n <namespace> exec -it <app-name>-0 -- octop user passwd admin
```

5. The password policy requires at least 8 characters with both letters and digits. Changing the deployment input after first initialization does not change the existing account password; use the admin UI or CLI instead.

## Using Octop

### Dashboard and core workflows

After login, `/chat` shows the main navigation surfaces: Chat, Experts, Automation, Token Statistics, Control (Personalization, Channels, Connectors, Knowledge Graph, Skill Packages, Cloud Collaboration), Environment (Workspace, Remote Desktop, Agent Collaboration), and Administration (User Management, Model Configuration, Storage and Sandbox, Plugins, Security, Application Settings).

- **Users and permissions**: At `/admin/users`, administrators view the user table, create local users with a username, display name, password, and role, enable or disable accounts, edit profiles, reset passwords, reset MFA, and switch between card and table views. Live validation created a member account through this UI and confirmed it survived Pod replacement.
- **Agents and experts**: Agents are created with `/api/agents` or through the Expert UI. Each agent stores its configuration and workspace mapping under `/data/.octop/agents/<agent-id>` in SQLite mode, with metadata in the active database. Without an enabled model provider, the dashboard warns that no model is available and agent runs report `octop:agent_errors.no_models_configured`; configure a provider first for real conversations.
- **Chat WebSocket**: Authenticated clients connect to `wss://<app-host>.<Sealos domain>/api/agents/<agent-id>/chat/ws?token=<access-token>`. Live validation sent `{"type":"ping"}` over the WebSocket and received `{"type":"pong"}`. The root Ingress keeps proxy buffering disabled with HTTP/1.1 and 300-second read/send timeouts.
- **API access**: `POST /api/auth/login` returns a bearer `access_token` for `Authorization: Bearer <token>`. Authenticated requests to `/api/auth/me`, `/api/users`, `/api/agents`, and `/api/browser/record-replay/status` returned HTTP `200`; unauthenticated `/api/agents` returned `401`, and an authenticated request to a missing route returned `404`.
- **Browser record/replay status**: The status endpoint reports record daemon state. In the validated image it returns HTTP `200` with `ok: false` and a message that the record daemon is not running until the browser recording daemon is started; this is normal for the default template and confirms the `/data/.octop-browser` directory is writable.

### Persistence verification

Live validation created user `qa_user` and agent records on both database branches, replaced the Octop Pod, and confirmed `/api/users` and `/api/agents` still returned the records after restart. On the PostgreSQL branch, the KubeBlocks PostgreSQL `vector` extension was present and `users`/`agents` tables contained the new rows. Application logs contained no tracebacks or HTTP 500 responses after the `/data` mount fix.

## Storage and Persistence

The template keeps all application-side state on the `vn-data` claim, a `1Gi` ReadWriteOnce volume on `openebs-backup` mounted at `/data` and exposed as PVC `vn-data-<app_name>-0`:

- `/data/.octop`: Octop home directory containing `octop.db` in SQLite mode, `config.json`, `credential.txt`, `.initialized`, optional `octop-login.txt`, agent workspaces under `agents/`, uploaded files, checkpoints, and backups.
- `/data/.octop-browser`: Browser profiles and record-replay data created under `HOME=/data`. Mounting the full `/data` path, rather than only `/data/.octop`, keeps this directory writable for UID `1000`.

When `enable_postgresql=true`, the KubeBlocks Cluster also creates PVC `data-<app_name>-pg-postgresql-0` (`1Gi` ReadWriteOnce on `openebs-backup`) for PostgreSQL records, users, agents, conversations, and vector extension data. Back up `/data` and PostgreSQL together as a consistent recovery set; restoring only one leaves user metadata and workspace files out of sync. Neither branch uses an object storage bucket.

The Pod runs as UID/GID `1000:1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`. Replacing the Pod with the same application name reuses the existing PVCs; renaming the application creates fresh volumes.

## Scaling

The template fixes Octop to `replicas: 1`, matches `serviceName` to the StatefulSet, and sets the Launchpad minimum and maximum replica annotations to `1`. The default SQLite database and ReadWriteOnce `/data` volume require a single writer; even with PostgreSQL enabled, agent workspaces, browser profiles, and in-process WebSocket state remain local to the Pod. Horizontal scaling therefore requires shared PostgreSQL with pgvector, a shared workspace/storage backend or per-replica strategy, external WebSocket session coordination, and a multi-replica entrypoint. The upstream [Helm guide](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md) documents the multi-replica architecture; this template includes no HorizontalPodAutoscaler.

For vertical tuning, use Canvas resource cards or `kubectl set resources statefulset/<app-name> -n <namespace>`. Start from the validated requests `200m` CPU / `51Mi` memory with limits `2` CPU / `512Mi` memory for the Octop container, `50m / 12Mi` requests and `500m / 128Mi` limits for PostgreSQL helper containers and the `pg-init` Job, and `50m / 51Mi` requests with `500m / 512Mi` limits for the PostgreSQL component. Change one tier at a time, then repeat login, user creation, agent creation, WebSocket ping, Pod replacement, and a 60-second stability sample while checking OOM events, restarts, readiness flaps, logs, and CFS throttling.

Storage starts at `1Gi` for `/data` and another `1Gi` for PostgreSQL when enabled. Clean unused agent workspaces, uploads, browser recordings, and record-replay files to reclaim `/data`; clean unused agents and conversations to reclaim PostgreSQL. If the `openebs-backup` StorageClass supports expansion, enlarge `vn-data-<app-name>-0` or `data-<app-name>-pg-postgresql-0` and verify the new capacity. Otherwise take a consistent backup, stop writes, and migrate to a larger volume or a fresh instance with a different application name.

## Troubleshooting

### Pod stays Pending or a PVC remains unbound

Confirm the workspace has at least `1Gi` free on `openebs-backup` (or `2Gi` when PostgreSQL is enabled) and that quota allows the requested CPU and memory. Inspect the StatefulSet, Pod events, and PVCs:

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
```

An unbound `vn-data-<app-name>-0` or `data-<app-name>-pg-postgresql-0` keeps the Pod from becoming Ready. Resolve storage or quota issues, then wait for the StatefulSet to recreate the Pod.

### `/api/browser/record-replay/status` returns 500 with a `PermissionError`

The entrypoint runs as UID `1000` and creates `/data/.octop-browser/record-replay/recordings` under `HOME=/data`. If a customized template mounts only `/data/.octop` or mounts a volume at a different path, the browser directory falls outside the writable persistent volume. The template fixes this by mounting the `vn-data` claim at `/data` and setting both `HOME=/data` and `OCTOP_HOME=/data/.octop`.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'PermissionError|octop-browser|record-replay'
kubectl -n <namespace> exec <app-name>-0 -- sh -c 'touch /data/.octop-browser/.write-test && rm /data/.octop-browser/.write-test'
```

Keep the claim mounted at `/data` with UID/GID `1000` and `fsGroup: 1000`, then restart the Pod. A `200` response from `/api/browser/record-replay/status` with `ok: false` and a record-daemon-not-running message is expected unless the recording daemon is started.

### PostgreSQL mode stalls in `wait-for-postgresql` or `pg-init`

The application waits for KubeBlocks PostgreSQL readiness, database `octop`, and extension `vector`. Inspect the Cluster, PostgreSQL Pod, Job, Secret, and init-container logs first:

```bash
kubectl -n <namespace> get cluster,pod,job,pvc,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c wait-for-postgresql --tail=100
kubectl -n <namespace> exec <app-name>-pg-postgresql-0 -- sh -c 'psql -U "$POSTGRES_USER" -d octop -tAc "SELECT extname FROM pg_extension WHERE extname='"'"'vector'"'"';"'
```

Confirm the Cluster is `Running`, the PostgreSQL Pod is `4/4 Running`, `data-<app-name>-pg-postgresql-0` is `Bound`, the `pg-init` Job is `1/1`, and extension `vector` is installed. Verify `KB_EMBEDDED_PGVECTOR=on` is present in the Cluster annotation and verify `<app-name>-pg-conn-credential` has `host`, `port`, `username`, and `password`; do not edit KubeBlocks-managed Secrets by hand.

### Login fails, redirects back to `/login`, or opens the setup wizard

The administrator is created only on first boot when `OCTOP_DEFAULT_PASSWORD` satisfies the password policy: at least 8 characters with letters and digits, excluding common weak passwords. If the initial value was rejected or the volume already contains `.initialized`, the deployment input no longer changes the account.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -E 'entrypoint|init|password'
kubectl -n <namespace> exec <app-name>-0 -- sh -c 'sed -E "s/(password|secret)=.*/\1=<redacted>/I" /data/.octop/credential.txt 2>/dev/null || true; ls -la /data/.octop/octop-login.txt 2>/dev/null || true'
```

Use username `admin` with the original `admin_password`, complete the slider verification, and submit again. If the setup wizard appears, open `/data/.octop/octop-login.txt` inside the Pod for the unlock password and create the administrator there. To reset a forgotten password from inside the Pod, run `kubectl -n <namespace> exec -it <app-name>-0 -- octop user passwd admin`. An administrator can reset other users from **Administration → User Management**.

### Chat or expert creation reports no model configured

The template does not inject an LLM provider. The dashboard displays a warning when no model is available, and the agent state can report `octop:agent_errors.no_models_configured`. Open **Administration → Model Configuration**, add a provider such as an OpenAI-compatible endpoint, DashScope, or Ollama, enable at least one model, and test the connection. Then return to `/chat`, create or refresh an expert, and send a message. Check provider reachability from the Pod if configuration succeeds but requests time out or return authentication errors.

### Pod restarts, OOMs, or is throttled under load

The validated profile is `200m` CPU / `51Mi` memory requests and `2` CPU / `512Mi` memory limits for the Octop container. Lower CPU limits failed validation: `500m` caused over `51%` CFS throttling during cold start, and `1` CPU exceeded the `70%` headroom bound at `1.034` cores. Check current usage, OOM events, restart reasons, and logs:

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=200
```

Increase CPU or memory one ladder step at a time, then repeat login, user management, agent creation, WebSocket check, Pod replacement, and a 60-second stability sample. If PostgreSQL mode restarts the PostgreSQL container, inspect its memory and CPU usage on `<app-name>-pg-postgresql-0` and tune the KubeBlocks component resources.

### Getting Help

- [Octop Docker deployment guide](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/docker/README.md)
- [Octop documentation](https://docs.octop.cloud/)
- [Octop GitHub issues](https://github.com/TencentCloud/Octop/issues)
- [Octop Helm guide](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/deploy/helm/octop/README.md)
- [Sealos documentation](https://sealos.io/docs)

## License

Octop is released under the [MIT License](https://github.com/TencentCloud/Octop/blob/v1.0.3b12/LICENSE), copyright (c) 2026 Octop. The upstream GitHub repository reports `MIT` license metadata. This Sealos template follows the license of the `labring-actions/templates` repository.
