# Deploy and Host Daily Stock Analysis on Sealos

Daily Stock Analysis is a self-hosted multi-market stock analysis workspace with a FastAPI web dashboard, technical and fundamental data aggregation, Agent strategies, backtesting, watchlists, portfolio views, and notification integrations.

![Daily Stock Analysis official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/daily-stock-analysis/website-screenshot.webp)

## About Hosting Daily Stock Analysis

This Sealos template deploys the pinned `zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` image as one hardened single-replica StatefulSet. It creates one ClusterIP Service, one TLS Ingress, one Sealos App entry, and three `1Gi` ReadWriteOnce claims on `openebs-backup` mounted at `/app/data`, `/app/logs`, and `/app/reports`. The application stores its SQLite database, administrator password hash, session secret, and runtime environment on `/app/data`, so a Pod replacement keeps the configured account, session signing secret, watchlist, and analysis history.

The template runs `python main.py --serve-only --host 0.0.0.0 --port 8000`. An init container named `seed-runtime-env` writes `ADMIN_AUTH_ENABLED=true` to `/app/data/runtime.env` when that file is missing or empty. The public URL opens `/login?redirect=%2F` until the first administrator password is set in the browser. No default username, password, or LLM provider key is bundled. The Web UI, watchlist, history, portfolio, data center, and settings pages work immediately; AI analysis, strategy chat, and news-driven reports require an external model provider and optional search/data-source credentials.

Live validation on 2026-12-21 confirmed cold-start readiness, the first-password setup form, login, English and Chinese interface switching, dashboard, Settings, Data center, and Portfolio pages, authenticated watchlist writes, unauthenticated API rejection, missing-route `404`, and persistence across Pod replacement. In the same validation, three `1Gi` claims bound to `openebs-backup`, the StatefulSet ran with zero restarts, and logs showed only expected optional-provider configuration warnings.

## Common Use Cases

- **Personal multi-market watchlist tracking**: Follow A-shares, Hong Kong, US, Japanese, Korean, Taiwan, and Australian tickers in one persistent workspace.
- **Self-hosted AI decision support**: Generate structured stock reports and strategy-based Q&A while keeping watchlists, history, and credentials inside your own namespace.
- **Technical and fundamental research**: Aggregate market quotes, K-lines, indicators, announcements, news, and fundamentals from configurable providers.
- **Portfolio review and backtesting**: Maintain portfolio snapshots and review historical reports to evaluate signal quality and simulated performance.
- **Automated notification workflows**: Configure WeChat Work, Feishu, Telegram, Discord, Slack, or email delivery for daily decision dashboards when required.
- **Private financial data workspace**: Run a single-user or small-team instance behind a generated HTTPS hostname with SQLite and persistent storage under your control.

## Dependencies for Daily Stock Analysis Hosting

- A Sealos workspace able to schedule one single-replica StatefulSet and bind three `1Gi` ReadWriteOnce claims with the requests and limits in [Resource Allocation](#resource-allocation).
- Three `1Gi` ReadWriteOnce volumes on `openebs-backup`: `/app/data` for SQLite and runtime files, `/app/logs` for application logs, and `/app/reports` for generated report files.
- A generated public HTTPS hostname with TLS termination. The template routes `/`, `/api`, `/docs`, and all Web UI paths through one root-prefix Ingress with `32m` request bodies and 300-second proxy timeouts.
- Outbound HTTPS access to model, market-data, search, and notification providers that you configure. No provider is bundled with the template.
- An administrator password decision for first boot. The deployer sets the password in the browser on first visit; it must be at least 6 characters. There is no preset credential.
- At least one external LLM provider for AI stock analysis, Agent chat, market review, or LLM-assisted screening. The Web UI and storage APIs remain available without one.
- Optional credentials for market-data, news-search, and notification providers such as Tushare, Longbridge, SerpAPI, Tavily, Bocha, Brave, MiniMax, SearXNG, or messaging webhooks.
- Operator-managed backups of all three claims. The SQLite database, administrator hash, `.session_secret`, and `runtime.env` on `/app/data` form one recovery set.

### Deployment Dependencies

- [Daily Stock Analysis official website](https://dsa.zhulinsen.tech/) — Product overview and hosted entry point.
- [Daily Stock Analysis GitHub repository](https://github.com/ZhuLinsen/daily_stock_analysis) — Source code, releases, issues, and documentation.
- [Daily Stock Analysis v3.37.0 README](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/README.md) — Upstream feature overview and configuration entry points.
- [Full deployment and configuration guide](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md) — Web UI, data sources, scheduling, notifications, and troubleshooting reference.
- [Official Docker Compose file](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docker/docker-compose.yml) — Upstream `server` and `analyzer` modes, volume paths, and runtime environment.
- [Official Dockerfile](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docker/Dockerfile) — Multi-stage image build and default port `8000`.
- [Official container image on Docker Hub](https://hub.docker.com/r/zhulinsen/daily_stock_analysis) — Published `zhulinsen/daily_stock_analysis` tags.
- [Environment variable template](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/.env.example) — Full list of supported model, market-data, search, notification, and Web/API variables.
- [Daily Stock Analysis license](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/LICENSE) — MIT License.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/daily-stock-analysis`)**: Declares the `Daily Stock Analysis` title, official website `https://dsa.zhulinsen.tech/`, GitHub repository, author `ZhuLinsen`, bilingual descriptions, logo, website screenshot, bilingual README links, `ai` and `tool` categories, and generated `app_name` and `app_host` defaults (`daily-stock-analysis-${{ random(8) }}`). It defines no user-facing inputs and no generated credential defaults.
- **Application StatefulSet (`${{ defaults.app_name }}`)**: Runs one hardened replica of `zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` as UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `revisionHistoryLimit: 1`. The main container named `${{ defaults.app_name }}` runs `python main.py --serve-only --host 0.0.0.0 --port 8000` and listens on named port `http` (`8000`).
- **Runtime environment bootstrap init container (`seed-runtime-env`)**: Uses the same pinned image as the application container. In a read-write mount of `/app/data`, it creates `/app/data/runtime.env` with `ADMIN_AUTH_ENABLED=true` only when the file is absent or empty, preserving operator edits on later Pod starts.
- **Persistent claims (`vn-appvn-data`, `vn-appvn-logs`, `vn-appvn-reports`)**: Three `1Gi` ReadWriteOnce `volumeClaimTemplates` on `openebs-backup`, mounted into the application container at `/app/data`, `/app/logs`, and `/app/reports`. SQLite, the administrator password hash, `.session_secret`, and `runtime.env` live on `/app/data`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service maps port `80` to the StatefulSet's named `http` port (`8000`) for the Ingress and internal access.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to the application Service, forces TLS redirects, uses `${{ SEALOS_CERT_SECRET_NAME }}`, allows `32m` request bodies, sets 64k header buffers and 300-second proxy read/send timeouts, disables proxy buffering, and applies 30-day cache headers to static assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Daily Stock Analysis` with `displayType: normal`, the generated HTTPS URL, and the template logo so the deployment appears in Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One Template, one StatefulSet with one init container and one application container, three persistent claims, one Service, one Ingress, and one App entry. The template creates no managed database, Redis, object-storage bucket, ConfigMap, Secret, Job, CronJob, or HorizontalPodAutoscaler.

**Configuration:**

- **Pinned image and server mode**: `zhulinsen/daily_stock_analysis:v3.37.0@sha256:2b63ad2e78e60467bebf07527d683145af0838571601349af3188494f5bb0864` runs the bundled Web UI and FastAPI service on port `8000` through `python main.py --serve-only --host 0.0.0.0 --port 8000`. This starts the Web/API server without an immediate startup analysis; configured scheduled tasks can be resumed by the runtime.
- **Generated names and public URL**: `app_name` and `app_host` default to `daily-stock-analysis-${{ random(8) }}`. The Ingress host, TLS host, App URL, and browser entry resolve to `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Runtime environment**: The application container sets `TZ=Asia/Shanghai`, `HOME=/home/dsa`, `WEBUI_HOST=0.0.0.0`, `API_PORT=8000`, `WEBUI_PORT=8000`, `DATABASE_PATH=/app/data/stock_analysis.db`, `LOG_DIR=/app/logs`, `ENV_FILE=/app/data/runtime.env`, `ADMIN_AUTH_ENABLED=true`, and `TRUST_X_FORWARDED_FOR=true`. Trusting the forwarded client IP matches the single Ingress reverse-proxy path and supports login rate limiting.
- **Administrator authentication**: No username or password is hardcoded. On first visit, `/login` asks for an initial administrator password and confirmation with a minimum length of 6 characters. The PBKDF2-HMAC-SHA256 hash is stored in `/app/data/.admin_password_hash`, and the HMAC session signing key is stored in `/app/data/.session_secret`; the signed cookie is named `dsa_session`. Five failed login attempts per IP in a 300-second window trigger rate limiting.
- **First-boot runtime file**: `/app/data/runtime.env` is created once on the `/app/data` claim by `seed-runtime-env` with `ADMIN_AUTH_ENABLED=true`. Because `ENV_FILE` points to this path, the file remains editable across Pod replacements and does not live inside the image.
- **Persistent storage paths**: `vn-appvn-data` (`1Gi`) mounts at `/app/data` and holds `stock_analysis.db`, `.admin_password_hash`, `.session_secret`, `runtime.env`, and application caches; `vn-appvn-logs` (`1Gi`) mounts at `/app/logs` for general and debug logs; `vn-appvn-reports` (`1Gi`) mounts at `/app/reports` for generated reports.
- **Health probes**: Startup, readiness, and liveness probes all call `GET /api/health` on the named `http` port with a 5-second timeout. Startup runs every 5 seconds with failure threshold `60`; readiness runs every 10 seconds with threshold `6`; liveness runs every 30 seconds with threshold `3`.
- **Public and internal routes**: `/` serves the SPA shell and redirects anonymous visitors to `/login`; `/api/health` is the unauthenticated health check; `/docs` serves Swagger UI; `/api/v1/*` exposes authenticated APIs including authentication status, watchlist, analysis history, portfolio, settings, backtest, usage, and screening endpoints. The Service remains cluster-internal and is exposed only through the Ingress.
- **Data and AI providers**: The template bundles no LLM, search, market-data, or notification credentials. Upstream supports Gemini, OpenAI-compatible endpoints, DeepSeek, Anthropic, Modelflare, Qwen, Ollama, and other LiteLLM-compatible routes; free AkShare, Baostock, and YFinance data sources work without keys, while Tushare, Longbridge, SerpAPI, Tavily, Bocha, Brave, MiniMax, SearXNG, and messaging/email channels can be added through environment variables or System settings.
- **Interface language**: The Web UI supports `zh` and `en` switching from the header language control. In live validation, switching to `EN` set `document.lang` to `en` and rendered `Home`, `Ask`, `Screening`, `Portfolio`, `AI signals`, `Backtest`, `Alerts`, `Data center`, `Usage`, and `Settings`.
- **Runtime security**: The Pod disables ServiceAccount token automounting, runs as non-root UID/GID `1000:1000`, prohibits privilege escalation, drops all Linux capabilities, and uses the `RuntimeDefault` seccomp profile.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Application container (`${{ defaults.app_name }}`) | 300m | 3 | 51Mi | 512Mi | Three `1Gi` ReadWriteOnce claims on `openebs-backup` at `/app/data`, `/app/logs`, and `/app/reports` |
| `seed-runtime-env` init container | 50m | 500m | 12Mi | 128Mi | Shares the `/app/data` claim during initialization |

Resource tuning rejected a `256Mi` memory limit because cold start crashed repeatedly, and rejected `500m` CPU and `2` CPU limits because cold-start peaks reached `0.5418` cores with `98/406` throttled CFS periods (`24.14%`) and `1.6147` cores (`80.7%` of the limit), respectively. The final `3` CPU / `512Mi` profile recorded a `1.7481`-core peak (`58.3%` of limit), `263.81Mi` peak memory, `2/337` throttled CFS periods (`0.59%`), zero OOM kills, zero restarts, zero readiness flaps, and a final 60-second window peaking at `0.3499` cores with zero CFS throttling. Upstream recommends at least `1Gi` memory for full analysis workloads, so raise memory before enabling heavy stock analysis, market review, multiple markets, or scheduled analyzer runs.

## Why Deploy Daily Stock Analysis on Sealos?

Sealos packages the application, persistent storage, HTTPS routing, and Kubernetes operations into a single deployment flow:

- **One-click deployment**: Provision the StatefulSet, three persisted volumes, Service, TLS Ingress, and App entry from one Sealos template.
- **Self-hosted data and credentials**: Keep SQLite history, watchlists, password hashes, runtime configuration, and reports on persistent volumes in your own namespace.
- **Public HTTPS access**: Receive a generated HTTPS hostname with TLS termination, large request-body support, and 300-second proxy timeouts for long-running analysis operations.
- **Managed Kubernetes foundation**: Inspect the StatefulSet, Pod, Service, Ingress, and PVCs in Canvas with Kubernetes-native controls.
- **Pay-as-you-go resources**: Start from a measured low-load profile and scale resource cards in Canvas as your watchlist, markets, or analysis workload grows.
- **Canvas, AI dialog, and resource cards**: Operate, monitor, and tune the deployment from one workspace while reviewing logs, topology, and resource health.
- **Open-source control**: Run an MIT-licensed workspace on your own infrastructure and connect it to the model, market-data, and notification providers you choose.

## Deployment Guide

1. Open the [Daily Stock Analysis template](https://sealos.io/products/app-store/daily-stock-analysis) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them, then submit the deployment. Pulling the pinned image, binding three `1Gi` claims, and reaching Ready with all probes passing typically takes 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Running` with zero restarts, all three PVCs are `Bound`, the Service and Ingress exist, and the App entry is present.
4. Verify the Pod logs, Service, and public health endpoint before continuing:

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

The health endpoint returns `{"status":"ok"}`. Startup logs report `Database initialization completed: sqlite:////app/data/stock_analysis.db`, `Application startup complete`, and `Uvicorn running on http://0.0.0.0:8000`. Warnings about unconfigured LLM, Tushare, search, or notification providers are expected until those optional credentials are added.

5. Open `https://<app-host>.<Sealos domain>/`. The root path redirects to `/login?redirect=%2F` and displays the first-password setup form.
6. Set an administrator password of at least 6 characters, confirm it, and submit the form. The dashboard opens after the password hash and signed session cookie are created.
7. Open **Settings** to configure an AI model provider and any optional market-data, news-search, notification, or screening options. Open **Data center** to review provider capabilities and dataset priorities, and open **Portfolio** to create an account when tracking holdings.
8. Add one or more stocks to the watchlist, then confirm that `/api/v1/stocks/watchlist` returns them. Store the administrator password securely before exposing the URL to other users.
9. Configure backups for all three PVCs. Deleting the Instance removes the StatefulSet and its derived PVCs.

## Login and First Boot

Daily Stock Analysis uses a single administrator password with no username field. The template contains no default account, seeded password, or credential Secret.

1. Open `https://<app-host>.<Sealos domain>/`. An unauthenticated visit to `/` redirects to `/login?redirect=%2F`.
2. On a fresh `/app/data` volume, the page shows **设置初始密码** (or **Set initial password** in the English interface) with two password fields. Enter a password of at least 6 characters in both fields and submit **完成设置并登录** to complete first-boot setup.
3. On success, the browser receives the `dsa_session` cookie and lands on the dashboard. `/api/v1/auth/status` reports `passwordSet: true` once setup is complete.
4. Use the header language control to switch between Chinese and English. Live validation confirmed the English navigation and `document.lang=en` after switching to `EN`.
5. On subsequent visits, open `/login` and enter the administrator password. Change it later under **Settings -> Security authentication** using the current password.
6. If the administrator password is lost, reset it from inside the running Pod:

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- python -m src.auth reset_password
```

The command prompts for a new password twice and also requires at least 6 characters. Because `.admin_password_hash` is stored on `/app/data`, the new password persists across Pod restarts. The template keeps `ADMIN_AUTH_ENABLED=true` in `/app/data/runtime.env`; leave it enabled for public deployments and use the same password reset command if the hash must be replaced.

## Using Daily Stock Analysis

### Dashboard, watchlist, history, and portfolio

The home workspace provides **History**, **Watchlist**, and **Today** views, a stock-code or name search, popular ticker shortcuts (`600519`, `hk00700`, `AAPL`, `2330.TW`), a market selector, a market-review action, and an **Analyze** button. `Cmd+K` or `Ctrl+K` opens the quick-jump palette.

- **Watchlist**: Add a stock code and read it back from `/api/v1/stocks/watchlist`. Live validation added `600519`, confirmed HTTP `200` with `{"stock_codes":["600519"]}`, and verified the entry still returned `200` with the same code after replacing the Pod.
- **History and reports**: `/api/v1/history` lists saved reports and supports stock and date filters. Live validation confirmed HTTP `200` for history, stock lists, and per-stock history queries.
- **Portfolio**: `/portfolio` creates portfolio accounts, imports CSV files, records trades, and shows equity, allocations, exposure, and risk summaries. Live validation confirmed the Portfolio page loaded with account creation controls.
- **Data center**: `/data` presents read-only provider capabilities, dataset quality, and runtime source priorities without exposing raw configuration values.
- **Usage, backtest, screening, and alerts**: The navigation exposes Usage, Backtest, Screening, AI signals, and Alerts workspaces. Full LLM-backed features require configured model credentials.

### Settings and optional providers

Open **Settings** (`/settings`) to manage models, data sources, notifications, security authentication, and import capabilities, then click **Save configuration**. The template sets `ENV_FILE=/app/data/runtime.env` so runtime configuration can live on the persistent `/app/data` claim. You can also add supported upstream environment variables directly to the StatefulSet container.

Common optional environment variables include `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `DEEPSEEK_API_KEY`, `ANTHROPIC_API_KEY`, `MODELFLARE_KEY`, `LLM_CHANNELS`, `TUSHARE_TOKEN`, `LONGBRIDGE_OAUTH_CLIENT_ID`, `TAVILY_API_KEYS`, `SERPAPI_API_KEYS`, `BOCHA_API_KEYS`, `BRAVE_API_KEYS`, `MINIMAX_API_KEYS`, `SEARXNG_BASE_URLS`, `WECHAT_WEBHOOK_URL`, `FEISHU_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `DISCORD_WEBHOOK_URL`, `SLACK_BOT_TOKEN`, and `EMAIL_SENDER` / `EMAIL_PASSWORD`. Add only the providers you intend to use, and store credentials as Kubernetes Secrets or private runtime configuration.

Without any LLM provider, the logs show a warning such as `未配置任何可用的 AI 模型接入` and AI analysis or Agent chat cannot complete. Free AkShare, Baostock, and YFinance market-data sources remain available without keys, while news search and notification features stay inactive until configured. The upstream project documents all provider combinations in its [Full Guide](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md) and [LLM Config Guide](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/LLM_CONFIG_GUIDE_EN.md).

### Health, API, and access behavior

- `GET /api/health` returns HTTP `200` with `{"status":"ok"}` and is used by all three probes.
- `GET /api/v1/auth/status` reports authentication enablement and `passwordSet`; it is safe to check during startup diagnostics.
- `/docs` serves the upstream Swagger UI for REST endpoints.
- Authenticated endpoints reject anonymous API calls: live validation confirmed `GET /api/v1/stocks/watchlist` returns HTTP `401` without a valid `dsa_session` cookie.
- Unknown API paths return `404`; live validation confirmed `/api/v1/not-found-qa-20261221` returned `404`.
- The Web UI is a single-page application served from `/app/static/index.html`; client-side routes such as `/settings`, `/data`, and `/portfolio` return the HTML shell and render after JavaScript loads.

## Storage and Persistence

The deployment uses three `1Gi` ReadWriteOnce claims on `openebs-backup`, for `3Gi` total:

- **Application data (`vn-appvn-data-<app-name>-0`)**: Mounted at `/app/data`. Holds the SQLite database `stock_analysis.db`, the administrator password hash `.admin_password_hash`, the session signing secret `.session_secret`, the seeded `runtime.env`, and market/screening caches.
- **Logs (`vn-appvn-logs-<app-name>-0`)**: Mounted at `/app/logs`. Holds general and debug logs written by the logging configuration.
- **Reports (`vn-appvn-reports-<app-name>-0`)**: Mounted at `/app/reports`. Holds generated report outputs when report export features run.

Live validation replaced the application Pod while keeping all three claims attached, then confirmed that `/api/v1/auth/status` retained `passwordSet: true` and `/api/v1/stocks/watchlist` still returned `600519`. Because the password hash and session secret live on `/app/data`, existing sessions remained valid after the replacement.

Deleting the Instance removes the StatefulSet together with its derived PVCs. Back up all three claims before deletion. For recovery, keep `/app/data` consistent with the logs and reports, and verify that `/app/data/stock_analysis.db`, `/app/data/.admin_password_hash`, and `/app/data/.session_secret` are restored with ownership readable by UID/GID `1000`.

## Scaling

This template fixes the StatefulSet at one replica with `minReplicas` and `maxReplicas` both set to `1`. The application uses embedded SQLite plus three ReadWriteOnce volumes and keeps authentication and task queues inside the process, so replicas cannot safely share the data volume. Run one replica per Instance; for isolated workloads or teams, deploy a separate template Instance with its own storage.

Scale vertically through Canvas resource cards or by updating the StatefulSet resources and rolling the Pod. The verified low-load baseline is requests `300m` CPU / `51Mi` memory with limits `3` CPU / `512Mi` memory for the application container, and requests `50m` CPU / `12Mi` memory with limits `500m` CPU / `128Mi` memory for `seed-runtime-env`. Tune one dimension at a time and repeat cold start, first-password setup or login, watchlist and history reads, a Pod replacement, and a 60-second stability sample while checking OOM events, restarts, readiness flaps, and CFS throttling.

The `512Mi` memory profile passed low-load Web/API validation. Upstream guidance recommends `1Gi` or more for full stock analysis, market review, multi-stock batches, or scheduled analyzer runs, and `2Gi+` for larger workloads. Raise memory one ladder tier at a time (for example to `1024Mi` or `2048Mi`) and lower `MAX_WORKERS` when running under constrained memory. Each claim starts at `1Gi`; expand storage when SQLite history, logs, or report files grow, or take a coordinated backup and restore into larger claims when the storage class does not support online expansion.

## Troubleshooting

### Startup logs warn about unconfigured AI, search, or notification providers

The template intentionally ships no provider credentials. A fresh deployment logs warnings such as `未配置任何可用的 AI 模型接入`, `未配置 Tushare Token`, `未配置搜索引擎能力`, and `未配置通知渠道`. These warnings do not block `/api/health`, login, watchlist, or history; they explain why AI analysis, news enrichment, or push delivery is inactive.

Open **Settings** and configure at least one LLM provider, then optionally add search, Tushare/Longbridge, and notification credentials. After saving, verify the logs and retry an analysis request:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 | grep -i -E 'model|llm|provider|error|warning'
curl -fsS https://<app-host>.<Sealos domain>/api/health
curl -fsS https://<app-host>.<Sealos domain>/api/v1/auth/status
```

### First-password setup, login, or password reset fails

Confirm the password contains at least 6 characters and both fields match. The page shows the initial setup form only while `/app/data/.admin_password_hash` is absent; after setup, `/login` asks for the existing password. Five failed attempts from one client IP within 300 seconds are rate-limited.

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- sh -c 'cat /app/data/runtime.env; ls -l /app/data/.admin_password_hash /app/data/.session_secret'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=240 | grep -i -E 'auth|login|password|session'
```

Keep `ADMIN_AUTH_ENABLED=true` in `/app/data/runtime.env` for public access. If the password is forgotten, run `kubectl -n <namespace> exec -it statefulset/<app-name> -c <app-name> -- python -m src.auth reset_password` and enter a new password twice. If the password file is corrupted, remove only `/app/data/.admin_password_hash` and reload `/login` to repeat first-password setup, or run the reset command instead.

### Pod crashes, becomes unready, or shows high CPU or memory use

In live tuning, a `256Mi` memory limit caused repeated crashes and a `500m` CPU limit produced `24.14%` CFS throttling; `2` CPU also failed the 70% headroom rule. Use the tested `3` CPU / `512Mi` profile for low-load Web/API operation, and raise memory before running full AI analysis, market reviews, or multi-stock batches.

```bash
kubectl -n <namespace> get pod -l app=<app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --previous --tail=240
kubectl -n <namespace> top pod -l app=<app-name> --containers
```

Check that all three PVCs are `Bound`; SQLite cannot start if `/app/data` is missing. Raise the container limits to the next Sealos ladder tier, then repeat cold start, login, watchlist/history checks, and a 60-second sampling window. Persistent restarts after a resources change usually indicate memory pressure or an invalid provider configuration in `runtime.env`.

### Watchlist, password, or history disappears after a Pod replacement

Persistent data depends on the `/app/data` claim. Confirm the StatefulSet mounts `vn-appvn-data` at `/app/data` and inspect the Pod and PVC events:

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pvc vn-appvn-data-<app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120 | grep -i -E 'sqlite|database|permission|read-only'
```

Look for `Database initialization completed: sqlite:////app/data/stock_analysis.db` in the logs. If the claim was deleted or recreated, restore the `/app/data` backup, including `stock_analysis.db`, `.admin_password_hash`, `.session_secret`, and `runtime.env`, before starting the Pod. Avoid pointing two replicas at the same ReadWriteOnce claim.

### Market data, news search, or notifications fail

Free AkShare, Baostock, and YFinance sources can be rate-limited or blocked by upstream providers. Open **Data center** (`/data`) to inspect provider capabilities and priorities, and check the logs for upstream timeouts or HTTP errors. Configure token-based market data such as Tushare or Longbridge, and a search provider such as SerpAPI, Tavily, Bocha, Brave, MiniMax, or SearXNG for news enrichment. Verify outbound HTTPS connectivity from the Pod before changing application settings.

### Getting help

- [Daily Stock Analysis GitHub Issues](https://github.com/ZhuLinsen/daily_stock_analysis/issues)
- [Daily Stock Analysis Full Guide](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/full-guide_EN.md)
- [LLM Configuration Guide](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/docs/LLM_CONFIG_GUIDE_EN.md)
- [Daily Stock Analysis README](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/README.md)
- [Sealos documentation](https://sealos.io/docs)

## License

Daily Stock Analysis is licensed under the [MIT License](https://github.com/ZhuLinsen/daily_stock_analysis/blob/v3.37.0/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
