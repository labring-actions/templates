# Deploy and Host QuantDinger on Sealos

QuantDinger is an open-source self-hosted quantitative trading OS that brings AI asset research, Python indicators, strategy authoring, backtesting, paper trading, and broker connections into one browser workspace. This Sealos template deploys the digest-pinned `v7.1.7` frontend and backend containers together in a single-replica StatefulSet backed by KubeBlocks PostgreSQL `16.4.0` and Redis `7.2.7`, with automatic schema migration, generated secrets, persistent `/app/data` storage, and HTTPS Ingress routing.

![QuantDinger official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/quantdinger/website-screenshot.webp)

## About Hosting QuantDinger

The deployment creates one single-replica StatefulSet hosting two containers (`quantdinger-frontend:v7.1.7` as Nginx reverse proxy and `quantdinger-backend:v7.1.7` as Gunicorn/Flask API with `QD_PROCESS_ROLE=api`), preceded by a `migrate` initContainer that runs `python -m app.commands.migrate` against a KubeBlocks PostgreSQL `16.4.0` database initialized by a `pg-init` Job. KubeBlocks Redis `7.2.7` (`replication` topology with Redis and Sentinel) serves caching on DB `/2`, Celery broker on DB `/0`, and Celery results on DB `/1`. A ClusterIP Service exposes port `80`, and a managed TLS Ingress publishes the web UI and proxied `/api` routes.

Live Sealos validation confirmed PostgreSQL `16.4.0` migration passed (`DB permission probe OK (16 critical tables readable)`), automatic `quantdinger` admin seeding succeeded, and browser login reached `/#/portfolio`, `/#/indicator-ide`, `/#/strategy-ide`, `/#/backtest-center`, `/#/user-manage`, and `/#/settings` with HTTP `200` API responses. The initial `128Mi` frontend container OOMKilled because Nginx `worker_processes auto;` spawned 16 workers on a 16-core node (`227.2MiB` RSS, `14.1%` throttling at `500m`), so the template sets `worker_processes 2;` and raises frontend limits to `1` CPU / `256Mi`. Live logs also showed `CREDENTIAL_ENCRYPTION_KEY` being regenerated into ephemeral `/app/.env` on restart, so the template now pins a generated `CREDENTIAL_ENCRYPTION_KEY` environment variable across restarts. Backend measured `177.4MiB` RSS with `11/309` (`3.56%`) CFS throttled periods at `1` CPU, fitting comfortably in `512Mi`.

## Common Use Cases

- **Strategy research and backtesting**: Write indicators and Python strategies in the browser IDE and review backtest runs from Backtest Center.
- **Portfolio and watchlist tracking**: Manage holdings, currencies, watchlists, and market dashboards from one HTTPS workspace.
- **Multi-user quantitative workspace**: Administer accounts, roles, plans, and settings under User Management and Settings.
- **Agent and API integrations**: Connect external workflows to the mounted `/api/agent/v1` gateway and configured LLM or market data keys.

## Dependencies for QuantDinger Hosting

- A Sealos workspace capable of scheduling one StatefulSet (`frontend` `1` CPU / `256Mi`, `backend` `1` CPU / `512Mi`), KubeBlocks PostgreSQL `16.4.0` (`500m/512Mi`, `1Gi`), KubeBlocks Redis `7.2.7` replication (`redis` + `sentinel`, `500m/512Mi` and `1Gi` each), and one `1Gi` `openebs-backup` PVC for `/app/data`.
- Optional external market-data and LLM API keys configured inside Settings if outbound access to public feeds such as Binance, Forex, or Commodities is needed.

### Deployment Dependencies

- [QuantDinger official website](https://quantdinger.com) - Product overview and documentation portal.
- [QuantDinger GitHub repository](https://github.com/OpenByteInc/QuantDinger) - Source code, releases, and container builds.
- [QuantDinger GHCR Compose reference](https://github.com/OpenByteInc/QuantDinger/blob/v7.1.7/docker-compose.ghcr.yml) - Upstream container images, migration flow, and runtime environment variables.

## Implementation Details

### Architecture Components

- **StatefulSet (`${{ defaults.app_name }}`)**: Co-locates the Nginx frontend container (`${{ defaults.app_name }}`, port `80`, `BACKEND_URL=http://127.0.0.1:5000`) and Gunicorn backend container (`backend`, port `5000`, `GUNICORN_WORKERS=1`, `GUNICORN_THREADS=4`).
- **Database init Job (`${{ defaults.app_name }}-pg-init`)**: Runs `postgres:16.4-alpine` to create the `quantdinger` database idempotently before application startup.
- **Migration initContainer (`migrate`)**: Executes `python -m app.commands.migrate` with retry backoff before starting the frontend and backend containers.
- **PostgreSQL (`${{ defaults.app_name }}-pg`)**: KubeBlocks `postgresql-16.4.0` cluster (`1` replica, `1Gi` `openebs-backup`).
- **Redis (`${{ defaults.app_name }}-redis`)**: KubeBlocks `redis-7.2.7` cluster with `replication` topology (`redis` + `redis-sentinel`, `1Gi` `openebs-backup` each).
- **ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/qd/start.sh` (`vn-optvn-qdvn-startvn-sh`) to cap Nginx `worker_processes` to `2` before starting the official entrypoint.
- **Persistent volume (`vn-appvn-data`)**: `1Gi` `openebs-backup` ReadWriteOnce claim mounted at `/app/data` on `migrate` and `backend`.
- **Service & Ingress (`${{ defaults.app_name }}`)**: ClusterIP Service on port `80` and managed TLS HTTPS Ingress with `32m` body limit and `300s` timeouts.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Images**: `ghcr.io/openbyteinc/quantdinger-frontend:v7.1.7@sha256:72fc0afd018372ecf9141f2d5f81a1ca8998e4727b2d81b901042957e033bbd7`, `ghcr.io/openbyteinc/quantdinger-backend:v7.1.7@sha256:6ec01432f8d25452e266c689ebaf674cbdfb9f10bdc488e5dfe682f697584614`, and `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`.
- **Generated defaults**: `secret_key` (64 chars), `credential_encryption_key` (64 chars), and `admin_password` (24 chars) injected into `SECRET_KEY`, `CREDENTIAL_ENCRYPTION_KEY`, and `ADMIN_PASSWORD`.
- **Admin bootstrap**: `ADMIN_USER=quantdinger` creates the initial administrator account automatically when the database is empty.
- **Redis mapping**: `REDIS_DB=2` (`quantdinger:cache:v1`), `CELERY_BROKER_DB=0`, and `CELERY_RESULT_DB=1` pointing to `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379`.
- **Runtime flags**: `DB_TYPE=postgresql`, `SKIP_AUTO_MIGRATE=true`, `RESEARCH_ENABLED=false`, `CACHE_ENABLED=true`, `STRATEGY_COMMANDS_ENABLED=true`, `CELERY_TASKS_ENABLED=true`, `LOG_FORMAT=json`, and `TZ=Asia/Shanghai`.
- **Nginx worker cap**: Frontend startup rewrites `worker_processes auto;` to `worker_processes  2;` before calling `/docker-entrypoint.sh nginx -g 'daemon off;'` so Nginx avoids spawning one worker per host CPU core.
- **Health probes**: Frontend checks HTTP GET `/health` on port `http`; backend executes `curl -sf http://127.0.0.1:5000/api/health`.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| Frontend (`${{ defaults.app_name }}`) | `100m` | `1` | `25Mi` | `256Mi` | Stateless |
| Backend (`backend`) | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/app/data` (`openebs-backup`) |
| Migration init (`migrate`) | `100m` | `1` | `51Mi` | `512Mi` | Shares `/app/data` |
| PG Init Job (`pg-init`) | `50m` | `500m` | `12Mi` | `128Mi` | Stateless |
| PostgreSQL (`-pg`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |
| Redis (`-redis`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |
| Redis Sentinel (`-redis-sentinel`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |

Live Sealos measurements observed `177.4MiB` backend memory with `11/309` (`3.56%`) CFS throttled periods at `1` CPU after browsing five core views, and `227.2MiB` frontend memory before capping Nginx from 16 auto-detected workers to `2` workers.

## Why Deploy QuantDinger on Sealos?

- **One-click stack**: Provisions PostgreSQL `16.4.0`, Redis `7.2.7`, schema migration, Nginx proxy, backend API, and HTTPS Ingress from one [Sealos](https://sealos.io) template.
- **Persistent credentials and state**: Pins `SECRET_KEY`, `CREDENTIAL_ENCRYPTION_KEY`, and `ADMIN_PASSWORD` across container replacements alongside `/app/data` and managed databases.
- **Right-sized Nginx and backend**: Caps Nginx worker count to avoid host-core memory spikes while keeping requests low for pay-as-you-go billing.
- **Managed KubeBlocks databases**: Delegates PostgreSQL and Redis lifecycle, credentials, and backups to KubeBlocks.

## Deployment Guide

1. Open the [QuantDinger template](https://sealos.io/products/app-store/quantdinger) and click **Deploy Now**.
2. Wait 2-3 minutes once images finish pulling for PostgreSQL `16.4.0`, Redis `7.2.7`, the `pg-init` Job, the `migrate` initContainer, and both runtime containers to reach `1/1 Running`.
3. Open the Sealos App Launchpad for your deployed instance and inspect the `backend` container environment variables to copy the generated `ADMIN_PASSWORD` (username is `quantdinger`).
4. Visit the generated HTTPS App URL, which loads `/#/user/login`.
5. Enter `quantdinger` and the copied `ADMIN_PASSWORD`, check the Legal Disclaimer and Privacy Policy box, and click **Login** to enter **Portfolio**.
6. Explore **Indicator**, **Strategy**, **Backtest**, **User Management**, and **Settings** from the left sidebar to configure market data and LLM providers.

## Access and Security

QuantDinger creates a single bootstrap administrator on first boot with username `quantdinger` and the auto-generated 24-character `ADMIN_PASSWORD` stored in the `backend` container environment. Unauthenticated visitors land on `/#/user/login`. Rotate the administrator password under **My Profile** after first login, and keep `SECRET_KEY` and `CREDENTIAL_ENCRYPTION_KEY` unchanged once broker credentials are saved.

## Using QuantDinger

### Core Workspace Views

- **Portfolio**: View holdings, currency preferences, and market overview tabs (Indices, FX, Commodities, Crypto).
- **Indicator & Strategy IDE**: Manage built-in indicators and Python strategy scripts persisted in PostgreSQL.
- **Backtest Center**: Execute historical simulations and browse saved backtest history.
- **User Management & Settings**: Configure roles, billing plans, market catalog, and external API providers.

## Storage and Persistence

Relational state, users, watchlists, indicators, and strategies persist in KubeBlocks PostgreSQL `16.4.0` (`1Gi` `openebs-backup`). Cache and Celery state use KubeBlocks Redis `7.2.7`, and runtime files live on the `1Gi` `/app/data` ReadWriteOnce claim. Restarting the Pod after seeding preserved user `1` (`quantdinger`) and skipped duplicate seeding cleanly.

## Scaling

Because `/app/data` uses a `ReadWriteOnce` volume and Gunicorn runs with `GUNICORN_WORKERS=1`, this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`).

For heavier backtesting, factor scans, or additional concurrent users:

- Raise `backend` memory from `512Mi` to `1024Mi` or `2048Mi` and CPU from `1` to `2`.
- Increase PostgreSQL and Redis limits above `500m/512Mi` and expand database PVCs beyond `1Gi`.

## Troubleshooting

### Market overview shows `Loading…` or quote fetch warnings

Live validation in the Hangzhou region logged outbound `ConnectionError` warnings when fetching public Binance, Forex, and Commodities feeds without configured providers or egress proxies. Configure accessible market-data API keys or proxy settings under **Settings** if external feeds are unreachable from your cluster region.

### Frontend OOMKills or restarts during startup

Confirm the frontend command retains `worker_processes  2;` so Nginx skips spawning one worker per host CPU core, and keep the frontend limit at `256Mi` or higher.

### Getting Help

- [QuantDinger Official Website](https://quantdinger.com)
- [QuantDinger GitHub Issues](https://github.com/OpenByteInc/QuantDinger/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

QuantDinger is released under the [Apache-2.0 License](https://github.com/OpenByteInc/QuantDinger/blob/main/LICENSE).
