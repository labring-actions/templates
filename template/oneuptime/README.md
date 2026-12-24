# Deploy and Host OneUptime on Sealos

OneUptime is an all-in-one open-source observability platform combining uptime monitoring, status pages, incident management, on-call scheduling, logs, metrics, and distributed traces. This Sealos template deploys the digest-pinned Community Edition release stack (`app`, `nginx`, `probe-1`, `global-runner`), managed KubeBlocks PostgreSQL `16.4.0` and Redis `7.2.7`, a single-replica ClickHouse `26.7.38.18` StatefulSet, automatic database migrations, and a public HTTPS endpoint with an auto-bootstrapped master admin account.

![OneUptime official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/oneuptime/website-screenshot.webp)

## About Hosting OneUptime

This deployment provisions a KubeBlocks `postgresql-16.4.0` Cluster (initialized by a `pg-init` Job creating database `oneuptimedb`), a KubeBlocks `redis-7.2.7` replication Cluster (`redis` + `redis-sentinel`), a single-replica ClickHouse `26.7.38.18` StatefulSet (`oneuptime` database with embedded ClickHouse Keeper), and a four-container main StatefulSet (`nginx`, `app`, `probe-1`, and `global-runner`) sharing three `1Gi` `openebs-backup` ReadWriteOnce volumes (`/run/oneuptime-secrets`, `/run/oneuptime-agent-secrets`, and `/var/lib/oneuptime/telemetry-wal`). Co-locating all four application containers in one Pod prevents `ReadWriteOnce` multi-attach conflicts and keeps internal calls on `127.0.0.1` while exposing only the Nginx gateway (`7849`) through the ClusterIP Service and HTTPS Ingress.

On first boot, `init-secrets` generates secret files into the shared PVCs, `app` runs `1,389` PostgreSQL schema migrations and `254` ClickHouse data migrations, seeds the initial master admin account from `ONEUPTIME_FIRST_ADMIN_EMAIL` / `ONEUPTIME_FIRST_ADMIN_NAME` / `ONEUPTIME_FIRST_ADMIN_PASSWORD`, and seeds the bundled global Runner row (`00000000-0000-0000-0000-000000000002`). Both `probe-1` and `global-runner` auto-register once `app` becomes ready and report HTTP `200` on their respective `/status/ready` endpoints.

Optional Playwright `browser-runner` and `NET_RAW` packet-capture capabilities are omitted to fit unprivileged Kubernetes runtimes without elevated Linux capabilities. `APP_PORT` and `PORT` are both explicitly set to `'3002'` so the Node.js `app` container binds predictably for Nginx and `global-runner`, and `GLOBAL_RUNNER_KEY` is passed as an environment variable because `SeedBundledGlobalRunner` reads `process.env.GLOBAL_RUNNER_KEY` directly rather than a `*_FILE` path.

## Common Use Cases

- **Website and API uptime monitoring**: Run continuous synthetic HTTP, TCP, and status checks through the bundled `probe-1` global probe.
- **Public status pages and incident response**: Publish service health dashboards, coordinate incident timelines, and manage on-call rotations in one workspace.
- **OpenTelemetry logs, metrics, and traces**: Ingest and query observability telemetry backed by the bundled ClickHouse `26.7.38.18` instance.
- **Self-hosted runbook automation**: Execute sandboxed JavaScript runbook steps through the bundled `global-runner` (`runnerId=00000000-0000-0000-0000-000000000002`).

## Dependencies for OneUptime Hosting

- A Sealos workspace with capacity for KubeBlocks PostgreSQL `16.4.0`, KubeBlocks Redis `7.2.7` (with Sentinel), ClickHouse `26.7.38.18` (`1` CPU / `1024Mi` limit), and the four-container main StatefulSet (`7` CPU / `1664Mi` combined runtime limits), plus seven `1Gi` `openebs-backup` ReadWriteOnce volumes across databases, ClickHouse, and the main Pod.
- Optional SMTP configuration under **Admin Dashboard → Settings → Emails** (`/admin/settings/smtp`) to send invitations, password-reset links, and incident alert emails.

### Deployment Dependencies

- [OneUptime official website](https://oneuptime.com) - Product overview and platform capabilities.
- [OneUptime GitHub repository](https://github.com/OneUptime/oneuptime) - Source code, releases, and container images.
- [OneUptime documentation](https://oneuptime.com/docs) - Self-hosting reference, monitors, status pages, and telemetry setup guides.
- [OneUptime quickstart Compose reference](https://github.com/OneUptime/oneuptime/blob/master/compose.quickstart.yml) - Upstream single-host topology and environment variable reference.

## Implementation Details

### Architecture Components

- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` Cluster with ServiceAccount/Role/RoleBinding and `1Gi` `openebs-backup` volume storing users, projects, monitors, incidents, and status page definitions.
- **PostgreSQL Init Job (`${{ defaults.app_name }}-pg-init`)**: Runs `public.ecr.aws/docker/library/postgres:16.4-alpine` to wait for KubeBlocks PG and idempotently create database `oneuptimedb`.
- **KubeBlocks Redis (`${{ defaults.app_name }}-redis`)**: Managed `redis-7.2.7` replication Cluster (`redis` + `redis-sentinel`, `1Gi` each) backing BullMQ queues, locks, and caching.
- **ClickHouse ConfigMap, StatefulSet & Service (`${{ defaults.app_name }}-clickhouse`)**: Runs `clickhouse/clickhouse-server:26.7.38.18` with embedded ClickHouse Keeper (`9181`/`9182`), 6-hour system log TTL rules, memory caps (`768MiB` server limit), HTTP `8123`, TCP `9000`, and `1Gi` `/var/lib/clickhouse`.
- **Ingress Script ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/ou/ingress-start.sh` (`vn-optvn-ouvn-ingressvn-startvn-sh`) to load secret files and export required default `NGINX_*`, `HOME_PORT`, `INGEST_PORT`, and `SERVER_*` variables before launching Nginx.
- **Main StatefulSet (`${{ defaults.app_name }}`)**: Runs `init-secrets` (`public.ecr.aws/docker/library/alpine:3.22`) followed by four runtime containers: Nginx gateway (`${{ defaults.app_name }}`, `:7849` HTTP and `:7851` status), `app` (`:3002`), `probe-1` (`:3874`), and `global-runner` (`:3877`). Persistent `1Gi` volumes mount `/run/oneuptime-secrets`, `/run/oneuptime-agent-secrets`, and `/var/lib/oneuptime/telemetry-wal`.
- **Service & Ingress (`${{ defaults.app_name }}`)**: ClusterIP Service port `80` -> `7849` paired with a TLS Ingress (`proxy-body-size: 32m`, `300s` read/send timeouts, `64k` proxy buffers) for `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Images (digest-pinned)**: `ghcr.io/oneuptime/nginx:release`, `ghcr.io/oneuptime/app:release`, `ghcr.io/oneuptime/probe:release`, `ghcr.io/oneuptime/runner:release`, `clickhouse/clickhouse-server:26.7.38.18`, `public.ecr.aws/docker/library/postgres:16.4-alpine`, and `public.ecr.aws/docker/library/alpine:3.22`.
- **Template inputs**: `admin_email` (default `admin@example.com`) and `admin_name` (default `Admin`) seed the initial master admin account on first boot.
- **Generated secrets**: `defaults` generate random values for `oneuptime_secret`, `encryption_secret`, `clickhouse_password`, `register_probe_key`, `global_probe_1_key`, `global_runner_key`, and `admin_password` (24 chars). `app` reads `ONEUPTIME_SECRET_FILE`, `ENCRYPTION_SECRET_FILE`, `CLICKHOUSE_PASSWORD_FILE`, and `REGISTER_PROBE_KEY_FILE` from `/run/oneuptime-secrets`, while receiving `GLOBAL_RUNNER_KEY` directly via environment variable to match `SeedBundledGlobalRunner`.
- **Ports and public URL wiring**: `HOST` is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `HTTP_PROTOCOL=https`. `app` sets both `APP_PORT=3002` and `PORT=3002` (required by `StartServer.ts`); Nginx listens on `0.0.0.0:7849` (status `7851`) with `NGINX_WORKER_PROCESSES=2`; `probe-1` listens on `3874`; `global-runner` listens on `3877`.
- **Telemetry and billing defaults**: `DISABLE_TELEMETRY=true`, `DISABLE_UPDATE_CHECK=true`, `DISABLE_INSTANCE_CHECK_IN=true`, `BILLING_ENABLED=false`, `ALLOW_PRIVATE_NETWORK_WEBHOOKS=false`, `PROBE_ALLOW_PRIVATE_NETWORK_MONITORS=false`, and `ONEUPTIME_RUNNER_ENABLE_AI_COMMANDS=false`.
- **Health probes**: Nginx probes HTTP `/status/ready:7851`; `app` probes `/status/ready:3002` (startup/readiness) and `/status/live:3002` (liveness); `probe-1` and `global-runner` probe `/status/live` (startup/liveness) and `/status/ready` (readiness) on `3874` and `3877`; ClickHouse checks `/ping` (`8123`) and Keeper `/ready` (`9182`).
- **Runtime security**: `automountServiceAccountToken: false`, `enableServiceLinks: false`, and `terminationGracePeriodSeconds: 60` on both StatefulSets; unprivileged container defaults without `NET_RAW`.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| Nginx gateway (`${{ defaults.app_name }}`) | `100m` | `1` | `25Mi` | `256Mi` | `/run/oneuptime-secrets` (ro) |
| App (`app`) | `200m` | `2` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/oneuptime/telemetry-wal`, `/run/oneuptime-secrets` (ro) |
| Global Probe (`probe-1`) | `200m` | `2` | `25Mi` | `256Mi` | `/run/oneuptime-agent-secrets` (ro) |
| Global Runner (`global-runner`) | `200m` | `2` | `12Mi` | `128Mi` | `/run/oneuptime-agent-secrets` (ro) |
| Init (`init-secrets`) | `50m` | `500m` | `12Mi` | `128Mi` | `1Gi` `/run/oneuptime-secrets`, `1Gi` `/run/oneuptime-agent-secrets` |
| ClickHouse (`${{ defaults.app_name }}-clickhouse`) | `100m` | `1` | `102Mi` | `1024Mi` | `1Gi` `/var/lib/clickhouse` (`openebs-backup`) |
| KubeBlocks PG (`${{ defaults.app_name }}-pg`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` `openebs-backup` |
| PG Init Job (`${{ defaults.app_name }}-pg-init`) | `50m` | `500m` | `12Mi` | `128Mi` | Stateless |
| KubeBlocks Redis (`redis` + `redis-sentinel`) | `50m` each | `500m` each | `51Mi` each | `512Mi` each | `1Gi` each (`openebs-backup`) |

Live Sealos validation on `oneuptime-vbhfkrqr` confirmed all four main containers and ClickHouse reached `Ready` with `0` restarts and `0` OOM events: `nginx` used `41.4MiB` (`3/134` = `2.24%` throttled at `1` CPU), `app` used `561.2MiB` (`63/1586` = `3.97%` at `2` CPU), `probe-1` used `142.0MiB` (`6/266` = `2.26%` at `2` CPU, raised from `1` CPU after `20.97%` throttling), `global-runner` used `72.4MiB` (`0/104` = `0.00%` at `2` CPU, raised from `1` CPU after `18.48%` throttling), and `clickhouse` used `199.3MiB` (`24/2102` = `1.14%` at `1` CPU).

## Why Deploy OneUptime on Sealos?

- **One-click deployment**: Provisions KubeBlocks PostgreSQL, Redis, ClickHouse, Nginx, app server, global probe, global runner, and HTTPS Ingress from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Uses KubeBlocks for relational and queue persistence with health-gated readiness checks across every container.
- **Pay-as-you-go resources**: Matches right-sized CPU and memory requests to measured container usage and supports vertical scaling directly in Sealos Canvas.
- **Persistent storage**: Keeps databases, ClickHouse telemetry, WAL buffers, and generated secrets intact across Pod restarts, managed visually through Sealos resource cards and AI dialog.

## Deployment Guide

1. Open the [OneUptime template](https://sealos.io/products/app-store/oneuptime) and click **Deploy Now**.
2. Review or customize `admin_email` (default `admin@example.com`) and `admin_name` (default `Admin`). All secrets, keys, and the initial admin password are generated automatically.
3. A typical deployment completes in 2-3 minutes once images finish pulling and `app` finishes its initial PostgreSQL and ClickHouse migrations. Confirm KubeBlocks PG, Redis, ClickHouse, and the main StatefulSet show `Running` (`1/1` ready).
4. Open the generated HTTPS App URL (`https://<app_host>.<Sealos domain>`), then go to `/accounts/` to sign in.
5. Retrieve the generated `ONEUPTIME_FIRST_ADMIN_PASSWORD` from the `app` container environment variables in Sealos App Details and log in with `admin_email`.
6. Create your first project on `/dashboard/welcome` and configure SMTP under **Admin Dashboard → Settings → Emails** (`/admin/settings/smtp`) when you need outbound alerts or invitations.

## Login and Access

OneUptime bootstraps one master admin account automatically via `CreateFirstAdminFromConfiguration`:

- **Login URL**: `https://<app_host>.<Sealos domain>/accounts/`
- **Username**: `admin_email` input value (default `admin@example.com`)
- **Password source**: Auto-generated 24-character `ONEUPTIME_FIRST_ADMIN_PASSWORD` environment variable on the `app` container (visible in Sealos App Details → Environment Variables).
- **First-login steps**: Open `/accounts/`, enter `admin_email` and `ONEUPTIME_FIRST_ADMIN_PASSWORD`, click **Sign in**, then create your first project on `/dashboard/welcome`.
- **Password recovery**: Configure SMTP at `/admin/settings/smtp` to enable `/accounts/forgot-password`; alternatively, update `ONEUPTIME_FIRST_ADMIN_PASSWORD` or reset credentials via the OneUptime database/admin tools.

## Using OneUptime

### Projects, Monitors, Status Pages, and Global Agents

After creating a project (live QA used `Sealos QA`), the left navigation provides **Monitors**, **Incidents**, **Status Pages**, and **Settings**. Both the bundled `probe-1` monitor probe and `global-runner` (`00000000-0000-0000-0000-000000000002`) auto-register on startup and return `{"status":"ok"}` on `/status/ready`.

## Storage and Persistence

Persistent state spans seven `1Gi` `openebs-backup` ReadWriteOnce volumes: KubeBlocks PostgreSQL, KubeBlocks Redis (`redis` + `redis-sentinel`), ClickHouse (`/var/lib/clickhouse`), `/run/oneuptime-secrets`, `/run/oneuptime-agent-secrets`, and `/var/lib/oneuptime/telemetry-wal`.

## Scaling

This template fixes both the main StatefulSet and ClickHouse StatefulSet at `1` replica (`minReplicas: 1`, `maxReplicas: 1`) because all attached volumes use `ReadWriteOnce` access and ClickHouse runs an embedded single-node Keeper.

- Scale `app` and `clickhouse` CPU/memory vertically in Sealos Canvas as monitor count or OpenTelemetry ingestion grows.
- Expand the ClickHouse `/var/lib/clickhouse` and PostgreSQL storage volumes before retention fills the default `1Gi` allocations.
- Upgrade KubeBlocks PostgreSQL or Redis specifications inside Sealos Database management when queue depth or concurrent dashboard traffic increases.

## Troubleshooting

### `nginx` returns `502` or `global-runner` fails to register

Confirm the `app` container has both `APP_PORT=3002` and `PORT=3002`, and verify `GLOBAL_RUNNER_KEY` is present as a direct environment variable on `app` (rather than only `GLOBAL_RUNNER_KEY_FILE`). Check `http://127.0.0.1:3002/status/ready` inside `app` after initial migrations complete.

### Public URL returns `503` while `app` and `probe-1` are running

Because Kubernetes waits for every container readiness probe before publishing Endpoints, check `global-runner` logs if the Service returns `503`. The container stays unready until it prints `Runner registered | runnerId=00000000-0000-0000-0000-000000000002` and `OneUptime Runner ready.`.

### Benign `email is not set up` or `Agentless host work` warnings in logs

On fresh installs without SMTP, periodic instance-health checks log `This server has no email set up` until SMTP is configured under `/admin/settings/smtp`. `probe-1` may also log `Agentless host work request failed` HTTP `400` warnings while no agentless hosts are configured; `/status/ready` stays `{"status":"ok"}`.

### Getting Help

- [OneUptime Documentation](https://oneuptime.com/docs)
- [OneUptime GitHub Issues](https://github.com/OneUptime/oneuptime/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

OneUptime Community Edition (all content outside `ee/`) is licensed under the [Apache License 2.0](https://github.com/OneUptime/oneuptime/blob/main/LICENSE). Content under `ee/` uses the OneUptime Enterprise License.
