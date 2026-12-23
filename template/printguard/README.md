# Deploy and Host PrintGuard on Sealos

PrintGuard is an open-source, self-hosted 3D print failure detection hub that monitors printer cameras locally using built-in LiteRT models, streams video through bundled MediaMTX, sends snapshot alerts, and supports sandboxed JavaScript plugins and MCP. This Sealos template deploys PrintGuard `3.1.1` alongside a Caddy `2` HTTP Basic Auth reverse proxy (`auth-proxy`) and a `1Gi` `ReadWriteOnce` volume at `/data`.

![PrintGuard GitHub repository](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/printguard/website-screenshot.webp)

## About Hosting PrintGuard

PrintGuard packages its web dashboard, FastAPI engine, LiteRT/CPU detection models, MCP server, and MediaMTX (`v1.22.1`) into one container without requiring an external database. Upstream deliberately omits built-in user login so operators can place an authentication layer in front of port `8000`.

This template deploys a single StatefulSet with two containers sharing the pod network namespace:

- **PrintGuard (`${{ defaults.app_name }}`)**: Runs the CPU hub on port `8000` with `PRINTGUARD_CAMERAS=off` (no USB cameras in cloud pods), `DATA_DIR=/data`, and `PRINTGUARD_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` so host, origin, WebSocket, and CSP frame-ancestors checks accept your public Sealos HTTPS domain.
- **Auth proxy (`auth-proxy`)**: Runs `caddy:2-alpine` on port `8080`, hashing `admin_password` in memory at startup via `caddy hash-password` (never written to disk). The ConfigMap-mounted Caddyfile forwards `/api/health` to `127.0.0.1:8000` with `Host: 127.0.0.1:8000` for unauthenticated kubelet readiness checks and gates every other route behind HTTP Basic Auth (`admin_username` / `admin_password`).

Because the Service routes port `80` solely to `auth-proxy` (`8080`), unauthenticated public requests to the dashboard, REST API, HLS streams, WebSockets, and MCP receive `HTTP 401`, and internal MediaMTX ports (`8554`, `1935`, `8888`, `9997`) stay unexposed.

## Common Use Cases

- **Remote 3D print failure monitoring**: Pull RTSP or HTTP camera snapshots from accessible printer cameras and monitor prints from a browser over HTTPS.
- **Automated alerts and webhooks**: Configure notification channels under **Settings** to receive snapshot alerts when failure probability crosses your threshold.
- **Fleet and printer dashboard**: Organize cameras, printers, monitors, and print library records in one protected workspace backed by persistent `/data/state.json`.
- **AI assistant and plugin integration**: Extend the hub with built-in JavaScript plugins or connect MCP clients using your authenticated origin.

## Dependencies for PrintGuard Hosting

### Deployment Dependencies

- [PrintGuard GitHub repository](https://github.com/oliverbravery/PrintGuard)
- [PrintGuard secure deployment guide](https://github.com/oliverbravery/PrintGuard/blob/main/docs/deployment.md)
- [PrintGuard Docker Compose reference](https://github.com/oliverbravery/PrintGuard/blob/main/docker-compose.yaml)
- [PrintGuard camera setup guide](https://github.com/oliverbravery/PrintGuard/blob/main/docs/cameras.md)

## Implementation Details

**Architecture Components:**

- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica pod containing `printguard` (`3.1.1`, internal port `8000`) and `auth-proxy` (`caddy:2-alpine`, serving port `8080`).
- **ConfigMap (`${{ defaults.app_name }}`)**: Holds the Caddyfile mounted at `/etc/caddy/Caddyfile` (`subPath: vn-etcvn-caddyvn-caddyfile`).
- **Persistent Volume (`vn-data`)**: `1Gi` `ReadWriteOnce` PVC mounted at `/data` to store `state.json` and `prints/`.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service mapping port `80` exclusively to `auth-proxy` port `http` (`8080`).
- **Ingress (`${{ defaults.app_name }}`)**: Public HTTPS Ingress with automatic TLS, `32m` body limit, and `300s` timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/oliverbravery/printguard:3.1.1@sha256:ffb581cf5dd75be8845d26efa4f43daf0c1fd2984dc76486519e681fbad51141` (`amd64` and `arm64`, ~308 MB compressed) and `docker.io/library/caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0` (`IfNotPresent`).
- **Inputs**: `admin_username` (optional, default `admin`) and `admin_password` (required) configure the Caddy HTTP Basic Auth proxy.
- **Environment**: `PORT=8000`, `DATA_DIR=/data`, `PRINTGUARD_CAMERAS=off`, and `PRINTGUARD_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Health Probes**: PrintGuard probes `GET /api/health` on port `8000` with `Host: 127.0.0.1:8000` (`startupProbe` `180s` budget, `readinessProbe`, `livenessProbe`). `auth-proxy` probes `GET /api/health` on port `8080` (forwarded unauthenticated to PrintGuard) and uses `tcpSocket` on `8080` for liveness.
- **Persistence**: `/data` (`1Gi` `ReadWriteOnce`).

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| PrintGuard (`${{ defaults.app_name }}`) | 100m | 1 | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/data` (`ephemeral-storage` `256Mi` / `1Gi`) |
| Auth proxy (`auth-proxy`) | 50m | 500m | 12Mi | 128Mi | None |

Live validation on Sealos (2026-12-23): `printguard` at `1 CPU / 512Mi` (`100m / 51Mi` requests) held `196.9-198.3MiB` steady memory with `35/402` (`8.7%`) cold-start LiteRT benchmark CFS throttling (`0` new throttled periods between `274` and `402` periods), zero OOM kills, and zero restarts. `auth-proxy` (`500m / 128Mi`) held `11.8-11.9MiB` memory with `80/154` startup bcrypt throttling (`0` new throttled periods over a 10-second steady check), zero OOM kills, and zero restarts.

## Why Deploy PrintGuard on Sealos?

- **Built-in public access protection**: Wraps PrintGuard's login-free hub behind a Caddy HTTP Basic Auth proxy from the first minute with zero external auth setup.
- **Zero external database**: Stores hub state and saved frames on a single `1Gi` `ReadWriteOnce` volume for minimal footprint and simple backups.
- **One-click HTTPS**: Automatic TLS certificates satisfy browser requirements for live camera previews and WebSockets.
- **Pay-as-you-go resources**: Start from the live-validated `1 CPU / 512Mi` hub plus `500m / 128Mi` proxy profile and scale up only as camera streams increase.
- **Persistent storage**: Retain cameras, printers, monitors, alert settings, and plugins across Pod replacements.
- **Kubernetes visibility**: Inspect container logs for both PrintGuard/MediaMTX and Caddy inside an isolated namespace.
- **Canvas operations**: Rotate `admin_password`, restart workloads, or adjust CPU/memory limits directly from Sealos Canvas.
- **Sealos AI dialog**: Use the built-in assistant to inspect inference benchmark logs, probes, and proxy status.

## Deployment Guide

1. Open the [PrintGuard template](https://sealos.io/products/app-store/printguard) and click **Deploy Now**.
2. Enter a strong `admin_password` (required) and optional `admin_username` (defaults to `admin`). Image pull, MediaMTX startup, LiteRT model benchmark, and Caddy startup typically complete in 2-3 minutes.
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}` shows `2/2` containers ready (`printguard` and `auth-proxy`) with PVC `vn-data-<app-name>-0` `Bound`.
4. Open the **PrintGuard** App card (or visit `https://<app-host>.<Sealos domain>`) to trigger the HTTP Basic Auth prompt.

## First-Time Login and Setup

- **Entry URL**: `https://<app-host>.<Sealos domain>`
- **Credential source**: HTTP Basic Auth enforced by the `auth-proxy` sidecar using the `admin_username` (default `admin`) and required `admin_password` values set at deployment (upstream PrintGuard has no built-in login).
- **First-login steps**:
  1. Open the public URL in your browser and enter `admin_username` / `admin_password` when prompted.
  2. Land on **Monitors** (`#/`) and follow the 5-step setup checklist.
  3. Navigate through **Prints** (`#/prints`), **Cameras** (`#/cameras`), **Printers** (`#/printers`), and **Settings** (`#/settings`) to connect reachable camera streams and printers.
- **Password rotation**: Update `ADMIN_PASSWORD` on the `auth-proxy` container environment variables in Sealos Canvas and restart the Pod; Caddy hashes the updated password in memory on startup.
- **Expected unauthenticated responses**: `GET /` without credentials or with a wrong password returns `HTTP 401`; `GET /api/health` returns `HTTP 200 {"ok":true,"version":"3.1.1"}` for health checks; authenticated `GET /` returns `HTTP 200`; missing routes or static assets return `HTTP 404`.

## Scaling

PrintGuard runs as a **1-replica** StatefulSet because it stores state in `/data/state.json` on a `ReadWriteOnce` volume and runs its detection loop and MediaMTX inside a single process. Keep replicas at 1.

When monitoring multiple active cameras concurrently, increase the PrintGuard container CPU and memory limits in Sealos Canvas (LiteRT benchmarks CPU workers automatically on startup; the template test node measured `94.5 fps` across 2 workers). If stored print recordings or library files outgrow `1Gi`, expand the `/data` PVC from Sealos storage management without data loss.

## Troubleshooting

### Browser shows `HTTP 403` mentioning `PRINTGUARD_ORIGINS`

- **Symptom**: Accessing PrintGuard through a custom domain returns `HTTP 403`.
- **Fix**: Add any extra custom origin (with `https://`) to `PRINTGUARD_ORIGINS` as a comma-separated list on the PrintGuard container and restart the Pod.

### Accessing `auth-proxy` returns `HTTP 401` on `/api/health` if Caddyfile is edited

- **Symptom**: Readiness checks on port `8080` fail with `HTTP 401`.
- **Fix**: Keep the `/api/health` and default routes inside mutually exclusive `handle { ... }` blocks in the ConfigMap Caddyfile, because `basic_auth` takes higher directive precedence than bare `reverse_proxy` in Caddy.

### Log line `update check failed: GitHub returned 403`

- **Symptom**: Startup logs show one warning that the GitHub update check returned `403`.
- **Fix**: Unauthenticated GitHub API rate limiting from shared egress IPs causes this harmless warning. Core detection, streaming, alerts, and UI routes remain unaffected.

### Official Support

- [PrintGuard documentation](https://github.com/oliverbravery/PrintGuard/tree/main/docs)
- [PrintGuard GitHub Issues](https://github.com/oliverbravery/PrintGuard/issues)

## License

PrintGuard is distributed under the [GNU General Public License v2.0 (GPL-2.0)](https://github.com/oliverbravery/PrintGuard/blob/main/LICENSE.md).
