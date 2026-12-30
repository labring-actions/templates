# Deploy and Host CrawlSEO on Sealos

CrawlSEO is an open-source, self-hosted SEO and AI visibility monitoring platform combining Google Search Console data, AI Overviews and AI Mode clicks, a technical site crawler (structured data, social tags, `llms.txt`), Core Web Vitals, and a read-only MCP server. This Sealos template deploys CrawlSEO `0.4.0` as separate web and worker Deployments backed by a managed KubeBlocks PostgreSQL `16.4.0` database.

![CrawlSEO official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crawlseo/website-screenshot.webp)

## About Hosting CrawlSEO

CrawlSEO uses Next.js, Prisma migrations, NextAuth.js v5 (Google OAuth), and a PostgreSQL-backed job queue so you own all Search Console data, keywords, and crawl histories without relying on an external SaaS intermediary.

This template follows upstream `docker-compose.yml`:

- **Web Deployment (`${{ defaults.app_name }}`)**: Runs `prisma migrate deploy` via `node node_modules/prisma/build/index.js` and starts `node server.js` on port `3000` with `WORKER_MODE=off`, `AUTH_TRUST_HOST=true`, and `NEXTAUTH_URL` wired to your public HTTPS domain.
- **Worker Deployment (`${{ defaults.app_name }}-worker`)**: Starts the same image with `node worker.cjs` (`WORKER_MODE=worker`) after a `wait-for-migrations` init container confirms `_prisma_migrations` exists.
- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` database with an idempotent `pg-init` Job creating the `crawlseo` database.

Because CrawlSEO validates `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` at boot, both are exposed as required template inputs. `NEXTAUTH_SECRET` is generated automatically via `${{ random(64) }}` to sign sessions and encrypt stored API tokens.

## Common Use Cases

- **Google Search Console analytics**: Track clicks, impressions, queries, CTR, and position trends alongside AI visibility checks.
- **Technical site audits**: Crawl pages for broken links, structured data, Open Graph tags, and `llms.txt` compliance via the dedicated background worker.
- **Core Web Vitals and alerts**: Schedule periodic vitals checks, Bing/DataForSEO syncs, and webhook or SMTP alerts.
- **MCP integration**: Connect Claude Code, Cursor, or other MCP clients over `/mcp` using read-only access keys generated inside the dashboard.

## Dependencies for CrawlSEO Hosting

### Deployment Dependencies

- [CrawlSEO official website](https://crawlseo.cloud/)
- [CrawlSEO GitHub repository](https://github.com/crawlseo/crawlseo)
- [CrawlSEO Docker Compose reference](https://github.com/crawlseo/crawlseo/blob/v0.4.0/docker-compose.yml)
- [Google Cloud Console OAuth credentials](https://console.cloud.google.com/)

## Implementation Details

**Architecture Components:**

- **App Deployment (`${{ defaults.app_name }}`)**: Single-replica CrawlSEO `0.4.0` web server on port `3000`, probing `GET /api/health`, preceded by `wait-for-pg`.
- **Worker Deployment (`${{ defaults.app_name }}-worker`)**: Single-replica background job runner executing `node worker.cjs` (`WORKER_MODE=worker`), preceded by `wait-for-migrations`.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with KubeBlocks-managed pod RBAC and `1Gi` `ReadWriteOnce` storage on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to idempotently create the `crawlseo` database.
- **Service and Ingress (`${{ defaults.app_name }}`)**: `ClusterIP` port `80` -> `3000`, HTTPS Ingress with automatic TLS, `32m` body limit, and `300s` timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/crawlseo/crawlseo:0.4.0@sha256:85ac3ba4eff5deeeb9df8eb0cd09353926ff29dfbafe0b2f8dd17e2d36ea42af` (`amd64` and `arm64`, ~145 MB compressed) and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Required Inputs**: `google_client_id` and `google_client_secret` (Google OAuth 2.0 credentials with scopes `openid`, `email`, `profile`, `https://www.googleapis.com/auth/webmasters.readonly`).
- **Auto-generated Secret**: `nextauth_secret` (`${{ random(64) }}`) signs sessions and encrypts stored tokens. Keep it stable across upgrades.
- **Database Wiring**: `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`, composing `DATABASE_URL=postgresql://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/crawlseo`.
- **Health Probes**: `app` probes `GET /api/health` (`{"status":"ok",...}` after checking `SELECT 1` against PostgreSQL).
- **Persistence**: PostgreSQL `data` (`1Gi` `ReadWriteOnce`, 24 tables after Prisma migrations).

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| CrawlSEO app (`${{ defaults.app_name }}`) | 100m | 1 | 25Mi | 256Mi | None |
| CrawlSEO worker (`${{ defaults.app_name }}-worker`) | 50m | 500m | 12Mi | 128Mi | None |
| Init containers (`wait-for-pg`, `wait-for-migrations`) | 50m | 500m | 12Mi | 128Mi | None |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23): initial `1 CPU / 512Mi` (`app`) used `77.8MiB` memory with `35/100` cold-start CFS throttling; `500m / 256Mi` (`worker`) used `26.1MiB` with `8/25` throttling. After tightening to `1 CPU / 256Mi` (`app`) and `500m / 128Mi` (`worker`), `app` stabilized at `61.0MiB` (`36/111` cold-start throttling, `3.27s`, `oom=0`, `+2` periods / `+0.33s` across the next 54 periods) and `worker` stabilized at `21.0MiB` (`4/54` throttling, `0.20s`, `oom=0`) with `GET /api/health` returning `200` and zero pod restarts.

## Why Deploy CrawlSEO on Sealos?

- **One-click app + worker stack**: Provision the web server, dedicated crawl worker, KubeBlocks PostgreSQL `16.4.0`, init Job, HTTPS Ingress, and App card together.
- **Minimal footprint**: Tight `256Mi` app and `128Mi` worker limits keep idle cost ultra-low while isolating crawl jobs from the UI.
- **Full data ownership**: Keywords, crawl reports, and encrypted Google tokens live exclusively in your PostgreSQL database.
- **Automatic HTTPS**: Matches Google OAuth's HTTPS redirect URI requirements immediately with managed TLS certificates.
- **Pay-as-you-go scaling**: Raise worker CPU or memory only when crawling large sites.
- **Kubernetes visibility**: Inspect Prisma migrations, worker logs, and database health in an isolated namespace.
- **Canvas operations**: Add optional Bing, DataForSEO, PageSpeed, or SMTP environment variables directly in Sealos Canvas.
- **Sealos AI dialog**: Diagnose OAuth callback URLs, worker throughput, or DB connectivity from the built-in assistant.

## Deployment Guide

1. Open the [CrawlSEO template](https://sealos.io/products/app-store/crawlseo), click **Deploy Now**, and enter `google_client_id` and `google_client_secret` (create the OAuth 2.0 Client ID in [Google Cloud Console](https://console.cloud.google.com/) with the Google Search Console API enabled). Image pull, PostgreSQL startup, Prisma migrations, and worker launch typically complete in 2-3 minutes.
2. Copy your generated public domain from Sealos Canvas and add `https://<app-host>.<Sealos domain>/api/auth/callback/google` as an **Authorized redirect URI** on your Google OAuth client.
3. Open the **CrawlSEO** App card and verify the `/login` page renders cleanly.

## First-Time Login and OAuth Setup

- **Entry URL**: `https://<app-host>.<Sealos domain>` (redirects `HTTP 307` to `/login`).
- **Credential source**: Google OAuth 2.0 only (no local username/password or default credentials). `google_client_id` and `google_client_secret` are supplied at deployment; authorized redirect URI is `https://<app-host>.<Sealos domain>/api/auth/callback/google`.
- **First-login steps**:
  1. Ensure `https://<app-host>.<Sealos domain>/api/auth/callback/google` is registered in Google Cloud Console (confirmed via `GET /api/auth/providers`).
  2. Open `https://<app-host>.<Sealos domain>/login` and click **Continue with Google**.
  3. Approve the read-only Search Console scope to access your dashboard and add sites.
- **Expected unauthenticated responses**: `GET /` returns `HTTP 307` to `/login`; `GET /api/health` returns `HTTP 200 {"status":"ok",...}`; `GET /api/auth/providers` returns `HTTP 200`; `GET /api/sites` returns `HTTP 401`; missing paths return `HTTP 404`. Note that live verification used placeholder OAuth credentials to validate boot, migrations, `/login` rendering, and auth guards without linking a personal Google account.

## Scaling

Keep **PostgreSQL** and **app** at `1` replica for simple deployments; raise `worker` memory (`256Mi`-`512Mi`) or CPU when running large multi-thousand-page crawls concurrently. Expand the PostgreSQL `data` PVC in Sealos storage management if crawl history exceeds `1Gi`.

## Troubleshooting

### Container exits with `Missing Google OAuth credentials`

- **Symptom**: Pod crashes on boot with `Error: Missing Google OAuth credentials`.
- **Fix**: Verify both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are non-empty on both the `crawlseo` and `crawlseo-worker` Deployments in Sealos Canvas.

### Google OAuth returns `redirect_uri_mismatch`

- **Symptom**: Clicking **Continue with Google** fails at Google's consent screen.
- **Fix**: Check `GET https://<app-host>.<Sealos domain>/api/auth/providers` and register the exact returned `callbackUrl` (`https://<app-host>.<Sealos domain>/api/auth/callback/google`) in Google Cloud Console.

### Official Support

- [CrawlSEO GitHub Issues](https://github.com/crawlseo/crawlseo/issues)
- [CrawlSEO README](https://github.com/crawlseo/crawlseo/blob/v0.4.0/README.md)

## License

CrawlSEO is distributed under the [MIT License](https://github.com/crawlseo/crawlseo/blob/v0.4.0/LICENSE).
