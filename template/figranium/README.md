# Deploy and Host Figranium on Sealos

Figranium is an open-source visual browser automation platform for building, scheduling, and executing web scraping and AI-agent workflows through a browser editor and REST API. This Sealos template runs the pinned `0.24.0` image as a single-replica StatefulSet with persistent data, captures, and shared-memory volumes, a bundled Playwright Chromium/Xvfb/noVNC stack, a public HTTPS endpoint, and first-user administrator setup.

![Figranium official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/figranium/website-screenshot.webp)

## About Hosting Figranium

The deployment creates one single-replica Figranium StatefulSet, one main container, four `1Gi` ReadWriteOnce claims on `openebs-backup`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The application listens on port `11345` and serves the visual editor, authentication screens, REST API, execution streams, and embedded browser viewer from the same origin. Its default application state uses JSON files under `/app/data`; no external database, Redis, message queue, object storage bucket, init container, ConfigMap, or Secret is created by this template.

The official image bundles Playwright Chromium, Xvfb on display `:99`, x11vnc, and two noVNC/websockify viewers. The template deliberately publishes only the application port through the root Ingress. Authenticated headful sessions reach the embedded viewer through the same-origin `/websockify` and `/websockify-low` routes using a short-lived, single-use viewer ticket bound to the signed-in session, so ports `54311` and `54312` stay internal. `SESSION_COOKIE_SECURE=1` and `TRUST_PROXY=1` keep cookies and forwarded-host handling consistent behind Sealos TLS Ingress.

Live Sealos validation on 2026-12-19 created the first administrator account, confirmed an authenticated `/api/auth/me` session, ran two saved browser tasks through `navigate`, `get_content`, clicking `/projects`, and waiting for `h1`, and reached `https://figranium.dev/projects`. A headful session rendered a real Chromium page through the same-origin noVNC viewer. Unauthenticated `GET /api/tasks` returned HTTP `401` with `{"error":"INVALID_API_KEY"}`, and an unknown `/api/auth/does-not-exist` route returned HTTP `404` with `{"error":"API_NOT_FOUND"}`. Deleting the Pod preserved the user account, tasks, execution records, and signed-in session, and the final `4` CPU / `1024Mi` profile passed a 60-second stability window with zero OOM kills and zero restarts.

## Common Use Cases

- **Visual browser automation**: Build reusable Agent-mode tasks from navigation, click, type, wait, scroll, JavaScript, hover, screenshot, extraction, condition, loop, variable, upload, and error-handling actions.
- **HTTP scraping and structured extraction**: Use Scrape mode for lightweight HTTP workflows that extract structured data without launching a full browser.
- **Scheduled operations and API-triggered runs**: Run saved tasks from the editor, through the built-in scheduler, or from external systems using scoped API keys and runtime variables.
- **Headful debugging and inspection**: Watch an active browser session in the built-in noVNC viewer, inspect selectors, and review screenshots, recordings, and step-level results in Executions.
- **Download and file workflows**: Store downloaded files and upload inputs in Cabinets, then pass them into automated browser tasks.
- **AI-agent and developer integrations**: Trigger browser or scraping tasks from agents, CI jobs, internal tools, or scripts through the REST API without operating a separate browser farm.

## Dependencies for Figranium Hosting

- A Sealos workspace able to schedule one StatefulSet replica with the validated `4` CPU and `1024Mi` memory limits and `400m` CPU and `102Mi` memory requests.
- Four `1Gi` ReadWriteOnce volumes provisioned on `openebs-backup`: one shared claim mounted at both `/app/data` and `/app/src/data`, one at `/app/public/captures`, one at `/app/src/public/captures`, and one at `/dev/shm` for Chromium shared memory.
- A modern browser with WebSocket and Canvas support for the editor, live execution updates, and the embedded noVNC viewer.
- A public HTTPS hostname with WebSocket upgrade support. The template's Ingress provides managed TLS, HTTP-to-HTTPS redirects, HTTP/1.1 proxy handling, buffering disabled for streams, and 300-second proxy read and send timeouts.
- Outbound HTTPS access from the Pod to the websites targeted by tasks and to any external services or credentials configured by the operator. The template disables Figranium telemetry with `FIGRANIUM_TELEMETRY_ENABLED=false`.
- No external PostgreSQL, Redis, message queue, S3 bucket, object storage service, init container, or sidecar. The default disk-backed storage mode is enabled by leaving `DB_TYPE` unset.
- At least one administrator account created through first-run setup. There are no preset credentials or deployment-time password inputs.

### Deployment Dependencies

- [Figranium official website](https://figranium.dev) - Product overview, hosted options, and quick start.
- [Figranium documentation](https://figranium.dev/docs) - Feature guides, task actions, scheduling, API usage, and deployment documentation.
- [Figranium GitHub repository](https://github.com/figranium/browsers) - Application source code, Docker build definition, issue tracker, and release history.
- [Official Docker Compose deployment file](https://github.com/figranium/browsers/blob/v0.24.0/docker-compose.deploy.yml) - Upstream port, volume, and environment contract for the `0.24.0` release.
- [Official Dockerfile](https://github.com/figranium/browsers/blob/v0.24.0/Dockerfile) - Multi-architecture build, Playwright Chromium, Xvfb, x11vnc, noVNC, and entrypoint definition.
- [Figranium container package](https://github.com/figranium/browsers/pkgs/container/figranium) - Published GHCR image used by this template.
- [Figranium v0.24.0 release](https://github.com/figranium/browsers/releases/tag/v0.24.0) - Release matching the pinned image digest.
- [Figranium GitHub issues](https://github.com/figranium/browsers/issues) - Upstream bug reports, support requests, and troubleshooting discussions.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/figranium`)**: Defines the Figranium title, official website, GitHub repository, English and Chinese descriptions, icon, website screenshot, README links, `tool` category, and generated `app_name` and `app_host` defaults. It declares no user inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one fixed replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token mounting, sets `terminationGracePeriodSeconds: 30`, uses `RuntimeDefault` seccomp, and runs as UID/GID `1000:1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`.
- **Figranium main container (`${{ defaults.app_name }}`)**: Runs the pinned `ghcr.io/figranium/figranium:0.24.0@sha256:3d8caef907374f9465bae73dac2219ebbbe508e2f4055096bbdb6292082fd0f1` image with `imagePullPolicy: IfNotPresent`, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped. It serves the web application and API on named port `http` at `11345/tcp`.
- **Shared application-data claim (`vn-appvn-data`)**: A `volumeClaimTemplates` entry requests `1Gi` with `ReadWriteOnce` access on `openebs-backup` and is mounted at both `/app/data` and `/app/src/data`. The dual mount keeps both runtime paths on one writable UID `1000` volume and stores users, sessions, API keys, tasks, executions, schedules, cabinets, and configuration.
- **Capture claims (`vn-appvn-publicvn-captures` and `vn-appvn-srcvn-publicvn-captures`)**: Two separate `1Gi` ReadWriteOnce claims on `openebs-backup` mount at `/app/public/captures` and `/app/src/public/captures`, preserving screenshots and downloaded captures across Pod replacement.
- **Shared-memory claim (`vn-devvn-shm`)**: A dedicated `1Gi` ReadWriteOnce claim mounts at `/dev/shm` for Chromium and task-rendering shared memory instead of using an `emptyDir`.
- **Embedded browser stack**: The image starts Xvfb on display `:99`, loopback-only x11vnc processes on ports `5900` and `5901`, and two websockify/noVNC listeners on internal ports `54311` and `54312`. The Node server authenticates upgrades and proxies the same-origin `/websockify` and `/websockify-low` routes to those internal listeners.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` on named port `http` and forwards traffic to container port `11345/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, a `32m` request body limit, 64k request and proxy buffers, HTTP/1.1 proxying, buffering disabled for streaming, 300-second read and send timeouts, and a 30-day cache rule for JS, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `Figranium` opens the generated HTTPS root URL from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one StatefulSet with one container, four `1Gi` ReadWriteOnce PVCs, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no init container, sidecar, Job, ConfigMap, Secret, database cluster, Redis service, or object storage bucket.

**Configuration:**

- **Image and listening port**: `ghcr.io/figranium/figranium:0.24.0@sha256:3d8caef907374f9465bae73dac2219ebbbe508e2f4055096bbdb6292082fd0f1` with `imagePullPolicy: IfNotPresent`. `NODE_ENV=production`, `HOST=0.0.0.0`, and `PORT=11345` bind the Node server to the container port; the Service maps `80` to named port `http`.
- **Public host and TLS**: The Ingress host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` and uses `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`. The App entry opens `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. Defaults generate `figranium-${{ random(8) }}` for both the application name and host label.
- **Proxy and session settings**: `TRUST_PROXY=1` makes Express trust Sealos forwarded headers for secure cookies and public-host handling. `SESSION_COOKIE_SECURE=1` marks the session cookie `HttpOnly`, `Secure`, and `SameSite=Strict`; `TZ=UTC` sets the container timezone, and `FIGRANIUM_TELEMETRY_ENABLED=false` disables anonymous product telemetry.
- **Persistent application data**: `/app/data` is the primary `DATA_DIR` and stores `users.json`, `session_secret.txt`, `sessions/`, `api_keys.json`, `tasks.json`, `executions.json`, `execution-results/`, `cabinets/`, cookie states, proxies, credentials, and UI settings. The same `vn-appvn-data` claim is mounted at `/app/src/data` so code resolving data relative to `/app/src` writes to the same UID `1000` PersistentVolume.
- **Captures and Chromium shared memory**: `/app/public/captures` and `/app/src/public/captures` live on separate `1Gi` claims and hold screenshots and downloaded files exposed through authenticated capture routes. `/dev/shm` is a separate `1Gi` claim required by Chromium under the container's memory limit.
- **First-boot and account model**: On a fresh deployment, `GET /api/auth/check-setup` reports `setupRequired: true` and the UI presents the **Create Account** setup screen. The first submission to `POST /api/auth/setup` creates the sole local administrator with a name, valid email, and password of 8-128 characters, stores a bcrypt hash in `/app/data/users.json`, rotates the session, and signs the browser in. Later setup attempts return HTTP `403 ALREADY_SETUP`; subsequent visits use `/login` and `POST /api/auth/login`. There are no default credentials.
- **Sessions and optional two-factor authentication**: Sessions are stored under `/app/data/sessions` and signed with the auto-generated or persisted `session_secret.txt`; cookies roll with a seven-day lifetime. Settings can enable authenticator-based two-factor authentication with single-use recovery codes. There is no email password-reset flow; recovery requires recovery codes or operator-level restoration/replacement of `/app/data/users.json` from a backup.
- **API keys and response contracts**: **Settings → API Keys** creates named secrets with `tasks:read`, `tasks:run`, or `tasks:manage` permissions and optional task allowlists; secrets are hashed at rest and displayed once. Clients send `x-api-key: <key>` or `Authorization: Bearer <key>`. `GET /api/tasks` supports a session or API key and returns HTTP `401 {"error":"INVALID_API_KEY"}` when neither is valid; unknown API routes return HTTP `404 {"error":"API_NOT_FOUND"}`. `GET /api/health` is public and reports version `0.24.0`, storage mode, execution protection, and captcha state.
- **Resource protection and queueing**: The built-in resource monitor reads cgroup memory and pauses task acquisition when available memory is below `max(RESOURCE_MEMORY_RESERVE_MB, 15% of limit)` (default reserve `512Mi`) or normalized CPU load reaches `RESOURCE_CPU_THRESHOLD=0.9`. Excess runs wait in a FIFO queue capped at `MAX_EXECUTION_QUEUE=50` with `EXECUTION_QUEUE_TIMEOUT_MS=600000` (10 minutes). This guard is why a `512Mi` Pod reports `Busy` and queues tasks indefinitely: the default `512Mi` reserve equals the entire memory limit.
- **Health probes**: Startup, readiness, and liveness call `GET /api/health` on named port `http`. Startup runs every 5 seconds with a 3-second timeout and failure threshold `60`; readiness runs every 5 seconds with threshold `3`; liveness runs every 30 seconds with a 5-second timeout and threshold `3`.
- **Security context and storage mode**: The Pod runs non-root as UID/GID `1000:1000`, drops all Linux capabilities, disallows privilege escalation, and disables ServiceAccount token mounting. The template leaves `DB_TYPE` unset so Figranium uses its built-in disk storage on `/app/data`; optional PostgreSQL or external integrations documented upstream are not enabled.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Figranium main container | 400m | 4 | 102Mi | 1024Mi | 4 x 1Gi ReadWriteOnce: shared `/app/data` and `/app/src/data`, `/app/public/captures`, `/app/src/public/captures`, `/dev/shm` |

Live Sealos tuning on 2026-12-19 tested CPU tiers independently with `1024Mi` memory. A `500m` CPU limit throttled `148/204` CFS periods (`72.55%`) and failed. `1` CPU / `1024Mi` peaked at `1.0307` cores and `557.91Mi` memory with `36.73%` CFS throttling and failed. `2` CPU / `1024Mi` peaked at `1.5934` cores (`79.7%` of limit) and `568.24Mi` with `6.77%` throttling, exceeding the 70% CPU ceiling. `3` CPU / `1024Mi` peaked at `2.6258` cores (`87.5%`) and `561.4Mi` with `3.39%` throttling, also exceeding the ceiling. A `4` CPU / `512Mi` Pod started and completed first-user setup, but the resource monitor stayed permanently `Busy` because available memory could never exceed the `512Mi` reserve; tasks remained queued.

The final `4` CPU / `1024Mi` profile passed cold start, first-administrator setup, two saved-task executions, headful noVNC rendering, API positive and negative checks, and Pod replacement with persisted account, tasks, executions, and session. Its 135.59-second evidence run collected 70 samples with a `2.2464`-core CPU peak (`56.2%` of limit), `559.75Mi` memory peak, `9/1147` throttled CFS periods (`0.78%`), zero OOM kills, zero restarts, and all samples Ready. Requests follow the Sealos ladder values `400m` CPU and `102Mi` memory.

## Why Deploy Figranium on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, supplying the compute, storage, networking, and operations layer for a private browser automation workspace:

- **One-click deployment**: Create the StatefulSet, four persistent volumes, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect StatefulSet status, Pods, PVCs, events, logs, Services, and Ingress from Canvas while keeping the browser runtime isolated in one Pod.
- **Persistent automation state**: Keep administrators, sessions, API keys, tasks, execution history, cabinets, and captures on dedicated ReadWriteOnce volumes across Pod restarts.
- **Automatic public HTTPS and WebSockets**: Receive a certificate-backed hostname through Ingress, with TLS cookies, same-origin API calls, and authenticated `/websockify` access to headful Chrome without exposing VNC ports.
- **Pay-as-you-go resources**: Start from the measured `400m / 102Mi` request profile and grant the validated `4` CPU and `1024Mi` limits needed for Chromium and task execution.
- **Canvas, AI dialog, and resource cards**: Review resource pressure, inspect browser logs, and resize CPU, memory, or storage interactively as automation workloads change.

## Deployment Guide

1. Open the [Figranium template](https://sealos.io/products/app-store/figranium) and click **Deploy Now**.
2. Confirm the generated application name and public host, leave the defaults unchanged, and submit the deployment.
3. A typical deployment completes in 2-3 minutes after the image is available. Inspect Canvas for the StatefulSet, Pod, four PVCs, Service, Ingress, and App resources.
4. Wait for the Pod to report `1/1 Running` with zero restarts and for all four PVCs to report `Bound`. The `vn-appvn-data` claim is mounted at both `/app/data` and `/app/src/data`; the two captures claims and the `/dev/shm` claim must also be bound.
5. Open the generated HTTPS address or click the Figranium App card. On the first visit, complete **Create Account** with an administrator name, email, and a password of at least 8 characters.
6. Open the Dashboard, create an Agent-mode Task, add a `navigate` action for a target site, add `get_content` or `wait_selector`, save the Task, and run it. Confirm the execution result appears in **Executions** with `outcome=success`.
7. Open a headful browser session, wait for the embedded viewer to load over `/websockify`, and verify that the remote Chromium screen renders inside the application. Keep internal ports `54311` and `54312` private.
8. Open **Settings → API Keys**, create a least-privilege key, record the secret once, and test authenticated and unauthenticated API calls. Confirm unauthenticated `GET /api/tasks` returns HTTP `401` and a nonexistent `/api/auth/does-not-exist` route returns HTTP `404`.
9. Delete the Pod or scale the StatefulSet back to one replica and confirm that the account, Tasks, Executions, and session remain available from the persistent claims.
10. Review the Pod logs for sustained readiness, API errors, or OOM events, then remove temporary Tasks, captures, API keys, and unused test deployments.

## Login and First Administrator Setup

The public entry is `https://<app_host>.<Sealos domain>/`. Figranium has no preset administrator, default password, demo account, or deployment-time credential input. The first visitor creates the local administrator during setup; subsequent visitors sign in on the login screen.

1. Open the public HTTPS address. The SPA calls `GET /api/auth/me` and `GET /api/auth/check-setup`. With no accounts in `/app/data/users.json`, it displays the **Create Account** setup screen.
2. Enter a display name, a valid email address, a password of 8-128 characters, and the matching confirmation, then click **Create Account**. The browser sends `POST /api/auth/setup`, creates the administrator with a 12-round bcrypt password hash, rotates the session, and returns to the Dashboard.
3. Confirm that `GET /api/auth/me` reports an authenticated session. Once the first account exists, `POST /api/auth/setup` returns HTTP `403 {"error":"ALREADY_SETUP"}` and `/signup` redirects to `/login`.
4. Later visits use **Email**, **Password**, and **Authenticate** on `/login`, which submits `POST /api/auth/login`. Sessions are stored under `/app/data/sessions`, use an HttpOnly/Secure/SameSite=Strict cookie, and roll for seven days while active.
5. In **Settings**, enable two-factor authentication if required. Enrollment returns a TOTP secret and `otpauth://` URI, then verifies a 6-digit code before enabling it and displays single-use recovery codes once.
6. There is no self-service email password reset. If the administrator password is lost, use a saved recovery code if 2FA is enabled, or restore `/app/data/users.json` from backup; an operator can alternatively remove the account record on the PVC to return the application to first-run setup. Bcrypt password hashes cannot be reversed. Keep the PVC backed up and store recovery codes securely.
7. For API access, open **Settings → API Keys** and click **Create API key**. Choose a name, a minimum access level (`tasks:read`, `tasks:run`, or `tasks:manage`), and optional task limits. Copy the secret immediately because it is shown only once and stored hashed.

## Using Figranium

### Tasks, executions, and cabinets

The sidebar opens **Dashboard**, **Templates**, **Executions**, **Vault**, **Cabinets**, and **Settings**. Agent-mode Tasks combine browser actions, control flow, variables, and extraction steps; Scrape-mode Tasks use lightweight HTTP requests. Save a Task, run it from the editor or API, and inspect history, screenshots, and step results in **Executions**. **Cabinets** stores downloaded files and upload inputs in the persistent data directory.

In live validation, an Agent-mode Task used `navigate`, `get_content`, `click` on `/projects`, and `wait_selector` for `h1`. Two executions, `run_1797630836068_214` and `run_1797630842357_964`, completed with `outcome=success` and reached `https://figranium.dev/projects`. After the Pod was deleted and recreated, the same account, Task, execution history, and browser session were still present.

### Headful browser viewer

Figranium's embedded viewer connects to Xvfb through x11vnc and websockify. Open a headful session from the application and use the built-in viewer; the client upgrades over `wss://<app-host>.<Sealos domain>/websockify` using the signed-in session and a short-lived single-use ticket. Do not expose container ports `54311` or `54312`, and do not attempt a direct VNC connection to port `5900`. In live validation, the viewer rendered a real `figranium.dev` Chromium session through the same HTTPS hostname.

### API access

Use a scoped API key over HTTPS. The same-origin UI uses its session cookie, while external clients send `x-api-key` or `Authorization: Bearer`:

```bash
BASE=https://<app-host>.<Sealos domain>
API_KEY=<secret-from-settings>
TASK_ID=<task-id>

curl -fsS "$BASE/api/health"
curl -fsS "$BASE/api/tasks" \
  -H "Authorization: Bearer $API_KEY"
curl -fsS -X POST "$BASE/api/tasks/$TASK_ID/api" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"variables":{"query":"books"}}'
curl -fsS "$BASE/api/executions/list" \
  -H "Authorization: Bearer $API_KEY"
```

`POST /api/tasks/<id>/api` queues a saved Task with runtime variables such as `{$query}`; `GET /api/executions/list` returns summarized runs visible to that key. Negative checks confirmed unauthenticated `GET /api/tasks` returns HTTP `401 {"error":"INVALID_API_KEY"}` and an unknown API route returns HTTP `404 {"error":"API_NOT_FOUND"}`. Invalid scoped permissions return HTTP `403`.

### Scheduling

The application includes a built-in scheduler. Save visual periodic, hourly, daily, weekly, or monthly schedules or use a 5-field cron expression in Advanced mode. Schedules are stored with Task metadata in `/app/data` and inspected through the Task UI or `/api/schedules` routes. Keep the single Pod running for scheduled work; scaling the workload to zero pauses all schedules.

## Storage and Persistence

All authoritative server state is on the four template claims. `vn-appvn-data` is a single `1Gi` ReadWriteOnce volume mounted at both `/app/data` and `/app/src/data`; it holds `/app/data/users.json`, `/app/data/sessions`, `/app/data/tasks.json`, `/app/data/executions.json`, `/app/data/execution-results`, `/app/data/cabinets`, API keys, cookies, credentials, and settings. Mounting the same claim at `/app/src/data` keeps both path conventions on the same UID `1000` volume and avoids permission drift between them.

`vn-appvn-publicvn-captures` and `vn-appvn-srcvn-publicvn-captures` each provide `1Gi` at `/app/public/captures` and `/app/src/public/captures` for screenshots and downloaded files. `vn-devvn-shm` provides `1Gi` at `/dev/shm` for Chromium. Deleting the StatefulSet or Pod does not delete StatefulSet-created PVCs; explicitly deleting a claim permanently loses its stored data.

The default storage backend is disk-based JSON under `/app/data`. Optional PostgreSQL configuration documented upstream is available through `DB_TYPE` and `DB_*` variables, but this template does not enable or provision a database cluster. For a cold backup, stop the StatefulSet, snapshot or archive all four claims, and restart. To grow data storage, resize the claim if the StorageClass supports expansion or provision larger claims and copy the data before recreating the workload. Clean old captures, execution results, and cabinet files when the claims approach capacity.

## Scaling

This template fixes the StatefulSet to one replica with `spec.replicas: 1` and matching Launchpad minimum and maximum replica annotations. Multiple replicas cannot safely share the ReadWriteOnce claims, local JSON files, in-process execution queue, scheduler, Xvfb display, or VNC password files. For more capacity, deploy independent Figranium instances with separate volumes and hostnames.

Scale vertically from the Sealos resource card in Canvas or with `kubectl set resources statefulset/<app-name>`. Move one Sealos ladder step at a time. The validated baseline is `400m` CPU and `102Mi` memory requests with `4` CPU and `1024Mi` memory limits. CPU tiers below `4` exceeded the 70% usage ceiling or throttled heavily during Chromium cold start and task execution, and a `512Mi` memory limit permanently triggers the `512Mi` memory-reserve guard so executions wait in the queue. After any change, repeat cold start, first-login verification, two representative Task runs, a headful viewer check, log review, OOM/restart checks, and a 60-second stability window.

Storage grows across the four `1Gi` claims. Remove unused captures and cabinet items, shorten retention, or move execution output when `/app/data` or capture volumes fill. If you require horizontal throughput, run independent single-replica instances behind separate hostnames and route external jobs to the appropriate API endpoint. The template exposes no horizontal pod autoscaler.

## Troubleshooting

### Tasks remain queued and health reports Busy

Figranium pauses execution acquisition when available cgroup memory is below the default `512Mi` or `15%` reserve, or when normalized CPU load reaches `0.9`. At a `512Mi` memory limit, `max(512Mi, 15%)` equals the full limit, so available memory is always below the reserve and the Pod remains `Busy`. Raise memory to at least `1024Mi` and keep the `4` CPU limit for Chromium; at `1024Mi` the final run showed about `560Mi` used and zero OOM kills.

```bash
kubectl -n <namespace> get pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].state}'
kubectl -n <namespace> top pod <pod-name>
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

Confirm the `protection` block shows `pressure: "Normal"`, `maxConcurrent` is at least `1`, and `queued` drains. If CPU load is the trigger, reduce concurrent tasks or raise the CPU limit one ladder tier.

### The headful viewer does not connect or WebSocket upgrades fail

Open the viewer from the Figranium UI over the same `https://<app-host>.<Sealos domain>` origin while signed in. The viewer requires the session cookie, a valid one-time viewer ticket, `SESSION_COOKIE_SECURE=1`, and `TRUST_PROXY=1`; `wss://.../websockify` and `wss://.../websockify-low` are proxied through port `11345`. Container ports `54311` and `54312` and loopback x11vnc ports `5900` and `5901` are intentionally not exposed.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> exec <pod-name> -c <app-name> -- sh -lc 'ss -lntp 2>/dev/null || netstat -lntp 2>/dev/null'
```

Check that the Ingress keeps HTTP/1.1, proxy buffering disabled, and 300-second WebSocket timeouts. If a proxy in front of Sealos rewrites `Host`, send the original host and HTTPS headers consistently so same-origin checks and viewer tickets remain valid.

### Login loops, API calls return 401, or setup is rejected

Session cookies are `Secure` and require HTTPS; plain HTTP access will not retain a signed-in session. A missing or invalid API key on protected routes returns HTTP `401 {"error":"INVALID_API_KEY"}`, while an unknown API route returns HTTP `404 {"error":"API_NOT_FOUND"}`. After the first account exists, `POST /api/auth/setup` returns HTTP `403 ALREADY_SETUP`.

```bash
curl -i https://<app-host>.<Sealos domain>/api/tasks
curl -fsS https://<app-host>.<Sealos domain>/api/auth/me
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

Use `Authorization: Bearer <api-key>` or `x-api-key: <api-key>` for API clients, and create a new key from **Settings → API Keys** if a secret was lost. Recreating a key revokes the old access path when you delete the old key.

### Account, tasks, or icons disappear after Pod replacement

Confirm all four PVCs are `Bound` and that `vn-appvn-data` is mounted at both `/app/data` and `/app/src/data`. The container must run as UID/GID `1000` with `fsGroup: 1000`; changing those values or removing either mount can make `/app/src/data` fall back to a non-persistent container path. Inspect events and storage:

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> logs <pod-name> -c <app-name> --previous
```

Restore the PVC snapshot or backup if data was deleted. Deleting a PVC is irreversible for the data it held.

### Chromium launch, screenshot, or shared-memory failures

Chromium requires `/dev/shm` capacity. The template mounts a dedicated `1Gi` claim at `/dev/shm` instead of an `emptyDir`, and drops all capabilities while keeping UID/GID `1000`. If task logs show `Failed to launch browser`, shared-memory errors, or empty screenshots, verify the `vn-devvn-shm` claim is `Bound` and mounted, inspect Pod events for OOMKilled or evicted states, and raise memory only after checking the resource guard. Do not add `SYS_ADMIN` or privilege escalation.

### The first probe fails or the Pod restarts during startup

The container uses `GET /api/health` for startup, readiness, and liveness. Startup allows up to 60 failed five-second checks before failing. Confirm the image digest was pulled, all four PVCs are bound, port `11345` is listening, and `/api/health` returns version `0.24.0`. If startup is slow on a constrained node, raise CPU one ladder step and retest rather than extending the probe indefinitely.

### Getting Help

- [Figranium documentation](https://figranium.dev/docs)
- [Figranium GitHub issues](https://github.com/figranium/browsers/issues)
- [Figranium v0.24.0 release](https://github.com/figranium/browsers/releases/tag/v0.24.0)
- [Sealos documentation](https://sealos.io/docs)

## License

Figranium is licensed under the [GNU General Public License v3.0 only](https://github.com/figranium/browsers/blob/v0.24.0/LICENSE) (`GPL-3.0-only`). The upstream Dockerfile and package metadata both declare `GPL-3.0-only`; bundled third-party packages, browser components, and optional integrations retain their own licenses. Review the repository license and dependency notices before redistributing the image or offering it as a network service. This Sealos template is distributed under the templates repository license.
