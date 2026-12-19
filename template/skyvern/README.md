# Deploy and Host Skyvern on Sealos

Skyvern is an open-source browser automation platform that uses LLMs and computer vision to build, run, and operate AI-powered workflows on any website.

![Skyvern official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/skyvern/website-screenshot.webp)

## About Hosting Skyvern

This Sealos template deploys the pinned Skyvern `v1.0.58` backend, Skyvern UI, and an authenticating nginx proxy as three containers in one single-replica StatefulSet. The stack includes three `1Gi` ReadWriteOnce volumes on `openebs-backup`, one ClusterIP Service, one public HTTPS Ingress, and one Sealos App entry. The default database is SQLite at `/data/skyvern.db`. Setting `enable_postgresql=true` adds a KubeBlocks PostgreSQL `16.4.0` Cluster, PostgreSQL RBAC, a one-shot `pg-init` Job, a `wait-for-postgresql` init container, and a `1Gi` PostgreSQL volume. Setting `enable_s3_storage=true` provisions four private Sealos `ObjectStorageBucket` resources for artifacts, screenshots, browser sessions, and uploads.

The public entry point uses HTTP Basic Authentication configured by the required `ui_username` and `ui_password` deployment inputs. After authenticating, the browser opens `/discover`; live validation covered `/discover`, `/agents`, `/runs`, `/schedules`, and `/settings`, created a New Agent workflow, entered Studio, and started the Studio Live browser. The backend, UI, and nginx Pod logs stayed clean without sustained 5xx responses, tracebacks, or configuration errors. The template bundles no LLM provider credentials, so the initial UI shows "LLM setup required" until an Ollama, OpenRouter, or OpenAI-compatible provider is added under Settings → Custom LLMs.

Live validation on 2026-12-20 covered the default SQLite and local-storage branch, the KubeBlocks PostgreSQL branch with `pg_trgm` and Alembic migrations, and the S3 branch with four private buckets, authenticated upload, pre-signed download with matching SHA-256, and anonymous bucket denial (`403`). The final resource profile uses requests of `400m` CPU / `204Mi` memory and limits of `4` CPU / `2048Mi` memory for the backend; requests `200m` / `12Mi` and limits `2` / `128Mi` for the Skyvern UI; and requests `50m` / `12Mi` and limits `500m` / `128Mi` for nginx. A 77-sample, 165.9-second live window recorded a backend CPU peak of `2.5799` cores, memory peak of `1576.09MiB`, `11/1327` throttled CFS periods (`0.83%`), and zero OOM kills, restarts, or readiness flaps. The same window recorded zero throttled CFS periods for the UI and nginx.

## Common Use Cases

- **Browser workflow automation**: Run recurring portal, back-office, procurement, claims, and reporting workflows with LLM-driven visual browser actions.
- **AI-assisted form filling and data extraction**: Navigate JavaScript-heavy websites, fill multi-step forms, extract structured data, and download artifacts through a visual workflow builder.
- **Self-hosted automation platform**: Keep workflow definitions, runs, credentials, browser sessions, screenshots, and artifacts under your own Kubernetes and storage controls.
- **Operations and compliance teams**: Build repeatable browser processes with run history, scheduling, Studio inspection, and Live browser visibility for technical and non-technical operators.
- **Private AI automation evaluation**: Test Ollama, OpenRouter, or OpenAI-compatible models against real websites while choosing between SQLite and managed PostgreSQL and between local storage and private S3 object storage.

## Dependencies for Skyvern Hosting

- A Sealos workspace able to schedule one single-replica StatefulSet with backend requests of `400m` CPU / `204Mi` memory and limits of `4` CPU / `2048Mi` memory, Skyvern UI requests `200m` / `12Mi` and limits `2` / `128Mi`, nginx requests `50m` / `12Mi` and limits `500m` / `128Mi`, and three `1Gi` ReadWriteOnce claims on `openebs-backup`.
- The required `ui_username` and `ui_password` deployment inputs for the public HTTP Basic Authentication prompt. Both values must be non-empty and must avoid colons and line breaks.
- An optional `enable_postgresql=true` branch that adds one single-replica KubeBlocks PostgreSQL `16.4.0` Cluster, PostgreSQL RBAC resources, one `pg-init` Job, one `wait-for-postgresql` init container, and a fourth `1Gi` ReadWriteOnce volume on `openebs-backup`. The branch enables the `pg_trgm` extension and runs Alembic migrations before Skyvern starts.
- An optional `enable_s3_storage=true` branch that creates four private Sealos `ObjectStorageBucket` resources (`<app_name>-artifacts`, `<app_name>-screenshots`, `<app_name>-browser-sessions`, and `<app_name>-uploads`) and injects their names and object-storage credentials into the backend.
- A public HTTPS hostname with TLS termination, HTTP/1.1 WebSocket upgrade support, `32m` request bodies, and 300-second proxy timeouts. The root Ingress publishes the SPA, REST API, upload routes, artifact routes, and browser streaming traffic on the same generated host.
- A modern browser with JavaScript and WebSocket support for the Skyvern UI. An external LLM provider such as Ollama, OpenRouter, or an OpenAI-compatible endpoint is required for real agent execution; this template ships no API keys or model credentials.
- Operator-managed backups for the application claims, the optional PostgreSQL claim, and the optional object-storage buckets. Keep `/data` and `/app/.skyvern` together in one recovery set so database records, generated credentials, API keys, and uploaded files remain consistent.

### Deployment Dependencies

- [Skyvern official website](https://www.skyvern.com) — Product overview, use cases, platform capabilities, and cloud offering.
- [Skyvern documentation](https://www.skyvern.com/docs/) — Product concepts, workflow guides, SDK, API, and credentials documentation.
- [Official self-hosted overview](https://www.skyvern.com/docs/developers/self-hosted/overview) — Self-hosting model, components, and operations guidance.
- [Official LLM configuration guide](https://www.skyvern.com/docs/self-hosted/llm-configuration) — Provider settings for Ollama, OpenRouter, OpenAI, and compatible models.
- [Skyvern GitHub repository](https://github.com/Skyvern-AI/skyvern) — Source code, issue tracker, examples, and release history.
- [Skyvern v1.0.58 release](https://github.com/Skyvern-AI/skyvern/releases/tag/v1.0.58) — Release matching the pinned backend and UI images.
- [Official Docker Compose file](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/docker-compose.yml) — Upstream PostgreSQL, backend, UI, browser, and artifact service topology.
- [Backend Dockerfile](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/Dockerfile) — Backend image build and browser dependency definition.
- [UI Dockerfile](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/Dockerfile.ui) — Skyvern UI and artifact server image definition.
- [Skyvern license](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/LICENSE) — GNU Affero General Public License v3.0.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/skyvern`)**: Declares the `Skyvern` title, official website `https://www.skyvern.com`, GitHub repository, bilingual descriptions, logo, website screenshot, bilingual README links, `ai` and `tool` categories, generated `app_name`, `app_host`, and `session_secret` defaults, and the `ui_username`, `ui_password`, `enable_postgresql`, and `enable_s3_storage` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one hardened replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated application name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token automounting, sets a 60-second termination grace period, uses `RuntimeDefault` seccomp, sets Pod identity `0:0` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`, and grants no added capabilities.
- **Skyvern backend container (`${{ defaults.app_name }}`)**: Runs `public.ecr.aws/skyvern/skyvern:v1.0.58@sha256:3f01ecea4113f5b7f035f0ecc48bfe30e67e75a316d898455725671d564f94de` with `imagePullPolicy: IfNotPresent`. It uses the Skyvern entrypoint through `/etc/skyvern/start/start-backend`, listens on `0.0.0.0:8000`, manages the database, executes browser workflows with Playwright Chromium in `chromium-headful` mode with CDP streaming, and stores credentials, artifacts, logs, videos, HAR files, downloads, and browser sessions.
- **Skyvern UI container (`skyvern-ui`)**: Runs `public.ecr.aws/skyvern/skyvern-ui:v1.0.58@sha256:dff379fa3fd30c832844021db208d9a35c040af717e8b9ae32e102bd87c23050` with `imagePullPolicy: IfNotPresent`. It serves the workflow builder SPA on port `8080`, serves artifacts on port `9090`, and waits for `/app/.skyvern/credentials.toml` plus the backend `/api/v1/heartbeat` endpoint before starting.
- **Nginx container (`nginx`)**: Runs `nginxinc/nginx-unprivileged:1.31.7-alpine-slim` as non-root UID/GID `101:101` on port `8088`. At startup it writes `/tmp/.htpasswd` from `ui_username` and `ui_password` with mode `0600`, terminates HTTP Basic Authentication for browser and artifact routes, forwards API routes to the backend, and exposes an unauthenticated `/healthz` endpoint.
- **Application ConfigMap (`${{ defaults.app_name }}`)**: Holds `start-backend`, `start-ui`, `start-nginx`, and the nginx `default.conf`. The scripts initialize SQLite schema and Alembic state when SQLite is active, wait for backend readiness and shared credentials, and generate the Basic Auth file at container startup.
- **Application volume claims (`vn-data`, `vn-appvn-skyvern`, `vn-devvn-shm`)**: Three `1Gi` ReadWriteOnce claims on `openebs-backup` mounted at `/data`, `/app/.skyvern`, and `/dev/shm`. `/data` holds the default SQLite database `/data/skyvern.db` plus runtime paths for artifacts, videos, HAR files, logs, temporary data, downloads, browser sessions, and the local credential vault. `/app/.skyvern` holds `.env` and `credentials.toml` shared by backend and UI. `/dev/shm` backs the headful Chromium browser.
- **Optional KubeBlocks PostgreSQL Cluster and RBAC (`${{ defaults.app_name }}-pg`)**: Created when `enable_postgresql` is `true`. Emits a `ServiceAccount`, `Role`, and `RoleBinding` named `<app_name>-pg`, plus an `apps.kubeblocks.io/v1alpha1` `Cluster` using `postgresql-16.4.0`, `clusterDefinitionRef: postgresql`, one `postgresql` component replica, `disableExporter: true`, `enabledLogs: [running]`, `switchPolicy.type: Noop`, `terminationPolicy: Delete`, preferred Pod anti-affinity, and the `data` volume claim template.
- **Optional PostgreSQL data volume (`data`)**: The KubeBlocks Cluster requests `1Gi` ReadWriteOnce from `openebs-backup` and creates PVC `data-<app_name>-pg-postgresql-0` for Skyvern workflow, organization, task, and extension data.
- **Optional `pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: A hardened one-shot `batch/v1` Job using `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`. It waits for PostgreSQL readiness for up to 300 attempts, creates the `skyvern` database when absent, and runs `CREATE EXTENSION IF NOT EXISTS pg_trgm`. It uses `backoffLimit: 5`, `activeDeadlineSeconds: 600`, and `ttlSecondsAfterFinished: 300`.
- **Optional `wait-for-postgresql` init container**: Added to the StatefulSet only when `enable_postgresql` is `true`. It polls the `skyvern` database until `pg_extension` contains `pg_trgm`, then exits so the backend container can run Alembic migrations and start.
- **Optional private object-storage buckets (`${{ defaults.app_name }}-artifacts`, `${{ defaults.app_name }}-screenshots`, `${{ defaults.app_name }}-browser-sessions`, `${{ defaults.app_name }}-uploads`)**: Four `objectstorage.sealos.io/v1` `ObjectStorageBucket` resources created only when `enable_s3_storage` is `true`. Every bucket uses `policy: private` and carries the application deployment-manager label.
- **Optional local-storage marker ConfigMap (`${{ defaults.app_name }}-local-storage`)**: Created only when `enable_s3_storage` is `false`. It records `mode: local` while the backend runs with `SKYVERN_STORAGE_TYPE=local` and stores artifact-related files on `/data`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes named port `http` on port `80` and forwards it to the nginx container port `8088`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` using the platform certificate Secret, forces TLS redirects, uses HTTP backend protocol, allows request bodies up to `32m`, configures `64k` buffers and `4 128k` large client headers, disables proxy buffering, uses HTTP/1.1, sets 300-second proxy read and send timeouts, and caches common static assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `Skyvern` with `displayType: normal` and the generated HTTPS URL, providing Launchpad, Desktop, and Canvas access.
- **Runtime inventory**: The SQLite and local-storage branch creates one StatefulSet with three containers, two ConfigMaps, three PVCs, one Service, one Ingress, and one App entry. `enable_postgresql=true` adds one KubeBlocks `Cluster`, three RBAC resources, one `pg-init` Job, one `wait-for-postgresql` init container, and one PostgreSQL PVC. `enable_s3_storage=true` replaces the local-storage marker ConfigMap with four private `ObjectStorageBucket` resources. The template creates no Redis, message queue, or standalone custom Secret resource.

**Configuration:**

- **Pinned images and listeners**: Backend `public.ecr.aws/skyvern/skyvern:v1.0.58@sha256:3f01ecea4113f5b7f035f0ecc48bfe30e67e75a316d898455725671d564f94de` on port `8000`; UI `public.ecr.aws/skyvern/skyvern-ui:v1.0.58@sha256:dff379fa3fd30c832844021db208d9a35c040af717e8b9ae32e102bd87c23050` on ports `8080` and `9090`; nginx `nginxinc/nginx-unprivileged:1.31.7-alpine-slim` on port `8088`; PostgreSQL helper image `public.ecr.aws/docker/library/postgres:16.4-alpine`. The Service maps port `80` to nginx port `8088`.
- **Generated names and public URL**: Defaults create `skyvern-${{ random(8) }}` for both `app_name` and `app_host`, and a `64`-character `session_secret` mapped to `SECRET_KEY`. `SKYVERN_BASE_URL`, the Ingress host, the App URL, UI API `VITE_API_BASE_URL`, WebSocket `VITE_WSS_BASE_URL`, and artifact `VITE_ARTIFACT_API_BASE_URL` all use `https://<app_host>.<Sealos domain>`.
- **Basic Authentication inputs**: `ui_username` is required with default `admin`; `ui_password` is required with no default. Both values must be non-empty and must not contain colons or line breaks. `start-nginx` formats them into `/tmp/.htpasswd` with mode `0600` and starts nginx. Missing or invalid values prevent nginx from starting.
- **Public routes and authentication boundaries**: Through the root Ingress, `/` and `/ui-session` reach the UI on `127.0.0.1:8080` with HTTP Basic Authentication and WebSocket upgrade support; `/api/v1/internal/` reaches the backend on `127.0.0.1:8000` with Basic Authentication and loopback client headers; `/artifact/` and `/artifacts/` reach the UI artifact server on `127.0.0.1:9090` with Basic Authentication, with `/artifacts/<path>` rewritten to `/artifact/<path>`; `/api/` and `/v1/` reach the backend without nginx Basic Authentication and are protected by Skyvern's own `x-api-key` and session token checks, with WebSocket upgrade support, buffering disabled, and 3600-second proxy timeouts; `/healthz` returns `200` with body `ok` without authentication. Anonymous `/` returned `401`; `/api/v1/organizations/me` returned `403` without an API key and `200` after obtaining a token from `/ui-session`.
- **Request and proxy limits**: The Ingress allows `32m` request bodies, disables proxy buffering, uses HTTP/1.1, sets 300-second proxy read and send timeouts, and buffers request headers at `64k` with `4` large header buffers of `128k`. Inside the Pod, nginx sets `client_max_body_size 100m`, while public traffic is bounded by the Ingress `32m` limit.
- **LLM provider configuration**: The template ships no LLM provider keys or default model. After login, the UI shows "LLM setup required" until a provider is configured under Settings → Custom LLMs, where Ollama, OpenRouter, or an OpenAI-compatible endpoint can be added.
- **Database mode input**: `enable_postgresql` is a boolean input defaulting to `false`. With `false`, `DATABASE_BACKEND=sqlite` and `DATABASE_STRING=sqlite+aiosqlite:////data/skyvern.db`. With `true`, `DATABASE_BACKEND=postgresql` and `DATABASE_STRING=postgresql+psycopg://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/skyvern`, with connection fields read from Secret `<app_name>-pg-conn-credential`.
- **SQLite startup behavior**: The `start-backend` wrapper sets `SKYVERN_ENV_FILE=/app/.skyvern/.env`, ensures the SQLite schema at `DATABASE_STRING`, stamps Alembic to the current head, sets `ALLOWED_SKIP_DB_MIGRATION_VERSION` to that head, and executes the upstream Skyvern entrypoint. The `start-ui` wrapper waits for `/app/.skyvern/credentials.toml` and backend `/api/v1/heartbeat` before starting the UI server.
- **PostgreSQL initialization**: When `enable_postgresql` is `true`, the KubeBlocks Cluster runs `postgresql-16.4.0` as one replica. `pg-init` creates the `skyvern` database and `pg_trgm` extension; `wait-for-postgresql` blocks application startup until `pg_trgm` is queryable; the backend then runs Alembic migrations and stores workflow data in PostgreSQL.
- **Object storage mode input**: `enable_s3_storage` is a boolean input defaulting to `false`. With `true`, the template creates four private buckets, sets `SKYVERN_STORAGE_TYPE=s3`, maps `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and the external endpoint from Secret `object-storage-key` to `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL`, and `AWS_ENDPOINT_URL_S3`, and maps `AWS_S3_BUCKET_ARTIFACTS`, `AWS_S3_BUCKET_SCREENSHOTS`, `AWS_S3_BUCKET_BROWSER_SESSIONS`, and `AWS_S3_BUCKET_UPLOADS` from the per-bucket object-storage Secrets. With `false`, `SKYVERN_STORAGE_TYPE=local` and local files remain on `/data`.
- **Runtime environment**: `ENV=local`, `SKYVERN_DEV_NO_RELOAD=true`, `LOG_LEVEL=INFO`, `PORT=8000`, `SKYVERN_TELEMETRY=false`, `BROWSER_TYPE=chromium-headful`, `BROWSER_STREAMING_MODE=cdp`, `ENABLE_CODE_BLOCK=true`, `CREDENTIAL_VAULT_TYPE=skyvern`, `ENABLE_LOCAL_CREDENTIAL_VAULT=true`, and `AWS_REGION=us-east-1`. The UI uses `VITE_BROWSER_STREAMING_MODE=cdp`, `VITE_ENABLE_LOG_ARTIFACTS=false`, `VITE_ENABLE_CODE_BLOCK=true`, `SKYVERN_API_BASE_URL=http://127.0.0.1:8000/api/v1`, and `SKYVERN_CREDENTIALS_FILE=/app/.skyvern/credentials.toml`.
- **Persistent storage paths**: `vn-data` mounts `1Gi` at `/data`; `vn-appvn-skyvern` mounts `1Gi` at `/app/.skyvern`; `vn-devvn-shm` mounts `1Gi` at `/dev/shm`; all three use `openebs-backup`. The backend paths are `/data/credential_vault`, `/data/videos`, `/data/har`, `/data/log`, `/data/artifacts`, `/data/temp`, `/data/downloads`, `/data/browser_sessions`, and `/data/skyvern.db` for SQLite. Chromium browser binaries live in the image at `/root/.cache/ms-playwright`.
- **Health probes**: The backend calls `GET /api/v1/heartbeat` on port `8000`; startup runs every 5 seconds with failure threshold `120`, readiness every 10 seconds with threshold `3`, and liveness every 30 seconds with threshold `3`, all with a 5-second timeout. The UI calls `GET /` on port `8080`; startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `3`, and liveness every 30 seconds with threshold `3` with a 3-second timeout. Nginx calls `GET /healthz` on port `8088`; startup runs every 5 seconds with failure threshold `30`, readiness every 10 seconds with threshold `3`, and liveness every 30 seconds with threshold `3` with a 3-second timeout.
- **Runtime security**: The Pod disables ServiceAccount token automounting, uses `RuntimeDefault` seccomp, and runs with Pod UID/GID `0:0` and `fsGroup: 1000`. Backend and UI containers run as `0:0` with `allowPrivilegeEscalation: false` and all Linux capabilities dropped. Nginx runs as non-root `101:101` with `allowPrivilegeEscalation: false` and all capabilities dropped. PostgreSQL init and Job containers run as `70:70` with `allowPrivilegeEscalation: false` and all capabilities dropped.
- **Timezone**: The template sets no `TZ` variable, so container timestamps use the image default timezone.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Skyvern backend container (`${{ defaults.app_name }}`) | 400m | 4 | 204Mi | 2048Mi | `1Gi` ReadWriteOnce each via `vn-data` at `/data`, `vn-appvn-skyvern` at `/app/.skyvern`, and `vn-devvn-shm` at `/dev/shm` on `openebs-backup` |
| Skyvern UI container (`skyvern-ui`) | 200m | 2 | 12Mi | 128Mi | Shares `vn-data` at `/data` and `vn-appvn-skyvern` at `/app/.skyvern` on `openebs-backup` |
| Nginx container (`nginx`) | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4` `postgresql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |

Resource tuning on 2026-12-20 used a 77-sample, 165.9-second live window across cold start, login, workflow creation, Studio Live browser startup, and page navigation. The backend became Ready at `45.649` seconds and recorded a `2.5799`-core CPU peak (`64.5%` of its `4`-core limit), `1576.09MiB` memory peak, `11/1327` throttled CFS periods (`0.83%`), zero OOM kills, zero restarts, and zero readiness flaps; its final 60-second CPU peak was `0.0448` cores. The UI became Ready at `46.208` seconds and recorded a `0.7242`-core CPU peak (`36.2%` of its `2`-core limit), `60.78MiB` memory peak, `0/282` throttled CFS periods, zero OOM kills, zero restarts, and zero readiness flaps; its final 60-second CPU peak was `0.0377` cores. Nginx became Ready at `1.125` seconds and recorded a `0.0282`-core CPU peak (`5.64%` of its `500m` limit), `30.92MiB` memory peak, `0/202` throttled CFS periods, zero OOM kills, zero restarts, and zero readiness flaps; its final 60-second CPU peak was `0.0233` cores. Earlier tuning runs rejected backend limits of `2` CPU (`2.0226`-core peak) and `3` CPU (`2.8677`-core hot-cache cold-start peak), UI limits of `500m` (`20.43%` CFS throttling) and `1` CPU (`0.7006`-core peak), and an nginx limit of `200m` (`24.24%` CFS throttling). The PostgreSQL branch completed Cluster startup, `pg-init`, `wait-for-postgresql`, Alembic migrations, and Pod-replacement persistence validation with the listed helper and database resources.

## Why Deploy Skyvern on Sealos?

Sealos combines Kubernetes compute, persistent storage, private object storage, public HTTPS networking, and application operations into one platform for self-hosted browser automation:

- **One-click deployment**: Create the Skyvern backend, Skyvern UI, nginx proxy, persistent volumes, Service, HTTPS Ingress, App entry, and optional KubeBlocks PostgreSQL or private object-storage resources from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect Pods, init containers, logs, events, PVCs, Jobs, Services, Ingress, and optional KubeBlocks Clusters in Canvas while the workload runs with hardened container security settings.
- **Persistent self-hosted storage**: Keep workflow data, credentials, browser sessions, screenshots, downloads, HAR files, videos, and logs on persistent claims backed by `openebs-backup`.
- **Private S3 object storage option**: Provision four private Sealos `ObjectStorageBucket` resources with automatic credential injection for artifacts, screenshots, browser sessions, and uploads.
- **Automatic public HTTPS and WebSocket routing**: Receive a managed TLS hostname, HTTP/1.1 WebSocket proxying, `32m` request bodies, 300-second browser and API proxy timeouts, and Basic Authentication without maintaining a separate reverse proxy.
- **Pay-as-you-go resources**: Start from validated requests and limits, monitor live CPU, memory, CFS throttling, and PVC usage, and tune each container in Canvas as workload volume grows.
- **Canvas, AI dialog, and resource cards**: Operate the stack visually from the Sealos desktop, inspect topology and logs, adjust resources interactively, and manage persistence and networking from one workspace.
- **Open-source automation stack**: Run AGPL-3.0 licensed Skyvern `v1.0.58` with full control over data residency, models, credentials, backups, upgrades, and network policy.

## Deployment Guide

1. Open the [Skyvern template](https://sealos.io/products/app-store/skyvern) and click **Deploy Now**.
2. Provide the required `ui_username` (default `admin`) and `ui_password` for HTTP Basic Authentication. Optionally set `enable_postgresql=true` for KubeBlocks PostgreSQL `16.4` or `enable_s3_storage=true` for four private object-storage buckets, confirm the generated `app_name` and `app_host`, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after images are pulled and the StatefulSet becomes Ready. Open Canvas and inspect the StatefulSet, Pod, ConfigMaps, PVCs, Service, Ingress, App entry, and any optional PostgreSQL or object-storage resources.
4. Wait until the Skyvern Pod reports `3/3 Running` with zero restarts, every application PVC reports `Bound`, and the optional `<app_name>-pg` KubeBlocks Cluster reports `Running` with `<app_name>-pg-init` completed. Verify the public health endpoint and startup logs:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get cluster,job,objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/healthz
```

The health endpoint returns `200` with body `ok`. Backend logs show the Skyvern API server on port `8000`, and UI logs show the web application and artifact server ready.

5. Open `https://<app-host>.<Sealos domain>/` in a browser, enter `ui_username` and `ui_password` in the HTTP Basic Authentication dialog, and wait for `/discover` to load.
6. Open Settings → Custom LLMs to add an Ollama, OpenRouter, or OpenAI-compatible model provider, then navigate to `/agents`, click **New Agent** to create a workflow, enter Studio, and start the Studio Live browser. Review `/runs`, `/schedules`, and `/settings` to confirm the initial workspace is usable.

## Login and First-Boot Setup

Skyvern uses HTTP Basic Authentication at the public entry point. The username and password come directly from the required `ui_username` and `ui_password` deployment inputs; the template creates no separate Skyvern account, signup flow, or preset credential beyond the `ui_username` default of `admin`.

1. **Open the public URL**: Browse to `https://<app-host>.<Sealos domain>/`. Anonymous requests to `/` return HTTP `401` and display the browser's Basic Authentication prompt.
2. **Enter deployment credentials**: Supply `ui_username` and `ui_password` exactly as configured in the deployment. Both values must be non-empty and must not contain colons or line breaks.
3. **Reach the workspace**: After authentication, the browser redirects to `/discover`, showing "What task would you like to accomplish?". Navigate to `/agents` to see **My Agents**, click **New Agent**, and enter the Studio workflow builder.
4. **Verify the Studio Live browser**: In Studio, confirm the Live panel is visible and can start a browser session. The template configures `chromium-headful` with CDP streaming and mounts `/dev/shm` for browser stability.
5. **Configure an LLM provider**: If the UI shows "LLM setup required", open Settings → Custom LLMs and add an Ollama, OpenRouter, or OpenAI-compatible provider with its endpoint, API key, and model name. Agent runs require a configured provider.
6. **API and artifact authentication**: Browser UI, `/ui-session`, `/api/v1/internal/`, `/artifact/`, and `/artifacts/` use HTTP Basic Authentication. Protected API clients calling `/api/` or `/v1/` use Skyvern's `x-api-key` header. API credentials generated by Skyvern are stored in `/app/.skyvern/credentials.toml` on the shared application volume.
7. **Credential recovery**: There is no email-based password reset flow. To rotate or recover the public Basic Authentication password, update `ui_password` in the Skyvern deployment inputs and roll the StatefulSet so the nginx container regenerates `/tmp/.htpasswd`; keep the same `app_name` and PVCs to preserve data.

## Using Skyvern

### Workflow builder and Studio browser

After Basic Authentication, `/discover` is the entry workspace. Live validation navigated `/discover`, `/agents`, `/runs`, `/schedules`, and `/settings`, created a New Agent workflow, entered Studio, and started the Studio Live browser. The Run History and Schedules pages load through the same authenticated UI session, and the Settings page exposes Custom LLMs and API key management. Verify the Pod logs after initial navigation and confirm there are no repeated 5xx responses or tracebacks.

### Model configuration

The template deploys Skyvern without provider credentials so you can attach your own model account after the stack is healthy. The initial UI reports "LLM setup required". In Settings → Custom LLMs, add Ollama, OpenRouter, or an OpenAI-compatible provider, then run a small workflow from `/agents` or `/discover` and inspect `/runs` for model responses. Keep provider keys in Skyvern's configuration or your secret-management process and preserve the application volumes so the configuration remains available after Pod replacement.

### Artifact uploads and private object storage

When `enable_s3_storage=true`, the backend writes artifacts, screenshots, browser sessions, and uploads to four private Sealos buckets. Live validation uploaded a text file through `/v1/upload_file`, downloaded it through a pre-signed URL with HTTP `200` and a matching SHA-256 digest, deleted the object with HTTP `204`, and confirmed direct anonymous bucket access returns HTTP `403`. Use supported file extensions for uploads; the validated build returned HTTP `415` for `.bin` uploads due to the application's extension allowlist. With `enable_s3_storage=false`, the same runtime data stays on the `/data` persistent volume and `SKYVERN_STORAGE_TYPE=local` is active.

### Database modes and persistence checks

The default SQLite mode stores records at `/data/skyvern.db`; live validation created an organization and workflow, replaced the Pod, and confirmed both remained available. With `enable_postgresql=true`, `pg-init` creates the `skyvern` database and `pg_trgm` extension, `wait-for-postgresql` confirms the extension, and the backend runs Alembic migrations. Live validation confirmed the KubeBlocks PostgreSQL `16.4` Cluster reached `Running`, `pg-init` succeeded, migrations completed, a workflow was created, and the workflow survived Pod replacement.

## Storage and Persistence

Skyvern persists state across the following volumes and buckets:

- `vn-data-<app-name>-0`: `1Gi` ReadWriteOnce on `openebs-backup`, mounted at `/data` in backend and UI containers. It holds `/data/skyvern.db` in SQLite mode and the local runtime directories `/data/artifacts`, `/data/videos`, `/data/har`, `/data/log`, `/data/temp`, `/data/downloads`, `/data/browser_sessions`, and `/data/credential_vault`.
- `vn-appvn-skyvern-<app-name>-0`: `1Gi` ReadWriteOnce on `openebs-backup`, mounted at `/app/.skyvern` in backend and UI containers. It holds the generated `.env` and `credentials.toml` used by the UI and API integration.
- `vn-devvn-shm-<app-name>-0`: `1Gi` ReadWriteOnce on `openebs-backup`, mounted at `/dev/shm` in the backend container for headful Chromium shared memory.
- `data-<app-name>-pg-postgresql-0`: `1Gi` ReadWriteOnce on `openebs-backup` when `enable_postgresql=true`, holding Skyvern database tables and the `pg_trgm` extension.
- Four private `ObjectStorageBucket` resources when `enable_s3_storage=true`: `<app-name>-artifacts`, `<app-name>-screenshots`, `<app-name>-browser-sessions`, and `<app-name>-uploads`.

Back up the three application claims together, and include the PostgreSQL claim when enabled and the object-storage buckets when S3 mode is enabled. The `/app/.skyvern` claim contains generated credentials that the UI uses to talk to the backend; restoring `/data` alone can leave the UI and backend out of sync. Validate a restore by starting the stack, confirming the Pod is Ready, authenticating through the public URL, opening an existing workflow in `/agents`, checking `/runs`, and retrieving a stored artifact or upload. Clean up unused workflows and artifacts through Skyvern or supported storage tools before shrinking or migrating volumes. If `openebs-backup` supports expansion, enlarge the individual claim and verify the new capacity; otherwise stop writes, take a consistent backup, and migrate to a larger claim or a new deployment with unique names.

## Scaling

This template fixes the Skyvern StatefulSet at one replica with Launchpad minimum and maximum replicas set to `1`. The default SQLite database and the three ReadWriteOnce claims bind application state to one writer Pod; Chromium browser sessions and Studio Live streaming also keep runtime state inside the backend Pod. The template includes no HorizontalPodAutoscaler. Horizontal scaling requires an upstream-supported multi-instance design with shared PostgreSQL, shared object storage, externalized browser workers, and session routing.

Scale vertically through the Canvas resource card or `kubectl set resources`. Start with backend requests `400m` CPU / `204Mi` memory and limits `4` CPU / `2048Mi` memory; UI requests `200m` / `12Mi` and limits `2` / `128Mi`; nginx requests `50m` / `12Mi` and limits `500m` / `128Mi`; `wait-for-postgresql` and `pg-init` requests `50m` / `12Mi` and limits `500m` / `128Mi`; and PostgreSQL requests `50m` / `51Mi` and limits `500m` / `512Mi`. Adjust one container and tier at a time, then repeat cold start, Basic Auth login, `/discover` and `/agents` navigation, New Agent workflow creation, Studio Live browser startup, and a 60-second stability sample while checking OOM events, restarts, readiness flaps, logs, and CFS throttling.

Storage begins at `3Gi` across the three application claims, plus `1Gi` for PostgreSQL when enabled. Increase `vn-data` as artifacts, videos, HAR files, logs, browser sessions, and downloads accumulate; increase the PostgreSQL claim as workflow history and organization data grow; and increase `vn-devvn-shm` if Chromium workloads require more shared memory. When S3 mode is enabled, monitor the four private buckets and expand their usage allocation as uploads and browser sessions grow. Keep `/app/.skyvern` backed up and sized for credentials and environment state.

## Troubleshooting

### Basic Authentication rejects credentials or returns HTTP 401

The public UI and artifact routes use Basic Authentication generated from `ui_username` and `ui_password`. An anonymous `/` request intentionally returns `401`, and API calls to `/api/` or `/v1/` without an API key return `403` or `401` from Skyvern's own authentication layer.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c nginx --tail=200
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[?(@.name=="nginx")].env}'
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/
curl -fsS https://<app-host>.<Sealos domain>/healthz
```

Confirm `ui_username` and `ui_password` contain no colons or line breaks and are present on the nginx container. If credentials were changed, roll the StatefulSet so `start-nginx` regenerates `/tmp/.htpasswd`. For API clients, obtain a Skyvern API key from the UI settings or `/app/.skyvern/credentials.toml` and send it as `x-api-key`.

### Skyvern UI stays unready or shows "Unable to verify Skyvern API key"

The UI wrapper waits for `/app/.skyvern/credentials.toml` and the backend `/api/v1/heartbeat` endpoint before starting. A missing shared claim, failed backend startup, or SQLite initialization error keeps the UI waiting or leaves credentials unavailable.

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300
kubectl -n <namespace> logs <app-name>-0 -c skyvern-ui --tail=200
kubectl -n <namespace> get pvc | grep <app-name>
```

Verify all three application PVCs are `Bound`, the backend container is Ready, and `/app/.skyvern` is writable through the `vn-appvn-skyvern` claim. If the backend failed while initializing SQLite or running migrations, inspect its logs for database or Alembic errors before deleting the failing Pod to retry startup.

### PostgreSQL mode stalls in `wait-for-postgresql` or `pg-init`

When `enable_postgresql=true`, the StatefulSet waits for the KubeBlocks PostgreSQL Cluster and the `skyvern` database to expose `pg_trgm`. `pg-init` creates the database and extension and retries within its Job limits.

```bash
kubectl -n <namespace> get cluster,pod,job,pvc | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> logs <app-name>-0 -c wait-for-postgresql --tail=200
kubectl -n <namespace> describe cluster <app-name>-pg
```

Confirm the `<app-name>-pg` Cluster reports `Running`, its `data-<app-name>-pg-postgresql-0` PVC is `Bound`, and the Secret `<app-name>-pg-conn-credential` exists. Check PostgreSQL Pod logs and storage capacity if `pg-init` cannot connect or create `pg_trgm`. If the Job exhausted `backoffLimit`, resolve the database issue and recreate the Job by redeploying with the same `app_name`.

### S3 uploads or artifact access fail

When `enable_s3_storage=true`, the backend requires four private buckets, valid `object-storage-key` credentials, and a reachable external object-storage endpoint. Anonymous direct bucket access returning `403` is expected because access is authenticated through the application or pre-signed URLs. The validated build rejects unsupported extensions such as `.bin` with HTTP `415`.

```bash
kubectl -n <namespace> get objectstoragebucket | grep <app-name>
kubectl -n <namespace> get secret | grep -E 'object-storage-key|<app-name>'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=300 | grep -i -E 's3|bucket|upload|storage'
```

Confirm all four buckets exist, the backend has `SKYVERN_STORAGE_TYPE=s3`, and four per-bucket object-storage Secrets exist for `<app-name>-artifacts`, `<app-name>-screenshots`, `<app-name>-browser-sessions`, and `<app-name>-uploads`. If a bucket or Secret is missing, redeploy with `enable_s3_storage=true` or switch to local mode on the persistent volume.

### Studio Live browser crashes or Pod restarts under load

The backend runs headful Chromium with Playwright and uses `/dev/shm` plus the `chromium-headful` browser type. Browser-heavy tasks can expose insufficient shared memory, CPU throttling, or memory pressure.

```bash
kubectl -n <namespace> top pod <app-name>-0 --containers
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=300
kubectl -n <namespace> logs statefulset/<app-name> -c skyvern-ui --previous --tail=200
```

Check that `vn-devvn-shm-<app-name>-0` is `Bound`, inspect OOMKilled events and CFS throttling, and tune one container and resource tier at a time. The validated profile uses `4` CPU / `2048Mi` for the backend, `2` CPU / `128Mi` for the UI, and `500m` CPU / `128Mi` for nginx. Re-run login, workflow creation, Studio Live browser startup, and a 60-second stability sample after each change.

### Agent runs report that LLM setup is required

Skyvern requires an LLM provider for task execution. The template intentionally starts without provider credentials, so a fresh deployment shows "LLM setup required" until a model is configured.

Configure a provider under Settings → Custom LLMs, choosing Ollama, OpenRouter, or an OpenAI-compatible endpoint, and verify the endpoint URL, API key, and model name. Run a small task in `/discover` and inspect `/runs` for completion or provider errors. Preserve `/app/.skyvern` and `/data` when replacing the Pod so saved configuration and credentials remain available.

### Getting Help

- [Skyvern self-hosted overview](https://www.skyvern.com/docs/developers/self-hosted/overview)
- [Skyvern LLM configuration](https://www.skyvern.com/docs/self-hosted/llm-configuration)
- [Skyvern GitHub issues](https://github.com/Skyvern-AI/skyvern/issues)
- [Skyvern API and documentation](https://www.skyvern.com/docs/)
- [Sealos documentation](https://sealos.io/docs)

## License

Skyvern is licensed under the [GNU Affero General Public License v3.0](https://github.com/Skyvern-AI/skyvern/blob/v1.0.58/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
