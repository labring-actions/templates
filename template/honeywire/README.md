# Deploy and Host HoneyWire on Sealos

HoneyWire is an open-source cyber deception and canary platform that centralizes distributed tripwire sensors, correlates high-signal intrusion events, and presents them in a Vue dashboard. This Sealos template runs the pinned `v2.1.0` Hub image as a single-replica StatefulSet with a persistent SQLite volume, public HTTPS access, WebSocket live updates, and first-run Master Password initialization.

![HoneyWire official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/honeywire/website-screenshot.webp)

## About Hosting HoneyWire

The deployment creates one single-replica HoneyWire StatefulSet, one main container, one `1Gi` ReadWriteOnce claim on `openebs-backup`, one ClusterIP Service, two TLS Ingresses, and one Sealos App entry. The Hub listens on port `8080` and serves the embedded Vue dashboard, authentication endpoints, agent APIs, and dashboard WebSocket from the same container. Runtime state is stored in SQLite at `/data/honeywire.db` in WAL mode. The template provisions no external PostgreSQL, Redis, message queue, object storage bucket, init container, sidecar, Job, ConfigMap, or Secret.

The image is based on `gcr.io/distroless/static-debian12:nonroot` and runs as UID/GID `65532:65532` with a read-only root filesystem, all Linux capabilities dropped, ServiceAccount token mounting disabled, `RuntimeDefault` seccomp, and `fsGroupChangePolicy: OnRootMismatch`. The root Ingress publishes the dashboard and standard API routes; a dedicated `-ws` Ingress publishes `/api/v2/ws` with WebSocket protocol handling and 3600-second read and send timeouts. `HW_ENV=production` marks the `hw_auth` cookie `HttpOnly`, `Secure`, and `SameSite=Strict`, while `HW_TRUST_PROXY=true` preserves forwarded client IPs for login rate limiting and audit logs. HoneyWire sensors run on separate Linux hosts with their own Docker environments and authenticate to the Hub using per-node API keys; the Hub does not launch sensor containers inside its Pod.

Live Sealos validation on 2026-12-19 initialized a fresh Hub through the **Initialize Sentinel** screen, signed in with the Master Password, created node `Sealos QA Node`, installed official sensor `hw-sensor-tcp-tarpit` (TCP Tarpit / Credential Trap), upgraded `/api/v2/ws` through the dedicated Ingress with HTTP `101`, received `200 {"status":"alive"}` from `/api/v2/heartbeat`, and ingested an event through `/api/v2/event` with `200 {"status":"success"}`. The dashboard showed `1 Unread`, `Event Volume 1`, `Active Threat Queue`, and `Fleet Uptime 100.00%`. Unauthenticated `GET /api/v2/nodes` returned HTTP `401`, an incorrect password returned HTTP `401 {"error":"Invalid Password"}`, an unknown API route returned HTTP `404`, and public `GET /api/v2/version` returned HTTP `200 {"version":"2.1.0"}`. Deleting the Pod recreated it through the StatefulSet with setup state, node API key, installed sensor, and event history intact; the browser session required signing in again because sessions live in process memory. The final `50m / 12Mi` request and `500m / 128Mi` limit profile passed a 75.47-second sampling window with 49 samples, a `0.006`-core CPU peak, a `7.0MiB` memory peak, zero OOM kills, and zero restarts.

## Common Use Cases

- **Internal-network deception**: Place honeypot services and tripwires around sensitive segments so unauthorized access produces high-fidelity alerts.
- **Canary tokens and tripwires**: Detect unexpected reads of sensitive files, probes against closed ports, or scans targeting decoy services.
- **Lateral movement early warning**: Correlation of events from multiple nodes and sensors reveals attacker exploration across hosts.
- **Security operations alerting**: Forward events to Discord, Slack, Ntfy, or Gotify and send RFC5424 Syslog messages to Splunk, Elastic, Wazuh, Vector, or another SIEM.
- **Custom and community sensors**: Implement the HoneyWire Event Standard in any language and post events to the Hub with a node API key.
- **Lab validation and firedrills**: Exercise detection paths with official sensors and `honeywire firedrill` before production rollout.

## Dependencies for HoneyWire Hosting

- A Sealos workspace able to schedule one StatefulSet replica with the validated `500m` CPU and `128Mi` memory limits and `50m` CPU and `12Mi` memory requests.
- One `1Gi` ReadWriteOnce persistent volume on `openebs-backup` mounted at `/data` for `/data/honeywire.db` and its SQLite WAL files. No external database, cache, or object storage service is required.
- A modern browser with WebSocket support for the dashboard and live event updates.
- A public HTTPS hostname with WebSocket upgrade support. The template Ingresses provide managed TLS, HTTP-to-HTTPS redirects, a `32m` request body limit, 64k header and proxy buffers, HTTP/1.1 proxying, buffering disabled for streams, 300-second root proxy timeouts, and 3600-second WebSocket timeouts.
- At least one separate Linux host with Docker when deploying real HoneyWire sensors. Sensors require outbound HTTPS to the public Hub endpoint and access to the decoy ports configured for each sensor, such as TCP `2222` for the TCP Tarpit.
- Outbound HTTPS from the Hub to the public sensor manifest registry (`raw.githubusercontent.com`) for catalog and update checks, plus any configured webhook or Syslog destinations. During validation the Hub logged a transient registry fetch warning while the dashboard, API, and WebSocket remained healthy.
- No preset administrator, default password, username, or deployment-time credential input. The first visitor completes the **Initialize Sentinel** screen and sets the Master Password.

### Deployment Dependencies

- [HoneyWire official website](https://honeywire.dev/) - Product overview, feature summary, and deployment positioning.
- [HoneyWire GitHub repository](https://github.com/andreicscs/HoneyWire) - Hub, sensors, SDKs, Setup Wizard source code, and issue tracker.
- [HoneyWire Operations Guide](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/operations.md) - Node creation, sensor deployment, synchronization, updates, and teardown.
- [HoneyWire Hub API Reference](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/hub/backend/API.md) - Authentication, node, sensor, configuration, and event endpoint contracts.
- [HoneyWire Event Data Contract](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/dataContracts.md) - Universal Event Standard payloads for official and custom sensors.
- [Official Docker Compose file](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Hub/docker-compose.yml) - Upstream Hub container, volume, permission, and environment contract for `v2.1.0`.
- [Official Hub Dockerfile](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Hub/Dockerfile) - Multi-stage Vue, Go, and distroless image build definition.
- [HoneyWire Hub container package](https://github.com/andreicscs/HoneyWire/pkgs/container/honeywire-hub) - Published GHCR image used by this template.
- [HoneyWire Hub v2.1.0 release](https://github.com/andreicscs/HoneyWire/releases/tag/hub/v2.1.0) - Release matching the pinned image digest.
- [HoneyWire GitHub issues](https://github.com/andreicscs/HoneyWire/issues) and [discussions](https://github.com/andreicscs/HoneyWire/discussions) - Upstream support, bug reports, and roadmap discussions.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/honeywire`)**: Defines the HoneyWire title, official website, GitHub repository, English and Chinese descriptions, SVG icon, website screenshot, README links, `monitor` and `tool` categories, and generated `app_name` and `app_host` defaults. It declares no user inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one fixed replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token mounting, sets `terminationGracePeriodSeconds: 30`, uses `RuntimeDefault` seccomp, and runs as UID/GID `65532:65532` with `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch`.
- **HoneyWire Hub main container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/andreicscs/honeywire-hub:v2.1.0@sha256:13ac0c0204c68cfc8b06e11351aed8a90095de16db1e2f8db7aabc99da9755cb` with `imagePullPolicy: IfNotPresent`, `allowPrivilegeEscalation: false`, a read-only root filesystem, and all Linux capabilities dropped. It serves the embedded Vue UI and API on named port `http` at `8080/tcp`. Startup logs show database migration from schema `0` to `2` and background workers for Updater, SIEM, WebSocket, Auth, Notify, Node, StateMonitor, and Retention.
- **Persistent data claim (`vn-data`)**: A `volumeClaimTemplates` entry requests `1Gi` with `ReadWriteOnce` access on `openebs-backup` and mounts at `/data`, creating PVC `vn-data-<app_name>-0` at runtime. The SQLite database `/data/honeywire.db` and its WAL files store setup state, the bcrypt Master Password hash, the Hub endpoint URL, nodes and node API keys, installed sensor definitions and environment values, heartbeats, events, notification settings, SIEM configuration, and retention settings.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` on named port `http` and forwards traffic to container port `8080/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, a `32m` body limit, 64k request and proxy buffers, HTTP/1.1 proxying, buffering disabled, 300-second read and send timeouts, and a 30-day cache rule for JS, CSS, GIF, JPEG, and PNG assets. It routes prefix `/` to the Service.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: Publishes the same HTTPS host for prefix `/api/v2/ws` with `nginx.ingress.kubernetes.io/backend-protocol: WS`, `proxy-read-timeout: '3600'`, `proxy-send-timeout: '3600'`, a `32m` body limit, and HTTP-to-HTTPS redirect. This dedicated route keeps long-lived dashboard WebSocket upgrades alive without changing the root Ingress timeouts.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `HoneyWire` opens the generated HTTPS root URL from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one StatefulSet with one container, one `1Gi` ReadWriteOnce PVC, one ClusterIP Service, two TLS Ingresses, and one App entry. Sensor containers, notification receivers, and SIEM collectors are external integrations created and operated outside this template.

**Configuration:**

- **Image and listening port**: `ghcr.io/andreicscs/honeywire-hub:v2.1.0@sha256:13ac0c0204c68cfc8b06e11351aed8a90095de16db1e2f8db7aabc99da9755cb` with `imagePullPolicy: IfNotPresent`. `HW_PORT=8080` binds the Hub to container port `8080` (named `http`); the Service maps port `80` to that named port.
- **Public host and TLS**: The Ingress hosts are `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` and use `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`. The App entry opens `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. Defaults generate `honeywire-${{ random(8) }}` for both the application name and host label. The template declares no `spec.inputs`.
- **Proxy and runtime environment**: `HW_ENV=production` enables the `Secure` attribute on the dashboard cookie, `HW_TRUST_PROXY=true` trusts Sealos forwarded headers so login rate limiting and audit logs see client IPs, `TZ=Asia/Shanghai` sets container log timestamps to China Standard Time, and `HW_DB_PATH=/data/honeywire.db` keeps SQLite on the persistent volume. `HW_DASHBOARD_PASSWORD` remains unset so first-run initialization stays available.
- **First-run initialization and credential source**: A fresh database shows the **Initialize Sentinel** screen at the public HTTPS URL. The visitor chooses a Master Password, confirms the pre-filled Hub Endpoint URL (normally the public HTTPS address sensors reach), and clicks **Initialize Hub**. The browser calls `POST /api/v2/setup`, which stores a bcrypt hash of the Master Password and the Hub endpoint, marks setup complete, and returns the user to the login screen. `GET /api/v2/setup/status` returns `{"requiresSetup":true}` before initialization and `{"requiresSetup":false}` afterward. After setup, `POST /api/v2/setup` returns HTTP `403` with `already_setup`; setting `HW_DASHBOARD_PASSWORD` in a custom deployment locks setup and enforces a fixed dashboard password.
- **Dashboard authentication and sessions**: There is no username field. `POST /login` accepts `{"password":"<master-password>"}`, returns HTTP `200 {"status":"ok"}`, and sets `hw_auth` with `Path=/`, `Max-Age=2592000` (30 days), `HttpOnly`, `Secure`, and `SameSite=Strict`. Sessions are kept in process memory, so replacing the Pod invalidates existing browser cookies and requires a fresh sign-in. Protected APIs without a valid cookie return HTTP `401 Unauthorized`; an incorrect password returns HTTP `401 {"error":"Invalid Password"}`; 10 failed attempts from one client IP trigger HTTP `429` for 15 minutes. Unknown API routes return HTTP `404 page not found`, while public `GET /api/v2/version` returns HTTP `200 {"version":"2.1.0"}`.
- **Node and agent authentication**: Creating a node in the UI or `POST /api/v2/nodes` generates a unique `nodeId` and `apiKey` prefixed `hw_key_`. Agent routes require `Authorization: Bearer <node-key>`. `POST /api/v2/heartbeat` with `{"sensorId":"hw-sensor-tcp-tarpit"}` returns HTTP `200 {"status":"alive"}` and marks the sensor and node up; omitting `sensorId` returned HTTP `400 {"error":"sensorId is required"}` during validation. `POST /api/v2/event` accepts the Universal Event Standard fields `sensorId`, `timestamp`, `eventTrigger`, `severity`, `source`, `target`, and `details`, returning HTTP `200 {"status":"success"}`. Invalid or missing node keys return HTTP `401`.
- **WebSocket updates**: Authenticated sessions connect to `wss://<app-host>.<Sealos domain>/api/v2/ws`. Live validation completed an HTTP `101 Switching Protocols` upgrade through the `-ws` Ingress. Messages use the envelope `{"type":"<MESSAGE_TYPE>","payload":{...}}` with event types including `NEW_EVENT`, `NEW_SENSOR`, `SENSOR_HEARTBEAT`, `NODE_SYNCED`, `SILENCE_SENSOR`, and `SYNC_CHARTS`.
- **Health probes and security context**: Startup, readiness, and liveness probes call public `GET /api/v2/version` on port `http`. Startup runs every 5 seconds with a 3-second timeout and failure threshold `120`; readiness runs every 10 seconds with a 3-second timeout and threshold `3`; liveness runs every 20 seconds with a 5-second timeout and threshold `3`. The container runs non-root as `65532:65532`, drops all capabilities, disallows privilege escalation, keeps the root filesystem read-only, disables ServiceAccount token mounting, and uses `RuntimeDefault` seccomp.
- **Alerting, SIEM, and retention settings**: The dashboard Settings page configures Discord, Slack, Ntfy, or Gotify webhook notifications, the System Armed toggle, RFC5424 Syslog forwarding over TCP or UDP, sensor registry URL overrides, whitelisted sources, and automatic archive and purge windows. All settings are persisted in SQLite; notification and SIEM workers read the stored configuration.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| HoneyWire Hub main container | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce on `openebs-backup` mounted at `/data` |

Live tuning on 2026-12-19 started at `50m` CPU and `25Mi` memory requests with `500m` CPU and `256Mi` memory limits and was reduced to the final `50m / 12Mi` requests and `500m / 128Mi` limits after the observed footprint proved much lower. The final profile ran for 75.47 seconds and collected 49 Pod status samples and 49 valid `metrics.k8s.io` samples while covering dashboard login, HTML and JavaScript asset loads, authenticated API polling, node heartbeats, and eight event writes. All metric samples were Ready, the CPU peak was `0.006` cores, the memory peak was `7.0MiB`, and the window recorded zero OOMKilled states and zero restarts. The distroless image has no shell and cluster RBAC blocks `nodes/proxy`, so CFS throttling counters were unavailable during the run.

## Why Deploy HoneyWire on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing compute, storage, networking, and operations for a private deception and early-warning hub:

- **One-click deployment**: Create the StatefulSet, persistent volume, Service, root Ingress, WebSocket Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect the StatefulSet, Pod, PVC, events, logs, Services, and Ingresses in Canvas while keeping the Hub isolated in one distroless Pod.
- **Persistent SQLite state**: Keep initialization state, node keys, installed sensors, and event history on a ReadWriteOnce volume across Pod replacement and redeployment.
- **Automatic public HTTPS and WebSocket routing**: Receive a certificate-backed hostname with secure cookies through TLS Ingress and long-lived WebSocket updates through the dedicated `/api/v2/ws` route.
- **Pay-as-you-go footprint**: Start from the measured `50m / 12Mi` request profile and the validated `500m / 128Mi` limits for a lightweight Go and SQLite service.
- **Canvas, AI dialog, and resource cards**: Review resource pressure, inspect Hub logs, and adjust CPU, memory, or storage interactively as nodes, sensors, and event volume grow.

## Deployment Guide

1. Open the [HoneyWire template](https://sealos.io/products/app-store/honeywire) and click **Deploy Now**.
2. Confirm the generated application name and public host, keep the defaults, and submit the deployment. The template requires no user inputs.
3. A typical deployment completes in 2-3 minutes after the image is available. Inspect Canvas for the StatefulSet, Pod, PVC, Service, two Ingresses, and App entry.
4. Wait for the Pod to report `1/1 Running` with zero restarts and for PVC `vn-data-<app-name>-0` to report `Bound`. Check the startup logs for database initialization, schema version `2`, worker startup, and `Server listening on port 8080`.
5. Open the generated HTTPS address or click the HoneyWire App card. On the first visit, complete **Initialize Sentinel**: enter a strong Master Password, confirm that the Hub Endpoint URL matches the public HTTPS address sensors will reach, and click **Initialize Hub**.
6. Sign in on the login screen with the Master Password. Confirm that the dashboard loads with no unread events and that `GET /api/v2/setup/status` returns `{"requiresSetup":false}`.
7. Open **Fleet Management**, create a node such as `Sealos QA Node`, and copy the generated node API key shown with the setup command. Add an official sensor such as `hw-sensor-tcp-tarpit` (TCP Tarpit / Credential Trap) and set its decoy port, banner, severity, and mode.
8. Deploy and synchronize the sensor on the target Linux host using the provided Setup Wizard command and `honeywire apply`, or test the Hub path directly with the authenticated heartbeat and event API calls. Confirm the node reports up and the event appears in the dashboard queue.
9. Open the dashboard in a browser and confirm live updates over `/api/v2/ws` succeed through the `-ws` Ingress. Verify negative paths: unauthenticated `GET /api/v2/nodes` returns `401`, an incorrect password returns `401`, and an unknown API route returns `404`.
10. Delete the Pod or recreate the StatefulSet replica and confirm that setup state, node keys, sensors, and events remain available from the PVC; sign in again because dashboard sessions are held in memory. Back up the volume before removing test nodes, sensors, events, or the deployment.

## Login and First-Run Setup

The public entry is `https://<app-host>.<Sealos domain>/`. HoneyWire has no preset administrator account, default password, demo login, or template credential input. The first visitor completes initialization and becomes the holder of the Master Password; all later dashboard logins use that password.

1. Open the public HTTPS address. When `/data/honeywire.db` has no completed setup, `GET /api/v2/setup/status` reports `requiresSetup: true` and the UI presents **Initialize Sentinel**.
2. Enter a unique Master Password. Verify that the pre-filled **Hub Endpoint URL** is the public HTTPS origin (`https://<app-host>.<Sealos domain>`) because sensors use it to reach the Hub, then click **Initialize Hub**.
3. The UI submits `POST /api/v2/setup` with the password and hub endpoint. The Hub stores a bcrypt hash and setup marker in SQLite, then switches to the login screen. The Master Password is the only dashboard credential.
4. On `/login`, enter the Master Password and submit `POST /login`. The Hub returns HTTP `200 {"status":"ok"}` and sets the `hw_auth` cookie with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, and a 30-day `Max-Age`.
5. Subsequent visits use `/login`. Protected endpoints reject requests without a valid session cookie with HTTP `401 Unauthorized`. Pod replacement clears in-memory sessions, so sign in again after a restart while the persistent setup state and Master Password hash remain valid.
6. Repeated `POST /api/v2/setup` calls return HTTP `403` after setup. There is no self-service email password reset. Change the password from Settings while signed in, restore `/data/honeywire.db` from a known-good PVC backup if the password is lost, or set `HW_DASHBOARD_PASSWORD` on a custom deployment to enforce an operator-supplied password and lock UI setup and password changes.
7. The Hub rate-limits failed logins per client IP: 10 failed attempts lead to HTTP `429` responses for 15 minutes. Keep `HW_TRUST_PROXY=true` behind Sealos Ingress so each client IP is tracked separately. Treat the Master Password and node API keys as sensitive credentials.

## Using HoneyWire

### Dashboard and event triage

After login, the sidebar provides **Dashboard**, **Fleet Management**, and **Settings**. The Dashboard shows Events Velocity, Events Recorded, Severity Distribution, Fleet Uptime, Unread count, and the Active Threat Queue. In live validation, an ingested event from `203.0.113.10` targeting the SSH decoy on TCP port `2222` produced `1 Unread`, `Event Volume 1`, an Active Threat Queue entry, `High` severity, and `Fleet Uptime 100.00%`. Mark events read or archived from the event view, or export events through `/api/v2/events/export`.

### Nodes, sensors, and the Setup Wizard

Open **Fleet Management** and click **Add Node** to create a node record. The Hub displays a node API key (`hw_key_...`) and an installation command for the HoneyWire Setup Wizard. Install sensors on that node, then run `honeywire apply` on the host to reconcile the desired state; `honeywire discover` can scan the host and suggest sensors, and `honeywire firedrill` sends a mock event to test the path. The official sensor suite includes TCP Tarpit, Web Router Decoy, File Canary (FIM), ICMP Canary, and Network Scan Detector.

In live validation, node `Sealos QA Node` received sensor `hw-sensor-tcp-tarpit` with environment values `HW_DECOY_PORTS=2222`, `HW_TARPIT_MODE=hold`, `HW_TARPIT_BANNER=SSH-2.0-OpenSSH_8.2p1\r\n`, `HW_SEVERITY=high`, `HW_TEST_MODE=false`, and `HW_HUB_ENDPOINT=https://<app-host>.<Sealos domain>`. The Hub assigned `desiredRevision=rev_5703ebe2`. Installing or editing a sensor marks the node pending configuration sync until the sensor applies the revision. Sensor processes execute on external Linux hosts; this template runs the Hub only.

### Agent and custom sensor API

Official sensors and custom scripts authenticate with the node API key in `Authorization: Bearer`. All routes below use the public HTTPS host:

```bash
BASE=https://<app-host>.<Sealos domain>
NODE_KEY=<hw_key_from_node>

curl -fsS "$BASE/api/v2/version"
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H "Content-Type: application/json" \
  -X POST "$BASE/api/v2/heartbeat" \
  -d '{"sensorId":"hw-sensor-tcp-tarpit"}'
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H "Content-Type: application/json" \
  -X POST "$BASE/api/v2/event" \
  -d '{"sensorId":"hw-sensor-tcp-tarpit","timestamp":"2026-12-19T07:10:42Z","eventTrigger":"SSH Probe","severity":"high","source":"203.0.113.10","target":"SSH Decoy","details":{"port":2222}}'
```

`GET /api/v2/version` returns `{"version":"2.1.0"}`. `POST /api/v2/heartbeat` returns `{"status":"alive"}` and updates the sensor and node status. `POST /api/v2/event` returns `{"status":"success"}` and adds the event to the dashboard and WebSocket stream. Requests that omit `sensorId` returned HTTP `400 {"error":"sensorId is required"}` during validation, and invalid node keys return HTTP `401`. Additional agent routes include `/api/v2/nodes/me`, `/api/v2/offline`, and `/api/v2/manifests`.

### Live updates over WebSocket

Dashboard pages open a WebSocket to `wss://<app-host>.<Sealos domain>/api/v2/ws` using the `hw_auth` cookie. The dedicated `-ws` Ingress handles the upgrade and keeps read and send timeouts at 3600 seconds, while the root Ingress handles the SPA and REST API. Live validation confirmed an HTTP `101 Switching Protocols` response with a valid `Sec-WebSocket-Accept` header. Messages use the envelope `{"type":"<MESSAGE_TYPE>","payload":{...}}`; examples include `NEW_EVENT`, `NEW_SENSOR`, `SENSOR_HEARTBEAT`, `NODE_SYNCED`, `SILENCE_SENSOR`, and `SYNC_CHARTS`.

### Alerts, SIEM forwarding, and retention

Open **Settings** to configure notification webhooks for Discord, Slack, Ntfy, or Gotify, select which event types trigger notifications, and toggle System Armed during maintenance or authorized scanning. The same page configures RFC5424 Syslog forwarding over TCP or UDP for Splunk, Elastic, Wazuh, Vector, or another collector, plus whitelisted source addresses and automatic archive and purge windows. The Hub stores all settings in SQLite, and the Notify, SIEM, Updater, and Retention workers apply them at runtime. External endpoints must be reachable from the Pod over the cluster network.

## Storage and Persistence

The `vn-data` volume claim provides `1Gi` of ReadWriteOnce storage on `openebs-backup` and mounts at `/data`. Runtime PVC name is `vn-data-<app-name>-0`. SQLite creates `/data/honeywire.db` in WAL mode, so companion WAL and shared-memory files in `/data` belong to the same dataset. The database stores initialization state, the Master Password hash, the Hub endpoint, nodes and API keys, sensor definitions and environment values, heartbeats, events, notification and SIEM settings, and retention configuration.

In live validation, deleting Pod `honeywire-...-0` caused the StatefulSet to recreate it; `GET /api/v2/setup/status` still returned `{"requiresSetup":false}`, the Master Password still authenticated, node `node-6eb5e6e8` still exposed `hw-sensor-tcp-tarpit`, and the ingested event remained in the 24-hour summary. Existing browser sessions became invalid because sessions live in memory, so a fresh login was required.

Deleting the StatefulSet or Pod leaves StatefulSet-created PVCs in place. Deleting the PVC permanently removes the database. For backups, scale the StatefulSet to zero or use a volume snapshot, then copy `/data/honeywire.db` together with any WAL files from a consistent point in time. To grow storage, resize the claim when the StorageClass supports expansion or provision a larger claim and copy the data while the workload is stopped. Monitor `/data` usage and archive, export, or purge old events through the dashboard or API as volume grows. The default `1Gi` claim is sufficient for initial use; event-heavy deployments should increase storage before it fills.

## Scaling

This template fixes the StatefulSet to one replica with `spec.replicas: 1`, matching `serviceName`, and Launchpad minimum and maximum replica annotations of `1`. Multiple replicas cannot safely share the ReadWriteOnce SQLite database, the in-memory session map, WebSocket state, and in-process workers. For additional capacity or isolation, deploy independent HoneyWire Hub instances with separate volumes and hostnames, then point groups of sensors at the appropriate Hub endpoint.

Scale vertically from the Sealos resource card in Canvas or with `kubectl set resources statefulset/<app-name>`. Move one resource step at a time. The validated baseline is `50m` CPU and `12Mi` memory requests with `500m` CPU and `128Mi` memory limits; live monitoring peaked at `0.006` cores and `7.0MiB` during login, asset loading, heartbeat traffic, and event ingestion. After any change, repeat cold start, first-run or login verification, node heartbeat, event ingestion, dashboard and WebSocket checks, log review, OOM and restart inspection, and a 60-second or longer stability sample.

Storage grows with events, heartbeats, and audit history. Configure auto-archive and auto-purge windows in Settings, export events before purging, and monitor `/data` usage. Expand the `1Gi` claim when the StorageClass supports volume expansion, or migrate to a larger PVC with the workload stopped. The template exposes no horizontal pod autoscaler.

## Troubleshooting

### Initialize Sentinel reappears or setup is rejected

If the setup screen reappears after initialization, verify that PVC `vn-data-<app-name>-0` is `Bound`, mounted at `/data`, and writable by UID/GID `65532`. Confirm `HW_DB_PATH=/data/honeywire.db` and that the container logs show migration completion and `Server listening on port 8080`. When setup is already complete, `GET /api/v2/setup/status` returns `{"requiresSetup":false}` and `POST /api/v2/setup` returns HTTP `403` (`already_setup`). A custom `HW_DASHBOARD_PASSWORD` value also locks setup.

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
curl -fsS https://<app-host>.<Sealos domain>/api/v2/setup/status
```

If the database is lost and a fresh start is intended, restore a PVC backup or remove the PVC deliberately and reinitialize. The dashboard Danger Zone also exposes a factory reset that requires the current Master Password and wipes events, sensors, heartbeats, and configuration.

### Login returns 401 or 429, or the dashboard signs out after a restart

HoneyWire login accepts only the Master Password. Wrong credentials return HTTP `401 {"error":"Invalid Password"}`. Sessions live in process memory, so Pod replacement invalidates existing `hw_auth` cookies; sign in again with the same Master Password. The cookie is `Secure`, so use the HTTPS Ingress address. Ten failed attempts from one client IP trigger HTTP `429` for 15 minutes; wait, correct the password, or change source IP. Keep `HW_TRUST_PROXY=true` so Sealos forwarded headers provide the real client IP.

```bash
curl -i -X POST https://<app-host>.<Sealos domain>/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"<master-password>"}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

There is no email password-reset flow. Change the password from Settings while signed in, restore `/data/honeywire.db` from backup, or set `HW_DASHBOARD_PASSWORD` on a custom deployment to enforce a known password and lock UI password changes.

### Dashboard loads but live WebSocket updates fail

Verify that both Ingresses exist: the root Ingress routes `/`, and `-ws` Ingress routes `/api/v2/ws` with `backend-protocol: WS` and 3600-second read and send timeouts. Use the HTTPS hostname so the `Secure` `hw_auth` cookie is sent. A manual upgrade request should return HTTP `101 Switching Protocols`; the connection then stays open until closed.

```bash
kubectl -n <namespace> get ingress
kubectl -n <namespace> describe ingress <app-name>-ws
curl -i --http1.1 -b '<hw_auth-cookie>' \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' \
  -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' \
  --max-time 5 https://<app-host>.<Sealos domain>/api/v2/ws
```

If a proxy in front of the Hub forces buffering or short read timeouts, long-lived dashboard streams disconnect. Keep the provided `-ws` Ingress annotations and inspect Pod logs for WebSocket worker errors.

### Node stays down or events are not ingested

Confirm that the sensor uses `Authorization: Bearer <hw_key_...>` and that `sensorId` is registered on that node. An omitted `sensorId` on `/api/v2/heartbeat` or `/api/v2/event` returns HTTP `400 {"error":"sensorId is required"}`. An invalid node key returns HTTP `401`, and an unregistered sensor returns HTTP `404`. Check `lastHeartbeat` in `GET /api/v2/nodes` and the Events summary.

```bash
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  -H 'Content-Type: application/json' \
  -X POST https://<app-host>.<Sealos domain>/api/v2/heartbeat \
  -d '{"sensorId":"hw-sensor-tcp-tarpit"}'
curl -fsS -H "Authorization: Bearer $NODE_KEY" \
  https://<app-host>.<Sealos domain>/api/v2/nodes/me
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

The Hub Pod does not host sensor containers. Deploy sensors on a separate Linux Docker host with outbound HTTPS to the Hub and reachable decoy ports, install the sensor in Fleet Management, and run `honeywire apply` after configuration changes. Pending configuration appears as `hasPendingConfig` and `desiredRevision` until the node syncs.

### Sensor catalog or update check logs a registry fetch warning

At startup the Updater worker fetches public sensor manifests from `raw.githubusercontent.com`. During validation a transient `unexpected EOF` fetch warning appeared once while the Hub stayed healthy. If the catalog fails repeatedly, verify outbound HTTPS and DNS from the Pod, retry the manual update check, or configure an accessible registry URL in Settings.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'registry|updater|warning|error'
```

### Pod restarts, loses data, or fails to start

Confirm the PVC is `Bound` and mounted at `/data`, the `HW_DB_PATH` value points inside `/data`, and `fsGroup: 65532` plus UID/GID `65532` are preserved so SQLite can write its database and WAL files. The root filesystem is read-only; writes outside `/data` fail by design. Check probe status on `GET /api/v2/version` and inspect Pod events and previous logs for OOM or volume errors.

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].state}'
kubectl -n <namespace> logs <pod-name> -c <app-name> --previous
```

If memory pressure appears as event volume or node count grows, raise the memory limit one step in Canvas and remeasure. Avoid scaling to multiple replicas against the same ReadWriteOnce SQLite volume.

### Getting Help

- [HoneyWire Operations Guide](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/operations.md)
- [HoneyWire Hub API Reference](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/hub/backend/API.md)
- [HoneyWire Event Data Contract](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/Docs/architecture/dataContracts.md)
- [HoneyWire GitHub issues](https://github.com/andreicscs/HoneyWire/issues)
- [HoneyWire GitHub discussions](https://github.com/andreicscs/HoneyWire/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

HoneyWire is licensed under the [GNU Affero General Public License v3.0](https://github.com/andreicscs/HoneyWire/blob/hub/v2.1.0/LICENSE) (`AGPL-3.0`). The upstream repository and GitHub license metadata declare `AGPL-3.0`; operating the Hub as a network service carries AGPL source-availability obligations. Bundled third-party dependencies and external integrations retain their own licenses. Review the repository license and dependency notices before redistributing the image or offering it as a network service. This Sealos template is distributed under the templates repository license.
