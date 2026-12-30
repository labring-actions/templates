# Deploy and Host Another S3 Manager on Sealos

Another S3 Manager is a lightweight, self-hosted web file manager for existing AWS S3, MinIO, Cloudflare R2, Wasabi, and other S3-compatible buckets, with local user accounts, role-based bucket access, share links, an MCP server, and optional KubeBlocks PostgreSQL. This Sealos template runs version `1.7.0` as one StatefulSet replica with a `1Gi` persistent volume, an HTTPS Ingress, and a required `admin_password` input.

![Another S3 Manager official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/another-s3-manager/website-screenshot.webp)

## About Hosting Another S3 Manager

The template creates one Another S3 Manager StatefulSet, one `1Gi` ReadWriteOnce volume mounted at `/app/data`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The FastAPI server listens on port `8080` and serves the React file browser, sign-in page, Admin Console, REST API, `/health`, and `/mcp` from the same container. An init container initializes `/app/data/config.json` with an empty roles list on first boot, so the fresh deployment opens cleanly without attempting to resolve AWS credentials.

The application manages files inside existing buckets. It does not create or delete buckets, edit bucket policies, versions, lifecycle rules, or bucket encryption settings. S3 credentials are configured after deployment in **Admin Console → Roles** and stay on the server; the template itself provisions no S3 bucket and ships no storage provider credentials. The default database is SQLite under `/app/data`; setting the optional `enable_postgresql=true` input adds a single-replica KubeBlocks PostgreSQL 16.4.0 cluster and a one-time database initialization Job.

The template sets `COOKIE_SECURE=true` because Sealos publishes the application through HTTPS, generates a 64-character `JWT_SECRET_KEY`, and runs the Pod as non-root UID/GID `1001`. Live validation covered the login flow, empty-role onboarding, role creation in the Admin Console, authenticated configuration updates, SQLite persistence, and a separate KubeBlocks PostgreSQL deployment.

## Common Use Cases

- **Shared bucket access for teams**: Give several people browser access to selected buckets without distributing long-lived AWS access keys.
- **Multi-cloud S3 file browsing**: Connect AWS S3, MinIO, Cloudflare R2, Wasabi, and other S3-compatible endpoints through separate roles in one interface.
- **Safe day-to-day object operations**: Browse folders in table or grid view, preview files, upload and download, copy share links, move objects, and control whether deletion is allowed.
- **AI agent access through MCP**: Create per-user MCP tokens so coding and desktop AI agents browse the same roles and buckets as the token owner.
- **Private self-hosted lab storage console**: Start with one StatefulSet and `1Gi` local metadata storage, then optionally move user accounts, grants, and tokens to KubeBlocks PostgreSQL.

## Dependencies for Another S3 Manager Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `2` CPU and `128Mi` memory limits.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/app/data`.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination and secure session cookies.
- At least one reachable S3-compatible storage endpoint and credentials authorized for the buckets you intend to manage.
- A modern browser with JavaScript enabled for the React file browser, Admin Console, and role editor.
- If `enable_postgresql=true`, capacity for a KubeBlocks PostgreSQL 16.4.0 cluster with `500m` CPU, `512Mi` memory, and a `1Gi` claim.

### Deployment Dependencies

- [Another S3 Manager official documentation](https://kruchenburger.github.io/another-s3-manager/) - Product overview, feature scope, and operational guides.
- [Another S3 Manager GitHub repository](https://github.com/kruchenburger/another-s3-manager) - Source code, release history, issues, and changelog.
- [Another S3 Manager v1.7.0 README](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/README.md) - Features, environment variables, authentication, IAM policy, and MCP overview.
- [Quick start guide](https://kruchenburger.github.io/another-s3-manager/quick-start/) - First login, initial bucket connection, and admin password behavior.
- [Storage provider guide](https://kruchenburger.github.io/another-s3-manager/providers/) - Role types, MinIO configuration, endpoints, and least-privilege AWS policies.
- [Users, roles, and permissions](https://kruchenburger.github.io/another-s3-manager/users-roles-permissions/) - Bucket restrictions, grants, deletion control, and access troubleshooting.
- [Database guide](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/docs/database.md) - SQLite defaults, PostgreSQL and MySQL requirements, migrations, and backups.
- [MCP documentation](https://kruchenburger.github.io/another-s3-manager/mcp/) - Token creation, client setup, permissions, and security model.
- [Official Docker Compose example](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/docker-compose.example.yml) - Published GHCR image, port `8080`, `/app/data` volume, and required secrets.
- [Official Dockerfile](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/Dockerfile) - Python 3.13 runtime, UID/GID `1001`, `/app/data`, and health check definition.
- [Another S3 Manager license](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/LICENSE) - MIT license text.
- [Another S3 Manager GitHub issues](https://github.com/kruchenburger/another-s3-manager/issues) - Upstream bug reports and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/another-s3-manager`)**: Defines the English and Chinese metadata, official website, GitHub repository, icon, website screenshot, categories `storage` and `tool`, generated `app_name` and `app_host`, a generated 64-character `jwt_secret_key`, the required `admin_password` input, and the optional `enable_postgresql` boolean input with default `'false'`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad min/max replica annotations set to `1`, a stable StatefulSet identity, and one main container named after the generated application name. The StatefulSet carries the tested resource annotation and keeps the ReadWriteOnce data claim attached to the same workload across Pod replacement.
- **First-boot init container (`init-config`)**: Uses the same pinned application image as a non-root UID/GID `1001` process, mounts the application data claim at `/app/data`, and writes `{"roles":[]}` to `/app/data/config.json` only when that file does not exist. The write uses `umask 077` and an atomic rename, producing a `0600` configuration file without overwriting later administrator edits.
- **Optional PostgreSQL wait init container (`wait-for-postgresql`)**: Emitted only when `enable_postgresql=true`. It uses the PostgreSQL 16.4 Alpine client image, runs as UID/GID `70`, and polls the KubeBlocks `asm` database for up to five minutes before the application container starts.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/kruchenburger/another-s3-manager:1.7.0@sha256:07e22c17a04e20f9716b03f14b592eeedbba509df89be8957b329fdf2bb27987`, listens on `8080/tcp` with the named `http` port, runs as UID/GID/fsGroup `1001`, and serves the web UI, Admin Console, `/api/*`, `/health`, and `/mcp`.
- **Persistent volume claim (`vn-appvn-data-${{ defaults.app_name }}-0`)**: The `volumeClaimTemplates` entry named `vn-appvn-data` requests `1Gi` ReadWriteOnce from `openebs-backup`, carries the standard app and Launchpad labels, and mounts at `/app/data`. It stores `config.json`, the SQLite database in the default branch, and any locally generated signing material if `JWT_SECRET_KEY` is removed.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `8080`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, 64k header and proxy buffers, 300-second read and send timeouts, and 30-day caching for scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links the generated HTTPS address and `logo.svg` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Optional KubeBlocks PostgreSQL resources**: When `enable_postgresql=true`, the template also emits a single-replica PostgreSQL `16.4.0` `Cluster` named `${{ defaults.app_name }}-pg` (KubeBlocks automatically manages least-privilege database pod RBAC and cleans it up with the cluster). A `pg-init` Job waits for PostgreSQL, checks for the `asm` database, and creates it idempotently before the application starts. The main container receives `DATABASE_URL` from the KubeBlocks credential secret.
- **Runtime inventory**: With the default SQLite branch, the template creates one StatefulSet, one Pod, one `1Gi` PVC, one init container, one Service, one Ingress, and one App entry. Setting `enable_postgresql=true` adds one KubeBlocks Cluster with a `1Gi` claim, one Job, and the `wait-for-postgresql` init container. The template creates no ObjectStorageBucket, MinIO server, Redis, cache, or custom Secret.

**Configuration:**

- **Image and runtime variables**: Pins `ghcr.io/kruchenburger/another-s3-manager:1.7.0@sha256:07e22c17a04e20f9716b03f14b592eeedbba509df89be8957b329fdf2bb27987` with `imagePullPolicy: IfNotPresent`. Sets `PORT=8080`, `DATA_DIR=/app/data`, `S3_FILE_MANAGER_CONFIG=/app/data/config.json`, `APP_VERSION=1.7.0`, `COOKIE_SECURE=true`, `ADMIN_PASSWORD` from the required input, and `JWT_SECRET_KEY` from the generated 64-character default.
- **Admin credential input**: `admin_password` is required and has no default. Use 8-72 characters containing uppercase and lowercase letters and a digit to match the template contract and the application's default password policy. The environment variable seeds the built-in `admin` user on first startup; changing the input and restarting re-applies it until the password is changed in the web UI or reset CLI, after which the database value takes precedence.
- **Empty initial role list**: The `init-config` container writes `{"roles":[]}` only when `/app/data/config.json` is missing. This replaces the upstream default single `Default` role, which otherwise attempts to resolve an AWS credential chain on first page load in a cluster with no AWS credentials. Configuration is never overwritten on restart, and later roles created in **Admin Console → Roles** are persisted to `config.json`.
- **Database modes**: With `enable_postgresql=false` (the default), `DATABASE_URL` is unset and the application stores users, role grants, bans, tokens, and sessions in `/app/data/another_s3_manager.db` with `SQLITE_JOURNAL_MODE=wal`. With `enable_postgresql=true`, the template creates a KubeBlocks PostgreSQL `16.4.0` database named `asm`, waits for it, and injects a composed `DATABASE_URL`; `/app/data` remains mounted for `config.json`.
- **S3 connections are external**: No bucket or S3 credential is provisioned by the template. After login, open **Admin Console → Roles → Add role** and select AWS credential chain (`default`), named AWS profile (`profile`), STS assume role (`assume_role`), static access key and secret (`credentials`), or other S3-compatible service (`s3_compatible`). A role can specify `allowed_buckets`, SSE settings, `allow_delete`, and an explicit endpoint for MinIO, R2, Wasabi, or another compatible provider.
- **Authentication boundary**: Successful login sets an `httpOnly`, `Secure`, `SameSite=Strict` JWT cookie. Mutating API requests require the `X-CSRF-Token` value returned by authenticated `GET /api/me`. Unauthenticated `GET /api/me` returns HTTP `401`, a correct login returns HTTP `200`, a wrong password returns HTTP `401`, and an unknown API route returns HTTP `404`. Non-admin usernames are banned for one hour after three failed sign-ins within one hour; `admin` is exempt, so protect the public endpoint with strong credentials or an additional proxy policy.
- **Health probes**: Startup, readiness, and liveness call `GET /health` on the named `http` port. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod runs as non-root UID/GID/fsGroup `1001` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`. Both init containers and the main container apply restricted-compatible security settings.
- **Ingress and upload limits**: The Ingress sets `proxy-body-size: 32m`. The application's admin-editable `max_file_size` defaults to `100MiB` (`104857600` bytes). Uploads through the Sealos Ingress are therefore capped at `32MiB` until both `nginx.ingress.kubernetes.io/proxy-body-size` and the application upload limit are raised deliberately.
- **Persistence layout**: `/app/data` stores `config.json` and, in SQLite mode, `another_s3_manager.db` plus WAL files. In PostgreSQL mode, database tables live in the KubeBlocks claim while `/app/data/config.json` remains on the application claim. S3 objects stay in the external provider and are never copied into the Pod.
- **Metrics and logs**: The image exposes `/metrics` for Prometheus and logs to stdout for `kubectl logs`. `METRICS_PASSWORD` is unset in the template, so `/metrics` is reachable through the public Ingress; set `METRICS_PASSWORD` on the StatefulSet and restart the Pod if metrics should require HTTP Basic authentication. The template does not configure OIDC or an external identity provider.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Another S3 Manager StatefulSet | 200m | 2 | 12Mi | 128Mi | 1Gi ReadWriteOnce |
| `init-config` init container | 50m | 500m | 12Mi | 128Mi | Uses application claim |
| Optional PostgreSQL `Cluster` | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |
| Optional `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| Optional `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |

Live Sealos tuning on 2026-12-18 rolled the main container from cold start through `/health`, `/`, `/login`, unauthenticated `/api/me` (`401`), wrong-password login (`401`), correct `admin` login (`200`), `/api/me`, `/api/config`, `/api/config/export`, a role create/restore cycle through `POST /api/config`, `/api/app-info`, missing-route `404`, re-login, and a 77-second stability window. The `500m / 128Mi` tier exceeded CPU headroom and reached `25.27%` CFS throttling; the `1 / 128Mi` tier saturated at `1.0072` cores with `1.83%` throttle. The selected `2 / 128Mi` tier, with `200m / 12Mi` requests, recorded a `1.0152`-core sampled peak (`50.8%` of the 2-core limit), `0%` CFS throttling, a `96.07Mi` memory peak, zero OOM kills, zero restarts, and zero error tracebacks. A separate live deployment with `enable_postgresql=true` created the KubeBlocks PostgreSQL 16.4.0 cluster, completed `pg-init`, connected to `asm`, ran migrations, and completed admin login with no Pod errors.

## Why Deploy Another S3 Manager on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, persistent storage, public HTTPS, and operations layer for a private S3 management console:

- **One-click deployment**: Create the StatefulSet, persistent claim, Service, TLS Ingress, App entry, and optional KubeBlocks PostgreSQL cluster from one template.
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, Pod recovery, and database cluster health.
- **Public HTTPS access**: Receive a certificate-backed hostname for the React UI, secure cookies, MCP endpoint, and API without maintaining a separate ingress stack.
- **Persistent storage**: Keep account data, sessions, roles in `config.json`, and optional PostgreSQL data on managed claims that survive Pod replacement.
- **Pay-as-you-go resources**: Start from the measured `200m / 12Mi` requests and `2 / 128Mi` limits, then raise CPU, memory, or storage as repositories grow.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, Ingress health, and optional KubeBlocks resources inside the same Sealos workspace and resource cards.

## Deployment Guide

1. Open the [Another S3 Manager template](https://sealos.io/products/app-store/another-s3-manager) and click **Deploy Now**.
2. Enter a strong `admin_password` of 8-72 characters containing uppercase and lowercase letters and a digit. Keep `enable_postgresql` disabled for the single-container SQLite deployment, or enable it to provision KubeBlocks PostgreSQL 16.4.0.
3. Keep the generated application name and public host, then submit the deployment. A typical deployment completes in 2-3 minutes.
4. Use Canvas to follow the StatefulSet, Pod, PVC, Service, Ingress, and App resources. If PostgreSQL was enabled, also watch the `Cluster` and `pg-init` Job.
5. Wait for the StatefulSet Pod to report `1/1 Running` with zero restarts and the `1Gi` application claim to report `Bound`. In PostgreSQL mode, wait for the KubeBlocks cluster and initialization Job to finish first.
6. Open the App card or generated `https://<app-host>.<Sealos domain>` address.
7. Sign in at `/login` with username `admin` and the exact `admin_password` supplied during deployment.
8. On first login, the home page shows **Pick a role to get started** and **No roles assigned** until an S3 connection exists. Click the **Open admin console** icon, open **Roles**, and click **Add role**.
9. Choose a role type: **Static access key + secret** for direct AWS keys, **Other S3-compatible service** for MinIO, Cloudflare R2, Wasabi, or another endpoint, or one of the AWS chain/profile/STS options when matching credentials are injected into the container. Enter the role name, credentials, endpoint when required, optional allowed buckets, and deletion policy, then review and save.
10. Return to files, select the new role in the sidebar, and confirm the expected buckets and objects appear. Create users and grants under **Admin Console → Users**, manage bans under **Bans**, and issue agent tokens under **MCP Tokens**.
11. Run the health and permission checks below and inspect the Pod log for repeated tracebacks or OOM kills. Before storing production configuration, confirm PVC health and establish a backup routine.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. Unauthenticated visitors are redirected to `/login`, where the form asks for **Username** and **Password**. The built-in administrator username is `admin`. Its password comes from the required `admin_password` deployment input and is injected as `ADMIN_PASSWORD`; the template ships no fixed default password.

Use a password that is 8-72 characters long and contains at least one uppercase letter, one lowercase letter, and one digit. On first startup, Another S3 Manager creates the `admin` account with this value. Changing `admin_password` and restarting the StatefulSet applies the new value until the password is changed in the web UI or reset CLI; after a UI or CLI change, the database value takes precedence.

1. Open `https://<app-host>.<Sealos domain>/login`.
2. Enter `admin` and the deployment's `admin_password`, then click **Sign in**.
3. A wrong password stays on the sign-in page and returns HTTP `401`. A correct login opens the file browser and shows the roles sidebar.
4. With the default first-boot configuration, no S3 role exists yet. Open **Admin Console → Roles → Add role** and create at least one connection before browsing buckets.
5. After saving a role, return to files and choose it in the sidebar. Add additional accounts in **Admin Console → Users** and grant them roles as needed.

To change the admin password, open the user menu and use the password-change flow, or use the Admin Console. To reset a lost password from inside the container:

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password
```

For non-interactive automation, pass a new value and `--yes`; avoid placing secrets in shell history:

```bash
kubectl -n <namespace> exec -T statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password '<new-password>' --yes
```

The reset command enforces the configured password policy, truncates bcrypt input at 72 bytes, and recreates `admin` if it was deleted. If you intentionally want the deployment environment to overwrite a UI-managed password, set `ADMIN_PASSWORD_FORCE=1` for one restart with the desired `ADMIN_PASSWORD`, then remove the force flag. Logs state whether the environment value or the database value is authoritative.

## Using Another S3 Manager

### Roles, storage connections, and permissions

Open **Admin Console → Roles**. The role editor offers five connection types:

- **AWS credential chain (`default`)**: Uses the AWS SDK default credential chain available inside the container.
- **Named AWS profile (`profile`)**: Reads a named profile from mounted `~/.aws/credentials` or `~/.aws/config` files.
- **STS assume role (`assume_role`)**: Calls STS with the base credential chain to assume a role ARN.
- **Static access key + secret (`credentials`)**: Stores an access key ID, secret access key, and optional region in `config.json`.
- **Other S3-compatible service (`s3_compatible`)**: Requires an `endpoint_url` and supports SSL verification and path-style addressing for MinIO, R2, Wasabi, and similar services.

Every role can restrict access to a list of buckets through `allowed_buckets`, enable server-side encryption (`SSE-S3`, `SSE-KMS`, or SSE-C environment variables), and disable deletion with `allow_delete: false`. Disabling deletion still permits overwriting existing objects. Access is granted per role and per bucket; prefix-level restrictions are not supported. The template starts with an empty role list, so creating a role is the required first step after login.

### Browsing, uploads, share links, and MCP

After a role is saved, choose it in the sidebar to list accessible buckets and browse files in table or grid view. The web UI supports image, video, PDF, and text previews, single-file, multi-file, and folder uploads, downloads, folder creation, copy/move/rename operations, bulk selection, server-side prefix search, and time-limited presigned share links. The default upload limit in the image is `100MiB`; the Sealos Ingress currently caps request bodies at `32MiB`, so adjust both limits for larger uploads.

Because S3 has no native rename or move, Another S3 Manager copies objects and then deletes the source with progress tracking. Very large folders beyond `MOVE_MAX_OBJECTS` should be moved with the AWS CLI. Create per-user MCP tokens under **Admin Console → MCP Tokens** or the user menu and configure agents against `https://<app-host>.<Sealos domain>/mcp`; tokens inherit the owner's role and bucket permissions. Users, bans, tokens, and grants are managed under **Admin Console → Users**, **Bans**, and **MCP Tokens**.

Live validation exercised the admin login, the empty-role landing state, the **Roles → Add role** wizard, role creation and removal through the configuration API, authenticated `/api/me` and `/api/config`, and a PostgreSQL-backed deployment. External S3 bucket reads and uploads were not exercised because the template provisions no S3 credentials; connect your own provider and confirm one known object before production use.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/me
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/definitely-missing
```

`/health` returns HTTP `200`. Unauthenticated `GET /api/me` returns HTTP `401`, and an unknown API route returns HTTP `404`. These responses are expected; inspect the Pod log for repeated `Traceback`, `500 Internal Server Error`, `NoCredentialsError`, or OOM signals after login and role operations:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

A healthy startup log shows the Alembic schema revision, either `database: sqlite at /app/data/another_s3_manager.db` or `database: postgresql 16.4 at .../asm`, `Application startup complete`, and `Uvicorn running on http://0.0.0.0:8080`. Healthy login traffic shows `POST /api/login` returning `200` and `GET /api/me` returning `200`; unauthenticated visits before login produce expected `401` lines for `/api/me`.

## Data Persistence and Backup

All application metadata lives on the `1Gi` ReadWriteOnce claim at `/app/data` when using SQLite: `config.json` stores roles and global settings, and `another_s3_manager.db` stores users, grants, bans, tokens, and sessions. In PostgreSQL mode, `config.json` remains under `/app/data`, while the database tables live in the KubeBlocks PostgreSQL `1Gi` claim. S3 object data stays in your provider.

Back up `/app/data/config.json` and the database together:

- For SQLite, wait for active moves to finish, stop the StatefulSet, and copy `/app/data`, or use `sqlite3 .backup` for a live consistent copy. Copying the running database file directly can miss WAL changes.
- For PostgreSQL, take a `pg_dump` of the `asm` database or snapshot the KubeBlocks `1Gi` claim with the cluster's volume snapshot mechanism, and also back up `/app/data/config.json`.
- Preserve the application name, image digest, and `JWT_SECRET_KEY` if you need existing sessions to remain valid. Keep backups private because `config.json` contains S3 credentials.
- Deploying with a new application name creates a new empty claim; reusing the same name reuses the claim and its metadata.

The `1Gi` claim is sized for configuration and metadata, not user files. Monitor PVC growth if you add many MCP tokens or accounts, and expand the claim through its StorageClass before it fills.

## Scaling

This template intentionally fixes Another S3 Manager to one replica through `spec.replicas: 1` and matching Launchpad min/max replica annotations. Move jobs live in memory even when PostgreSQL is enabled, the default database is SQLite, and the application claim is ReadWriteOnce, so multiple replicas would split job state, compete for local configuration, and risk inconsistent operations. Keep one replica and scale vertically; the optional KubeBlocks database is also single-replica in this template.

Adjust the StatefulSet through the Sealos resource card or `kubectl set resources`, changing one Sealos ladder step at a time. The measured low-load profile is `requests: cpu 200m, memory 12Mi` and `limits: cpu 2, memory 128Mi`. Live tuning showed that `500m / 128Mi` exceeded CPU headroom and reached `25.27%` CFS throttling, while `1 / 128Mi` saturated at `1.0072` cores, so keep `2` CPU for cold-start headroom. After every change, roll out a fresh Pod and repeat login, configuration, role, health, log, OOM, CFS, and 60-second stability checks. Raise memory to `256Mi` or higher if future releases add background workers or larger request bodies. Expand the `1Gi` claim only after a backup; S3 bucket growth is handled by your storage provider rather than this PVC.

## Troubleshooting

### Sign-in fails or the admin password is lost

Confirm the username is `admin` and the password matches the required 8-72 character value with uppercase, lowercase, and a digit. Check whether the password was previously changed in the UI or CLI, because the database value then takes precedence over `ADMIN_PASSWORD`. Reset from inside the container with:

```bash
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -m another_s3_manager.reset_admin_password
```

If you want to reapply the deployment input, add `ADMIN_PASSWORD_FORCE=1` with the intended `ADMIN_PASSWORD` for one restart, then remove the force flag. Inspect logs for a clear statement of whether the environment or database password is authoritative. Wrong passwords and disabled or banned non-admin accounts intentionally return the same HTTP `401` response.

### The home page shows "No roles assigned"

This is the expected state after the template's first-boot initialization creates an empty role list. Open the **Open admin console** icon, go to **Roles**, and click **Add role**. Choose a connection type, enter credentials and bucket restrictions, and save. Return to files and select the new role in the sidebar. When a role has no `allowed_buckets` list, the credentials must be able to call `s3:ListAllMyBuckets`; specify the allowed bucket names when using restricted or R2 credentials.

### Buckets do not load, or the log reports `NoCredentialsError`

An AWS credential-chain (`default`) role expects ambient AWS credentials inside the Pod, and a named profile expects mounted AWS files. A Sealos deployment with no AWS environment credentials therefore produces `NoCredentialsError` if you select that role. Use **Static access key + secret** or **Other S3-compatible service** with explicit credentials, or inject the required AWS environment and profile files and restart the Pod. For MinIO, use the S3 API port and a host reachable from both the Pod and recipients of share links. If the log reports `ENDPOINT_NOT_ALLOWED`, review the storage endpoint policy and allow the intended origin.

### Uploads fail with HTTP 413 or shared links do not open

The Ingress limits request bodies to `32m`, while the application's `max_file_size` defaults to `100MiB`. For files between those values, raise `nginx.ingress.kubernetes.io/proxy-body-size` and the admin `max_file_size` consistently, then retry. For larger files, update both limits and account for multipart overhead. A presigned link goes directly to the S3 endpoint rather than proxying through Another S3 Manager, so the recipient must be able to reach the configured endpoint and the temporary session or key must remain valid for the link's lifetime.

### Optional PostgreSQL startup stalls or `pg-init` fails

Inspect the KubeBlocks cluster, Job, and wait init container:

```bash
kubectl -n <namespace> get cluster,job,pod,pvc
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=200
kubectl -n <namespace> describe pod <app-pod-name>
```

The application waits up to five minutes for PostgreSQL and the Job retries database creation until the service is ready. Confirm the `openebs-backup` StorageClass is available, the PostgreSQL `Cluster` reaches `Running`, and the credential Secret exists. If the database is not empty or contains a different schema, restore a consistent backup or use a new database; `pg-init` only creates the `asm` database when it is absent. Avoid changing the application container to a `DATABASE_URL` with unescaped reserved characters.

### PVC stays Pending or `/app/data` is not writable

Check the claim and its StorageClass:

```bash
kubectl -n <namespace> get pvc
kubectl -n <namespace> describe pvc <pvc-name>
```

The template requests `1Gi` ReadWriteOnce from `openebs-backup` and runs all containers with matching UID/GID `1001` and `fsGroup: 1001`. If you customize the security context or image user, keep `/app/data` writable by the running identity. Do not delete the application claim to fix a mount issue because it stores `config.json` and database state; a new application name also creates a new empty claim.

### Pod is OOMKilled, restarts, or is throttled during cold start

Inspect events and the last container state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

The selected `2` CPU / `128Mi` limit profile passed the full validation with zero OOM kills and zero restarts. `500m / 128Mi` failed CPU headroom with `25.27%` CFS throttling, and `1 / 128Mi` saturated at `1.0072` cores. Restore `requests: cpu 200m, memory 12Mi` and `limits: cpu 2, memory 128Mi` if you need to return to the tested baseline. If you add larger uploads, higher concurrency, or future extensions, raise one ladder step at a time and repeat the 60-second stability window.

### Expected 401 and 404 responses or suspicious admin access

Unauthenticated `GET /api/me` returns `401`, wrong-password `POST /api/login` returns `401`, and an unknown API path returns `404`; these are normal. Repeated real `500` responses, tracebacks, or OOM kills require investigation. Because `/metrics` is open while `METRICS_PASSWORD` is unset, add `METRICS_PASSWORD` to the StatefulSet and restart the Pod if metrics should be protected. Also review **Admin Console → Bans** and `/app/data/config.json` for unexpected roles or endpoint URLs; only cluster administrators and the owner of the claim should access that configuration because it contains S3 secrets.

### Getting Help

Review the [official documentation](https://kruchenburger.github.io/another-s3-manager/), the [v1.7.0 README](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/README.md), the [FAQ](https://kruchenburger.github.io/another-s3-manager/faq/), and the [GitHub issues](https://github.com/kruchenburger/another-s3-manager/issues). When reporting an issue, include the deployment namespace, image digest, Pod status, recent redacted logs, database mode, role type, and exact HTTP status or error code.

## License

Another S3 Manager is released under the [MIT License](https://github.com/kruchenburger/another-s3-manager/blob/v1.7.0/LICENSE), copyright 2025 kruchenburger. Review the upstream license and the terms of any S3 provider, identity provider, or MCP client you connect before redistributing or using this template in production.
