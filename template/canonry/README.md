# Deploy and Host Canonry on Sealos

Canonry is a self-hosted AI visibility, SEO research, and Agent Readiness workspace for tracking brand mentions, source citations, competitor gaps, and website readiness for AI crawlers. This Sealos template runs the digest-pinned production image as a hardened single-replica StatefulSet, persists SQLite data and generated configuration on a `1Gi` ReadWriteOnce volume, publishes a public HTTPS dashboard through a TLS Ingress, and initializes a random root API key for first-run setup.

![Canonry official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/canonry/website-screenshot.webp)

## About Hosting Canonry

Canonry combines an AI answer monitoring workspace, technical Agent Readiness audits, SEO research, and a shared REST API used by the dashboard, CLI, MCP server, and built-in Aero analyst. AI Visibility measures whether an answer names a brand and whether its cited sources link to the brand's domain, compares competitors across answer engines, and preserves the answer evidence for review. Agent Readiness crawls a public website for crawler access, structured data, `llms.txt`, extractable content, and internal-link problems; it works without any model provider key. Optional integrations add Google Search Console, Bing Webmaster Tools, Google Analytics 4, server traffic, ads, WordPress, DataForSEO, and other sources as the operator configures them.

Canonry is a single-tenant deployment: one instance serves one operator or team, and unrelated teams should use separate instances. Upstream publishes the product at `https://canonry.ai` and the source at `https://github.com/Canonry/canonry`. This template uses image `ghcr.io/yangchuansheng/canonry:7.201.2-05b5d8b@sha256:e0664d94c61ea51e02b1e7176a441682aaccd4433a69913a58e5df6316b5658b`, built from commit `05b5d8becc9d3265376c0e1043639d1412e877b5` on Node 26.12.1. The server listens on port `4100` and runs as non-root UID/GID `1000:1000`.

The default topology needs no external database, Redis, or object storage. The init container runs `canonry bootstrap`, creates `/data/canonry/config.yaml` and `/data/canonry/data.db`, injects the generated public URL into `publicUrl`, and writes the generated root API key. Live validation on 2026-12-22 in Sealos namespace `ns-pt2kqczm` completed the first-run password setup, password login, project creation and update, Agent Readiness scan, crawl readback, and a fresh Pod replacement on the final `3` CPU / `512Mi` profile. The crawl fetched `100` pages, recorded `3,801` internal links, completed in `50.53` seconds, and produced an aggregate score of `83`; the project and crawl evidence remained after the Pod was replaced.

## Common Use Cases

- **AI search visibility monitoring**: Track whether ChatGPT, Claude, Gemini, Perplexity, OpenRouter, search answer services, or local models mention your brand and cite your domain, then compare competitors by query and engine.
- **Agent Readiness and technical AEO audits**: Crawl a public site to find crawlability, structured-data, `llms.txt`, content-extraction, and internal-link issues without spending model-provider credits.
- **Self-hosted SEO operations workspace**: Keep projects, query tracking, crawl evidence, website findings, and analysis on a persistent volume under your own namespace and public hostname.
- **Agent-driven research and reporting**: Connect coding agents or automation through the REST API, CLI, or MCP tools to inspect saved evidence, propose fixes, and rerun checks under controlled credentials.
- **Private single-team deployment**: Run one instance for one brand portfolio or agency team with a generated root API key, dashboard password, SQLite persistence, and no external database dependency.

## Dependencies for Canonry Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica StatefulSet, one ClusterIP Service, one TLS Ingress, one App entry, one ConfigMap, and one `1Gi` ReadWriteOnce PVC. The validated profile requests `300m` CPU and `51Mi` memory for the main container and `50m` CPU and `12Mi` memory for the init container, with limits of `3` CPU / `512Mi` and `500m` / `128Mi`.
- The namespace's `openebs-backup` StorageClass or a compatible replacement. The StatefulSet claim template is named `vn-datavn-canonry` and creates PVC `vn-datavn-canonry-<app-name>-0`, mounted at `/data/canonry`.
- Outbound HTTPS egress to audited public websites for Agent Readiness crawls, and to any model provider, search service, or analytics integration you connect later. Core dashboard, project, SQLite, and Agent Readiness functions need no external API keys.
- A modern browser with JavaScript support for the Canonry dashboard. Public HTTPS access is terminated at the Sealos Ingress using `${{ SEALOS_CERT_SECRET_NAME }}`.
- Optional provider credentials for AI Visibility, research, SEO data, ads, analytics, email, or publishing integrations. The template ships without provider keys; configure them in Dashboard Settings or the in-Pod `node /app/bin/canonry.mjs settings provider` command.
- Kubernetes access to read or update the `1Gi` PVC and exec into the Pod when retrieving the generated root API key or resetting the dashboard password.

### Deployment Dependencies

- [Canonry official website](https://canonry.ai) — Product overview, hosted service information, and links to documentation.
- [Canonry GitHub repository](https://github.com/Canonry/canonry) — Source code, releases, issues, and platform documentation.
- [Canonry README](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/README.md) — Feature overview, supported engines, provider setup, CLI examples, and Agent Readiness workflows.
- [Official Dockerfile](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/Dockerfile) — Node 26.12.1 build, production packaging, `/data/canonry` defaults, port `4100`, and health check.
- [Deployment guide](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/deployment.md) — Docker deployment, reverse-proxy requirements, first-run password rules, and `CANONRY_CONFIG_DIR`.
- [Architecture guide](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/architecture.md) — Dashboard, scheduler, job runner, Aero, provider adapters, and SQLite storage.
- [CLI reference](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/skills/canonry/references/canonry-cli.md) — Project, Agent Readiness, provider, schedule, and API key commands.
- [MCP guide](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/mcp.md) — Connecting Claude Code, Codex, and other MCP clients to a Canonry instance.
- [MIT license](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/LICENSE) — Upstream license for Canonry.
- [Canonry issues](https://github.com/Canonry/canonry/issues) — Upstream bug reports, feature requests, and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/canonry`)**: Declares the Canonry title, official website, Git repository, author `Canonry`, bilingual descriptions and README links, logo, website screenshot, `ai` and `tool` categories, generated `app_name` and `app_host`, and the generated `canonry_api_key` root credential.
- **Bootstrap ConfigMap (`${{ defaults.app_name }}`)**: Stores the `vn-optvn-startvn-canonry` shell script, mounted read-only at `/opt/init-canonry/vn-optvn-startvn-canonry` inside the init container. The script runs `node /app/bin/canonry.mjs bootstrap` with `CANONRY_CONFIG_DIR=/data/canonry`, then appends `publicUrl: https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` when no `publicUrl` entry exists.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, a 30-second termination grace period, `automountServiceAccountToken: false`, `runAsNonRoot: true`, UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Init container (`init-canonry`)**: Uses the same pinned image and runs `/bin/sh /opt/init-canonry`. It receives `HOME=/data/canonry`, `CANONRY_CONFIG_DIR=/data/canonry`, and the generated `CANONRY_API_KEY`, creates or updates the SQLite configuration, exits successfully before the main container starts, and shares the persistent volume.
- **Application container (`${{ defaults.app_name }}`)**: Runs `node /app/bin/canonry.mjs serve --host 0.0.0.0 --port 4100` as non-root UID/GID `1000`, listens on named port `http` (`4100`), serves the dashboard, REST API, scheduler, job runner, and MCP-facing functionality, and exposes `HOME=/data/canonry`, `CANONRY_CONFIG_DIR=/data/canonry`, `CANONRY_PORT=4100`, and `CANONRY_AGENT_PROMPT_ONLY=true`.
- **Persistent volume claim template (`vn-datavn-canonry`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, mounts at `/data/canonry`, and creates `vn-datavn-canonry-<app-name>-0`. It stores both `/data/canonry/data.db` and `/data/canonry/config.yaml`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`4100`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, a `32m` request-body limit, 64k client-body and proxy buffers, 64k header buffers with four 128k large client headers, 300-second proxy read/send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Canonry` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: One StatefulSet, one init container, one main container, one `volumeClaimTemplates` entry, one PVC, one ClusterIP Service, one TLS Ingress, one ConfigMap, and one App entry. The template creates no Secret, Job, sidecar, database cluster, ObjectStorageBucket, or HorizontalPodAutoscaler; the generated root API key is stored in `config.yaml` inside the PVC rather than in a Kubernetes Secret.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/canonry:7.201.2-05b5d8b@sha256:e0664d94c61ea51e02b1e7176a441682aaccd4433a69913a58e5df6316b5658b`, with `imagePullPolicy: IfNotPresent`. The image is based on `node:26.12.1-bookworm-slim`, matches upstream package version `7.201.2`, and includes the upstream `Dockerfile` entrypoint, health check, and runtime layout.
- **Generated names and root credential**: `app_name` and `app_host` both default to `canonry-${{ random(8) }}`. `canonry_api_key` defaults to `cnry_${{ random(32) }}` and is passed only to the init container as `CANONRY_API_KEY`; `bootstrap` stores it as `apiKey` in `/data/canonry/config.yaml`. Treat the Template CR and PVC as sensitive because the root key grants full instance access. The public URL is derived from `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, and the App URL uses the same expression.
- **Runtime environment and security**: The Pod sets `HOME=/data/canonry`, `CANONRY_CONFIG_DIR=/data/canonry`, `CANONRY_PORT=4100`, and `CANONRY_AGENT_PROMPT_ONLY=true`. Both containers drop all Linux capabilities and block privilege escalation; the Pod disables ServiceAccount token mounting, runs non-root UID/GID `1000:1000`, applies `RuntimeDefault` seccomp, and sets `fsGroup: 1000` for the PVC.
- **First-boot behavior**: With an empty PVC, the `init-canonry` init container runs `node /app/bin/canonry.mjs bootstrap`, creates `config.yaml` and `data.db`, creates the root API key, and then appends `publicUrl` if it is absent. The main container starts only after the init container exits `0`. Later Pod starts are idempotent and preserve the existing configuration and database; the init log reported `bootstrapped: true`, `status: unchanged`, and `changed: false` on a subsequent run.
- **SQLite and configuration storage**: `/data/canonry/data.db` stores projects, Agent Readiness crawl runs, scan pages, links, findings, settings, API key state, and dashboard sessions. `/data/canonry/config.yaml` stores `apiUrl`, `database`, the root `apiKey`, `publicUrl`, the dashboard password hash, provider settings, and runtime preferences. The `1Gi` volume at `/data/canonry` is the only mutable application mount; Node caches and temporary request data remain outside the persistent data contract.
- **Authentication and first-run password**: When Canonry binds to `0.0.0.0` and is reached through the Sealos proxy, the first-run form requires the install's root API key (`apiKey` in `config.yaml`) plus a dashboard password of at least `8` characters. The root key authenticates the one setup request and is not stored by the browser. Subsequent password sign-ins use `POST /api/v1/session` with a JSON body such as `{"password":"<dashboard-password>"}`; `GET /api/v1/session` reports whether the session is authenticated.
- **Password recovery**: On the sign-in screen, **Forgot password? Use API key** switches to an API-key login that opens the dashboard without changing the password. To clear the stored dashboard password, exec `node /app/bin/canonry.mjs dashboard reset-password` inside the Pod and restart the StatefulSet; the next visit shows the password creation form and asks for the root API key again. Shared-password browser sessions expire after 12 hours, while sessions are stored in SQLite across Pod restarts.
- **Aero and prompt-only mode**: `CANONRY_AGENT_PROMPT_ONLY=true` keeps the interactive Aero agent surfaces available while disabling the automatic `run.completed` wake-up. This prevents background Aero attempts when no model provider is configured. Aero, AI Visibility, and provider-backed research still require a configured model or provider key; Agent Readiness does not.
- **Agent Readiness and provider setup**: The template deliberately provides no provider credentials. `init-canonry` logs `AI Visibility needs an answer-engine provider. Agent Readiness does not.` and `providers: []`. Operators add provider credentials later in Dashboard Settings or with `node /app/bin/canonry.mjs settings provider <name> --api-key <key>` inside the Pod. Keep keys out of chat, template files, and shell history.
- **Health probes and runtime checks**: Startup, readiness, and liveness all call `GET /health` on named port `http` (`4100`). Startup runs every 5 seconds with a 5-second timeout and failure threshold 60 (up to 300 seconds); readiness runs every 10 seconds with a 5-second timeout and threshold 6; liveness runs every 30 seconds with a 5-second timeout and threshold 3. Live `/health` returned `{"status":"ok","service":"canonry","version":"7.201.2","mcp":{"status":"available","hosted":{"status":"unavailable","reason":"account-required"}}}`.
- **Public routes and APIs**: Verified routes include `/` for the dashboard and sign-in gate, `/api/v1/session` for password login and session state, `/api/v1/projects` for project lists, `/api/v1/projects/<project>` for project reads and updates, `/api/v1/projects/<project>/agent-readiness/runs` for scan queues and history, and `/api/v1/projects/<project>/agent-readiness/crawl` for stored crawl evidence. Anonymous requests to `/api/v1/projects` return HTTP `401`; bearer authentication with the root API key returns HTTP `200`; an unknown route returns HTTP `404`.
- **Ingress behavior**: HTTP redirects to HTTPS. The Ingress allows request bodies up to `32m`, sets 64k client-body and proxy buffers, configures 64k header buffers and four 128k large header buffers, sets 300-second proxy read/send timeouts, and applies a 30-day cache policy to JavaScript, CSS, and common image assets. A reverse proxy must preserve the public `Host` header; the generated `publicUrl` is written into `config.yaml` so Canonry accepts the public hostname.
- **Persistence and validation**: During live validation, a project named `sealos-qa` was created with canonical domain `canonry.ai`, renamed through `PATCH /api/v1/projects/sealos-qa`, scanned with `maxPages: 100` and `maxDepth: 1`, and verified after a Pod replacement. The scan returned `status: partial` because it reached the configured `100`-page budget; that status is expected for a bounded crawl. After Pod replacement, crawl readback still showed `pagesDiscovered: 100`, `pagesFetched: 100`, `internalLinks: 3801`, and `aggregateScore: 83`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Init container `init-canonry` | 50m | 500m | 12Mi | 128Mi | Shares `1Gi` ReadWriteOnce at `/data/canonry` |
| Canonry main container (`${{ defaults.app_name }}`) | 300m | 3 | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/data/canonry` (`vn-datavn-canonry-<app-name>-0`) |

Live tuning on 2026-12-22 used fresh Pod rollouts and cgroup sampling across a 100-page Agent Readiness scan. The `500m` CPU tier peaked at `0.5132` cores (`102.65%` of limit) with `32.16%` throttled CFS periods; `1` CPU peaked at `0.9953` cores (`99.53%`) with `16.08%` throttling; `2` CPU peaked at `1.2957` cores (`64.78%`) but recorded `85/590` throttled periods (`14.41%`), above the `10%` limit; `3` CPU / `1024Mi` passed with `1.4992` cores (`49.97%`), `456.09Mi` peak memory, and `5.48%` throttling. The final `3` CPU / `512Mi` profile cold-started in `7.58` seconds, completed the scan in `50.53` seconds, peaked at `1.6747` cores (`55.82%`) and `418.62Mi` memory, recorded `49/592` throttled CFS periods (`8.28%`), and passed with zero OOM kills, zero restarts, zero readiness flaps, and zero log errors. A `3` CPU / `256Mi` profile was OOMKilled during the scan. The init container passed cold start in `6.0` seconds with its `500m` / `128Mi` limit. These are the lowest passing measured tiers under the `70%` CPU headroom and `10%` CFS throttling rules.

## Why Deploy Canonry on Sealos?

- **One-click self-hosted workspace**: Create the StatefulSet, PVC, ConfigMap, Service, TLS Ingress, and App card from one reviewed template with generated HTTPS naming and a random root API key.
- **Zero external database dependency**: Store projects, crawl evidence, settings, and sessions in SQLite on the included `1Gi` PVC, with no separate PostgreSQL, Redis, or S3 stack to maintain.
- **Agent Readiness without credentials**: Start auditing site crawlability, structured data, `llms.txt`, extractable content, and internal links immediately after deployment, before adding any model provider key.
- **Agent-friendly interfaces**: Use the dashboard, REST API, CLI, and MCP tools against one shared SQLite-backed instance so operators and agents inspect the same evidence.
- **Hardened runtime**: Run as non-root UID/GID `1000:1000`, drop all capabilities, block privilege escalation, disable ServiceAccount tokens, and apply `RuntimeDefault` seccomp.
- **Public HTTPS and persistent storage**: Terminate TLS at the Sealos Ingress, generate a stable public host, and keep project data across Pod replacements.
- **Measured resource profile**: Start from the validated `300m` / `51Mi` requests and `3` CPU / `512Mi` limits that completed a real `100`-page crawl with measured CPU, memory, and CFS headroom.
- **Pay-as-you-go Kubernetes operations**: Inspect Pods, events, logs, PVC usage, Ingresses, and resource cards in Canvas or with `kubectl`, and resize CPU, memory, or storage as your crawl and visibility history grows.

## Deployment Guide

1. Open the [Canonry template](https://sealos.io/products/app-store/canonry) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. The template has no provider, database, or storage inputs; it generates `canonry_api_key` automatically. Pulling the pinned image, provisioning the `1Gi` volume, running `bootstrap`, and passing the startup probe typically completes in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, the PVC `vn-datavn-canonry-<app-name>-0` is `Bound`, and the Service, Ingress, ConfigMap, and App entry exist.
4. Inspect the generated endpoint and container logs:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=120
BASE="https://<app-host>.<Sealos domain>"
```

The main log shows `Canonry server running at`, `Server listening at` lines, and `This server is not bound to loopback, so first-run dashboard password setup requires the root API key`. Confirm `/health` returns HTTP `200`:

```bash
curl -sS -i "$BASE/health"
```
5. Retrieve the generated root API key from the Pod. Keep the terminal private and do not paste the key into shared logs:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
```
6. Open `$BASE` in a browser. On the first visit, the **Create a dashboard password** screen asks for a password of at least `8` characters, a confirmation, and the **Root API key** from `config.yaml`. Submit **Create password and continue** to sign in and reach the dashboard.
7. Create a project for your public domain, then open the project's **Agent Readiness** view and start a bounded scan. The validated first scan used `maxPages: 100` and `maxDepth: 1`. A scan that reaches the page budget finishes as `partial` with the completed evidence still available.
8. To enable AI Visibility or Aero analysis, configure a model or answer-engine provider in Dashboard **Settings**, or run this inside the Pod with your own key:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider gemini --api-key <provider-key>
```

Agent Readiness does not need this step. Keep provider keys out of the template, chat, and repository.

9. When finished, delete the Sealos Instance. The StatefulSet PVC is retained and must be deleted explicitly if SQLite projects, crawl evidence, and configuration are no longer needed:

```bash
kubectl -n <namespace> delete pvc vn-datavn-canonry-<app-name>-0
```

## Accessing Canonry and First Login

The public entry is `https://<app-host>.<Sealos domain>/`. Canonry uses a shared dashboard password for this single-tenant installation, bound to the installation's root API key; there is no default password, signup flow, or email recovery flow in this template. The root API key is generated in `spec.defaults.canonry_api_key` and persisted in `/data/canonry/config.yaml`.

1. Read the root key from the running Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
```
2. Open the generated HTTPS URL. Because the server is bound to `0.0.0.0` and reached through a proxy, the first screen is **Create a dashboard password** and includes a **Root API key** field with the help text `apiKey in config.yaml`.
3. Enter a dashboard password of at least `8` characters, confirm it, paste the root API key, and choose **Create password and continue**. The browser signs in and shows the dashboard. The root API key is used once for setup and is not saved by the browser.
4. Subsequent visits show **Sign in to Canonry**. Enter the dashboard password and choose **Open dashboard**. `POST /api/v1/session` with `{"password":"<dashboard-password>"}` returns HTTP `200` and sets the session cookie; `GET /api/v1/session` returns the authenticated state.
5. To use the API directly, send the root key as a bearer token. Anonymous `/api/v1/projects` returned HTTP `401`, while the bearer key returned HTTP `200`:

```bash
curl -sS -H "Authorization: Bearer <root-api-key>" "$BASE/api/v1/projects"
curl -sS -b cookies.txt "$BASE/api/v1/projects"
```
6. To recover a forgotten password, choose **Forgot password? Use API key** on the sign-in screen and enter the root API key to open the dashboard without changing the password. To replace the password, run:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs dashboard reset-password
kubectl -n <namespace> rollout restart statefulset/<app-name>
```
After the rollout, open `$BASE` and create a new password using the root API key.

7. Configure model or analytics providers only when you need AI Visibility, Aero, SEO data, ads, or other integrations. Agent Readiness and the dashboard work without them. Include **Settings → Provider connections** credentials on a self-hosted read/write scope; an operator can also use `node /app/bin/canonry.mjs settings provider <name> --api-key <key>` inside the Pod. Provider keys are stored in `/data/canonry/config.yaml` on the PVC.

## Data, Backup, and Recovery

All mutable application state lives on PVC `vn-datavn-canonry-<app-name>-0` at `/data/canonry`:

- `/data/canonry/data.db` is the SQLite database containing projects, crawl runs, fetched pages, links, findings, settings, API key state, and dashboard sessions.
- `/data/canonry/config.yaml` stores the root `apiKey`, `publicUrl`, database path, provider credentials, and the dashboard password hash.
- The data volume is `ReadWriteOnce` and mounted at `/data/canonry` for both the init container and the main container.

To inspect disk usage and files inside the Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  sh -c 'df -h /data/canonry; ls -lah /data/canonry'
```

For a consistent SQLite backup, stop the StatefulSet or otherwise pause application writes before copying `data.db`; do not copy a live database directory while a crawl or write is in progress. On Sealos, use the PVC snapshot or backup workflow offered by your storage class, or scale the StatefulSet to zero, copy the volume contents, then scale it back to one. Back up both `data.db` and `config.yaml` together so the root API key, dashboard password hash, and provider credentials stay aligned. Restoring requires ownership compatible with UID/GID `1000:1000` and a Pod restart.

When finished, delete the Sealos Instance and verify that the associated StatefulSet, Pod, Service, Ingress, ConfigMap, and App are removed. The generated PVC remains until it is deleted explicitly. Deleting the PVC permanently removes SQLite projects, crawl evidence, the root API key, and provider settings. Verify the PVC name with `kubectl -n <namespace> get pvc` before any cleanup.

## Scaling

The template pins one replica through `spec.replicas: 1`, `deploy.cloud.sealos.io/minReplicas: "1"`, and `deploy.cloud.sealos.io/maxReplicas: "1"`. Canonry is single-tenant, stores state in one SQLite database on a `ReadWriteOnce` volume, and runs the scheduler and job runner inside the server process. Multiple replicas against separate volumes would split projects and crawl data, while sharing one `ReadWriteOnce` volume would create write contention. Horizontal scaling and HorizontalPodAutoscaler fan-out therefore fit outside this single-instance design; create a separate Canonry instance for each independent team or portfolio.

Scale vertically when crawls, visibility history, or concurrent dashboard/API activity grow. Open Canvas, select the Canonry StatefulSet resource card, and increase CPU or memory along the Sealos ladder. The validated profile is `300m` CPU / `51Mi` memory requests for the main container with limits of `3` CPU / `512Mi`; the `init-canonry` container uses `50m` / `12Mi` requests and `500m` / `128Mi` limits. Keep the request values aligned with the chosen ladder tier, then trigger a fresh rollout, repeat the first-run and scan checks, and observe at least 60 seconds: CPU must stay below `70%` of the limit, CFS throttling below `10%`, memory below the limit with zero OOM kills, and zero restarts or readiness flaps. The validated `512Mi` memory limit failed at `256Mi` during a scan, so lower that value only with fresh evidence.

Storage growth follows project history, crawl pages, links, and AI visibility runs. The template starts at `1Gi`. Monitor `/data/canonry` with `df -h`, expand the PVC through the storage class if growth approaches capacity, and keep headroom for SQLite temporary files and scan write bursts. Back up `data.db` and `config.yaml` before resizing or moving storage.

## Troubleshooting

### First-Run Setup Rejects the Root API Key or Hides the Form

**Symptoms:** The first screen reports `That is not the root API key for this install.`, the **Root API key** field is empty, or the browser keeps returning to the password setup page after submitting a password.

**Cause and fix:** The root key is the `apiKey` value in `/data/canonry/config.yaml`, and it differs from project-scoped API keys or the dashboard password. Because the template binds to `0.0.0.0` and uses a public proxy host, the setup form requires this key even from the local machine. Retrieve it from the running Pod, verify the Pod has completed startup, and enter the exact value:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^apiKey:' /data/canonry/config.yaml
kubectl -n <namespace> get pod <app-name>-0 -o wide
```

If `config.yaml` is missing or the key was revoked, inspect init logs and the PVC mount before rerunning bootstrap; rerunning bootstrap with new credentials can replace saved provider settings and change the root key. After a Pod replacement, wait for the readiness probe and Service endpoints, then retry.

### Agent Readiness Scan Stays `partial` or Stops Early

**Symptoms:** The scan returns `status: partial` instead of `completed`, reports fewer pages than expected, or stops at a page, depth, or time budget.

**Cause and fix:** `partial` is a normal bounded result when a crawl hits `maxPages`, `maxDepth`, a time limit, or an unreachable site. In live validation, `maxPages: 100` and `maxDepth: 1` returned `partial` with `100` fetched pages and `3,801` internal links, while still producing aggregate score `83`. Read the termination reason in the Agent Readiness view or API, then raise `maxPages` for broader coverage or reduce `maxDepth` when time is the constraint and rerun. Check the project domain is reachable from the namespace and review Pod logs for `SiteAudit` completion lines:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'SiteAudit|scan|crawl'
```

### AI Visibility Shows No Results or Aero Reports No Model Provider

**Symptoms:** The dashboard displays an empty AI Visibility view, Aero responds that no agent LLM provider is configured, or a provider-backed run fails or ends `partial`.

**Cause and fix:** The template initializes `providers: []` and installs no model or search provider keys. Agent Readiness still works because it only crawls websites. To enable AI Visibility, Aero, or provider-backed research, add a supported provider key in Dashboard **Settings** or inside the Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider gemini --api-key <provider-key>
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs settings provider test gemini --format json
```

An invalid key, expired quota, or provider outage yields a failed or partial run; check the run status and logs before retrying. `CANONRY_AGENT_PROMPT_ONLY=true` suppresses automatic Aero wake-ups and keeps interactive Aero available; it does not create a model credential.

### Pod Is OOMKilled or Restarts During a Scan

**Symptoms:** The StatefulSet drops to `0/1`, the Pod shows `CrashLoopBackOff`, `describe pod` reports `Last State: Terminated`, `Reason: OOMKilled`, exit code `137`, or `logs --previous` stops after a crawl starts.

**Cause and fix:** A `256Mi` memory limit was OOMKilled during our scan and is below the validated requirement. Restore the main container limit to `512Mi` with a `51Mi` request, or raise it one Sealos ladder step; keep the request aligned with the ladder. Confirm the current resources and inspect events:

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> logs <app-name>-0 --previous --tail=120
```

If memory is healthy, check whether the init container failed during `bootstrap` and verify the `1Gi` PVC is writable by UID/GID `1000`.

### Public URL Returns 502, 503, or 504, or Canonry Rejects the Host

**Symptoms:** The browser gets a gateway error, `/health` times out, or Canonry returns HTTP `403` for the generated hostname after a Pod replacement or hostname change.

**Cause and fix:** Check Pod readiness, Service endpoints, Ingress host, TLS secret, and the `publicUrl` in `/data/canonry/config.yaml`:

```bash
kubectl -n <namespace> get pod,endpoints,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -- \
  grep '^publicUrl:' /data/canonry/config.yaml
```

The init script writes `publicUrl: https://<app-host>.<Sealos domain>` when the key is absent. If you changed `app_host` or restored an old config, update `publicUrl` to the actual HTTPS origin and restart the StatefulSet. Wait for the startup and readiness probes to pass before testing `$BASE/health`.

### Password Reset Fails or the Dashboard Session Expires

**Symptoms:** The saved dashboard password is rejected, a shared-password browser session expires after 12 hours, or the reset command appears to have no effect.

**Cause and fix:** Shared-password and API-key browser sessions expire 12 hours after sign-in. Sign in again with the dashboard password, or use **Forgot password? Use API key** to enter the root API key. To clear the password, run the reset command and restart the server; the running process keeps the old password until it restarts:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node /app/bin/canonry.mjs dashboard reset-password
kubectl -n <namespace> rollout restart statefulset/<app-name>
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=180s
```

Then open `$BASE` and create a new password using the root API key. If the reset reports named accounts are in use, manage those accounts through the documented Canonry user commands instead of the shared-password reset.

### PVC Fills Up or SQLite Data Appears Corrupted After an Upgrade

**Symptoms:** Crawls or writes fail with `SQLITE_FULL`/`ENOSPC`, the Pod stays unready, or projects and crawl history disappear after an image change.

**Cause and fix:** Both the SQLite database and configuration live in `/data/canonry` on the `1Gi` PVC, and large crawls or historical runs consume space. Inspect usage and copy a consistent backup before changes:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  sh -c 'df -h /data/canonry; ls -lah /data/canonry'
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
```

Expand the PVC or move to a larger volume when usage approaches capacity. Stop the writer or scale the StatefulSet to zero before copying `data.db` and `config.yaml`; copy both together and preserve UID/GID `1000:1000`. If the database cannot open after an image upgrade, keep a copy of `/data/canonry` before retrying or restoring, and check the `Canonry`/`Init` container logs for the failing file.

### Old Dashboard Assets Remain After Updating the Image

**Symptoms:** JavaScript or CSS files continue to load old behavior after a new image is deployed, while the Pod and API are healthy.

**Cause and fix:** The Ingress applies a 30-day `expires` cache policy to `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses. Force a browser reload or clear the site cache after rolling out a new digest. To verify the new version, check `/health` for the `version` field and compare it with the pinned image:

```bash
curl -sS "$BASE/health"
kubectl -n <namespace> get statefulset <app-name> -o jsonpath='{.spec.template.spec.containers[0].image}'
```

For upstream help, consult [Canonry issues](https://github.com/Canonry/canonry/issues), the [Canonry deployment guide](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/docs/deployment.md), and [Sealos documentation](https://sealos.io/docs).

## License

Canonry is licensed under the [MIT License](https://github.com/Canonry/canonry/blob/05b5d8becc9d3265376c0e1043639d1412e877b5/LICENSE). The container image includes Node.js, Better SQLite bindings, and other open-source packages under their respective licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
