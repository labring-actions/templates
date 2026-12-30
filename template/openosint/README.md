# Deploy and Host OpenOSINT on Sealos

OpenOSINT is an open-source OSINT investigation agent and web workspace bundling 22 public-source intelligence tools, an entity graph store, a globe view, and optional AI chat. This Sealos template deploys OpenOSINT `2.44.0` as a single-replica StatefulSet with persistent `/data` storage, HTTP Basic authentication, Host-header protection, and Sealos-managed HTTPS Ingress.

![OpenOSINT official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openosint/website-screenshot.webp)

## About Hosting OpenOSINT

OpenOSINT runs its self-hosted FastAPI web interface (`openosint web`) inside the official `ghcr.io/openosint/openosint:2.44.0` container image, together with optional pip-installed reconnaissance helpers (`holehe`, `sherlock-project`, `sublist3r`). Saved API keys, the auto-generated login token (`config.env`), session history (`history/`), and the append-only SQLite entity graph (`graph.db`) live under `/data` (`OPENOSINT_HOME=/data`) on a `1Gi` `ReadWriteOnce` persistent volume.

On a public bind (`0.0.0.0:8080`), OpenOSINT enables HTTP Basic login (`OPENOSINT_REQUIRE_LOGIN=1`) and keeps active/noisy tools disabled until explicitly turned on in Settings. On first boot without `OPENOSINT_SETUP_TOKEN`, it generates a 64-character hexadecimal token, stores it in `/data/config.env` (`0600`), and prints it once in the Pod logs. Keyless tools such as DNS and IP intelligence work immediately without configuring an LLM or external API key; Anthropic, OpenAI-compatible endpoints, Ollama, and third-party lookup keys can be added from the web UI at any time.

## Common Use Cases

- **Domain and IP Intelligence**: Run passive DNS, SPF/DMARC, WHOIS, and IP geolocation/ASN lookups directly from the browser workspace.
- **Entity Graph Investigations**: Persist discovered relationships in the local SQLite graph store and explore, review, or export subgraphs at `/graph`.
- **Self-Hosted Security Research**: Keep saved provider keys, investigation metadata, and session history on your own persistent volume instead of a shared SaaS service.
- **Optional AI-Assisted Workflows**: Connect Anthropic, an OpenAI-compatible endpoint, or Ollama through **Settings** to orchestrate the 22 public-source tools with natural language.

## Dependencies for OpenOSINT Hosting

This template provisions a single-replica OpenOSINT StatefulSet, a `1Gi` `openebs-backup` persistent volume mounted at `/data`, a ClusterIP Service on port `8080`, a Sealos-managed HTTPS Ingress, and a Sealos App entry. No external database, Redis cache, or object storage bucket is required.

### Deployment Dependencies

- [OpenOSINT official website](https://openosint.tech) - Product overview, tools reference, and hosted Board information
- [OpenOSINT GitHub repository](https://github.com/OpenOSINT/OpenOSINT) - Source code, `Dockerfile`, `docker-compose.yml`, and MIT license
- [OpenOSINT documentation](https://openosint.tech/docs/) - Tool catalog, MCP server usage, and self-hosting guidance
- [OpenOSINT container package](https://github.com/OpenOSINT/OpenOSINT/pkgs/container/openosint) - Official `ghcr.io/openosint/openosint:2.44.0` image

## Implementation Details

**Architecture Components:**

- **OpenOSINT Server (`openosint`)**: Single-replica StatefulSet running `ghcr.io/openosint/openosint:2.44.0` on port `8080` with `automountServiceAccountToken: false` and the image's official entrypoint symlink (`ln -sf /data/.env /app/.env && exec openosint web --host 0.0.0.0 --port ${PORT:-8080} --no-browser --allow-remote`).
- **Persistent Volume (`vn-data`)**: `1Gi` `ReadWriteOnce` PVC (`openebs-backup`) mounted at `/data` (`config.env`, `graph.db`, and `history/`).
- **Service, Ingress & App**: ClusterIP Service exposes port `8080`; Sealos-managed HTTPS Ingress routes `/` with `proxy-body-size: 32m`, `300s` read/send timeouts, and registers a Sealos App entry pointing at the generated HTTPS URL.

**Configuration:**

- **Image**: `ghcr.io/openosint/openosint:2.44.0@sha256:0506387676b87c06e0b2c0c5cc7199eae9d6c5c4215b57d5fb732b41b0ba23a1`
- **Port**: `8080` (internal container and Service port, published publicly over Sealos HTTPS Ingress)
- **Public URL & host allowlist**: `OPENOSINT_ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` guards authenticated routes against DNS rebinding, and `OPENOSINT_TRUSTED_PROXY=true` declares the Sealos Ingress reverse proxy
- **Authentication**: `OPENOSINT_REQUIRE_LOGIN=1` enforces HTTP Basic authentication on pages, static assets, docs, and APIs (any username works; password is the generated 64-character hex `OPENOSINT_SETUP_TOKEN` printed once in Pod logs and persisted to `/data/config.env` with mode `0600`)
- **Paths & timezone**: `PORT=8080`, `OPENOSINT_HOME=/data`, `TZ=Asia/Shanghai`
- **Runtime user**: Default image user `root` (`uid=0`) so the entrypoint can maintain `/app/.env -> /data/.env` and write `0600` config files under `/data`
- **Health probes**: Startup, readiness, and liveness probes call `GET /api/health` on port `8080` (answered directly by `LoginMiddleware` with HTTP `200 {"status":"ok"}` without credentials)
- **First-boot behavior & optional keys**: No deployment inputs are required; the instance starts with passive tools enabled and no AI key configured. Optional LLM and OSINT provider keys are saved later through **Settings** into `/data/config.env`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenOSINT Server (`openosint`) | 100m | 1 | 25Mi | 256Mi | 1Gi (`/data`) |

Live validation on Sealos Cloud confirmed `/api/health` HTTP `200 {"status":"ok"}` (unauthenticated), `/` and wrong-password requests HTTP `401`, `/api/*` without `X-OpenOSINT-Request` HTTP `403`, unknown tool `POST /api/run/nonexistent_tool` and missing entity `GET /api/graph/entity?entity_id=nonexistent-qa-id` HTTP `404`, live `search_dns` (`example.com`, `0.64s`) and `search_ip` (`8.8.8.8`, `0.35s`) lookups, UI inspection across `/`, `/graph`, and `/docs/`, config persistence (`OPENAI_MODEL`, `OPENOSINT_ALLOW_ACTIVE`, and `OPENOSINT_SETUP_TOKEN` reloaded from `/data/config.env` across StatefulSet rollouts without regenerating the password), and zero errors or tracebacks in Pod logs; tuning raised CPU from `500m` (cold-start CFS throttled `58/244 = 23.77%`, `128.95Mi` RAM after tool runs) to `1` CPU (`1/98 = 1.02%` at `512Mi`) and lowered memory to `256Mi`, measuring `118.19Mi` cold-start RAM (`1/89 = 1.12%` throttled) and `138.75Mi` RAM across a `64.9s` steady window (`79` HTTP `200` requests, `+0/314` new CFS throttled periods, `~18.9m` avg CPU, `oom=0`, `restarts=0`).

## Why Deploy OpenOSINT on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying OpenOSINT on Sealos gives you:

- **One-Click Deployment**: Launch `openosint:2.44.0` with persistent `/data` storage, login protection, and Host-header checks without maintaining a Docker host or reverse proxy.
- **Pay-As-You-Go Resources**: Run on the measured `1` CPU / `256Mi` profile (steady RAM around `139Mi`) and adjust compute only when adding heavier concurrent scans.
- **Automatic HTTPS**: Sealos provisions managed TLS certificates automatically so HTTP Basic credentials are sent only over HTTPS.
- **Persistent Volume**: Keep `/data/config.env`, `/data/graph.db`, and `/data/history/` safe across Pod restarts and upgrades on a `1Gi` `openebs-backup` PVC.
- **Canvas & AI Dialog Operations**: Read the first-boot login password from Pod logs, inspect resource usage, expand storage, and manage rollouts inside Sealos Canvas.

## Deployment Guide

1. Open the [OpenOSINT template](https://sealos.io/products/app-store/openosint) and click **Deploy Now**.
2. Review the default settings (no required inputs; `OPENOSINT_SETUP_TOKEN` is generated automatically on first boot) and start deployment.
3. Wait 2-3 minutes until the OpenOSINT StatefulSet reports Ready (`1/1`) in Sealos Canvas.
4. Open the Pod logs in Sealos Canvas, copy the generated password printed once on first boot, open the generated HTTPS URL, and sign in.

## Login and Access

OpenOSINT protects every page, static asset, docs route, and API endpoint (except unauthenticated `GET /api/health`) with HTTP Basic authentication:

1. In **Sealos Canvas**, open the `openosint-*` StatefulSet -> **Logs** and locate:
   `[*] Generated the password of this instance (any user name): <64-hex-token>`
2. Open `https://<app_host>.<domain>/`. Enter **any username** (for example `admin`) and paste that 64-character hexadecimal token as the **password**.
3. Click **I have authorization — continue** on the authorized-use dialog to enter the workspace.
4. **Core views & APIs**: Use **Chat** (`/`), **Globe**, **Graph** (`/graph`), **Docs** (`/docs/`), and **Settings** (to save Anthropic, OpenAI-compatible, or third-party OSINT API keys into `/data/config.env`, or toggle active tools). Browser scripts automatically add `X-OpenOSINT-Request: 1` for `/api/*` requests; direct `curl` calls must pass `-H 'X-OpenOSINT-Request: 1'` along with HTTP Basic credentials.
5. **Expected unauthenticated/negative responses**: Unauthenticated `GET /api/health` returns `200 {"status":"ok"}`; unauthenticated `/` or wrong passwords return `401`; authenticated `/api/*` without `X-OpenOSINT-Request` returns `403`; `POST /api/run/nonexistent_tool` and `GET /api/graph/entity?entity_id=<missing>` return `404`. Catch-all SPA routing returns `200` HTML for unknown frontend paths.
6. **Password recovery**: The generated token is saved in `/data/config.env` (`OPENOSINT_SETUP_TOKEN=...`). Open a terminal inside the Pod in Sealos Canvas to inspect it, or delete the `OPENOSINT_SETUP_TOKEN` line from `/data/config.env` and restart the StatefulSet so a fresh token is generated and printed in the logs (or set a strong `OPENOSINT_SETUP_TOKEN` env var generated via `openssl rand -hex 32`).

## Scaling

Keep OpenOSINT at `1` replica because `config.env`, `history/`, and the SQLite entity graph (`graph.db`) reside on a single `ReadWriteOnce` `/data` volume (`1Gi`), and the in-process rate limiter runs inside the single Python process. If you store large graphs or run concurrent active lookups (`sherlock`, `holehe`, `sublist3r`), scale vertically in Sealos Canvas to `2` CPU / `512Mi` and expand the `vn-data` PVC as needed.

## Troubleshooting

### Forgot the first-boot password or need to rotate it

OpenOSINT prints the auto-generated `OPENOSINT_SETUP_TOKEN` only once on initial creation. To read or rotate it, exec into the `openosint-*` Pod via Sealos Canvas to check `/data/config.env`, or remove the `OPENOSINT_SETUP_TOKEN` line and restart so a new password is generated and logged.

### Direct API calls return HTTP `403`

Every authenticated `/api/*` endpoint enforces `X-OpenOSINT-Request: 1` to block cross-site browser requests, and `RequestGuardMiddleware` validates the `Host` header against `OPENOSINT_ALLOWED_HOSTS`. Include `-H 'X-OpenOSINT-Request: 1'` in `curl`/SDK calls and add any custom domain to `OPENOSINT_ALLOWED_HOSTS` (comma-separated).

### Container exits mentioning a weak `OPENOSINT_SETUP_TOKEN`

If you override `OPENOSINT_SETUP_TOKEN` manually, OpenOSINT rejects passwords shorter than 32 characters, missing letters or digits, or containing characters outside `[A-Za-z0-9_-]`. Remove the override to auto-generate one, or supply the output of `openssl rand -hex 32`.

### Additional Support

- [OpenOSINT Documentation](https://openosint.tech/docs/)
- [OpenOSINT GitHub Issues](https://github.com/OpenOSINT/OpenOSINT/issues)

## License

This Sealos template is provided under the template repository license. Upstream OpenOSINT is licensed under the MIT License.
