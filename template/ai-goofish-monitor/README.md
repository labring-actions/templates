# Deploy and Host AI Goofish Monitor on Sealos

AI Goofish Monitor is a self-hosted multi-task Goofish (Xianyu) monitoring and AI vision analysis platform with a Vue web dashboard, headless Playwright Chromium crawler, task scheduler, and WebSocket live logs. This Sealos template deploys the digest-pinned GHCR container as one StatefulSet with persistent storage, auto-generated admin credentials, and separate HTTP and WebSocket Ingress routes.

![AI Goofish Monitor English dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ai-goofish-monitor/website-screenshot.webp)

## About Hosting AI Goofish Monitor

The deployment creates one single-replica StatefulSet running `ghcr.io/usagi-org/ai-goofish`, three `1Gi` ReadWriteOnce claims mounted at `/app/data` (SQLite database), `/app/state` (login cookies), and `/app/images`, one ClusterIP Service, two TLS Ingress rules (`/` for HTTP and `/ws` for WebSocket updates), and one Sealos App entry.

Live Sealos validation confirmed that the Pod rolled out cleanly in 69 seconds with zero restarts, `/health` returned HTTP `200` (`{"status":"healthy"}`), `wss://<host>/ws` accepted live connections, signing in with `admin` and the generated `WEB_PASSWORD` opened the English **Dashboard**, and **Tasks**, **Accounts**, **Results**, **Logs**, and **Settings** all loaded cleanly.

## Common Use Cases

- **Automated listing monitoring**: Run scheduled keyword and region searches against Goofish (Xianyu) using headless Chromium.
- **AI vision evaluation**: Connect any OpenAI-compatible Vision API to filter and summarize matched listings automatically.
- **Live web dashboard and alerts**: Track active tasks, price history, recommendation results, and live logs from one web console.
- **Persistent cookies and data**: Retain SQLite records, saved login states, and cached images across Pod replacements.

## Dependencies for AI Goofish Monitor Hosting

- A Sealos workspace able to schedule one StatefulSet (`1` CPU / `512Mi` limit) with three `1Gi` ReadWriteOnce claims on `openebs-backup`.
- Optional OpenAI-compatible Vision API credentials (`openai_api_key`, `openai_base_url`, `openai_model_name`) for AI listing evaluation. These can be passed at deployment time or configured later under **Settings**.
- A Goofish (Xianyu) login state exported via the browser extension or account manager when scraping authenticated searches.

### Deployment Dependencies

- [AI Goofish Monitor GitHub repository](https://github.com/Usagi-org/ai-goofish-monitor) - Source code, documentation, and setup guides.
- [Official Docker Compose file](https://github.com/Usagi-org/ai-goofish-monitor/blob/master/docker-compose.yaml) - Upstream runtime contract for port `8000`, SQLite path, and volumes.
- [AI Goofish Monitor GitHub issues](https://github.com/Usagi-org/ai-goofish-monitor/issues) - Upstream bug reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/ai-goofish-monitor`)**: Declares metadata, icon, screenshot, README URLs, `ai` and `tool` categories, generated `app_name`, `app_host`, and `web_password`, and optional AI Vision API inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica workload running `ghcr.io/usagi-org/ai-goofish@sha256:3a22ccea70aefbd5f1a62e2595113a13ec1f6ad5c4f1b9311cca95cda4bd6f30` with `tini` and `uvicorn` on port `8000/tcp`.
- **Persistent Claims (`vn-appvn-data`, `vn-appvn-state`, `vn-appvn-images`)**: Three `1Gi` ReadWriteOnce claims on `openebs-backup` holding the SQLite database (`/app/data/app.sqlite3`), saved session states (`/app/state`), and downloaded item images (`/app/images`).
- **Service & Ingresses**: ClusterIP Service mapping `80/tcp` to container port `8000/tcp`, root HTTP Ingress (`/`), and WebSocket Ingress (`/ws`, `backend-protocol: WS`, 3600s timeouts).
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Port**: `ghcr.io/usagi-org/ai-goofish@sha256:3a22ccea70aefbd5f1a62e2595113a13ec1f6ad5c4f1b9311cca95cda4bd6f30`, listening on `8000/tcp`.
- **Database & Crawler Flags**: `APP_DATABASE_FILE=/app/data/app.sqlite3`, `RUN_HEADLESS=true`, `LOGIN_IS_EDGE=false`, `PCURL_TO_MOBILE=true`.
- **Authentication**: `WEB_USERNAME=admin` and auto-generated 24-character `WEB_PASSWORD` (`${{ defaults.web_password }}`).
- **Optional AI Inputs**: `openai_api_key`, `openai_base_url`, and `openai_model_name` map to `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL_NAME`.
- **Health Probes**: Startup (`5s`), readiness (`10s`), and liveness (`30s`) call `GET /health` on port `http`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AI Goofish Monitor StatefulSet | 100m | 1 | 51Mi | 512Mi | 3 × 1Gi RWO (`/app/data`, `/app/state`, `/app/images`) |

Live Sealos cgroup sampling on `1` CPU / `512Mi` recorded `0/206` throttled CFS periods (`0%`), `65.4MiB` idle memory usage (`68616192` bytes), zero OOM events, and zero restarts. The `512Mi` limit provides headroom for headless Playwright Chromium runs.

## Why Deploy AI Goofish Monitor on Sealos?

- **One-click deployment**: Provision the container, persistent volumes, HTTPS Ingress, and WebSocket routing from one template on [Sealos](https://sealos.io).
- **Pre-installed headless Chromium**: Playwright Chromium ships inside the image so no local browser setup is required.
- **Automatic admin password**: Replaces upstream `admin123` with a randomly generated `WEB_PASSWORD` on every deployment.
- **Persistent state**: Retains SQLite tasks, account cookies, and cached images across Pod replacements.
- **Pay-as-you-go scaling**: Start from `100m / 51Mi` requests and resize directly from Canvas as task count grows.

## Deployment Guide

1. Open the [AI Goofish Monitor template](https://sealos.io/products/app-store/ai-goofish-monitor) and click **Deploy Now**.
2. Optionally supply `openai_api_key`, `openai_base_url`, and `openai_model_name` for AI vision analysis, or configure them later in **Settings**.
3. Submit the deployment. A typical deployment completes in 2-3 minutes once the image is pulled.
4. Wait for the StatefulSet to reach `1/1 Running` with `0` restarts and confirm all three PVCs are `Bound`.
5. Retrieve the generated `WEB_PASSWORD` environment variable from the StatefulSet details in Canvas.
6. Open the public HTTPS URL, switch the UI language to **English** or **中文**, and sign in with username `admin` and `WEB_PASSWORD`.
7. Navigate through **Dashboard**, **Tasks**, **Accounts**, **Results**, **Logs**, and **Settings** to confirm normal operation.

## Login and Access

AI Goofish Monitor enforces administrator login on `/login` (`WEB_USERNAME=admin`, auto-generated 24-character `WEB_PASSWORD`).

1. In Sealos Canvas, open your AI Goofish Monitor StatefulSet and copy the generated `WEB_PASSWORD` environment variable (do not share it publicly).
2. Open `https://<app_host>.<Sealos domain>/login`.
3. Optionally toggle **English** or **中文** at the top of the login card.
4. Enter username `admin` and paste `WEB_PASSWORD`, then click **Sign In**.
5. To rotate credentials, update `WEB_PASSWORD` in Canvas and let the StatefulSet roll out.

## Using AI Goofish Monitor

### Dashboard, Tasks, and Accounts

After login, **Dashboard** displays active task counts, scanned items, AI recommendations, and recent live activity. Open **Accounts** to import Goofish login states, **Tasks** to define monitoring keywords and schedules, **Results** to inspect matched items, and **Logs** to monitor real-time crawler output over `/ws`.

### Configuring AI Analysis

If you left the optional AI inputs empty at deploy time, open **Settings** in the web UI (or set `OPENAI_API_KEY`, `OPENAI_BASE_URL`, and `OPENAI_MODEL_NAME` in Canvas) with a vision-capable model endpoint.

## Storage and Persistence

Three `1Gi` ReadWriteOnce claims persist runtime state: `/app/data` stores `app.sqlite3` and task metadata, `/app/state` stores browser login states, and `/app/images` stores downloaded item thumbnails. Replacing the Pod preserves all three volumes. Back up `/app/data` and `/app/state` periodically if you manage long-running monitoring tasks.

## Scaling

This template fixes AI Goofish Monitor to `1` replica because SQLite and the built-in task scheduler operate inside a single container with `ReadWriteOnce` volumes. Scale vertically by increasing CPU and memory one Sealos tier at a time when running multiple concurrent Playwright browser tasks.

## Troubleshooting

### AI features log a missing OpenAI configuration warning

On a fresh install with empty optional AI inputs, startup logs print a warning that `OPENAI_BASE_URL` and `OPENAI_MODEL_NAME` are unset. Core dashboard, scheduler, and WebSocket features continue running normally. Supply an OpenAI-compatible Vision API endpoint, key, and model name in **Settings** or Canvas to enable AI listing analysis.

### `GET /api/tasks` returns HTML when unauthenticated

Because the FastAPI app serves the SPA fallback on unmatched paths, browser navigation returns `index.html`. API calls require HTTP Basic credentials matching `WEB_USERNAME` and `WEB_PASSWORD`.

### Getting Help

- [AI Goofish Monitor GitHub repository](https://github.com/Usagi-org/ai-goofish-monitor)
- [AI Goofish Monitor GitHub issues](https://github.com/Usagi-org/ai-goofish-monitor/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

AI Goofish Monitor is licensed under the MIT License in the [AI Goofish Monitor GitHub repository](https://github.com/Usagi-org/ai-goofish-monitor). This Sealos template is distributed under the templates repository license.
