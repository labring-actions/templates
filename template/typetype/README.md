# Deploy and Host TypeType on Sealos

TypeType is an open-source, self-hosted, ad-free video platform for watching YouTube, Twitch, NicoNico, and BiliBili with your history, playlists, and subscriptions stored on your own server. This Sealos template deploys TypeType `1.24.1` (web frontend, Go API server, media downloader, and Playwright token service) backed by KubeBlocks PostgreSQL `16.4.0`, KubeBlocks Redis `7.2.7`, and optional private Sealos Object Storage (`enable_s3_storage`).

![TypeType official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/typetype/website-screenshot.webp)

## About Hosting TypeType

TypeType replaces external algorithmic feeds with a self-hosted web app and native mobile/TV clients connected to your own instance.

This template follows upstream `docker-compose.yml`:

- **Web Frontend (`${{ defaults.app_name }}`)**: Official nginx proxy (`1.24.1`) serving the SPA on port `80` and routing API requests to `server`, `token`, and `downloader` via Kubernetes service FQDNs (`<svc>.${{ SEALOS_NAMESPACE }}.svc.cluster.local`) so nginx's `resolve` directive works deterministically in cluster DNS.
- **API Server (`${{ defaults.app_name }}-server`)**: Go backend (`typetype-server-go:1.24.1`) connecting to PostgreSQL (`typetype` DB) and KubeBlocks Redis (`7.2.7` replication, Dragonfly-compatible via `DRAGONFLY_URL`).
- **Downloader (`${{ defaults.app_name }}-downloader`)**: Media download worker (`1.24.1`) using PostgreSQL (`typetype_downloader` DB) for job persistence. Defaults to `STORAGE_BACKEND=local` on a `1Gi` `ReadWriteOnce` StatefulSet PVC (`STORAGE_MIN_FREE_BYTES=104857600`, `STORAGE_MIN_FREE_PERCENT=5`). Setting `enable_s3_storage=true` switches it to a stateless Deployment backed by a private Sealos `ObjectStorageBucket` (`STORAGE_BACKEND=s3`).
- **Token Service (`${{ defaults.app_name }}-token`)**: Bun + Playwright service (`1.24.1`) running headless (`YOUTUBE_REMOTE_LOGIN_HEADLESS=true`) on port `8081` for token refresh and remote login sessions.
- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`) & Redis (`${{ defaults.app_name }}-redis`)**: Managed `postgresql-16.4.0` (with an idempotent `pg-init` Job creating `typetype` and `typetype_downloader`) and `redis-7.2.7` replication (`redis` + `redis-sentinel`).

Internal service tokens (`youtube_internal_token`, `youtube_session_key`, `plugin_secret_key`) are generated automatically with `${{ random(48) }}` and injected via environment variables.

## Common Use Cases

- **Private video viewing**: Watch YouTube, BiliBili, and NicoNico from one clean web interface without ads or tracking accounts.
- **Cross-device sync**: Connect TypeType Android, Android TV, iOS, or Apple TV apps to your self-hosted HTTPS URL to sync watch history, subscriptions, and playlists.
- **Self-hosted media downloads**: Persist downloaded artifacts locally on a `1Gi` PVC or offload them to a private Sealos S3-compatible bucket via `enable_s3_storage=true`.
- **Family or team instance**: Register an admin account first and control public registration or guest access from instance settings.

## Dependencies for TypeType Hosting

### Deployment Dependencies

- [TypeType official website](https://typetype.video/)
- [TypeType GitHub repository](https://github.com/TypeType-Video/TypeType)
- [TypeType self-hosting documentation](https://typetype-video.github.io/Docs-TypeType/)
- [TypeType Docker Compose reference](https://github.com/TypeType-Video/TypeType/blob/main/docker-compose.yml)

## Implementation Details

**Architecture Components:**

- **Web Deployment (`${{ defaults.app_name }}`)**: Single-replica nginx proxy serving static assets on port `80` and probing `GET /api/version/web`.
- **Server Deployment (`${{ defaults.app_name }}-server`)**: Single-replica Go API server on port `8080`, probing `GET /health`, preceded by `wait-for-pg`.
- **Downloader (`${{ defaults.app_name }}-downloader`)**: Single-replica `StatefulSet` with a `1Gi` `ReadWriteOnce` PVC at `/app/data` when `enable_s3_storage=false`, or a stateless `Deployment` wired to a private `ObjectStorageBucket` when `enable_s3_storage=true`; probes `GET /health` on port `18093`, preceded by `wait-for-pg-dl`.
- **Token Deployment (`${{ defaults.app_name }}-token`)**: Single-replica headless Playwright service on port `8081`, probing `GET /health`.
- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` with `1Gi` `ReadWriteOnce` storage on `openebs-backup`.
- **KubeBlocks Redis (`${{ defaults.app_name }}-redis`)**: Managed `redis-7.2.7` replication (`redis` + `redis-sentinel`), `1Gi` `ReadWriteOnce` each.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Idempotently creates `typetype` and `typetype_downloader` databases using `postgres:16.4-alpine`.
- **Service & Ingress**: Internal ClusterIP Services for all 4 workloads, plus one public HTTPS Ingress routing `/` to the web proxy with automatic TLS, `32m` body limit, and `300s` timeouts.

**Configuration:**

- **Images (multi-arch `amd64` / `arm64`)**:
  - `ghcr.io/typetype-video/typetype:1.24.1@sha256:6e68f0482a7b26126c527f7be7a6860ab73c3d7e663fe342c0e7cfcdb5ceefc0`
  - `ghcr.io/typetype-video/typetype-server-go:1.24.1@sha256:9263b8d99c5610f925c8c2c4d674aa4619e708a1aeb230e55be061552e7739c7`
  - `ghcr.io/typetype-video/typetype-downloader:1.24.1@sha256:2be7a97f8d16481f2e16e1b8103165315f097d270bab03b685e820cfdd6548dd`
  - `ghcr.io/typetype-video/typetype-token:1.24.1@sha256:5f2caa09bd597bba0fa5b9ddfe3ca46c9a169c350e4e171e5f1cfbcfc88b3b1d`
  - Helper: `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`
- **Optional Input**: `enable_s3_storage` (boolean, default `'false'`). Set to `'true'` to provision a private Sealos `ObjectStorageBucket` and store downloaded artifacts via S3 (`S3_PATH_STYLE=true`, `S3_REGION=us-east-1`).
- **Auto-generated Secrets**: `youtube_internal_token`, `youtube_session_key`, and `plugin_secret_key` (`${{ random(48) }}`). Keep them unchanged across upgrades.
- **Database & Redis Wiring**: `typetype-server` connects to PostgreSQL via `DATABASE_URL=jdbc:postgresql://$(PG_HOST):$(PG_PORT)/typetype` (with `DATABASE_USER`/`DATABASE_PASSWORD` from `${{ defaults.app_name }}-pg-conn-credential`) and to KubeBlocks Redis via `DRAGONFLY_URL=redis://default:$(REDIS_PASSWORD)@$(REDIS_HOST):$(REDIS_PORT)/0`. `typetype-downloader` persists jobs exclusively to PostgreSQL (`typetype_downloader`) because its Redis client does not pass authentication credentials.
- **Upstream Proxy FQDNs**: `TYPETYPE_SERVER_HOST`, `TYPETYPE_TOKEN_HOST`, and `TYPETYPE_DOWNLOADER_HOST` use full `<service>.${{ SEALOS_NAMESPACE }}.svc.cluster.local` names because nginx `upstream ... resolve;` skips `/etc/resolv.conf` search domains.
- **Outbound Proxy (optional)**: If your Sealos cluster cannot reach `www.youtube.com` directly, set `YOUTUBE_OUTBOUND_PROXY_URL` on both `server` and `token` deployments in Sealos Canvas.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web proxy (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | None |
| API server (`${{ defaults.app_name }}-server`) | 100m | 1 | 25Mi | 256Mi | None |
| Downloader (`${{ defaults.app_name }}-downloader`) | 50m | 500m | 12Mi | 128Mi | `1Gi` RWO PVC (local mode) or private S3 bucket |
| Token service (`${{ defaults.app_name }}-token`) | 100m | 1 | 51Mi | 512Mi | None (`ephemeral-storage: 256Mi/1Gi`) |
| Init containers & `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |
| Redis (`${{ defaults.app_name }}-redis`, `redis` + `sentinel`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce each (`openebs-backup`) |

Live validation on Sealos (2026-12-23, `enable_s3_storage=false`): `web` (`500m/128Mi`) used `22.9MiB` (`2/83` throttled, `0.06s`, `oom=0`); `downloader` tightened from `1 CPU / 256Mi` (`6.2MiB`, `0/17`) to `500m / 128Mi` (`6.2MiB`, `0/6`, `oom=0`); `token` (`1 CPU / 512Mi`) used `219.9MiB` (`23/96` cold-start throttling, `6.36s`, `oom=0`); `server` (`1 CPU / 256Mi`, distroless Go binary) booted in `789ms` with `GOMEMLIMIT=64MiB` and `305/305` routes registered.

## Why Deploy TypeType on Sealos?

- **Complete self-hosted stack**: Provisions frontend, Go server, downloader, Playwright token service, KubeBlocks PostgreSQL `16.4.0`, Redis `7.2.7`, HTTPS Ingress, and optional Object Storage together.
- **S3 or local storage choice**: Default local `1Gi` StatefulSet PVC works out of the box, while `enable_s3_storage=true` switches downloads to a private Sealos S3 bucket.
- **Lean defaults**: Tuned `128Mi` web/downloader limits and `256Mi` Go API limit keep idle cost low.
- **Automatic HTTPS**: Mobile and TV apps connect securely over managed TLS certificates immediately after deployment.
- **Built-in DNS reliability**: Preconfigured cluster FQDNs avoid nginx `resolve` `502 Bad Gateway` errors on Kubernetes.
- **Pay-as-you-go scaling**: Scale downloader CPU/memory or PVC capacity only when running heavy downloads.
- **Canvas operations**: Manage optional outbound proxy settings, logs, and storage upgrades visually in Sealos Canvas.
- **Sealos AI dialog**: Check upstream connectivity, Redis auth, or pod logs directly from the workspace assistant.

## Deployment Guide

1. Open the [TypeType template](https://sealos.io/products/app-store/typetype), click **Deploy Now**, and keep `enable_s3_storage` as `'false'` for local PVC storage (or set it to `'true'` for a private Sealos Object Storage bucket). Image pull, PostgreSQL and Redis startup, database initialization, and all four services typically complete in 2-3 minutes (allow 4-6 minutes on cold nodes while pulling the Playwright `token` image).
2. Wait until all workloads show `Running` / `1/1` in Sealos Canvas.
3. Click the **TypeType** App card (or open `https://<app-host>.<Sealos domain>`) to launch the web interface.

## First-Time Login and Admin Setup

- **Entry URL**: `https://<app-host>.<Sealos domain>/login` (click **Sign in** -> **Create account**, or call `POST /api/auth/register`).
- **Credential source**: No default username or password exists. TypeType grants admin privileges automatically to the first registered account (`s.Auth.HasAdmin(ctx)` check in `internal/api/auth.go`).
- **First-login steps**:
  1. Open `https://<app-host>.<Sealos domain>`, dismiss the release notes dialog, and click **Sign in** -> **Create account**.
  2. Register with your email, display name, and a strong password (verified via `POST /api/auth/register` returning `HTTP 200` with a JWT `accessToken`).
  3. Confirm the **Admin** entry appears in the left sidebar and open `/subscriptions`, `/playlists`, `/history`, and `/settings`.
- **Verified responses**: `GET /api/version/web`, `/api/version/server`, `/api/version/token`, `/api/version/downloader`, `/api/instance`, and `/api/services` all return `HTTP 200` (`version: 1.24.1`, services: YouTube, BiliBili, NicoNico).

## Scaling

Keep **PostgreSQL**, **Redis**, **server**, and **token** at `1` replica for personal or small-group use. Raise `token` memory (`1Gi`) if enabling multiple concurrent remote login sessions, and expand the downloader `vn-appvn-data` PVC (or switch to `enable_s3_storage=true`) for heavy offline download workflows.

## Troubleshooting

- **`502 Bad Gateway` on `/api/*`**: Confirm `TYPETYPE_SERVER_HOST`, `TYPETYPE_TOKEN_HOST`, and `TYPETYPE_DOWNLOADER_HOST` include `.${{ SEALOS_NAMESPACE }}.svc.cluster.local`. Short Kubernetes names fail under nginx `upstream ... resolve;`.
- **`Cannot reach www.youtube.com: ECONNRESET` in `token` logs**: Expected in regions with restricted outbound access to YouTube. Set `YOUTUBE_OUTBOUND_PROXY_URL` on both `server` and `token` deployments in Sealos Canvas to route YouTube requests through your proxy.
- **Downloader refuses jobs due to disk space**: Default `local` mode sets `STORAGE_MIN_FREE_BYTES=104857600` (100MiB) and `STORAGE_MIN_FREE_PERCENT=5` to fit the `1Gi` PVC. Expand the PVC or enable `enable_s3_storage=true` for larger files.
- **Database startup wait**: Verify `${{ defaults.app_name }}-pg-init` completed and created both `typetype` and `typetype_downloader` databases on PostgreSQL `16.4.0`.

### Official Support

- [TypeType GitHub Issues](https://github.com/TypeType-Video/TypeType/issues)
- [TypeType Documentation](https://typetype-video.github.io/Docs-TypeType/)

## License

TypeType is open-source software distributed under the MIT License. See [TypeType LICENSE](https://github.com/TypeType-Video/TypeType/blob/main/LICENSE) for details.
