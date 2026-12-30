# Deploy and Host Omnivore on Sealos

Omnivore is an open-source read-it-later platform for saving articles, reading them in a distraction-free view, adding highlights and notes, organizing items with labels, and searching a personal library. This Sealos template runs the Omnivore web, API, queue, discover, and content-fetch services with KubeBlocks PostgreSQL 16.4 and an optional private Sealos object storage bucket for PDFs and data exports.

![Omnivore website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/omnivore/website-screenshot.webp)

## About Hosting Omnivore

Omnivore gives an individual or team a private reading workspace. Users save links, read extracted article content, highlight passages, add notes, apply labels, search their library, subscribe to RSS feeds, and manage saved searches. The upstream project is now fully self-hosted; the hosted Omnivore cloud was deprecated in November 2024.

This template creates two application Deployments, two Services, a TLS Ingress, a Sealos App entry, a single-instance KubeBlocks PostgreSQL 16.4 cluster, and three initialization Jobs. The API Deployment runs four cooperating containers: the API server, a queue worker, the discover worker, and the content-fetch service. The database stores users, library items, labels, highlights, notes, subscriptions, and job state in a 1Gi ReadWriteOnce volume. No Redis or external queue is required because the application defaults to PostgreSQL-backed queues.

The optional `enable_s3_storage` input controls the object-storage branch. With `enable_s3_storage=true`, the template creates a private Sealos `ObjectStorageBucket` and enables PDF uploads, PDF reading, and ZIP exports through time-limited signed URLs. With `enable_s3_storage=false`, the default, Omnivore runs without an object-storage bucket: registration, link saving, content fetching, labels, search, and reading continue to work, while PDF uploads show `Error Uploading` and exports finish as `FAILED`. No administrator account or demo user is seeded, so the first user creates an account through the normal email sign-up form.

## Common Use Cases

- **Private read-it-later library**: save articles from the web and read a clean, distraction-free version inside a dedicated Sealos deployment.
- **Research and knowledge capture**: highlight passages, add notes, create labels, and search across saved articles and PDFs.
- **Document reading with object storage**: enable the private Sealos bucket to upload PDFs up to 8 MB and keep them alongside web articles.
- **Personal data portability**: export the library as a ZIP archive containing metadata, article HTML, and uploaded PDFs when object storage is enabled.
- **RSS and saved-search workflows**: subscribe to feeds, organize subscriptions, and keep frequently used searches in a self-hosted library.

## Dependencies for Omnivore Hosting

This template provisions digest-pinned Omnivore images, two Deployments, two ClusterIP Services, a TLS Ingress, a Sealos App link, KubeBlocks PostgreSQL 16.4 (with KubeBlocks-managed least-privilege pod RBAC), three Jobs (`pg-config` with its own least-privilege ServiceAccount/Role/RoleBinding, `pg-init`, and `migrate`), and a 1Gi PostgreSQL data volume on `openebs-backup`. The optional `enable_s3_storage=true` branch adds one private Sealos `ObjectStorageBucket`; the default false branch creates no bucket.

Public HTTPS is provided by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. The browser entry, API, queue, discover worker, and content-fetch service all run inside the same namespace. PostgreSQL is the only required persistent dependency and stores both application data and queue metadata. Article extraction needs outbound HTTPS access from the cluster to the source websites. Email delivery and newsletter ingestion are not configured by this template, so verification and password-reset emails are not sent.

### Deployment Dependencies

- [Omnivore website](https://omnivore.app/) - Project website referenced by the template metadata
- [Omnivore GitHub repository](https://github.com/omnivore-app/omnivore) - Source code, releases, issue tracker, and self-hosting documentation
- [Omnivore self-hosting guide](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/GUIDE.md) - Official Docker Compose, Docker, bucket, reverse proxy, extension, and email instructions
- [Official Docker Compose configuration](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/docker-compose/docker-compose.yml) - Upstream service topology and environment contract used for this template
- [Omnivore Helm chart](https://github.com/omnivore-app/omnivore/tree/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/helm) - Upstream Kubernetes reference chart
- [Omnivore documentation](https://docs.omnivore.work/) - User and integration documentation
- [Omnivore GitHub issues](https://github.com/omnivore-app/omnivore/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Sealos platform, networking, storage, Canvas, and Kubernetes guides

## Implementation Details

**Architecture Components:**

- **Web Deployment (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, min/max Launchpad replicas set to `1`, and a single container listening on `8080/tcp`. It serves the browser UI and routes `/api/client/auth` and `/api/save` through its Service. Startup, readiness, and liveness probes call `GET /api/healthz`.
- **API Deployment (`${{ defaults.app_name }}-api`)**: one replica with four containers and a `wait-for-migration` init container. The main API container listens on `8080/tcp`; `queue` listens on `3002/tcp`; `content-fetch` listens on `3003/tcp`; `discover` runs without an HTTP port. API, queue, and content-fetch expose `GET /_ah/health` for startup, readiness, and liveness probes.
- **KubeBlocks PostgreSQL 16.4 cluster (`${{ defaults.app_name }}-pg`)**: one `postgresql` component with a 1Gi ReadWriteOnce data volume on `openebs-backup`, exporter disabled, running logs enabled, and `switchPolicy.type: Noop`. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster. Connection values are stored in the generated `${{ defaults.app_name }}-pg-conn-credential` Secret.
- **`pg-config` Job (`${{ defaults.app_name }}-pg-config`)**: uses the digest-pinned migrate image and its own dedicated least-privilege ServiceAccount, Role, and RoleBinding to patch the KubeBlocks PostgreSQL `Configuration` resource and verify that `postgresql.conf` renders `max_connections = 200`. It polls the configuration resources for up to 180 two-second attempts per stage.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: waits for PostgreSQL readiness and `max_connections=200`, creates the `omnivore` database when absent, and verifies that `pgcrypto`, `uuid-ossp`, `vector`, and `ltree` are available.
- **`migrate` Job (`${{ defaults.app_name }}-migrate`)**: waits for database connectivity and `max_connections=200`, runs `packages/db/setup.sh` with `NO_DEMO_USER=true`, applies the schema and migrations, and grants `omnivore_user` to `app_user`. Both database Jobs and the API init container allow up to 900 two-second attempts.
- **Application Services**: `${{ defaults.app_name }}` exposes `80/tcp` and forwards to the web container's `http` port (`8080/tcp`). `${{ defaults.app_name }}-api` exposes `8080/tcp` and forwards to the API container's `http` port.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` plus `/api/client/auth` and `/api/save` to the web Service, and routes `/api` to the API Service. It sets a `32m` request-body limit, 300-second read/send timeouts, 64k client/proxy buffers, HTTP/1.1 upstream proxying, disabled proxy buffering, and 30-day caching for image and frontend assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Optional private object storage (`${{ defaults.app_name }}-private`)**: created only with `enable_s3_storage=true`. The `ObjectStorageBucket` uses `policy: private` and supplies bucket, endpoint, access-key, and secret-key values to API, queue, and content-fetch containers.
- **Persistence layout**: PostgreSQL keeps users, library items, labels, highlights, notes, saved searches, subscriptions, and export/job records on its 1Gi PVC. The optional private bucket keeps uploaded PDFs and generated export ZIPs. Web and API containers keep no application PVC.

**Configuration:**

- **Images and versions**: web `ghcr.io/omnivore-app/sh-web@sha256:59fecd78af5a03e55626de6b0faef41341b1ee5a1ffa234ee341f0b2e9b31c73`; API, queue, discover, and content-fetch `ghcr.io/omnivore-app/nsh-backend@sha256:9c6b2f1354e6a3ede3223c5752c16fc91bc84bc9a6b2419c13567c8d3b6cf586`; migration and `pg-config` `ghcr.io/omnivore-app/sh-migrate@sha256:b31855364f1edde883d1edb890ac97e864813350ceabeb2241a03ca2bf62c84c`; PostgreSQL client `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`; KubeBlocks PostgreSQL `postgresql-16.4.0`.
- **Generated defaults**: `app_name` and `app_host` use the `omnivore-<random>` pattern; `jwt_secret` and `sso_jwt_secret` generate random 64-character values; `content_fetch_token` generates a random 64-character token shared by the API, queue, and content-fetch services.
- **Template input**:

  | Input | Required | Default | Purpose |
  | --- | --- | --- | --- |
  | `enable_s3_storage` | No | `false` | Create a private Sealos `ObjectStorageBucket` and enable PDF uploads and ZIP exports; false runs the no-object-storage mode |

- **Public and internal URLs**: `BASE_URL`, `SERVER_BASE_URL`, `HIGHLIGHTS_BASE_URL`, and `CLIENT_URL` use `https://<app_host>.<Sealos domain>`. `GATEWAY_URL` and `REST_BACKEND_ENDPOINT` use the internal API Service FQDN `http://<app_name>-api.<namespace>.svc.cluster.local:8080/api`. The Ingress publishes only the generated HTTPS hostname.
- **Runtime settings**: `TZ=Asia/Shanghai`, `API_ENV=local`, `SLIM_MODE=true`, `SKIP_UPLOAD_ORIGINAL=true`, `RUN_QUEUE_AS_WORKER=false`, `RUN_DISCOVER_AS_WORKER=false`, `RUN_CONTENT_FETCH_AS_WORKER=false`, `CONTENT_FETCH_QUEUE_ENABLED=true`, `TRUST_PROXY=true`, `PG_POOL_MAX=20`, `EXPORT_QUEUE_NAME=omnivore-backend-queue`, and `LOCAL_EMAIL_DOMAIN=omnivore.local`. `NODE_OPTIONS` sets `--max-old-space-size=1024` on web and queue and `--max-old-space-size=2048` on API and content-fetch.
- **Database credentials and roles**: `PG_HOST`, `PG_PORT`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`. The API and queue containers load `PG_USER=app_user` from the `${{ defaults.app_name }}-db-role` ConfigMap through `envFrom`; discover and content-fetch use the PostgreSQL credentials from the KubeBlocks Secret. `POSTGRES_MQ_URL` is composed after the referenced variables with `postgresql://$(POSTGRES_USER):$(POSTGRES_PASSWORD)@$(PG_HOST):$(PG_PORT)/omnivore`.
- **Object storage wiring**: in the true branch, API, queue, and content-fetch receive `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `GCS_UPLOAD_BUCKET`, `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT`, and `AWS_REGION=us-east-1`, with `GCS_USE_LOCAL_HOST=true`, `LOCAL_MINIO_URL=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, and `AWS_S3_ENDPOINT_URL` set to the same HTTPS endpoint. In the false branch, the bucket is absent and both `GCS_USE_LOCAL_HOST=false` and `GCS_UPLOAD_BUCKET=''` are set.
- **Registration and first-boot behavior**: `AUTO_VERIFY=true` and `ENABLE_EMAIL_SIGNUP=true` enable email sign-up and automatic account confirmation. `NO_DEMO_USER=true` prevents the upstream demo account from being created. No SMTP, SendGrid, or external identity provider is configured, so account verification and password-reset emails are not delivered; exports are downloaded from `Settings > Account` after the saved export appears in **Recent exports**.
- **Health probes**: web uses `GET /api/healthz`; API, queue, and content-fetch use `GET /_ah/health`. Startup checks run every 5 seconds with 60 failures allowed, readiness checks every 10 seconds with 6 failures allowed, and liveness checks every 30 seconds with 3 failures allowed. `discover` is a background process without an HTTP probe.
- **Security context**: pods use `seccompProfile: RuntimeDefault` and disable ServiceAccount token mounting except for `pg-config` (which uses its dedicated least-privilege ServiceAccount to patch configuration). Application containers disable privilege escalation and drop all Linux capabilities. `wait-for-migration` and `pg-init` run the PostgreSQL client as UID/GID `70` with a non-root security context.
- **Upload and export behavior**: the UI states a maximum PDF size of 8 MB, and the Ingress accepts request bodies up to `32m`. With object storage enabled, uploaded PDFs render through the built-in PDF.js reader and exports download as ZIP archives through signed URLs; anonymous requests to the raw bucket URL return HTTP `403`. With object storage disabled, PDF uploads display `Error Uploading` and exports show `FAILED 0 of <n> items.` after a reload.
- **Jobs lifecycle**: `pg-config`, `pg-init`, and `migrate` use `backoffLimit: 10` and `ttlSecondsAfterFinished: 600`. The 30-minute wait loops inside `pg-init`, `migrate`, and `wait-for-migration` accommodate slow first-time image pulls on shared nodes.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Web container | 100m | 1 | 25Mi | 256Mi | None |
| `wait-for-migration` init container | 50m | 500m | 12Mi | 128Mi | None |
| API container | 100m | 1 | 102Mi | 1024Mi | None |
| Queue container | 200m | 2 | 51Mi | 512Mi | None |
| Discover container | 100m | 1 | 25Mi | 256Mi | None |
| Content-fetch container | 200m | 2 | 102Mi | 1024Mi | None |
| `pg-config` Job container | 50m | 500m | 25Mi | 256Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| `migrate` Job container | 50m | 500m | 25Mi | 256Mi | None |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce database volume |

Live Sealos validation on 2026-12-15 covered both object-storage branches with zero container restarts and zero OOM kills. On an earlier S3 validation run, the queue container at `1` CPU recorded `59/559` (`10.55%`) cumulative CFS throttled periods while the other containers stayed below 5%; the final template raises queue to `2` CPU and `200m` requests, and a fresh S3 deployment then recorded `1/151` (`0.66%`) throttling during a 60-second window with about `258-262Mi` memory. The final S3 stability window also recorded web `0/125` throttling and `127-131Mi`, API `6/499` (`1.20%`) and `353-357Mi`, discover `0/103` and `57-58Mi`, and content-fetch `0/126` and `219-220Mi`. The no-S3 deployment recorded web `0/126` throttling and `126-131Mi`, API `4/329` (`1.22%`) and `352-403Mi`, queue `0/122` and `257-264Mi`, discover `0/97` and `58-59Mi`, and content-fetch `0/131` and `225-386Mi`. An earlier 360-second wait window caused one restart on `pg-init` and `wait-for-migration` when image pulls took about 9 minutes; the final 900-attempt (`30`-minute) wait window completed every Job and init container with zero restarts.

## Why Deploy Omnivore on Sealos?

- **One-click complete stack**: provision web, API, queue, discover, content-fetch, PostgreSQL, database initialization Jobs, Services, TLS Ingress, and the Sealos App entry from one template.
- **Managed HTTPS and routing**: receive a Sealos domain and TLS certificate with request-body, buffer, timeout, and static-asset settings prepared for Omnivore's web and API routes.
- **Persistent library storage**: keep account data, articles, labels, highlights, and notes in KubeBlocks PostgreSQL across Pod replacement.
- **Optional private object storage**: turn on a private Sealos bucket for PDFs and exports when needed, while keeping a lighter no-bucket mode for reading and link saving.
- **Kubernetes-native operations**: inspect Deployments, Pods, Jobs, Services, Ingress, PVC, KubeBlocks Cluster, and optional bucket in Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent storage through Sealos resource cards as library size and worker activity grow.
- **Security-focused runtime defaults**: use digest-pinned images, generated JWT and token secrets, restricted container capabilities, disabled privilege escalation, and a private bucket policy by default.
- **Canvas and AI dialog**: review workload health, logs, storage, and database state from the Sealos workspace.

## Deployment Guide

1. Open the [Omnivore template](https://sealos.io/products/app-store/omnivore) and click **Deploy Now**.
2. Choose `enable_s3_storage`. Set it to `true` to create a private object-storage bucket for PDF uploads and exports; leave it `false` to run without object storage. Keep the generated `app_name` and `app_host` values or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First-time image pulls and KubeBlocks initialization can take longer; open Canvas after deployment to monitor the Deployments, Jobs, PostgreSQL Cluster, PVC, Services, Ingress, and optional `ObjectStorageBucket`.
4. Wait until the web Deployment is `1/1`, the API Deployment is `4/4`, the PostgreSQL Cluster reports `Running`, all three Jobs report `Completed`, the PostgreSQL PVC is `Bound`, and all containers show zero restarts. When `enable_s3_storage=true`, confirm the private `ObjectStorageBucket` exists.
5. Open `https://<app-host>.<Sealos domain>` in a browser and create an account through **Continue with Email > Sign up**.
6. Open **Add > Link**, save an article such as `https://example.com/`, and confirm that the title and extracted content appear in the library.
7. With object storage enabled, use **Add > PDF** to test PDF upload or **Settings > Account > Export Data** to generate a ZIP export. With object storage disabled, confirm that reading and link saving work and that PDF uploads and exports report the documented object-storage errors.
8. Review Pod logs, resource cards, PostgreSQL status, and storage usage in Canvas before inviting additional users.

## Registration and First Login

The public entry is `https://<app-host>.<Sealos domain>`. This template does not seed a default administrator, demo user, or fixed password. The account you create at sign-up is the credential source for later logins.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>` and click **Continue with Email**.
2. Click **Sign up** below the login form.
3. Enter an email address, a password, a full name, and a username.
4. Click **Sign Up**. With `AUTO_VERIFY=true` and `ENABLE_EMAIL_SIGNUP=true`, Omnivore confirms the account automatically and opens `/home?message=EMAIL_CONFIRMED`.
5. To sign in again later, open the public URL, choose **Continue with Email**, enter the registered email and password, and click **Login**.
6. Open **Settings > Account** (`/settings/account`) to manage the profile, username, email, API keys, and exports. Password recovery through **Forgot your password?** depends on external email delivery; this template configures no SMTP or SendGrid provider, so keep the registered credentials in a secure password manager and back up PostgreSQL.

Live validation confirmed automatic sign-up confirmation, account access, article saving, search, and session persistence. The no-S3 branch intentionally reports PDF and export failures because object storage is disabled.

## Using Omnivore

- **Save a link**: click **Add**, keep **Link** selected, enter a URL, and click **Add**. Live validation saved `https://example.com/` and confirmed the extracted **Example Domain** article in the library.
- **Read and annotate**: open a saved article to use the reader, highlights, notes, and progress tracking. Article extraction runs through the `content-fetch` container and requires outbound network access to the source site.
- **Organize and search**: create labels, assign them to items, and use the library search field to filter by keywords or labels. Live validation confirmed title search, label filtering, and the corresponding `/library` and search routes.
- **Upload PDFs**: with `enable_s3_storage=true`, open **Add > PDF**, choose a PDF up to 8 MB, and wait for the **Read Now** link. Live validation uploaded a PDF, opened it in the PDF.js reader, confirmed that it was stored in the private bucket, and verified that anonymous access to the raw object URL returns HTTP `403`.
- **Export the library**: open **Settings > Account**, click **Export Data**, and reload the page after the queue finishes to see the status in **Recent exports**. With object storage enabled, the export reaches `SUCCEEDED` and offers **Download**; live validation downloaded and validated a ZIP containing metadata, article HTML, and the uploaded PDF. Anonymous access to the raw export object returned HTTP `403`.
- **No-object-storage mode**: when `enable_s3_storage=false`, link saving, article reading, labels, and search work normally. The PDF upload dialog displays `Error Uploading`, and **Recent exports** displays `FAILED` with `0 of <n> items.`; the queue log reports `A bucket name is needed to use Cloud Storage.`
- **Integrations**: create API keys in **Settings > API Keys** for browser extensions and clients, and use **Settings > Emails**, **RSS**, **Subscriptions**, **Labels**, **Saved Searches**, and **Rules** for additional organization. Email delivery and newsletter ingestion need external mail configuration and are outside this template.
- **Persistence**: user accounts, library items, highlights, notes, labels, and job state survive Pod replacement through PostgreSQL. PDFs and exports survive through the optional private bucket.

Live validation on the final template confirmed both branches, an HTTP `200` public homepage, an HTTP `404` for a unique missing `/_next/static/...` asset, expected GraphQL behavior for an unauthenticated `me` query, and zero unexpected errors in web, API, queue, discover, and content-fetch logs. Upstream startup messages from `url.parse()` deprecation, `express-rate-limit` IPv6 validation, and headless Chromium DBus/Vulkan probing remain non-fatal.

## Scaling

Keep one replica for each Deployment in this template. The web and API Deployments carry Launchpad min/max replica annotations of `1`, the API Deployment runs queue, discover, and content-fetch as co-located containers, and KubeBlocks PostgreSQL uses a single-replica topology with a ReadWriteOnce volume. Increasing concurrency vertically through the container resource cards is the tested scaling path; larger deployments should evaluate external queue/database topology and database migration coordination separately.

The tested low-load profile uses `100m/25Mi` to `1/256Mi` for web, `100m/102Mi` to `1/1024Mi` for API, `200m/51Mi` to `2/512Mi` for queue, `100m/25Mi` to `1/256Mi` for discover, and `200m/102Mi` to `2/1024Mi` for content-fetch. Raising queue from `1` CPU to `2` CPU followed the measured `10.55%` CFS throttling rate; the final S3 window measured `0.66%`. Adjust resources in small ladder increments and watch `kubectl top`, CFS throttling, memory events, and restart counts while exercising link saving, PDF upload, and export.

Grow the 1Gi PostgreSQL claim on `openebs-backup` when library records, highlights, labels, or export history grow; the storage class must support expansion or a larger replacement claim must be provisioned. Object-storage usage grows automatically in the Sealos bucket when enabled. There is no application PVC to resize. Back up PostgreSQL and the optional bucket together before resizing, restoring, or deleting the deployment.

## Troubleshooting

### Pods stay in Init or Jobs take several minutes

First-time image pulls on shared nodes took about 9 minutes during validation and caused one restart under the earlier 360-second wait window. The final template waits up to 900 two-second attempts (about 30 minutes) in `pg-init`, `migrate`, and `wait-for-migration`, and up to 180 attempts per configuration stage in `pg-config`.

```bash
kubectl get pod,job,cluster,pvc -n <namespace> | grep <app-name>
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> job/<app-name>-pg-config --tail=100
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=100
kubectl logs -n <namespace> job/<app-name>-migrate --tail=100
```

Confirm that image pulls are progressing and that the PostgreSQL Cluster reaches `Running`. When a Job has exhausted its wait window after the database is healthy, rerun the failed Job or redeploy; completed Jobs expire after 600 seconds and the database state remains authoritative.

### PostgreSQL reports connection limits or connection-slot errors

The template raises `max_connections` to `200` because the API, queue, discover, content-fetch, migration, and client pools share one PostgreSQL instance. Confirm that the `pg-config` Job completed and that the database reports the expected value:

```bash
kubectl logs -n <namespace> job/<app-name>-pg-config --tail=100
kubectl exec -n <namespace> <app-name>-pg-postgresql-0 -c postgresql -- \
  sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -d postgres -tAc "SHOW max_connections"'
```

The `pg-config`, `pg-init`, and `migrate` logs should show `PostgreSQL max_connections set to 200` and completed migrations. If the value stays below `200`, inspect `pg-config` permissions, the KubeBlocks Configuration resource, and controller logs.

### PDF upload shows Error Uploading or export shows FAILED

The no-S3 branch (`enable_s3_storage=false`) intentionally shows `Error Uploading` for PDF uploads and leaves exports in `FAILED` state with a log entry such as `A bucket name is needed to use Cloud Storage.` Redeploy with `enable_s3_storage=true` to enable object-backed PDF and export features.

With object storage enabled, verify the bucket, storage secret, and injected variables:

```bash
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
kubectl get secret -n <namespace> | grep object-storage-key
kubectl logs -n <namespace> <api-pod> -c queue --tail=200 | grep -i -E 'bucket|export|storage|s3'
kubectl logs -n <namespace> <api-pod> -c content-fetch --tail=200 | grep -i -E 'bucket|upload|storage|s3'
```

Exports also appear under **Recent exports** after a page reload. If an export is `SUCCEEDED` but the email never arrives, use the **Download** button; the template does not configure SMTP or SendGrid.

### Application logs show deprecation or headless browser warnings

The backend logs a Node.js `DEP0169` warning and an `express-rate-limit` IPv6 `ValidationError` during startup. The `content-fetch` container also prints Chromium DBus, Vulkan, and GPU adapter warnings because it runs headless without a desktop session. These messages were present while article extraction, PDF rendering, exports, and all health probes succeeded; monitor fatal errors, OOM kills, restart counts, and failed database queries.

### Accounts, storage, or deleted deployments need review

Inspect PostgreSQL claims, optional bucket objects, and workload state:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl get pods -n <namespace> -l app=<app-name>
kubectl get pods -n <namespace> -l app=<app-name>-api
kubectl get objectstoragebucket -n <namespace> | grep <app-name>
```

Deleting the deployment removes the PostgreSQL PVC and, when present, the private bucket. Back up both data stores before deletion or redeployment. There is no built-in default administrator to recover; use the registered account, restore credentials from backup, or deploy a fresh instance when account recovery is unavailable and email delivery is not configured.

### Getting Help

- [Omnivore self-hosting guide](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/self-hosting/GUIDE.md)
- [Omnivore repository](https://github.com/omnivore-app/omnivore)
- [Omnivore issues](https://github.com/omnivore-app/omnivore/issues)
- [Omnivore documentation](https://docs.omnivore.work/)
- [Sealos documentation](https://sealos.io/docs)

## License

Omnivore is licensed under the [GNU Affero General Public License v3.0](https://github.com/omnivore-app/omnivore/blob/bc8edc97a36008f1c77a3f278fcb75a6ae4a9373/LICENSE). Review the upstream license, notices, and network-use obligations before modifying or redistributing the application.
