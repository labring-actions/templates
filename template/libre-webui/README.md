# Deploy and Host LibreWebUI on Sealos

LibreWebUI is a self-hosted AI workspace for local and cloud models, documents, artifacts, agents, and team collaboration. This Sealos template deploys the digest-pinned official LibreWebUI v0.46.3 image with a bundled Ollama 0.40.22 service, public HTTPS, persistent storage, and a boolean switch between a single-replica SQLite workspace and a three-replica team platform backed by KubeBlocks PostgreSQL, Redis, private object storage, and an external durable worker.

![LibreWebUI website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libre-webui/website-screenshot.webp)

## About Hosting LibreWebUI

LibreWebUI combines a Node.js backend with a web interface on port `3001`. It provides streaming chat, Ollama and remote model providers, notes, knowledge collections, artifacts, channels, workflows, and a Work surface for task-scoped agent execution. The first local account created on an empty database becomes the administrator, and later public signup stays closed unless explicitly enabled.

The default template mode is a single-replica StatefulSet with SQLite, local encrypted blobs and vectors, process-local coordination, an embedded durable worker, and a 1Gi ReadWriteOnce data volume at `/app/backend/data`. Setting the boolean input `enable_team_platform` to `true` replaces the solo workload with three application replicas and one external worker, backed by KubeBlocks PostgreSQL 16.4.0 with pgvector, KubeBlocks Redis 7.2.7 with Sentinel, and a private Sealos `ObjectStorageBucket`.

Ollama is always deployed as a separate single-replica StatefulSet with a ClusterIP Service and a 1Gi model volume at `/root/.ollama`. Models are not bundled into the image. LibreWebUI needs outbound HTTPS access only when you enable remote model providers, external tools, or model downloads from the public Ollama registry.

## Common Use Cases

- **Private AI chat and workspaces**: chat with Ollama or configured providers, organize conversations, and keep prompts, notes, and documents on infrastructure you control.
- **Document and knowledge retrieval**: upload or index documents, search them with cited sources, and use embeddings and pgvector in the team profile.
- **AI-assisted notes and artifacts**: draft Markdown notes with revisions, generate artifacts, and share selected resources with individual users or groups.
- **Team collaboration and channels**: run multi-replica web access with private object storage, durable background jobs, and public or private channels with attachments.
- **Agent and automation platform**: configure models, tools, personas, prompts, skills, schedules, and the Kubernetes-backed Work runtime for trusted users.

## Dependencies for LibreWebUI Hosting

The default solo profile creates one StatefulSet, one ConfigMap, one ClusterIP Service, a root TLS Ingress, a dedicated WebSocket Ingress, a Sealos App entry, and a 1Gi ReadWriteOnce volume at `/app/backend/data`. The team profile adds three application replicas, one worker Deployment, KubeBlocks PostgreSQL 16.4.0 with a 1Gi data claim, KubeBlocks Redis 7.2.7 with one Redis replica and one Sentinel replica on 1Gi claims, a private `ObjectStorageBucket`, a `pg-init` Job, a `wait-for-postgresql` init container, and namespace-scoped Work runtime RBAC. Both profiles include the Ollama StatefulSet, Service, and its own 1Gi volume.

The public hostname is generated from `app_host` and the Sealos domain. The root Ingress handles normal HTTPS traffic, while the `-ws` Ingress upgrades `/ws` connections for chat streaming, live events, and terminal sessions. The generated application hostname must match `BASE_URL` and `CORS_ORIGIN`. This template configures no SMTP provider, so outgoing email and self-service email password recovery are unavailable.

### Deployment Dependencies

- [LibreWebUI official website](https://librewebui.org) - Product overview, feature highlights, and upstream links
- [LibreWebUI documentation](https://docs.librewebui.org) - Installation, configuration, authentication, and operations guides
- [Docker deployment guide](https://docs.librewebui.org/DOCKER) - Official container layout, persistence, bundled and external Ollama, and reverse-proxy guidance
- [Kubernetes and Helm guide](https://docs.librewebui.org/KUBERNETES) - Solo and team topology, PostgreSQL, Redis, S3, worker, and Kubernetes Work runtime requirements
- [Authentication and security guide](https://docs.librewebui.org/AUTHENTICATION) - First-user bootstrap, password policy, sessions, users, roles, and multi-factor handling
- [Work isolated workspaces guide](https://docs.librewebui.org/WORKSPACES) - Kubernetes sandbox runtime, workspace storage, permissions, and agent execution boundaries
- [Data portability guide](https://docs.librewebui.org/DATA_PORTABILITY) - User archives, integrity checks, limits, and what a full server backup must include
- [Official Docker Compose file](https://github.com/libre-webui/libre-webui/blob/v0.46.3/docker-compose.yml) - Reference runtime, ports, environment wiring, and Ollama service
- [Official LibreWebUI container image](https://github.com/libre-webui/libre-webui/pkgs/container/libre-webui) - Published `ghcr.io/libre-webui/libre-webui` images
- [LibreWebUI GitHub repository](https://github.com/libre-webui/libre-webui) - Source code, releases, issues, and documentation
- [LibreWebUI v0.46.3 README](https://github.com/libre-webui/libre-webui/blob/v0.46.3/README.md) - Feature overview, provider integrations, and security limitations
- [LibreWebUI GitHub Issues](https://github.com/libre-webui/libre-webui/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, public networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **Platform mode input (`enable_team_platform`)**: boolean input defaulting to `false`. `false` renders the solo topology; `true` renders the team topology with shared PostgreSQL, Redis, S3, an external worker, and Work runtime RBAC.
- **Application Service (`${{ defaults.app_name }}`)**: ClusterIP Service exposing port `80/tcp` and forwarding to the application container's `http` port on `3001/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and HTTP-to-HTTPS redirect, routes `/` to the application Service, permits `32m` request bodies, enlarges header and proxy buffers, disables response buffering, uses HTTP/1.1 proxying with 300-second read and send timeouts, and caches common script, style, and image assets for 30 days.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: uses the same TLS hostname and routes `/ws` to the application Service with `backend-protocol: WS`, WebSocket upgrade headers, `32m` request bodies, and 3600-second read and send timeouts for long-lived chat streams and Work terminals.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop with the LibreWebUI name and icon.
- **Ollama StatefulSet (`${{ defaults.app_name }}-ollama`)**: always deployed as one replica with the digest-pinned official Ollama 0.40.22 image, port `11434/tcp` named `http`, `/api/version` startup, readiness, and liveness probes, disabled ServiceAccount token mounting, and a 1Gi ReadWriteOnce volume claim template named `vn-rootvn-ollama` mounted at `/root/.ollama`.
- **Ollama Service (`${{ defaults.app_name }}-ollama`)**: ClusterIP Service exposing port `11434/tcp` to the Ollama Pod. Application and worker containers reach it through `OLLAMA_BASE_URL`.
- **Solo ConfigMap (`${{ defaults.app_name }}-solo`)**: created when `enable_team_platform` is `false`. It supplies the solo platform environment: SQLite, local blobs, embedded vectors, local coordination, embedded durable worker, `DATA_DIR=/app/backend/data/libre-webui`, and `PLATFORM_PREFLIGHT_TMP_DIR=/app/backend/temp/preflight`.
- **Solo StatefulSet (`${{ defaults.app_name }}`)**: created only in the default solo mode with one fixed replica (`minReplicas` and `maxReplicas` set to `1`), `serviceName` matching the StatefulSet, a `Recreate`-style single-replica lifecycle, and a 1Gi ReadWriteOnce volume claim template named `vn-appvn-backendvn-data` mounted at `/app/backend/data`. The Pod runs as non-root UID/GID `1001:1001` with `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, all capabilities dropped, and ServiceAccount token mounting disabled.
- **`init-data-dir` init container**: part of the solo StatefulSet. It uses the digest-pinned LibreWebUI image, creates `/app/backend/data/libre-webui` on the persistent volume, runs as UID `1001`, drops all capabilities, and has requests `50m / 12Mi` and limits `500m / 128Mi`.
- **Team application Deployment (`${{ defaults.app_name }}`)**: created only when `enable_team_platform` is `true`, with three replicas fixed by `minReplicas` and `maxReplicas` annotations, `strategy: Recreate`, port `3001/tcp`, no local durable PVC, `/tmp/libre-data` and `/tmp/libre-preflight` scratch paths, and the `wait-for-postgresql` init container. It uses ServiceAccount `${{ defaults.app_name }}-work` with a mounted token so the Kubernetes Work runtime can create sandboxes.
- **External durable worker Deployment (`${{ defaults.app_name }}-worker`)**: created only in team mode with one replica and `strategy: Recreate`. It runs `node backend/dist/worker.js` from the same digest-pinned LibreWebUI image, uses the same `-work` ServiceAccount and mounted token, shares the team configuration and secrets, and executes durable chat, channel mention, embedding, and Work jobs while `JOB_WORKER_MODE=external`.
- **`wait-for-postgresql` init container**: part of the team application Deployment. It uses `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`, reads `host`, `port`, `username`, and `password` from `${{ defaults.app_name }}-pg-conn-credential`, polls the `libre_webui` database until the `vector` extension exists for up to 600 seconds (`300` attempts at 2-second intervals), and then exits so the application container can start.
- **Team Work runtime RBAC (`${{ defaults.app_name }}-work`)**: a conditional ServiceAccount, Role, and RoleBinding in `${{ SEALOS_NAMESPACE }}`. The namespace-scoped Role grants `get`, `list`, `create`, and `delete` on `pods`, `get` and `create` on `pods/exec`, and `get`, `list`, `create`, and `delete` on `persistentvolumeclaims`. Both team Deployments use this ServiceAccount with token mounting enabled. This grant is required for the Kubernetes Work driver; without it the external worker logs `Work startup recovery could not stop ... sandbox(es)` and enters a restart loop.
- **Private object storage bucket (`${{ defaults.app_name }}-private`)**: created only in team mode as an `objectstorage.sealos.io/v1` `ObjectStorageBucket` with `policy: private`. The application and worker read the external endpoint, access key, secret key, and generated bucket name from `object-storage-key` and `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}-private`. Blobs are stored under the `libre/blobs` prefix.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: created only in team mode (KubeBlocks automatically manages least-privilege database pod RBAC and cleans it up with the cluster). The `apps.kubeblocks.io/v1alpha1` Cluster uses cluster definition `postgresql`, version `postgresql-16.4.0`, one `postgresql` component with one replica, `switchPolicy: Noop`, preferred pod anti-affinity, disabled exporter, running logs, the `KB_EMBEDDED_PGVECTOR=on` annotation, requests `50m / 51Mi`, limits `500m / 512Mi`, and a 1Gi ReadWriteOnce `data` claim on `openebs-backup`. KubeBlocks creates the database Service and the `${{ defaults.app_name }}-pg-conn-credential` Secret consumed by the init container, Job, application, and worker.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: created only in team mode. It runs the `postgres:16.4-alpine` image as UID/GID `70:70` without a ServiceAccount token, waits up to 600 seconds for PostgreSQL, creates the `libre_webui` database when absent, and runs `CREATE EXTENSION IF NOT EXISTS vector` with `ON_ERROR_STOP=1`. The Job uses `backoffLimit: 10`, `activeDeadlineSeconds: 900`, and `ttlSecondsAfterFinished: 300`.
- **KubeBlocks Redis Cluster (`${{ defaults.app_name }}-redis`)**: created only in team mode (with least-privilege database pod RBAC managed automatically by KubeBlocks). The `apps.kubeblocks.io/v1alpha1` Cluster uses `clusterDefinitionRef: redis`, version `redis-7.2.7`, `topology: replication`, a `redis` component with one replica and a `redis-sentinel` component with one replica. Each component uses a 1Gi ReadWriteOnce `data` claim on `openebs-backup`, requests `50m / 51Mi`, and limits `500m / 512Mi`. KubeBlocks creates the Redis Services and the `${{ defaults.app_name }}-redis-redis-account-default` Secret consumed by the application and worker.
- **Persistent storage summary**: solo mode stores SQLite, local blobs, vectors, coordination scratch, and keys under the 1Gi `/app/backend/data` claim; team mode keeps durable data in PostgreSQL, Redis, and the private S3 bucket while application and worker containers use ephemeral `/tmp` scratch. Both modes persist Ollama model files on the separate 1Gi `/root/.ollama` claim.

**Configuration:**

- **Images**: `ghcr.io/libre-webui/libre-webui:0.46.3@sha256:ca8ce406d6e5b5e9675bd86bc9575cf4bee0e531eaefde1620d5d068af68eb01` for the application, worker, `init-data-dir`, and `wait-for-postgresql`; `ollama/ollama:0.40.22@sha256:d7edb5650ebf7affccf385e66c64dd65c73bb4d49b8d56f9d1250f5873ffcc06` for Ollama; and `public.ecr.aws/docker/library/postgres:16.4-alpine` for `pg-init` and the database readiness checks. KubeBlocks components use `postgresql-16.4.0` and `redis-7.2.7`.
- **Generated defaults**: `app_name` and `app_host` use the `libre-webui-<random>` pattern with eight generated characters. `libre_webui_jwt_secret`, `libre_webui_legacy_encryption_key`, and `libre_webui_active_encryption_key` each generate 64-character lowercase hexadecimal strings. The template maps the JWT secret to `JWT_SECRET`, the legacy key to `ENCRYPTION_KEY`, and both keys into `STORAGE_ENCRYPTION_KEYS` with `STORAGE_ENCRYPTION_ACTIVE_KEY_ID=active`. Preserve these values across restores and upgrades; changing the JWT secret invalidates sessions, and changing or losing an encryption key makes encrypted data unreadable.
- **Template input**: `enable_team_platform` is boolean and defaults to `false`. With `false`, the template sets `LIBRE_PLATFORM_MODE=solo`, `DATABASE_BACKEND=sqlite`, `BLOB_STORE_BACKEND=local`, `VECTOR_STORE_BACKEND=embedded`, `COORDINATION_BACKEND=local`, and `JOB_WORKER_MODE=embedded`. With `true`, it sets `LIBRE_PLATFORM_MODE=team`, `DATABASE_BACKEND=postgres`, `BLOB_STORE_BACKEND=s3`, `VECTOR_STORE_BACKEND=pgvector`, `COORDINATION_BACKEND=redis`, and `JOB_WORKER_MODE=external`. Switching the input on an existing deployment does not migrate SQLite data to PostgreSQL and S3; export or migrate data explicitly.
- **Public and internal addresses**: `CORS_ORIGIN` and `BASE_URL` are set to `https://<app_host>.<Sealos domain>`, `WEBUI_HOST=0.0.0.0`, `PORT=3001`, and `TRUST_PROXY=1`. The application Service exposes port `80`, the root Ingress proxies HTTP traffic, and `${{ defaults.app_name }}-ws` proxies `/ws` with WebSocket upgrades and 3600-second timeouts. `OLLAMA_BASE_URL` points to `http://${{ defaults.app_name }}-ollama.${{ SEALOS_NAMESPACE }}.svc.cluster.local:11434`.
- **Runtime settings**: `NODE_ENV=production`, `DOCKER_ENV=true`, `TZ=Asia/Shanghai`, `JWT_EXPIRES_IN=7d`, `OLLAMA_TIMEOUT=300000`, `OLLAMA_LONG_OPERATION_TIMEOUT=900000`, `OLLAMA_MAX_CONTEXT=32768`, `VITE_API_TIMEOUT=300000`, `AGENT_CLI_MODELS_ENABLED=false`, and `CODEX_OAUTH_MODELS_ENABLED=false`.
- **Authentication and first boot**: `ENABLE_SIGNUP=false` closes public registration after bootstrap. An empty database still permits exactly one bootstrap administrator through `/login`, where the first local account receives the `admin` role. Passwords must be 12 to 72 UTF-8 bytes and include uppercase and lowercase letters and a number. The template creates no preseeded account or default password. An administrator manages other accounts, groups, access policies, and security settings under **Settings → User Management** (`/users`).
- **Solo persistence**: the solo StatefulSet mounts `vn-appvn-backendvn-data` at `/app/backend/data`, with `DATA_DIR=/app/backend/data/libre-webui` and `PLATFORM_PREFLIGHT_TMP_DIR=/app/backend/temp/preflight`. SQLite (`data.sqlite`), local encrypted blobs, embedded vectors, and local coordination are all stored on this volume. The `init-data-dir` init container creates the data subdirectory before the main container starts.
- **Team database configuration**: the team app and worker read PostgreSQL connection values from `${{ defaults.app_name }}-pg-conn-credential` and build `DATABASE_URL` for database `libre_webui` with `DATABASE_SSL_MODE=disable` inside the cluster network. `POSTGRES_MIGRATION_MODE=apply`, `POSTGRES_POOL_MAX=10`, and connect, idle, statement, and migration-lock timeouts are `5000`, `30000`, `30000`, and `60000` milliseconds. `pg-init` enables pgvector before `wait-for-postgresql` releases the application Pods.
- **Team Redis and S3 configuration**: Redis uses `REDIS_URL` with credentials from `${{ defaults.app_name }}-redis-redis-account-default`, host `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local`, port `6379`, key prefix `libre-team`, and a 5000ms connect timeout. S3 uses `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, `S3_BUCKET` from the generated bucket Secret, `S3_REGION=us-east-1`, `S3_FORCE_PATH_STYLE=true`, and `S3_BLOB_PREFIX=libre/blobs`. Per-user blob quota is `10737418240` bytes (10GiB) with a `3600000`ms reservation TTL.
- **Team Work runtime configuration**: both team Deployments set `WORK_RUNTIME_BACKEND=kubernetes`, `WORK_K8S_NAMESPACE=${{ SEALOS_NAMESPACE }}`, `WORK_K8S_WORKSPACE_SIZE=1Gi`, and `WORK_K8S_STORAGE_CLASS=openebs-backup`. The `${{ defaults.app_name }}-work` ServiceAccount, Role, and RoleBinding provide only the pod, exec, and PVC permissions required for task sandboxes in the deployment namespace. Both Deployments keep `automountServiceAccountToken: true` so the runtime can authenticate to the Kubernetes API.
- **Team scratch and placement**: team application and worker containers set `DATA_DIR=/tmp/libre-data` and `PLATFORM_PREFLIGHT_TMP_DIR=/tmp/libre-preflight` because durable state lives in PostgreSQL, Redis, and S3. Both use `strategy: Recreate`, run as UID/GID `1001:1001` with `fsGroup: 1001`, and drop all Linux capabilities.
- **Ollama configuration**: one replica runs the official Ollama 0.40.22 image on port `11434`, stores models on `vn-rootvn-ollama` at `/root/.ollama`, disables ServiceAccount token mounting, and probes `GET /api/version` for startup, readiness, and liveness. No model is preloaded. Pull a small model such as `qwen2.5:0.5b` through the Ollama API or by running `ollama pull` inside the Ollama Pod, and use the built-in model manager or API to select it. The default 1Gi model volume accommodates small quantized models; increase CPU, memory, and storage before loading larger models.
- **Application health probes**: startup and liveness probes call `GET /health/live` on port `3001`, while readiness calls `GET /health/ready`. Startup uses a 5-second period, 5-second timeout, and failure threshold `120`; readiness starts after 5 seconds with a 10-second period, 5-second timeout, and failure threshold `6`; liveness starts after 10 seconds with a 30-second period, 5-second timeout, and failure threshold `3`. `/health/ready` returns HTTP 503 when a required database, schema, storage, or platform dependency is unavailable.
- **Security context**: application, worker, and solo init containers run as non-root UID/GID `1001:1001` with `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, privilege escalation disabled, and all capabilities dropped. Solo application and Ollama Pods disable ServiceAccount token mounting; team application and worker Pods mount the scoped Work ServiceAccount token; `pg-init` and `wait-for-postgresql` run as UID/GID `70:70`.
- **Backup contract**: a full solo backup needs the `/app/backend/data` volume plus `JWT_SECRET`, `ENCRYPTION_KEY`, and `STORAGE_ENCRYPTION_KEYS`; a full team backup needs PostgreSQL `libre_webui`, the private S3 bucket and `libre/blobs` prefix, the same secret material, and any KubeBlocks credential Secrets. User archives from **Settings → Data Management** are portable per-user exports and exclude accounts, credentials, attachments, Work state, and much instance state. Back up Ollama's `/root/.ollama` volume if you want to retain downloaded models.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Solo LibreWebUI application container | 100m | 1 | 51Mi | 512Mi | 1Gi ReadWriteOnce at `/app/backend/data` |
| `init-data-dir` init container | 50m | 500m | 12Mi | 128Mi | Shares `/app/backend/data` 1Gi volume |
| Ollama container | 200m | 2 | 204Mi | 2048Mi | 1Gi ReadWriteOnce at `/root/.ollama` |
| Team LibreWebUI application container | 100m | 1 | 51Mi | 512Mi | None |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| Team external durable worker container | 50m | 500m | 51Mi | 512Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL 16.4.0 component | 50m | 500m | 51Mi | 512Mi | 1Gi `data` claim |
| KubeBlocks Redis 7.2.7 component | 50m | 500m | 51Mi | 512Mi | 1Gi `data` claim |
| KubeBlocks Redis Sentinel 7.2.7 component | 50m | 500m | 51Mi | 512Mi | 1Gi `data` claim |

Live Sealos validation on 2026-12-16 exercised both profiles with the final resource limits. Solo and team instances reached Ready with zero restarts; the team deployment reported three Ready application Pods, a Ready worker, Ready PostgreSQL and Redis components, and a Ready Ollama Pod. A 60-second sample observed the solo application at `83-85Mi`, team application replicas at `72-103Mi`, the worker at `84-85Mi`, PostgreSQL at `160Mi`, Redis at `6Mi`, Redis Sentinel at `3Mi`, loaded Ollama at about `950Mi` in the team instance, and Ollama at `486Mi` in the solo sample. Ollama tuning with `qwen2.5:0.5b` observed an OOM kill at `512Mi`, working inference at `2 CPU / 1Gi`, about `8.65s` per response at `1 CPU / 1.5Gi` with frequent CFS throttling, and about `4.18s` with a roughly `980Mi` memory peak at `2 CPU / 1.5Gi`; the final `200m / 204Mi` requests and `2 / 2048Mi` limits completed a verified inference in about `3.8s` with zero restarts. The only matching log lines in the final scan were expected KubeBlocks PostgreSQL connection retries during the first seconds of database startup; application, worker, Redis, Sentinel, and Ollama containers showed no sustained error, exception, or OOM loop after the final rollout.

## Why Deploy LibreWebUI on Sealos?

- **One-click AI workspace**: create the application, Ollama, public TLS routes, persistent claims, and optional KubeBlocks PostgreSQL, Redis, and private S3 platform from one template.
- **Managed public HTTPS**: obtain a Sealos hostname and certificate for the web interface and dedicated WebSocket traffic without managing an external reverse proxy.
- **Persistent self-hosted state**: keep SQLite and local blobs in solo mode or PostgreSQL, Redis, and private object storage in team mode, with Ollama models on a separate persistent volume.
- **Kubernetes-native operations**: inspect Deployments, StatefulSets, Pods, Services, Ingresses, Jobs, PVCs, KubeBlocks Clusters, and the ObjectStorageBucket in Sealos Canvas.
- **Pay-as-you-go resources**: start from validated `100m / 51Mi` application requests, `50m / 51Mi` worker and database requests, and `200m / 204Mi` Ollama requests, then adjust CPU, memory, and storage through resource cards.
- **Canvas and AI dialog**: review workload health, logs, resource usage, and storage consumption in the workspace and use the AI dialog for operational guidance.
- **Security-focused defaults**: use digest-pinned images, non-root application containers, dropped capabilities, seccomp, TLS, private object storage, and a restricted namespace-scoped RBAC grant for Work sandboxes.
- **Optional multi-replica team profile**: enable `enable_team_platform` to move state into shared PostgreSQL with pgvector, Redis replication and Sentinel, S3 blobs, and an external durable worker.
- **Local and remote model flexibility**: use bundled Ollama for private inference and add remote providers only when their credentials and egress are intentional.

## Deployment Guide

1. Open the [LibreWebUI template](https://sealos.io/products/app-store/libre-webui) and click **Deploy Now**.
2. Keep `enable_team_platform` disabled for the single-replica SQLite profile, or enable it for the three-replica team profile with KubeBlocks PostgreSQL, Redis, private object storage, and an external worker. Confirm the generated `app_name` and `app_host` values, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls and KubeBlocks database initialization can take longer; open Canvas after deployment to monitor workloads, PVCs, Services, Ingresses, logs, and optional database resources.
4. Confirm the expected resources report Ready with zero restarts. In solo mode, wait for the StatefulSet Pod `1/1 Running`, the `vn-appvn-backendvn-data` claim `Bound`, and the Ollama Pod `1/1 Running`. In team mode, wait for three application Pods, the worker Deployment, PostgreSQL, Redis, and Redis Sentinel to become Ready, and for `pg-init` to report `Complete` and `wait-for-postgresql` to succeed.
5. Open `https://<app-host>.<Sealos domain>/login`. On an empty database, create the first local account through the first-time setup flow; it becomes the administrator. Use a password of 12 to 72 UTF-8 bytes with uppercase and lowercase letters and a number. No preseeded username or default password exists.
6. Sign in with the new administrator account, then create a note, a channel, a message, and test attachment to verify database and storage writes. In team mode, confirm the channel attachment downloads successfully while direct anonymous access to the private bucket object is denied.
7. Pull a small model into Ollama when local inference is needed:

   ```bash
   kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama pull qwen2.5:0.5b
   kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama list
   ```

   Select the installed Ollama model in LibreWebUI and run a test chat. Pulling larger models requires more CPU, memory, and `/root/.ollama` storage than the validated small-model profile.
8. Inspect application and worker logs for startup errors, migration failures, or repeated restarts:

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
   kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=200
   ```

9. Configure remote model providers only when required. Remote providers need outbound HTTPS from the cluster and their own credentials; the template has no SMTP provider and does not configure OAuth or Turnstile.
10. Before production use, protect the generated administrator credentials, confirm `https://<app-host>.<Sealos domain>/health/ready` returns HTTP 200, and establish backups for the database, application volume or S3 bucket, Ollama models, and all encryption and JWT secrets.

## Login and First Access

The public login entry is `https://<app-host>.<Sealos domain>/login`. A fresh deployment with no users allows one local account to complete first-time setup; that account becomes the administrator. The template provides no preseeded username or default password. `ENABLE_SIGNUP=false` closes later public registration while keeping the first-administrator bootstrap available.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>/login`.
2. Complete the first-time setup form with a username and a password between 12 characters and 72 UTF-8 bytes containing uppercase and lowercase letters and a number. An email address is optional.
3. Submit the form and sign in as the new administrator. In live validation, the first registered account had administrator access and could create notes, channels, and attachments.
4. Open **Settings → User Management** (`/users`) to create additional accounts, manage groups, review access policies, configure Work permissions, or reset another user's two-factor enrollment. Because this template configures no SMTP provider, public signup approval notifications and password-reset emails cannot be delivered.
5. Use **Settings → Sessions** to review devices, revoke sessions, or use **Sign out other sessions**. Changing `JWT_SECRET` invalidates existing sessions.

Administrators can edit accounts and set a new password from **Settings → User Management → Users**. There is no self-service email password reset because SMTP is not configured. If the only administrator is locked out, restore a consistent database backup together with the original `JWT_SECRET` and encryption keys, or perform an intentional database maintenance reset; recover the administrator record and encrypted storage as one unit. In solo mode the account database is on `/app/backend/data`; in team mode it is in KubeBlocks PostgreSQL.

## Using LibreWebUI

- **Chat and models**: use bundled Ollama or configure remote providers. Live validation pulled `qwen2.5:0.5b` into Ollama and confirmed chat inference on both solo and team deployments. The template disables agent CLI and Codex OAuth model bridges; configure supported providers in the interface when needed.
- **Notes and attachments**: create Markdown notes, edit content, and attach files. Live validation created a team note, uploaded an attachment to a channel message, downloaded the attachment through the application, and matched the SHA-256 digest against the uploaded file. Notes created by a user are private to that user unless shared; administrators do not automatically gain access to private note content.
- **Channels and messages**: use public, private, and direct-message channels with threads, reactions, pins, and attachments. Live validation created the `sealos-team-qa` channel and posted a message with an attachment. The attachment object appeared under `libre/blobs/` in the private S3 bucket, and a direct anonymous request to that object returned HTTP `403 AccessDenied`.
- **Durable jobs**: team mode runs an external worker that processes durable jobs such as channel `@model` replies and document processing. Live validation confirmed a durable chat job completed successfully through the worker, and the database tables `users`, `notes`, `channels`, `channel_messages`, `channel_attachments`, `platform_blob_objects`, and `platform_jobs` were present in the `libre_webui` PostgreSQL database.
- **Team database and storage checks**: PostgreSQL had the `vector` extension enabled, and the live team instance persisted a user, note, channel, message, attachment metadata row, blob object row, and completed job row. The worker logged a ready message with `mode: team`, `database: postgres`, `blobs: s3`, `vectors: pgvector`, `coordination: redis`, and `jobs: external`.
- **Persistence across Pod replacement**: deleting an application Pod in the team deployment preserved the administrator session, note, channel, and message data. The solo instance retained login state, notes, channels, and attachments across application Pod replacement, while Ollama keeps downloaded models on the separate `/root/.ollama` claim. In team mode, the replacement Pod reconnected to PostgreSQL, Redis, and S3; in solo mode it remounted `/app/backend/data`.
- **Work runtime**: team mode configures the Kubernetes Work runtime with the scoped `-work` Role and `WORK_K8S_STORAGE_CLASS=openebs-backup`. Work access is restricted to administrators by default. Before using agentic Work tasks, confirm the worker and application Deployments are Ready, grant Work access to intended users under **Settings → User Management → Access & policies**, and choose a tool-capable model.
- **Health and API behavior**: live checks confirmed `/health/live` and `/health/ready` return HTTP 200 when ready, an unknown API path such as `/api/sealos-qa-missing-route` returns HTTP 404 JSON, and browser routes fall back to the frontend shell. `/health/ready` does not depend on optional model providers; use `/health/deep` with an administrator bearer token for deeper database and provider diagnostics.
- **Backups and portability**: use **Settings → Data Management** for per-user JSON archives, which include supported chats, notes, documents, and preferences while excluding passwords, sessions, provider credentials, attachments, and Work files. For full recovery, back up the database, `/app/backend/data` in solo mode, the private S3 bucket in team mode, Ollama models, and all encryption and JWT secrets. A database backup alone does not recreate missing S3 blob bytes or deleted Work workspace files.

## Scaling

The solo profile is intentionally fixed at one StatefulSet replica. SQLite, local blobs, embedded vectors, and local coordination live on the ReadWriteOnce `/app/backend/data` volume, and the template sets Launchpad minimum and maximum replicas to `1`. Do not scale the solo StatefulSet above one replica. To support multiple application replicas, redeploy with `enable_team_platform=true` and migrate existing data into PostgreSQL and S3 if needed; changing the input in place does not copy SQLite data.

The team profile runs three application replicas and one external worker Deployment. Its application pods share PostgreSQL with pgvector, Redis coordination and Sentinel, and private S3, so they can serve concurrent traffic. Keep at least one worker replica for durable chat, channel mention, embedding, and Work jobs. Each application and worker process uses `POSTGRES_POOL_MAX=10`, so reserve at least `40` PostgreSQL connections for the default three app replicas plus one worker, plus operational headroom, before increasing replica counts. Scale application and worker replicas through their deployment resource cards, and confirm KubeBlocks PostgreSQL can support the resulting connection count.

Adjust CPU and memory vertically through the resource cards on each workload. The validated starting limits are `1` CPU and `512Mi` for each LibreWebUI application container, `500m` CPU and `512Mi` for the external worker, `50m` CPU and `51Mi` for PostgreSQL, Redis, and Redis Sentinel, `500m` CPU and `128Mi` for init containers and the `pg-init` Job, and `2` CPU and `2048Mi` for Ollama. Requests in the template are `100m / 51Mi` for applications, `50m / 51Mi` for worker and KubeBlocks components, `50m / 12Mi` for init containers and `pg-init`, and `200m / 204Mi` for Ollama. Increase Ollama memory and CPU before pulling larger models; `512Mi` OOMKilled during warm-up inference and `1` CPU / `1.5Gi` produced slow, throttled responses in live tests. After any resource change, wait for a fresh rollout and repeat login, note and channel writes, attachment verification, health checks, log review, OOM checks, and at least 60 seconds of stability observation.

Storage grows through the platform volumes: the solo `/app/backend/data` claim, the Ollama `/root/.ollama` claim, and the KubeBlocks PostgreSQL, Redis, and Redis Sentinel `data` claims. Expand a claim through its storage class when expansion is supported, or stop the affected workload, provision a larger replacement claim, restore its data, and start the workload again. The private S3 bucket stores team attachment and blob data under `libre/blobs`; per-user blob quota is 10GiB, while the Sealos bucket is managed through the object storage resource rather than a fixed PVC. Increase the Ollama volume before pulling larger models, because the default 1Gi claim is sized for small models.

For team upgrades, LibreWebUI follows an exact-schema policy. Stop new traffic, let or cancel active durable jobs, scale both the application and worker Deployments to zero, take a verified PostgreSQL and S3 backup, and confirm all old Pods have terminated before upgrading with `POSTGRES_MIGRATION_MODE=apply`. Restore the previous verified backup into a clean target for rollback. Solo upgrades should also be preceded by a verified `/app/backend/data` backup. Preserve `JWT_SECRET`, `ENCRYPTION_KEY`, and `STORAGE_ENCRYPTION_KEYS` throughout every scaling and upgrade operation.

## Troubleshooting

### First administrator registration fails, or `/login` will not allow another signup

On an empty database, `/login` permits one local administrator bootstrap even with `ENABLE_SIGNUP=false`. Once an account exists, public signup is intentionally closed, and additional users must be created by an administrator under **Settings → User Management**. Check Pod readiness, the public health endpoint, and application logs:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
curl -i 'https://<app-host>.<Sealos domain>/health/ready'
```

Password validation requires 12 to 72 UTF-8 bytes with uppercase and lowercase letters and a number. If you are locked out of the only administrator account, the template has no SMTP provider for self-service email reset. Restore a consistent backup of the database and secret material, or use an intentional database maintenance procedure. In solo mode the database is on `/app/backend/data`; in team mode it is `libre_webui` in KubeBlocks PostgreSQL. Keep `JWT_SECRET` and the encryption keys unchanged when restoring.

### Team worker enters `CrashLoopBackOff` or logs `Work startup recovery could not stop ... sandbox(es)`

The external worker requires a Work runtime that can manage sandboxes. In this template it uses the Kubernetes driver with a ServiceAccount that can manage pods, exec, and PVCs in the deployment namespace. If the role, binding, or token mount is missing, the worker cannot stop stale sandboxes and repeatedly restarts. Verify the ServiceAccount, Role, RoleBinding, and worker log:

```bash
kubectl get sa,role,rolebinding -n <namespace> | grep <app-name>-work
kubectl get role <app-name>-work -n <namespace> -o yaml
kubectl auth can-i create pods -n <namespace> --as=system:serviceaccount:<namespace>:<app-name>-work
kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=200
```

Confirm both team Deployments set `serviceAccountName: <app-name>-work`, `automountServiceAccountToken: true`, `WORK_RUNTIME_BACKEND=kubernetes`, `WORK_K8S_NAMESPACE=<namespace>`, `WORK_K8S_WORKSPACE_SIZE=1Gi`, and `WORK_K8S_STORAGE_CLASS=openebs-backup`. The Role must allow `get/list/create/delete` on `pods`, `get/create` on `pods/exec`, and `get/list/create/delete` on `persistentvolumeclaims`. After applying the corrected RBAC or Deployment manifests, restart the worker Deployment and confirm its log reports ready with `jobs: external`.

### Team application Pods stay `0/1`, or `wait-for-postgresql` keeps waiting

PostgreSQL must become Ready, `pg-init` must create `libre_webui`, and the `vector` extension must exist before the team application containers start. Inspect the Clusters, credentials Secret, Job, Pod events, and init-container logs:

```bash
kubectl get cluster.apps.kubeblocks.io,secret,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=200
kubectl describe pod -n <namespace> <app-pod>
```

Confirm the PostgreSQL Cluster reports `Running`, the `${{ defaults.app_name }}-pg-conn-credential` Secret contains `host`, `port`, `username`, and `password`, the `pg-init` Job reports `Complete`, and the `libre_webui` database has the `vector` extension. If the application or worker also reports S3 errors, verify the private `ObjectStorageBucket` exists and the `object-storage-key` and generated bucket Secret are readable. A missing required database, Redis, or S3 secret fails closed and keeps the team Pod unready.

### Ollama is `OOMKilled`, model pull fails, or chat responses are slow

The template does not preload a model. Pull a small model and inspect Ollama state and logs:

```bash
kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama pull qwen2.5:0.5b
kubectl exec -n <namespace> <app-name>-ollama-0 -- ollama list
kubectl logs -n <namespace> <app-name>-ollama-0 --tail=200
kubectl describe pod -n <namespace> <app-name>-ollama-0
```

If the Pod shows `OOMKilled`, increase its memory limit before retrying. Live tuning observed an OOM kill at `512Mi`, working inference at `2 CPU / 1Gi`, slow throttled responses at `1 CPU / 1.5Gi`, and the final validated configuration of `200m / 204Mi` requests with `2 / 2048Mi` limits. A model pull also needs outbound HTTPS to the Ollama registry and enough room under `/root/.ollama`; expand the 1Gi model claim for larger models. Ollama is exposed only through a ClusterIP Service at port `11434`, so reach it from inside the cluster or through LibreWebUI rather than a public URL. Optional model-provider outages do not make `/health/ready` fail.

### Chat streaming, WebSocket terminals, or attachment uploads fail

Streaming and live connections use the dedicated `${{ defaults.app_name }}-ws` Ingress for `/ws`, while attachment and API traffic use the root Ingress. Check both Ingresses, the Service, CORS settings, and application logs:

```bash
kubectl get ingress,svc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'ws|websocket|cors|origin|413|timeout|error'
curl -i 'https://<app-host>.<Sealos domain>/health/live'
```

The generated hostname must be the browser origin used in `CORS_ORIGIN` and `BASE_URL`. The `-ws` Ingress sets `backend-protocol: WS`, proxy upgrade headers, and 3600-second timeouts; the root Ingress allows `32m` request bodies. Uploads larger than the configured body limit, incorrect hostnames, or expired sessions fail before reaching the application. For private S3 buckets, direct anonymous object URLs correctly return HTTP 403; download attachments through an authenticated LibreWebUI request.

### Data disappears after a Pod replacement, redeploy, or mode change

Check that the persistent claim is Bound in solo mode and that PostgreSQL, Redis, and the private bucket remain healthy in team mode:

```bash
kubectl get pvc,pod -n <namespace> | grep <app-name>
kubectl get cluster.apps.kubeblocks.io,objectstoragebucket -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'data|sqlite|postgres|s3|encryption|error'
```

Solo data lives on `/app/backend/data`; deleting or resizing the claim incorrectly, or changing the mount path, loses access to SQLite and local blobs. Team data lives in PostgreSQL and the `${{ defaults.app_name }}-private` bucket. Every restore must use the same `JWT_SECRET`, `ENCRYPTION_KEY`, `STORAGE_ENCRYPTION_KEYS`, and active key ID that encrypted the data. Changing `enable_team_platform` on an existing deployment does not copy SQLite rows or local blobs into PostgreSQL and S3; use a deliberate export and migration. User archives from **Settings → Data Management** omit accounts, credentials, attachments, and Work files, so use them for user-level portability and full infrastructure backups for disaster recovery.

### A newer image exits with a database schema or migration error

LibreWebUI uses exact-schema compatibility. After a failed or partial upgrade, logs may report that the database schema does not match the deployed application. Stop traffic and inspect the database, Job, and Pod logs before retrying:

```bash
kubectl get cluster.apps.kubeblocks.io,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'migration|schema|database|error'
kubectl logs -n <namespace> <worker-pod> -c <app-name>-worker --tail=300 | grep -i -E 'migration|schema|database|error'
```

For team upgrades, scale both the application and worker Deployments to zero, take a verified PostgreSQL and S3 backup, confirm old Pods have terminated, and deploy the new version with `POSTGRES_MIGRATION_MODE=apply`. For rollback, restore the previous backup into a clean PostgreSQL and S3 target. For solo upgrades, back up `/app/backend/data` and preserve the encryption and JWT secrets before changing the image.

### Getting Help

- [LibreWebUI troubleshooting guide](https://docs.librewebui.org/TROUBLESHOOTING)
- [LibreWebUI authentication guide](https://docs.librewebui.org/AUTHENTICATION)
- [LibreWebUI Work workspaces guide](https://docs.librewebui.org/WORKSPACES)
- [LibreWebUI Docker guide](https://docs.librewebui.org/DOCKER)
- [LibreWebUI Kubernetes and Helm guide](https://docs.librewebui.org/KUBERNETES)
- [LibreWebUI GitHub Issues](https://github.com/libre-webui/libre-webui/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

LibreWebUI is released under the [Apache License 2.0](https://github.com/libre-webui/libre-webui/blob/v0.46.3/LICENSE). Review the upstream license, third-party notices, and provider terms before copying, modifying, or redistributing the application.
