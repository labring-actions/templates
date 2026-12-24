# Deploy and Host Motrix on Sealos

Motrix is a full-featured open-source download manager that pairs a modern Web UI with a custom `aria2` engine supporting HTTP, BitTorrent, and magnet downloads. This Sealos template deploys the digest-pinned `motrixapp/motrix-server` image as a single-replica non-root StatefulSet with separate persistent volumes for state and downloads, WebSocket event routing, and an auto-generated operator access token.

![Motrix official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/motrix/website-screenshot.webp)

## About Hosting Motrix

The deployment creates one single-replica StatefulSet running `docker.io/motrixapp/motrix-server:2.7.2` (`linux/amd64` and `linux/arm64`) as non-root UID/GID `1000` (`node`), two `1Gi` ReadWriteOnce volumes mounted at `/data` and `/downloads`, one ClusterIP Service exposing `80 -> 8080` (`http`) and `16801` (`mdxp`), one root HTTPS Ingress for the Web UI/API, one WebSocket Ingress for `/rpc/events`, and one Sealos App entry. An auto-generated 24-character `MOTRIX_OPERATOR_TOKEN` protects the Web UI and RPC endpoints on first boot.

Live Sealos validation tuned CPU limits upward from `500m` and `1` (both exceeded the 10% cold-start CFS throttling threshold at `24.0%` and `27.9%` respectively) to `2` CPU cores with `128Mi` memory. On `2` CPU / `128Mi`, cold start and two real HTTP downloads (`https://example.com/` and `https://www.iana.org/domains/reserved`) completed with `1/236` (`0.42%`) throttled CFS periods, `86.8MiB` (`91062272` bytes) memory usage, zero OOM kills, zero restarts, HTTP `200` on `/healthz`, HTTP `401` on unauthenticated `/api/diagnostics`, and full persistence of downloaded files and SQLite databases across a Pod restart.

## Common Use Cases

- **Centralized HTTP download hub**: Queue and track large file downloads from any browser using the Motrix Web UI and persistent `/downloads` storage.
- **Headless downloader for remote agents and CLIs**: Authenticate RPC calls with `MOTRIX_OPERATOR_TOKEN` or pair compatible CLI clients over the internal MDXP listener.
- **Plugin-extensible download workflows**: Install `.moext` plugins and persist plugin configuration, logs, and the encrypted secret lockbox inside `/data`.
- **Self-hosted alternative to desktop-only downloaders**: Keep download history, settings, and engine state running continuously on Kubernetes with managed HTTPS.

## Dependencies for Motrix Hosting

- A Sealos workspace able to schedule one StatefulSet (`2` CPU / `128Mi` limit) with two `1Gi` ReadWriteOnce claims on `openebs-backup`.
- Outbound HTTP/HTTPS connectivity from the cluster to the target download URLs (and to GitHub releases if you optionally install FFmpeg from Settings).
- Optional external reverse proxy or tunnel if you intend to expose the internal MDXP listener (`16801/tcp`) outside the cluster.

### Deployment Dependencies

- [Motrix official website](https://motrix.app) - Product overview, feature guide, and documentation.
- [Motrix GitHub repository](https://github.com/agalwood/Motrix) - Source code, releases, and container build files.
- [Docker Server deployment guide](https://github.com/agalwood/Motrix/blob/v2.7.2/docs/docker-server.md) - Official runtime contract for ports `8080`/`16801`, volumes, `MOTRIX_OPERATOR_TOKEN`, and troubleshooting.
- [Official Docker Compose file](https://github.com/agalwood/Motrix/blob/v2.7.2/compose.named-volumes.yaml) - Upstream named-volume compose reference for `v2.7.2`.
- [Motrix GitHub issues](https://github.com/agalwood/Motrix/issues) - Upstream bug reports and community support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/motrix`)**: Declares metadata, icon, screenshot, README URLs, `tool` and `storage` categories, and auto-generated `app_name`, `app_host`, and 24-character `operator_token`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica non-root workload (`runAsUser: 1000`, `runAsGroup: 1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `terminationGracePeriodSeconds: 120`) running `docker.io/motrixapp/motrix-server:2.7.2@sha256:3e6cb9b6b24f39bd1b5cce32e75ae78c441d607674c2acf3a7a8dd5e73964ea5`.
- **Persistent Claims (`vn-data`, `vn-downloads`)**: Two `1Gi` ReadWriteOnce claims on `openebs-backup` mounted at `/data` (SQLite databases `motrix.db` and `aria2.db`, `aria2.conf`, `aria2.session`, `settings.json`, `secrets.lockbox`, plugins, and temp directory `/data/tmp`) and `/downloads`.
- **Service (`${{ defaults.app_name }}`)**: ClusterIP Service mapping `80/tcp` to container port `8080` (`http`) and `16801/tcp` to container port `16801` (`mdxp`).
- **Root HTTP Ingress (`${{ defaults.app_name }}`)**: TLS-terminated HTTPS Ingress routing `/` to port `80` with `32m` body size and `300s` proxy timeouts.
- **WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: Secondary TLS Ingress routing `/rpc/events` to port `80` with `backend-protocol: WS` and `3600s` read/send timeouts for live event streaming.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Ports**: `docker.io/motrixapp/motrix-server:2.7.2@sha256:3e6cb9b6b24f39bd1b5cce32e75ae78c441d607674c2acf3a7a8dd5e73964ea5`, listening on `8080/tcp` (`PORT=8080`) for Web UI/API and `16801/tcp` (`MOTRIX_MDXP_HOST=0.0.0.0`, `MOTRIX_MDXP_PORT=16801`) for MDXP inside the cluster.
- **Public URL & Origin**: `MOTRIX_PUBLIC_URL=https://<app_host>.<Sealos domain>` matches the generated HTTPS hostname so browser origin checks accept `/rpc/events` WebSocket connections and pairing links.
- **Storage Paths**: `MOTRIX_DATA_DIR=/data`, `MOTRIX_TEMP_DIR=/data/tmp`, `MOTRIX_PLUGIN_DIR=/data/plugins`, `MOTRIX_DEFAULT_SAVE_DIR=/downloads`, and `MOTRIX_ALLOWED_SAVE_DIRS=/downloads`.
- **Security & Token**: `MOTRIX_OPERATOR_TOKEN` receives the generated 24-character `defaults.operator_token`; `MOTRIX_ARIA2_RPC_LISTEN_ALL=false` keeps raw aria2 RPC (`16800`) on container loopback; `MOTRIX_REMOTE_EXTENSION_ENABLED=false` and `MOTRIX_ALLOW_INSECURE_OPERATOR_HTTP=false` stay disabled by default; `MOTRIX_TORRENT_BODY_LIMIT_MIB=8` caps torrent JSON payloads.
- **Timezone & Health Probes**: `TZ=Asia/Shanghai`. Startup (`5s`, `failureThreshold: 30`), readiness (`10s`), and liveness (`30s`) probes call `GET /healthz` on port `http`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Motrix StatefulSet | 200m | 2 | 12Mi | 128Mi | 1Gi RWO `/data` + 1Gi RWO `/downloads` |

Live Sealos cgroup sampling on `2` CPU / `128Mi` recorded `1/89` (`1.12%`) throttled CFS periods on cold start (`63.3MiB` memory), `1/121` (`0.83%`) after two HTTP downloads (`86.1MiB`), and `1/236` (`0.42%`) after a 60-second stability window (`86.8MiB`, `12ms` cumulative throttle time) with zero OOM events and zero restarts.

## Why Deploy Motrix on Sealos?

- **One-click deployment**: Launch Motrix Server with persistent storage, HTTPS, WebSocket event routing, and a generated access token from one [Sealos](https://sealos.io) template.
- **Kubernetes foundation**: Runs as a restricted non-root StatefulSet (`UID 1000`, `RuntimeDefault` seccomp, dropped capabilities) with health probes and graceful `120s` shutdown.
- **Pay-as-you-go resources**: Requests only `200m` CPU and `12Mi` memory while retaining burst headroom up to `2` CPU / `128Mi` from Canvas.
- **Persistent storage**: Separates small SQLite/state data (`/data`) from downloaded payloads (`/downloads`) across independent ReadWriteOnce volumes.

## Deployment Guide

1. Open the [Motrix template](https://sealos.io/products/app-store/motrix) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. No manual secret inputs are required.
3. A typical deployment completes in 2-3 minutes once the image is pulled. Wait for the StatefulSet to reach `1/1 Running` with `0` restarts and confirm both `vn-data` and `vn-downloads` are `Bound`.
4. Read the generated `MOTRIX_OPERATOR_TOKEN` environment variable from the StatefulSet details in Canvas.
5. Open the generated HTTPS address or App card, paste `MOTRIX_OPERATOR_TOKEN` into **Access password**, and click **Sign in**.
6. Confirm the **Dashboard** reports `ENGINE: Ready (aria2 v1.37.0)`, then start adding HTTP, torrent, or magnet downloads.

## Login and Access

Motrix Server enforces token authentication on the root URL (`/`), displaying the **Sign in to Motrix** form with a single **Access password** field (`input[name="operator-token"]`). There is no separate username or public signup flow.

1. Open Sealos Canvas, select your Motrix StatefulSet, and copy the value of `MOTRIX_OPERATOR_TOKEN`.
2. Open `https://<app_host>.<Sealos domain>/`.
3. Paste `MOTRIX_OPERATOR_TOKEN` into **Access password** and click **Sign in**.
4. For programmatic API/RPC access, send `Authorization: Bearer <MOTRIX_OPERATOR_TOKEN>` (verified via `GET /rpc/auth/status`, which returns `{"authed":true,"mode":"bearer","tokenSource":"env",...}`). Unauthenticated requests to `/api/diagnostics` return HTTP `401`.
5. Because `MOTRIX_OPERATOR_TOKEN` is deployment-managed via environment variable, it takes precedence over `/data/operator-token`. Rotate or recover it directly in Canvas by inspecting or updating `MOTRIX_OPERATOR_TOKEN` and allowing the StatefulSet to roll out.

## Using Motrix

### Dashboard and Download Tasks

After signing in, the sidebar exposes **Dashboard**, **Downloads**, **Trackers**, **Plugins**, **Notifications**, and **Settings**. Click **New task** (or call `POST /rpc/command/command%3AcreateTask` with `{"args":[{"type":"http","uris":["https://..."],"saveDir":"/downloads"}]}`) to queue a download. Completed files are written under `/downloads` inside the container.

### Optional Media Tools and Plugins

The official image omits FFmpeg. If you need HLS/DASH stream merging or plugins requiring FFmpeg, open **Settings -> Integration -> Media Tools** and click **Install FFmpeg** (requires outbound HTTPS access to GitHub releases and persists under `/data/binaries/ffmpeg-verified`).

## Storage and Persistence

Two independent `1Gi` ReadWriteOnce volumes on `openebs-backup` back Motrix:

- `/data` (`vn-data`): Stores `motrix.db`, `aria2.db`, `aria2.conf`, `aria2.session`, `settings.json`, `tracker.json`, `secrets.lockbox`, user plugins, and `/data/tmp`.
- `/downloads` (`vn-downloads`): Stores active and completed downloads.

Pod restart verification confirmed that both downloaded files (`/downloads/download`, `577` bytes; `/downloads/reserved`, `8673` bytes) and SQLite state (`/data/aria2.db`, `/data/motrix.db`, `/data/secrets.lockbox`) persist across container replacement.

## Scaling

Motrix Server writes SQLite databases (`motrix.db` and `aria2.db`) and maintains a single `aria2c` process over `ReadWriteOnce` volumes, so this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`). Do not scale horizontally across multiple replicas.

To increase capacity for large downloads or heavy concurrent BitTorrent/media tasks:

- Adjust CPU and memory limits upward along the Sealos resource ladder from Canvas (for example, `2 -> 3` CPU or `128Mi -> 256Mi/512Mi` memory if large torrent parsing or media tools push memory higher).
- Expand the `/downloads` PersistentVolumeClaim storage size in Sealos before downloading files that exceed `1Gi`.

## Troubleshooting

### Sign-in fails or returns `401` on API calls

Verify you copied the exact `MOTRIX_OPERATOR_TOKEN` value from the StatefulSet environment variables in Canvas. Environment-provided tokens override `/data/operator-token`, so any previous file token is ignored. Login attempts are rate-limited to 20 failures per minute per source IP; wait one minute before retrying if triggered.

### Live event updates fall back to 5-second HTTP polling

Check that you opened the app using the exact HTTPS URL matching `MOTRIX_PUBLIC_URL` and that the secondary WebSocket Ingress (`<app_name>-ws` routing `/rpc/events`) is active with `backend-protocol: WS`. A hostname mismatch causes WebSocket origin rejection (`operator event connection rejected` in logs).

### Startup probe or download path permission errors (`EACCES`)

The container runs as UID/GID `1000` (`node`). Confirm the Pod keeps `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch` so both `/data` and `/downloads` remain writable. Do not run the container as root or add `emptyDir` mounts.

### Getting Help

- [Motrix Docker Server Guide](https://github.com/agalwood/Motrix/blob/v2.7.2/docs/docker-server.md)
- [Motrix GitHub Issues](https://github.com/agalwood/Motrix/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

Motrix is licensed under the MIT License (`MIT`), see the [Motrix LICENSE file](https://github.com/agalwood/Motrix/blob/main/LICENSE) (third-party notices are listed in `THIRD_PARTY_NOTICES.md`). This Sealos template follows the license of the `templates` repository.
