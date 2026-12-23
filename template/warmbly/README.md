# Deploy and Host Warmbly on Sealos

Warmbly is an open-source, self-hosted cold outreach and email warmup platform combining mailbox warmup, multi-channel campaign sequences, a unified inbox, hosted forms, open/click tracking, and realtime WebSocket updates. This Sealos template deploys Warmbly `v0.9.37` (API backend, consumer, worker, tracking service, forms service, Elixir realtime server, web dashboard, and admin panel) backed by NATS JetStream `2.10`, KubeBlocks PostgreSQL `16.4.0`, KubeBlocks Redis `7.2.7`, and a private Sealos `ObjectStorageBucket`.

![Warmbly official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/warmbly/website-screenshot.webp)

## About Hosting Warmbly

Warmbly separates its control plane from background event consumption and mail execution so every mailbox credential stays encrypted inside your own cluster.

This template follows upstream `deploy/docker-compose.coolify.yml`:

- **Web Dashboard (`${{ defaults.app_name }}`) & Admin Panel (`${{ defaults.app_name }}-admin`)**: Static SPAs served by nginx on port `80` with runtime `/config.js` injection wired to your Sealos HTTPS subdomains.
- **API Backend (`${{ defaults.app_name }}-backend`)**: Go API (`v0.9.37`) on port `8080`, running schema migrations on boot (`DB_MIGRATIONS_ON_START=true`) and issuing a single-use owner setup link when the `users` table is empty.
- **Consumer (`${{ defaults.app_name }}-consumer`) & Worker (`${{ defaults.app_name }}-worker`)**: Background JetStream consumer and send/sync executor (`StatefulSet` with a `1Gi` `ReadWriteOnce` PVC at `/data/state` for persistent worker identity).
- **Tracking (`${{ defaults.app_name }}-tracking`), Forms (`${{ defaults.app_name }}-forms`), & Realtime (`${{ defaults.app_name }}-realtime`)**: Rust open/click tracker (`3000`), Go hosted forms service (`8090`), and Elixir Phoenix WebSocket fanout (`4000`).
- **NATS JetStream (`${{ defaults.app_name }}-nats`), PostgreSQL (`${{ defaults.app_name }}-pg`), Redis (`${{ defaults.app_name }}-redis`), & Private S3 Bucket (`${{ defaults.app_name }}`)**: Stateful infrastructure for events, relational storage, caching, and shared blob storage across `backend`, `consumer`, and `worker`.

Warmbly's `brokered` blob client refuses `BLOB_PROVIDER=filesystem`, and multi-pod Kubernetes workloads cannot share a single `ReadWriteOnce` PVC across `backend`, `consumer`, and `worker`, so this template provisions a private Sealos `ObjectStorageBucket` (`BLOB_PROVIDER=s3`) unconditionally.

## Common Use Cases

- **Self-hosted cold email campaigns**: Connect SMTP/IMAP, Gmail, or Microsoft mailboxes to run automated sequences with warmup pools and a unified reply inbox.
- **Private tracking & hosted forms**: Serve open/click pixels and lead capture forms from dedicated HTTPS subdomains under your control.
- **Multi-user outreach workspaces**: Manage workspaces, team invitations, and instance settings from the dedicated admin panel.
- **No-cloud baseline**: Runs with `MAIL_TRANSPORT=log`, `BILLING_PROVIDER=none`, `CAPTCHA_PROVIDER=none`, and `TASKS_PROVIDER=local` so zero external cloud accounts are required to boot.

## Dependencies for Warmbly Hosting

### Deployment Dependencies

- [Warmbly official website](https://warmbly.com/)
- [Warmbly GitHub repository](https://github.com/warmbly/warmbly)
- [Warmbly documentation](https://docs.warmbly.com/)
- [Warmbly Coolify Compose reference](https://github.com/warmbly/warmbly/blob/main/deploy/docker-compose.coolify.yml)

## Implementation Details

**Architecture Components:**

- **Backend Deployment (`${{ defaults.app_name }}-backend`)**: Port `8080`, probing `GET /health`, preceded by `wait-for-pg`.
- **Consumer Deployment (`${{ defaults.app_name }}-consumer`)**: Event consumer wired to NATS, PostgreSQL, Redis, and S3, preceded by `wait-for-backend`.
- **Worker StatefulSet (`${{ defaults.app_name }}-worker`)**: Mail send/sync worker with `1Gi` `ReadWriteOnce` `/data/state` PVC, preceded by `wait-for-backend`.
- **Tracking Deployment (`${{ defaults.app_name }}-tracking`)**: Rust tracking service on port `3000`, probing `GET /health`, preceded by `wait-for-backend`.
- **Forms Deployment (`${{ defaults.app_name }}-forms`)**: Hosted forms server on port `8090`, probing `GET /health`, preceded by `wait-for-backend`.
- **Realtime Deployment (`${{ defaults.app_name }}-realtime`)**: Elixir Phoenix WebSocket server on port `4000`, probing `GET /health`, preceded by `wait-for-backend`.
- **Web (`${{ defaults.app_name }}`) & Admin (`${{ defaults.app_name }}-admin`) Deployments**: Static nginx SPAs on port `80`, probing `GET /config.js`.
- **NATS StatefulSet (`${{ defaults.app_name }}-nats`)**: `nats:2.10-alpine` with JetStream (`-js -sd /data -m 8222`), `1Gi` `ReadWriteOnce` PVC, probing `GET /healthz`.
- **KubeBlocks PostgreSQL (`${{ defaults.app_name }}-pg`) & Redis (`${{ defaults.app_name }}-redis`)**: Managed `postgresql-16.4.0` (`1Gi` RWO, `pg-init` Job creating `warmbly` DB) and `redis-7.2.7` replication (`redis` + `redis-sentinel`, `1Gi` RWO each).
- **Private Object Storage (`${{ defaults.app_name }}`)**: `ObjectStorageBucket` (`policy: private`) wired with `BLOB_PROVIDER=s3` and `AWS_ENDPOINT_URL_S3` (`UsePathStyle=true` enabled automatically).
- **Six HTTPS Ingresses**: `<host>` (web), `<host>-api` (backend), `<host>-ws` (realtime, `3600s` timeouts), `<host>-admin` (admin), `<host>-t` (tracking), and `<host>-forms` (forms), all with automatic TLS.

**Configuration:**

- **Images (multi-arch `amd64` / `arm64`)**: `ghcr.io/warmbly/warmbly/{backend,consumer,worker,tracking,forms,realtime,web,admin}:v0.9.37` (pinned by SHA256 digest), `docker.io/library/nats:2.10-alpine@sha256:b83efabe3e7def1e0a4a31ec6e078999bb17c80363f881df35edc70fcb6bb927`, and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`.
- **Required Inputs**:
  - `kms_local_master_key`: Valid base64-encoded 32-byte key (`openssl rand -base64 32`).
  - `credentials_encryption_key`: Valid 64-character hex key (`openssl rand -hex 32`).
  - Back up both keys immediately; losing either makes stored mailbox credentials unrecoverable.
- **Auto-generated Defaults**: `auth_secret` (`${{ random(48) }}`), `secret_key_base` (`${{ random(64) }}`), `internal_api_token` (`${{ random(48) }}`), and `node_broker_token` (`${{ random(48) }}`).
- **Database & Redis Wiring**: `PRIMARY_DB` / `DATABASE_URL` read `${{ defaults.app_name }}-pg-conn-credential`; `REDIS` / `REDIS_URL` read `${{ defaults.app_name }}-redis-redis-account-default`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web & Admin (`web`, `admin`) | 50m | 500m | 12Mi | 128Mi | None |
| Backend (`${{ defaults.app_name }}-backend`) | 100m | 1 | 25Mi | 256Mi | None |
| Consumer & Worker (`consumer`, `worker`) | 50m | 500m | 12Mi | 128Mi | `1Gi` RWO PVC (`worker` `/data/state`) |
| Tracking & Forms (`tracking`, `forms`) | 50m | 500m | 12Mi | 128Mi | None |
| Realtime (`${{ defaults.app_name }}-realtime`) | 100m | 1 | 25Mi | 256Mi | None |
| NATS (`${{ defaults.app_name }}-nats`) | 50m | 500m | 12Mi | 128Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |
| Init containers & `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |
| Redis (`${{ defaults.app_name }}-redis`, `redis` + `sentinel`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce each (`openebs-backup`) |

Live validation on Sealos (2026-12-23, `warmbly-wvcuxnqe`): all 9 workloads reached `1/1` in `1m55s` with `0` OOM kills and all 6 HTTPS endpoints returning `HTTP 200` (`web /config.js`, `admin /config.js`, `api /health`, `ws /health`, `t /health`, `forms /health`). Measured cgroup v2 usage: `web` `14.2MiB` (`2/27`, `0.09s`), `admin` `13.9MiB` (`1/15`, `0.01s`), `backend` `60.8MiB` (`2/325`, `0.03s`), `consumer` `39.1MiB` (`7/48`, `0.56s`), `worker` `16.2MiB` (`0/13`), `tracking` `2.6MiB` (`0/12`), `forms` `16.1MiB` (`1/15`, `0.03s`), `realtime` `137.6MiB` (`18/65`, `0.45s`), and `nats` `6.8MiB` (`0/172`). Note that `GEODB_PATH=/data/blobs/geo/GeoLite2-City.mmdb` is required on both `backend` and `consumer` at boot even when no GeoLite2 database file is mounted.

## Why Deploy Warmbly on Sealos?

- **Complete self-hosted architecture**: Provisions all 8 application services, NATS JetStream, KubeBlocks PostgreSQL `16.4.0`, Redis `7.2.7`, private Object Storage, and 6 TLS Ingresses in one click.
- **Native multi-pod S3 storage**: Shared private Sealos `ObjectStorageBucket` avoids `ReadWriteOnce` mount conflicts between `backend`, `consumer`, and `worker`.
- **Automatic HTTPS routing**: Web, API, WebSocket (`3600s` timeouts), admin, tracking, and hosted forms receive separate managed TLS certificates automatically.
- **Lean production defaults**: `APP_ENV=prod` with strict generated secrets and compact `128Mi`/`256Mi` service limits keep baseline cost low.
- **Zero external SaaS required**: Boots with local task polling, log mail transport, and disabled billing/captcha until you configure SMTP or OAuth.
- **Pay-as-you-go scaling**: Scale `worker` replicas or raise `backend`/`realtime` resources only as sending volume grows.
- **Canvas operations**: Manage SMTP, OAuth (`BOX_GOOGLE_*`, `BOX_OUTLOOK_*`), and logs cleanly in Sealos Canvas.
- **Sealos AI dialog**: Inspect migrations, setup links, NATS streams, and S3 connectivity directly from the workspace assistant.

## Deployment Guide

1. Open the [Warmbly template](https://sealos.io/products/app-store/warmbly), click **Deploy Now**, and paste freshly generated values for `kms_local_master_key` (`openssl rand -base64 32`) and `credentials_encryption_key` (`openssl rand -hex 32`). Image pull, PostgreSQL/Redis/NATS startup, database migrations, and all eight services typically complete in 2-3 minutes (allow 4-6 minutes on cold nodes).
2. Store backups of both encryption keys in a password manager.
3. Click the **Warmbly** App card (or open `https://<app-host>.<Sealos domain>`) to reach the dashboard.

## First-Time Login and Owner Setup

- **Entry URL**: `https://<app-host>.<Sealos domain>/setup` (dashboard) and `https://<app-host>-admin.<Sealos domain>/auth/login` (admin panel).
- **Credential source**: No default username or password exists. With `DISABLE_REGISTRATION=invite_only` and `MAIL_TRANSPORT=log`, open a terminal on `${{ defaults.app_name }}-backend` in Sealos Canvas and run `warmblyctl setup-link` (`/usr/local/bin/warmblyctl`) to print a single-use 24-hour owner claim URL (`https://<app-host>.<Sealos domain>/setup?token=...`).
- **First-login steps**:
  1. Run `warmblyctl setup-link` inside `${{ defaults.app_name }}-backend`.
  2. Open the printed `https://<app-host>.<Sealos domain>/setup?token=...` link to create the owner/platform-admin account (**Claim this instance**).
  3. Complete the 3-step onboarding wizard (name, workspace name, profile questions) to land on `/app/emails` (`SELF-HOSTED`, `v0.9.37`).
  4. Sign in to the admin panel at `https://<app-host>-admin.<Sealos domain>/auth/login` with the same owner credentials to configure SMTP, OAuth mailboxes, or instance settings.
- **Verified responses**: `GET /config.js` (`web`, `admin`) and `GET /health` (`api`, `ws`, `t`, `forms`) all return `HTTP 200`; `backend` applies all PostgreSQL `16.4.0` migrations on boot and connects to Redis `7.2.7` and NATS `2.10` cleanly.

## Scaling

Keep **PostgreSQL**, **Redis**, **NATS**, and **backend** at `1` replica for simple deployments. Scale **worker** replicas up when connecting high mailbox volumes, and raise **backend** or **realtime** memory (`512Mi`) if WebSocket concurrency increases. Expand the PostgreSQL or NATS `1Gi` PVCs in Sealos storage management as message history grows.

## Troubleshooting

### `backend` exits on boot mentioning `KMS_LOCAL_MASTER_KEY`

Ensure `kms_local_master_key` is a valid base64 string decoding to exactly `32` bytes (generated with `openssl rand -base64 32`). Arbitrary alphanumeric strings fail strict key-length validation in `internal/infrastructure/kms/local.go`.

### Verification emails do not arrive during initial testing

By default `MAIL_TRANSPORT=log`, so login codes and setup links are printed directly to the `${{ defaults.app_name }}-backend` pod logs in Sealos Canvas. Set `MAIL_TRANSPORT=smtp` with your `SMTP_*` variables before inviting external users.

### Official Support

- [Warmbly GitHub Issues](https://github.com/warmbly/warmbly/issues)
- [Warmbly Documentation](https://docs.warmbly.com/)

## License

Warmbly is open-source software distributed under the Apache License 2.0. See [Warmbly LICENSE](https://github.com/warmbly/warmbly/blob/main/LICENSE) for details.
