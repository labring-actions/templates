# Deploy and Host Omnibus on Sealos

Omnibus is a self-hosted comic and manga manager that combines library organization, request automation, metadata sync, OPDS access, and a native web reader. This Sealos template runs the official Omnibus 1.4.11 web and Rust engine images with Redis, persistent library storage, generated HTTPS access, SQLite by default, and an optional KubeBlocks PostgreSQL 16.4 cluster for large libraries.

![Omnibus project page and feature overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/omnibus/website-screenshot.webp)

The screenshot uses the official GitHub project page because Omnibus does not publish a separate product website.

## About Hosting Omnibus

Omnibus pairs a Next.js web application with a Rust engine. The web container serves the dashboard, library, requests, reading lists, calendar, administration pages, OPDS catalog, and reader. The engine handles library scans, archive conversion, metadata jobs, downloads, and search. Redis carries the BullMQ background queue.

This template creates one Omnibus StatefulSet with the web and engine containers, two 1Gi ReadWriteOnce volumes for `/config` and `/data`, a KubeBlocks Redis 7.2.7 Cluster with Redis and Sentinel components, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The default `enable_postgres=false` branch stores the database in `/config/omnibus.db`. The `enable_postgres=true` branch adds a KubeBlocks PostgreSQL 16.4 Cluster, a `pg-init` Job that creates the `omnibus` database, and a `wait-for-postgres` init container.

The same image supports both database providers. Its entrypoint rewrites the Prisma datasource when `DATABASE_URL` starts with `postgresql://`, regenerates the client, applies the schema, and starts the web server. The `db-init` init container performs the same provider preparation before the main containers start. A fresh instance redirects the first visitor to `/setup`, where that visitor creates the administrator account.

## Common Use Cases

- **Personal comic library**: organize CBZ, CBR, CB7, ZIP, RAR, and EPUB files into a searchable library with covers, metadata, reading progress, and bookmarks.
- **Household or club server**: create multiple users, grant access per library, follow series, share reading lists, and track who has read which issue.
- **Request automation**: connect Prowlarr, qBittorrent, Transmission, Deluge, SABnzbd, or GetComics to request missing issues and monitor future releases.
- **Large archive management**: switch to PostgreSQL when the library outgrows the zero-configuration SQLite deployment.
- **External reader access**: expose the OPDS and Komga-compatible catalogs to Panels, KOReader, Paperback, or another reading application.

## Dependencies for Omnibus Hosting

The template supplies the Omnibus StatefulSet, Redis Cluster, database preparation, Service, HTTPS Ingress, App entry, and the optional PostgreSQL Cluster. You provide a Sealos namespace with enough quota for one Omnibus Pod, one Redis Pod, one Redis Sentinel Pod, and the selected database topology.

The web and engine containers share the same `/config` and `/data` volumes because both open the SQLite database and resolve comic paths. Keep `/config` on block storage. The template uses persistent volume claims for both paths, so the SQLite database and library files survive Pod replacement.

ComicVine provides the default metadata source for covers, synopses, creators, and issue lists. Omnibus uses your own free ComicVine API key. Metron is an optional second metadata provider. Prowlarr and download clients are optional; the library and reader work without them.

### Deployment Dependencies

- [Omnibus GitHub repository](https://github.com/hankscafe/omnibus) - Source code, documentation, issues, and release notes
- [Omnibus v1.4.11 release](https://github.com/hankscafe/omnibus/releases/tag/v1.4.11) - Release used by this template
- [Official Docker Compose file](https://github.com/hankscafe/omnibus/blob/v1.4.11/docker-compose.yml) - SQLite topology with web, engine, and Redis
- [Official PostgreSQL Compose file](https://github.com/hankscafe/omnibus/blob/v1.4.11/docker-compose.postgres.yml) - PostgreSQL scale topology
- [Omnibus upgrade and database guide](https://github.com/hankscafe/omnibus/blob/v1.4.11/UPGRADING.md) - SQLite and PostgreSQL selection, backup, and restore
- [Omnibus web image](https://github.com/hankscafe/omnibus/pkgs/container/omnibus) - Published GHCR image used by this template
- [Omnibus engine image](https://github.com/hankscafe/omnibus/pkgs/container/omnibus-engine) - Published Rust engine image used by this template
- [ComicVine API key](https://comicvine.gamespot.com/api/) - Free metadata API key for covers and issue data
- [Metron](https://metron.cloud/) - Optional metadata provider and release calendar source
- [Sealos documentation](https://sealos.io/docs) - Sealos platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Omnibus StatefulSet**: one replica with two containers that share the network namespace, `/config`, and `/data`.
- **Omnibus web container**: runs the Next.js server on port `3000`; serves `/setup`, `/login`, `/library`, `/reader`, `/requests`, `/reading-lists`, `/calendar`, `/admin`, OPDS, and the REST API.
- **Omnibus engine container**: runs the Rust engine on port `8000`; handles scans, conversions, metadata jobs, downloads, search, and backups; reachable only inside the Pod at `http://127.0.0.1:8000`.
- **`db-init` init container**: selects the Prisma provider from `DATABASE_URL`, regenerates the client for PostgreSQL when needed, and applies the schema before the main containers start.
- **`wait-for-postgres` init container**: runs only when `enable_postgres=true` and waits until the `omnibus` database accepts `SELECT 1`.
- **Redis Cluster**: a KubeBlocks Redis 7.2.7 Cluster with one `redis` component and one `redis-sentinel` component, each with a 1Gi data volume.
- **Redis credentials**: the `<app-name>-redis-redis-account-default` Secret supplies the generated password to `REDIS_PASSWORD` and `OMNIBUS_REDIS_URL`.
- **Optional PostgreSQL Cluster**: a KubeBlocks `postgresql` Cluster on `postgresql-16.4.0` with one replica, a 1Gi data volume, the `Noop` switch policy, and exporter disabled.
- **`pg-init` Job**: waits for PostgreSQL and creates the `omnibus` database when absent.
- **PostgreSQL RBAC**: dedicated ServiceAccounts, Roles, and RoleBindings for the Redis and PostgreSQL providers.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `3000`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for images and static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated HTTPS URL from the Sealos desktop and Launchpad.
- **Persistent volumes**: `vn-config` mounts `/config` for the database, cache, logs, and backups; `vn-data` mounts `/data` for the comic library, watched folder, and unmatched files. Both claims request 1Gi.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, runs as UID/GID `1000` with `fsGroup: 1000`, disables privilege escalation, drops all capabilities, and mounts no service account token.

**Configuration:**

- **Web image**: `ghcr.io/hankscafe/omnibus:v1.4.11@sha256:e737e4f55b319e5b3a8fd9472edd11076b4f5f7aed7134badd11d93a00b77ffe`
- **Engine image**: `ghcr.io/hankscafe/omnibus-engine:v1.4.11@sha256:67160777aebde1619348c1196c28939f1b0c6a5e5ad3e8ac78162e161ec9b214`
- **Ports**: web `3000`, engine `8000` inside the Pod, Service `80/tcp`, and public HTTPS through the root Ingress
- **Public URL**: `NEXTAUTH_URL=https://<app_host>.<Sealos domain>`; the value must match the browser origin for session cookies and callbacks
- **Session secret**: `NEXTAUTH_SECRET` receives a random 64-character lowercase hexadecimal value; the web and engine containers share the same value
- **Default database**: `enable_postgres=false` sets the database configuration to `file:/config/omnibus.db`
- **PostgreSQL database**: `enable_postgres=true` composes `postgresql://<username>:<password>@<host>:<port>/omnibus?schema=public` from the `<app-name>-pg-conn-credential` Secret
- **Database URL handoff**: the container command exports `DATABASE_CONFIG` as `DATABASE_URL` before running the official entrypoint and server process
- **Database provider selection**: the image entrypoint rewrites the Prisma datasource and regenerates the client before applying the schema
- **Redis**: `REDIS_HOST` points to the KubeBlocks Redis Service; `REDIS_PASSWORD` comes from the generated Secret; `OMNIBUS_REDIS_URL` combines both values
- **Engine connection**: `OMNIBUS_ENGINE_URL=http://127.0.0.1:8000` reaches the sidecar through the shared Pod network
- **Persistent paths**: `OMNIBUS_CACHE_DIR=/config/cache`, `OMNIBUS_LOGS_DIR=/config/logs`, `OMNIBUS_BACKUPS_DIR=/config/backups`, `OMNIBUS_WATCHED_DIR=/data/watched`, and `OMNIBUS_AWAITING_MATCH_DIR=/data/unmatched`
- **Library paths**: configure `/data/comics` as a root library folder and `/data/downloads` as the download scan root in the setup wizard or Admin → Settings → Library & Files
- **Timezone**: `TZ=Asia/Shanghai`
- **Health checks**: web startup and readiness probes request `/api/setup/check`; the web liveness probe uses TCP port `3000`; engine startup, readiness, and liveness probes request `/health`
- **First boot**: `db-init` applies the schema, `/setup` creates the first administrator, and the Home checklist links the remaining library, metadata, and Discover steps
- **Optional database input**: `enable_postgres` is a boolean with default `'false'`; `true` creates PostgreSQL and the `omnibus` database

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Omnibus web container | 200m | 2 | 51Mi | 512Mi | Shared 1Gi `/config` and 1Gi `/data` PVCs |
| Omnibus engine container | 50m | 200m | 25Mi | 256Mi | Shared 1Gi `/config` and 1Gi `/data` PVCs |
| `db-init` init container | 50m | 500m | 25Mi | 256Mi | Shared 1Gi `/config` and 1Gi `/data` PVCs |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| Redis component | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis Sentinel component | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `pg-init` Job with `enable_postgres=true` | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL Cluster with `enable_postgres=true` | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Live Sealos validation covered both database branches. Each deployment reached `2/2 Ready` with zero restarts. The SQLite run created the administrator, signed in, saved `/data/comics` and `/data/downloads`, scanned a 43,591-byte CBZ, and rendered its 192x192 PNG page in the web reader. The PostgreSQL run created the administrator row in PostgreSQL, kept the saved library settings, indexed one series and one issue, and rendered the same reader page.

The final web container settled near `204MiB` of memory with `3.3%` CFS-throttled periods at a 2-CPU limit. The engine used about `7.6MiB` with `8.3%` CFS-throttled periods at a 200m limit. A `256Mi` web memory limit reached `228MiB`, so the template uses `512Mi` and keeps the measured `51Mi` request.

## Why Deploy Omnibus on Sealos?

- **One-click application stack**: create the web app, Rust engine, Redis, database, credentials, persistent volumes, HTTPS route, and optional PostgreSQL from one template.
- **Zero-configuration start**: keep SQLite for a personal library and switch to managed PostgreSQL when the archive grows.
- **Persistent comic storage**: keep the database, cache, backups, comic files, downloads, and unmatched files on persistent volumes across Pod replacements.
- **Public HTTPS access**: publish the dashboard, API, and OPDS catalog through a generated Sealos host and certificate.
- **Managed Redis and PostgreSQL**: KubeBlocks supplies Redis 7.2.7 and PostgreSQL 16.4 with generated credentials and persistent storage.
- **Kubernetes operations**: inspect Pods, volumes, events, logs, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start from measured requests and raise CPU or memory from the workload resource card.
- **Namespace isolation**: keep comic files, metadata, database credentials, and queue credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [Omnibus template](https://sealos.io/products/app-store/omnibus) and click **Deploy Now**.
2. Keep the generated application name and public host. Leave `enable_postgres` off for the SQLite deployment, or turn it on for a KubeBlocks PostgreSQL 16.4 cluster.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the PostgreSQL branch can take longer while the Cluster, `pg-init` Job, and database schema initialize. Open Canvas to watch the StatefulSet, Cluster, Job, and Pods.
4. Wait until the Omnibus Pod reports `2/2 Running`. With PostgreSQL, also wait for the PostgreSQL Cluster to report `Running` and the `<app-name>-pg-init` Job to report `Completed`.
5. Open `https://<app-host>`. A fresh instance redirects to `/setup`.
6. Create the master account with a username, email address, password, and password confirmation, then click **Next Step**. The administrator account is written before the remaining wizard steps.
7. Continue through the wizard, or sign in at `/login` and configure the remaining settings later. On the Paths step, set the library folder to `/data/comics` and the download scan root to `/data/downloads`.
8. Open **Admin → Settings → Metadata** and add a free [ComicVine API key](https://comicvine.gamespot.com/api/). Metron credentials are optional.
9. Copy comics into `/data/comics`, open **Library**, and click **Refresh**. Open a series and click **Read** to use the web reader.

## Login and Access

The first-visit entry is `https://<app-host>/setup`. Omnibus has no default administrator credentials. The visitor who completes the master account form chooses the username, email address, and password, and that account receives the `ADMIN` role.

The regular entry is `https://<app-host>/login`. Sign in with the username or email address and the password chosen during setup. After sign-in, the Home dashboard, Library, Requests, Reading Lists, Calendar, and admin pages become available.

Public registration is enabled by default at `/register`. An administrator can disable it under **Admin → Settings → Access & Security**, approve new users, create accounts manually at **Admin → Users**, and use **Login As** for support.

The template does not configure SMTP. Password-reset email delivery is unavailable until SMTP settings are added under **Admin → Settings → Notifications**. Keep the administrator credentials safe, and create additional accounts from **Admin → Users**.

During validation, the master account was created at `/setup`, signed in at `/login`, and used to save `/data/comics`, `/data/downloads`, scan a CBZ, and open the reader. The validation password is not stored in the template.

## Using Omnibus

- **Library**: add one or more root folders, scan for comics, browse by series, and track reading status.
- **Web reader**: open a series or issue, read page by page, keep progress, and add bookmarks.
- **Metadata**: add a ComicVine key for covers, synopses, creators, and issue lists; add Metron for a second source and release calendar data.
- **Requests**: connect Prowlarr and a download client to request missing issues and monitor future releases; GetComics works without a download client.
- **Reading lists**: group issues across series and read the list in order.
- **OPDS and external readers**: connect Panels, KOReader, Paperback, or another OPDS client through the catalog endpoints.
- **Administration**: manage users, libraries, indexers, download clients, notifications, filters, SSO, backups, and system health.

The validated library flow used a valid CBZ with one 192x192 PNG page. The scan indexed the series, generated a cover, and the reader loaded the page through `/api/reader/image` with no decode errors. The PostgreSQL branch stored the same series and issue in PostgreSQL and survived a fresh Pod rollout.

## Scaling

The template runs one Omnibus replica. The default SQLite database lives on a ReadWriteOnce `/config` volume shared by the web and engine containers, so the tested topology keeps both containers in one Pod. The PostgreSQL branch moves the database to a separate Cluster, while `/config` and `/data` remain ReadWriteOnce volumes. Horizontal scaling requires shared ReadWriteMany library storage, a shared PostgreSQL database, externalized session and queue coordination, and a migration strategy that avoids concurrent schema changes; that configuration is outside the tested template.

Vertical scaling is available from the StatefulSet resource card. The validated web profile uses a `200m` CPU request, a `2` CPU limit, a `51Mi` memory request, and a `512Mi` memory limit. The engine uses a `50m` CPU request, a `200m` CPU limit, a `25Mi` memory request, and a `256Mi` memory limit. Raise the web memory limit before importing very large archives or running several concurrent conversions, and raise the engine CPU limit when scan or conversion throughput matters.

The `/config` and `/data` volumes start at 1Gi each. Expand them from the StatefulSet volume claim or the Sealos volume resource card as the database, cache, backups, comics, and downloads grow. The optional PostgreSQL volume also starts at 1Gi and can be expanded from the Cluster volume claim.

Back up the application from **Admin → Backup**. The backup is encrypted with `NEXTAUTH_SECRET`, so a restore requires the same value. Back up `/data/comics` and the PostgreSQL volume together with the application backup to preserve files and metadata at the same point in time.

## Troubleshooting

### The Pod stays in Init because PostgreSQL is unavailable

The `wait-for-postgres` init container runs `SELECT 1` against the `omnibus` database. Check that the PostgreSQL Cluster is `Running`, that the `<app-name>-pg-conn-credential` Secret exists, and that the `pg-init` Job completed.

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> pod/<app-name>-0 -c wait-for-postgres
```

### The setup wizard reports Save Failed Unauthorized

The master account is created when the Admin step advances. Later wizard steps save settings through an authenticated session. If the session is not established, the wizard can show `Save Failed` with `Unauthorized`.

Sign in at `/login` with the administrator credentials, open **Admin → Settings → Library & Files**, add the root library folder `/data/comics`, set the download scan root to `/data/downloads`, and click **Save All Changes**. A blank library row causes `Root Path of library "Unnamed": No folder is set`; remove the blank row before saving.

### The web reader shows a decode error

The reader extracts pages through the engine. A corrupt archive returns an error such as `Format error decoding Png: CRC error`. Verify the archive before uploading:

```bash
unzip -t "comic.cbz"
```

Replace the file with a valid CBZ and run **Library → Refresh** again. The validated 43,591-byte CBZ passed `unzip -t` and rendered its 192x192 PNG page.

### Library Refresh finds no comics

Confirm that the root library folder is `/data/comics` and that the files are visible inside the container at that path. Check the StatefulSet volume mounts and the `vn-data` claim, then run **Library → Refresh** again.

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- ls -la /data/comics
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i 'scan'
```

### Redis connection errors appear during the first minute

The web container starts BullMQ before the KubeBlocks Redis Pod is ready, so the first startup can log several `connect EPERM` or connection retry messages. They stop once Redis reports `Running`. Persistent errors point to a missing Redis Service, Secret, or password:

```bash
kubectl get cluster,pod,svc,secret -n <namespace> | grep redis
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i redis
```

### The Pod restarts with exit code 137

Exit code 137 means the container exceeded its memory limit. Raise the web memory limit from the StatefulSet resource card, then retry the scan, conversion, or upload. The final validated web profile uses a `512Mi` limit after a `256Mi` limit reached `228MiB`.

### Getting Help

- [Omnibus GitHub issues](https://github.com/hankscafe/omnibus/issues)
- [Omnibus documentation](https://github.com/hankscafe/omnibus#readme)
- [Omnibus upgrade guide](https://github.com/hankscafe/omnibus/blob/v1.4.11/UPGRADING.md)
- [Sealos documentation](https://sealos.io/docs)

## License

Omnibus is licensed under the [GNU General Public License v3.0](https://github.com/hankscafe/omnibus/blob/v1.4.11/LICENSE). Review the upstream license before modifying, distributing, or operating the application as a network service.
