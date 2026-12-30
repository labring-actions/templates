# Deploy and Host Securo on Sealos

Securo is an open-source personal finance manager for individuals, families, and small businesses. This Sealos template runs the official Securo 0.26.0 backend and frontend images with KubeBlocks PostgreSQL 16.4, Redis 7.2.7 with Sentinel, persistent storage, optional private Sealos object storage, HTTPS ingress, and first-user administrator setup.

![Securo official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/securo/website-screenshot.webp)

## About Hosting Securo

Securo brings accounts, transactions, budgets, goals, invoices, assets, recurring rules, and multi-currency reporting into one self-hosted workspace. Its web interface supports manual entry, CSV exports, file imports, workspaces with roles, passkeys, and optional bank connections or AI agents when those upstream capabilities are enabled. The database, sessions, and financial records remain inside your own Sealos namespace.

This template deploys the official Securo backend as a single StatefulSet replica with separate Uvicorn, Celery worker, and Celery Beat containers. It connects to a KubeBlocks PostgreSQL 16.4 instance with pgvector enabled and a KubeBlocks Redis 7.2.7 cluster with Sentinel, runs database and migration Jobs before startup, and publishes the Nginx frontend and `/api` backend through one TLS-enabled Ingress. A 1Gi ReadWriteOnce volume at `/app/data/backups` stores persistent backup state and the Celery Beat schedule file.

Uploaded transaction attachments use one of two validated storage modes. By default, `enable_s3_storage=false` provisions a 1Gi ReadWriteOnce volume at `/app/data/attachments`. Setting `enable_s3_storage=true` removes that volume and creates a private Sealos `ObjectStorageBucket` instead, while the application still serves authenticated downloads through its own attachment API. The first account created at `/setup` becomes the instance administrator and workspace owner; no administrator password is pre-seeded in the template.

## Common Use Cases

- **Personal budgeting**: track checking accounts, cards, spending categories, monthly budgets, savings goals, and recurring bills in one private workspace.
- **Household or small-business finance**: share a workspace with partners or team members, assign roles, and keep separate accounts and reporting periods organized.
- **Multi-currency bookkeeping**: record transactions in different currencies, review exchange-rate conversions, and export transaction data as CSV for accounting.
- **Receipt and document retention**: attach receipts, invoices, PDFs, or images to transactions and keep them for later review or export.
- **Privacy-focused self-hosting**: run the complete application stack on Kubernetes infrastructure you control, with PostgreSQL, Redis, and attachments persisted inside the deployment namespace.

## Dependencies for Securo Hosting

The template supplies the pinned Securo backend and frontend images, a StatefulSet with three application containers, an init container, two initialization Jobs, a KubeBlocks PostgreSQL 16.4 cluster, a KubeBlocks Redis 7.2.7 replication cluster with Sentinel, a Deployment, two Services, an Ingress, a Sealos App entry, one backup volume, three database volumes, and either a local attachment volume or a private object storage bucket. The default local-storage profile reserves 5Gi of ReadWriteOnce storage; enabling S3 storage reserves 4Gi of volumes plus the private bucket.

The deployment requires a namespace with KubeBlocks PostgreSQL and Redis operators plus the `openebs-backup` storage class. Public HTTPS access terminates at the Sealos Ingress, and the browser reaches the frontend and backend through the generated `<app-host>.<Sealos domain>` address. Core finance workflows need no external API key. Optional capabilities such as email delivery, bank synchronization, plugins, and AI agents are disabled in this template and can require outbound access and third-party credentials when enabled upstream.

### Deployment Dependencies

- [Securo official website](https://www.usesecuro.com/) - Product overview, self-hosting entry point, roadmap, and mobile client links
- [Securo documentation](https://docs.usesecuro.com/) - Installation, configuration, features, and operations guides
- [Docker deployment guide](https://docs.usesecuro.com/docs/deployment/docker/) - Docker Compose setup, environment variables, and S3 attachment storage guidance
- [Securo GitHub repository](https://github.com/securo-finance/securo) - Source code, releases, issues, and contribution guides
- [Official production Compose file](https://github.com/securo-finance/securo/blob/v0.26.0/docker-compose.prod.yml) - Image references, environment variables, dependencies, and startup commands used by this template
- [Securo 0.26.0 release](https://github.com/securo-finance/securo/releases/tag/v0.26.0) - Upstream release pinned by this template
- [Securo Helm chart on Artifact Hub](https://artifacthub.io/packages/helm/securo/securo) - Official Kubernetes Helm packaging and deployment reference
- [Securo backend container package](https://github.com/securo-finance/securo/pkgs/container/securo-backend) - Published backend image tags and digests
- [Securo frontend container package](https://github.com/securo-finance/securo/pkgs/container/securo-frontend) - Published frontend image tags and digests
- [Securo GitHub issues](https://github.com/securo-finance/securo/issues) - Upstream defect reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and Kubernetes operations guides

## Implementation Details

**Architecture Components:**

- **Backend StatefulSet (`${{ defaults.app_name }}`)**: one replica running the Securo backend image in three containers: the Uvicorn API server (`${{ defaults.app_name }}`) on port `8000/tcp`, `celery-worker` for background jobs, and `celery-beat` for scheduled tasks.
- **`wait-for-schema` init container**: runs `alembic current --check-heads` in a retry loop and holds application startup until the migration Job has applied the expected schema head.
- **`${{ defaults.app_name }}-migrate` Job**: runs `alembic upgrade head` with the backend image and database settings, retries failed attempts, and exits successfully before the StatefulSet serves traffic.
- **`${{ defaults.app_name }}-pg-init` Job**: waits for the KubeBlocks PostgreSQL cluster, creates the `securo` database when absent, and enables the `vector` extension through an idempotent retry loop.
- **KubeBlocks PostgreSQL 16.4 cluster (`${{ defaults.app_name }}-pg`)**: one PostgreSQL instance with `KB_EMBEDDED_PGVECTOR=on`, a 1Gi ReadWriteOnce data volume mounted at `/home/postgres/pgdata`, and connection credentials stored in the generated `${{ defaults.app_name }}-pg-conn-credential` Secret. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster.
- **KubeBlocks Redis 7.2.7 cluster (`${{ defaults.app_name }}-redis`)**: a replication cluster with one `redis` component and one `redis-sentinel` component, each backed by a 1Gi ReadWriteOnce volume at `/data` on `openebs-backup`. Redis password credentials come from the generated `${{ defaults.app_name }}-redis-redis-account-default` Secret, and KubeBlocks automatically manages least-privilege pod RBAC.
- **Attachment storage (`enable_s3_storage`)**: when `false`, a 1Gi ReadWriteOnce PVC named `${{ defaults.app_name }}-attachments` is mounted at `/app/data/attachments` in the backend, worker, and beat containers. When `true`, the PVC and mounts are omitted and a private `ObjectStorageBucket` named `${{ defaults.app_name }}-private` stores attachment objects.
- **Backups volume (`vn-appvn-datavn-backups`)**: a 1Gi ReadWriteOnce PVC created from the StatefulSet `volumeClaimTemplates`, mounted at `/app/data/backups` in all three application containers. It stores the Celery Beat schedule file at `/app/data/backups/celerybeat-schedule` and backup state across Pod replacement.
- **Frontend Deployment (`${{ defaults.app_name }}-frontend`)**: one Nginx replica on port `8080/tcp`, running as UID and GID `101`, serving the built Securo web application and forwarding backend traffic through `BACKEND_URL=http://${{ defaults.app_name }}.${{ SEALOS_NAMESPACE }}.svc.cluster.local:8000`.
- **Application Services**: `${{ defaults.app_name }}` exposes `8000/tcp` for the backend, and `${{ defaults.app_name }}-frontend` exposes `80/tcp` for Nginx. Both are ClusterIP Services selected by the corresponding workload labels.
- **Root Ingress (`${{ defaults.app_name }}-frontend`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, routing `/` to the frontend Service on port `80` and `/api` to the backend Service on port `8000`. It sets a `32m` request-body limit, 64k buffers, disabled proxy buffering, HTTP/1.1 upstream, 300-second read and send timeouts, TLS redirect, and 30-day static asset caching.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS URL from Launchpad and Desktop with the Securo logo.

**Configuration:**

- **Backend image**: `ghcr.io/securo-finance/securo-backend:0.26.0@sha256:7e7026fcad20e18deefb5a33f47af3e38b7bf470862284aa78f0c56dcd153a39`.
- **Frontend image**: `ghcr.io/securo-finance/securo-frontend:0.26.0@sha256:63a44fad655c4d9913708ae24bb5beeb925bbfff65fab90531e5dda65d5f82d6`.
- **Generated defaults**: `app_name` and `app_host` use `securo-<random>`; `securo_secret_key` generates a random 64-character value and is injected as `SECRET_KEY` with `REQUIRE_SECRET_KEY=true`.
- **Attachment storage input**: `enable_s3_storage` is an optional boolean input with default `'false'`. The `false` branch sets `STORAGE_PROVIDER=local` and `STORAGE_LOCAL_PATH=/app/data/attachments`. The `true` branch sets `STORAGE_PROVIDER=s3`, reads the bucket name from Secret `object-storage-key-<namespace>-<app_name>-private`, reads access key, secret key, and external endpoint from Secret `object-storage-key`, and uses `STORAGE_S3_ENDPOINT_URL=https://<external-endpoint>`, `STORAGE_S3_REGION=us-east-1`, path-style addressing, and HTTPS.
- **Database connection**: `DATABASE_URL` connects to PostgreSQL using host, port, user, and password from `${{ defaults.app_name }}-pg-conn-credential` with database `securo`. The template sets `DB_POOL_SIZE=5`, `DB_MAX_OVERFLOW=10`, `DB_FORCE_CUSTOM_PLANS=true`, and `DB_JIT=off`.
- **Redis connection**: `REDIS_URL` connects to `${{ defaults.app_name }}-redis-redis-redis.${{ SEALOS_NAMESPACE }}.svc.cluster.local:6379/0` with the password from `${{ defaults.app_name }}-redis-redis-account-default`.
- **Backend runtime**: `uvicorn app.main:app --host 0.0.0.0 --port 8000`; `TZ=Asia/Shanghai`, `PYTHONUNBUFFERED=1`, `PYTHONDONTWRITEBYTECODE=1`, `DEBUG=false`, `FRONTEND_URL=https://<app-host>`, `LOCAL_AUTH_ENABLED=true`, `REGISTRATION_ENABLED=true`, `EMAIL_ENABLED=false`, `PLUGINS_ENABLED=false`, and `AGENTS_ENABLED=false`.
- **Proxy and optional runtime settings**: `TRUSTED_PROXY_HOPS=1`, `TRUSTED_PROXY_NETWORKS=127.0.0.0/8,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7`, `BACKUP_STORAGE_SHARED=true`, `FX_SYNC_MODE=on_demand`, `TESOURO_DIRETO_ENABLED=true`, and `PERFORMANCE_BENCHMARKS_ENABLED=true`.
- **Celery worker and Beat**: `celery -A app.worker worker --loglevel=info --concurrency=2` runs background work. `celery -A app.worker beat --loglevel=info --schedule=/app/data/backups/celerybeat-schedule` keeps the scheduler file on the writable backups volume.
- **Frontend environment**: `BACKEND_URL` points to the backend Service, `FRONTEND_URL` uses the generated public host, `TZ=Asia/Shanghai`, and `NGINX_CLIENT_MAX_BODY_SIZE=30m` caps upstream request bodies.
- **Ports and routes**: the backend listens on `8000/tcp`; Nginx listens on `8080/tcp` behind Service port `80/tcp`. The public URL is `https://<app-host>` with `/` served by the frontend and `/api` forwarded to the backend.
- **Persistence**: `/app/data/backups` is a 1Gi ReadWriteOnce volume on `openebs-backup`. Local attachment mode adds a 1Gi ReadWriteOnce volume at `/app/data/attachments`. PostgreSQL, Redis, and Redis Sentinel each use a 1Gi ReadWriteOnce volume. Total static volume capacity is 5Gi in local mode and 4Gi in S3 mode.
- **Health probes**: backend startup, readiness, and liveness probes request `GET /api/health` on port `http` with periods of 5, 10, and 30 seconds; startup allows 600 seconds. Frontend probes request `GET /` on port `http` with periods of 5, 10, and 30 seconds; startup allows 300 seconds.
- **Security context**: the application Pod runs as UID and GID `1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, privilege escalation disabled, all capabilities dropped, and the ServiceAccount token unmounted. Nginx runs as UID and GID `101` with the same restrictive controls.
- **Upload behavior**: the Ingress accepts bodies up to `32m` and Nginx allows `30m`. The application accepts attachment types `jpg`, `jpeg`, `png`, `webp`, `gif`, `heic`, `pdf`, and `xml`; unsupported extensions such as `.txt` are rejected by the upload flow.
- **First-boot behavior**: PostgreSQL and Redis become ready, `pg-init` creates the database and extension, `migrate` applies Alembic migrations, `wait-for-schema` waits for the head revision, and then Uvicorn, Celery worker, Celery Beat, and Nginx start. No administrator account exists until the first user completes `/setup`.
- **Ingress and asset behavior**: TLS redirect is enabled, client and proxy buffers are 64k, proxy buffering is disabled, upstream connections use HTTP/1.1, timeouts are 300 seconds, and static `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets are cached for 30 days.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Securo backend container | 100m | 1 | 51Mi | 512Mi | 1Gi at `/app/data/backups`; 1Gi at `/app/data/attachments` in local mode or the private S3 bucket |
| `wait-for-schema` init container | 50m | 500m | 12Mi | 128Mi | None |
| `celery-worker` container | 100m | 1 | 51Mi | 512Mi | Shared StatefulSet volumes |
| `celery-beat` container | 100m | 1 | 25Mi | 256Mi | Shared StatefulSet volumes |
| Nginx frontend container | 50m | 500m | 12Mi | 128Mi | None |
| `migrate` Job container | 50m | 500m | 25Mi | 256Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/home/postgres/pgdata` |
| KubeBlocks Redis container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data` |
| KubeBlocks Redis Sentinel container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data` |

Live Sealos validation rejected a `256Mi` backend limit: the container was OOMKilled with exit code `137` during authenticated dashboard traffic. With `512Mi`, the backend held `207.9MiB` to `212.5MiB` and averaged `362m` CPU with `0.62%` CFS throttling across a 60-second authenticated load of 180 API and frontend requests plus 30 attachment-list requests, with zero restarts. The same window held `268.4MiB` for `celery-worker` with zero throttled periods at `1` CPU and `512Mi`; `celery-beat` held `150.7MiB` with zero throttled periods at `1` CPU and `256Mi`, while a `500m` candidate had produced `95.3%` cold-start throttling. The Nginx frontend held `34.8MiB` to `35.3MiB`, averaged `7m` CPU, and recorded zero throttled periods at `500m` CPU and `128Mi` memory, with cold-start throttling below `3%`.

The Alembic migration process peaked at `128.3MiB` RSS, so the migration Job keeps the next ladder tier of `256Mi` memory and `500m` CPU. `pg-init` and `wait-for-schema` completed at `50m/12Mi` requests and `500m/128Mi` limits. KubeBlocks PostgreSQL, Redis, and Sentinel components retain the Sealos-managed database baseline of `50m/51Mi` requests and `500m/512Mi` limits. Every final workload reached Ready with zero OOM kills and zero restarts during the stability window.

## Why Deploy Securo on Sealos?

- **One-click complete stack**: create the StatefulSet, Nginx frontend, PostgreSQL, Redis with Sentinel, initialization Jobs, volumes, Services, Ingress, optional object storage bucket, and App entry from a single template.
- **Managed public HTTPS**: receive a Sealos domain and certificate without operating a separate reverse proxy.
- **Persistent financial records**: retain PostgreSQL data, Redis state, backups, the Celery Beat schedule, and local attachments across Pod replacement.
- **Optional private object storage**: switch attachments to a private Sealos `ObjectStorageBucket` while keeping the frontend and attachment API unchanged.
- **Measured resource tiers**: start from CPU and memory limits validated through cold start, administrator setup, login, transaction activity, attachment uploads, exports, and a 60-second stability window.
- **Kubernetes observability**: inspect the StatefulSet, Deployment, KubeBlocks clusters, Jobs, Pods, Services, Ingress, PVCs, Secrets, and events from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU, memory, and storage from resource cards as account volume, attachments, or database size grows.
- **Fast upgrades**: replace the pinned application images while preserving database, Redis, backup, and attachment storage.

## Deployment Guide

1. Open the [Securo template](https://sealos.io/products/app-store/securo) and click **Deploy Now**.
2. Keep the generated application name and public host, or choose your own valid names. Leave `enable_s3_storage` disabled for the local attachment volume, or enable it to provision a private Sealos object storage bucket. Submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first image pull and database initialization can take longer. Open Canvas to watch the PostgreSQL and Redis clusters, `pg-init` and `migrate` Jobs, StatefulSet, Deployment, Pods, Services, Ingress, and PVCs.
4. Wait for the KubeBlocks PostgreSQL and Redis clusters to report `Running`, both initialization Jobs to complete, the backend Pod to show `3/3 Running`, and the frontend Pod to show `1/1 Running`.
5. Open `https://<app-host>/setup` in a browser.
6. Enter a display name, email address, password, and confirmation, choose the workspace currency, and click **Create Admin Account**.
7. The first account becomes the superuser and workspace OWNER. Securo creates a personal workspace, a default `Wallet` checking account, default categories, and default rules. Complete or skip the onboarding checklist.
8. Open `https://<app-host>/login` for later sessions and sign in with the administrator email and password.
9. Add accounts and transactions, set budgets or goals, upload receipt attachments, and export transaction CSV files from the Reports or Transactions views.
10. Review storage consumption from Canvas. Local attachment mode uses a 1Gi PVC; S3 mode stores attachments in the private bucket while keeping backup, PostgreSQL, Redis, and Sentinel volumes.

## Access and First Login

The public entry is `https://<app-host>`. The template has no default administrator credentials. On a new deployment, open `https://<app-host>/setup` to create the first account. Securo assigns the first registered account the superuser role and workspace OWNER membership, then bootstraps the workspace with a `Wallet` checking account, default categories, and default rules.

First-login steps:

1. Open `https://<app-host>/setup`.
2. Enter the administrator name, email address, and a password in both password fields.
3. Choose the workspace currency and click **Create Admin Account**.
4. Complete or click **Skip setup** on the five-step onboarding screen.
5. Confirm the dashboard shows the new workspace, wallet balance, and navigation for Transactions, Accounts, Reports, Budgets, Goals, Categories, Payees, Groups, and Rules.

After the first administrator exists, `/setup` redirects anonymous visitors to `/login`, and `POST /api/setup/create-admin` returns HTTP `403`. The login page also links to a local sign-up page at `/register`, and `REGISTRATION_ENABLED=true` permits local account registration. Members can be managed from workspace settings and invitations.

The template sets `EMAIL_ENABLED=false`, so password-reset email delivery is unavailable. Signed-in users can change account security settings from the application. For a lost administrator password, configure SMTP and enable email in the upstream deployment, or recreate the PostgreSQL volume and complete first-run setup again. Protect PostgreSQL, the backups volume, and any object storage bucket as sensitive financial and credential data.

## Using Securo

- **Accounts and transactions**: create checking, savings, card, or investment accounts, record income and expenses, search or filter transactions, and track running balances.
- **Imports and exports**: import OFX, QIF, CAMT, or CSV statements from the Import view, and export filtered transactions as CSV from `/api/transactions/export`.
- **Budgets, goals, and recurring activity**: define monthly budgets, savings goals, recurring transactions, and category rules so routine spending is organized automatically.
- **Reports and assets**: review net worth, income versus expenses, category trends, and asset valuations; benchmark performance can query Yahoo Finance or Brazilian market indices when `PERFORMANCE_BENCHMARKS_ENABLED=true`.
- **Attachments**: upload receipts, invoices, images, or PDFs to transactions. Local mode stores bytes under `/app/data/attachments`; S3 mode stores objects in the private bucket and serves authenticated downloads through `/api/transactions/<transaction-id>/attachments/<attachment-id>`.
- **Health and probes**: `GET /api/health` returns HTTP `200` when the backend is ready, and the Ingress routes `/api` directly to the backend Service.

Live validation completed first-run administrator setup, confirmed that the first account became OWNER, created a `12.34 USD` transaction, uploaded a PNG attachment and verified its SHA-256 digest, created 30 transactions through the authenticated API, exported CSV with HTTP `200`, and confirmed that transactions, balance, and the administrator session survived Pod replacement. In the S3 branch, a 4,898-byte PNG uploaded through the authenticated attachment API matched the original SHA-256 when downloaded through the application proxy and when read directly by the S3 provider; an anonymous request to the raw object URL returned HTTP `403`. The sequential API and frontend stability run returned HTTP `200` for all 180 load requests and all 30 attachment-list requests.

## Scaling

The template runs one backend StatefulSet replica, one frontend Deployment replica, one PostgreSQL instance, and one Redis instance with one Sentinel. Keep the StatefulSet at `1` replica in this topology: the backups and local attachment volumes are ReadWriteOnce, Celery Beat must run as a single scheduler, and the bundled PostgreSQL and Redis clusters use single-instance components. Horizontal scaling requires shared file storage, a single scheduler deployment, and a deliberate KubeBlocks replication or high-availability design outside this template.

Adjust CPU and memory from the StatefulSet and Deployment resource cards. The tested profile uses `100m/51Mi` requests and `1` CPU/`512Mi` limits for the backend and Celery worker, `100m/25Mi` to `1` CPU/`256Mi` for Celery Beat, and `50m/12Mi` to `500m/128Mi` for Nginx and the initialization containers. Raise memory before importing very large statements or running several heavy background jobs, and raise CPU when multiple users work concurrently. Keep requests aligned with the Sealos resource ladder when moving to higher tiers.

The backup volume, local attachment volume, PostgreSQL volume, Redis volume, and Sentinel volume each start at 1Gi. Increase the PostgreSQL volume as transaction history, invoices, workspaces, and reports grow; increase the attachment volume as local files accumulate, or enable `enable_s3_storage` to move attachment capacity into Sealos object storage. The S3 bucket has no declared storage limit in the template, so monitor bucket usage from the Sealos console.

## Troubleshooting

### The backend container is OOMKilled during login or dashboard use

Live validation showed that a `256Mi` backend memory limit was OOMKilled with exit code `137` under authenticated dashboard traffic, while `512Mi` held near `210MiB` with zero restarts. If the backend restarts under normal use, inspect the Pod status and recent logs, then raise the limit to at least `512Mi`:

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=150
```

### Celery Beat exits with permission errors or CrashLoopBackOff

Celery Beat writes its schedule file to `/app/celerybeat-schedule` by default, while the container filesystem is read-only for the non-root runtime. The template passes `--schedule=/app/data/backups/celerybeat-schedule` so the file lands on the writable backups volume. Confirm the argument, PVC binding, and logs:

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A8 'celery-beat'
kubectl logs -n <namespace> <app-name>-0 -c celery-beat --tail=120
kubectl get pvc -n <namespace> | grep <app-name>
```

Verify that `vn-appvn-datavn-backups-<app-name>-0` is Bound and that the beat command includes `--schedule=/app/data/backups/celerybeat-schedule`.

### Redis Sentinel stays Pending or fails to create its volume

The Redis cluster includes both `redis` and `redis-sentinel` components. Both `volumeClaimTemplates` entries must declare `storageClassName: openebs-backup`; otherwise the Sentinel PVC can remain Pending during a fresh deployment. Inspect the KubeBlocks cluster, component PVCs, and events:

```bash
kubectl get clusters.apps.kubeblocks.io -n <namespace> | grep <app-name>
kubectl get pvc -n <namespace> | grep -E 'redis|sentinel'
kubectl describe pvc -n <namespace> <sentinel-pvc-name>
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -30
```

Confirm that the Redis cluster reaches `Running`, both Redis PVCs are Bound on `openebs-backup`, and the backend can reach `<app-name>-redis-redis-redis.<namespace>.svc.cluster.local:6379`.

### Attachment uploads or downloads fail in S3 mode

With `enable_s3_storage=true`, the template creates a private `ObjectStorageBucket` named `<app-name>-private`. The backend reads the bucket name from Secret `object-storage-key-<namespace>-<app-name>-private` and the endpoint and keys from Secret `object-storage-key`. Check that the bucket exists, the backend uses `STORAGE_PROVIDER=s3`, and the generated secrets are present:

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep -E 'object-storage-key'
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- sh -c 'env | grep -E "STORAGE_PROVIDER|STORAGE_S3_BUCKET|STORAGE_S3_ENDPOINT_URL"'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=150 | grep -i -E 's3|storage|upload|error|traceback'
```

Downloads from the web application use the authenticated attachment API. A raw anonymous request to the S3 object URL should return HTTP `403`; keep the bucket policy private. Check outbound HTTPS access to `objectstorageapi.<region-domain>` and confirm that attachment rows have a non-empty `storage_key`.

### Uploads are rejected or return HTTP 413

The Ingress allows request bodies up to `32m` and Nginx sets `NGINX_CLIENT_MAX_BODY_SIZE=30m`. Files larger than the limit fail at the proxy. The application accepts `jpg`, `jpeg`, `png`, `webp`, `gif`, `heic`, `pdf`, and `xml` attachments; `.txt` and other extensions are rejected by the upload validation. Check the response status and the frontend/backend logs:

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=120 | grep -i -E 'attachment|upload|413|unsupported'
kubectl get ingress -n <namespace> <app-name>-frontend -o yaml | grep -A2 'proxy-body-size'
```

Use a supported file type and keep individual files below the configured limit. Raise both Ingress and Nginx limits together only after confirming the Pod memory headroom for larger uploads.

### `/setup` redirects to `/login` or returns HTTP 403

This behavior is expected after the first administrator account exists. The `/setup` page redirects to `/login`, and `POST /api/setup/create-admin` returns HTTP `403`. Sign in with the administrator email and password from first-run setup. Email-based password recovery is unavailable while `EMAIL_ENABLED=false`; configure SMTP and enable email upstream, or recreate the database volume to run first-time setup again. Protect PostgreSQL and the backups volume as credential stores.

### Getting Help

- [Securo documentation](https://docs.usesecuro.com/)
- [Docker deployment guide](https://docs.usesecuro.com/docs/deployment/docker/)
- [Securo GitHub issues](https://github.com/securo-finance/securo/issues)
- [Securo releases](https://github.com/securo-finance/securo/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

Securo is licensed under the [GNU Affero General Public License v3.0](https://github.com/securo-finance/securo/blob/v0.26.0/LICENSE). Review the upstream license obligations before modifying, distributing, or operating the service.
