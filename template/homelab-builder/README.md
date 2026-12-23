# Deploy and Host HLBuilder on Sealos

HLBuilder (`homelab-builder`) is an open-source visual homelab infrastructure planner with network topology design, IPAM subnet validation, hardware recommendations, an AI assistant, and an MCP server backed by PostgreSQL. This Sealos template deploys the three pinned upstream services (`frontend`, `backend`, `ipam`) alongside a managed KubeBlocks PostgreSQL `16.4.0` cluster and a database initialization Job behind a single HTTPS Ingress.

![HLBuilder official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/homelab-builder/website-screenshot.webp)

## About Hosting HLBuilder

HLBuilder helps self-hosters plan home laboratories, LAN parties, and game servers before purchasing hardware. Users draw routers, switches, servers, and storage nodes on an interactive canvas, browse a built-in hardware and self-hosted service catalog, validate IP/VLAN addressing through the Go `hlbipam` service, and export actionable plans or connect external LLM clients via MCP.

This template packages the exact pinned `sha-a713097` upstream images (`homelab-builder-frontend`, `homelab-builder-backend`, and `homelab-builder-ipam`) with a KubeBlocks PostgreSQL `16.4.0` cluster (`1Gi` ReadWriteOnce volume on `openebs-backup`) and a one-shot `pg-init` Job that creates the `homelab_builder` database and enables `pgcrypto`. A custom nginx ConfigMap replaces the Compose hostname `http://backend:8080` with the Kubernetes Service FQDN (`http://<app-name>-backend.<namespace>.svc.cluster.local:8080`) for `/api/`, `/api/assistant/`, `/mcp`, `/auth/`, and `/health`.

By default, `GOOGLE_CLIENT_ID` is left empty so HLBuilder starts directly in local workspace mode as **Local Admin** (`local@homelab.local`). Live validation on 2026-12-24 in Sealos namespace `ns-pt2kqczm` confirmed `/health` (`200`), `/auth/config` (`auth_disabled: true`), `/api/services` (`200`, 63 KB seeded catalog), negative `404` responses on `/api/does-not-exist-xyz` and missing assets, browser navigation across **Projects**, **Inventory**, **Hardware Catalog**, **Service Library**, **Settings**, and the **New project** modal, clean logs across all three containers, and zero CFS throttling after tuning all three deployments to `500m` CPU / `128Mi` memory.

## Common Use Cases

- **Visual homelab architecture planning**: Sketch network topologies with routers, switches, Proxmox nodes, NAS units, and storage links before buying gear.
- **IPAM and subnet validation**: Allocate and validate CIDR subnets and VLAN zones using the dedicated `hlbipam` microservice.
- **Service and hardware sizing**: Browse the curated self-hosted service library and hardware catalog to plan power, rack, and capacity budgets.
- **AI-assisted planning and MCP integration**: Connect external LLM tools to `/mcp` using personal access tokens generated inside Settings.
- **LAN party and game server layouts**: Model switch ports, uplinks, and local service topology from a guided planner workflow.

## Dependencies for HLBuilder Hosting

- A Sealos namespace with quota for three single-replica Deployments (`frontend`, `backend`, `ipam`), one KubeBlocks PostgreSQL `16.4.0` cluster, one init Job, one ConfigMap, three ClusterIP Services, and one TLS Ingress.
- The `openebs-backup` StorageClass (or compatible default) for PostgreSQL's `1Gi` ReadWriteOnce volume.
- Outbound HTTPS access only if you configure Google OAuth (`google_client_id`), external LLM API keys inside the in-app assistant, or external integrations.
- A modern desktop browser for the interactive canvas and topology editor.

### Deployment Dependencies

- [HLBuilder official website](https://hlbldr.com) — Product overview, interactive demo, and documentation.
- [HLBuilder GitHub repository](https://github.com/Butterski/homelab-builder) — Source code, Docker Compose setup, issues, and releases.
- [Official docker-compose.yml](https://github.com/Butterski/homelab-builder/blob/main/docker-compose.yml) — Upstream service topology for `postgres`, `hlbipam`, `backend`, and `frontend`.
- [AGPL-3.0 license](https://github.com/Butterski/homelab-builder/blob/main/LICENSE) — Upstream open-source license.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, databases, storage, and networking guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/homelab-builder`)**: Declares metadata, icon, screenshot, README URLs, `tool` and `dev-ops` categories, generated `app_name`, `app_host`, and `jwt_secret`, and optional `google_client_id` input.
- **PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed KubeBlocks `postgresql-16.4.0` single-replica cluster with `ServiceAccount`, `Role`, `RoleBinding`, `50m / 51Mi` requests, `500m / 512Mi` limits, and a `1Gi` ReadWriteOnce PVC on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: One-shot `postgres:16.4-alpine` Job that waits for PostgreSQL readiness, idempotently creates the `homelab_builder` database, and enables the `pgcrypto` extension.
- **Frontend ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/etc/nginx/conf.d/default.conf` (key `vn-etcvn-nginxvn-confvn-dvn-defaultvn-conf`) routing `/api/`, `/api/assistant/` (SSE), `/mcp`, `/auth/`, and `/health` to the backend Service FQDN.
- **IPAM Deployment & Service (`${{ defaults.app_name }}-ipam`)**: Runs `ghcr.io/butterski/homelab-builder-ipam:sha-a713097` on port `8081` with `/health` probes.
- **Backend Deployment & Service (`${{ defaults.app_name }}-backend`)**: Runs `wait-for-pg` initContainer (`postgres:16.4-alpine`) and `ghcr.io/butterski/homelab-builder-backend:sha-a713097` on port `8080`, connects to KubeBlocks PostgreSQL via `secretKeyRef`, calls `IPAM_URL`, and runs GORM AutoMigrate on startup.
- **Frontend Deployment, Service & Root Ingress (`${{ defaults.app_name }}`)**: Runs `ghcr.io/butterski/homelab-builder-frontend:sha-a713097` (nginx on port `80`), exposed through ClusterIP Service port `80` and TLS Ingress `https://<app-host>.<Sealos domain>`.

**Configuration:**

- **Images and tags**: Pinned to `sha-a713097` with SHA-256 digests (`homelab-builder-frontend`, `homelab-builder-backend`, `homelab-builder-ipam`) and `postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` with `imagePullPolicy: IfNotPresent`.
- **Ports and public routes**: Public HTTPS Ingress routes `/` to nginx port `80`; nginx proxies `/api/`, `/api/assistant/`, `/mcp`, `/auth/`, and `/health` to backend port `8080`, which calls private `ipam` on port `8081`. Verified responses: `/health` → `200`, `/auth/config` → `200`, `/api/services` → `200`, `/api/does-not-exist-xyz` → `404`, `/assets/missing-20261224.js` → `404`.
- **Generated defaults & optional input**: `app_name` and `app_host` default to `homelab-builder-${{ random(8) }}`; `jwt_secret` defaults to `${{ random(48) }}`. Optional `google_client_id` (`default: ''`) maps to `GOOGLE_CLIENT_ID`; when empty, `auth_disabled` is `true` and HLBuilder auto-generates its `SECRETS_KEY` in PostgreSQL.
- **Environment & runtime**: `GIN_MODE=release`, `DB_NAME=homelab_builder`, `DB_SSLMODE=disable`, `MCP_ENABLED=true`, `ASSISTANT_ENABLED=true`, `SECRETS_KEY_VERSION=1`, `PUBLIC_APP_URL=https://<app-host>.<Sealos domain>`, and `TZ=UTC`. Backend and IPAM images run as `appuser`.
- **Persistence & health probes**: State lives in KubeBlocks PostgreSQL `1Gi` ReadWriteOnce PVC. Frontend probes `GET /`, backend and IPAM probe `GET /health` (backend includes a 120s startupProbe window).
- **First-boot behavior**: `pg-init` creates `homelab_builder` and enables `pgcrypto`; the backend runs GORM AutoMigrate and seeds the catalog; when `GOOGLE_CLIENT_ID` is empty, opening `/` enters the local workspace immediately as `Local Admin`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | --- |
| Frontend (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | Stateless (ConfigMap mounted) |
| Backend (`${{ defaults.app_name }}-backend`) | 50m | 500m | 12Mi | 128Mi | Stateless (uses PostgreSQL) |
| Backend init (`wait-for-pg`) | 20m | 200m | 25Mi | 256Mi | One-shot init container |
| IPAM (`${{ defaults.app_name }}-ipam`) | 50m | 500m | 12Mi | 128Mi | Stateless |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 20m | 200m | 25Mi | 256Mi | One-shot Job |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live tuning on 2026-12-24 in `ns-pt2kqczm` showed `200m` CPU throttled `frontend` (`7/43`, `16.3%`) and `backend` (`5/33`, `15.2%`), while `ipam` throttled `2/11` at `100m` and `1/5` at `200m`. Raising all three deployments to `500m` CPU / `128Mi` memory (`50m` / `12Mi` requests) delivered `0/12` throttled periods (`14.5MiB` RAM) on `frontend`, `0/32` (`9.3MiB` RAM) on `backend`, and `0/4` (`3.1MiB` RAM) on `ipam`, with zero OOM kills and zero restarts across the 60-second stability window.

## Why Deploy HLBuilder on Sealos?

- **One-click multi-service deployment**: Provision nginx frontend, Go backend, Go IPAM, KubeBlocks PostgreSQL `16.4.0`, init Job, ConfigMap, Services, and TLS Ingress together.
- **Kubernetes foundation**: Inspect Pods, Deployments, Jobs, Services, Ingresses, and PostgreSQL state natively in Canvas or via `kubectl`.
- **Pay-as-you-go resources**: Start from the validated `500m / 128Mi` per-service footprint and scale only what grows.
- **Persistent storage**: All designs, hardware inventories, and settings persist inside KubeBlocks PostgreSQL on a `1Gi` volume.
- **Public HTTPS**: Automatic TLS certificate issuance and renewal via Sealos Ingress with SSE and MCP proxy timeouts configured.
- **Canvas operations**: Monitor topologies, restart services, and edit environment variables such as `GOOGLE_CLIENT_ID` visually.
- **Sealos AI dialog**: Ask the built-in assistant to inspect logs, events, and database readiness.
- **Resource cards**: Resize CPU, memory, and database storage directly in the console.

## Deployment Guide

1. Open the [HLBuilder template](https://sealos.io/products/app-store/homelab-builder) and click **Deploy Now**.
2. Keep or customize `app_name` and `app_host`. Leave `google_client_id` empty for local workspace mode, or paste a Google OAuth Client ID to enforce login on a public instance. Deployment typically completes in 2-3 minutes.
3. Open Canvas and verify the PostgreSQL Cluster is `Running`, `pg-init` succeeded, all three Deployments (`frontend`, `backend`, `ipam`) are `1/1 Ready` with zero restarts, and the Ingress is active.
4. Check status and health from the public URL:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/health"
curl -sS "$BASE/auth/config"
```

5. Open `$BASE/` in your browser to start creating projects in the HLBuilder workspace.
6. Remove the test Instance and any retained PostgreSQL PVC when finished.

## Login and Access

- **Default mode (`google_client_id` empty)**: No login screen is shown. Opening `https://<app-host>.<Sealos domain>/` enters the workspace directly as **Local Admin** (`local@homelab.local`), verified live on 2026-12-24 (`auth_disabled: true`).
- **Google OAuth mode (`google_client_id` set)**: Provide your Google OAuth Client ID in the template input (or update `GOOGLE_CLIENT_ID` on the backend Deployment and restart). For public production deployments, setting `GOOGLE_CLIENT_ID` and an external `SECRETS_KEY` (`openssl rand -base64 32`) is strongly recommended.
- **Password / recovery**: HLBuilder uses Google OAuth or local single-workspace mode rather than local username/password accounts. There is no built-in password recovery flow; rotate `JWT_SECRET` or `GOOGLE_CLIENT_ID` in Canvas to revoke sessions.

## Using HLBuilder

- **Projects & Guided Planner**: Create a homelab, LAN party, or game server design from scratch or via the guided planner.
- **Inventory & Hardware Catalog**: Track hardware you already own alongside catalog components for sizing and budget estimates.
- **Service Library**: Browse self-hosted services and drag them onto your topology canvas.
- **Settings & MCP**: Generate personal access tokens to expose `/mcp` to external AI coding or planning clients.

## Scaling

Keep `frontend`, `backend`, and `ipam` at `1` replica for low-load personal deployments, and keep KubeBlocks PostgreSQL at `1` replica (`1Gi` ReadWriteOnce volume on `openebs-backup`). Because all application state is stored in PostgreSQL, `frontend` and `ipam` are stateless and `backend` can scale horizontally once an external `SECRETS_KEY` and shared database settings are configured.

Adjust CPU and memory per Deployment or on the PostgreSQL Cluster resource card in Canvas. The validated baseline is `500m / 128Mi` (`50m / 12Mi` requests) per app Deployment and `500m / 512Mi` (`50m / 51Mi` requests) for PostgreSQL. Expand PostgreSQL's `1Gi` volume in Canvas if you store large catalogs, chat threads, or shared topologies.

## Troubleshooting

### Backend Waits in `wait-for-pg` or Fails to Connect

**Symptoms:** `backend` stays in `Init:0/1` or restarts during startup.

**Cause and fix:** Confirm the KubeBlocks Cluster `<app-name>-pg` is `Running` and the `<app-name>-pg-init` Job completed (`Completed`). Check `pg-init` logs to confirm `homelab_builder` and the `pgcrypto` extension were created.

### API or Auth Requests Return 502 Bad Gateway

**Symptoms:** The landing page loads while `/api/services`, `/auth/config`, or `/health` returns `502`.

**Cause and fix:** Confirm the frontend ConfigMap `vn-etcvn-nginxvn-confvn-dvn-defaultvn-conf` is mounted at `/etc/nginx/conf.d/default.conf` and points to `<app-name>-backend.<namespace>.svc.cluster.local:8080`, and that the backend Pod is `1/1 Ready`.

### Warning About Missing `SECRETS_KEY` in Backend Logs

**Symptoms:** Startup logs mention `SECRETS_KEY is not set, so provider keys and integration tokens are encrypted with a key kept in this database`.

**Cause and fix:** This is expected in default self-hosted mode. To keep the encryption master key outside PostgreSQL, generate a base64 32-byte key (`openssl rand -base64 32`) and set `SECRETS_KEY` on the backend Deployment in Canvas.

For upstream help, visit the [HLBuilder GitHub repository](https://github.com/Butterski/homelab-builder) or [issues](https://github.com/Butterski/homelab-builder/issues). For platform help, see [Sealos documentation](https://sealos.io/docs).

## License

HLBuilder is licensed under [AGPL-3.0](https://github.com/Butterski/homelab-builder/blob/main/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
