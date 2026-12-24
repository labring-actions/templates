# Deploy and Host GPT Researcher on Sealos

GPT Researcher is an autonomous AI research agent that searches the web and local documents to generate detailed reports with citations. This Sealos template deploys the digest-pinned `ghcr.io/assafelovic/gpt-researcher:3.8.1` image as a single-replica non-root StatefulSet with persistent volumes for uploaded documents and generated reports, HTTPS and WebSocket `/ws` Ingress routing, and origin-checked CORS/WebSocket defaults.

![GPT Researcher official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gpt-researcher/website-screenshot.webp)

## About Hosting GPT Researcher

The deployment runs one single-replica StatefulSet using `ghcr.io/assafelovic/gpt-researcher:3.8.1` as non-root user `gpt-researcher` (`UID/GID 1000`, `fsGroup: 1000`, `OnRootMismatch`), mounting two `1Gi` `openebs-backup` ReadWriteOnce volumes at `/usr/src/app/outputs` and `/usr/src/app/my-docs`. A ClusterIP Service maps port `80` to container port `8000`, one HTTPS Ingress publishes the FastAPI web UI and REST API, one WebSocket Ingress routes `/ws` with `3600s` timeouts, and a Sealos App entry opens the public URL. `CORS_ALLOW_ORIGINS` and `ALLOWED_WS_ORIGINS` are locked to the assigned Sealos origin, and `RESTRICT_CLIENT_MCP_STDIO` defaults to `true`.

Live Sealos validation tuned resources downward from `1` CPU / `1024Mi` (`125.3MiB` cold start, `0/94` throttled) and tested `500m/256Mi` (which throttled `51/120 = 42.5%` on cold start and `51/319 = 16.0%` after 60 seconds). At the final `1` CPU / `256Mi` allocation, cold start used `120.4MiB` (`126,251,008` bytes) with `0/95` (`0.00%`) throttled periods, a 60-second stability window held `120.5MiB` (`126,337,024` bytes) with `0/290` (`0.00%`) throttled periods, `/`, `/api/reports`, `/files/`, and `/.well-known/agent-discovery.json` returned HTTP `200`, authenticated-origin `wss://.../ws` connected cleanly, and uploaded files under `/usr/src/app/my-docs` persisted across Pod replacements.

## Common Use Cases

- **Autonomous web research reports**: Generate cited summary or detailed research briefs using any OpenAI-compatible LLM and Tavily or alternative retrievers.
- **Local document research**: Upload reference files via `/upload/` into persistent `/usr/src/app/my-docs` storage for grounded analysis.
- **Agent discovery and API integration**: Query `/api/reports`, `/files/`, and `/.well-known/agent-discovery.json` from internal workflows or automation tools.
- **Browser-accessible research console**: Monitor live WebSocket connection status, research history, report tone, source selection, and domain filters from one HTTPS page.

## Dependencies for GPT Researcher Hosting

- A Sealos workspace able to schedule one StatefulSet (`1` CPU / `256Mi` limit, `1Gi` ephemeral storage limit) with two `1Gi` `openebs-backup` ReadWriteOnce volumes.
- An LLM API key (such as OpenAI or a compatible endpoint) and a search retriever key (such as Tavily) to execute live research tasks.

### Deployment Dependencies

- [GPT Researcher official website](https://gptr.dev) - Product overview, benchmarks, and docs portal.
- [GPT Researcher GitHub repository](https://github.com/assafelovic/gpt-researcher) - Source code, releases, and container builds.
- [GPT Researcher Dockerfile](https://github.com/assafelovic/gpt-researcher/blob/v3.8.1/Dockerfile) - Non-root container image, Chromium/Firefox scrapers, and default runtime command.

## Implementation Details

### Architecture Components

- **StatefulSet (`${{ defaults.app_name }}`)**: Runs `ghcr.io/assafelovic/gpt-researcher:3.8.1` with Uvicorn (`--workers 1`) serving the FastAPI API, WebSocket handler (`/ws`), and bundled static web UI on TCP `8000`.
- **Persistent volumes (`openebs-backup`, `ReadWriteOnce`)**: Two `1Gi` claims mounted at `/usr/src/app/outputs` (`vn-usrvn-srcvn-appvn-outputs`) and `/usr/src/app/my-docs` (`vn-usrvn-srcvn-appvn-myvn-docs`).
- **Service (`${{ defaults.app_name }}`)**: ClusterIP forwarding port `80` to container port `8000` (`http`).
- **HTTP Ingress (`${{ defaults.app_name }}`)**: Managed TLS HTTPS endpoint on `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `32m` upload limit and `300s` timeouts.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: Dedicated `backend-protocol: WS` route on `/ws` with `3600s` read/send timeouts for live streaming research progress.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Image**: `ghcr.io/assafelovic/gpt-researcher:3.8.1@sha256:084b918906584d7096ee2d3f79d901f1d53d8071850ddf71221cb86a208eb787`.
- **Optional inputs**: `openai_api_key` (`OPENAI_API_KEY`) and `tavily_api_key` (`TAVILY_API_KEY`) default to empty strings so the UI boots immediately and keys can be added later.
- **Server and logging**: `HOST=0.0.0.0`, `PORT=8000`, `WORKERS=1`, `LOG_TO_FILE=false`, `LOGGING_LEVEL=INFO`, `TZ=Asia/Shanghai`, and `DOC_PATH=/usr/src/app/my-docs`.
- **WebSocket and CORS hardening**: `CORS_ALLOW_ORIGINS` and `ALLOWED_WS_ORIGINS` match `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`; `RESTRICT_CLIENT_MCP_STDIO` is set to `'true'`.
- **Runtime user and security**: Runs as `gpt-researcher` (`UID/GID 1000`) with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `automountServiceAccountToken: false`, `enableServiceLinks: false`, and `terminationGracePeriodSeconds: 30`.
- **Health probes**: Startup (`5s/5s/36`), readiness (`10s/5s/3`), and liveness (`30s/5s/3`) probe HTTP GET `/` on port `http`.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| GPT Researcher (`${{ defaults.app_name }}`) | `100m` | `1` | `25Mi` | `256Mi` | `1Gi` `/usr/src/app/outputs` + `1Gi` `/usr/src/app/my-docs` (`openebs-backup`), `256Mi/1Gi` ephemeral |

Live Sealos validation measured `120.4MiB` memory with `0/95` (`0.00%`) CFS throttled periods on cold start and `120.5MiB` with `0/290` (`0.00%`) after a 60-second stability window at `1` CPU / `256Mi` (compared with `42.5%` cold-start throttling at `500m/256Mi`), with zero OOM kills and zero restarts.

## Why Deploy GPT Researcher on Sealos?

- **One-click deployment**: Launch GPT Researcher with persistent document/report volumes, HTTPS, and dedicated `/ws` WebSocket routing from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Runs as a non-root StatefulSet with `fsGroup` ownership and explicit CORS/WebSocket origin restrictions.
- **Pay-as-you-go resources**: Requests only `100m` CPU and `25Mi` memory while providing `1` CPU / `256Mi` headroom for fast Python startup.
- **Persistent storage**: Keeps uploaded documents and generated reports under `/usr/src/app/my-docs` and `/usr/src/app/outputs` across Pod replacements.

## Deployment Guide

1. Open the [GPT Researcher template](https://sealos.io/products/app-store/gpt-researcher) and click **Deploy Now**.
2. Optionally enter `openai_api_key` and `tavily_api_key`, or leave both blank to verify the UI first and add provider keys later.
3. A typical deployment completes in 2-3 minutes once the image finishes pulling. Confirm the StatefulSet reaches `1/1 Running` with `0` restarts and both `openebs-backup` PVCs are `Bound`.
4. Open the generated HTTPS App URL to reach the GPT Researcher web console.
5. Click **Start Researching** to jump to the research form, choose report type, tone, source (`The Web` or local documents), and maximum search results, or open **Status** and **History** in the top bar.

## Access and Security

GPT Researcher's default web server has no built-in user login (`/.well-known/agent-discovery.json` reports `"auth":"none"`). `CORS_ALLOW_ORIGINS` and `ALLOWED_WS_ORIGINS` restrict browser API and WebSocket access to your Sealos origin, and `RESTRICT_CLIENT_MCP_STDIO=true` blocks client-supplied local MCP commands. For team or sensitive use, place an authentication proxy (such as OAuth2 Proxy or Basic Auth) in front of the public hostname.

## Using GPT Researcher

### Research Form, Uploads, and WebSockets

- **Local documents**: POST files to `/upload/` or select local document sources from the form; files are persisted under `/usr/src/app/my-docs` and listed at `/files/`.
- **Live updates**: Browser sessions stream progress over `wss://<app_host>.<Sealos domain>/ws` routed through the dedicated WebSocket Ingress.
- **Reports**: Completed reports and JSON logs live under `/usr/src/app/outputs` and are served through `/api/reports`.

## Storage and Persistence

Persistent state resides on two `1Gi` `openebs-backup` ReadWriteOnce claims: `/usr/src/app/outputs` (generated reports and JSON logs) and `/usr/src/app/my-docs` (uploaded source documents). Live Pod replacements confirmed `sealos-gptr-qa.txt` uploaded via `/upload/` remained listed by `/files/` across container upgrades.

## Scaling

GPT Researcher runs local file storage (no database) on two `ReadWriteOnce` volumes with `WORKERS=1`, so this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`). Do not scale horizontally across multiple Pods.

If you run browser-heavy scraping (`chromium`/`firefox` bundled in the image) or export large PDFs/DOCX files:

- Raise memory limits in Sealos Canvas from `256Mi` to `512Mi` or `1024Mi` (and CPU to `2` if concurrent jobs run).
- Expand `/usr/src/app/outputs` or `/usr/src/app/my-docs` beyond `1Gi` if you retain large document collections or PDF archives.

## Troubleshooting

### WebSocket stays `Disconnected` or returns `403`

Confirm `ALLOWED_WS_ORIGINS` and `CORS_ALLOW_ORIGINS` match your exact `https://<app_host>.<Sealos domain>` origin and the `${{ defaults.app_name }}-ws` Ingress routes `/ws` with `nginx.ingress.kubernetes.io/backend-protocol: WS`.

### Research jobs fail with missing API key errors or high memory use

Supply `OPENAI_API_KEY` and `TAVILY_API_KEY` (or compatible provider variables) in Sealos app environment variables, and raise memory from `256Mi` to `512Mi` or `1024Mi` if headless Chromium/Firefox scraping increases RAM usage.

### Getting Help

- [GPT Researcher Documentation](https://gptr.dev)
- [GPT Researcher GitHub Issues](https://github.com/assafelovic/gpt-researcher/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

GPT Researcher is released under the [Apache-2.0 License](https://github.com/assafelovic/gpt-researcher/blob/main/LICENSE).
