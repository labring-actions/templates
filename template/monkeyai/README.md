# Deploy and Host MonkeyAI on Sealos

MonkeyAI is an open-source AI workspace for teams with enterprise administration, shared models, knowledge bases, MCP connectors, skills, experts, and usage billing. This Sealos template deploys the MonkeyAI `v26122101` server stack with KubeBlocks PostgreSQL 16.4 (`pgvector` enabled), AnyDoc document parsing, a unified backend process (control plane and gateway/relay), the Admin/Client web frontend, an Nginx edge router, and bundled RustFS object storage by default with an optional private Sealos `ObjectStorageBucket`.

![MonkeyAI official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/monkeyai/website-screenshot.webp)

## About Hosting MonkeyAI

MonkeyAI brings office work, coding, and design workflows into one team workspace backed by an enterprise web console. Administrators share AI models, knowledge bases, skills, experts, rules, and MCP connectors across groups, control client access, audit operations, and track usage and billing centrally while keeping team data inside their own infrastructure. The upstream project is hosted at [work.baizhi.cloud](https://work.baizhi.cloud/en/) and maintained in [chaitin/MonkeyAI](https://github.com/chaitin/MonkeyAI) under the AGPL-3.0 License.

This Sealos template uses the official digest-pinned container images published for `v26122101` (with `monkeyai-nginx:v26121502`), runs the Go backend in unified single-process mode (`MONKEYAI_SERVICE_ROLE=""`) so control APIs, model/MCP proxying, and the remote runtime relay share one `1Gi` `ReadWriteOnce` `/app/runtime` volume, and enables embedded `pgvector` inside Sealos KubeBlocks PostgreSQL 16.4 via `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'`. A Kubernetes-adapted Nginx ConfigMap replaces Docker's `127.0.0.11` DNS resolver with ClusterIP Service FQDNs and forwards `X-Forwarded-Proto` as `https` behind Sealos TLS Ingress.

Object storage is selectable at deploy time through `enable_s3_storage`: keeping it `false` deploys the bundled `rustfs:v1.0.0-rc.5` StatefulSet with a `1Gi` `/data` persistent volume, while setting it to `true` creates a private Sealos `ObjectStorageBucket` wired via path-style S3 credentials. Live validation on 2026-12-23 in Sealos namespace `ns-pt2kqczm` verified all 74 database migrations on KubeBlocks PostgreSQL 16.4 with `pgvector`, RustFS auto-bucket creation, first-boot admin sign-in, `/client` OAuth authorization, admin console pages, knowledge-base creation, 10-language UI switching, AnyDoc reachability, and live `POST /api/admin/v1/kb/{id}/imports/upload` file ingestion against a private Sealos `ObjectStorageBucket` (`pt2kqczm-monkeyai-s3-smoke`).

## Common Use Cases

- **Centralized team AI workspace**: Host one HTTPS portal where teammates use desktop, mobile, or web clients connected to centrally managed models, rules, experts, and skills.
- **Enterprise knowledge bases with hybrid search**: Combine PostgreSQL `pgvector`, AnyDoc PDF/Office parsing, and S3-compatible document storage to build shared or personal knowledge bases.
- **Unified MCP and model gateway**: Manage upstream LLM providers, API keys, MCP connectors, network allow/block policies, and outbound proxies from one audited console.
- **Usage accounting and governance**: Track model calls, token volume, sessions, active members, audit logs, resource approvals, and group-level quotas.
- **Flexible S3 storage topology**: Run self-contained with bundled RustFS on a `1Gi` PVC, or offload uploaded assets, knowledge-base files, and resource packages to a private Sealos `ObjectStorageBucket`.

## Dependencies for MonkeyAI Hosting

- A Sealos namespace on `linux/amd64` nodes (with `openebs-backup` StorageClass or a compatible default) able to host KubeBlocks PostgreSQL 16.4 (`1Gi` PVC), the backend StatefulSet (`1Gi` PVC at `/app/runtime`), AnyDoc, Admin, Nginx, and optionally RustFS (`1Gi` PVC at `/data`).
- When `enable_s3_storage=true`, the Sealos `ObjectStorageBucket` API and platform-managed `object-storage-key` plus `object-storage-key-<service-account>-<app-name>` Secrets.
- Outbound HTTPS access to any upstream LLM APIs, MCP servers, OAuth providers, or SMTP servers configured after deployment. Initial deployment, login, and console access work with zero external API keys.
- A modern browser with JavaScript enabled for the landing page, login flow, admin console (`/admin/`), and web workbench (`/client`).

### Deployment Dependencies

- [MonkeyAI official website](https://work.baizhi.cloud/en/) — Product overview, desktop/mobile client downloads, and feature guide.
- [MonkeyAI GitHub repository](https://github.com/chaitin/MonkeyAI) — Source code, release tags, issue tracker, and AGPL-3.0 license.
- [MonkeyAI server deployment guide (English)](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/README.en.md) — Official Docker Compose, authentication, backup, upgrade, and troubleshooting reference.
- [MonkeyAI Docker Compose reference](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/docker-compose.yml) — Upstream service topology and environment variable reference.
- [MonkeyAI database migration notes](https://github.com/chaitin/MonkeyAI/blob/v26122101/monkeyai/backend/migrations/README.md) — Migration history (`000001`–`000074`) and upgrade rules.
- [MonkeyAI GitHub Issues](https://github.com/chaitin/MonkeyAI/issues) — Upstream bug reports and community support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, KubeBlocks databases, object storage, and Kubernetes troubleshooting guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/monkeyai`)**: Declares English title `MonkeyAI`, Chinese title `百智办公`, official URL, Git repository, author `chaitin`, bilingual descriptions and README links, square PNG icon, website screenshot, `ai` and `tool` categories, generated `app_name`/`app_host`/`rustfs_access_key`/`rustfs_secret_key`, required `admin_email` and `admin_password` inputs, and optional `enable_s3_storage` boolean switch.
- **Conditional Object Storage (`enable_s3_storage`)**: When `true`, creates a private Sealos `ObjectStorageBucket` (`${{ defaults.app_name }}`). When `false`, deploys StatefulSet and ClusterIP Service `${{ defaults.app_name }}-rustfs` running `rustfs:v1.0.0-rc.5` on port `9000` with a `1Gi` `ReadWriteOnce` volume at `/data` and logs under `/tmp/rustfs-logs`.
- **PostgreSQL RBAC and KubeBlocks Cluster (`${{ defaults.app_name }}-pg`)**: ServiceAccount, Role, RoleBinding, and single-replica KubeBlocks `postgresql-16.4.0` Cluster annotated with `kubeblocks.io/extra-env: '{"KB_EMBEDDED_PGVECTOR":"on"}'` and a `1Gi` `openebs-backup` volume.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Runs `postgres:16.4-alpine` as UID/GID `70:70` to wait for PostgreSQL, create database `monkeyai` idempotently, and run `CREATE EXTENSION IF NOT EXISTS vector;`.
- **Migration Job (`${{ defaults.app_name }}-migrate`)**: Waits for `monkeyai` with `pgvector` in init container `wait-for-postgresql`, then runs `monkeyai-migrate:v26122101` (`-path=/migrations ... up`) to apply migrations `000001`–`000074`.
- **AnyDoc Service (`${{ defaults.app_name }}-anydoc`)**: Deployment and ClusterIP Service running `anydoc:v1.0.2-slim` on port `8080` for internal Office/PDF document parsing callbacks.
- **Backend StatefulSet & Service (`${{ defaults.app_name }}-backend`)**: Runs `monkeyai-backend:v26122101` as non-root UID/GID `10001:10001` on port `8080` after init container `wait-for-migrations` confirms `schema_migrations.version >= 74` and `dirty = false`. Stores `identity.json`, `kb-import-signing.key`, and `TMPDIR=/app/runtime/import-tmp` on a `1Gi` `ReadWriteOnce` PVC at `/app/runtime`.
- **Admin Frontend Deployment & Service (`${{ defaults.app_name }}-admin`)**: Runs `monkeyai-admin:v26122101` as non-root UID/GID `101:101` on port `8080`, serving the web landing page, `/admin/`, and `/client/`.
- **Gateway ConfigMap, Deployment & Service (`${{ defaults.app_name }}`)**: Mounts Kubernetes-adapted `nginx.conf` (`vn-etcvn-nginxvn-nginxvn-conf`) and `app.conf` (`vn-etcvn-nginxvn-monkeyaivn-appvn-conf`) into `monkeyai-nginx:v26121502` (UID/GID `101:101`, port `8080`), routing `/api`, `/oauth`, `/v1`, `/mcp`, `/preview/`, `/endpoints/`, `/downloads.json`, and `/client-dl/` to `${{ defaults.app_name }}-backend`, `/client-objects/` to RustFS when enabled, and `/` to `${{ defaults.app_name }}-admin`.
- **Ingress & Sealos App CR (`${{ defaults.app_name }}`)**: Publishes `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` via managed TLS (`${{ SEALOS_CERT_SECRET_NAME }}`) with `32m` body size limit and `300s` read/send timeouts, plus the `MonkeyAI` App launch card.

**Configuration:**

- **Pinned images (`imagePullPolicy: IfNotPresent`)**:
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-backend:v26122101@sha256:1e2da9ea30fe0b045bf79fa22a23223d23a2596b97e246339ed95572ae998ebc`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-admin:v26122101@sha256:716b6af0a948d34172898be13d386bf48a6011afa9e3e10bcbece1b7b3c94f85`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-migrate:v26122101@sha256:76a05852a61f959f0860e27d0056afbdb4f599b492249ec4e80b77f23e6f2917`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/monkeycode/monkeyai-nginx:v26121502@sha256:de6d9df24b3921a6faad5ab0449b38265a0bd2af45eede2af8ccb6fd671c0c10`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/basic/anydoc:v1.0.2-slim@sha256:f822cfe4306a1a5655cb86e696432b71ef1e2baa69f0a5843cbe272929d1bd7d`
  - `chaitin-registry.cn-hangzhou.cr.aliyuncs.com/basic/rustfs:v1.0.0-rc.5@sha256:b7014e0ce2bc703c1316b3ef760e29dfae61fe4a50d1a66fa89638e0f8ea211f` (when `enable_s3_storage=false`)
  - `public.ecr.aws/docker/library/postgres:16.4-alpine` (for `pg-init` and wait init containers)
- **Generated defaults and required inputs**: `app_name` and `app_host` default to `monkeyai-${{ random(8) }}`. `rustfs_access_key` (`monkeyai${{ random(12) }}`) and `rustfs_secret_key` (`${{ random(24) }}`) secure the bundled RustFS instance. `admin_email` defaults to `admin@baizhi.cloud` (required), `admin_password` is required (minimum 12 characters), and `enable_s3_storage` defaults to `'false'`.
- **Single-process backend and internal URLs**: Sets `MONKEYAI_SERVICE_ROLE=""` so one backend StatefulSet serves control APIs, model/MCP gateway routes, and remote runtime relay. Sets `MONKEYAI_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `MONKEYAI_ANYDOC_URL=http://${{ defaults.app_name }}-anydoc.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8080`, `MONKEYAI_ANYDOC_CALLBACK_BASE_URL=http://${{ defaults.app_name }}-backend.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8080`, and `MONKEYAI_RUNTIME_RELAY=true`.
- **Database and S3 variables**: Reads `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` from `${{ defaults.app_name }}-pg-conn-credential` into `MONKEYAI_DATABASE_URL=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/monkeyai?sslmode=disable`. Uses path-style S3 (`MONKEYAI_S3_FORCE_PATH_STYLE=true`, `MONKEYAI_S3_REGION=us-east-1`), targeting `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)` and `$(S3_BUCKET)` when `enable_s3_storage=true`, or `http://${{ defaults.app_name }}-rustfs.${{ SEALOS_NAMESPACE }}.svc.cluster.local:9000` and `monkeyai-resources` when `false`.
- **Ports, TLS, and Nginx forwarding**: The gateway Service exposes port `80` → container `8080` behind managed HTTPS Ingress. Inside `nginx.conf`, `$monkeyai_forwarded_proto` preserves `X-Forwarded-Proto` (defaulting to `https`) so `Secure` session cookies and OAuth callbacks match the public HTTPS origin.
- **Health probes**: Backend checks `GET /readyz` (database + S3 bucket) for startup/readiness and `GET /healthz` for liveness. Admin and Nginx check `GET /healthz`. RustFS checks `GET /health` on port `9000`. AnyDoc uses a TCP probe on port `8080`.
- **Security, timezone, and persistence**: Backend (`10001:10001`), RustFS (`10001:10001`), Admin (`101:101`), Nginx (`101:101`), and database Jobs/init containers (`70:70`) run non-root with `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `RuntimeDefault` seccomp. `automountServiceAccountToken` is `false` on all pods. Timezone defaults to UTC. Persistent volumes store `/app/runtime` (`1Gi`, backend), `/data` (`1Gi`, RustFS when enabled), and PostgreSQL data (`1Gi`).
- **First-boot admin seeding**: `EnsureInitialAdmin` creates the administrator account from `MONKEYAI_INITIAL_ADMIN_EMAIL` and `MONKEYAI_INITIAL_ADMIN_PASSWORD` only when the `users` table is empty. Subsequent restarts keep existing accounts and passwords intact.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nginx gateway (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | No volume |
| Admin frontend (`${{ defaults.app_name }}-admin`) | 50m | 500m | 12Mi | 128Mi | No volume |
| Backend server (`${{ defaults.app_name }}-backend`) | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce at `/app/runtime` |
| AnyDoc parser (`${{ defaults.app_name }}-anydoc`) | 200m | 2 | 51Mi | 512Mi | No volume |
| Optional RustFS (`${{ defaults.app_name }}-rustfs`, `enable_s3_storage=false`) | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce at `/data` |
| KubeBlocks PostgreSQL 16.4 (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` |
| `pg-init` / `migrate` Jobs and init containers | 50m | 500m | 12Mi | 128Mi | No volume |

Live cgroup v2 tuning on Sealos (2026-12-23) showed `200m` CPU throttled `anydoc` at `200/210` (`95.24%`), `nginx` at `12/39` (`30.77%`), and `admin` at `3/23` (`13.04%`), while `anydoc` at `1` CPU still throttled `9/37` (`24.32%`). Raising to the table values achieved `1/19` (`5.26%`, `20.11MiB`) on `nginx`, `0/14` (`0.00%`, `3.32MiB`) on `admin`, `0/418` (`0.00%`, `16.51MiB` on RustFS) and `0/98` (`0.00%`, `15.05MiB` on Sealos S3) on `backend`, `1/126` (`0.79%`, `41.71MiB`) on `rustfs`, and `1/34` (`2.94%`, `9.70MiB` idle with `512Mi` parsing headroom) on `anydoc`, with zero OOM kills and zero restarts across all workloads.

## Why Deploy MonkeyAI on Sealos?

- **One-click multi-service stack**: Provision PostgreSQL 16.4 with `pgvector`, schema migrations, AnyDoc, unified Backend, Admin/Client UI, Nginx router, TLS Ingress, and selectable RustFS or Sealos S3 from one template.
- **Kubernetes foundation**: Run every service inside an isolated namespace with non-root security contexts, FQDN service discovery, and full access to Pods, PVCs, Jobs, and logs.
- **Pay-as-you-go resources**: Start from the live-tuned floor for each component and scale individual services only as team usage grows.
- **Persistent storage**: Keep PostgreSQL data, `/app/runtime` signing keys and import scratch files, and RustFS object storage safely across Pod restarts.
- **Public HTTPS access**: Automatic managed TLS terminates HTTPS at Sealos Ingress while preserving `X-Forwarded-Proto` for secure cookies and OAuth callbacks.
- **Canvas operations**: Inspect every workload, database, bucket, ConfigMap, and PVC on one visual graph.
- **Sealos AI dialog**: Check Pod events, migration logs, and resource usage directly through natural-language queries.
- **Resource cards**: Monitor CPU and memory utilization and resize limits vertically without manual YAML editing.

## Deployment Guide

1. Open the [MonkeyAI template](https://sealos.io/products/app-store/monkeyai) and click **Deploy Now**.
2. Fill in `admin_email` (default `admin@baizhi.cloud`) and `admin_password` (minimum 12 characters). Keep `enable_s3_storage` disabled to deploy the bundled RustFS service, or enable it to use a private Sealos `ObjectStorageBucket`. Deployment typically takes 2-3 minutes.
3. Open Sealos Canvas and confirm PostgreSQL (`<app-name>-pg`) is `Running`, Jobs `<app-name>-pg-init` and `<app-name>-migrate` are `Completed`, and workloads `<app-name>`, `<app-name>-admin`, `<app-name>-anydoc`, `<app-name>-backend` (plus `<app-name>-rustfs` when `enable_s3_storage=false`) are all `1/1 Ready`.
4. Open the **MonkeyAI** App card (or `https://<app-host>.<Sealos domain>`) to view the landing page and click **Log in**.

## Login, Member Onboarding, and Access

MonkeyAI protects both the team admin console and personal web workbench behind authenticated accounts:

- **Entry URLs**:
  - Landing page: `https://<app-host>.<Sealos domain>/`
  - Sign-in page: `https://<app-host>.<Sealos domain>/login`
  - Team admin console: `https://<app-host>.<Sealos domain>/admin/` (default landing: `/admin/statistics/overview`)
  - Personal web workbench: `https://<app-host>.<Sealos domain>/client` (authorized automatically through `/client-login`)
- **Initial administrator credentials**: Set during deployment via `admin_email` (default `admin@baizhi.cloud`) and `admin_password` (minimum 12 characters). There is no hardcoded password. The administrator account is created once when the `users` table is empty.
- **First-login steps**:
  1. Open `/login` and sign in with `admin_email` and `admin_password`.
  2. Choose **Team Admin Console** (`/admin/`) to manage models, knowledge bases, skills, experts, MCP connectors, billing, and settings, or **Personal Workbench** (`/client`) and click **Authorize** to open the web client.
  3. Switch interface language anytime from the top-bar language menu (10 languages supported: English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Spanish, French, German, Russian, and Arabic).
- **Adding members and enabling self-registration**:
  - Public self-registration is off by default on `/login`.
  - To invite teammates manually, open **System → Members / Groups → Add member** (supports single or bulk creation by name, email, role, and group).
  - To enable email-code login or auto-registration by domain, configure SMTP under **System → Other → Email settings**, then enable email-code login under **System → Other → Login methods**. Enterprise LDAP directory authentication and OAuth/OIDC providers are configurable on the same settings page.
- **Password recovery**: If you lose the administrator password, run the built-in reset command inside the running backend container (it prints a new 16-character password and revokes previous sessions and OAuth credentials):

```bash
kubectl -n <namespace> exec statefulset/<app-name>-backend -c <app-name>-backend -- /app/monkeyai-server reset
```

## Scaling

This template runs every stateful workload as a single replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). The backend keeps runtime identity and signing keys on a `ReadWriteOnce` volume at `/app/runtime`, bundled RustFS uses a single-drive `ReadWriteOnce` volume at `/data`, and KubeBlocks PostgreSQL runs as a single primary instance. Scale vertically per workload inside Sealos Canvas rather than increasing replica counts.

Adjust CPU and memory on individual resource cards: raise `<app-name>-anydoc` memory above `512Mi` for large Office/PDF batch parsing, raise `<app-name>-backend` CPU/memory when serving many concurrent LLM proxy streams or active client sessions, and raise `<app-name>-pg` capacity as knowledge-base vectors grow. Expand the `1Gi` PVCs for PostgreSQL, `/app/runtime`, or RustFS `/data` from Sealos storage management when utilization climbs. For large object storage growth on a fresh deployment, enable `enable_s3_storage=true` to use a managed Sealos `ObjectStorageBucket`.

## Troubleshooting

### Client Distribution Storage Test Reports an Error in System Settings

- **Symptom**: Clicking **Test saved connection** under **System → Other → Client distribution → Object storage** displays an error stating that non-built-in storage requires `MONKEYAI_CLIENT_DOWNLOAD_ROOT` or a third-party OSS bucket.
- **Fix**: Core app uploads, knowledge-base documents, avatars, and resource packages use `MONKEYAI_S3_*` (already verified by backend `GET /readyz`). The client-distribution storage test applies only to optional self-hosted offline desktop/mobile installer hosting. Keep the update source on **Vendor online source** (the default), or configure a dedicated HTTPS-accessible bucket and `MONKEYAI_CLIENT_DOWNLOAD_ROOT` if you plan to host offline client installers yourself.

### Backend Pod Waits in `wait-for-migrations` or Fails Readiness

- **Symptom**: `<app-name>-backend-0` stays in `Init:0/1` or fails `GET /readyz`.
- **Fix**: Check that `<app-name>-pg` is `Running`, `<app-name>-pg-init` completed with `CREATE EXTENSION IF NOT EXISTS vector;`, and `<app-name>-migrate` finished at migration version `74` with `dirty = false`. If `enable_s3_storage=true`, confirm both `object-storage-key` and `object-storage-key-<service-account>-<app-name>` Secrets exist; if `false`, confirm `<app-name>-rustfs-0` is `1/1 Ready`. Verify `admin_password` is at least 12 characters long (shorter passwords cause `config.Load` to exit on startup).

### Official Support

- [MonkeyAI official documentation](https://work.docs.baizhi.cloud/)
- [MonkeyAI GitHub Issues](https://github.com/chaitin/MonkeyAI/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

MonkeyAI is distributed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](https://github.com/chaitin/MonkeyAI/blob/v26122101/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
