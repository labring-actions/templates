# Deploy and Host DispatchSEO on Sealos

DispatchSEO is an open-source, self-hosted SEO workspace combining Google Search Console tracking, keyword research, backlink playbooks, content scheduling, built-in docs, and MCP integration. This Sealos template deploys DispatchSEO (`3926fea583125148786e5f0df4cbe95847fe0dc5`) with PostgREST `v12.2.12`, a BusyBox `crond` scheduler (`alpine:3.21`), an embedded SQL migration ConfigMap (`setup.sql`), and a managed KubeBlocks PostgreSQL `16.4.0` database.

![DispatchSEO official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dispatchseo/website-screenshot.webp)

## About Hosting DispatchSEO

DispatchSEO runs a Next.js 16 dashboard and API server backed by PostgREST and PostgreSQL. This template reproduces the core self-hosted stack without relying on external migration downloads:

- **Idempotent SQL migration (`${{ defaults.app_name }}-pg-init`)**: Embeds upstream `supabase/migrations/setup.sql` (pinned at commit `3926fea583125148786e5f0df4cbe95847fe0dc5`, verified compatible with PostgreSQL `16.4.0`) inside a ConfigMap (`${{ defaults.app_name }}-sql`), creates the `dispatchseo` database, applies all 45 tables and 25 functions, and notifies PostgREST to reload its schema cache.
- **PostgREST (`${{ defaults.app_name }}-postgrest`)**: Runs `postgrest/postgrest:v12.2.12` on internal port `3000` after a `wait-for-schema` init container confirms the `projects` table exists.
- **Scheduler (`${{ defaults.app_name }}-cron`)**: Runs BusyBox `crond` (`alpine:3.21`) loaded from `${{ defaults.app_name }}-cron` ConfigMap to trigger `daily-ranks`, `hourly-gsc`, `serp-collect`, `seo-dispatch`, `jobs`, and `autopilot` against `http://${{ defaults.app_name }}:80` using the auto-generated `CRON_SECRET`.
- **Telemetry and auth**: Disables anonymous telemetry (`DISPATCHSEO_TELEMETRY=off`) and protects the dashboard with the required `dashboard_password` input (so the instance boots ready behind `/login` without exposing an unauthenticated `/setup` claim route).

The optional upstream `dispatchseo-builder` image (~900 MB, headless Claude/Codex agent runner) is omitted by default to keep resource usage lean. Connect your own coding agent or external workflow when needed.

## Common Use Cases

- **SEO onboarding and site management**: Add websites via the 7-step onboarding wizard (`/onboarding`) and configure publishing targets (GitHub repo or WordPress) and Search Console credentials.
- **Automated rank and GSC syncs**: Let the bundled `cron` container fire scheduled jobs (`/api/cron/*`) authenticated with `CRON_SECRET`.
- **Offline documentation and settings**: Browse full self-hosting guides directly inside the running instance at `/docs`.
- **AI/MCP integration**: Connect compatible MCP clients using an API key configured in the dashboard.

## Dependencies for DispatchSEO Hosting

### Deployment Dependencies

- [DispatchSEO official website](https://dispatchseo.com)
- [DispatchSEO documentation](https://dispatchseo.com/docs)
- [DispatchSEO GitHub repository](https://github.com/NeoZi12/dispatchseo)
- [DispatchSEO self-hosting guide](https://github.com/NeoZi12/dispatchseo/blob/main/docs/SELF_HOSTING.md)
- [DispatchSEO Docker Compose reference](https://github.com/NeoZi12/dispatchseo/blob/main/docker-compose.yml)

## Implementation Details

**Architecture Components:**

- **App Deployment (`${{ defaults.app_name }}`)**: Single-replica Next.js 16 standalone server on container port `3000`, probing `GET /api/health`.
- **PostgREST Deployment (`${{ defaults.app_name }}-postgrest`)**: Single-replica `postgrest/postgrest:v12.2.12` on internal port `3000` with `wait-for-schema` init container and internal `ClusterIP` Service (`${{ defaults.app_name }}-postgrest`).
- **Cron Deployment (`${{ defaults.app_name }}-cron`)**: Single-replica BusyBox `crond` (`alpine:3.21`) mounting crontab and scripts from `${{ defaults.app_name }}-cron`.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with KubeBlocks-managed pod RBAC and `1Gi` `ReadWriteOnce` storage on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to create `dispatchseo` and apply the embedded `setup.sql` from ConfigMap `${{ defaults.app_name }}-sql`.
- **ConfigMaps**: `${{ defaults.app_name }}-sql` (pinned `setup.sql`, ~176 KB) and `${{ defaults.app_name }}-cron` (`crontab`, `hit.sh`, `entrypoint.sh`).
- **Service and Ingress (`${{ defaults.app_name }}`)**: `ClusterIP` port `80` -> `3000`, HTTPS Ingress with automatic TLS, `32m` body limit, and `300s` timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/neozi12/dispatchseo:3926fea583125148786e5f0df4cbe95847fe0dc5@sha256:f6e614c7845d00433f73352c04fb66d2b3ac7acd00fb906b57490de03b889201` (~115 MB compressed), `docker.io/postgrest/postgrest:v12.2.12@sha256:5f4ce744539bbba786b4e24dbbd95bdb2a956dcf568c5374995a0ff4a68f5bd2`, `docker.io/library/alpine:3.21@sha256:bc21487101ae47172509130ee1092cc273a831968d64b617776d1f69c81e42ab`, and `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Inputs**: Required `dashboard_password` unlocks the dashboard login screen (`/login`).
- **Generated Secrets**: `cron_secret` (`${{ random(48) }}`) authenticates internal cron calls between `cron` and `app`.
- **Database Wiring**: `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`, composing `PGRST_DB_URI` for PostgREST. `app` connects via `POSTGREST_URL=http://${{ defaults.app_name }}-postgrest:3000`.
- **Health Probes**: `app` probes `GET /api/health` (returns `200 {"ok":true}` when PostgREST + `projects` table are reachable); `postgrest` uses `tcpSocket: 3000`.
- **Persistence**: PostgreSQL `data` (`1Gi` `ReadWriteOnce`, 45 tables, 25 functions initialized).

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| DispatchSEO (`${{ defaults.app_name }}`) | 200m | 2 | 51Mi | 512Mi | None |
| PostgREST (`${{ defaults.app_name }}-postgrest`) | 50m | 500m | 12Mi | 128Mi | None |
| Cron (`${{ defaults.app_name }}-cron`) | 50m | 500m | 12Mi | 128Mi | None |
| Init container (`wait-for-schema`) | 50m | 500m | 12Mi | 128Mi | None |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23): initial `500m / 256Mi` on the Next.js app hit `254.4MiB` memory and `80/203` (`39.4%`, `11.49s`) CFS throttling. At `1 CPU / 512Mi`, SSR peaked at `341.6MiB` with `48/164` (`29.3%`, `6.90s`) throttling. Final `2 CPU / 512Mi` (`200m / 51Mi` requests) recorded `0/40` throttled periods (`0ms`), `229.8MiB` idle memory, zero OOM kills, and zero restarts. The `cron` container used `0.9MiB` memory with `0/3` throttling.

## Why Deploy DispatchSEO on Sealos?

- **One-click multi-component stack**: Provision Next.js app, PostgREST, BusyBox cron, embedded SQL init Job, KubeBlocks PostgreSQL `16.4.0`, HTTPS Ingress, and App card together.
- **Offline schema bootstrap**: Embeds `setup.sql` directly in a ConfigMap so initialization works reliably without external raw-file downloads.
- **Telemetry off by default**: Sets `DISPATCHSEO_TELEMETRY=off` and enforces `DASHBOARD_PASSWORD` from initial boot.
- **Pay-as-you-go resources**: Lean baseline without bundling the optional 900 MB coding-agent builder container.
- **Persistent storage**: All SEO projects, settings, and historical metrics reside in PostgreSQL `1Gi` `ReadWriteOnce` storage.
- **Automatic HTTPS**: Serves the dashboard, `/docs`, and MCP endpoints over managed TLS certificates.
- **Canvas operations**: Manage optional credentials (Search Console, DataForSEO, GitHub token, coding-agent tokens), restarts, and limits in Sealos Canvas.
- **Sealos AI dialog**: Inspect cron logs, PostgREST schema cache reloads, and PostgreSQL state directly from the assistant.

## Deployment Guide

1. Open the [DispatchSEO template](https://sealos.io/products/app-store/dispatchseo) and click **Deploy Now**.
2. Enter a strong `dashboard_password` (required). Image pull, PostgreSQL startup, embedded `setup.sql` migration, PostgREST cache load, and app startup typically complete in 2-3 minutes.
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}-pg` is `Running` and `app`, `postgrest`, and `cron` Deployments are each `1/1 Ready`.
4. Open the **DispatchSEO** App card (or visit `https://<app-host>.<Sealos domain>`) to reach the login screen.

## First-Time Login and Onboarding

- **Entry URL**: `https://<app-host>.<Sealos domain>` (redirects `HTTP 307` to `/login`).
- **Credential source**: Password-only login using the exact `dashboard_password` provided at deployment (no default password or separate username).
- **First-login steps**:
  1. Open the public URL to land on `/login`.
  2. Enter `dashboard_password` and click **Enter**.
  3. Complete the 7-step site onboarding wizard at `/onboarding` (site name, domain, publishing target). Use `/docs` for built-in setup guides and `/settings` to update site preferences.
- **Password change**: Update `DASHBOARD_PASSWORD` on the `dispatchseo` Deployment environment variables in Sealos Canvas and restart the Pod.
- **Expected unauthenticated responses**: `GET /` returns `HTTP 307` to `/login`; `GET /api/health` returns `HTTP 200 {"ok":true}`; `GET /api/cron/jobs` without `Authorization: Bearer <CRON_SECRET>` returns `HTTP 401`.

## Scaling

Keep **PostgreSQL** and **Cron** at **1 replica** so scheduled jobs fire once per interval. PostgREST and the Next.js app are stateless and read from PostgreSQL, so you can raise their CPU/memory limits in Sealos Canvas (or scale PostgREST if API concurrency grows). If tracked keyword history outgrows `1Gi`, expand the PostgreSQL `data` PVC from Sealos storage management without data loss.

## Troubleshooting

### `GET /api/health` returns `503` during cold start

- **Symptom**: Startup probe temporarily logs `[health] database probe failed: TypeError: fetch failed`.
- **Fix**: `app` starts concurrently with `pg-init` and `postgrest`. Once `pg-init` finishes applying `setup.sql` and PostgREST loads its 45 relations, `/api/health` switches to `HTTP 200 {"ok":true}` automatically.

### Dashboard times out or slows under `256Mi` memory

- **Symptom**: Next.js 16 SSR reaches `254MiB+` and stalls under `500m / 256Mi`.
- **Fix**: Keep the tuned `2 CPU / 512Mi` (`200m / 51Mi` requests) allocation set by this template.

### Official Support

- [DispatchSEO documentation](https://dispatchseo.com/docs)
- [DispatchSEO GitHub Issues](https://github.com/NeoZi12/dispatchseo/issues)

## License

DispatchSEO is distributed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](https://github.com/NeoZi12/dispatchseo/blob/main/LICENSE).
