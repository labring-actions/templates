# Deploy and Host ScreenTinker on Sealos

ScreenTinker is an open-source, self-hosted digital signage platform for managing screens, media, playlists, schedules, widgets, and remote players from one web dashboard. This Sealos template runs one ScreenTinker 3.4.0 StatefulSet replica with SQLite and uploaded media stored on a 1Gi persistent volume, a generated HTTPS hostname, and first-user administrator setup.

![ScreenTinker website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/screentinker/website-screenshot.webp)

## About Hosting ScreenTinker

The template creates one StatefulSet, one Service, one TLS Ingress, one Sealos App entry, and one persistent volume claim. ScreenTinker listens on port `3001` and serves the dashboard, REST and WebSocket APIs, the browser player, bundled player download files, and `/api/status` from the same container. The official image includes Node.js, SQLite support, and ffmpeg for video thumbnails.

All durable application state lives under `/data`: the SQLite database in `/data/db`, uploaded media in `/data/uploads`, generated signing and encryption material in `/data/certs`, and optional plugins in `/data/plugins`. Database migrations run automatically during startup.

The image starts with `SELF_HOSTED=true`. On an empty database, the first account that completes registration with the one-time setup code becomes the platform administrator. ScreenTinker prints a new setup code in the Pod log on every startup until that account exists. The public Ingress accepts request bodies up to `32Mi`, while the application's own default `MAX_FILE_SIZE` is `500MB`; the Ingress limit controls uploads in this template.

## Common Use Cases

- **Retail and hospitality signage**: Publish menus, promotions, queue screens, opening hours, and scheduled announcements from one dashboard.
- **Office and campus communications**: Manage lobby displays, room signage, internal notices, emergency messages, and multiple screen groups.
- **Restaurant and clinic queues**: Pair a browser or native player with a "Now serving" display and public QR-code workflows.
- **Small digital-signage fleets**: Assign media and playlists to individual screens, groups, or video walls without a per-screen SaaS account.
- **Self-hosted content operations**: Keep the database, uploaded media, account data, and playback configuration in a persistent deployment under your control.

## Dependencies for ScreenTinker Hosting

- A Sealos workspace able to schedule one replica with a `500m` CPU limit, a `256Mi` memory limit, and one `1Gi` persistent claim.
- A StorageClass named `openebs-backup`, which the template uses for the ReadWriteOnce data volume.
- A public HTTPS hostname for dashboard access and WebSocket connections. Sealos generates the Ingress hostname and certificate.
- A modern browser for the dashboard and web player. Screens can also use ScreenTinker's bundled Android, Tizen, webOS, and Raspberry Pi player packages.
- Outbound HTTPS access for any external media URLs, calendars, data sources, webhooks, AI providers, or integrations configured after deployment. Core dashboard, local media, playlist, and player functions work with local storage.
- The template includes SQLite, ffmpeg, and the web application. It requires no external database, Redis cache, message broker, object-storage bucket, or sidecar.

### Deployment Dependencies

- [ScreenTinker official website](https://screentinker.com) - Product overview, guides, API documentation, and hosted service information.
- [ScreenTinker GitHub repository](https://github.com/screentinker/screentinker) - Source code, releases, issues, and roadmap.
- [ScreenTinker Docker guide](https://github.com/screentinker/screentinker/blob/v3.4.0/docs/docker.md) - First start, setup code, persistent data, proxy behavior, backups, and upgrades.
- [ScreenTinker Dockerfile](https://github.com/screentinker/screentinker/blob/v3.4.0/Dockerfile) - Official container image build and runtime baseline.
- [ScreenTinker Compose example](https://github.com/screentinker/screentinker/blob/v3.4.0/docker-compose.example.yml) - Official single-service topology, storage volume, environment, and health check.
- [ScreenTinker issues](https://github.com/screentinker/screentinker/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/screentinker`)**: Defines the localized title, official website and repository, descriptions, English and Chinese README links, icon, screenshot, generated `app_name`, and generated `app_host`.
- **ScreenTinker StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, a stable `serviceName`, and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting, runs as UID/GID `1001`, applies `RuntimeDefault` seccomp, prevents privilege escalation, and drops all Linux capabilities.
- **ScreenTinker container (`${{ defaults.app_name }}`)**: Runs the pinned ScreenTinker 3.4.0 image, listens on named port `http` at `3001/tcp`, and serves the dashboard, APIs, health endpoint, web player, bundled player downloads, and static assets.
- **Persistent data volume (`vn-data`)**: A 1Gi ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and mounted at `/data`. It stores SQLite, uploads, generated secrets, and plugins.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as `http` and forwards traffic to container port `3001/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes the generated hostname with managed TLS, HTTP-to-HTTPS redirect, a `32Mi` request-body limit, 64k request and proxy buffers, 300-second read and send timeouts, HTTP/1.1 proxying, and 30-day caching for common script, style, and image assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS URL from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered template contains one StatefulSet, one data claim, one Service, one Ingress, and one App entry. It creates no init container, Job, sidecar, external database, Redis instance, object bucket, or application ConfigMap.

**Configuration:**

- **Image and port**: `ghcr.io/screentinker/screentinker:3.4.0@sha256:81dbf919d89cbb61d73218c60568eb5c4b0388e5d9baaddc6b70f7e04a7edc46`, version `3.4.0`, with `imagePullPolicy: IfNotPresent`. The server listens on `3001/tcp`.
- **Runtime**: `NODE_ENV=production`, `SELF_HOSTED=true`, `DATA_DIR=/data`, `PORT=3001`, and `TZ=Asia/Shanghai`.
- **Public origin**: `APP_URL` is generated from the Ingress hostname as `https://<app-host>.<Sealos domain>`. It supplies the public address used in emailed links and generated integrations.
- **First-run identity**: The template ships without a preseeded administrator or password. While the database has no account, the server prints the latest `FIRST-RUN SETUP CODE` in the Pod log. The first registrant who enters that code becomes the platform administrator.
- **Persistence layout**: SQLite stores application state at `/data/db/remote_display.db` with WAL sidecar files. Uploads use `/data/uploads`, generated signing material uses `/data/certs`, and optional plugins use `/data/plugins`.
- **Database lifecycle**: SQLite is embedded and migrations run automatically during startup. No separate database service or manual migration command is required.
- **Upload behavior**: The Ingress accepts bodies up to `32Mi`. Files larger than that are rejected by NGINX before reaching ScreenTinker. The application's documented default `MAX_FILE_SIZE` is `500MB`, and changing only the application setting leaves the proxy limit in place.
- **Health probes**: Startup calls `GET /api/status` every 5 seconds with a 3-second timeout and failure threshold `60`. Readiness calls it every 10 seconds with threshold `3`; liveness calls it every 20 seconds with threshold `3`.
- **Runtime identity and security**: The Pod runs as non-root UID/GID `1001`, uses `fsGroup: 1001` with `OnRootMismatch`, applies `RuntimeDefault` seccomp, prevents privilege escalation, drops all capabilities, and disables automounted ServiceAccount tokens.
- **Player and WebSocket serving**: The container listens on plain HTTP behind the TLS Ingress. HTTP/1.1 proxying and 300-second timeouts support the dashboard's long-lived Socket.IO connection, subject to the upstream ping interval.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| ScreenTinker application | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-17 exercised first-user setup, administrator login and logout, two PNG uploads, the content library, playlist editing and publishing, health endpoints, logs, and persistence across Pod replacement. The `500m / 256Mi` baseline recorded a `0.1172`-core CPU peak, a `152.6MiB` memory peak, `3/586` throttled CFS periods (`0.51%`), zero restarts, and zero OOM kills. A `128Mi` candidate was OOMKilled during the second upload, so the template retains `256Mi`. At the final profile, a 60-second post-action sample recorded a `0.0534`-core CPU peak, `130.9MiB` peak memory, `1/341` throttled periods (`0.29%`), continuous readiness, zero restarts, and zero memory-event OOM kills.

## Why Deploy ScreenTinker on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, storage, HTTPS, and operations layer for a self-hosted ScreenTinker instance:

- **One-click deployment**: Create the StatefulSet, persistent claim, Service, TLS Ingress, and App entry from one template.
- **Managed public HTTPS**: Use a generated certificate and hostname for dashboard access, WebSocket traffic, and web players.
- **Persistent application storage**: Keep SQLite, uploads, and generated keys on a Kubernetes claim that survives Pod replacement.
- **Kubernetes operations**: Inspect Pod state, logs, events, resource use, rollout status, and PVCs from Canvas.
- **Pay-as-you-go resources**: Start with the validated `500m / 256Mi` profile and raise CPU or memory when content processing or viewer demand grows.
- **Canvas and AI dialog**: Follow deployment health and receive operational guidance in the same Sealos workspace.

## Deployment Guide

1. Open the [ScreenTinker template](https://sealos.io/products/app-store/screentinker) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template configures the persistent volume, Service, TLS Ingress, and App entry automatically.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas to follow the StatefulSet, Pod, PVC, Service, Ingress, and App entry.
4. Wait for the ScreenTinker Pod to report `1/1 Running` with zero restarts and for the `1Gi` claim to report `Bound`.
5. Open the Pod log and locate the latest `FIRST-RUN SETUP CODE` line. The server prints this line only while the database has no account.
6. Open the App card or generated HTTPS URL, register the first account, and enter that setup code. The first account becomes the platform administrator.
7. Create a content item, add it to a playlist, publish the playlist, and check that the dashboard reports the published state.
8. Open the web player at `/player` or review `/download` for the bundled native player packages. Confirm `/api/status` returns HTTP 200 and inspect the Pod log for continuing errors.
9. Review the PVC and any test media before deleting an unused deployment. StatefulSet claims can remain after removing the App or Instance.

## Login and Initial Setup

The dashboard entry is `https://<app-host>.<Sealos domain>/`. A fresh self-hosted deployment redirects the public URL to the first-user setup flow. The template contains no preseeded administrator account or fixed password.

ScreenTinker requires a one-time code for the first account so that the first network visitor cannot claim the server. Retrieve the latest code from the running Pod:

1. Open **Canvas → Workloads** and select the ScreenTinker Pod, then open **Logs**.
2. Find the `FIRST-RUN SETUP CODE:` line near the startup banner. The same value also appears in the two lines immediately below it.
3. In a terminal with access to the workspace, the equivalent command is:

```bash
kubectl -n <namespace> logs statefulset/<generated-app-name> | grep -A1 "FIRST-RUN SETUP CODE"
```

4. Return to the generated HTTPS URL, choose the registration/setup action, enter the code, and create the first account.
5. The first account becomes the platform administrator and receives full workspace access. Later sessions use the same public URL and the `/app` dashboard.
6. Sign out and back in once to confirm the credentials. A replacement Pod preserves the account through `/data`.

The server prints a new setup code on every startup until the first account exists, so always use the latest value shown by the current Pod. Ten wrong codes from one address trigger a 15-minute lockout. Once the first account exists, setup codes stop appearing.

If the administrator password is lost after setup, open a terminal in the Pod or a container with the same `/data` volume and run:

```bash
node /app/scripts/reset-admin.js
```

The upstream recovery tool prints a single-use administrator token and the URL/instruction for using it. Treat the token as a password and keep it out of shared logs.

## Using ScreenTinker

### Content and playlists

Open **Publish → Content** to upload images, video, audio, PDFs, HTML packages, or media URLs. The validated flow uploaded two PNG files, confirmed both appeared in the content library, added the second image to an existing playlist, and published the playlist. The UI reported `Playlist published, devices updated`.

Playlist editing supports ordering, duration, display schedules, transition settings, layout selection, enable/disable controls, and publication. Draft changes remain separate from the last published version until **Publish** is selected.

### Screens and web players

Open `/player` in a modern browser to use the browser player. The release image also serves its bundled Android APK, Tizen package, webOS packages, and Raspberry Pi package through `/download` and dedicated download routes. Pair a device by opening the player, entering the code shown on the screen in the dashboard, and assigning a published playlist or schedule.

Native player packages follow the application image version. Android players can use the image's update endpoint, while retail Tizen installations require an appropriately signed package. Review the official Docker guide before replacing bundled packages.

### Health and operational checks

`GET /api/status` is public and returns the application version, uptime, WebSocket loop-lag data, feature capabilities, and maintenance status. In live validation, version `3.4.0` returned HTTP 200. An unknown API route returned HTTP 404, an unauthenticated account request returned HTTP 401, and a missing static asset returned HTTP 404. The application client route handles unknown browser paths with the SPA shell.

The startup log reports SQLite migration activity, the public `APP_URL`, ffmpeg availability, background services, and any migration or storage failure. Review the current and previous container logs after upgrades or unexpected restarts.

## Data Persistence and Backup

The StatefulSet mounts the 1Gi `vn-data` claim at `/data`. The database file is `/data/db/remote_display.db`, with SQLite WAL and shared-memory files alongside it. Uploaded media lives under `/data/uploads`, generated signing material under `/data/certs`, and optional plugins under `/data/plugins`.

Keep the database, generated key material, and uploads together in a backup. The dashboard database export covers SQLite data, while `/data/certs` is required to decrypt saved secrets and read stored credentials. The official Docker guide documents a consistent SQLite snapshot command, complete volume archive, restore procedure, and upgrade sequence.

A replacement Pod with the same application identity reuses the claim and retains the administrator account, uploaded media, playlists, and sessions. Deleting an Instance or App can leave a StatefulSet PVC behind. Review and remove unused claims in Canvas when the deployment is intentionally retired.

## Scaling

This template fixes the StatefulSet to one replica through `spec.replicas` and the Launchpad minimum and maximum replica annotations. SQLite and the ReadWriteOnce `/data` claim require one active writer, so running multiple replicas against this volume is outside the supported topology.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses requests of `50m` CPU and `25Mi` memory and limits of `500m` CPU and `256Mi` memory. Modify one resource step at a time, create a fresh rollout, and repeat administrator login, media upload, content browsing, playlist publication, `/api/status`, OOM checks, CFS throttling inspection, and a 60-second stability sample. Raise memory first for larger images or video processing; raise CPU for concurrent dashboard users and media jobs. The `128Mi` test was OOMKilled during media upload and is below the tested minimum.

For multiple writers or horizontal web replicas, follow ScreenTinker's official scale-out documentation with a primary server and configured replica role. That topology requires a custom multi-instance deployment and data-flow design beyond this single-replica template.

The `/data` claim starts at `1Gi`. Monitor PVC usage in Canvas and expand it through the StorageClass before the database and uploads consume the available capacity. Preserve the complete `/data` directory when moving to a larger volume.

## Troubleshooting

### The first-run setup code is missing or rejected

The server prints `FIRST-RUN SETUP CODE` only while no account exists. Check the logs of the current Pod; use the newest value because each restart generates a new code hash. Ten wrong codes from one address cause a 15-minute lockout. Wait for the lockout to expire, then retry from the same or another allowed address.

If the database already contains an administrator, setup codes stop appearing. Recover a lost administrator password with `node /app/scripts/reset-admin.js` inside the container and follow the single-use token instructions printed by the tool.

### Uploads return HTTP 413

The Ingress sets `proxy-body-size` to `32Mi`. Compress, resize, or split files larger than that limit, or raise `nginx.ingress.kubernetes.io/proxy-body-size` on the Ingress and keep any upstream proxy at the same or a higher limit. The application's `MAX_FILE_SIZE` default is independent and does not raise the NGINX request limit.

### Uploads return HTTP 503 or the Pod restarts

Memory pressure during media processing can terminate the container. The validated template uses `256Mi`; a `128Mi` candidate was OOMKilled during the second image upload. Inspect the Pod and cgroup state:

```bash
kubectl describe pod -n <namespace> <screentinker-pod>
kubectl logs -n <namespace> <screentinker-pod> --previous --tail=300
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/memory.events
```

Keep the memory limit at `256Mi` or raise it one Sealos ladder step for larger media or concurrent processing. Confirm that the PVC is `Bound`, `/data` is writable by UID/GID `1001`, and the container did not exit with reason `OOMKilled`.

### Screens disconnect or show stale content

Dashboard and player sessions use long-lived WebSocket connections. Confirm that the Ingress and any additional proxy pass HTTP/1.1 upgrade headers and allow idle periods longer than ScreenTinker's ping interval. This template uses HTTP/1.1 proxying with 300-second read and send timeouts.

Confirm that the generated hostname matches `APP_URL`, that the player can reach the public HTTPS endpoint, and that the playlist has been published. A draft playlist change stays staged until **Publish** completes.

### The database lock fails or state disappears after recreation

Run one ScreenTinker replica against one ReadWriteOnce `/data` claim. A new application name creates a new claim and a fresh database. Check that the StatefulSet still uses its original claim:

```bash
kubectl get statefulset,pod,pvc -n <namespace> | grep <app-name>
```

Restore database files, `/data/uploads`, and `/data/certs` together into a fresh claim and keep the original deployment identity. Changing the generated JWT secret or losing `/data/certs` signs users out and can make previously stored secrets unreadable.

### The Pod is slow or CFS-throttled

Inspect live usage and restart reasons, then raise the CPU or memory limit one step at a time:

```bash
kubectl top pod -n <namespace> <screentinker-pod>
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <screentinker-pod> -- cat /sys/fs/cgroup/memory.events
```

Repeat the upload, playlist, login, readiness, and 60-second stability checks after each rollout. The baseline `500m / 256Mi` profile recorded low throttling during the validated workflow; higher concurrency or video transcoding can justify the next CPU tier.

### Getting Help

- [ScreenTinker Docker and operations guide](https://github.com/screentinker/screentinker/blob/v3.4.0/docs/docker.md)
- [ScreenTinker documentation](https://screentinker.com/docs)
- [ScreenTinker GitHub issues](https://github.com/screentinker/screentinker/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

ScreenTinker is licensed under the [MIT License](https://github.com/screentinker/screentinker/blob/v3.4.0/LICENSE). This Sealos template is distributed under the templates repository license.
