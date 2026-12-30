# Deploy and Host Maxun on Sealos

Maxun is an open-source no-code web data platform for recording browser actions, scraping pages, crawling sites, running searches, monitoring changes, and extracting structured data with PostgreSQL, private object storage, and a Playwright browser runtime.

![Maxun official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/maxun/website-screenshot.webp)

## About Hosting Maxun

This Sealos template deploys the pinned Maxun `v0.1.2` frontend, backend, S3 compatibility proxy, and `v0.0.3` browser service together with a single-replica KubeBlocks PostgreSQL `16.4.0` Cluster and one private Sealos `ObjectStorageBucket`. The template creates three single-replica Deployments (`frontend`, `backend`, and `s3-proxy`), one single-replica browser StatefulSet, a `pg-init` Job, two helper init containers, two ConfigMaps, four Services, four HTTPS Ingresses, and one App entry. PostgreSQL stores users, robots, runs, schedules, API keys, and application metadata on a `1Gi` ReadWriteOnce claim; the browser StatefulSet declares a second `1Gi` claim for `/dev/shm`.

The public URL opens the Maxun SPA, which redirects unauthenticated visitors to `/login`. This template provides neither a default administrator nor seeded credentials; create an account at `/register` with an email address and a password of at least six characters, then sign in. Live validation on 2026-12-20 covered registration, login, authenticated API access, API key generation, scraper and screenshot robots, a full-page medium-page run, private screenshot upload and delivery, the dashboard, and starting a run from the browser UI. An account created through the direct API had no seeded robots, so the template does not depend on example robots; create a robot in the UI or through the SDK.

The backend stores run output in the private Sealos bucket through an internal S3 compatibility proxy. Only GET and HEAD requests under `/maxun-public/maxun-run-screenshots/` are exposed publicly for screenshot delivery; anonymous direct bucket access remains private, authenticated uploads use the deployment's object-storage credentials, and missing public objects return HTTP `404`. The template ships no LLM provider key. AI extraction and agent features require an external provider or model endpoint, and document OCR downloads PaddleOCR models from GitHub-hosted media on first use.

The final verified resource profile uses requests of `50m` CPU / `12Mi` memory and limits of `500m` CPU / `128Mi` memory for the frontend, `100m` / `51Mi` requests and `1` CPU / `512Mi` limits for the backend, `100m` / `25Mi` requests and `1` CPU / `256Mi` limits for the browser, and `50m` / `12Mi` requests and `500m` / `128Mi` limits for the S3 proxy. In a 170-sample, 228.32-second final-instance window, all four application containers recorded zero OOM kills, zero restarts, and zero readiness flaps, with `0` throttled CFS periods in the final 60-second window.

## Common Use Cases

- **No-code web scraping and structured extraction**: Record browser interactions or describe a target in natural language, then turn the page into reusable JSON, CSV, or other structured outputs.
- **Reusable page-to-Markdown pipelines**: Convert documentation, articles, and product pages into Markdown, HTML, text, links, or screenshots for LLM and RAG ingestion.
- **Site crawling and web search workflows**: Crawl multiple pages or run search-based robots that gather result pages and content for downstream processing.
- **Website change monitoring**: Schedule recurring runs, compare outputs across runs, and trigger webhooks or integrations when a monitored page changes.
- **Self-hosted data operations and AI integration**: Keep browser sessions, run history, screenshots, and document extracts in your own Kubernetes namespace while connecting Maxun to your own LLM provider, SDK, or MCP client.

## Dependencies for Maxun Hosting

- A Sealos workspace able to schedule three single-replica Deployments, one single-replica StatefulSet, one KubeBlocks PostgreSQL `16.4.0` Cluster, and short-lived helper Jobs with the requests and limits listed in [Resource Allocation](#resource-allocation).
- Two `1Gi` ReadWriteOnce claims on `openebs-backup`: one PostgreSQL `data` volume and one browser `/dev/shm` claim declared by the StatefulSet.
- A managed Sealos object-storage bucket with its platform-generated `object-storage-key` credentials and per-bucket Secret. The template always creates one private bucket and never exposes it directly.
- A public HTTPS hostname with TLS termination and WebSocket support for `/socket.io`. The template routes the frontend, authenticated API paths, Socket.IO signaling, and read-only screenshot delivery through separate Ingress rules on the same hostname.
- Outbound HTTPS access from the backend and browser Pods to target websites and to Apple/GitHub/OpenAI-compatible endpoints as needed. The browser WebSocket and health ports stay on internal ClusterIP Services and are not published through Ingress.
- At least one external LLM provider for AI extraction, smart queries, or agent runs. Maxun supports Anthropic, OpenAI, Ollama, and OpenAI-compatible presets including Qianfan, OpenRouter, DeepSeek, and a custom endpoint.
- An operator decision for public registration: `/register` is open to anyone who can reach the URL and has no email verification in `v0.1.2`. Protect a private deployment at the network or identity-proxy layer, and review users before exposing the stack broadly.
- Operator-managed backup of the PostgreSQL claim and the private object-storage bucket. Database records and stored documents/screenshots form one recovery set.

### Deployment Dependencies

- [Maxun official website](https://www.maxun.dev/) — Product overview, feature list, and hosted service link.
- [Maxun documentation](https://docs.maxun.dev/) — Robot, API, SDK, CLI, MCP, and self-hosting documentation.
- [Official Docker installation guide](https://docs.maxun.dev/installation/docker) — Docker Compose deployment, database, object storage, and browser prerequisites.
- [Environment variables reference](https://docs.maxun.dev/installation/environment_variables) — Backend, frontend, database, storage, and provider configuration.
- [Maxun GitHub repository](https://github.com/getmaxun/maxun) — Source code, release history, issues, and contribution guides.
- [Maxun v0.1.2 release](https://github.com/getmaxun/maxun/releases/tag/v0.1.2) — Release matching the pinned frontend and backend images.
- [Official Docker Compose file](https://github.com/getmaxun/maxun/blob/v0.1.2/docker-compose.yml) — Upstream PostgreSQL, MinIO/Silo, backend, frontend, and browser topology.
- [Browser Dockerfile](https://github.com/getmaxun/maxun/blob/v0.1.2/browser/Dockerfile) — Playwright Chromium and stealth browser service image definition.
- [Maxun SDK documentation](https://docs.maxun.dev/category/sdk) — Programmatic robot creation, run execution, and output retrieval.
- [Maxun API reference](https://docs.maxun.dev/category/api-reference) — REST API, authentication, and output-format documentation.
- [Maxun license](https://github.com/getmaxun/maxun/blob/v0.1.2/LICENSE) — GNU Affero General Public License v3.0.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/maxun`)**: Declares the `Maxun` title, official website `https://www.maxun.dev/`, GitHub repository, bilingual descriptions, logo, website screenshot, bilingual README links, `ai` and `tool` categories, generated `app_name` and `app_host` defaults, and four generated secret defaults (`jwt_secret`, `encryption_key`, `session_secret`, and `browser_service_token`). The template defines no user-facing inputs; all runtime credentials and URLs are generated at deployment time.
- **Private ObjectStorageBucket (`${{ defaults.app_name }}`)**: Requests one Sealos object-storage bucket with `policy: private`. The template labels it as the application deployment-manager resource and uses the platform-managed Secret for access credentials and bucket name.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Creates one `apps.kubeblocks.io/v1alpha1` Cluster using `postgresql-16.4.0`, `clusterDefinitionRef: postgresql`, one `postgresql` component replica, `disableExporter: true`, `enabledLogs: [running]`, `switchPolicy.type: Noop`, `terminationPolicy: Delete`, preferred Pod anti-affinity, and SharedNode tenancy. The Cluster creates PVC `data-<app_name>-pg-postgresql-0` from a `1Gi` ReadWriteOnce claim template on `openebs-backup`.
- **PostgreSQL initialization Job (`${{ defaults.app_name }}-pg-init`)**: A hardened one-shot `batch/v1` Job using `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`. It waits for `pg_isready`, verifies connectivity, and creates database `maxun` when absent. It uses `backoffLimit: 5`, `activeDeadlineSeconds: 600`, and `ttlSecondsAfterFinished: 300`.
- **Application ConfigMap (`${{ defaults.app_name }}`)**: Stores the frontend startup script. The script copies `/app/build` into `/tmp/maxun-build`, replaces the build-time `__VITE_BACKEND_URL__` placeholder with the runtime `BACKEND_URL`, and runs `serve -s` on port `5173` with `HOME=/tmp`.
- **S3 compatibility proxy ConfigMap (`${{ defaults.app_name }}-s3-proxy`)**: Stores `server.js`, a Node.js proxy using the `minio` client to talk to `object-storage.objectstorage-system.svc.cluster.local:80`. It maps logical bucket paths such as `maxun-run-screenshots/<key>` and `maxun-documents/<key>` into the single private bucket, rejects bodies over `64MiB` with HTTP `413`, exposes `/healthz`, requires an AWS4-HMAC-SHA256 Authorization header carrying the configured access key for private bucket/object operations, and serves GET/HEAD only for `/maxun-public/maxun-run-screenshots/...` with `Cache-Control: private, max-age=300`.
- **Frontend Deployment (`${{ defaults.app_name }}`)**: Runs one hardened replica of `getmaxun/maxun-frontend:v0.1.2@sha256:dd1cb448dc8e0024a03e0fea03d5219d6e5de09aac980c5afbd811b742889e7a` as UID/GID `1000:1000` with `RuntimeDefault` seccomp, no ServiceAccount token, and a read-only ConfigMap subPath at `/app/frontend/start.sh`. It listens on named port `http` (`5173`).
- **Backend Deployment (`${{ defaults.app_name }}-backend`)**: Runs one hardened replica of `getmaxun/maxun-backend:v0.1.2@sha256:14a97c16987eb99507be029d97cff3e2a62e45cd7c4c691094f8557c5f440cb6` on port `8080`. It runs two init containers, `wait-for-postgresql` and `wait-for-s3-proxy`, then starts Maxun's API server, Graphile Worker runner, and database-backed schedule worker. Environment variables supply the PostgreSQL connection, S3 bucket/credentials, JWT/encryption/session secrets, browser service token, and browser endpoints.
- **S3 proxy Deployment (`${{ defaults.app_name }}-s3-proxy`)**: Runs one hardened replica of the same `getmaxun/maxun-backend:v0.1.2` image with command `node /app/s3-proxy/server.js` on port `8080`. It mounts the generated proxy script read-only from the S3 proxy ConfigMap and exposes it internally through Service `<app_name>-s3-proxy`.
- **Browser StatefulSet (`${{ defaults.app_name }}-browser`)**: Runs one hardened replica of `getmaxun/maxun-browser:v0.0.3@sha256:35a43529c97b5b41aa49d5d18d10ee25abe7f1ae09c2170aa0ee5b22a5be0e63` as UID/GID `1000:1000` with `RuntimeDefault` seccomp and no ServiceAccount token. It starts `playwright-extra` Chromium with the stealth plugin, listens on WebSocket port `3001` and health port `3002`, and declares a `1Gi` ReadWriteOnce claim mounted at `/dev/shm`.
- **PostgreSQL and object-storage helpers**: `wait-for-postgresql` uses `public.ecr.aws/docker/library/postgres:16.4-alpine` to poll database `maxun`; `wait-for-s3-proxy` uses the Maxun backend image to poll the proxy's `/healthz`; `pg-init` creates `maxun`. All init containers run non-root as UID/GID `1000:1000` except the PostgreSQL client, which runs as UID/GID `70:70`.
- **Application Services**: Four ClusterIP Services expose `<app_name>` at port `80 -> 5173`, `<app_name>-backend` at `80 -> 8080`, `<app_name>-s3-proxy` at `80 -> 8080`, and `<app_name>-browser` at `3001 -> ws` and `3002 -> health`.
- **Public Ingresses**: Four TLS Ingresses on the generated host use `${{ SEALOS_CERT_SECRET_NAME }}`, force TLS redirects, allow `32m` request bodies, and set 300-second proxy timeouts. `<app_name>` routes `/` to the frontend; `<app_name>-backend` routes `/auth`, `/storage`, `/record`, `/workflow`, `/robot`, `/proxy`, `/api-docs`, `/api`, and `/webhook`; `<app_name>-backend-ws` routes `/socket.io` with WebSocket protocol and 3600-second timeouts; `<app_name>-s3-proxy` routes `/maxun-public` to the internal S3 proxy.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Maxun` with `displayType: normal` and the generated HTTPS URL so the template appears in Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One `Template`, one private `ObjectStorageBucket`, one KubeBlocks `Cluster`, one `pg-init` Job, two ConfigMaps, three Deployments, one StatefulSet, two persistent claims, four Services, four Ingresses, and one App entry. The template creates no standalone Secret, Redis, message queue, CronJob, or HorizontalPodAutoscaler.

**Configuration:**

- **Pinned images and listeners**: Frontend `getmaxun/maxun-frontend:v0.1.2@sha256:dd1cb448dc8e0024a03e0fea03d5219d6e5de09aac980c5afbd811b742889e7a` on `5173`; backend and S3 proxy `getmaxun/maxun-backend:v0.1.2@sha256:14a97c16987eb99507be029d97cff3e2a62e45cd7c4c691094f8557c5f440cb6` on `8080`; browser `getmaxun/maxun-browser:v0.0.3@sha256:35a43529c97b5b41aa49d5d18d10ee25abe7f1ae09c2170aa0ee5b22a5be0e63` on WebSocket `3001` and health `3002`; PostgreSQL helpers `public.ecr.aws/docker/library/postgres:16.4-alpine`.
- **Generated names and public URL**: Defaults create `maxun-${{ random(8) }}` for both `app_name` and `app_host`. `PUBLIC_URL`, `BACKEND_URL`, `VITE_BACKEND_URL`, `VITE_PUBLIC_URL`, `MINIO_PUBLIC_URL`, all four Ingress hosts, and the App URL resolve to `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Generated security values**: `jwt_secret`, `encryption_key`, and `session_secret` are 64-character lowercase hex values generated in `spec.defaults`; `browser_service_token` is also generated and shared by the backend and browser StatefulSet so only authenticated backend requests can obtain the Playwright WebSocket endpoint. No credentials are hardcoded in the template.
- **Authentication and registration**: Maxun has no default account. Visitors register at `/register` with an email address and a password of at least six characters; the backend hashes the password, creates a user, signs a JWT, and sets an HttpOnly `token` cookie. `POST /auth/login` and `POST /auth/register` reject invalid email formats, missing fields, short passwords, and duplicate accounts. There is no email-verification step or self-service password-reset endpoint in `v0.1.2`.
- **API-key authentication**: After login, `POST /auth/generate-api-key` creates one 32-character API key for the account and `GET /auth/api-key` returns it; `DELETE /auth/delete-api-key` removes it. API clients send the key in `x-api-key`. The public Swagger UI is available at `/api-docs`; interactive API calls require the key.
- **Database initialization**: KubeBlocks PostgreSQL `16.4.0` runs one replica with a `1Gi` claim. `pg-init` creates database `maxun`; the backend reads `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` from the KubeBlocks-managed Secret `<app_name>-pg-conn-credential`, sets `DB_NAME=maxun` and `DB_SSL=false`, and syncs its schema on startup.
- **Browser runtime**: `BROWSER_WS_HOST=<app_name>-browser`, `BROWSER_WS_PORT=3001`, `BROWSER_HEALTH_PORT=3002`, `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`, and `BROWSER_SERVICE_TOKEN` connect the backend to the browser StatefulSet. The browser image launches headless Chromium with `--no-sandbox`, `--disable-gpu`, `--disable-dev-shm-usage`, stealth fingerprinting, and `HOME=/tmp`.
- **Object storage**: The backend sets `MINIO_ENDPOINT=<app_name>-s3-proxy`, `MINIO_PORT=80`, `S3_BUCKET` from Secret `object-storage-key-<SERVICE_ACCOUNT>-<app_name>`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` from `object-storage-key`, `S3_BUCKET=maxun` compatibility mapping, `DOCUMENT_BUCKET_NAME=maxun-documents`, and `MINIO_PUBLIC_URL=https://<app_host>.<domain>/maxun-public`. The proxy uses `object-storage.objectstorage-system.svc.cluster.local:80` internally.
- **Public and internal routes**: `/` serves the SPA; `/auth`, `/api`, `/webhook`, `/storage`, `/record`, `/workflow`, `/robot`, `/proxy`, and `/api-docs` serve backend APIs; `/socket.io` carries Socket.IO WebSockets; `/maxun-public/maxun-run-screenshots/...` serves read-only screenshots. The browser Service (`3001`/`3002`) and S3 proxy ConfigMap endpoint are cluster-internal, not separately published through Ingress.
- **Health probes**: Frontend and backend use HTTP `GET /` on their named HTTP ports with 3-second timeouts. Startup runs every 5 seconds with failure threshold `30` (frontend) or `40` (backend); readiness runs every 10 seconds with threshold `3`; liveness runs every 30 seconds with threshold `3`. S3 proxy uses `GET /healthz`; browser uses `GET /health` on port `3002` with startup threshold `40`. PostgreSQL uses KubeBlocks/KubeBlocks-managed probes reported as `4/4` ready components in the running Pod.
- **Startup, locale, and telemetry**: `NODE_ENV=production`, `TZ=Asia/Shanghai`, `MAXUN_TELEMETRY=false`, `LOGS_PATH=/tmp`, `HOME=/tmp`, `CI=true`, and `CONTAINER=true` are set on the backend. The frontend rewrites the Vite backend URL at container startup. The `v0.1.2` entrypoint disables the stale `/app/crontab` file loader and uses the PostgreSQL-backed schedule worker for scheduled runs.
- **Persistent storage paths**: `data-<app_name>-pg-postgresql-0` is a `1Gi` ReadWriteOnce claim on `openebs-backup` mounted as PostgreSQL data; `vn-devvn-shm-<app_name>-browser-0` is a `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/dev/shm` in the browser Pod. The application containers themselves keep their code and runtime files in the image or `/tmp`.
- **Runtime security**: All workload Pods disable ServiceAccount token automounting, run non-root with `allowPrivilegeEscalation: false`, drop all Linux capabilities, and use `RuntimeDefault` seccomp. The frontend, backend, S3 proxy, and browser run as UID/GID `1000:1000` with `fsGroup: 1000`; PostgreSQL helper containers run as UID/GID `70:70`. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) for the PostgreSQL Cluster and cleans it up when the cluster is deleted.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend Deployment (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | None |
| Backend Deployment (`${{ defaults.app_name }}-backend`) | 100m | 1 | 51Mi | 512Mi | None |
| S3 proxy Deployment (`${{ defaults.app_name }}-s3-proxy`) | 50m | 500m | 12Mi | 128Mi | None |
| Browser StatefulSet (`${{ defaults.app_name }}-browser`) | 100m | 1 | 25Mi | 256Mi | `1Gi` ReadWriteOnce on `openebs-backup` mounted at `/dev/shm` |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-s3-proxy` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` via `data` |
| Sealos `ObjectStorageBucket` (`${{ defaults.app_name }}`) | Platform-managed | Platform-managed | Platform-managed | Platform-managed | One private bucket for screenshots and documents |

A 170-sample, 228.32-second final-instance validation run covered cold start, registration, login, API key generation, three robot runs, frontend asset loading, screenshot delivery, and a 75-second stability loop. The frontend recorded a `0.0618`-core CPU peak, `125.70MiB` current-memory peak, `13/527` throttled CFS periods (`2.47%`), `0/153` in the final 60 seconds, zero OOM kills, zero restarts, and zero readiness flaps. The backend recorded a `1.0475`-core CPU peak in one `0.92`-second interval, `374.77MiB` current-memory peak, `59/834` throttled CFS periods (`7.07%`), `0/153` in the final 60 seconds, zero OOM kills, zero restarts, and zero readiness flaps. The S3 proxy recorded `0.0538` CPU cores, `28.29MiB` memory, `2/451` throttling (`0.44%`), and zero OOM/restarts; the browser recorded `0.6283` CPU cores, `190.13MiB` memory, `20/630` throttling (`3.17%`), and zero OOM/restarts. A separate 65-sample, 65.67-second PostgreSQL window recorded `0.0686` CPU cores, `174.62MiB` memory, `67/1110` throttled periods (`6.04%`), `0/183` in the final 60 seconds, and zero OOM kills or restarts. Earlier tuning rejected a `500m` CPU limit for the backend because it produced `0.7015`-core peak and `149/762` throttled CFS periods (`19.55%`); the final `1` CPU / `512Mi` backend profile kept total throttling below 10% and the final window at zero.

## Why Deploy Maxun on Sealos?

Sealos combines Kubernetes compute, managed databases, private object storage, public HTTPS, and a visual operations workspace so you can run Maxun without assembling the infrastructure by hand:

- **One-click deployment**: Create the PostgreSQL Cluster, database initialization Job, private object-storage bucket, browser StatefulSet, three application Deployments, ConfigMaps, Services, TLS Ingresses, and App entry from one template on [Sealos](https://sealos.io).
- **Persistent self-hosted data**: Keep users, robots, runs, schedules, API keys, and metadata in KubeBlocks PostgreSQL, screenshots and documents in private Sealos object storage, and the browser shared-memory claim on `openebs-backup`.
- **Managed Kubernetes operations**: Inspect Pods, init containers, `pg-init`, PVCs, KubeBlocks Clusters, Services, Ingresses, and resource usage in Canvas while the workload runs on Kubernetes.
- **Automatic HTTPS and WebSocket routing**: Receive a managed TLS hostname with `/api` routing, Socket.IO WebSocket support, a separate read-only screenshot path, and request-body limits without maintaining a separate reverse proxy.
- **Pay-as-you-go right sizing**: Start from the validated requests and limits, watch CPU, memory, CFS throttling, PostgreSQL usage, and object-storage growth in Canvas, and scale vertically as robot volume increases.
- **Canvas, AI dialog, and resource cards**: Operate the stack visually, inspect logs and topology, adjust resource cards, and follow deployment health from the Sealos desktop workspace.
- **Open-source control**: Run AGPL-3.0 licensed Maxun on infrastructure you control, choose your own LLM provider, and keep scraping credentials and output data inside your namespace.

## Deployment Guide

1. Open the [Maxun template](https://sealos.io/products/app-store/maxun) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host`, or customize them, then submit the deployment. A typical deployment completes in 2-3 minutes after the images are pulled, PostgreSQL becomes Ready, `pg-init` creates the `maxun` database, the S3 bucket and compatibility proxy become available, and all four application Pods become Ready.
3. Open Canvas and inspect the frontend, backend, browser, S3 proxy, PostgreSQL Cluster, `pg-init` Job, ConfigMaps, Services, Ingresses, PVCs, and App entry. Confirm the application Pods report `1/1 Running` with zero restarts, `pg-init` reports `1/1`, PostgreSQL reports `4/4 Running`, and both PVCs report `Bound`.
4. Confirm the backend and browser prerequisites are healthy before signing up:

```bash
kubectl -n <namespace> get deploy,statefulset,pod,svc,ingress,pvc,job,cluster,objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=120
kubectl -n <namespace> logs statefulset/<app-name>-browser --tail=80
curl -fsS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/
```

The health checks for the frontend and backend return HTTP `200`; backend logs show `MinIO connected successfully`, `Database connected successfully`, `Database synced successfully`, and `Server listening on port 8080`. The browser log shows `Browser service is ready to accept connections!`.
5. Open `https://<app-host>.<Sealos domain>/`, click **Register** (or open `/register`), and create an account with an email address and a password of at least six characters. Sign in at `/login`. If this is a private installation, restrict access before sharing the URL because registration is open.
6. In `/robots`, create a scrape, screenshot, or extraction robot, save it, and click its **Run** action. Open the run page to confirm it reports **Success**, Markdown content is visible, and screenshot links load from the `/maxun-public/maxun-run-screenshots/...` path.
7. For API access, open **API Keys** or call `POST /auth/generate-api-key` with your signed-in session, copy the returned 32-character key, and send it as `x-api-key`. For AI extraction, configure Anthropic, OpenAI, Ollama, or an OpenAI-compatible provider on the robot; no model key is preloaded by the template.

## Login and First-Boot Setup

Maxun uses email/password accounts created through the public registration flow. There is no default administrator, no seeded password, and no email verification step in `v0.1.2`.

1. **Open the entry point**: Browse to `https://<app-host>.<Sealos domain>/`. An unauthenticated browser is redirected to `/login`.
2. **Create an account**: Click **Sign up / 注册** or open `https://<app-host>.<Sealos domain>/register`. Enter a valid email address and a password of at least six characters, then submit. The backend hashes the password, creates the user, signs a JWT, and sets the HttpOnly `token` cookie.
3. **Sign in**: Enter the same email address and password at `/login`. Successful login opens `/robots`, the robot dashboard. The email is shown in the top-right account menu.
4. **Create and run a robot**: Click **Create Robot**, choose a robot type, provide the target URL and options, save it, and use the **Run** button. The run opens a detail page at `/runs/<robotId>/run/<runId>`. Live validation confirmed a UI-triggered screenshot run completed with status `Success`, Markdown output, screenshot delivery, and zero Pod restarts.
5. **Generate an API key**: Open the **API Keys** tab or call `POST /auth/generate-api-key` while signed in. The endpoint generates one 32-character key per account; `GET /auth/api-key` retrieves metadata and `DELETE /auth/delete-api-key` deletes it so a new key can be generated. Send the key in `x-api-key`; do not put it in a public URL.
6. **Password recovery**: There is no self-service password reset or verification-email flow in `v0.1.2`. Operators should restrict registration and manage account recovery through the PostgreSQL `maxun` database or by recreating a user/instance. Changing `jwt_secret` invalidates existing session cookies; page refreshes will require a fresh login.

## Using Maxun

### Robots and runs

Live validation on 2026-12-20 created and ran three robots against the final template: an `Example Scraper` scrape robot for `https://example.com/`, an `Example Screenshot` scrape robot with `screenshot-visible`, and a `QA Medium Fullpage` scrape robot for `https://www.iana.org/help/example-domains` with `markdown` and `screenshot-fullpage`. All runs completed with `status: "success"`, returned Markdown content, and the browser UI showed the completed run as `成功` / **Success**. The UI run button redirected to `/runs/<robotId>/run/<runId>` while the run was active and updated to the completed result when finished.

Use `/robots` to create extract, scrape, crawl, search, monitor, and document robots; use **Run** for immediate execution and the **Schedules** / run columns for recurring jobs. The template sets `MAXUN_TELEMETRY=false` and `TZ=Asia/Shanghai`, so timestamps and logs follow the configured timezone. The browser runtime uses the pinned Playwright Chromium image with stealth enabled; it does not require a separate browser installation in the Sealos workspace.

### API and SDK access

The backend exposes authenticated REST routes under `/api` and `/api/sdk`, plus Swagger UI at `/api-docs`. API-key authentication uses the `x-api-key` header; session authentication uses the signed-in `token` cookie.

Live validation confirmed:

- `POST /auth/register` created a fresh account, `POST /auth/generate-api-key` returned a 32-character key, and `GET /auth/current-user` returned the account after login.
- `GET /api/robots` returned the user's robot list; `POST /api/sdk/robots` created robots; `POST /api/robots/<robotId>/runs` executed them and returned the run status and output.
- A scrape run returned Markdown containing `Example Domain` (`976` characters in the validation output), and the screenshot run returned a `70,211`-byte PNG served from `/maxun-public/maxun-run-screenshots/<runId>/screenshot-visible`.
- The frontend assets `/assets/index-rmrN67hT.js` and `/assets/index-BUi81wv5.css` returned HTTP `200`, and the `/` page returned the Maxun React shell. The final stability loop completed 15 frontend requests during its 75-second window.

For SDK usage, generate an API key, create robots through `POST /api/sdk/robots`, trigger runs through `POST /api/robots/<robotId>/runs`, and poll or inspect `/api/robots/<robotId>/runs/<runId>`. Use `/api-docs` to inspect the exact payload schema for scrape, crawl, search, extract, and document robots.

### Private object storage and screenshot delivery

The template creates one private `ObjectStorageBucket` named `<app_name>` and routes all S3 traffic through the internal `s3-proxy` Deployment. The backend and proxy use the platform-generated `object-storage-key` Secret and the per-bucket Secret `object-storage-key-<SEALOS_SERVICE_ACCOUNT>-<app_name>`. The proxy maps logical bucket paths to the single physical private bucket: `maxun-run-screenshots/<runId>/<key>` stores screenshots and `maxun-documents/<key>` stores uploaded documents.

Only the public prefix `/maxun-public/maxun-run-screenshots/...` is routed through the public S3 proxy Ingress and only `GET`/`HEAD` are allowed there. Anonymous requests to `/maxun-public/maxun-run-screenshots/<runId>/screenshot-visible` returned HTTP `200` with `image/png` and a `70,211`-byte PNG; a missing object returned HTTP `404`. All other bucket operations require the internal S3 credentials; anonymous direct bucket access is not available. Deleting a run's screenshot or document through the application or the private storage API does not expose other objects.

### AI extraction, OCR, and scheduling

Maxun's AI extraction and agent features are configured per robot in the UI or API. The robot creation flow exposes Anthropic, OpenAI, Ollama, and OpenAI-compatible endpoints with presets for OpenAI, Qianfan/ERNIE, OpenRouter, DeepSeek, and a custom base URL. This template preloads no provider key or local Ollama service; use an externally reachable endpoint and keep provider credentials in the robot configuration or your own secret management process. The default Ollama URL in the source is `http://localhost:11434`, which points inside the Pod and is not a bundled model server.

Document extraction uses the PaddleOCR models referenced by the backend: the first OCR operation downloads ONNX detection/recognition models and dictionaries from `media.githubusercontent.com` and `raw.githubusercontent.com`. Allow outbound HTTPS from the backend Pod, or pre-seed the model cache, and repeat the document run if a download is interrupted. The model cache uses the container's temporary home under `/tmp`, so a Pod replacement may trigger a fresh download.

Scheduled runs are handled by the database-backed schedule worker and Graphile Worker queue. Startup logs mentioning `Failed to read crontab file '/app/crontab'; cron is disabled` describe the unused OS crontab loader; they do not mean Maxun schedules are disabled. Verify schedules in the UI or inspect backend logs for `DB-backed schedule worker started`.

## Storage and Persistence

- **PostgreSQL (`data-<app-name>-pg-postgresql-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` managed by KubeBlocks PostgreSQL `16.4.0`. It stores Maxun users, password hashes, API keys, robots, runs, schedules, proxies, webhooks, and application metadata. The database is initialized by `<app_name>-pg-init`; keep the PVC with the Cluster when replacing application Pods.
- **Browser shared memory (`vn-devvn-shm-<app-name>-browser-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/dev/shm` in the browser StatefulSet, matching the upstream Compose `shm_size` requirement while providing a persistent Kubernetes volume. Chromium is also launched with `--disable-dev-shm-usage` and `--no-sandbox` in the pinned `maxun-browser:v0.0.3` image.
- **Private object storage (`<app-name>`)**: Stores screenshot outputs under `maxun-run-screenshots/` and uploaded documents under `maxun-documents/` inside the single private bucket. The S3 proxy exposes only the read-only screenshot prefix publicly.
- **Frontend and backend runtime**: No application PVC is mounted on these Deployments. They are stateless relative to PostgreSQL and object storage; Pod replacement recreates them from the pinned images and environment variables.

Back up the PostgreSQL PVC and private bucket together, and test restoring a run's Markdown output and screenshot URL after recovery. The browser `/dev/shm` claim can be recreated without losing database records, but preserve it if you rely on its persistent shared-memory contents or want the same browser workspace state after a Pod restart.

## Scaling

This template fixes all application workloads to one replica: the frontend, backend, and S3 proxy Deployments use `replicas: 1`, the browser StatefulSet uses `replicas: 1` with `serviceName` matching `<app_name>-browser`, and all Launchpad minimum/maximum replica annotations are `1`. Maxun uses PostgreSQL for metadata and object storage for binary outputs, but browser sessions, in-process queues, and the single browser WebSocket endpoint are not coordinated for multiple replicas. The template includes no HorizontalPodAutoscaler.

For vertical scaling, use Canvas resource cards or `kubectl set resources` on one workload at a time. Start from:

- Frontend: `50m` CPU / `12Mi` memory requests, `500m` CPU / `128Mi` memory limits.
- Backend: `100m` CPU / `51Mi` memory requests, `1` CPU / `512Mi` memory limits.
- Browser: `100m` CPU / `25Mi` memory requests, `1` CPU / `256Mi` memory limits.
- S3 proxy: `50m` CPU / `12Mi` memory requests, `500m` CPU / `128Mi` memory limits.
- PostgreSQL: `50m` CPU / `51Mi` memory requests, `500m` CPU / `512Mi` memory limits.
- Init containers and `pg-init`: `50m` CPU / `12Mi` memory requests, `500m` CPU / `128Mi` memory limits.

Change one resource dimension, then repeat cold start, registration/login, a scrape run, a screenshot run, a medium-page run, and a 60-second stability sample while checking OOM events, restarts, readiness flaps, logs, and CFS throttling. The validated `500m` backend CPU limit failed with `19.55%` throttling; `1` CPU was the smallest validated CPU limit for this workload. If browser workloads become heavier, increase the browser CPU/memory tier and keep the `/dev/shm` claim sized appropriately; if database history grows, expand the PostgreSQL claim.

To scale storage, expand `data-<app-name>-pg-postgresql-0` or `vn-devvn-shm-<app-name>-browser-0` only if the `openebs-backup` StorageClass supports expansion; otherwise stop writes, take a consistent backup, and migrate to a larger claim or a fresh instance. To run independent sets of users and robots, deploy another template instance with a different generated application name rather than increasing replicas on this one.

## Troubleshooting

### Login or registration does not work

Confirm the public URL, account email format, and password length. Maxun requires a valid email address and a password of at least six characters; `POST /auth/register` returns `USER_EXISTS` for an existing email, and `POST /auth/login` returns an authentication error for a wrong password. There is no email verification or self-service reset in `v0.1.2`.

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=200 | grep -i -E 'login|register|jwt|database'
kubectl -n <namespace> get ingress,pod | grep <app-name>
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/
```

If the page loads but login fails, check that the backend Pod is Ready and that `<app-name>-pg-conn-credential` exists and matches the KubeBlocks Cluster. If the account was created with an API key, use `x-api-key` for API calls; API calls without a valid cookie or key return HTTP `401`. For a forgotten password, an operator can update or recreate the user through the PostgreSQL database or redeploy with a new account; changing `jwt_secret` invalidates active sessions.

### PostgreSQL or `pg-init` stalls

The backend init container `wait-for-postgresql` waits for the `maxun` database before the backend starts, and `pg-init` creates that database. Inspect the KubeBlocks Cluster, PostgreSQL Pod, Job, Secret, and PVC first:

```bash
kubectl -n <namespace> get cluster,pod,job,pvc,secret | grep <app-name>
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> logs deploy/<app-name>-backend -c wait-for-postgresql --tail=100
kubectl -n <namespace> logs <app-name>-pg-postgresql-0 -c postgresql --tail=200
```

Confirm the Cluster is `Running`, the PostgreSQL Pod reports `4/4 Running`, `data-<app-name>-pg-postgresql-0` is `Bound`, and `<app-name>-pg-conn-credential` contains `host`, `port`, `username`, and `password`. If `pg-init` exhausted its retries, fix the database or storage condition and redeploy or recreate the Job without changing the application name.

### Object-storage uploads or screenshot URLs fail

The S3 proxy must reach `object-storage.objectstorage-system.svc.cluster.local:80` and the per-bucket Secret must exist. Check the proxy Pod, its `/healthz` endpoint, bucket resource, and backend upload logs:

```bash
kubectl -n <namespace> get deploy/<app-name>-s3-proxy objectstoragebucket | grep <app-name>
kubectl -n <namespace> logs deploy/<app-name>-s3-proxy --tail=200
kubectl -n <namespace> exec deploy/<app-name>-backend -- curl -fsS http://<app-name>-s3-proxy/healthz
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=300 | grep -i -E 'minio|uploading|screenshot|bucket'
```

Anonymous access to the private bucket is expected to be denied; only `/maxun-public/maxun-run-screenshots/...` is publicly readable. A public screenshot must be an existing object and return HTTP `200` with `image/png`; missing objects return `404`. The proxy rejects bodies above `64MiB` with `413`, and the public Ingress limits requests to `32m`. If uploads fail after changing credentials, restart the backend and proxy and verify `object-storage-key` plus `object-storage-key-<SERVICE_ACCOUNT>-<app-name>`.

### AI extraction, LLM runs, or document OCR fail

AI extraction requires a configured model provider. The template provides no built-in LLM service or API key; configure Anthropic, OpenAI, Ollama, or an OpenAI-compatible endpoint on the robot and check outbound HTTPS/DNS from the backend Pod. A blank API key is not a valid substitute for a provider endpoint.

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=300 | grep -i -E 'llm|openai|anthropic|ollama|provider|ocr|paddle'
kubectl -n <namespace> exec deploy/<app-name>-backend -- sh -c 'getent hosts media.githubusercontent.com raw.githubusercontent.com || true'
```

Document OCR downloads PaddleOCR model assets from `media.githubusercontent.com` and dictionaries from `raw.githubusercontent.com` on first use into the container's temporary home. If the Pod was replaced, the download may repeat; allow internet access or pre-seed the cache. Also verify the uploaded document type is supported (PDF, DOCX, XLSX, CSV, JPG, or PNG).

### Pods restart, OOM, or throttle under load

The validated profile uses `1` CPU / `512Mi` for the backend, `1` CPU / `256Mi` for the browser, `500m` / `128Mi` for frontend and S3 proxy, and `500m` / `512Mi` for PostgreSQL. Heavy browser pages, parallel runs, or large documents can increase CPU and memory; `500m` backend CPU was rejected in tuning because of `19.55%` CFS throttling.

```bash
kubectl -n <namespace> top pod -l cloud.sealos.io/deploy-on-sealos=<app-name> --containers
kubectl -n <namespace> describe pod <app-name>-browser-0
kubectl -n <namespace> logs deploy/<app-name>-backend --previous --tail=300
kubectl -n <namespace> logs <app-name>-pg-postgresql-0 -c postgresql --tail=200
```

Change one resource tier at a time, then repeat the validation sequence and a 60-second stability sample. Check `OOMKilled`, `restartCount`, readiness flaps, and CFS throttle ratio before moving to the next resource step.

### Logs show cleanup, fingerprint, or socket-listener warnings

The pinned `v0.1.2` backend emits several non-fatal messages during run cleanup: `Cannot stop: No active interpretation.`, `Error removing socket listeners: this.socket.removeAllListeners is not a function`, and `Modern fingerprint injection failed ... Using existing protection.` It may also log `Script injection attempt failed: page.waitForLoadState: Timeout 5000ms exceeded` on slow pages. In live validation, runs still completed with status `success`, screenshot objects were stored, and no sustained 5xx, OOM, or restart condition occurred.

```bash
kubectl -n <namespace> logs deploy/<app-name>-backend --tail=400 | grep -E 'Completed task|Execute scrape|Uploaded Binary Output|error|warn'
```

Treat repeated HTTP 5xx responses, Pod restarts, failed run status, or missing output as real failures. Do not disable the proxy or remove the browser service token while investigating; use the run page and backend logs to correlate the warning with a specific run. The reported missing `/app/crontab` file is expected because scheduled jobs use the database-backed schedule worker.

### Getting Help

- [Maxun documentation](https://docs.maxun.dev/)
- [Maxun Docker installation guide](https://docs.maxun.dev/installation/docker)
- [Maxun environment variables](https://docs.maxun.dev/installation/environment_variables)
- [Maxun API and SDK guides](https://docs.maxun.dev/category/api-reference)
- [Maxun GitHub issues](https://github.com/getmaxun/maxun/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Maxun is licensed under the [GNU Affero General Public License v3.0](https://github.com/getmaxun/maxun/blob/v0.1.2/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
