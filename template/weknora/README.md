# Deploy and Host WeKnora on Sealos

WeKnora is an open-source knowledge platform that turns documents into citation-backed answers with hybrid search, reusable agents, and a maintainable knowledge base. This Sealos template runs the pinned `v0.9.1` application as a single-replica StatefulSet with DocReader, Redis, the web UI, conditional KubeBlocks PostgreSQL 16.4 or SQLite, conditional private Sealos object storage or local persistent storage, a managed HTTPS Ingress, and first-user owner setup.

![WeKnora chat interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/weknora/website-screenshot.webp)

## About Hosting WeKnora

The template deploys one application StatefulSet, one DocReader Deployment, one UI Deployment, one KubeBlocks Redis 7.2.7 replication Cluster with Redis and Sentinel components, three ClusterIP Services, one TLS Ingress, and one Sealos App entry. Setting `enable_postgresql=true` adds a KubeBlocks PostgreSQL 16.4.0 Cluster with pgvector and `pg_search`, its RBAC resources, a `pg-search` ConfigMap, and a database initialization Job; the default `false` branch stores the database at `/data/files/weknora.db` on SQLite with FTS5 indexing. Setting `enable_s3_storage=true` creates a private `ObjectStorageBucket`; the default `false` branch mounts a `1Gi` ReadWriteOnce `vn-datavn-files` volume at `/data/files`.

The application image bundles the Go API, document ingestion pipeline, hybrid retrieval, SSE chat streaming, and automatic database migrations. A derived `v0.9.1` image adds the `anydoc` and `sqlite_fts5` build tags so SQLite keyword indexing works, and rewrites one PostgreSQL generated-question predicate for compatibility with `pg_search` `0.24.3`. DocReader parses uploaded documents over authenticated gRPC on port `50051`, Redis stores streaming state, and the UI proxies browser requests to the application on port `8080`.

Live Sealos validation on 2026-12-19 deployed and passed all four boolean combinations of `enable_postgresql` and `enable_s3_storage`. Each branch verified first-user registration becoming the workspace owner, login, creation of embedding/chat/rerank models and a knowledge base, Markdown upload, completed parsing and summary generation, authenticated download with matching SHA-256, hybrid search returning the document marker, and SSE chat returning a cited answer. Unauthenticated `GET /api/v1/models` returned HTTP `401`, an authenticated unknown `/api/v1/...` route returned HTTP `404`, and every tested Pod reported Ready with zero restarts and zero OOM kills. The PostgreSQL branches confirmed `pgvector` and `pg_search` `0.24.3`; the S3 branches stored the uploaded object in a private bucket whose anonymous direct request returned HTTP `403`; the SQLite branch stored `/data/files/weknora.db`; and the local-storage branch bound a `1Gi` `/data/files` claim.

## Common Use Cases

- **Enterprise knowledge base and Q&A**: Turn internal documents into a searchable workspace with hybrid keyword and vector retrieval and cited answers.
- **Document parsing and summarization**: Use DocReader to parse uploaded Markdown and other supported formats, generate summaries, and inspect chunk-level content.
- **AI agent and automation workspace**: Combine knowledge bases with agents, automations, skills, MCP tools, and shared spaces on one self-hosted server.
- **Private RAG deployment**: Choose SQLite and a local `1Gi` volume for a small self-contained deployment, or enable KubeBlocks PostgreSQL and private Sealos object storage for larger or shared workloads.
- **API and integration access**: Create workspace-scoped models, knowledge bases, and API clients programmatically with bearer authentication and SSE streaming.
- **Team knowledge operations**: Keep documents, summaries, chunks, and retrieval results in a self-managed environment with controlled access to models and storage.

## Dependencies for WeKnora Hosting

- A Sealos workspace able to schedule the validated resource profile: application requests `50m` CPU and `51Mi` memory with limits `500m` CPU and `512Mi` memory; PostgreSQL, Redis, and Sentinel use the same request and limit tier; DocReader uses `50m / 25Mi` requests and `500m / 256Mi` limits; the UI uses `50m / 12Mi` requests and `500m / 128Mi` limits; init containers and the `pg-init` Job use `50m / 12Mi` requests and `500m / 128Mi` limits.
- A database choice through `enable_postgresql`: the default `false` value uses SQLite at `/data/files/weknora.db`; `true` provisions one KubeBlocks PostgreSQL `16.4.0` Cluster with `pgvector`, `pg_search` `0.24.3`, a `1Gi` ReadWriteOnce `data` volume on `openebs-backup`, and a one-shot `pg-init` Job.
- A storage choice through `enable_s3_storage`: the default `false` value provisions one `1Gi` ReadWriteOnce `vn-datavn-files` volume at `/data/files`; `true` provisions one private Sealos `ObjectStorageBucket` and removes the application files volume.
- Two `1Gi` ReadWriteOnce volumes for Redis and Sentinel on `openebs-backup`, plus the `1Gi` PostgreSQL volume when PostgreSQL is enabled, and the `1Gi` application files volume whenever SQLite or local storage is active.
- A public HTTPS hostname with WebSocket and SSE support. The Ingress supplies managed TLS, HTTP-to-HTTPS redirection, a `32m` body limit, HTTP/1.1 proxy handling, disabled proxy buffering, 300-second read and send timeouts, and static-asset caching.
- A unique `app_name` and `app_host` per instance. `APP_EXTERNAL_URL`, `FRONTEND_BASE_URL`, the Ingress host, and the App link all derive from the generated HTTPS address.
- Outbound HTTPS access from the application Pod to the model providers or OpenAI-compatible endpoints configured by the operator. The template brings no model API keys; remote model URLs are subject to the application's SSRF check and must resolve to a public endpoint.
- A modern browser with JavaScript and streaming support for the web UI, plus HTTPS access for API clients using bearer tokens.
- Operator-managed backups for the database, uploaded files or S3 bucket objects, and the generated `JWT_SECRET`, `SYSTEM_AES_KEY`, `SYSTEM_SIGNING_KEY`, and `GRPC_AUTH_TOKEN` values.

### Deployment Dependencies

- [WeKnora official website](https://weknora.weixin.qq.com/) - Product overview, capabilities, and entry to hosted and self-hosted options.
- [WeKnora documentation](https://weknora.weixin.qq.com/docs/) - Installation, configuration, quickstart, upgrades, and feature guides.
- [WeKnora GitHub repository](https://github.com/Tencent/WeKnora) - Application source code, issue tracker, and release history.
- [Official installation guide](https://weknora.weixin.qq.com/docs/01-getting-started/02-installation) - Supported deployment topologies, hardware requirements, and installation steps.
- [Official Docker Compose file](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker-compose.yml) - Reference topology for frontend, application, DocReader, Redis, and optional services.
- [Official Helm chart](https://github.com/Tencent/WeKnora/tree/v0.9.1/helm) - Kubernetes reference chart and container topology.
- [Official application Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker/Dockerfile.app) - Build definition for the WeKnora API and ingestion server.
- [Official DocReader Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/docker/Dockerfile.docreader) - Document parsing service build definition.
- [Official UI Dockerfile](https://github.com/Tencent/WeKnora/blob/v0.9.1/frontend/Dockerfile) - Vite frontend build and nginx runtime definition.
- [Derived application image source](https://github.com/yangchuansheng/weknora-app-sqlite-fts5-build) - Build record for the SQLite FTS5 and PostgreSQL compatible `v0.9.1` application image used by this template.
- [WeKnora v0.9.1 release](https://github.com/Tencent/WeKnora/releases/tag/v0.9.1) - Release matching the pinned image versions and digests.
- [WeKnora GitHub issues](https://github.com/Tencent/WeKnora/issues) - Bug reports, feature requests, and troubleshooting support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/weknora`)**: Defines the `WeKnora` title, official website, GitHub repository, bilingual descriptions, icon, screenshot, README links, `ai` and `tool` categories, generated `app_name` and `app_host`, generated secrets (`jwt_secret`, `system_aes_key`, `system_signing_key`, `grpc_auth_token`), and the boolean inputs `enable_postgresql` and `enable_s3_storage`.
- **Conditional object storage resources**: When `enable_s3_storage=true`, the template creates a private `ObjectStorageBucket` named after the generated application and a `<app>-storage` ConfigMap with `storage-type: s3`. When `enable_s3_storage=false`, the same ConfigMap carries `storage-type: local` and `files-dir: /data/files`.
- **Conditional PostgreSQL search ConfigMap (`<app>-pg-search`)**: When `enable_postgresql=true`, provides `configure-pg-search.py` and `install-pg-search.sh`. The callback script adds `pg_search` to `shared_preload_libraries` in the KubeBlocks PostgreSQL configuration so the extension can load.
- **Conditional PostgreSQL RBAC (`<app>-pg`)**: Creates a ServiceAccount, Role, and RoleBinding for the KubeBlocks PostgreSQL controller and its configuration callback.
- **Conditional KubeBlocks PostgreSQL Cluster (`<app>-pg`)**: Runs PostgreSQL `16.4.0` with one replica, preferred pod anti-affinity, embedded `pgvector` (`KB_EMBEDDED_PGVECTOR=on`), a `pgsearch` instance using the `<app>-pg-search` scripts, and one `1Gi` ReadWriteOnce `data` volume on `openebs-backup`. Its termination policy is `Delete`.
- **Conditional database initialization Job (`<app>-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL, create the `weknora` database when missing, wait for `pg_search` to appear in `shared_preload_libraries`, create the `vector`, `pg_trgm`, and `pg_search` extensions, and verify `pg_search` version `0.24.3`. The Job has a `900`-second deadline, `8` retries, and a `300`-second completed-resource TTL.
- **Redis RBAC and KubeBlocks Cluster (`<app>-redis`)**: Creates a ServiceAccount, Role, and RoleBinding plus a KubeBlocks Redis `7.2.7` Cluster in `replication` topology with one `redis` replica and one `redis-sentinel` replica. Each component requests `50m / 51Mi`, limits `500m / 512Mi`, and claims one `1Gi` ReadWriteOnce `data` volume on `openebs-backup`.
- **Application StatefulSet (`<app>-app`)**: Runs one fixed replica with `serviceName` matching the generated application Service, `revisionHistoryLimit: 1`, and disabled ServiceAccount token mounting. The Pod runs as UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, no privilege escalation, and all capabilities dropped.
- **`wait-for-redis` init container**: Uses `redis:7.2.7-alpine` to poll Redis with `REDISCLI_AUTH` until `PING` returns `PONG`, up to about `300` seconds.
- **Conditional `wait-for-postgresql` init container**: Uses `postgres:16.4-alpine` to poll the `weknora` database until both `vector` and `pg_search` extensions exist, up to about `600` seconds. It runs only when `enable_postgresql=true`.
- **WeKnora main container (`<app>-app`)**: Runs the derived `ghcr.io/yangchuansheng/weknora-app:v0.9.1-sqlite-fts5-pg@sha256:fe7106445ca3729768f974905340bea06bd790f1cb7e9ad8cfa06d96753bebae` image on port `8080`. It serves the API, ingestion pipeline, retrieval, SSE chat, and migrations.
- **Conditional local files volume (`vn-datavn-files`)**: When `enable_postgresql=false` or `enable_s3_storage=false`, the StatefulSet declares a `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/data/files`. It holds SQLite's `weknora.db` when SQLite is selected and local uploaded files when local storage is selected. When both PostgreSQL and S3 are enabled, the StatefulSet renders no application volume.
- **Application Service (`<app>-app`)**: A ClusterIP Service exposes `8080/tcp` on named port `http` and forwards to the application container.
- **DocReader Deployment and Service (`<app>-docreader`)**: Runs one replica of `wechatopenai/weknora-docreader:v0.9.1@sha256:809d0201da937f8f5acc5fc8d7a3b5aec5b0eaab2ddae76b53f71dd140e08b88` on gRPC port `50051`, with `grpc_health_probe` startup, readiness, and liveness checks, `RuntimeDefault` seccomp, disabled privilege escalation, and no ServiceAccount token mount. A ClusterIP Service exposes port `50051`.
- **UI Deployment and Service (`<app>`)**: Runs one replica of `wechatopenai/weknora-ui:v0.9.1@sha256:f8da2f2fa71c283ed79288886ffeabc9c2cd913cba4f412003c57c6d75978b69` on port `80`, proxies to `<app>-app:8080`, and uses TCP startup plus HTTP readiness and liveness checks on `/`. A ClusterIP Service exposes port `80`.
- **Root Ingress (`<app>`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard certificate, HTTP-to-HTTPS redirect, `32m` request-body limit, 64k header and proxy buffers, HTTP/1.1 proxying, buffering disabled, 300-second read and send timeouts, and a 30-day cache policy for JS, CSS, GIF, JPEG, and PNG responses.
- **Sealos App entry (`<app_name>`)**: A `link` App named `WeKnora` opens the generated public HTTPS address from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one conditional private ObjectStorageBucket or local storage ConfigMap, one conditional PostgreSQL RBAC/Configuration/Cluster/pg-init Job set, one Redis RBAC/Cluster set with Redis and Sentinel, one application StatefulSet with init containers, one DocReader Deployment, one UI Deployment, three ClusterIP Services, one TLS Ingress, and one App entry. Every persisted volume is `1Gi` ReadWriteOnce on `openebs-backup`.

**Configuration:**

- **Application image**: `ghcr.io/yangchuansheng/weknora-app:v0.9.1-sqlite-fts5-pg@sha256:fe7106445ca3729768f974905340bea06bd790f1cb7e9ad8cfa06d96753bebae` is built from `Tencent/WeKnora` `v0.9.1` with `anydoc` and `sqlite_fts5` tags and a PostgreSQL generated-question predicate rewrite for `pg_search` `0.24.3` compatibility. The command is `/app/WeKnora`; `GIN_MODE=release` and `LOG_LEVEL=info` configure the server.
- **Companion images**: DocReader runs `wechatopenai/weknora-docreader:v0.9.1@sha256:809d0201da937f8f5acc5fc8d7a3b5aec5b0eaab2ddae76b53f71dd140e08b88`; the UI runs `wechatopenai/weknora-ui:v0.9.1@sha256:f8da2f2fa71c283ed79288886ffeabc9c2cd913cba4f412003c57c6d75978b69`. All container images use `imagePullPolicy: IfNotPresent`.
- **Ports and public URL**: The application listens on container port `8080`, the UI on `80`, and DocReader on gRPC `50051`. `APP_EXTERNAL_URL` and `FRONTEND_BASE_URL` are set to `https://<app_host>.<Sealos domain>`, matching the Ingress host, TLS certificate secret, and App entry. The UI receives `APP_HOST=<app>-app`, `APP_PORT=8080`, `APP_SCHEME=http`, and `DEFAULT_LOCALE=en-US`.
- **Document and concurrency settings**: The application sets `MAX_FILE_SIZE_MB=30`, `MAX_SKILL_BUNDLE_SIZE_MB=256`, `AUTO_MIGRATE=true`, `AUTO_RECOVER_DIRTY=true`, `CONCURRENCY_POOL_SIZE=5`, and `WEKNORA_SANDBOX_DOCKER_ENABLED=false`. Timezone is `Asia/Shanghai` on the application and DocReader containers.
- **Generated runtime secrets**: `JWT_SECRET` receives a generated 64-character value, `SYSTEM_AES_KEY` 32 characters, `SYSTEM_SIGNING_KEY` 48 characters, and `GRPC_AUTH_TOKEN` 48 characters. The application and DocReader share `GRPC_AUTH_TOKEN` for gRPC authentication; `JWT_SECRET` signs login tokens and the system keys protect encrypted application data. Preserve all four values with backups; changing `JWT_SECRET` invalidates sessions.
- **PostgreSQL mode (`enable_postgresql=true`)**: Sets `DB_DRIVER=postgres`, `RETRIEVE_DRIVER=postgres`, `DB_NAME=weknora`, and reads `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` from `<app>-pg-conn-credential`. `pg-init` creates the `weknora` database and the `vector`, `pg_trgm`, and `pg_search` extensions; `wait-for-postgresql` gates application startup until `vector` and `pg_search` exist.
- **SQLite mode (`enable_postgresql=false`, default)**: Sets `DB_DRIVER=sqlite`, `RETRIEVE_DRIVER=sqlite`, and `DB_PATH=/data/files/weknora.db`. SQLite stores both application data and the FTS5 keyword index on the `1Gi` `vn-datavn-files` volume mounted at `/data/files`.
- **Redis streaming configuration**: Sets `STREAM_MANAGER_TYPE=redis`, `REDIS_ADDR=<app>-redis-redis-redis.<namespace>.svc.cluster.local:6379`, `REDIS_DB=0`, and `REDIS_PREFIX=stream:`. `REDIS_USERNAME` and `REDIS_PASSWORD` come from the generated `<app>-redis-redis-account-default` Secret.
- **S3 storage mode (`enable_s3_storage=true`)**: Sets `STORAGE_TYPE=s3`, reads `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` from `object-storage-key`, and reads the generated bucket name from `object-storage-key-<namespace>-<app>`. `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, `S3_REGION=us-east-1`, `S3_PATH_PREFIX=weknora/`, `S3_USE_SSL=true`, and `S3_FORCE_PATH_STYLE=true`.
- **Local storage mode (`enable_s3_storage=false`, default)**: Sets `STORAGE_TYPE=local` and `LOCAL_STORAGE_BASE_DIR=/data/files` from the `<app>-storage` ConfigMap. Uploaded documents live on the `vn-datavn-files` volume; when `enable_postgresql=true` and `enable_s3_storage=false`, SQLite is absent and this volume holds uploaded files only.
- **DocReader configuration**: Receives the shared `GRPC_AUTH_TOKEN`, `TZ=Asia/Shanghai`, `LOG_LEVEL=info`, `MAX_FILE_SIZE_MB=30`, `DOCREADER_IMAGE_OUTPUT_DIR=/tmp/docreader`, and `STORAGE_TYPE=local`. The application calls `DOCREADER_ADDR=<app>-docreader.<namespace>.svc.cluster.local:50051` over `grpc`.
- **Health probes**: Application startup, readiness, and liveness call `GET /health` on port `8080`; startup runs every `5` seconds with a `3`-second timeout and `120` failures, readiness every `10` seconds with `3` failures, and liveness every `20` seconds with a `5`-second timeout and `3` failures. DocReader uses `grpc_health_probe` on `localhost:50051`; the UI uses TCP startup on `80` and HTTP readiness/liveness on `/`.
- **Security contexts**: The application Pod runs non-root as UID/GID `1000:1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, no privilege escalation, and all capabilities dropped. DocReader and the UI use `RuntimeDefault` seccomp, no privilege escalation, and disable ServiceAccount token mounting. `pg-init` runs as UID/GID `70:70` with all capabilities dropped; `wait-for-postgresql` runs as `70:70`, and `wait-for-redis` as UID `999` with GID `1000`.
- **Ingress and TLS**: Uses `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`, `nginx.ingress.kubernetes.io/ssl-redirect: 'true'`, `proxy-body-size: 32m`, 64k request/client/proxy buffers, HTTP/1.1 backend protocol, `proxy-buffering: 'off'`, 300-second proxy read and send timeouts, and a 30-day cache rule for JS, CSS, GIF, JPEG, and PNG paths.
- **Account and first-boot behavior**: `GET /api/v1/auth/config` returns `registration_mode: self_serve` and `complex_password_enabled: false`. There is no preset administrator, default password, or deployment-time credential input. The first account registered through `/login` becomes the workspace owner; later sign-ins use email and password at `/login`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| WeKnora application container (`<app>-app`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/data/files` when `enable_postgresql=false` or `enable_s3_storage=false` |
| `wait-for-redis` init container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgresql` init container (conditional) | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container (conditional) | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL 16.4 `postgresql` container (conditional) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce `data` volume on `openebs-backup` |
| KubeBlocks Redis 7.2.7 `redis` container | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce `data` volume on `openebs-backup` |
| KubeBlocks Redis 7.2.7 `redis-sentinel` container | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce `data` volume on `openebs-backup` |
| DocReader container (`<app>-docreader`) | 50m | 500m | 25Mi | 256Mi | None |
| UI container (`<app>`) | 50m | 500m | 12Mi | 128Mi | None |

Live Sealos tuning on 2026-12-19 exercised all four database and storage branches with these requests and limits. A `57.6`-second, `23`-sample PostgreSQL plus local-storage window recorded CPU peaks of `0.0271` cores for the application, `0.0508` for DocReader, `0.0342` for PostgreSQL, `0.0135` for Redis, `0.0175` for Sentinel, and `0.0116` for the UI. Memory peaks were `198.89Mi` for the application, `144.48Mi` for DocReader, `461.49Mi` for PostgreSQL, `58.08Mi` for Redis, `6.44Mi` for Sentinel, and `35.26Mi` for the UI. All sampled containers stayed Ready with zero restarts, zero OOM kills, and CFS throttling limited to `1/304` (`0.33%`) for PostgreSQL and `4/281` (`1.42%`) for DocReader; all other containers recorded zero throttled periods.

## Why Deploy WeKnora on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing compute, storage, networking, and managed database capabilities for a self-hosted knowledge platform:

- **One-click deployment**: Create the application StatefulSet, DocReader, UI, Redis, conditional PostgreSQL or SQLite, conditional private object storage or local volume, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect StatefulSets, Deployments, KubeBlocks Clusters, Jobs, PVCs, Services, Ingress, events, and logs from Canvas while Kubernetes reconciles workloads and restarts.
- **Flexible database topology**: Start with SQLite on a `1Gi` volume, or enable KubeBlocks PostgreSQL 16.4 with `pgvector` and `pg_search` through one boolean input.
- **Flexible document storage**: Keep files on a `1Gi` local volume or switch to a private Sealos object storage bucket with anonymous access restricted.
- **Automatic public HTTPS and streaming**: Obtain a managed TLS hostname with HTTP/1.1 proxy support, buffering disabled, and 300-second timeouts for SSE chat and API streams.
- **Pay-as-you-go resources**: Start from the measured request profile, monitor CPU, memory, and storage from the resource card, and scale vertically as document volume and concurrency grow.
- **Canvas, AI dialog, and resource cards**: Operate WeKnora, review resource pressure and logs, and adjust CPU, memory, or storage interactively in one console.

## Deployment Guide

1. Open the [WeKnora template](https://sealos.io/products/app-store/weknora) and click **Deploy Now**.
2. Choose `enable_postgresql`: keep the default `false` for SQLite at `/data/files/weknora.db`, or set `true` for KubeBlocks PostgreSQL 16.4 with `pgvector` and `pg_search`. Choose `enable_s3_storage`: keep the default `false` for a `1Gi` local `/data/files` volume, or set `true` for a private Sealos object storage bucket. Confirm the generated application name and public host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the images are available. Inspect Canvas for the application StatefulSet, DocReader and UI Deployments, Redis Cluster, conditional PostgreSQL Cluster and `pg-init` Job, Services, Ingress, App, and the selected PVC or ObjectStorageBucket.
4. Wait for the application Pod to report `1/1 Running` with zero restarts, DocReader and UI Pods to report Ready, the Redis Cluster to report `Running`, and the conditional PostgreSQL Cluster to report `Running`. When PostgreSQL is enabled, confirm the `pg-init` Job reports complete and the `1Gi` PostgreSQL PVC is `Bound`; when SQLite or local storage is active, confirm `vn-datavn-files` is `Bound`.
5. Open the generated HTTPS address or click the `WeKnora` App card. On a fresh instance, open `/login`, click **Create Account**, enter a username (2-20 characters), email address, password (8-32 characters with a letter and a number), and matching confirmation, then click **Register**.
6. After the login screen reports registration success, sign in with the same email and password. The first account becomes the workspace owner; there are no default credentials.
7. Create or configure an embedding model and a chat model (and optionally a rerank model) pointing to reachable model endpoints or providers. Create a knowledge base bound to the embedding and chat models, then upload a document and wait until its parse and summary statuses show **Completed** and its enable status shows **Enabled**.
8. Open **New Chat**, attach the knowledge base through the knowledge-base selector, ask a question in **Quick Answer**, and confirm the response shows **Search complete · Referenced document(s)** with a cited answer. Verify an authenticated download of the uploaded document matches its source SHA-256.
9. Check health and API behavior: `GET /health` returns `{"status":"ok"}`, `GET /api/v1/auth/config` returns `registration_mode: self_serve`, unauthenticated `GET /api/v1/models` returns HTTP `401`, and an unknown `/api/v1/...` route returns HTTP `404`. Review Pod logs for sustained errors, OOM events, or restart counts.
10. Back up the database, local files or S3 bucket objects, and the generated `JWT_SECRET`, `SYSTEM_AES_KEY`, `SYSTEM_SIGNING_KEY`, and `GRPC_AUTH_TOKEN` values, then remove temporary test knowledge bases, documents, models, and sessions before production use.

## Login and First Owner Setup

The public entry is `https://<app_host>.<Sealos domain>/`. WeKnora has no preset administrator, demo account, default password, or deployment-time credential input. The first registered visitor creates the workspace owner; later users sign in at `/login` with email and password.

1. Open the generated HTTPS address. The login page displays **Login** with an email field, password field, and a **New to WeKnora?** section containing **Create Account**.
2. Click **Create Account** and fill in the registration form: **Username** (2-20 characters), **Email**, **Password**, and **Confirm Password**. Passwords must be 8-32 characters and contain at least one letter and one number; 2FA or complex-character policy is disabled by default (`complex_password_enabled: false`).
3. Click **Register**. `POST /api/v1/auth/register` returns HTTP `201` with `success: true`; the screen shows **Registration successful. Please sign in** and returns to the login form.
4. Sign in with the registered email and password. `POST /api/v1/auth/login` returns a token and a membership with `role: owner`, confirming the first account owns the workspace.
5. No email delivery or self-service password-reset flow is configured in this template, and the login screen has no password-recovery link. Store the owner password securely and keep the generated `JWT_SECRET` with database backups; an operator can recover access by restoring the database backup or applying an account reset in the database.
6. The generated `JWT_SECRET` signs login tokens. Restoring the database with a different `JWT_SECRET` invalidates existing sessions, and changing `SYSTEM_AES_KEY` or `SYSTEM_SIGNING_KEY` affects encrypted application data.

## Using WeKnora

### Models and knowledge bases

The template does not embed model API keys. Configure an embedding model and a chat model before creating a knowledge base or asking questions; a rerank model is optional. Remote endpoints are configured with `base_url`, API key, and provider metadata. In live validation, remote embedding, chat, and rerank models pointed at a public HTTPS mock endpoint and worked through creation, listing, indexing, hybrid search, and chat. Use a public HTTPS endpoint for remote model URLs: the application's SSRF guard rejects empty URL hosts and cluster-internal or private addresses.

Open **Knowledge Base** in the left sidebar to create a knowledge base, choose its embedding and chat models, pick a document type, and upload files. Live validation uploaded a Markdown document, waited for `parse_status: completed`, `summary_status: completed`, and `enable_status: enabled`, then listed one parsed text chunk and downloaded the original file with a matching SHA-256 hash.

### Citations, hybrid search, and SSE chat

With a knowledge base attached, **Quick Answer** streams an answer with retrieval results. Live validation received `Search complete`, `Referenced 1 document(s)`, and an answer containing the document marker, with SSE `references` events carrying the knowledge ID, chunk content, match type, and scores.

Hybrid search is also available directly on the API:

```bash
BASE=https://<app-host>.<Sealos domain>
TOKEN=<access-token-from-login>
KB_ID=<knowledge-base-id>

curl -fsS -X POST "$BASE/api/v1/knowledge-bases/$KB_ID/hybrid-search" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query_text":"<search text>","match_count":5,"vector_threshold":0,"keyword_threshold":0}'
```

The response returns matching chunks with `knowledge_id`, `content`, `score`, and match metadata. In live validation the query returned the uploaded Markdown marker in both PostgreSQL and SQLite branches.

### Health and API checks

Use the public health endpoint and authentication contract for operational checks:

```bash
BASE=https://<app-host>.<Sealos domain>

curl -fsS "$BASE/health"
curl -fsS "$BASE/api/v1/auth/config"
curl -i "$BASE/api/v1/models"
curl -i -H "Authorization: Bearer <token>" "$BASE/api/v1/system/info"
curl -i -H "Authorization: Bearer <token>" "$BASE/api/v1/not-a-real-route"
```

`/health` returns `{"status":"ok"}`. `/api/v1/auth/config` returns `{"complex_password_enabled":false,"registration_mode":"self_serve","success":true}`. Unauthenticated `GET /api/v1/models` returns HTTP `401` with `{"error":"Unauthorized: missing authentication"}`. An authenticated unknown `/api/v1/...` route returns HTTP `404`. Authenticated `GET /api/v1/system/info` reports `version: "0.9.1"` and, in the PostgreSQL branch, `vector_store_engine: "postgres"` and `keyword_index_engine: "postgres"`.

### Storage and persistence

Application state, knowledge bases, users, workspaces, sessions, and indexed chunks live in the selected database:

- **PostgreSQL (`enable_postgresql=true`)**: KubeBlocks PostgreSQL 16.4.0 stores data in the `1Gi` ReadWriteOnce `data` volume on `openebs-backup`. The Cluster has termination policy `Delete`; deleting the Cluster deletes its database storage. `pg-init` creates the `weknora` database with `vector`, `pg_trgm`, and `pg_search` `0.24.3`.
- **SQLite (`enable_postgresql=false`, default)**: `/data/files/weknora.db` lives on the `1Gi` `vn-datavn-files` claim mounted at `/data/files`. FTS5 keyword indexing is enabled in the derived image.

Uploaded files use the storage selected by `enable_s3_storage`:

- **Local volume (`enable_s3_storage=false`, default)**: Uploaded documents live under `/data/files` on the same `1Gi` `vn-datavn-files` claim. Live validation confirmed `/data/files/weknora.db` was writable in SQLite mode and that uploaded Markdown downloaded with the exact source SHA-256.
- **Private object storage (`enable_s3_storage=true`)**: Uploaded objects are written to a private `ObjectStorageBucket` under the `weknora/` prefix using the endpoint and keys from `object-storage-key` and the bucket name from `object-storage-key-<namespace>-<app>`. The template creates no application files PVC in this mode. Live validation uploaded a `280`-byte Markdown object in SQLite + S3 mode and a `268`-byte object in PostgreSQL + S3 mode, retrieved the exact content through the application, and confirmed anonymous direct access returned HTTP `403`.

Redis persists stream state on its `1Gi` `data` volume, and Sentinel persists its state on a separate `1Gi` `data` volume. No scheduled backup Job is included. Back up the database volume, local files volume or S3 bucket objects, Redis volumes, and all four generated secret values as one recovery set. Preserve `JWT_SECRET`, `SYSTEM_AES_KEY`, `SYSTEM_SIGNING_KEY`, and `GRPC_AUTH_TOKEN` together with the database and files; deleting a PVC is irreversible.

## Scaling

The template fixes the application StatefulSet, DocReader Deployment, UI Deployment, KubeBlocks PostgreSQL Cluster, and both Redis Cluster components at one replica each. This single-replica topology is the live-validated configuration and includes no PostgreSQL HA standby, read replica, Redis replica scale-out, horizontal pod autoscaler, or replica autoscaler.

Adjust capacity vertically from the Canvas resource card or with Kubernetes resource commands. The validated baseline uses `50m / 51Mi` requests and `500m / 512Mi` limits for the application, PostgreSQL, Redis, and Sentinel; `50m / 25Mi` requests and `500m / 256Mi` limits for DocReader; `50m / 12Mi` requests and `500m / 128Mi` limits for the UI, `wait-for-redis`, `wait-for-postgresql`, and `pg-init`. After any change, repeat a fresh deployment, first-user login, document upload and parse, hybrid search, SSE chat, unauthenticated `401`, and a 60-second stability window while watching CPU throttling, memory working set, OOM events, restarts, and logs. Raise PostgreSQL memory alongside application memory when document count or concurrent queries grow, because the live PostgreSQL sample already reached `461.49Mi` working set with a `512Mi` limit.

Storage starts at `1Gi` for PostgreSQL, `1Gi` for the application files volume, and `1Gi` each for Redis and Sentinel. Expand PVCs online if the StorageClass supports expansion, or migrate to larger volumes during maintenance. When local storage approaches capacity, clean old documents or set `enable_s3_storage=true` to move uploaded documents into the private bucket. S3 storage grows independently of the Pod and requires no application files claim.

For additional horizontal capacity, deploy independent WeKnora instances with unique `app_name` and `app_host` values. Keep SQLite and local storage on a single replica; any custom multi-replica PostgreSQL or Redis topology must be validated separately before production use.

## Troubleshooting

### Pod stays in `PodInitializing` or the application never becomes Ready

`wait-for-redis` waits for Redis to answer `PONG`, `wait-for-postgresql` waits for the `vector` and `pg_search` extensions, and `pg-init` creates the `weknora` database and extensions. Inspect the Redis and PostgreSQL Clusters, the init containers, the Job, the PVCs, and the connection secrets first.

```bash
kubectl -n <namespace> get pod,cluster,job,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-app-0
kubectl -n <namespace> logs <app-name>-app-0 -c wait-for-redis --tail=100
kubectl -n <namespace> logs <app-name>-app-0 -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
```

Confirm the `<app-name>-redis` Cluster is `Running`, the conditional `<app-name>-pg` Cluster is `Running`, and the PostgreSQL `data` PVC is `Bound` on `openebs-backup`. When PostgreSQL is enabled, keep the `<app-name>-pg-search` ConfigMap and the `<app-name>-pg` RBAC objects in place: `pg-init` requires `pg_search` `0.24.3` and the callback script must append `pg_search` to `shared_preload_libraries`. If `pg-init` fails, check the Job events and verify the `vector`, `pg_trgm`, and `pg_search` extensions exist.

### Remote model calls fail with an SSRF check or HTTP errors

Live validation observed the error `create chat completion stream: endpoint SSRF check failed: URL has no hostname` when a model's `base_url` was empty, and the application rejects cluster-internal or private IP addresses. Use a complete public HTTPS base URL such as `https://<public-model-host>/v1`, verify the API key, and confirm the model type matches the role (embedding, chat, or rerank).

```bash
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
kubectl -n <namespace> exec <app-name>-app-0 -c <app-name>-app -- sh -lc \
  'wget -qO- --timeout=10 "$MODEL_BASE_URL/models" || true'
```

Check outbound HTTPS access from the Pod, DNS resolution, and the provider's model name. Do not point `base_url` at `localhost`, a Kubernetes Service name, or a private cluster IP because the SSRF guard blocks those targets.

### First registration is rejected or login fails

Confirm `GET /api/v1/auth/config` returns `registration_mode: self_serve`. The registration form requires a username of 2-20 characters, a valid email address, and a password of 8-32 characters containing at least one letter and one number. The first registered account becomes the workspace owner; later visits sign in with email and password at `/login`.

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/v1/auth/config
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
```

If a freshly deployed instance has an unexpected account, confirm you are opening the generated hostname for this deployment and not another WeKnora instance. Changing `JWT_SECRET` invalidates existing tokens, so keep the generated value stable with the database backup. There is no self-service email password reset; restore the account from a database backup or reset it at the database level as an operator.

### Upload fails or a document stays pending

Confirm `MAX_FILE_SIZE_MB=30` and the Ingress `32m` body limit cover the upload, DocReader is Ready on gRPC port `50051`, and the selected storage branch is healthy. In local mode, confirm `enable_s3_storage=false`, `vn-datavn-files` is `Bound`, and `/data/files` is writable by UID `1000` with `fsGroup: 1000`; in SQLite mode also confirm `weknora.db` lives there. In S3 mode, confirm `enable_s3_storage=true`, the `ObjectStorageBucket` is ready with `policy: private`, and both `object-storage-key` and `object-storage-key-<namespace>-<app>` Secrets exist.

```bash
kubectl -n <namespace> get pod,pvc | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name>-docreader --tail=200
kubectl -n <namespace> logs statefulset/<app-name>-app -c <app-name>-app --tail=200
curl -fsS -H "Authorization: Bearer <token>" https://<app-host>.<Sealos domain>/api/v1/knowledge/<knowledge-id>
```

Check the returned `parse_status`, `summary_status`, `enable_status`, and `error_message`. An anonymous direct request to an object in the private bucket is expected to return HTTP `403`; downloads through the authenticated application must return HTTP `200` with matching SHA-256 content.

### PostgreSQL search or extension errors appear

PostgreSQL mode needs `pgvector` and `pg_search` `0.24.3` before the application starts. If the application reports a missing extension, `pg-init` failed, or the database lacks `pg_search`, inspect the `pg-init` Job and the PostgreSQL configuration ConfigMap. Verify `shared_preload_libraries` includes `pg_search`, then restart or let KubeBlocks reconcile the Cluster.

```bash
kubectl -n <namespace> get cluster,configmap,job | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> get pod -l app.kubernetes.io/instance=<app-name>-pg
```

The `pg-init` Job creates `vector`, `pg_trgm`, and `pg_search` in the `weknora` database and verifies version `0.24.3`. Keep the `<app-name>-pg-search` ConfigMap and `<app-name>-pg` ServiceAccount/Role/RoleBinding available so the callback script can update `shared_preload_libraries`.

### Memory pressure, OOM kills, or restarts

The final live sample recorded peak memory of `198.89Mi` for the application, `144.48Mi` for DocReader, `461.49Mi` for PostgreSQL, `58.08Mi` for Redis, `6.44Mi` for Sentinel, and `35.26Mi` for the UI. PostgreSQL is closest to its `512Mi` limit because the working set includes shared buffers and file cache. Check Pod restarts, termination reasons, and container statuses:

```bash
kubectl -n <namespace> get pod -A 2>/dev/null | grep <app-name>
kubectl -n <namespace> describe pod <pod-name> | grep -E 'OOMKilled|Restart|Last State'
kubectl -n <namespace> top pod | grep <app-name>
```

Raise memory limits one Sealos ladder step at a time, starting with PostgreSQL and the application, then repeat indexing, hybrid search, and chat. Avoid lowering PostgreSQL or application memory below the validated profile while keeping the current resource requests.

### Getting help

- [WeKnora documentation](https://weknora.weixin.qq.com/docs/)
- [WeKnora installation guide](https://weknora.weixin.qq.com/docs/01-getting-started/02-installation)
- [WeKnora GitHub issues](https://github.com/Tencent/WeKnora/issues)
- [WeKnora v0.9.1 release](https://github.com/Tencent/WeKnora/releases/tag/v0.9.1)
- [Sealos documentation](https://sealos.io/docs)

## License

WeKnora is licensed under the [MIT License](https://github.com/Tencent/WeKnora/blob/v0.9.1/LICENSE), with third-party components listed in the same LICENSE file and in [THIRD_PARTY_NOTICES.md](https://github.com/Tencent/WeKnora/blob/v0.9.1/THIRD_PARTY_NOTICES.md) under their own licenses, including Apache-2.0 components such as OpenCC. The derived application image at [yangchuansheng/weknora-app-sqlite-fts5-build](https://github.com/yangchuansheng/weknora-app-sqlite-fts5-build) is built from the Tencent/WeKnora `v0.9.1` source under the same license terms. WeKnora and its logo are trademarks of Tencent. This Sealos template is distributed under the templates repository license.
