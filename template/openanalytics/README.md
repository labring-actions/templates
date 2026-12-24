# Deploy and Host Open Analytics on Sealos

Open Analytics is a simple, privacy-friendly, open-source web analytics platform built on ClickHouse, PostgreSQL, Redis, a lightweight tracker (`oa.js`), and a real-time SSE dashboard. This Sealos template deploys the digest-pinned `v0.8.0` stack with managed KubeBlocks PostgreSQL `16.4.0` and Redis `7.2.7`, a single-replica ClickHouse StatefulSet, idempotent Ed25519 key generation, GeoIP enrichment, automatic database migrations, four public HTTPS routes, and an optional Sealos Object Storage toggle for import/export workflows.

![Open Analytics official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openanalytics/website-screenshot.webp)

## About Hosting Open Analytics

The deployment provisions one KubeBlocks `postgresql-16.4.0` Cluster (with a `pg-init` Job creating database `openanalytics`), one KubeBlocks `redis-7.2.7` replication Cluster (`maxmemory-policy: noeviction`, `appendonly: yes`, splitting durable event queue on DB `/0` and ephemeral realtime cache on DB `/1`), one ClickHouse StatefulSet (`ghcr.io/openlabs-so/openanalytics/clickhouse:v0.8.0`), and one main StatefulSet running three initContainers (`keygen`, `geoip`, `migrate`) followed by six isolated runtime containers (`web`, `gateway`, `api`, `collector`, `realtime`, and `worker`). Keeping all six application containers in one Pod prevents `ReadWriteOnce` multi-attach conflicts on `/oa-keys` and `/geoip` while maintaining strict per-container `env` and `subPath` secret boundaries matching upstream `FORBIDDEN_KEYS` rules.

One single ClusterIP Service (`${{ defaults.app_name }}`) and one multi-host HTTPS Ingress expose the four upstream origins (`web`, `-api`, `-c`, and `-rt`). At container startup, the `web` container rewrites its baked `.invalid` bundle placeholders (84 files verified live) to match your assigned Sealos hostnames, and a ConfigMap launcher script resolves the KubeBlocks Redis Cluster DNS name to its RFC1918 IP so upstream's private-host guard accepts plaintext in-cluster Redis connections. Optional `enable_s3_storage` (`false` by default) provisions a private Sealos `ObjectStorageBucket` and passes S3 credentials solely to `api` and `worker`.

Live Sealos validation verified all four public endpoints returning HTTP `200`, `oa.js` (`24,923` bytes), first-admin account claim on `/login`, locked duplicate registration (HTTP `400`), unauthenticated API rejection on `/v1/sites` (HTTP `401`), onboarding site creation (`Sealos QA` / `example.com`) with tracking snippet targeting the collector origin, clean `worker` outbox drain logs, and full persistence of the account, session, and site across a Pod replacement.

## Common Use Cases

- **Privacy-friendly website analytics**: Track pageviews, visitors, bounce rate, and session duration without cookie banners using the `24.9 KB` `oa.js` script.
- **Self-hosted Google Analytics alternative**: Keep raw event storage inside your own ClickHouse and PostgreSQL instances on Kubernetes.
- **Real-time traffic monitoring**: Stream live visitor counts over the dedicated `-rt` SSE endpoint backed by Redis DB `/1`.
- **Optional import and export archives**: Enable `enable_s3_storage` to attach a private Sealos object storage bucket to `api` and `worker`.

## Dependencies for Open Analytics Hosting

- A Sealos workspace with capacity for KubeBlocks PostgreSQL `16.4.0`, KubeBlocks Redis `7.2.7` (with Sentinel), ClickHouse (`1` CPU / `1024Mi` limit), and the main six-container StatefulSet (`6` CPU / `2048Mi` combined runtime limits), plus five `1Gi` `openebs-backup` ReadWriteOnce volumes.
- Outbound HTTPS connectivity on first boot for the `geoip` initContainer to fetch DB-IP City Lite (`dbip-city-lite.mmdb`, CC BY 4.0) from `download.db-ip.com`.
- Optional SMTP configuration under **Account → Deployment** (or `SMTP_*` environment variables on `worker`) to enable email invitations and magic-link delivery.

### Deployment Dependencies

- [Open Analytics official website](https://getopen.so) - Product overview and feature summary.
- [Open Analytics GitHub repository](https://github.com/OpenLabs-so/openanalytics) - Source code, releases, and container images.
- [Open Analytics self-hosting guide](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/SELF-HOSTING.md) - Multi-origin architecture, first-account claim rules, and security boundaries.
- [Open Analytics Coolify Compose reference](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/infra/selfhost/docker-compose.coolify.yml) - Zero-build `v0.8.0` container configuration and env separation.

## Implementation Details

### Architecture Components

- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` Cluster with ServiceAccount/Role/RoleBinding and `1Gi` `openebs-backup` storage for control-plane metadata, auth sessions, sites, and API keys.
- **PostgreSQL Init Job (`${{ defaults.app_name }}-pg-init`)**: Runs `public.ecr.aws/docker/library/postgres:16.4-alpine` to wait for KubeBlocks PG and idempotently create database `openanalytics`.
- **KubeBlocks Redis (`${{ defaults.app_name }}-redis`)**: Managed `redis-7.2.7` replication Cluster (`redis` + `redis-sentinel`, verified `maxmemory-policy: noeviction`, `appendonly: yes`) isolating durable queue traffic on DB `/0` and ephemeral cache/presence on DB `/1`.
- **ClickHouse StatefulSet & Service (`${{ defaults.app_name }}-clickhouse`)**: Runs `ghcr.io/openlabs-so/openanalytics/clickhouse:v0.8.0` with four least-privilege roles (`oa_ingest`, `oa_read`, `oa_maintenance`, `oa_migration`), HTTP `8123`, TCP `9000`, and `1Gi` `/var/lib/clickhouse`.
- **Start Script ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/oa/start.sh` (`vn-optvn-oavn-startvn-sh`) to resolve KubeBlocks Redis DNS to its RFC1918 IP and build `REALTIME_CACHE_REDIS_URL` (`/1`) and optional `EVENT_STREAM_REDIS_URL` (`/0`).
- **Main StatefulSet (`${{ defaults.app_name }}`)**: Runs `keygen`, `geoip`, and `migrate` initContainers before launching `web` (`:3000`, named `${{ defaults.app_name }}`), `gateway` (`127.0.0.1:8081`), `api` (`:8082`), `collector` (`:8083`), `realtime` (`:8084`), and `worker` (`:8085`). Persistent `1Gi` claims hold `/oa-keys` (Ed25519 pairs and credential keyring) and `/geoip` (`dbip-city-lite.mmdb`).
- **Service & Multi-host Ingress (`${{ defaults.app_name }}`)**: ClusterIP Service exposing ports `3000`, `8082`, `8083`, and `8084`, paired with one TLS Ingress routing `${{ defaults.app_host }}`, `${{ defaults.app_host }}-api`, `${{ defaults.app_host }}-c`, and `${{ defaults.app_host }}-rt` under `${{ SEALOS_CLOUD_DOMAIN }}`.
- **Conditional Object Storage (`enable_s3_storage`)**: When `'true'`, provisions private `ObjectStorageBucket` `${{ defaults.app_name }}` and injects S3 vars into `api` and `worker` only. When `'false'`, creates `${{ defaults.app_name }}-storage-mode` (`storage_mode: disabled`) and leaves import/export unmounted.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Images (`v0.8.0` digest-pinned)**: `web`, `api`, `collector`, `worker`, `query-gateway`, `realtime`, `migrate`, `clickhouse`, and `valkey` images come from `ghcr.io/openlabs-so/openanalytics/*:v0.8.0`; init helpers use `public.ecr.aws/docker/library/alpine:3.21` and `postgres:16.4-alpine`.
- **Generated secrets**: `defaults` generate random passwords for all four ClickHouse roles (`ch_ingest_pw`, `ch_read_pw`, `ch_maint_pw`, `ch_migrate_pw`) plus `auth_secret`, `trial_identity_secret`, `credential_source_secret`, and `anon_identity_secret`. Ed25519 signing pairs and the 32-byte base64 credential keyring are generated idempotently inside `/oa-keys`.
- **Public URL wiring**: `web` receives `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_REALTIME_URL`, and `NEXT_PUBLIC_COLLECTOR_URL`; `api` receives matching `AUTH_BASE_URL`, `APP_BASE_URL`, `COLLECTOR_BASE_URL`, and `AUTH_TRUSTED_ORIGINS`. `AUTH_PASSWORD_SIGNIN` is set to `enabled` for self-hosted first-account claim.
- **Strict secret separation**: `collector`, `gateway`, and `realtime` omit ClickHouse write credentials, `OA_CREDENTIAL_KEYRING_FILE`, and S3 secrets; `worker` omits `CLICKHOUSE_MIGRATION_PASSWORD` and private signing keys.
- **Redis private-host adaptation**: `/opt/oa/start.sh` resolves `OA_REDIS_HOST` via Node DNS lookup to an RFC1918 IP so upstream's plaintext-wire guard allows in-cluster KubeBlocks Redis connections.
- **Optional S3 toggle (`enable_s3_storage`)**: Boolean input defaulting to `'false'`; when `'true'`, injects `S3_*` and `OBJECT_STORAGE_*` into `api` and `worker` while setting `OA_OBJECT_STORAGE_MODE=disabled` on `'false'`.
- **Health probes**: `web` probes HTTP `/login:3000`; `api`, `collector`, and `realtime` probe HTTP `/health` on `8082`/`8083`/`8084`; `gateway` and `worker` use `exec` Node `fetch` against `127.0.0.1:8081/health` and `127.0.0.1:8085/health`; ClickHouse uses `clickhouse-client --query "SELECT 1"`.
- **Runtime security**: Main Pod runs with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `automountServiceAccountToken: false`, `enableServiceLinks: false`, and `terminationGracePeriodSeconds: 30`.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| Web (`${{ defaults.app_name }}`) | `100m` | `1` | `25Mi` | `256Mi` | Stateless |
| Query Gateway (`gateway`) | `100m` | `1` | `25Mi` | `256Mi` | `/keys` (`subPath: gateway`, ro) |
| Control API (`api`) | `100m` | `1` | `25Mi` | `256Mi` | `/oa-keys` (ro), `/keys`, `/keyring` |
| Collector (`collector`) | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/geoip` (`openebs-backup`, ro) |
| Realtime SSE (`realtime`) | `100m` | `1` | `25Mi` | `256Mi` | `/keys` (`subPath: realtime`, ro) |
| Worker (`worker`) | `100m` | `1` | `51Mi` | `512Mi` | `/keyring` (`subPath: keyring`, ro) |
| Init (`keygen` / `geoip` / `migrate`) | `50m` | `500m` | `25Mi` / `25Mi` / `51Mi` | `256Mi` / `256Mi` / `512Mi` | `1Gi` `/oa-keys`, `1Gi` `/geoip` |
| ClickHouse (`${{ defaults.app_name }}-clickhouse`) | `100m` | `1` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/clickhouse` (`openebs-backup`) |
| KubeBlocks PG (`${{ defaults.app_name }}-pg`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` `openebs-backup` |
| PG Init Job (`${{ defaults.app_name }}-pg-init`) | `50m` | `500m` | `12Mi` | `128Mi` | Stateless |
| KubeBlocks Redis (`redis` + `redis-sentinel`) | `50m` each | `500m` each | `51Mi` each | `512Mi` each | `1Gi` each (`openebs-backup`) |

Live Sealos validation measured memory usage on `openanalytics-dctpfbyy` at `83.6MiB` (`web`), `65.4MiB` (`gateway`), `77.2MiB` (`api`), `161.3MiB` (`collector` with GeoIP), `70.0MiB` (`realtime`), `96.6MiB` (`worker`), and `468.5MiB` (`clickhouse`, `108/3291` = `3.28%` throttled at `1` CPU); because initial `500m` limits caused `48-83%` cold-start throttling on the six Node containers (and `50%` steady-state delta on `gateway`), the final template sizes each Node container to `1` CPU (`100m` request) with right-sized memory limits above.

## Why Deploy Open Analytics on Sealos?

- **One-click deployment**: Provisions managed PostgreSQL, Redis, ClickHouse, Ed25519 key generation, GeoIP download, migrations, and four HTTPS origins from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Uses KubeBlocks for relational and queue/cache durability while preserving upstream least-privilege role separation across containers.
- **Pay-as-you-go resources**: Requests modest baseline CPU and memory while scaling individual workloads cleanly inside Sealos Canvas.
- **Persistent storage**: Retains PostgreSQL metadata, ClickHouse analytics tables, Ed25519 keys, credential keyring, and GeoIP database across Pod restarts.

## Deployment Guide

1. Open the [Open Analytics template](https://sealos.io/products/app-store/openanalytics) and click **Deploy Now**.
2. Leave `enable_s3_storage` set to `false` for core analytics, or toggle it `true` if you need S3-backed data import/export. All passwords and secrets are generated automatically.
3. A typical deployment completes in 2-3 minutes once the container images finish pulling and `keygen`, `geoip`, and `migrate` exit `0`. Confirm KubeBlocks PG, Redis, ClickHouse, and the main StatefulSet are all `Running` (`1/1` ready).
4. Open the generated HTTPS App URL immediately; on first boot it redirects to `/login` showing **Create the first account**.
5. Enter your email address and a password (12+ characters), then click **Create account** to claim ownership of the deployment.
6. Complete the 4-step onboarding wizard (project name and domain, timezone, copy the `oa.js` snippet targeting `-c.<Sealos domain>`, and click **I'll do this later** or send a first pageview) to open the dashboard.

## Login and Access

Open Analytics offers a one-time first-account claim screen at `https://<app_host>.<Sealos domain>/login` with no preseeded password. Claim it immediately after deployment: once the first user is created, duplicate sign-up attempts are rejected (live check returned HTTP `400`), and unauthenticated requests to `/v1/sites` return HTTP `401`.

1. Open `https://<app_host>.<Sealos domain>/` (redirects to `/login`).
2. Fill **Email address** and **Password** (12+ characters) and click **Create account**.
3. Sign in subsequently with that email and password (`AUTH_PASSWORD_SIGNIN=enabled`).
4. Configure optional SMTP under **Account → Deployment** for password-reset emails, magic links, and team invitations.

## Using Open Analytics

### Tracker Snippet and Live Dashboard

During onboarding step 3 (or inside site settings), switch to **Snippet** to copy the `<script>` tag pointing at `https://<app_host>-c.<Sealos domain>/oa.js` with `data-collector="https://<app_host>-c.<Sealos domain>"`. Paste it into the `<head>` of your tracked site; the dashboard updates live metrics across Overview, Top pages, Sources, and Geography.

## Storage and Persistence

Persistent state spans five `1Gi` `openebs-backup` volumes: KubeBlocks PG (`openanalytics` control-plane DB), KubeBlocks Redis + Sentinel (`noeviction` + `appendonly yes`), ClickHouse (`/var/lib/clickhouse`), `/oa-keys` (Ed25519 signing pairs and `credential-keyring.json`), and `/geoip` (`dbip-city-lite.mmdb`). Live Pod replacement confirmed `/dashboard/sealos-qa`, the authenticated session, and all four public endpoints returned HTTP `200` intact.

## Scaling

This template pins the main StatefulSet, ClickHouse, and KubeBlocks PG/Redis primary replicas to `1` (`minReplicas: 1`, `maxReplicas: 1`) because `/oa-keys`, `/geoip`, and ClickHouse use `ReadWriteOnce` volumes.

To handle higher event ingestion volume:

- Scale ClickHouse memory/CPU and disk beyond `1024Mi` / `1Gi` in Sealos Canvas first, then scale `collector` and `worker` CPU/memory along the Sealos resource ladder.
- Monitor KubeBlocks Redis memory (`worker_valkey_memory_ratio` logs every few seconds); expand Redis memory if event bursts grow because `noeviction` rejects writes instead of dropping events.
- Upgrade KubeBlocks PostgreSQL resources or enable HA replicas from Sealos Database management when control-plane concurrency rises.

## Troubleshooting

### `geoip` initContainer fails downloading `dbip-city-lite.mmdb`

On first boot, `geoip` downloads DB-IP City Lite from `download.db-ip.com` with `--retry 2 --max-time 180`. If outbound access times out or blocks that host, retry Pod startup once connectivity recovers or pre-populate `/geoip/dbip-city-lite.mmdb` on the PVC.

### Backend container exits complaining about Redis host or `FORBIDDEN_KEYS`

Verify the ConfigMap `${{ defaults.app_name }}` (`vn-optvn-oavn-startvn-sh`) is mounted at `/opt/oa/start.sh` and `OA_REDIS_HOST` matches the KubeBlocks Redis Service FQDN so `/opt/oa/start.sh` resolves an RFC1918 IP. Never add `CLICKHOUSE_*` or `OBJECT_STORAGE_*` keys to `collector`, `gateway`, or `realtime`, and never set optional env vars to empty strings.

### Getting Help

- [Open Analytics Documentation & Self-hosting Guide](https://github.com/OpenLabs-so/openanalytics/blob/v0.8.0/SELF-HOSTING.md)
- [Open Analytics GitHub Issues](https://github.com/OpenLabs-so/openanalytics/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

Open Analytics is released under the [AGPL-3.0 License](https://github.com/OpenLabs-so/openanalytics/blob/main/LICENSE). IP Geolocation data is provided by DB-IP (`https://db-ip.com`, CC BY 4.0).
