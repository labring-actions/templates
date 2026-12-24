# Deploy and Host TubeHaus on Sealos

TubeHaus is a private, self-hosted YouTube client with no Google account, ads, or tracking. This Sealos template deploys the digest-pinned `2.10.0` `tubehaus-web` (Caddy + SPA frontend) and `tubehaus` (Python/yt-dlp/deno backend) containers together in a single-replica StatefulSet with `HT_WARP=0` (requiring no extra Linux capabilities or `NET_ADMIN`), loopback-bound backend API probing, persistent `/data` and `/caddy-data` storage, and HTTPS Ingress routing.

![TubeHaus official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tubehaus/website-screenshot.webp)

## About Hosting TubeHaus

The deployment creates one single-replica StatefulSet co-locating two containers: `tubehaus-web:2.10.0` serving the static web UI and reverse-proxying API/stream routes via Caddy on TCP `8080`, and `tubehaus:2.10.0` serving the backend API on loopback `127.0.0.1:3010` with `HT_WARP=0`. Two `1Gi` `openebs-backup` ReadWriteOnce volumes persist `/data` (`config.json`, `session.key`, `users.json`, deno cache, and downloads) and `/caddy-data` (`XDG_DATA_HOME`). No external database is required.

Live Sealos validation verified the startup probe via loopback `exec` (`curl -fsS http://127.0.0.1:3010/api/p/health`), confirmed the first-run setup wizard accepted the 6-digit setup code printed in `tubehaus` container logs, created a single-user account (`Only me` mode), verified authenticated `/api/p/auth/check` returned HTTP `204`, confirmed unauthenticated HTML requests redirected `302` to `/login` with `/api/p/auth/check` returning `401`, and verified `config.json`, `session.key`, and `users.json` persisted under `/data`. After 60 seconds, `tubehaus` measured `120.3MiB` (`126,103,552` bytes) with `10/111` (`9.01%`) CFS throttled periods at `1` CPU, and `tubehaus-web` measured `66.2MiB` (`69,423,104` bytes) with `2/60` (`3.33%`) throttled periods at `500m`.

## Common Use Cases

- **Private single-user YouTube workspace**: Watch subscriptions, history, Shorts, playlists, and music without a Google account or tracking.
- **Household multi-account server**: Choose Family mode during setup so each member gets isolated subscriptions and watch history.
- **Public browser-library instance**: Switch to Public mode so visitors keep libraries in their own browsers while sharing one proxy backend.
- **Mobile and TV client backend**: Point the native TubeHaus Android, iOS/iPadOS, TV, and desktop apps to your Sealos HTTPS URL.

## Dependencies for TubeHaus Hosting

- A Sealos workspace able to schedule one StatefulSet (`tubehaus-web` `500m/256Mi`, `tubehaus` `1` CPU / `256Mi`) with two `1Gi` `openebs-backup` ReadWriteOnce volumes.
- Outbound connectivity to YouTube from your cluster region for video lookup, playback, and SABR token warmup.

### Deployment Dependencies

- [TubeHaus official website](https://biolend83.github.io/tubehaus/) - Product overview, downloads, and setup guide.
- [TubeHaus GitHub repository](https://github.com/biolend83/tubehaus) - Source code, releases, and container builds.
- [TubeHaus Compose reference](https://github.com/biolend83/tubehaus/blob/v2.10.0/docker-compose.yml) - Upstream service wiring and environment variables.

## Implementation Details

### Architecture Components

- **StatefulSet (`${{ defaults.app_name }}`)**: Co-locates `tubehaus-web:2.10.0` (Caddy proxy + web UI on port `8080`) and `tubehaus:2.10.0` (backend API on `127.0.0.1:3010`).
- **Persistent volumes (`openebs-backup`, `ReadWriteOnce`)**: `1Gi` mounted at `/data` (`vn-data`) for server state and `1Gi` mounted at `/caddy-data` (`vn-caddyvn-data`) for Caddy data.
- **Service (`${{ defaults.app_name }}`)**: ClusterIP forwarding port `80` to container port `8080` (`http`).
- **Ingress (`${{ defaults.app_name }}`)**: Managed TLS HTTPS entry on `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` with `32m` body limit and `300s` timeouts.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Images**: `ghcr.io/biolend83/tubehaus-web:2.10.0@sha256:7c535999d7391dbab90e8516a3bf847d44c64bf3c7bfb601fcbbd49bf16ab4e4` and `ghcr.io/biolend83/tubehaus:2.10.0@sha256:49668bd2e873251b250235ff301bd543591e205a4e6b87da457872211d8bdea6`.
- **Caddy frontend**: `TUBEHAUS_SITE=:8080`, `TUBEHAUS_SERVER=127.0.0.1:3010`, `TUBEHAUS_AUTH=auto`, `TUBEHAUS_TRUSTED_PROXIES=private_ranges`, and `XDG_DATA_HOME=/caddy-data`.
- **Backend server**: `HT_WARP=0` (skips Cloudflare WARP and `NET_ADMIN`), `HT_BIND=127.0.0.1`, `HT_PORT=3010`, `HT_SITE=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `HT_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `HT_STATE=/data`, `HT_DOWNLOAD_DIR=/data/dl`, `HT_VID_PREFETCH=4`, `HT_LINK_PREVIEWS=1`, and `TZ=Asia/Shanghai`.
- **Health probes**: `tubehaus-web` uses TCP socket probes on port `http` (`8080`); `tubehaus` uses loopback `exec` probes running `curl -fsS http://127.0.0.1:3010/api/p/health` so port `3010` stays loopback-only.

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| Web/Caddy (`${{ defaults.app_name }}`) | `50m` | `500m` | `25Mi` | `256Mi` | `1Gi` `/caddy-data` (`openebs-backup`) |
| TubeHaus Server (`tubehaus`) | `100m` | `1` | `25Mi` | `256Mi` | `1Gi` `/data` (`openebs-backup`) |

Live Sealos validation measured `tubehaus` at `120.3MiB` memory with `10/111` (`9.01%`) CFS throttled periods at `1` CPU and `tubehaus-web` at `66.2MiB` memory with `2/60` (`3.33%`) throttled periods at `500m`, with zero OOM kills and zero restarts.

## Why Deploy TubeHaus on Sealos?

- **One-click deployment**: Runs the full web frontend and backend with HTTPS and persistent volumes from one [Sealos](https://sealos.io) template.
- **Zero extra capabilities**: Sets `HT_WARP=0` using the official app-store mode so the container runs cleanly without `NET_ADMIN`.
- **Loopback-isolated backend**: Keeps port `3010` bound to `127.0.0.1` while verifying readiness through loopback `exec` health checks.
- **Pay-as-you-go sizing**: Requests only `150m` total CPU and `50Mi` total memory across both containers.

## Deployment Guide

1. Open the [TubeHaus template](https://sealos.io/products/app-store/tubehaus) and click **Deploy Now**.
2. Wait 2-3 minutes after images finish pulling until the StatefulSet reports `1/1 Running` (`0` restarts) and both `openebs-backup` PVCs are `Bound`.
3. Open Sealos App Launchpad for your instance, inspect the `tubehaus` container logs, and copy the 6-digit `TubeHaus setup code`.
4. Visit the generated HTTPS App URL in a browser to open the one-time setup wizard (`/y/server.html`).
5. Paste the 6-digit setup code, choose a usage mode (**Only me**, **Family**, **Everyone**, or **No sign-in**), enter your username (`3-24` lowercase letters, digits, or `_`) and password (`8+` characters), and submit to enter the home page.

## Access and Security

On first boot, TubeHaus prints a one-time 6-digit setup code in the `tubehaus` container logs. Once you complete setup in account mode (`Only me` or `Family`), `TUBEHAUS_AUTH=auto` enforces authentication through Caddy `forward_auth` against `/api/p/auth/check`: unauthenticated browser requests redirect `302` to `/login`, and unauthenticated API calls return `401`. Only port `8080` is exposed via the Service and Ingress; port `3010` stays bound to `127.0.0.1`.

## Using TubeHaus

### First-Run Modes and Navigation

- **Usage modes**: Switch modes later under **Settings → Server settings**.
- **Client apps**: Connect native TubeHaus mobile, desktop, or TV clients to your `https://<app_host>.<Sealos domain>` address.
- **Offline downloads**: Saved files live under `/data/dl` inside the `/data` persistent volume.

## Storage and Persistence

All configuration, sessions, accounts, and cached metadata persist under `/data` (`config.json`, `session.key`, `users.json`, `deno/`, and `sabr/`), while Caddy stores runtime data under `/caddy-data`. Note that `curl` requests without `Accept: text/html` return HTTP `404` on `/` by design because Caddy's `@page` matcher checks `Accept: *text/html*`; browser navigation returns HTTP `200`.

## Scaling

Because `/data` and `/caddy-data` use `ReadWriteOnce` volumes and state is stored in local JSON files, this template is pinned to `1` replica (`minReplicas: 1`, `maxReplicas: 1`).

If you enable Whisper live captions, stream read-ahead (`HT_READAHEAD`), or heavy offline downloads:

- Raise `tubehaus` memory from `256Mi` to `1024Mi` or higher (and CPU to `2`).
- Expand `/data` beyond `1Gi` for downloaded videos and media caches.

## Troubleshooting

### `sabr` warm-up logs `fetch failed`

Live validation in the Hangzhou region logged `sabr` token/player `fetch failed` because outbound connections to YouTube were unreachable from that region. In clusters without direct YouTube egress, configure `HT_PROXY` (`host:port`) in Sealos environment variables on the `tubehaus` container.

### `curl https://<domain>/` returns HTTP `404`

Caddy serves the SPA entry page only when the request includes `Accept: text/html`. Test health with `/api/p/health` (HTTP `200`) or pass `-H 'Accept: text/html'` when probing `/` with `curl`.

### Getting Help

- [TubeHaus Documentation](https://biolend83.github.io/tubehaus/)
- [TubeHaus GitHub Issues](https://github.com/biolend83/tubehaus/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

TubeHaus is released under the [AGPL-3.0 License](https://github.com/biolend83/tubehaus/blob/main/LICENSE).
