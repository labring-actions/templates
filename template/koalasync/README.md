# Deploy and Host KoalaSync on Sealos

KoalaSync is a minimalist, privacy-first Socket.IO relay server for synchronized video playback across YouTube, Twitch, Netflix, Emby, Jellyfin, and any HTML5 `<video>` element with the KoalaSync browser extension. This Sealos template deploys the pinned `ghcr.io/shik3i/koalasync:v1.0.2` relay server with zero persistence, automatic `SERVER_SALT` and `ADMIN_METRICS_TOKEN` generation, HTTP health routing, and a dedicated WebSocket Ingress for `/socket.io`.

![KoalaSync official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/koalasync/website-screenshot.webp)

## About Hosting KoalaSync

KoalaSync pairs a dependency-free browser extension (Chrome, Firefox, Edge) with a volatile RAM-based Node.js Socket.IO relay server. Rooms live strictly in memory with no database, no user accounts, and no session history written to disk. Hosting your own relay gives friends and communities private watch-party infrastructure with full control over room capacity and rate limits.

This template pins `ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c` on Node 20 and configures two TLS Ingresses on the same public hostname: a root HTTP Ingress for `/` (`{"status":"online","service":"KoalaSync Relay"}`) and a WebSocket Ingress on `/socket.io` with `backend-protocol: WS` and 3600-second read/send timeouts. `SERVER_SALT` and `ADMIN_METRICS_TOKEN` are generated automatically via template defaults so room-password hashes never fall back to the public repository default salt.

Live validation on 2026-12-24 in Sealos namespace `ns-pt2kqczm` verified clean startup logs (`KoalaSync Relay running on port 3000`), HTTP `200` on `/` returning `{"status":"online","service":"KoalaSync Relay"}`, `404` on unknown routes, live Engine.IO/Socket.IO WebSocket handshake on `wss://<app-host>.<Sealos domain>/socket.io/?EIO=4&transport=websocket` returning packet `0{"sid":...}`, and zero CFS throttling at the tuned `2` CPU / `128Mi` profile (`13.9MiB` memory, zero OOM kills, zero restarts).

## Common Use Cases

- **Private watch parties**: Synchronize play, pause, and seeking with friends on YouTube, Twitch, Netflix, Emby, or Jellyfin through your own relay.
- **Zero-persistence privacy**: Keep room state strictly in RAM with hashed room passwords and no logs written to disk.
- **Self-hosted media companion**: Point the KoalaSync extension at your Sealos domain alongside self-hosted Jellyfin or Emby servers.
- **Community episode auto-sync**: Coordinate multi-user binge sessions using room hosts, co-hosts, and invite links.

## Dependencies for KoalaSync Hosting

- A Sealos namespace supporting one single-replica Deployment, one ClusterIP Service, and two TLS Ingresses (root HTTP and `/socket.io` WebSocket).
- The KoalaSync browser extension installed from the Chrome Web Store, Firefox Add-ons, Edge Add-ons, or [GitHub Releases](https://github.com/Shik3i/KoalaSync/releases).

### Deployment Dependencies

- [KoalaSync official website](https://sync.koalastuff.net) — Product overview, browser store links, and help center.
- [KoalaSync GitHub repository](https://github.com/Shik3i/KoalaSync) — Source code, extension packages, relay documentation, and issues.
- [Official server README](https://github.com/Shik3i/KoalaSync/blob/main/server/README.md) — Relay environment variables and self-hosting notes.
- [MIT license](https://github.com/Shik3i/KoalaSync/blob/main/LICENSE) — Upstream open-source license.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, and resource guides.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/koalasync`)**: Declares metadata, official website, repository URL, icon, screenshot, README links, `tool` category, and generated `app_name`, `app_host`, `server_salt`, and `admin_metrics_token` defaults.
- **Deployment (`${{ defaults.app_name }}`)**: Single stateless replica (`minReplicas: "1"`, `maxReplicas: "1"`, `revisionHistoryLimit: 1`, `automountServiceAccountToken: false`).
- **Relay container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c` on port `3000`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes port `80` forwarded to container port `3000` (`http`).
- **Root HTTP TLS Ingress (`${{ defaults.app_name }}`)**: Serves `GET /` (`{"status":"online","service":"KoalaSync Relay"}`) over HTTPS.
- **WebSocket TLS Ingress (`${{ defaults.app_name }}-ws`)**: Routes `/socket.io` with `backend-protocol: WS` and 3600-second read/send timeouts.
- **App entry (`${{ defaults.app_name }}`)**: Links to `https://<app-host>.<Sealos domain>` from the Sealos desktop.

**Configuration:**

- **Image and tag**: `ghcr.io/shik3i/koalasync:v1.0.2@sha256:0f5db2db80da80a8c83f1b9aca1abf73f118fc5eed48e6f766ed49fa2c41a72c` with `imagePullPolicy: IfNotPresent`.
- **Ports and routes**: Container port `3000` mapped to Service port `80`. `GET /` returns `200 {"status":"online","service":"KoalaSync Relay"}`; missing paths return `404`; `WSS /socket.io/?EIO=4&transport=websocket` upgrades and returns Engine.IO `0{"sid":...}`.
- **Generated secrets**: `SERVER_SALT` (`${{ random(48) }}`) hashes room passwords; `ADMIN_METRICS_TOKEN` (`${{ random(48) }}`) protects optional metrics on newer releases.
- **Relay limits & flags**: `PORT=3000`, `MIN_VERSION=1.0.0`, `MAX_ROOMS=1000`, `MAX_PEERS_PER_ROOM=25`, `DEBUG_LOGGING=0`.
- **Persistence and probes**: Zero persistence (no PVC). Note that `v1.0.2` serves its liveness JSON at `/` rather than `/health`, so startup, readiness, and liveness probes all target `GET /`.
- **First-boot behavior**: Starts cleanly in under 2 seconds and immediately accepts Socket.IO WebSocket connections with no database migrations or setup wizard.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | --- |
| KoalaSync relay container (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | Stateless (RAM-only) |

Live tuning on 2026-12-24 in `ns-pt2kqczm` showed `200m / 256Mi` throttled `28/53` periods (`52.8%`) and `1 / 128Mi` throttled `3/27` (`11.1%`). Raising CPU to `2` with `128Mi` memory (`200m / 12Mi` requests) delivered `0/17` throttled periods, `13.9MiB` memory usage, zero OOM kills, and zero restarts.

## Why Deploy KoalaSync on Sealos?

- **One-click WebSocket relay**: Provision the Node.js relay, Service, HTTP Ingress, and 3600s WebSocket Ingress together.
- **Kubernetes foundation**: Inspect Pod status, logs, and Ingress routing natively in Canvas or via `kubectl`.
- **Pay-as-you-go resources**: Light `12Mi` memory request with validated `2` CPU / `128Mi` burst headroom.
- **Private zero-persistence runtime**: No database or disk history stores watch-party activity.
- **Public HTTPS & WSS**: Automatic TLS certificates make the relay immediately usable from browser extensions.
- **Canvas operations**: Tune `MAX_ROOMS`, `MAX_PEERS_PER_ROOM`, or `MIN_VERSION` visually.
- **Sealos AI dialog**: Check Pod events and WebSocket Ingress state using the built-in assistant.
- **Resource cards**: Resize compute directly in the console.

## Deployment Guide

1. Open the [KoalaSync template](https://sealos.io/products/app-store/koalasync) and click **Deploy Now**.
2. Keep or customize `app_name` and `app_host`. Deployment typically completes in 2-3 minutes.
3. Open Canvas and verify the Deployment is `1/1 Ready` with zero restarts and both Ingresses exist.
4. Check the relay status endpoint:

```bash
curl -sS "https://<app-host>.<Sealos domain>/"
```

Expect `{"status":"online","service":"KoalaSync Relay"}`.
5. In the KoalaSync browser extension, open **Settings**, enter `https://<app-host>.<Sealos domain>` as your custom relay server, create a room, and share the invite link.
6. Remove the test Instance when finished.

## Access and Authentication

KoalaSync is a headless relay backend with no web login page, user accounts, or default passwords. Access control happens per room via optional room passwords (hashed with the auto-generated `SERVER_SALT`) and invite links generated inside the KoalaSync browser extension. Rotate `SERVER_SALT` in Canvas to invalidate existing room hashes and restart the Pod to clear all in-memory rooms.

## Using KoalaSync

- **Connect the browser extension**: Point the extension's custom server URL at `https://<app-host>.<Sealos domain>`.
- **Create and join rooms**: Generate an invite link in the extension so friends automatically connect to your Sealos relay.
- **Tune room capacity**: Adjust `MAX_ROOMS` and `MAX_PEERS_PER_ROOM` in Canvas as your group grows.

## Scaling

Keep KoalaSync at `1` replica (`replicas: 1`, `minReplicas: "1"`, `maxReplicas: "1"`). Active rooms and peers live strictly in process memory with no Redis adapter, so multiple replicas would isolate rooms and break peer synchronization.

Scale vertically on the Deployment resource card in Canvas. The validated baseline is `200m / 12Mi` requests and `2` CPU / `128Mi` limits (`13.9MiB` idle). Raise memory to `256Mi` only if hosting hundreds of simultaneous rooms.

## Troubleshooting

### Startup Probe Fails with 404 on `/health`

**Symptoms:** Upgrading to custom probes referencing `/health` leaves the Pod `0/1` with HTTP `404`.

**Cause and fix:** The published `ghcr.io/shik3i/koalasync:v1.0.2` relay serves its status JSON at `/` rather than `/health`. Keep all probes pointed at `GET /`.

### Browser Extension Cannot Connect Over WebSocket

**Symptoms:** `GET /` returns `200`, while rooms fail to connect.

**Cause and fix:** Verify the secondary `-ws` Ingress exists on `/socket.io` with `nginx.ingress.kubernetes.io/backend-protocol: WS` and 3600-second read/send timeouts, and check that the extension URL uses `https://` without a trailing path.

For upstream issues, visit [Shik3i/KoalaSync](https://github.com/Shik3i/KoalaSync/issues). For platform help, see [Sealos documentation](https://sealos.io/docs).

## License

KoalaSync is licensed under [MIT](https://github.com/Shik3i/KoalaSync/blob/main/LICENSE). This Sealos template follows the license of the `labring-actions/templates` repository.
