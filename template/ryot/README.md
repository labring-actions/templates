# Deploy and Host Ryot on Sealos

Ryot is a self-hosted personal tracking platform for media, fitness, reading, games, and daily activity, with a unified dashboard and privacy-first statistics. This template deploys Ryot 10.6.0 as a single-replica Deployment backed by KubeBlocks PostgreSQL 16, with optional private Sealos object storage for browser uploads.

![Ryot website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ryot/website-screenshot.webp)

## About Hosting Ryot

The Ryot image bundles a Caddy reverse proxy, the React frontend server, and the Rust backend in one container. Caddy listens on port `8000`, routes browser traffic to the frontend on `127.0.0.1:3000`, and forwards API and integration requests to the backend on `127.0.0.1:5000`. PostgreSQL stores users, metadata, history, reviews, collections, and preferences.

The template keeps application state in KubeBlocks PostgreSQL, so the Ryot Pod can be replaced without a separate application volume. The first account created at `/auth?intent=register` receives the `ADMIN` role. New registrations remain enabled by default.

File storage is optional. Enabling `enable_s3_storage` creates a private Sealos `ObjectStorageBucket` and configures Ryot to upload images and exports through browser-generated presigned URLs. The default mode keeps relational tracking fully available and leaves S3-backed file storage disabled.

## Common Use Cases

- **Media history**: track movies, shows, books, manga, comics, podcasts, music, games, and visual novels in one library.
- **Fitness records**: log workouts, measurements, exercises, and personal progress alongside media activity.
- **Personal analytics**: review streaks, ratings, watch history, goals, calendar entries, and long-term trends.
- **Custom catalog**: create private metadata for niche titles and records that public metadata providers do not cover.
- **Private data ownership**: keep personal tracking data in a database and optional object storage that you control.

## Dependencies for Hosting Ryot

The template includes the Ryot Deployment, a KubeBlocks PostgreSQL cluster with a 1Gi volume, a ClusterIP Service, an HTTPS Ingress, a Sealos App entry, and an optional private object storage bucket.

### Deployment Dependencies

- [Ryot website](https://ryot.io/) - product overview, feature tour, and live demo
- [Ryot documentation](https://docs.ryot.io/) - configuration, integrations, imports, and administration
- [Ryot deployment guide](https://docs.ryot.io/deployment.html) - official container, database, and backup guidance
- [Ryot file storage guide](https://docs.ryot.io/guides/file-storage.html) - S3-compatible uploads, CORS, and provider examples
- [Ryot GitHub repository](https://github.com/IgnisDa/ryot) - source code, issues, and release history
- [Ryot releases](https://github.com/IgnisDa/ryot/releases) - version notes and upgrade history
- [Official Helm values](https://github.com/IgnisDa/ryot/blob/v10.6.0/ci/helm/ryot/values.yaml) - upstream PostgreSQL, service, probe, and resource layout

## Implementation Details

**Architecture Components:**

- **Ryot Deployment**: one replica running `ghcr.io/ignisda/ryot:v10.6.0` as UID and GID `1001`.
- **Application container**: starts Caddy on port `8000`, the Node frontend on `127.0.0.1:3000`, and the Rust backend on `127.0.0.1:5000`.
- **Database wait init container**: runs `pg_isready`-equivalent `SELECT 1` checks with the generated credentials before the application starts.
- **KubeBlocks PostgreSQL Cluster**: PostgreSQL `16.4.0`, one replica, a 1Gi data volume, and the default `postgres` database.
- **Database credentials**: the Deployment reads host, port, username, and password from `ryot-<suffix>-pg-conn-credential`.
- **Optional private ObjectStorageBucket**: stores uploaded images and exports when `enable_s3_storage` is enabled.
- **Object storage credentials**: the Deployment reads the endpoint, bucket name, access key, and secret key from Sealos-managed Secrets.
- **Storage mode ConfigMap**: records the disabled S3 mode when object storage is off and supplies an empty S3 URL to the application.
- **Service and Ingress**: a ClusterIP Service exposes port `80`; the HTTPS Ingress routes the generated Sealos hostname to the container.
- **App entry**: a Sealos desktop shortcut opens the public HTTPS URL.
- **Health probes**: startup, readiness, and liveness probes request `/health`, which waits for the frontend and backend paths.

**Configuration:**

- **Image**: `ghcr.io/ignisda/ryot:v10.6.0`
- **First administrator**: the first account registered on the instance receives the `ADMIN` role.
- **Registration**: `USERS_ALLOW_REGISTRATION=true` lets additional personal accounts register.
- **Database URL**: `DATABASE_URL` combines the KubeBlocks credentials and connects to the `postgres` database.
- **Public URL**: `FRONTEND_URL` uses the generated Sealos HTTPS hostname.
- **Admin access token**: `SERVER_ADMIN_ACCESS_TOKEN` receives a random 64-character value.
- **Timezone**: `TZ=Asia/Shanghai`; change the value in the Deployment when another timezone is required.
- **Telemetry**: `DISABLE_TELEMETRY=true` disables Ryot application telemetry.
- **Proxy trust**: `CADDY_TRUSTED_PROXIES=private_ranges` accepts client information forwarded by the Sealos ingress.
- **Runtime security**: the container runs as non-root with all capabilities dropped except `NET_BIND_SERVICE`, which the upstream Caddy binary requires during execution.
- **Optional S3 input**: `enable_s3_storage` is a boolean and defaults to `'false'`.
- **S3 environment**: the enabled branch sets `FILE_STORAGE_S3_URL`, `FILE_STORAGE_S3_BUCKET_NAME`, `FILE_STORAGE_S3_REGION`, `FILE_STORAGE_S3_ACCESS_KEY_ID`, and `FILE_STORAGE_S3_SECRET_ACCESS_KEY`.
- **Ports**: the container exposes `8000`; the Service exposes `80`; HTTPS terminates at the Sealos Ingress.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ryot Deployment | 100m | 1 | 51Mi | 512Mi | None |
| PostgreSQL wait init | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi |

Live validation covered first-user registration, administrator role confirmation, custom media creation, completed watch history, a Pod replacement, private S3 browser upload with a presigned PUT, image rendering through a presigned GET, anonymous access rejection, and another Pod replacement with the stored image intact. The stable application Pod used about `8-20m` CPU and `203-210Mi` memory with zero restarts. A clean deployment from the final template completed the PostgreSQL wait init in 42 seconds and reached Pod Ready in 106 seconds.

## Why Deploy Ryot on Sealos?

- **One-click deployment**: create the application, managed PostgreSQL cluster, Service, Ingress, App entry, and optional bucket together.
- **Managed HTTPS**: receive a public TLS hostname without configuring certificates or a reverse proxy.
- **Persistent database storage**: keep users, history, metadata, preferences, and reviews across Pod replacements.
- **Private object storage**: add Sealos S3 storage for uploads while keeping anonymous object access blocked.
- **Kubernetes operations**: inspect logs, Pod status, database health, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Resource control**: adjust application and database CPU, memory, and storage from the resource cards as the library grows.
- **Pay-as-you-go infrastructure**: allocate compute and storage for a private personal tracker.

## Deployment Guide

1. Open the [Ryot template](https://sealos.io/products/app-store/ryot) and click **Deploy Now**.
2. Keep `enable_s3_storage` disabled for relational tracking, or enable it to create a private bucket for uploads and exports.
3. Keep the generated application name and hostname, then start the deployment.
4. Wait for the application and PostgreSQL cluster to become Ready, typically in 2-3 minutes.
5. Open the public URL. Ryot redirects to `/auth`.
6. Click **Create a new account**, enter a username and matching passwords, and register the first account.
7. Sign in with the new credentials. The first account has the `ADMIN` role.
8. Open **Media**, add an item, and record its progress or completed history.

## Login and Access

The authentication page is available at `/auth`. The first registered account becomes the administrator, and later accounts receive regular user access. Use **Settings** to update preferences and manage users from the administrator sections.

The template generates `SERVER_ADMIN_ACCESS_TOKEN` automatically. This token supports Ryot administrative API operations and stays available through the Deployment environment without appearing in the UI.

After deployment, open the public hostname and sign in with the account created during the first registration. Sessions and application data remain in PostgreSQL and survive Pod replacement.

## Optional S3 File Storage

Set `enable_s3_storage=true` during deployment to create a private Sealos bucket. The template injects the external S3 endpoint, bucket name, region `us-east-1`, access key, and secret key into the Ryot container. Ryot then requests a presigned PUT URL from the backend and uploads files directly from the browser.

The enabled path is suitable for custom cover images, exercise assets, and export jobs. Live validation uploaded a PNG through the browser against the private bucket, rendered it through a two-minute presigned GET URL, and confirmed anonymous access returns HTTP `403`.

## Scaling

The template pins Ryot to one replica and keeps the official single-instance topology. Scale vertically by increasing CPU and memory on the Ryot Deployment and PostgreSQL Cluster from their resource cards. Increase PostgreSQL storage through the KubeBlocks volume when the library grows.

Horizontal application scaling requires changing the replica annotations and the Deployment replica count, then validating connection pooling, sessions, and shared S3 access. The upstream Helm chart recommends one replica for ordinary personal use. Increase the Ryot memory limit when several users browse large libraries at the same time or when migration and background jobs run.

## Troubleshooting

### Caddy exits with `Operation not permitted`

The upstream Caddy binary carries a file capability and requires `NET_BIND_SERVICE` to remain in the container capability bounding set. Keep `capabilities.drop: [ALL]` with `capabilities.add: [NET_BIND_SERVICE]`. Keep the official `/usr/local/bin/run-container.sh` entrypoint intact.

### The Pod remains in `Init:0/1`

The `wait-for-postgres` init container checks the generated connection Secret for up to 300 seconds. Inspect its logs, confirm the PostgreSQL cluster status is `Running`, and verify the PostgreSQL Pod is Ready. If the init container exhausts its retries, wait for the next rollout after the database endpoint accepts connections. Persistent failures usually point to a missing or stale `*-pg-conn-credential` Secret.

### `/health` returns HTTP 500 after startup

`/health` checks both the frontend and backend. During first boot, PostgreSQL migrations can keep the backend unavailable for tens of seconds. Inspect the container logs for migration progress, then retry after the startup probe succeeds.

### The login page requests an existing session

Open `/auth?intent=register` directly and create the first account. Keep `USERS_ALLOW_REGISTRATION=true` while initial accounts are needed. Sign in at `/auth` after registration completes.

### Image uploads fail after enabling S3

Confirm the bucket exists, the Deployment includes the `FILE_STORAGE_S3_*` environment variables, and the browser can reach the external object storage endpoint. A presigned upload requires a CORS policy that allows `PUT` and the `content-type` header from the Ryot hostname.

### Public metadata search returns no results

External metadata providers require their own API credentials. Add the provider variables documented in the [Ryot configuration reference](https://docs.ryot.io/configuration.html), or use **Create custom metadata** to manage titles without a provider.

### Getting Help

- [Ryot documentation](https://docs.ryot.io/)
- [Ryot GitHub issues](https://github.com/IgnisDa/ryot/issues)
- [Ryot Discord](https://discord.gg/D9XTg2a7R8)

## License

This Sealos template is provided for use with Sealos Cloud. Ryot is licensed under GPL-3.0; see the [Ryot repository](https://github.com/IgnisDa/ryot/blob/main/LICENSE) for the complete license text.
