# Deploy and Host Jesse on Sealos

Jesse is an open-source, self-hosted Python algorithmic trading framework and web workbench supporting strategy editing, backtesting, parameter optimization, Monte Carlo analysis, rule significance testing, and MCP integration. This Sealos template deploys Jesse `3.7.7` with its embedded Rust coordinator, a `1Gi` ReadWriteOnce workspace volume at `/home`, a dedicated WebSocket Ingress for `/ws`, and a managed KubeBlocks PostgreSQL `16.4.0` database (`TIMESCALEDB_ENABLED=FALSE`).

![Jesse official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/jesse/website-screenshot.webp)

## About Hosting Jesse

Jesse lets traders write Python strategies against 300+ indicators and inspect candles, orders, trades, and metrics from a single browser dashboard. Starting in the 3.x architecture, Jesse uses a built-in Rust coordinator for session messaging and requires no Redis service, keeping the runtime footprint focused on the Jesse server and PostgreSQL.

This template configures ordinary KubeBlocks PostgreSQL `16.4.0` (`TIMESCALEDB_ENABLED=FALSE`), creates the `jesse_db` database idempotently via a one-shot init Job, and uses a `prepare-jesse-project` init container to bootstrap `/home/strategies/ExampleStrategy`, `/home/storage/logs`, and `/home/.env` (mode `0600`) from the live KubeBlocks Secret on every cold start. Because Jesse downloads `python-language-server` v1.0.11 into its package directory on first boot, the main container allocates `500Mi` request / `2Gi` limit of `ephemeral-storage` to avoid default `100Mi` LimitRange evictions.

All dashboard routes, REST API endpoints, and the built-in MCP server (`/mcp`) are protected by the required `dashboard_password` input. Unauthenticated API and MCP calls return `HTTP 401`, and the MCP bearer token is derived from the same password and retrievable after login via the dashboard assistant dialog or `POST /auth/mcp-token`.

## Common Use Cases

- **Strategy development and editing**: Edit Python strategies in the browser code editor with bundled `ExampleStrategy` scaffolding and live Python Language Server diagnostics.
- **Historical backtesting**: Import candles into PostgreSQL and run spot or futures backtests with interactive charts and metrics.
- **Parameter optimization and robustness checks**: Evaluate parameter grids, Monte Carlo trade/candle shuffles, and rule significance tests.
- **AI-assisted research via MCP**: Connect Claude Code, Codex, Cursor, or VS Code to `https://<app-host>.<Sealos domain>/mcp` using the password-derived bearer token.

## Dependencies for Jesse Hosting

### Deployment Dependencies

- [Jesse official website](https://jesse.trade)
- [Jesse documentation](https://docs.jesse.trade)
- [Jesse Docker installation guide](https://docs.jesse.trade/docs/getting-started/docker)
- [Jesse MCP server setup guide](https://docs.jesse.trade/docs/mcp/setup)
- [Jesse GitHub repository](https://github.com/jesse-ai/jesse)
- [Jesse project template repository](https://github.com/jesse-ai/project-template)

## Implementation Details

**Architecture Components:**

- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica Jesse `3.7.7` server running `jesse run` in `/home` on container port `9000`, serving the Nuxt dashboard, REST API, internal loopback LSP (`127.0.0.1:9001`), WebSocket endpoint (`/ws`), and MCP server (`/mcp`).
- **Init Container (`prepare-jesse-project`)**: Uses `postgres:16.4-alpine` to wait for `jesse_db` readiness, seed `/home/strategies/ExampleStrategy` and `/home/storage/logs` if missing, and atomically write `/home/.env` (mode `0600`) from the KubeBlocks PostgreSQL Secret and `dashboard_password`.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with its RBAC (`ServiceAccount`, `Role`, `RoleBinding`) and `1Gi` `ReadWriteOnce` data claim on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Idempotently waits for PostgreSQL and creates the `jesse_db` database before the application starts.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the bootstrap shell script mounted at `/etc/jesse/bootstrap.sh` (`subPath: vn-etcvn-jessevn-bootstrapvn-sh`).
- **Persistent Volume (`vn-home`)**: `1Gi` `ReadWriteOnce` PVC mounted at `/home` to store strategies, `.env`, `AGENTS.md`, `pyrightconfig.json`, auth secrets, and logs.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service mapping port `80` to container port `http` (`9000`).
- **Ingresses (`${{ defaults.app_name }}` and `${{ defaults.app_name }}-ws`)**: Root HTTPS Ingress (`32m` body limit, `300s` timeouts) plus a dedicated WebSocket Ingress on `/ws` (`backend-protocol: WS`, `3600s` timeouts).
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `docker.io/salehmir/jesse:3.7.7@sha256:3d10541cd9e751cae1664943e3b3103d594b7521d50db5028b3277d9a2d56e15` and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Required Input**: `dashboard_password` (non-empty string) sets `PASSWORD` in `/home/.env` for dashboard sign-in and MCP bearer token derivation.
- **Ports and Routing**: Container port `9000` (`http`), Service port `80`, internal loopback LSP port `9001`, public dashboard `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, WebSocket `/ws`, MCP `/mcp`.
- **Database Wiring**: `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USERNAME`, and `POSTGRES_PASSWORD` come from KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential`, with `POSTGRES_NAME=jesse_db` and `TIMESCALEDB_ENABLED=FALSE`.
- **Runtime and Logging**: `PYTHONUNBUFFERED=1`, `MCP_LOG_IN_TERMINAL=true`, `APP_PORT=9000`, `LSP_PORT=9001`, and `DASHBOARD_URL` set to the public HTTPS origin.
- **Ephemeral Storage**: Main container requests `500Mi` and limits `2Gi` of `ephemeral-storage` so `python-language-server` v1.0.11 downloads and unpacks without triggering `100Mi` LimitRange evictions.
- **Health Probes**: `tcpSocket` startup (`300s` budget), readiness, and liveness probes on port `http` (`9000`).
- **Persistence**: `/home` (`1Gi` `ReadWriteOnce`) and PostgreSQL `data` (`1Gi` `ReadWriteOnce`). On first boot, Jesse creates 30 tables in `jesse_db`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Jesse server (`${{ defaults.app_name }}`) | 200m | 2 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce at `/home` (`ephemeral-storage` `500Mi` / `2Gi`) |
| Init container (`prepare-jesse-project`) | 50m | 500m | 12Mi | 128Mi | Shares `/home` |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23) showed `1 CPU` / `512Mi` throttling `46/206` (`22.3%`) CFS periods, reaching `510.6MiB` memory, and hitting `100Mi` ephemeral-storage eviction during `python-language-server` v1.0.11 download. The final `2 CPU` / `1024Mi` (`200m` / `102Mi` requests) tier with `500Mi` / `2Gi` ephemeral-storage completed cold start, LSP install, 30-table schema bootstrap, dashboard login, and API/MCP checks with `11/1030` (`1.07%`) cumulative CFS throttling, `0` new throttled periods over a 60-second window (12 × 5s samples), `616.8MiB` peak memory, `~26m` peak 5s CPU average, zero OOM kills, zero evictions, and zero restarts.

## Why Deploy Jesse on Sealos?

- **One-click stack**: Provision Jesse, its KubeBlocks PostgreSQL `16.4.0` database, init Job, persistent volume, HTTP and WebSocket Ingresses, and App card together.
- **Kubernetes foundation**: Run inside an isolated namespace with direct visibility into Pods, PVCs, Jobs, KubeBlocks clusters, and logs.
- **Pay-as-you-go resources**: Start from the live-validated `2 CPU` / `1024Mi` tier and scale up only when running heavy optimizations or Monte Carlo batches.
- **Persistent storage**: Keep strategies, `.env`, logs, candle history, and backtest sessions across Pod replacements.
- **Public HTTPS and WebSocket**: Serve the dashboard, `/ws` live stream, and `/mcp` endpoint with automatic TLS certificates.
- **Canvas operations**: Manage database status, environment variables, restarts, and resource limits from Sealos Canvas.
- **Sealos AI dialog**: Use the built-in assistant to inspect events, init Jobs, logs, and resource metrics.
- **Resource cards**: Resize CPU, memory, and PVC storage directly from the console.

## Deployment Guide

1. Open the [Jesse template](https://sealos.io/products/app-store/jesse) and click **Deploy Now**.
2. Enter a strong `dashboard_password` (required). Image pull, PostgreSQL startup, database initialization, and Python Language Server installation typically complete in 2-3 minutes.
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}-pg` is `Running`, `${{ defaults.app_name }}` is `1/1 Ready` with zero restarts, and PVC `vn-home-<app-name>-0` is `Bound`.
4. Open the **Jesse** App card (or visit `https://<app-host>.<Sealos domain>`) to verify the login page renders cleanly.

## First-Time Login and MCP Access

- **Entry URL**: `https://<app-host>.<Sealos domain>`
- **Credential source**: Password-only authentication using the exact `dashboard_password` value provided at deployment (no separate username, default password, or signup flow).
- **First-login steps**:
  1. Open the public URL and land on **Welcome Back!**.
  2. Enter your `dashboard_password` and click **Sign In**.
  3. Navigate through **Strategies**, **Import Candles**, **Backtest**, **Optimization**, and **Settings**. Click **Connect an assistant** on the Home screen to obtain your MCP endpoint (`https://<app-host>.<Sealos domain>/mcp`) and bearer token.
- **Password change and recovery**: Update `PASSWORD` on the StatefulSet environment variables in Sealos Canvas and restart the Pod; `prepare-jesse-project` regenerates `/home/.env` automatically on startup and derives a new MCP token.
- **Expected unauthenticated responses**: `POST /system/general-info/local`, `GET /lsp-config`, and `POST /mcp` return `HTTP 401` without a valid token; missing static assets return `HTTP 404`; `GET /` returns `HTTP 200`.

## Scaling

Jesse runs as a **1-replica** StatefulSet because `/home` uses a `ReadWriteOnce` volume for strategy files, logs, and auth state, and the embedded Rust coordinator runs inside the main process. Keep the Jesse application workload at 1 replica.

To accelerate parallel optimization, Monte Carlo simulations, or large candle imports, increase the StatefulSet CPU and memory limits in Sealos Canvas (and adjust `ephemeral-storage` if installing extra Python packages inside the container). If historical candle data grows beyond `1Gi`, expand the PostgreSQL `data` PVC and `/home` PVC from Sealos storage management; both operations preserve existing data.

## Troubleshooting

### Pod evicted with `ephemeral local storage usage exceeds ... 100Mi`

- **Symptom**: During cold start, Jesse downloads `python-language-server` v1.0.11 and kubelet evicts the Pod with `Evicted: Pod ephemeral local storage usage exceeds the total limit of containers 100Mi`.
- **Fix**: Keep the template's `ephemeral-storage` settings (`500Mi` request / `2Gi` limit) on the main container. If your environment blocks outbound access to `github.com`, override the container args to `["jesse", "run", "--skip-lsp"]` to start without the language server.

### Browser shows `no healthy upstream` right after rollout

- **Symptom**: Visiting the dashboard immediately after image pull displays `no healthy upstream` or `connection reset` during login.
- **Fix**: Jesse runs database migrations, downloads `python-language-server` (~9-10s), and starts the internal MCP worker before listening on port `9000`. Wait 20-30 seconds for `Application startup complete` in the Pod logs and refresh the browser.

### Official Support

- [Jesse documentation](https://docs.jesse.trade)
- [Jesse GitHub Issues](https://github.com/jesse-ai/jesse/issues)

## License

Jesse is distributed under the [MIT License](https://github.com/jesse-ai/jesse/blob/master/LICENSE).
