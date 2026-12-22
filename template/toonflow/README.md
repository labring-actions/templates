# Deploy and Host Toonflow on Sealos

Toonflow is an open-source AI short drama, motion comic, and video creation platform combining an infinite canvas, 3D previs, AI agents, and plugin extensions. This Sealos template deploys the Toonflow v2.1.0 server in multi-tenant mode as a hardened single-replica StatefulSet with a `1Gi` ReadWriteOnce volume, embedded SQLite by default with optional KubeBlocks MySQL 8.0, and local file storage by default with optional private Sealos ObjectStorageBucket (S3-compatible) storage.

![Toonflow official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/toonflow/website-screenshot.webp)

## About Hosting Toonflow

Toonflow puts scriptwriting, storyboarding, character and scene asset management, 3D previs, and AI image/video generation on a single infinite canvas. Creators connect scripts, references, and generated shots with edges and `@` mentions, extend workflows through plugins, MCP, and A2A, and connect their own model APIs, local models, or ComfyUI endpoints. The upstream project is hosted at [toonflow.net](https://toonflow.net) and maintained in [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) under the MIT License.

Upstream standalone mode exposes port `3000` with no authentication, so this public Sealos template runs **multi-tenant mode** (`TOONFLOW_MODE=multiTenant`) on port `10888`. Members register and sign in at the root HTTPS URL with isolated workspaces, while administrators sign in through a deterministic random path saved to `/app/data/startup.json` (`adminPath`) and manage accounts, models, pricing, credits, databases, storage, and plugins. The image `ghcr.io/yangchuansheng/toonflow:v2.1.0@sha256:3d1087cff0dd48235054249ce568b5e981c982e04c8c434ec0056a1e14a78b41` repackages the official Linux `v2.1.0` server release archives (`linux/amd64` and `linux/arm64`) with SHA-256 verification on `debian:trixie-slim`, including Bun `1.4.5`, FFmpeg `7.1.6`, `whisper-cli`, and Noto CJK fonts.

Because Toonflow's built-in `s3` driver accepts only AWS S3 regional endpoints, the template mounts a pure-stdlib TypeScript storage driver (`sealosS3.storage.ts`) into `/app/data/storageDrivers/sealosS3.storage.ts` using Toonflow's official external driver hook. When `enable_s3_storage=true`, the template creates a private Sealos `ObjectStorageBucket` and wires `TOONFLOW_STORAGE=sealosS3` with path-style AWS Signature Version 4 requests. Live validation on 2026-12-22 in Sealos namespace `ns-pt2kqczm` confirmed SQLite cold start in `2.45` seconds (`56` tables migrated and `admin` created), persistence across Pod replacement (`1.27`-second warm restart), clean logs with zero errors, live `sealosS3` plugin sync plus CRUD/Range/stream/`EEXIST`/anonymous-`403` checks against a private bucket, and `2` CPU / `512Mi` stability with `0.63%` overall CFS throttling and `210.93Mi` peak memory.

## Common Use Cases

- **AI short drama and motion comic studio**: Manage scripts, character sheets, scenes, 3D previs, and shot-by-shot video generation on a shared infinite canvas with consistent `@` asset references.
- **Multi-user team creation workspace**: Host a single HTTPS URL where teammates register isolated accounts and projects while an administrator centrally configures model providers, plugins, and usage quotas.
- **Bring-your-own-model self-hosted deployment**: Connect third-party AI APIs, OpenAI-compatible gateways, local LLM runners, or ComfyUI endpoints while keeping projects and credentials in your own namespace.
- **Decoupled database and object storage**: Start on embedded SQLite and a `1Gi` persistent volume, then switch on KubeBlocks MySQL 8.0 and a private Sealos ObjectStorageBucket when you need externalized storage.
- **MCP and agent-assisted production**: Connect MCP or A2A clients to automate canvas reads, asset organization, and storyboard workflows under authenticated accounts.

## Dependencies for Toonflow Hosting

- A Sealos namespace on `linux/amd64` or `linux/arm64` nodes with capacity for one single-replica StatefulSet, one `1Gi` ReadWriteOnce PVC, one ConfigMap, one ClusterIP Service, one TLS Ingress, and one App entry. The validated main container requests `200m` CPU and `51Mi` memory with limits of `2` CPU and `512Mi` memory.
- The namespace's `openebs-backup` StorageClass or a compatible replacement for PVC `vn-appvn-data-<app-name>-0`, mounted at `/app/data`.
- When `enable_mysql=true`, capacity for a single-replica KubeBlocks `ac-mysql-8.0.30-1` cluster (`50m` / `51Mi` requests, `500m` / `512Mi` limits), a `1Gi` database volume, the `<app-name>-mysql-init` Job, the `wait-for-mysql` init container, and namespace-scoped ServiceAccount, Role, and RoleBinding resources.
- When `enable_s3_storage=true`, the Sealos ObjectStorageBucket API and a private bucket wired through `object-storage-key` and `object-storage-key-<service-account>-<app-name>`.
- Outbound HTTPS egress to any third-party AI model APIs, plugin marketplaces, or Whisper model downloads you configure after deployment. Core server startup, account management, and canvas access require no external API keys.
- A modern browser with JavaScript enabled for member login/registration, the admin console, and the infinite canvas. The unauthenticated health endpoint is `GET /api/multiTenant/ready`.

### Deployment Dependencies

- [Toonflow official website](https://toonflow.net) — Product overview, desktop downloads, and feature demos (Chinese only; the app UI supports 22 languages including English).
- [Toonflow GitHub repository](https://github.com/HBAI-Ltd/Toonflow-app) — Official source code, releases, multi-tenant documentation, and issue tracker.
- [Toonflow v2.1.0 release](https://github.com/HBAI-Ltd/Toonflow-app/releases/tag/v2.1.0) — Official Linux `site` archives and SHA-256 checksums packaged by this template image.
- [Official Dockerfile](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/Dockerfile) — Upstream Bun runtime layout, FFmpeg, `whisper-cli`, and Noto CJK font dependencies.
- [Official Compose file](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/compose.yaml) — Upstream single-container standalone Compose reference.
- [toonflow-docker build repository](https://github.com/yangchuansheng/toonflow-docker) — Multi-arch Dockerfile and GitHub Actions workflow producing the digest-pinned GHCR image.
- [MIT License](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/LICENSE) — Upstream open-source license.
- [Toonflow GitHub Issues](https://github.com/HBAI-Ltd/Toonflow-app/issues) — Upstream bug reports and community support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, storage, database, and troubleshooting guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/toonflow`)**: Declares title `Toonflow`, official URL, Git repository, author `HBAI-Ltd`, bilingual descriptions and README links, square PNG icon, website screenshot, `ai` and `tool` categories, generated `app_name`, `app_host`, and `multi_tenant_secret`, required `admin_user` and `admin_password` inputs, and optional `enable_mysql` and `enable_s3_storage` boolean inputs.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the single-file external S3-compatible storage driver (`sealosS3.storage.ts`) under key `vn-appvn-datavn-storagedriversvn-sealoss3vn-storagevn-ts`, mounted at `/app/data/storageDrivers/sealosS3.storage.ts`. It uses only `node:crypto` and `fetch` with AWS Signature Version 4 and path-style addressing.
- **Storage mode marker ConfigMap (`${{ defaults.app_name }}-storage-mode`)**: Emitted only when `enable_s3_storage=false` with `storageMode: local`.
- **Optional Sealos ObjectStorageBucket (`${{ defaults.app_name }}`)**: Emitted when `enable_s3_storage=true` with `policy: private` to hold multi-tenant project files and synced plugins.
- **Optional MySQL RBAC (`${{ defaults.app_name }}-mysql`)**: ServiceAccount, namespace-scoped Role, and RoleBinding emitted when `enable_mysql=true` for the KubeBlocks Cluster.
- **Optional KubeBlocks MySQL Cluster (`${{ defaults.app_name }}-mysql`)**: Uses `apecloud-mysql` / `ac-mysql-8.0.30-1`, one replica, `terminationPolicy: Delete`, `1Gi` ReadWriteOnce storage on `openebs-backup`, `50m` / `51Mi` requests, and `500m` / `512Mi` limits.
- **Optional MySQL init Job (`${{ defaults.app_name }}-mysql-init`)**: Runs `public.ecr.aws/docker/library/mysql:8.0.46` (digest-pinned) as UID/GID `999:999`, waits for MySQL readiness, and creates the `toonflow` database (`utf8mb4_unicode_ci`) idempotently.
- **Optional wait init container (`wait-for-mysql`)**: Runs in the StatefulSet when `enable_mysql=true`, waits until `SELECT 1` succeeds against the `toonflow` database, and shares the Job's image and resource tier.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, 30-second termination grace period, `automountServiceAccountToken: false`, non-root UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs `bun build/server/index.js` on named port `http` (`10888`), serves the member UI, admin console under `<adminPath>`, REST/SSE APIs, `/mcp`, and `/a2a`, and mounts `/app/data` plus `sealosS3.storage.ts`.
- **Persistent volume (`vn-appvn-data`)**: Requests `1Gi` ReadWriteOnce storage on `openebs-backup`, creating `vn-appvn-data-<app-name>-0` mounted at `/app/data` for `startup.json`, settings, built-in plugin sync state, `multiTenant/multiTenant.sqlite` (when MySQL is disabled), and `multiTenant/projects` (when S3 is disabled).
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` targeting container port `http` (`10888`).
- **TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` using `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, `32m` body limit, `64k` client-body and proxy buffers, `64k`/`4x128k` header buffers, 300-second read/send timeouts, and 30-day caching for static images, JS, and CSS.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Toonflow` pointing to the generated HTTPS root URL.

**Configuration:**

- **Image and runtime**: `ghcr.io/yangchuansheng/toonflow:v2.1.0@sha256:3d1087cff0dd48235054249ce568b5e981c982e04c8c434ec0056a1e14a78b41` (`imagePullPolicy: IfNotPresent`), multi-arch (`linux/amd64`, `linux/arm64`), built from official `v2.1.0` server release tarballs on `debian:trixie-slim` with Bun `1.4.5`, FFmpeg `7.1.6`, `whisper-cli`, and Noto CJK fonts.
- **Generated defaults and required inputs**: `app_name` and `app_host` default to `toonflow-${{ random(8) }}`. `multi_tenant_secret` uses `${{ base64(random(32)) }}` to satisfy Toonflow's 32-byte Base64 AES-256-GCM master key requirement and deterministically derive `adminPath`. `admin_user` (`1-64` non-whitespace characters) and `admin_password` (`8-128` characters) are required inputs with no defaults. `enable_mysql` and `enable_s3_storage` default to `'false'`.
- **Mode, ports, and public URL**: Sets `TOONFLOW_MODE=multiTenant`, `TOONFLOW_SERVER_PORT=10888`, `TOONFLOW_DATA_DIR=/app/data`, `NODE_ENV=production`, `HOME=/tmp`, `XDG_CACHE_HOME=/tmp/.cache`, and `XDG_CONFIG_HOME=/tmp/.config`. Service port `80` maps to container port `10888`, exposed via HTTPS Ingress at `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Database branch**: With `enable_mysql=false`, Toonflow stores multi-tenant tables in `/app/data/multiTenant/multiTenant.sqlite` (`56` tables migrated on first boot). With `enable_mysql=true`, the template injects `TOONFLOW_DATABASE=mysql`, `TOONFLOW_DATABASE_DATABASE=toonflow`, `TOONFLOW_DATABASE_TLS=false`, and `TOONFLOW_DATABASE_{HOST,PORT,USER,PASSWORD}` from `${{ defaults.app_name }}-mysql-conn-credential`.
- **Object storage branch**: With `enable_s3_storage=false`, sets `TOONFLOW_STORAGE=local` and stores projects under `/app/data/multiTenant/projects`. With `enable_s3_storage=true`, injects `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT`, and `S3_BUCKET` from Sealos object-storage Secrets and sets `TOONFLOW_STORAGE=sealosS3`, `TOONFLOW_STORAGE_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, `TOONFLOW_STORAGE_BUCKET=$(S3_BUCKET)`, `TOONFLOW_STORAGE_REGION=us-east-1`, and `TOONFLOW_STORAGE_PATH_STYLE=true`.
- **Health probes**: Startup, readiness, and liveness probes all call `GET /api/multiTenant/ready` on named port `http` (`10888`), which verifies both database and storage backend health (`200 {"code":200,"data":null,"message":"Success"}` when ready, `503` otherwise). Startup polls every 5s (timeout 5s, failureThreshold 60); readiness every 10s (failureThreshold 6); liveness every 30s (failureThreshold 3).
- **Security and timezone**: Runs non-root UID/GID `1000:1000` with `fsGroup: 1000`, drops all Linux capabilities, disables privilege escalation and ServiceAccount token mounting, and uses `RuntimeDefault` seccomp. No `TZ` is set, so container time defaults to UTC. Sessions use `HttpOnly`, `SameSite=Strict`, HTTPS-`Secure` cookies (`toonflowWebSession` for members at `/`, `toonflowAdminSession` for admins at `<adminPath>/api`), and write endpoints enforce same-origin `Origin`/`Referer` checks.
- **First boot and admin path behavior**: On first boot, Toonflow runs Kysely migrations, creates the administrator from `TOONFLOW_ADMIN_USER`/`TOONFLOW_ADMIN_PASSWORD`, scrubs both variables from the running JS environment before listening, writes a deterministic 32-hex `adminPath` to `/app/data/startup.json` (mode `0600`), and enables member self-registration by default. Because `admin_user` and `admin_password` remain in the Pod template, every restart resets that admin account's password back to `admin_password`. Logs intentionally omit `adminPath`.
- **Verified public responses**: `/api/multiTenant/ready` → `200`, `/api/multiTenant/session` with matching `Origin` → `200` (`registrationEnabled: true`, `cloudStorage: false` on local / `true` on S3), `/api/multiTenant/session` without `Origin` → `403`, unauthenticated `/api/*` → `401`, missing static asset → `404`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Toonflow main container (`${{ defaults.app_name }}`) | 200m | 2 | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/app/data` |
| Optional init container `wait-for-mysql` (`enable_mysql=true`) | 50m | 500m | 12Mi | 128Mi | No volume |
| Optional Job `${{ defaults.app_name }}-mysql-init` (`enable_mysql=true`) | 50m | 500m | 12Mi | 128Mi | No volume |
| Optional KubeBlocks MySQL 8.0 (`${{ defaults.app_name }}-mysql`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` |

Live tuning on 2026-12-22 showed `1` CPU / `1024Mi` throttled during cold start at `25/213` CFS periods (`11.74%`) on SQLite/local and `25/232` (`10.78%`) on Sealos S3, exceeding the `10%` throttling bound, with unconstrained memory around `248-249Mi`. Stepping up to `2` CPU / `512Mi` passed on SQLite/local with `2/80` cold-start throttling (`2.50%`), `2/318` overall (`0.63%`), `0/238` during a 60-second active window (`0.00%`), `210.93Mi` peak memory, `0.0165`-core steady-state peak CPU, zero OOM kills, and zero restarts. On Sealos S3, `2` CPU / `256Mi` also passed unauthenticated low-load checks at `9/481` throttling (`1.87%`) and `214.28Mi` peak memory (`max=0`, `oom_kill=0`); the template keeps `512Mi` for headroom above the `249.21Mi` unconstrained baseline.

## Why Deploy Toonflow on Sealos?

- **One-click multi-tenant server**: Provision the hardened StatefulSet, persistent storage, external S3 driver ConfigMap, ClusterIP Service, TLS Ingress, and App entry from one template.
- **Kubernetes foundation**: Inspect Pods, PVCs, ConfigMaps, Ingresses, optional Jobs, and KubeBlocks Clusters with `kubectl` or Canvas inside your own namespace.
- **Pay-as-you-go resources**: Tune CPU, memory, and volume capacity to match your team's canvas usage and media workloads.
- **Persistent storage**: Keep SQLite databases, local project files, `startup.json`, and plugin state intact across Pod restarts on a `1Gi` ReadWriteOnce volume.
- **Public HTTPS access**: Serve member and admin entry points over managed TLS with HTTP-to-HTTPS redirect and a `32m` request-body limit.
- **Canvas operations**: Manage workloads, storage, and optional MySQL or object storage visually from one workspace.
- **Sealos AI dialog**: Ask the built-in assistant to inspect logs, events, PVC usage, and health status.
- **Resource cards**: Monitor live CPU/memory graphs and scale vertically without editing YAML manually.
- **Flexible data plane**: Toggle KubeBlocks MySQL 8.0 and private Sealos ObjectStorageBucket with two boolean inputs.

## Deployment Guide

1. Open the [Toonflow template](https://sealos.io/products/app-store/toonflow) and click **Deploy Now**.
2. Fill in the required `admin_user` (`1-64` characters, no whitespace) and `admin_password` (`8-128` characters). Keep or adjust `app_name` and `app_host`. Leave `enable_mysql` and `enable_s3_storage` disabled for embedded SQLite + local disk, or toggle them on for KubeBlocks MySQL 8.0 and private Sealos S3 storage. Deployment typically takes 2-3 minutes.
3. Open Canvas and verify the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, `vn-appvn-data-<app-name>-0` is `Bound`, and the Service, Ingress, ConfigMap, and App entry exist. If `enable_mysql=true`, confirm `<app-name>-mysql` is `Running` and `<app-name>-mysql-init` is `Completed`. If `enable_s3_storage=true`, confirm the private bucket is created.
4. Check status, startup logs, and the health endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=50
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/api/multiTenant/ready"
```

The ready endpoint returns `{"code":200,"data":null,"message":"Success"}`, and startup logs confirm `[多租户] 已创建管理员账号` and `[服务启动成功]: http://localhost:10888（多租户模式）`.

5. Retrieve your admin console path (`adminPath`) from `/app/data/startup.json` (kept out of logs for security):

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

6. Open `$BASE/` to register or sign in as a member, or open `$BASE<adminPath>` to sign in as the administrator.
7. When finished testing, delete the Sealos Instance and any retained PVCs or optional database/bucket resources you no longer need:

```bash
kubectl -n <namespace> delete pvc vn-appvn-data-<app-name>-0
```

## Login, Registration, and Access

Toonflow runs in **multi-tenant mode** with two separate entry points and a 4-letter SVG graphic captcha on both login and registration forms:

- **Member portal (`https://<app-host>.<Sealos domain>/`)**: Displays both **Sign in (登录)** and **Register (注册)** tabs. Self-registration is enabled by default (`registrationEnabled: true`). Anyone visiting the root URL can choose a username (`1-64` non-whitespace characters), a password (`8-128` characters), type the 4-letter graphic captcha, and immediately enter their own isolated workspace.
- **Administrator console (`https://<app-host>.<Sealos domain><adminPath>`)**: Displays **Sign in only** (registration is disabled on the admin path, and member accounts receive `401`). Fetch `<adminPath>` from `/app/data/startup.json` via `kubectl exec` or the Sealos Pod terminal:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

- **Administrator credentials**: Set during deployment via `admin_user` and `admin_password`. There is no hardcoded default password.
- **Changing or recovering the admin password**: Because `TOONFLOW_ADMIN_USER` and `TOONFLOW_ADMIN_PASSWORD` remain in the Pod environment, restarting the Pod with the same `admin_user` resets that admin's password back to `admin_password`. To recover a forgotten admin password, update `admin_password` on the StatefulSet and trigger a rollout restart. To keep password changes made inside the admin console permanent across restarts, remove `TOONFLOW_ADMIN_USER` and `TOONFLOW_ADMIN_PASSWORD` from the StatefulSet after initial boot.
- **Disabling public registration**: Sign in to the admin console under `<adminPath>`, open account/registration policy settings, and toggle off self-registration. Afterward, only admins can create member accounts.
- **Browser language**: Toonflow supports 22 interface languages. On first visit it follows the browser's locale; users can switch language inside the app settings.

> **Verification note:** Live validation verified the SQLite and S3 runtime backends, admin account creation in SQLite, rendering of both member login/register and admin login pages, and the 4-letter captcha rendering. Authenticated post-login UI click-through requires entering the 4-letter graphic captcha manually in a visible browser, and live KubeBlocks MySQL 8.0 provisioning was blocked by the test workspace's `800Gi/800Gi` PVC quota.

## Data, Backup, and Recovery

The default deployment stores all mutable state under `/app/data` on `vn-appvn-data-<app-name>-0`:

- `/app/data/startup.json` (`0600`) stores the deterministic `adminPath`.
- `/app/data/multiTenant/multiTenant.sqlite` (`0600`) stores accounts, sessions, billing, routing, projects metadata, and module migration history when `enable_mysql=false`.
- `/app/data/multiTenant/projects` stores user project files and media when `enable_s3_storage=false`.
- `/app/data/storageDrivers/sealosS3.storage.ts` is mounted read-only from ConfigMap `${{ defaults.app_name }}`.
- `/app/data/tools`, `/app/data/nodes`, `/app/data/ext`, and `/app/data/skills` hold synced built-in plugins.

Keep a copy of `TOONFLOW_MULTI_TENANT_SECRET` (the 32-byte Base64 master key used for AES-256-GCM encrypted credentials and `adminPath` derivation). For a consistent SQLite backup, stop the Pod or use Bun/SQLite online backup (`VACUUM INTO`) inside the running Pod, copy out the backup file and `/app/data/multiTenant/projects`, and delete the temporary file:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  bun -e 'import { Database } from "bun:sqlite"; const db = new Database("/app/data/multiTenant/multiTenant.sqlite", { readonly: true }); db.exec("VACUUM INTO \"/tmp/toonflow-backup.sqlite\""); db.close();'
kubectl -n <namespace> cp <app-name>-0:/tmp/toonflow-backup.sqlite ./toonflow-backup.sqlite
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- rm -f /tmp/toonflow-backup.sqlite
```

When `enable_mysql=true`, back up the `toonflow` database from `${{ defaults.app_name }}-mysql` via KubeBlocks backups or `mysqldump` using `${{ defaults.app_name }}-mysql-conn-credential`. When `enable_s3_storage=true`, back up the private `ObjectStorageBucket` together with the database so project records and stored objects stay aligned.

## Scaling

This template runs a single StatefulSet replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). Default SQLite permits a single writer, the `/app/data` volume is `ReadWriteOnce`, and Toonflow's multi-tenant runtime keeps collaboration presence and runtime task streams inside the Pod unless configured with an upstream HAProxy multi-worker cluster, shared MySQL, and shared object storage. Keep one replica in this template and scale vertically.

Adjust CPU and memory from the StatefulSet resource card in Canvas or by updating `spec.template.spec.containers[0].resources`. The validated tier is `200m` / `51Mi` requests and `2` CPU / `512Mi` limits. Raise memory above `512Mi` when processing large media assets, `100mb` API uploads, or heavy FFmpeg/Whisper jobs.

When local project files or SQLite data grow past `1Gi`, expand `vn-appvn-data-<app-name>-0` through Canvas or enable `enable_s3_storage=true` / `enable_mysql=true` on a fresh deployment to offload project files and database tables. Resize the KubeBlocks MySQL cluster independently from its resource card if `enable_mysql=true` is active. Back up `/app/data` (and MySQL if enabled) before resizing or changing deployment settings.

## Troubleshooting

### Cannot Find the Admin Console URL

**Symptoms:** Opening `/#/multiTenant` or `/admin` shows the member page or returns `404` instead of the admin console.

**Cause and fix:** Toonflow v2.1.0 protects the admin console behind a random 32-hex path stored in `/app/data/startup.json` and intentionally excludes it from logs. Read it from the running Pod and append it directly to the public origin:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- cat /app/data/startup.json
```

### Admin Password Reverts After Pod Restart

**Symptoms:** You changed the admin password in the admin console, and after a Pod restart the old deployment password works while the new password fails.

**Cause and fix:** Upstream `ensureAdmin()` treats `TOONFLOW_ADMIN_USER` and `TOONFLOW_ADMIN_PASSWORD` as the source of truth on every start to support password recovery. Remove both environment variables from the StatefulSet after initial setup if you want UI-initiated password changes to persist across restarts, or update `TOONFLOW_ADMIN_PASSWORD` whenever you intentionally rotate it.

### `/api/multiTenant/session` Returns HTTP 403

**Symptoms:** Direct `curl` calls to `/api/multiTenant/session` or login endpoints return `403 Only Toonflow pages can access account APIs.`

**Cause and fix:** Multi-tenant CSRF protection requires an `Origin` or `Referer` header matching the Ingress `Host` header. Open the app through its generated HTTPS URL in a browser, or include `-H "Origin: https://<app-host>.<Sealos domain>"` when testing with `curl`.

### Pod Fails Readiness on S3 or MySQL Branch

**Symptoms:** `/api/multiTenant/ready` returns `503` or `wait-for-mysql` keeps looping in `Init:0/1`.

**Cause and fix:** On the S3 branch, verify the private bucket exists, both `object-storage-key` and `object-storage-key-<service-account>-<app-name>` Secrets exist, and `sealosS3.storage.ts` is mounted at `/app/data/storageDrivers/sealosS3.storage.ts`. On the MySQL branch, check the KubeBlocks cluster phase, init Job logs, and namespace storage quota (`1Gi` PVC for the app plus `1Gi` for MySQL):

```bash
kubectl -n <namespace> get cluster,job,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-mysql-init --tail=50
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=100
```

For upstream issues, visit [HBAI-Ltd/Toonflow-app Issues](https://github.com/HBAI-Ltd/Toonflow-app/issues). For Sealos platform help, consult [Sealos documentation](https://sealos.io/docs).

## License

Toonflow is licensed under the [MIT License](https://github.com/HBAI-Ltd/Toonflow-app/blob/v2.1.0/LICENSE). Bundled components (Bun, FFmpeg, `whisper-cli`, Noto CJK fonts, and runtime packages) remain subject to their respective licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
