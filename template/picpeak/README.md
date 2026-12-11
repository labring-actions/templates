# Deploy and Host PicPeak on Sealos

PicPeak is an open-source, self-hosted photo and video gallery platform for photographers and event teams. This Sealos template runs the official PicPeak all-in-one image with password-protected client galleries, expiry dates, client uploads, custom branding, analytics, SQLite by default or an optional KubeBlocks PostgreSQL 16.4 cluster, local storage by default or a private Sealos object storage bucket, a persistent data volume, generated HTTPS, and a seeded administrator account.

![PicPeak official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/picpeak/website-screenshot.webp)

## About Hosting PicPeak

PicPeak combines the web interface, Node.js API, background media workers, and storage integration in one all-in-one container. Galleries, clients, photos, expiry rules, branding, and analytics metadata live in SQLite or PostgreSQL. Photo originals, thumbnails, download archives, logs, and built-in backups live under the persistent `/data` volume, or photo bytes move to a private S3-compatible bucket when object storage is enabled.

This template creates one PicPeak StatefulSet, a 1Gi ReadWriteOnce data volume, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The default deployment uses SQLite with local storage. Setting `enable_postgres=true` adds a KubeBlocks PostgreSQL 16.4 Cluster, its RBAC resources, a database creation Job, and a `wait-for-postgres` init container. Setting `enable_s3_storage=true` adds one private `ObjectStorageBucket` and switches the application storage backend from local files to S3.

The template seeds a super administrator from the `admin_email` and `admin_password` inputs when the database has no administrator. PicPeak requires that password to be changed immediately after the first sign-in. The generated HTTPS host serves the public gallery pages and the `/admin` console from the same application container.

## Common Use Cases

- **Client photo delivery**: publish password-protected, time-limited galleries for weddings, portraits, events, and commercial shoots.
- **Event proofing**: let clients browse, favourite, comment on, and download selections while the photographer keeps the originals.
- **Guest uploads**: collect photos from clients or event guests without giving them access to the administrative console.
- **White-label studio portal**: apply custom branding, typography, colours, emails, and a public landing page to the client experience.
- **Private media infrastructure**: keep metadata in the Kubernetes namespace and keep originals in either a persistent Sealos volume or a private object storage bucket.

## Dependencies for PicPeak Hosting

The template supplies the PicPeak application, the persistent data volume, the Service, the HTTPS Ingress, and the App entry. The PostgreSQL option supplies the KubeBlocks Cluster, its RBAC resources, the `pg-init` Job, and the credential wiring. The object storage option supplies the private bucket and bucket-specific credentials. You provide a Sealos namespace with enough quota for one application Pod and one 1Gi volume, plus one PostgreSQL Pod and one 1Gi volume when `enable_postgres=true`.

The PicPeak container must reach the PostgreSQL Service on port `5432` in PostgreSQL mode. In S3 mode, the container and the browser both use the public object storage endpoint from the `object-storage-key` Secret; PicPeak's production SSRF policy rejects private or cluster-internal S3 endpoints. The bucket remains private, and unsigned object requests return HTTP 403.

The template does not configure SMTP. PicPeak works without outbound email, and the administrator can add an SMTP provider later under **Admin -> Settings -> Email**. Gallery passwords, client access, and downloads do not depend on email delivery.

### Deployment Dependencies

- [PicPeak official website](https://www.picpeak.app) - Product overview, feature tour, and live demo
- [PicPeak documentation](https://docs.picpeak.app) - Deployment, administration, API, backup, and feature guides
- [First login guide](https://docs.picpeak.app/getting-started/first-login) - Upstream setup-token and administrator bootstrap flow
- [Single-container deployment guide](https://docs.picpeak.app/deployment/single-container) - AIO volume layout, environment variables, PostgreSQL, HTTPS, and NAS notes
- [Storage backend guide](https://docs.picpeak.app/features/storage-backends) - Local and S3-compatible storage configuration
- [Backup and restore guide](https://docs.picpeak.app/guides/backup-restore) - Database, media, and manifest-key backup guidance
- [PicPeak GitHub repository](https://github.com/PicPeak/picpeak) - Source code, issues, releases, and container definitions
- [PicPeak v3.212.4 release](https://github.com/PicPeak/picpeak/releases/tag/v3.212.4) - Release used by this template
- [Production Docker Compose file](https://github.com/PicPeak/picpeak/blob/v3.212.4/docker-compose.production.yml) - Upstream PostgreSQL, Redis, frontend, backend, and backup topology
- [All-in-one container image](https://github.com/PicPeak/picpeak/pkgs/container/picpeak%2Faio) - Published GHCR image used by this template
- [PicPeak API reference](https://docs.picpeak.app/api) - Authentication, events, photos, and webhook endpoints
- [PicPeak GitHub issues](https://github.com/PicPeak/picpeak/issues) - Upstream bug reports and support

## Implementation Details

**Architecture Components:**

- **PicPeak StatefulSet**: one replica and one main container running the digest-pinned PicPeak 3.212.4 all-in-one image on port `3000`.
- **Application process**: serves the React frontend, the Node.js API, administrator and gallery sessions, media processing, thumbnail generation, download archives, analytics, and the `/health` endpoint.
- **Application data volume**: one 1Gi ReadWriteOnce volume mounted at `/data`. It stores the SQLite database at `/data/db/picpeak.db`, photo files under `/data/storage`, logs under `/data/logs`, and built-in backups under `/data/backup`.
- **Storage mode ConfigMap**: `<app-name>-storage` sets `STORAGE_BACKEND=local` by default or `STORAGE_BACKEND=s3` when object storage is enabled.
- **Optional private object storage bucket**: one `ObjectStorageBucket` named `<app-name>-private` with `policy: private`. The bucket stores originals, thumbnails, and download archives when S3 mode is selected.
- **Object storage credentials**: the application reads the bucket name from `object-storage-key-<service-account>-<app-name>-private` and reads the access key, secret key, and external endpoint from the `object-storage-key` Secret.
- **Optional PostgreSQL Cluster**: a KubeBlocks `postgresql` Cluster on `postgresql-16.4.0` with one replica, a 1Gi ReadWriteOnce data volume, and the `Noop` switch policy.
- **PostgreSQL RBAC**: a dedicated ServiceAccount, Role, and RoleBinding for the KubeBlocks provider.
- **`pg-init` Job**: waits for PostgreSQL, connects with `<app-name>-pg-conn-credential`, and creates the `picpeak` database when it is absent.
- **`wait-for-postgres` init container**: runs `postgres:16.4-alpine`, waits for `SELECT 1` against the `picpeak` database, and gates the application container.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `3000`.
- **Ingress**: a root `Prefix /` route publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public HTTPS URL from the Sealos desktop and Launchpad.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, disables privilege escalation, and mounts no service account token. The AIO image starts as root to adopt the data volume, then drops to UID/GID `1001` for the Node.js process.

**Configuration:**

- **Image**: `ghcr.io/picpeak/picpeak/aio:v3.212.4@sha256:ed22b5c11b3a91349bfe2a3c78024db4ad65aa88f5f58f13ae7ab7ec669cbe6c`
- **Ports**: container `3000`, Service `80/tcp`, public HTTPS through the root Ingress
- **Public URL**: `FRONTEND_URL=https://<app_host>.<Sealos domain>`; `TRUST_PROXY=1` trusts the immediate Sealos Ingress hop
- **Secure cookies**: `COOKIE_SECURE=true` and `ENABLE_HSTS=true` because the public route is HTTPS-only
- **JWT signing**: `JWT_SECRET` receives a random 64-character value on deployment; keep it stable across restarts and backups
- **Administrator inputs**: `admin_email` defaults to `admin@picpeak.app`; `admin_password` is required. They create the first super administrator only when no administrator exists, and the account must change the password after the first sign-in.
- **Default database**: `DATABASE_CLIENT=sqlite3`, with the database at `/data/db/picpeak.db`
- **Managed database option**: `enable_postgres=true` sets `DATABASE_CLIENT=pg` and reads `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME=picpeak` from the generated credential Secret
- **Default storage**: `STORAGE_BACKEND=local`; photo files remain under `/data/storage`
- **Object storage option**: `STORAGE_BACKEND=s3`, path-style addressing, region `us-east-1`, and endpoint `https://<external endpoint>` from the object storage Secret
- **S3 credentials**: `STORAGE_S3_ACCESS_KEY` and `STORAGE_S3_SECRET_KEY` inherit the values from the `object-storage-key` Secret; `STORAGE_S3_BUCKET` comes from the bucket-specific Secret
- **Ingress limits**: `32m` request-body limit for photo and archive uploads, 300-second proxy read and send timeouts, and 64k proxy buffers
- **Timezone**: `TZ=Asia/Shanghai`
- **Health checks**: startup, readiness, and liveness probes request `/health`; startup allows five minutes, readiness checks every ten seconds, and liveness checks every twenty seconds
- **First boot**: PicPeak runs database migrations, creates the administrator from the template inputs, generates any missing machine secrets, creates the media directory layout, and starts the HTTP server

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| PicPeak | 100m | 1 | 25Mi | 256Mi | 1Gi ReadWriteOnce PVC; 1Gi ephemeral request / 2Gi limit |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Live Sealos validation used a PostgreSQL and private-S3 deployment with three 4000x4000 JPEG originals. The application consumed about `23m` CPU and `188Mi` memory after the uploads, and about `165Mi` before the first upload. A `128Mi` memory limit was OOMKilled during cold start. A `256Mi` limit with `500m` CPU was OOMKilled during the upload phase, while `256Mi` with `1` CPU completed the cold start and all three uploads with zero restarts. The `1` CPU limit recorded about 13% throttled CFS periods during the sampling window. The tested Pod was replaced and returned to Ready in about 16 seconds with its administrator, gallery, photos, visitor session, and object metadata intact. The private bucket held seven objects after the test: three originals, three thumbnails, and one download archive; all three original SHA-256 hashes matched the uploaded files and anonymous S3 access returned HTTP 403.

## Why Deploy PicPeak on Sealos?

- **One-click photo platform**: create the application, persistent volume, Service, HTTPS route, and desktop entry from one template.
- **Database choice**: start with embedded SQLite or add a managed KubeBlocks PostgreSQL cluster with the same template.
- **Storage choice**: keep media on the application volume or move originals and thumbnails to a private Sealos object storage bucket.
- **Persistent client data**: keep galleries, photos, visitors, and administrator state across Pod replacements.
- **Private by default**: expose only the generated HTTPS host and keep the object storage bucket private.
- **Kubernetes operations**: inspect Pods, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start with a `100m` CPU request and `256Mi` memory limit, then raise resources for larger uploads or concurrent gallery traffic.
- **Namespace isolation**: keep application state, database credentials, and object storage credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [PicPeak template](https://sealos.io/products/app-store/picpeak) and click **Deploy Now**.
2. Keep the generated application name and public host. Set `admin_email` and `admin_password`; leave `enable_postgres=false` and `enable_s3_storage=false` for SQLite and local storage, or enable either managed option.
3. Submit the deployment. A typical SQLite and local-storage deployment completes in 2-3 minutes; PostgreSQL and object storage can take 3-5 minutes while the cluster, bucket, and initialization Job finish.
4. Wait until the PicPeak Pod reports `1/1 Running`. In PostgreSQL mode, also wait for the Cluster to report `Running` and the `<app-name>-pg-init` Job to report `Completed`.
5. Open the public HTTPS URL and go to `/admin`.
6. Sign in with the configured `admin_email` and `admin_password`. PicPeak immediately opens the password-change screen; choose a new password and continue to the administrator dashboard.
7. Create an event or gallery, upload photos, set a gallery password and expiry date, then open the visitor link in a private browser window to confirm the client experience.
8. Expand the `/data` volume before originals, thumbnails, archives, logs, and built-in backups approach 1Gi. In PostgreSQL mode, expand the PostgreSQL data volume when metadata grows.

## Login and Access

The administrator entry URL is `https://<app_host>.<Sealos domain>/admin`. The username is the `admin_email` input, which defaults to `admin@picpeak.app`. The initial password is the required `admin_password` input supplied at deployment time. PicPeak creates this super administrator only while the database has no administrator.

First login:

1. Open the public HTTPS URL and go to `/admin`.
2. Enter the configured administrator email and the deployment password.
3. Submit the form. PicPeak opens the forced password-change screen.
4. Choose a new password with at least 12 characters, including uppercase and lowercase letters, a number, and a special character. The new value must differ from the deployment password.
5. Continue to the dashboard, then open **Events**, **Gallery**, **Analytics**, **Settings**, and **System Status** to confirm the administrator views.

Password recovery uses the upstream reset script inside the running Pod. It generates a 16-character password, writes it to a file, and forces another password change at the next sign-in:

```bash
kubectl exec -n <namespace> <app-name>-0 -- \
  node scripts/reset-admin-password.js --non-interactive \
  --credentials-file /data/ADMIN_PASSWORD_RESET.txt
kubectl exec -n <namespace> <app-name>-0 -- \
  cat /data/ADMIN_PASSWORD_RESET.txt
```

Delete `/data/ADMIN_PASSWORD_RESET.txt` after recording the new password. This reset path was exercised on the SQLite deployment. The `admin_email` and `admin_password` inputs remain the source of the initial account; changing the input later does not overwrite a password that was already changed in the application.

## Using PicPeak

- **Dashboard**: review events, storage use, recent activity, and system status.
- **Events and galleries**: create an event with a client name, gallery title, password, expiry date, and download policy.
- **Photos**: upload JPEG, PNG, and camera files through the browser, let PicPeak generate thumbnails and previews, reorder photos, and publish the gallery.
- **Client experience**: visitors open the generated gallery link, enter the gallery password, browse the mobile-optimised layout, and download originals or a ZIP archive according to the event settings.
- **Branding**: change the site title, logo, colours, typography, email templates, and public landing page under **Settings**.
- **Analytics and operations**: review gallery views, downloads, storage use, backup status, and system health from the administrator console.

The validated flow created a password-protected gallery with one client and three 4000x4000 JPEG images. A separate browser session opened the visitor URL, entered the gallery password, displayed all three photos, and downloaded an original whose SHA-256 matched the uploaded file. The administrator gallery, photos, and visitor session survived a Pod replacement.

## Storage and Database

The `/data` volume is the single persistent root for the all-in-one image. SQLite stores metadata at `/data/db/picpeak.db`; local storage keeps originals, thumbnails, and archives under `/data/storage`; logs and built-in backups live under `/data/logs` and `/data/backup`. Back up the whole volume to preserve the database, media, logs, and backup signing material together.

With `enable_s3_storage=true`, PicPeak stores photo bytes in the private `<app-name>-private` bucket and keeps the database and operational files on `/data`. Back up the database and the bucket at the same point. A database-only backup loses photo content; a bucket-only backup loses gallery names, passwords, clients, and ownership.

For PostgreSQL mode, metadata moves to the KubeBlocks Cluster while media remains on `/data` or in S3. Use a logical database dump and snapshot the media store at the same time:

```bash
kubectl exec -n <namespace> <postgres-pod> -- sh -c \
  'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" picpeak' \
  > picpeak.sql
```

The S3 endpoint must be the public endpoint stored under the `external` key in `object-storage-key`. PicPeak's production SSRF guard rejects private and cluster-internal endpoints, so the template uses `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`. The private bucket correctly rejects anonymous requests; access goes through PicPeak, gallery passwords, and time-limited application routes.

## Scaling

The template runs one PicPeak replica. SQLite mode requires the single writer on the ReadWriteOnce `/data` volume. PostgreSQL mode still keeps media, logs, and backup files on that volume, and the all-in-one container combines the web, API, and media workers in one process, so the validated topology remains one replica. Horizontal scaling requires shared S3 storage, an external PostgreSQL database, and a shared JWT secret across replicas; that topology is available upstream but is outside this template's tested configuration.

Vertical scaling is available from the workload resource card. The tested profile uses a `100m` CPU request, a `1` CPU limit, a `25Mi` memory request, and a `256Mi` memory limit. Raise memory to `512Mi` or `1024Mi` for larger uploads, many simultaneous clients, or heavier thumbnail generation; keep `256Mi` as the minimum passing limit and keep `1` CPU for full-size photo uploads. Raise the CPU limit to `2` for large batches.

Expand the `/data` volume from the StatefulSet volume claim or the Sealos volume resource card. Expand the PostgreSQL volume when the metadata database grows. Object storage grows independently, so S3 mode removes the 1Gi limit from photo content while the application volume still carries the database, logs, and backups.

## Troubleshooting

### The Pod enters CrashLoopBackOff with exit code 137

Exit code 137 means the container exceeded its memory limit. PicPeak decodes full-size images before creating thumbnails, so uploads and first boot need more memory than an idle gallery. Validation rejected `128Mi` at cold start and rejected `256Mi` with `500m` CPU during the upload phase. Set the memory limit to `256Mi` and the CPU limit to `1`, then restart the StatefulSet.

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --previous
```

### S3 uploads fail while the interface stays available

Confirm that `enable_s3_storage=true`, the `<app-name>-private` bucket exists, the bucket-specific Secret exists, and `object-storage-key` contains the `accessKey`, `secretKey`, and `external` values. PicPeak rejects private or cluster-internal S3 endpoints, so use the public endpoint through `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT`. An unsigned request to the private bucket returns HTTP 403 by design.

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> <app-name>-0 --since=10m
```

### The PostgreSQL path stalls before the application starts

Check the Cluster phase, the `pg-init` Job, the `wait-for-postgres` init container, and the `<app-name>-pg-conn-credential` Secret. The Job creates the `picpeak` database after PostgreSQL accepts connections. A missing Secret or a Cluster that stays in `Creating` keeps the application Pod in `Init`.

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
```

### The administrator cannot sign in after a password change

The deployment inputs seed the account only when no administrator exists. If the changed password is lost, run the reset script shown in **Login and Access**, read `/data/ADMIN_PASSWORD_RESET.txt`, and sign in with the generated value. The generated password also requires a change at the next sign-in.

### A gallery link returns 403, 404, or an expired page

Check the event state, gallery password, expiry date, and download settings under **Events**. Expired galleries move to the archive according to the event policy. Use the visitor URL exactly as shown by the administrator console and enter the gallery password in the same browser session.

### Getting Help

- [PicPeak documentation](https://docs.picpeak.app)
- [PicPeak first-login guide](https://docs.picpeak.app/getting-started/first-login)
- [PicPeak single-container guide](https://docs.picpeak.app/deployment/single-container)
- [PicPeak GitHub issues](https://github.com/PicPeak/picpeak/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

PicPeak is distributed under the [MIT License](https://github.com/PicPeak/picpeak/blob/v3.212.4/LICENSE). This Sealos template is distributed under the templates repository license.
