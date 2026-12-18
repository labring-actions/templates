# Deploy and Host Skytrace on Sealos

Skytrace is a self-hosted 3D flight tracker for live ADS-B traffic, receiver coverage, aircraft history, and token-authenticated receiver uploads. This Sealos template runs the official pinned `v0.1.0` image as one StatefulSet replica with a `1Gi` ReadWriteOnce `/data` volume, a public HTTPS Ingress, and required `receiver_id` and `receiver_token` inputs.

![Skytrace official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/skytrace/website-screenshot.webp)

## About Hosting Skytrace

The deployment creates one single-replica Skytrace StatefulSet, one `1Gi` ReadWriteOnce claim at `/data`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The Go server serves the browser interface, `/healthz`, public read APIs, and the authenticated `/api/ingest/readsb` receiver endpoint from port `3000`. The browser interface displays a 3D globe with live aircraft, callsign and hex search, target details, receiver status, filters, display settings, and configuration controls.

All durable state stays on `/data`: `/data/skytrace.db` is the SQLite database, with WAL and shared-memory files alongside it, and `/data/airfields` caches airport and runway reference data used by the map. Ingestion is disabled until `SKYTRACE_RECEIVER_TOKENS` is non-empty. This template builds that JSON object from the required `receiver_id` and `receiver_token` inputs; the token must contain at least 32 ASCII letters, digits, hyphens, or underscores. Public read APIs and the UI have no built-in login, while receiver uploads require the bearer token.

Live validation on Sealos confirmed a cold rollout with zero restarts, `/healthz` HTTP `200`, `/api/live` HTTP `200`, `/` HTTP `200`, missing-token and wrong-token receiver uploads returning HTTP `401`, a valid receiver upload returning HTTP `200` with one accepted observation, `/api/live` and `/api/aircraft/abc123/history` showing the test aircraft, and the browser displaying the receiver, traffic list, target console, and settings without script errors. The final template reached Ready with clean logs.

## Common Use Cases

- **Personal ADS-B dashboard**: Display aircraft received by a home or rooftop ADS-B receiver on a shared 3D globe.
- **Receiver network monitoring**: Track upload activity, online receiver status, observed aircraft counts, and coverage from one self-hosted server.
- **Flight-history review**: Search by callsign, hex, squawk, or source and inspect historical tracks, altitude, speed, and receiver attribution.
- **Small aviation research lab**: Run a compact SQLite-backed deployment with a public TLS endpoint for a local ADS-B feed.
- **Private receiver ingestion gateway**: Keep upload credentials private while allowing selected users to view live traffic and coverage through an external access layer.

## Dependencies for Skytrace Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `500m` CPU and `128Mi` memory limits.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/data`.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination.
- Required `receiver_id` and `receiver_token` inputs for receiver uploads.
- A modern browser with WebGL 2 support for the 3D globe.
- Outbound HTTPS from the Pod to OurAirports for airport and runway data, and from the browser to the map and terrain providers used by the 3D view.
- At least one readsb-compatible receiver or agent that can POST ADS-B data to `/api/ingest/readsb`.

### Deployment Dependencies

- [Skytrace official website](https://sky.luftaquila.io) - Public product experience, live map, and interface reference.
- [Skytrace GitHub repository](https://github.com/luftaquila/skytrace) - Source code, release history, issues, and project documentation.
- [Skytrace v0.1.0 self-hosting guide](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/self-hosting.md) - Official Docker deployment, environment variables, health checks, and public-read security guidance.
- [Skytrace v0.1.0 receiver-agent guide](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/receiver-agent.md) - readsb upload format, receiver ID rules, token requirements, and agent setup.
- [Skytrace v0.1.0 README](https://github.com/luftaquila/skytrace/blob/v0.1.0/README.md) - Feature overview, architecture, development commands, and project scope.
- [Official Docker Compose file](https://github.com/luftaquila/skytrace/blob/v0.1.0/compose.yml) - Single-server topology, port `3000`, `/data` volume, and healthcheck command.
- [Skytrace v0.1.0 release](https://github.com/luftaquila/skytrace/releases/tag/v0.1.0) - Release notes and version history.
- [Skytrace GitHub issues](https://github.com/luftaquila/skytrace/issues) - Upstream bug reports and support requests.
- [MIT License](https://github.com/luftaquila/skytrace/blob/v0.1.0/LICENSE) - Upstream license terms.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/skytrace`)**: Defines English and Chinese metadata, the official website, GitHub repository, icon, screenshot, category `tool`, generated `app_name` and `app_host`, and required `receiver_id` and `receiver_token` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations set to `1`, a stable StatefulSet identity, and one main container named after the generated application name.
- **Application container (`${{ defaults.app_name }}`)**: Runs the pinned `ghcr.io/luftaquila/skytrace:v0.1.0@sha256:8c08ecac871af429d5677e421e4bf3ab017d1a904388f68d2b99218060c668f2` image, listens on `3000/tcp`, and mounts the `/data` claim.
- **Persistent volume claim (`vn-data`)**: One `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce from `openebs-backup` and mounts at `/data`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `3000`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, `64k` header and proxy buffers, 300-second read and send timeouts, and 30-day caching for scripts, styles, GIFs, JPEGs, and PNGs.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links the generated HTTPS address and GitHub-hosted `logo.svg` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet with one Pod, one `1Gi` PVC, one Service, one Ingress, and one App entry. The template creates no init container, Job, Secret, ConfigMap, KubeBlocks database, Redis, or ObjectStorageBucket.

**Configuration:**

- **Image and runtime environment**: Pins `ghcr.io/luftaquila/skytrace:v0.1.0@sha256:8c08ecac871af429d5677e421e4bf3ab017d1a904388f68d2b99218060c668f2` with `imagePullPolicy: IfNotPresent`. Sets `PORT=3000`, `SKYTRACE_DB_PATH=/data/skytrace.db`, and `TZ=UTC`.
- **Receiver credentials**: `receiver_id` is required with default `receiver-01` and must match 1-64 characters starting with a letter or digit, followed by letters, digits, dot, underscore, colon, or hyphen. `receiver_token` is required with no default, must be at least 32 ASCII letters, digits, hyphens, or underscores, and must not contain quotes or backslashes. The template injects `SKYTRACE_RECEIVER_TOKENS` as a JSON object mapping the receiver ID to the token.
- **Generated addresses and replicas**: `app_name` and `app_host` default to `skytrace-${{ random(8) }}`. The App URL and Ingress host derive from `app_host` and `SEALOS_CLOUD_DOMAIN`; StatefulSet minimum and maximum replicas are fixed at `1`.
- **Public routes and ports**: The Service maps port `80` to container port `3000`. The root Ingress routes `/` to the UI and backend. Health is at `/healthz`; live aircraft and receiver status are at `/api/live`; history is at `/api/aircraft/<hex>/history`; coverage is at `/api/coverage`; and receiver uploads use `POST /api/ingest/readsb` with `Authorization: Bearer <token>`.
- **Receiver ingestion behavior**: At startup, a non-empty `SKYTRACE_RECEIVER_TOKENS` replaces the receiver token list stored in SQLite. An empty JSON object disables ingestion. A receiver upload can include an optional `X-Skytrace-Receiver` header; successful observations appear in `/api/live` and `/api/aircraft/<hex>/history`.
- **Authentication boundary**: The UI, `/api/live`, history, coverage, KML, and SSE endpoints are public by default. Only receiver ingestion requires a bearer token. Upstream recommends adding an authentication proxy when the public deployment should be private; this template does not add UI authentication.
- **Persistence layout**: `/data/skytrace.db` stores SQLite state, including receiver token metadata, aircraft tracks, coverage, and retention data; `/data/airfields` caches airport and runway data. Default retention is `90` days for tracks and `720` hours for coverage.
- **Health probes**: Startup, readiness, and liveness call `GET /healthz` on the named `http` port. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod runs as root because Skytrace calls `chmod 0700 /data` at startup and requires write access to the mounted claim root. All Linux capabilities are dropped, privilege escalation is disabled, `seccompProfile` is `RuntimeDefault`, and `automountServiceAccountToken` is `false`.
- **Outbound integrations**: The server downloads OurAirports data when its cache is missing or expired. The browser loads terrain, imagery, and map styles from the configured map providers. These dependencies are client-side or outbound HTTPS; the receiver and health APIs remain available from the Pod without a browser map connection.
- **Ingress limits**: The root Ingress allows request bodies up to `32m`, header buffers up to `128k`, proxy buffers up to `64k`, and 300-second upstream read and send timeouts.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Skytrace StatefulSet | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce at `/data` |

Live Sealos tuning on 2026-12-18 evaluated `500m / 256Mi` and the final `500m / 128Mi` profile across cold rollout, receiver ingestion, `/healthz`, `/api/live`, history, coverage, the root UI, missing-route checks, and a 65-second stability window. The final `500m / 128Mi` profile recorded a `0.023`-core peak, `0%` CFS throttling, a `15.4Mi` memory peak, zero OOM kills, zero restarts, and `1/1` Ready.

## Why Deploy Skytrace on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing the compute, storage, HTTPS, and operations layer for a self-hosted flight tracker:

- **One-click deployment**: Create the StatefulSet, `1Gi` persistent claim, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS access**: Receive a certificate-backed hostname for the map, read APIs, and authenticated receiver ingestion.
- **Persistent storage**: Keep SQLite traffic history, receiver state, and airport caches on a managed claim that survives Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `50m / 12Mi` requests and `500m / 128Mi` limits, then increase CPU, memory, or storage as traffic volume grows.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same workspace and resource cards.

## Deployment Guide

1. Open the [Skytrace template](https://sealos.io/products/app-store/skytrace) and click **Deploy Now**.
2. Enter a valid `receiver_id` (default `receiver-01`) and a `receiver_token` of at least 32 ASCII letters, digits, hyphens, or underscores. Keep the generated application name and public host or choose your own.
3. Submit the deployment. A typical deployment completes in 2-3 minutes.
4. Open Canvas after deployment to follow the StatefulSet, Pod, `1Gi` PVC, Service, Ingress, and App resources while the image is pulled and the claim binds.
5. Wait for the Pod to report `1/1 Running` with zero restarts and the `vn-data` PVC to report `Bound`.
6. Open the App card or generated `https://<app-host>.<Sealos domain>/` address.
7. Send a readsb-compatible upload with `Authorization: Bearer <receiver_token>` to `/api/ingest/readsb`, then confirm that `/api/live` and the map show the test aircraft.
8. Inspect the Pod log for repeated errors and establish a backup routine for `/data` before connecting a production receiver.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. Skytrace has no built-in user account, login page, default administrator password, signup flow, or password-recovery path. The UI and public read APIs open directly.

1. Open `https://<app-host>.<Sealos domain>/`.
2. The map and traffic console appear without a login prompt. If no receiver has uploaded data yet, the traffic list is empty and `SKYTRACE_RECEIVER_TOKENS` must be configured through the deployment inputs.
3. Use the `receiver_id` supplied at deployment time when configuring a receiver or agent, for example `receiver-01`.
4. Configure the receiver's upload URL as `https://<app-host>.<Sealos domain>/api/ingest/readsb`, its bearer token as the exact `receiver_token`, and its receiver ID as `receiver_id`. The receiver may also send `X-Skytrace-Receiver: <receiver_id>`.
5. A missing or wrong bearer token returns HTTP `401` with `{"error":"invalid token","ok":false}`. A valid upload returns HTTP `200`, and the aircraft appears in `/api/live`, the traffic list, and `/api/aircraft/<hex>/history`.
6. Treat `receiver_token` as a secret. Rotate it by redeploying with a new token; the next startup replaces the receiver token list in SQLite. Public UI access is controlled through an external authentication proxy, VPN, or network policy when needed.

## Using Skytrace

### Live map, traffic list, and target console

After a receiver uploads data, the map shows the aircraft list, callsigns, hex codes, altitude, speed, and receiver status. Live validation displayed the receiver `qa-receiver`, traffic row `SKY42` with `32,000 ft` and `430 kts`, and a target console showing barometric altitude, ground speed, track, squawk, receiver count, and target actions. The search box accepts hex code, callsign, squawk, or source. Settings shows tracked aircraft, airborne and ground counts, feed total, receiver status, filters, units, display, and configuration sections.

### Receiver upload

To test a receiver manually, use a JSON payload compatible with readsb and include the configured bearer token:

```bash
curl -X POST https://<app-host>.<Sealos domain>/api/ingest/readsb \
  -H "Authorization: Bearer <receiver_token>" \
  -H "Content-Type: application/json" \
  -H "X-Skytrace-Receiver: <receiver_id>" \
  -d '{"receiver":{"id":"<receiver_id>","name":"Sealos Receiver"},"payload":{"now":1760000000,"aircraft":[{"hex":"abc123","flight":"SKY42","lat":37.56,"lon":127.02,"alt_baro":32000,"gs":430,"track":90,"squawk":"1200","seen":0,"seen_pos":0,"type":"adsb_icao"}]}}'
```

The response includes `ok`, `receiverId`, `batchId`, `acceptedCount`, and `changedHexes`. A correct upload was verified with `acceptedCount: 1` and `changedHexes: ["abc123"]`.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/healthz
curl -fsS https://<app-host>.<Sealos domain>/api/live
curl -fsS https://<app-host>.<Sealos domain>/api/coverage
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/aircraft/abc123/history
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

Healthy responses return HTTP `200` for `/healthz`, `/api/live`, `/api/coverage`, and the UI. Missing and unauthorized receiver tokens return HTTP `401`; an unknown API path returns HTTP `404`. Healthy startup logs include `skytrace listening on :3000`.

## Data Persistence and Backups

The `1Gi` ReadWriteOnce claim mounted at `/data` contains all durable state:

- `/data/skytrace.db`, `/data/skytrace.db-wal`, and `/data/skytrace.db-shm` store SQLite traffic history, receiver token metadata, coverage data, and retention state.
- `/data/airfields` stores the airport and runway cache used for labels and reference data.

For a cold backup, scale the StatefulSet to zero or stop writes, then archive `/data`. Use a consistent SQLite backup if the Pod must remain online. Reusing the same `app_name` reconnects the new Pod to the existing claim; deploying with a new `app_name` creates an empty claim. Back up `/data` before deleting a claim because the database contains all traffic history and receiver state.

## Scaling

This template intentionally fixes Skytrace to one replica through `spec.replicas: 1` and matching Launchpad min/max annotations. The application uses a single SQLite database and a ReadWriteOnce `/data` claim, so multiple Pods would contend for the same database and local volume. Scale vertically by changing CPU, memory, or the claim size while keeping one replica.

Use the Sealos resource cards or `kubectl set resources statefulset/<app-name>` and move one Sealos ladder step at a time. The measured low-load baseline is `requests: cpu 50m, memory 12Mi` and `limits: cpu 500m, memory 128Mi`. For larger receiver feeds, more map history, or longer retention, raise memory to `256Mi` first, then CPU to `1` or `2`, restart the StatefulSet, and repeat a 60-second stability check with zero OOM kills and restarts. The Ingress has 300-second upstream timeouts; clients should retry transient receiver upload failures.

## Troubleshooting

### Receiver uploads return HTTP 401 or no aircraft appear

Confirm that the request uses the exact token from the deployment input and the `Authorization: Bearer <token>` header. The token must be at least 32 ASCII characters using letters, digits, hyphens, or underscores. In live validation, no token and a wrong token both returned HTTP `401` with `invalid token`; the configured token returned HTTP `200`.

Check the pod environment and logs:

```bash
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="SKYTRACE_RECEIVER_TOKENS")].value}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

If the JSON is empty or malformed, redeploy with valid `receiver_id` and `receiver_token` values. Confirm that the receiver POSTs to `/api/ingest/readsb` with JSON, not to a UI route, and that `/api/live` returns a `receivers` entry for the configured ID.

### The UI loads but the map or aircraft are missing

The 3D globe loads map data and terrain in the browser from external providers, and the server downloads OurAirports data outbound when its cache is missing or expired. Check browser network errors, WebGL 2 support, DNS, and cluster egress. A Pod without outbound access can still accept receiver uploads and serve `/api/live` and history. The browser must be able to reach the map providers; if they are blocked, use a permitted network path or browser proxy and reload the page.

### The Pod is OOMKilled, restarting, or `/data` is not writable

Inspect the Pod and last state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> get pvc,pv
```

The official image runs as root because startup performs `chmod 0700 /data`; keep the root security context if you customize the template or the Pod exits with `chmod /data: operation not permitted`. Restore the tested baseline `requests: cpu 50m, memory 12Mi` and `limits: cpu 500m, memory 128Mi`. Raise one ladder step at a time when receiver volume or history grows and repeat a 60-second stability check.

### PVC stays Pending or history disappears after redeployment

Check the claim and StorageClass:

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-data-<app-name>-0
```

Confirm that `openebs-backup` exists and the claim is `Bound`. StatefulSet claims derive from `app_name`; reuse the same application name and namespace to reconnect existing data. Deleting the PVC destroys SQLite history and caches. Back up `/data` before changing storage settings.

### Getting Help

Review the [Skytrace self-hosting guide](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/self-hosting.md), [receiver-agent guide](https://github.com/luftaquila/skytrace/blob/v0.1.0/docs/receiver-agent.md), [official website](https://sky.luftaquila.io), and [GitHub issues](https://github.com/luftaquila/skytrace/issues). When reporting an issue, include the template name, image digest, Pod status, recent redacted logs, PVC state, receiver request status, and browser network errors.

## License

Skytrace is released under the [MIT License](https://github.com/luftaquila/skytrace/blob/v0.1.0/LICENSE). Review the upstream license, the terms of any receiver, map, or terrain provider you connect, and the privacy requirements of traffic data before redistributing or operating this template in production.
