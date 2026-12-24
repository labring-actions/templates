# Deploy and Host Safebucket on Sealos

Safebucket is an open-source file sharing platform where uploads and downloads travel directly between the browser and S3-compatible storage through presigned URLs. This Sealos template runs the official Safebucket 0.9.3 image with a private Sealos object storage bucket, SQLite by default or an optional KubeBlocks PostgreSQL 16.4 cluster, a persistent data volume, generated HTTPS, a seeded administrator account, audit logs, and public share links.

![Safebucket documentation website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/safebucket/website-screenshot.webp)

## About Hosting Safebucket

Safebucket combines a Go API, a React web interface, background workers, and pluggable storage into one application container. Bucket metadata, users, memberships, share links, file versions, comments, and audit records live in SQLite or PostgreSQL. File bytes live in a private S3-compatible bucket, and the browser transfers them through time-limited presigned URLs.

This template creates one Safebucket StatefulSet, one private `ObjectStorageBucket`, a 1Gi data volume, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The default SQLite path stores the database at `/app/data/safebucket.db`. Setting `enable_postgres=true` adds a KubeBlocks PostgreSQL 16.4 Cluster, RBAC resources, a database creation Job, a `wait-for-postgres` init container, and database wiring from the generated credential Secret.

The template seeds an administrator from the `admin_email` and `admin_password` inputs on every start. Local email and password authentication is enabled, email verification is not required, and the generated HTTPS host serves both the web interface and the `/api/v1` API. The default memory limit is `512Mi` because the Go process allocates a cold-start burst above the steady-state footprint.

## Common Use Cases

- **Team file exchange**: create shared buckets, invite members with owner, contributor, or viewer roles, and keep every upload and download in the audit log.
- **Client deliverables**: publish password-protected share links with expiry dates and view limits while keeping the bucket private.
- **Personal cloud storage**: run a private S3-backed file library with folders, comments, version history, trash retention, and MFA.
- **Compliance evidence**: retain activity records for uploads, downloads, shares, membership changes, and administrative actions.
- **Private infrastructure**: keep metadata in a Kubernetes namespace, keep file bytes in Sealos object storage, and expose only the application hostname.

## Dependencies for Safebucket Hosting

The template supplies the Safebucket application, the private object storage bucket, the persistent data volume, the Service, the Ingress, and the App entry. The PostgreSQL path also supplies the KubeBlocks Cluster, its RBAC resources, the database bootstrap Job, and the credential wiring. You provide a Sealos namespace with enough quota for one application Pod, one 1Gi volume, and, when selected, one PostgreSQL Pod with a 1Gi volume.

The browser must reach the Sealos object storage API at `https://objectstorageapi.<region>.sealos.run` so presigned uploads and downloads can complete. The application Pod uses the in-cluster S3 endpoint `object-storage.objectstorage-system.svc.cluster.local`. Restricting either path leaves login and metadata pages available while file transfers fail.

Local authentication is enabled by default. OIDC and LDAP providers are supported upstream and stay disabled in this template. Email-based invitations and password reset messages use the upstream notifier, which this template sets to the filesystem provider, so the template writes notifications under `/app/data/notifications` instead of sending them through SMTP.

### Deployment Dependencies

- [Safebucket documentation](https://docs.safebucket.io/) - Official product overview, architecture, and deployment guides
- [Safebucket features](https://docs.safebucket.io/features) - Complete feature list for buckets, sharing, audit logs, MFA, and storage
- [Local Lite deployment guide](https://docs.safebucket.io/getting-started/local-lite-deployment) - Upstream SQLite and RustFS quick-start topology
- [Configuration reference](https://docs.safebucket.io/configuration/environment-variables) - Application, database, storage, cache, event, and notifier variables
- [PostgreSQL provider](https://docs.safebucket.io/configuration/database-providers/postgres) - Managed PostgreSQL connection settings
- [SQLite provider](https://docs.safebucket.io/configuration/database-providers/sqlite) - Embedded database settings
- [Generic S3 provider](https://docs.safebucket.io/configuration/storage-providers/generic-s3) - S3-compatible endpoint, bucket, region, and path-style settings
- [Authentication guide](https://docs.safebucket.io/configuration/authentication) - Local admin creation, OIDC, LDAP, roles, and sessions
- [API reference](https://docs.safebucket.io/api/safebucket-api) - REST API for buckets, files, shares, users, and activity
- [Safebucket GitHub repository](https://github.com/safebucket/safebucket) - Source code, releases, issues, and container build
- [Safebucket v0.9.3 release](https://github.com/safebucket/safebucket/releases/tag/v0.9.3) - Release notes and assets used by this template
- [Official Lite Docker Compose file](https://github.com/safebucket/safebucket/blob/v0.9.3/deployments/local/lite/docker-compose.yml) - Reference SQLite, RustFS, and bucket bootstrap topology
- [Safebucket container image](https://github.com/safebucket/safebucket/pkgs/container/safebucket) - Published GHCR image and tags

## Implementation Details

**Architecture Components:**

- **Safebucket StatefulSet**: one replica and one main container running the digest-pinned Safebucket 0.9.3 image on port `8080`.
- **Application process**: serves the React single-page application, the `/api/v1` REST API, local authentication, bucket and share management, presigned URL generation, the outbox workers, the notification worker, trash cleanup, and the garbage collector.
- **Private object storage bucket**: one `ObjectStorageBucket` named `<app-name>-private` with `policy: private`. The bucket holds every uploaded object and every file version.
- **Object storage credentials**: the application reads the bucket name from `object-storage-key-<service-account>-<app-name>-private` and the access key, secret key, and external endpoint from the `object-storage-key` Secret.
- **Application data volume**: one 1Gi ReadWriteOnce volume mounted at `/app/data`. It stores `safebucket.db` in SQLite mode and stores notification and activity files in both modes.
- **Optional PostgreSQL Cluster**: a KubeBlocks `postgresql` Cluster on `postgresql-16.4.0` with one replica, a 1Gi ReadWriteOnce data volume, and the `Noop` switch policy.
- **PostgreSQL RBAC**: a dedicated ServiceAccount, Role, and RoleBinding for the KubeBlocks provider.
- **`pg-init` Job**: waits for PostgreSQL, connects with the generated credential Secret, and creates the `safebucket` database when it is absent.
- **`wait-for-postgres` init container**: runs `postgres:16.4-alpine`, waits for `SELECT 1` against the `safebucket` database, and gates the application container.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `8080`.
- **Ingress**: a root `Prefix /` route publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public HTTPS URL from the Sealos desktop and Launchpad.
- **Security context**: the Pod runs as UID/GID `65532`, uses `RuntimeDefault` seccomp, disables privilege escalation, drops all Linux capabilities, and mounts no service account token.

**Configuration:**

- **Image**: `ghcr.io/safebucket/safebucket:0.9.3@sha256:d6687abe2eb32dcabccc4a4612995d03113b4cbd813ea6a845078fed87df7dc4`
- **Ports**: container `8080`, Service `80/tcp`, public HTTPS through the root Ingress
- **Public URL variables**: `APP__API_URL`, `APP__WEB_URL`, and `APP__ALLOWED_ORIGINS` all use `https://<app_host>.<Sealos domain>`
- **Proxy trust**: `APP__TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12,192.168.0.0/16` covers the cluster and Service networks
- **Administrator inputs**: `admin_email` defaults to `admin@safebucket.io`; `admin_password` is required and has no default. Both values are applied to the seeded admin account on every restart.
- **Session and MFA secrets**: `APP__TOKEN_SECRET` receives a random 64-character value; `APP__MFA_ENCRYPTION_KEY` receives a random 32-character value; `APP__MFA_REQUIRED=false`
- **Authentication providers**: `AUTH__PROVIDERS__KEYS=local`, with the local provider named `local`, type `local`, and sharing allowed
- **Default database**: `DATABASE__TYPE=sqlite` and `DATABASE__SQLITE__PATH=/app/data/safebucket.db`
- **Managed database option**: `enable_postgres=true` sets `DATABASE__TYPE=postgres` and reads host, port, user, password, and database name from `<app-name>-pg-conn-credential`; the database name is `safebucket`
- **Object storage wiring**: `STORAGE__TYPE=s3`, path-style addressing, region `us-east-1`, internal endpoint `object-storage.objectstorage-system.svc.cluster.local`, and external endpoint from the object storage Secret
- **Transfer model**: authenticated uploads and downloads use presigned URLs with a 15-minute lifetime; file bytes bypass the application Pod
- **Upload limit**: `APP__MAX_UPLOAD_SIZE=53687091200` bytes (50GiB); the Ingress allows 32Mi request bodies for metadata and normal API requests
- **Retention**: `APP__TRASH_RETENTION_DAYS=7`; trash cleanup and storage garbage collection run every 900 seconds
- **Supporting providers**: `CACHE__TYPE=memory`, `EVENTS__TYPE=memory`, `NOTIFIER__TYPE=filesystem`, and `ACTIVITY__TYPE=filesystem`
- **Data paths**: `/app/data/notifications` for notification files and `/app/data/activity` for activity records; SQLite adds `/app/data/safebucket.db`
- **Runtime tuning**: `GOGC=50`, `APP__LOG_LEVEL=info`, and `TZ=Asia/Shanghai`
- **Health checks**: startup, readiness, and liveness probes request `/`; startup allows five minutes, readiness checks every ten seconds, and liveness checks every twenty seconds
- **First boot**: the application runs Goose migrations to schema version 18, seeds the administrator, starts the outbox and notification workers, and opens port `8080`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Safebucket | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Live Sealos validation covered administrator login, bucket creation, an 86,016-byte presigned upload, a byte-identical download, an anonymous share link download, audit log entries for bucket, upload, download, and share events, anonymous S3 rejection with HTTP 403, and a Pod replacement that preserved the bucket, file, and share. A 60-second sample measured `2-3m` CPU and `106Mi` memory in SQLite mode and `3m` CPU and `230-231Mi` memory in PostgreSQL mode, with PostgreSQL using `6-7m` CPU and `126Mi` memory. `128Mi` and `256Mi` memory limits both failed cold start with `OOMKilled` exit code 137, so `512Mi` is the lowest passing memory tier. The `500m` CPU limit is the Sealos ladder floor for main containers, and sampled usage stayed below 1% of that limit.

## Why Deploy Safebucket on Sealos?

- **One-click file platform**: create the application, private bucket, persistent volume, Service, HTTPS route, and desktop entry from one template.
- **Direct-to-object-storage transfers**: keep the application Pod focused on metadata and access control while browser transfers use presigned URLs.
- **Managed database choice**: start with embedded SQLite or add a KubeBlocks PostgreSQL cluster with the same template.
- **Private by default**: keep the bucket private, reject unsigned S3 requests, and grant public access only through explicit share links.
- **Persistent metadata**: keep users, buckets, shares, versions, comments, and audit state across Pod replacements.
- **Kubernetes operations**: inspect Pods, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start with a `50m` CPU request and `512Mi` memory limit, then raise limits for larger teams or heavier audit traffic.
- **Namespace isolation**: keep application metadata, database state, and object storage credentials inside a dedicated namespace.

## Deployment Guide

1. Open the [Safebucket template](https://sealos.io/products/app-store/safebucket) and click **Deploy Now**.
2. Keep the generated application name and public host. Set `admin_email` and `admin_password`; leave `enable_postgres=false` for SQLite or set it to `true` for KubeBlocks PostgreSQL.
3. Submit the deployment. A typical SQLite deployment completes in 2-3 minutes; the PostgreSQL path can take 2-4 minutes while the cluster and database Job finish.
4. Wait until the Safebucket Pod reports `1/1 Running`. On the PostgreSQL path, also wait for the Cluster to report `Running` and the `<app-name>-pg-init` Job to report `Completed`.
5. Open the public HTTPS URL. The login page is served at `/auth/login`.
6. Sign in with the configured administrator email and password. The first page is the Home dashboard with Quick Start, Recent Activity, and Statistics cards.
7. Create a bucket, upload a file, and create a share link. Use Canvas after deployment to follow the StatefulSet, volume, database, Job, and Ingress.
8. Expand the `/app/data` volume before audit and notification files approach 1Gi. Expand the PostgreSQL volume when a managed database is enabled.

## Login and Access

The entry URL is `https://<app_host>.<Sealos domain>/auth/login`. The username is the `admin_email` input, which defaults to `admin@safebucket.io`. The password is the required `admin_password` input supplied at deployment time. Safebucket creates this administrator account on startup, grants the `admin` role, and applies the configured password again on every restart.

First login:

1. Open the public HTTPS URL and wait for the Safebucket sign-in page.
2. Enter the administrator email and password from the template inputs.
3. Submit the form. The browser stores secure, HTTP-only session cookies and redirects to the Home dashboard.
4. Open **Administration -> Dashboard**, **Users**, **Buckets**, **Activity**, and **Settings** to confirm the administrative views.

Password recovery uses the same input reconciliation path. Change `admin_password` in the template or workload configuration, restart the StatefulSet, and sign in with the new value. Sealos validation changed the password on a running PostgreSQL deployment, confirmed the new password returned HTTP 200, confirmed the old password returned HTTP 401, then restored the original value. The `/auth/reset-password` page exists, and its email delivery depends on an SMTP notifier; this template uses the filesystem notifier, so the deploy-time administrator input is the reliable recovery path.

MFA is available through TOTP. The template generates `APP__MFA_ENCRYPTION_KEY` and sets `APP__MFA_REQUIRED=false`, so each user can enroll a device from the account settings. Sessions are server-tracked, and logout or session revocation takes effect on the next request.

## Using Safebucket

- **Home**: shows recent activity, Quick Start steps, total files, and total buckets.
- **Buckets**: create a bucket with a name and optional description, open its Files, Activity, Trash, Members, Share links, and Settings tabs, and manage role-based membership.
- **Files**: upload through a presigned `PUT`, download through a presigned `GET`, create folders, preview supported file types, restore versions, add comments, and move items to trash.
- **Share links**: use Quick Share for selected files, a folder, or the whole bucket. Set a name, optional custom path, expiry date, view limit, and password. Anyone with the link can access the shared content without a Sealos account.
- **Activity**: review bucket-level and platform-level events for bucket creation, uploads, downloads, share creation, and share downloads.
- **Administration**: inspect the platform dashboard, all users, all buckets, global activity, and application settings.
- **Account security**: enroll TOTP MFA, review active sessions, revoke other sessions, and change account details.

The tested share flow created a custom path at `/shares/qa-share`, loaded the share page without a session, listed the shared file through `/api/v1/shares/qa-share/`, requested a presigned download URL, and downloaded an object whose SHA-256 matched the uploaded file.

## Storage and Database

The private object storage bucket holds file bytes, including every file version. The database holds users, buckets, memberships, file metadata, share links, comments, sessions, and audit records. Back up the database and the bucket together; a database backup without the bucket loses file content, and a bucket backup without the database loses names, ownership, and share definitions.

SQLite mode keeps the database on the `/app/data` volume. For a consistent snapshot, scale the StatefulSet to zero, snapshot the volume and the private bucket, then scale back to one. PostgreSQL mode keeps metadata in the KubeBlocks Cluster and keeps notification and activity files on `/app/data`. Use a logical dump for the database and snapshot the bucket at the same point:

```bash
kubectl exec -n <namespace> <postgres-pod> -- sh -c \
  'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" safebucket' \
  > safebucket.sql
```

The template stores notifications under `/app/data/notifications` and activity records under `/app/data/activity`. The 1Gi application volume covers those files in both database modes. File content grows in Sealos object storage and remains independent of the application volume size.

## Scaling

The template runs one Safebucket replica. SQLite mode requires the single writer on the ReadWriteOnce `/app/data` volume. PostgreSQL mode still writes notification and activity files to that ReadWriteOnce volume, so the tested deployment keeps one replica. Horizontal scaling requires shared activity and notification storage plus an external database, and the upstream provider system supports that design.

Vertical scaling is available from the workload resource card. The tested profile uses a `50m` CPU request, a `500m` CPU limit, a `51Mi` memory request, and a `512Mi` memory limit. Raise the CPU limit to `1` or `2` for a large team, and raise memory to `1024Mi` when audit volume, concurrent API traffic, or PostgreSQL connection buffers increase usage. Keep `512Mi` as the minimum memory limit because smaller tiers fail cold start.

Expand the `/app/data` volume from the StatefulSet volume claim or the Sealos volume resource card. Expand the PostgreSQL data volume when the metadata database grows. Object storage grows independently, and a bucket can hold objects far beyond the 1Gi application volume.

## Troubleshooting

### The Pod enters CrashLoopBackOff with exit code 137

Exit code 137 during cold start means the container exceeded its memory limit. The Safebucket Go process allocates a startup burst above its steady-state footprint; `128Mi` and `256Mi` limits produced `OOMKilled` in validation. Set the memory limit to `512Mi` and restart the StatefulSet.

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --previous
```

### The PostgreSQL path stalls before the application starts

Check the Cluster phase, the `pg-init` Job, the `wait-for-postgres` init container, and the `<app-name>-pg-conn-credential` Secret. The Job creates the `safebucket` database after PostgreSQL accepts connections. A missing Secret or a Cluster that stays in `Creating` keeps the application Pod in `Init`.

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
```

### Uploads or downloads fail while the interface works

Confirm that the `ObjectStorageBucket` exists, the `object-storage-key` and bucket-specific Secrets are present, and the browser can reach `https://objectstorageapi.<region>.sealos.run`. Presigned URLs use the external endpoint from the Secret. A private bucket correctly rejects unsigned requests with HTTP 403; use the application or a share link to obtain a signed URL.

```bash
kubectl get objectstoragebucket,secret -n <namespace>
kubectl logs -n <namespace> <app-name>-0 --since=10m
```

### The administrator password stops working

The seeded administrator password follows the `admin_password` input on every restart. Update the input or the `APP__ADMIN_PASSWORD` environment variable, complete the rollout, and retry with the exact email from `admin_email`. The old password returns HTTP 401 after the new value takes effect.

### A share link returns 403 or an empty page

Check the share link name, expiry date, view limit, and password setting under **Share links**. Use the public page at `/shares/<id>` for browsers and `/api/v1/shares/<id>/` for the API. The share API is public; bucket APIs still require an authenticated session.

### Getting Help

- [Safebucket documentation](https://docs.safebucket.io/)
- [Safebucket configuration reference](https://docs.safebucket.io/configuration/environment-variables)
- [Safebucket GitHub issues](https://github.com/safebucket/safebucket/issues)
- [Safebucket GitHub discussions](https://github.com/safebucket/safebucket/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

Safebucket is distributed under the [Apache License 2.0](https://github.com/safebucket/safebucket/blob/v0.9.3/LICENSE). This Sealos template is distributed under the templates repository license.
