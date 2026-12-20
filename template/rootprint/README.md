# Deploy and Host Rootprint on Sealos

Rootprint is a self-hosted log and trace search platform built on Quickwit, with PostgreSQL-backed accounts, full-text search, OTLP and NDJSON ingestion, saved views, service health, and optional S3-compatible object storage.

![Rootprint official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rootprint/website-screenshot.webp)

## About Hosting Rootprint

This Sealos template deploys the pinned `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1` image as one hardened single-replica Deployment, the pinned `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f` image as one hardened StatefulSet, and a KubeBlocks PostgreSQL `16.4.0` Cluster for accounts, sessions, API key metadata, index settings, saved views, and search audit data. PostgreSQL runs with a `1Gi` persistent claim, and Quickwit always receives a `1Gi` claim for WAL, indexing work, caches, and local index data.

The `enable_s3_storage` boolean input selects the Quickwit storage backend. With the default `false`, Quickwit stores its metastore and indexes under `file:///quickwit/qwdata/indexes` on the StatefulSet claim and the template creates a small `storage-mode=local` marker ConfigMap. With `true`, the template creates a private `ObjectStorageBucket` named after `app_name`; Quickwit uses `s3://<bucket>/metastore` and `s3://<bucket>/indexes`, while the local claim remains mounted for WAL, indexing scratch space, and caches.

A fresh deployment creates no preset account. The first visit to `/` redirects to `/auth/setup-admin`, where the deployer creates the initial administrator and then signs in at `/auth/sign-in`. Rootprint stores the new account and session in PostgreSQL, runs its database migrations at startup, and verifies database and Quickwit connectivity before reporting healthy.

Live validation on 2026-12-21 covered both storage modes. In local mode, the first administrator was created, signed in, issued an ingest key, accepted two NDJSON documents, returned full-text matches in Logs, filtered `severity_text:ERROR`, and loaded Traces, Services, Indexes, API keys, and Send data. In S3 mode, the template created private bucket `rootprint-zzyktclp`, confirmed `s3://<bucket>/metastore` and `s3://<bucket>/indexes` in Quickwit, ingested three NDJSON documents, and returned all three through search. Signed S3 operations returned HTTP `200` for listing and reading, including four objects totaling 30,430 bytes, while anonymous bucket, object, and list requests returned HTTP `403`. Pod logs stayed free of repeated errors, and the tested workflows completed with zero restarts.

## Common Use Cases

- **Self-hosted log search**: Index application, container, and infrastructure logs and search every word without moving data to a hosted SaaS.
- **OpenTelemetry log and trace collection**: Accept OTLP/HTTP logs and spans from collectors and SDKs, then investigate correlated records from one interface.
- **Service health and latency analysis**: Review request volume, error rate, p95 latency, operations, dependencies, and slow spans by service and time range.
- **Private observability with S3 retention economics**: Keep accounts in PostgreSQL and store long-retention Quickwit indexes in a private Sealos object storage bucket.
- **Team investigation workflows**: Create administrators, members, service accounts, scoped API keys, saved views, and read-only MCP tokens for shared troubleshooting.
- **Low-footprint lab or edge observability**: Start with a measured `50m / 12Mi` request profile and scale resources as ingest volume and query concurrency grow.

## Dependencies for Rootprint Hosting

- A Sealos namespace with capacity for one Rootprint Deployment, one Rootprint init container, one Quickwit StatefulSet, one KubeBlocks PostgreSQL `16.4.0` replica, and one short-lived `pg-init` Job.
- Two `1Gi` ReadWriteOnce volumes on `openebs-backup`: PostgreSQL data and the Quickwit `qwdata` volume. The Quickwit claim stays present in both storage modes.
- A generated public HTTPS hostname with TLS termination. The template routes all browser and API paths through one root-prefix Ingress with a `32m` body limit and 300-second proxy timeouts.
- Optional private S3-compatible object storage through the template-owned `ObjectStorageBucket` when `enable_s3_storage=true`.
- Log and trace producers with an ingest key created in Settings -> API keys. Rootprint accepts NDJSON through `/api/ingest/ndjson` and OTLP/HTTP protobuf through `/v1/logs` and `/v1/traces`.
- Operator-managed backups of the PostgreSQL claim and the Quickwit claim or S3 bucket. KubeBlocks PostgreSQL uses `terminationPolicy: Delete`, so database resources and the claim are removed with the Cluster.
- Optional identity-provider credentials when enabling Google, GitHub, or OpenID Connect sign-in in Settings -> Authentication. Core administration and password sign-in work through the built-in PostgreSQL account store.

### Deployment Dependencies

- [Rootprint official website](https://rootprint.io/) — Product overview and hosted entry point.
- [Rootprint documentation](https://docs.rootprint.io/) — Installation, ingestion, search, traces, MCP, and configuration guides.
- [Official Docker Compose installation guide](https://docs.rootprint.io/install/docker-compose) — Supported Quick Start and self-hosting deployment flow.
- [Official full Docker Compose file](https://docs.rootprint.io/files/docker-compose.full.yaml) — Upstream Rootprint, Quickwit, PostgreSQL, and demo identity services.
- [Rootprint environment variable reference](https://docs.rootprint.io/configuration/environment-variables) — Database, Quickwit, origin, proxy, auth rate-limit, and ingest timeout settings.
- [Rootprint GitHub repository](https://github.com/rootprint/rootprint) — Source code, releases, issues, and changelog.
- [Rootprint v0.4.7 release tree](https://github.com/rootprint/rootprint/tree/v0.4.7) — Pinned upstream source for the validated application image.
- [Rootprint search query language](https://docs.rootprint.io/search/query-language) — Field filters, phrases, ranges, and full-text search syntax used in Logs.
- [Quickwit GitHub repository](https://github.com/quickwit-oss/quickwit) — Upstream indexing and search engine.
- [Quickwit v0.9.1 release](https://github.com/quickwit-oss/quickwit/releases/tag/v0.9.1) — Matching pinned Quickwit release.
- [Rootprint Apache-2.0 license](https://github.com/rootprint/rootprint/blob/v0.4.7/LICENSE) — License text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/rootprint`)**: Declares the `Rootprint` title, official website `https://rootprint.io`, GitHub repository, author `rootprint`, bilingual descriptions, logo, screenshot, bilingual README links, `monitor` and `tool` categories, and generated `app_name`, `app_host`, and 64-character `auth_secret` defaults. It exposes the boolean input `enable_s3_storage` with default `'false'`.
- **Conditional object storage (`ObjectStorageBucket/${{ defaults.app_name }}`)**: Created only when `enable_s3_storage=true`. It sets `spec.policy: private` and carries the `cloud.sealos.io/app-deploy-manager` label for the instance.
- **Conditional local-storage marker (`ConfigMap/${{ defaults.app_name }}-storage-mode`)**: Created only when `enable_s3_storage=false`. It stores `storageMode: local` and makes the selected default storage branch explicit in the deployed topology.
- **PostgreSQL RBAC (`${{ defaults.app_name }}-pg`)**: Creates one namespace-scoped ServiceAccount, Role, and RoleBinding with the KubeBlocks labels required to reconcile the PostgreSQL Cluster.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Uses `postgresql-16.4.0`, one `postgresql` component replica, preferred Pod anti-affinity on hostname, `SharedNode` tenancy, `terminationPolicy: Delete`, and a `1Gi` ReadWriteOnce `data` claim on `openebs-backup`. PostgreSQL stores Rootprint accounts, sessions, keys, index settings, views, shares, and audit rows.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: Runs `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`, waits up to 480 seconds for PostgreSQL readiness, and creates the `rootprint` database when it is absent. It runs with `activeDeadlineSeconds: 900`, `backoffLimit: 8`, and `ttlSecondsAfterFinished: 300`.
- **Quickwit StatefulSet (`${{ defaults.app_name }}-quickwit`)**: Runs one replica of `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f` as UID/GID `1000:1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, and all capabilities dropped. It mounts the `1Gi` `vn-quickwitvn-qwdata` claim at `/quickwit/qwdata` and creates the built-in `otel-logs-v0_9` and `otel-traces-v0_9` indexes on first start.
- **Quickwit Service (`${{ defaults.app_name }}-quickwit`)**: A ClusterIP Service exposes `7280` to Rootprint inside the namespace. Quickwit serves REST on `7280` and gRPC on `7281`; only the REST endpoint is referenced by Rootprint.
- **Rootprint dependency init container (`wait-for-dependencies`)**: Runs `public.ecr.aws/docker/library/postgres:16.4-alpine` and waits up to 360 seconds for both a `SELECT 1` against the `rootprint` database and `GET /api/v1/version` on Quickwit before starting the application.
- **Rootprint Deployment (`${{ defaults.app_name }}`)**: Runs one replica of `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1` as UID/GID `1000:1000` with non-root security settings and port `8282`. Startup executes database migrations, initializes Better Auth, and probes Quickwit before listening.
- **Rootprint Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes port `80` and forwards to the Deployment's named `http` port (`8282`) for the Ingress.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to the Rootprint Service, redirects HTTP to HTTPS, uses `${{ SEALOS_CERT_SECRET_NAME }}`, permits `32m` request bodies, sets 64k buffers, uses 300-second proxy read and send timeouts, and caches static assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Rootprint` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One Template, one Deployment with one init container and one application container, one StatefulSet, one KubeBlocks PostgreSQL Cluster, one `pg-init` Job, PostgreSQL RBAC, three Services, one Ingress, one App, two `1Gi` claims, and either one private `ObjectStorageBucket` or one local-storage marker ConfigMap.

**Configuration:**

- **Pinned images**: Rootprint `0.4.7` uses `ghcr.io/rootprint/rootprint:0.4.7@sha256:ca334230158a8017723a80fd4f893fa5866603a0cc74ce2086b25168a00ae4b1`; Quickwit uses `quickwit/quickwit:v0.9.1@sha256:3e0f079eb57dd5563f36a457e9a7a2963ff882316d6c77e3180ac3c59767a68f`; the `pg-init` and `wait-for-dependencies` helpers use `public.ecr.aws/docker/library/postgres:16.4-alpine`.
- **Generated names and public origin**: `app_name` and `app_host` default to `rootprint-${{ random(8) }}`. `ORIGIN`, the Ingress host, TLS host, and App URL all resolve to `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`, which Better Auth uses for callbacks, invite links, CORS, and cookies.
- **Authentication secret**: `auth_secret` defaults to `${{ random(64) }}` and becomes `BETTER_AUTH_SECRET`, which must be at least 32 characters. It signs sessions and encrypts stored OAuth tokens, and remaining stable across Pod replacements keeps existing encrypted records readable.
- **Storage mode input**: `enable_s3_storage` is an optional boolean with default `'false'`. Local mode sets `QW_METASTORE_URI=file:///quickwit/qwdata/indexes` and `QW_DEFAULT_INDEX_ROOT_URI=file:///quickwit/qwdata/indexes`. S3 mode creates a private bucket and sets `QW_METASTORE_URI=s3://$(S3_BUCKET)/metastore`, `QW_DEFAULT_INDEX_ROOT_URI=s3://$(S3_BUCKET)/indexes`, `QW_S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, path-style access, and region `us-east-1`.
- **S3 credentials**: S3 mode reads `accessKey` and `secretKey` from `object-storage-key` and the generated bucket name from `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}`. It exports the same values through `S3_*` and `AWS_*` variables for Quickwit's object-store client.
- **PostgreSQL connection**: Rootprint and both helper containers read host, port, username (`postgres`), and password from `${{ defaults.app_name }}-pg-conn-credential`. Rootprint composes `DATABASE_URL=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/rootprint?sslmode=disable`; `pg-init` creates the `rootprint` database when missing.
- **Quickwit endpoint and data directory**: Rootprint sets `QUICKWIT_URL=http://${{ defaults.app_name }}-quickwit.${{ SEALOS_NAMESPACE }}.svc.cluster.local:7280`. Quickwit sets `QW_DATA_DIR=/quickwit/qwdata`, `QW_LISTEN_ADDRESS=0.0.0.0`, and always mounts the `1Gi` claim at `/quickwit/qwdata` for WAL, indexing pipelines, split cache, and local indexes.
- **Application runtime settings**: Rootprint sets `PORT=8282`, `LOG_LEVEL=info`, and `TRUST_PROXY_HOPS=1`. The single trusted proxy hop matches the single Ingress in front of the Service so client-IP rate limiting uses the forwarded address safely.
- **Health probes**: Rootprint startup, readiness, and liveness probes call `GET /api/health` on named port `http` every 5, 10, and 30 seconds with failure thresholds 60, 6, and 3. Quickwit probes call `GET /api/v1/version` with the same timing. Startup allows up to 300 seconds for cold database migration and dependency initialization.
- **Built-in indexes**: Quickwit creates `otel-logs-v0_9` for logs and `otel-traces-v0_9` for spans on first startup. `otel-logs-v0_9` uses strict document mapping with `timestamp_nanos` as the timestamp field, `severity_text` as the default level field, `body.message` as the default search field, and `service_name`, `severity_number`, `trace_id`, `span_id`, `attributes`, and `resource_attributes` as mapped fields.
- **Public and API routes**: `/` and `/logs` serve log search, `/traces` serves trace exploration, `/services` serves service health, `/send-data` provides ingest guides, `/profile` manages the signed-in account, and `/settings/*` serves admin pages. `/api/health` is public; `/api/auth/*` handles setup, sign-in, sessions, and invites; `/api/indexes/*`, `/api/traces/*`, `/api/services/*`, `/api/users`, and `/api/admin/*` serve authenticated application APIs; `/api/ingest/ndjson`, `/v1/logs`, and `/v1/traces` accept ingest bearer keys.
- **Persistence**: PostgreSQL and Quickwit each start with a `1Gi` ReadWriteOnce claim on `openebs-backup`. The S3 branch adds object storage for Quickwit metastore and index splits; PostgreSQL data and the Quickwit WAL/cache claim remain local to the namespace.
- **Runtime security**: Rootprint, Quickwit, `pg-init`, and `wait-for-dependencies` run as non-root, disable ServiceAccount token automounting where application containers do not need it, block privilege escalation, drop all Linux capabilities, and use the `RuntimeDefault` seccomp profile.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rootprint container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | None; uses PostgreSQL and Quickwit |
| `wait-for-dependencies` init container | 50m | 500m | 12Mi | 128Mi | None |
| Quickwit container (`${{ defaults.app_name }}-quickwit`) | 50m | 500m | 12Mi | 128Mi | One `1Gi` ReadWriteOnce claim on `openebs-backup`; optional private S3 bucket |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` component | 50m | 500m | 51Mi | 512Mi | One `1Gi` ReadWriteOnce claim on `openebs-backup` |

Live tuning on the final `500m / 128Mi` profile recorded 48 samples over 78.78 seconds for Rootprint and 47 samples over 78 seconds for Quickwit. Rootprint peaked at `0.1769` cores, `56.61Mi` memory, and `3/183` throttled CFS periods (`1.64%`); Quickwit peaked at `0.0366` cores, `23.23Mi` memory, and `1/225` throttled CFS periods (`0.44%`). Both workloads recorded zero OOM kills, zero restarts, and zero readiness flaps after becoming Ready, with cold-start readiness at 18.31 seconds for Rootprint and 24.33 seconds for Quickwit. A separate 61-second S3-mode sample with 37 intervals recorded peaks of `0.0235` cores and `57.43Mi` for Rootprint and `0.0294` cores and `24.7Mi` for Quickwit, with zero CFS throttling, zero OOM kills, zero restarts, and zero readiness flaps.

## Why Deploy Rootprint on Sealos?

- **One-click observability stack**: Provision Rootprint, Quickwit, KubeBlocks PostgreSQL, persistent storage, Services, an HTTPS Ingress, and an App entry from one template.
- **Choice of local or object storage**: Keep indexes on a persistent local claim for a compact deployment or switch on a private `ObjectStorageBucket` for S3-style retention and storage separation.
- **Managed Kubernetes operations**: Inspect the Deployment, init container, Quickwit StatefulSet, KubeBlocks Cluster, Job, claims, Services, and Ingress in Canvas with native Kubernetes visibility.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirects, 32MiB request bodies for log batches, and 300-second proxy timeouts.
- **Persistent identities and configuration**: Store accounts, sessions, API keys, saved views, audit records, and index settings in PostgreSQL across Pod replacements.
- **Measured resource baseline**: Start from tested requests and limits; `128Mi` memory and `500m` CPU handled the validated low-load profile with zero OOM kills and zero restarts.
- **Canvas, AI dialog, and resource cards**: Operate, observe, and tune the stack from one workspace while reviewing topology, logs, and resource health.
- **Pay-as-you-go scaling**: Increase CPU, memory, and persistent storage independently when ingest volume, query concurrency, or retention grows.
- **Open-source control**: Run an Apache-2.0 observability stack on infrastructure you control and connect it to the producers, identity provider, and storage backend you select.

## Deployment Guide

1. Open the [Rootprint template](https://sealos.io/products/app-store/rootprint) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. Leave `enable_s3_storage` disabled for local Quickwit storage, or enable it to create a private Sealos object storage bucket. Pulling the pinned images, starting PostgreSQL and Quickwit, binding the two `1Gi` claims, and reaching Ready with all probes passing typically takes 2-3 minutes.
3. Open Canvas and confirm the Rootprint Deployment is `1/1 Running`, the Quickwit StatefulSet is `1/1 Running`, the PostgreSQL Cluster is `Running`, both PVCs are `Bound`, `pg-init` completed successfully, and the Services, Ingress, and App entry exist.
4. Inspect the workloads and public health endpoint:

```bash
kubectl -n <namespace> get deployment,statefulset,pod,svc,ingress,pvc,job,cluster | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=160
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

The health endpoint returns `{"status":"ok"}`. Rootprint startup logs report `api listening`, the Quickwit version, and `rootprint.trace_index.id=otel-traces-v0_9`. Quickwit creates `otel-logs-v0_9` and `otel-traces-v0_9` during first boot.

5. For the S3 branch, confirm the private bucket and Quickwit paths:

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret object-storage-key
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=120 | grep -E 'metastore_uri|default_index_root_uri'
```

The delivered manifests use `policy: private` and place Quickwit under `s3://<bucket>/metastore` and `s3://<bucket>/indexes`.

6. Open `https://<app-host>.<Sealos domain>/`. The first visit redirects to `/auth/setup-admin`; create the administrator with a name, email, and password of at least 8 characters, then sign in at `/auth/sign-in`.
7. After signing in, open **Settings -> API keys**, click **Create ingest key**, choose `otel-logs-v0_9`, and copy the one-time `rp_...` token.
8. Send a small NDJSON batch and confirm it appears in **Logs**:

```bash
export INGEST_KEY='rp_replace_with_generated_key'
curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/ingest/ndjson" \
  -H "Authorization: Bearer $INGEST_KEY" \
  -H 'Content-Type: application/x-ndjson' \
  --data-binary '{"timestamp_nanos":1797795282,"severity_text":"INFO","severity_number":9,"service_name":"sealos-qa","body":{"message":"Rootprint Sealos QA info event"}}'
```

The response reports `num_docs_for_processing`, `num_ingested_docs`, and `num_rejected_docs`. Open `/logs?index=otel-logs-v0_9`, search for `Rootprint Sealos QA`, and run a `severity_text:INFO` filter. Quickwit commits ingest batches within a few seconds, so wait briefly before rerunning the search.
9. Open **Send data** for ready-to-copy guides covering OpenTelemetry Collector, Fluent Bit, Vector, Kubernetes, Docker, Nginx, Python, Node.js, and Go. Use `/v1/logs` and `/v1/traces` for OTLP/HTTP protobuf traffic with the same `Authorization: Bearer <ingest-key>` header.
10. Before deleting the Instance, back up the PostgreSQL claim and the Quickwit claim or S3 bucket. Deleting the Instance removes the application, KubeBlocks Cluster, and derived persistent resources.

## Login and First Boot

Rootprint uses a first-user administrator flow with no preset username, password, or credential Secret.

1. Open `https://<app-host>.<Sealos domain>/`. On a fresh database, `/` redirects to `/auth/setup-admin` with the heading **Create administrator**. `GET /api/auth/bootstrap` returns `needsSetupAdmin: true` until setup completes.
2. Enter a display name, a valid email address, and a password between 8 and 128 characters, then click **Create administrator**. The account receives the `admin` role and becomes the permanent owner of initial configuration.
3. Rootprint redirects to `/auth/sign-in?created=admin` with the confirmation **Administrator created**. Sign in with the same email and password; the session is stored in PostgreSQL and lands on `/logs`.
4. Subsequent administrators and members are created from **Settings -> Users -> Create user**. Rootprint generates a setup link at `/auth/setup?token=...` that expires after 48 hours; copy and share that link manually because the template includes no SMTP service. Invited users set a password of at least 8 characters and then sign in at `/auth/sign-in`.
5. To change your own password, open the user menu, go to **Profile**, open **Change password**, enter the current password and a new password of 8-128 characters, and confirm. Rootprint revokes other sessions after the change.
6. An administrator can reset another human user from **Settings -> Users -> Reset password**. The action clears the existing credential, revokes that user's sessions, and returns a 48-hour setup link.
7. For a locked-out sole administrator, create a recovery invite token in PostgreSQL and redeem it at `/auth/setup?token=<token>`:

```bash
RECOVERY_TOKEN=$(openssl rand -hex 32)
kubectl -n <namespace> exec -i <postgres-pod> -c postgresql -- \
  psql -U postgres -d rootprint -v ON_ERROR_STOP=1 <<SQL
DELETE FROM invite_token
WHERE user_id = (SELECT id FROM "user" WHERE email = '<admin-email>');
INSERT INTO invite_token (user_id, token, expires_at)
SELECT id, '$RECOVERY_TOKEN', now() + interval '48 hours'
FROM "user" WHERE email = '<admin-email>';
SQL
```

Open `https://<app-host>.<Sealos domain>/auth/setup?token=$RECOVERY_TOKEN`, set a new password of at least 8 characters, and sign in again. This recovery flow was validated on the live test instance. Keep the database Pod name from `kubectl -n <namespace> get pod -l app.kubernetes.io/instance=<app-name>-pg` and treat the recovery token as a secret.
8. Optional Google, GitHub, or OpenID Connect sign-in is configured under **Settings -> Authentication**. The template ships without external identity-provider credentials; password sign-in works immediately after setup.

## Using Rootprint

### Logs, traces, services, and indexes

After sign-in, the main sidebar exposes **Logs**, **Traces**, **Services**, **Send data**, and **Settings**.

- **Logs (`/logs`)** provides full-text search, field filters, severity distribution, histograms, saved views, auto-refresh, share links, NDJSON/CSV/text export, and a per-log Context tab. Live validation searched `severity_text:ERROR` and confirmed the error record remained while the info record disappeared.
- **Traces (`/traces`)** charts span volume, error rate, and latency, filters by service, operation, duration, status, root span, and custom query, and opens trace waterfalls. Live validation confirmed the explorer and empty-state presentation when no spans existed.
- **Services (`/services`)** summarizes request count, throughput, error rate, and p95 latency per service, with service-detail tabs for operations, dependencies, and errors. Live validation loaded the Services overview successfully before span traffic was sent.
- **Settings -> Overview (`/settings/overview`)** shows Quickwit version, endpoint, indexes, docs, storage, splits, CPU, memory, WAL, and raw metrics. Live validation confirmed the page reported `Connected` against the in-cluster Quickwit Service.
- **Settings -> Indexes (`/settings/indexes`)** lists `otel-logs-v0_9` and `otel-traces-v0_9`, supports creating indexes, and exposes index lifecycle and field configuration. Live validation confirmed both built-in indexes appeared.
- **Settings -> API keys (`/settings/api-keys`)** creates, reveals, and deletes ingest keys for a chosen index. Live validation created an `otel-logs-v0_9` key, copied the one-time token, and used it for NDJSON ingestion.
- **Send data (`/send-data`)** provides step-by-step collection guides grouped under Application code, Collectors and agents, and Infrastructure.

### Ingesting logs and traces

Create one ingest key per producer or index and keep it in a Kubernetes Secret or external secret manager. Rootprint shows the `rp_...` token once and stores its hash/record for bearer authentication.

The `otel-logs-v0_9` index uses Quickwit strict mapping. Send fields that match that mapping:

```json
{"timestamp_nanos":1797795282,"severity_text":"ERROR","severity_number":17,"service_name":"sealos-qa","body":{"message":"Rootprint Sealos QA error event"},"attributes":{"environment":"dev"},"trace_id":"0123456789abcdef0123456789abcdef"}
```

- **NDJSON**: `POST /api/ingest/ndjson` with `Authorization: Bearer <ingest-key>`, `Content-Type: application/x-ndjson`, and one JSON object per line. The key's selected index receives the documents. Live validation sent two records, received `{"num_docs_for_processing":2,"num_ingested_docs":2,"num_rejected_docs":0}`, and found both through search.
- **OTLP/HTTP logs**: `POST /v1/logs` with `Content-Type: application/x-protobuf` and the same bearer key. Quickwit accepts OTLP log records against a compatible `otel-logs-v0_9` index.
- **OTLP/HTTP traces**: `POST /v1/traces` with `Content-Type: application/x-protobuf` and any valid ingest key. Rootprint routes every trace ingest request to `TRACE_INDEX_ID`, which defaults to `otel-traces-v0_9`.
- **Strict schema fields**: Use `timestamp_nanos`, `observed_timestamp_nanos`, `service_name`, `severity_text`, `severity_number`, `body`, `attributes`, `trace_id`, `span_id`, `resource_attributes`, and the remaining mapped OpenTelemetry fields. Live validation confirmed that a legacy `ts` field is rejected by the strict `otel-logs-v0_9` mapping. Quickwit reports rejected lines in `num_rejected_docs` or `400` details.
- **Visible and correlation fields**: `body.message` is the default search field on `otel-logs-v0_9`; `severity_text` is the default level field; `trace_id` links a log to its trace when matching spans arrive in `otel-traces-v0_9`.

### S3 object storage mode

Enable `enable_s3_storage` during deployment to use a Sealos-managed private bucket. The template sets `ObjectStorageBucket.spec.policy: private`, passes the bucket name and keys into Quickwit through Secret references, and switches Quickwit's metastore and index root to `s3://<bucket>/metastore` and `s3://<bucket>/indexes`.

Live validation on this branch deployed `rootprint-zzyktclp`, confirmed a private bucket named `rootprint-zzyktclp`, and verified Quickwit logged both S3 URIs. Three NDJSON records were accepted and returned by full-text search in the browser. A signed list request returned HTTP `200` with four objects totaling 30,430 bytes, a signed object read returned HTTP `200` with matching bytes, and anonymous requests to the bucket root, bucket list, and object key all returned HTTP `403` with `AccessDenied`.

The `1Gi` `qwdata` claim remains attached in S3 mode because Quickwit uses local disk for WAL, indexing pipelines, scratch data, caches, and delete-task state. Removing that claim can interrupt ingestion and search even when the metastore and index root use S3.

Switching `enable_s3_storage` changes the configured URIs on a new deployment. Rootprint and Quickwit do not migrate existing local indexes into the bucket automatically, so deploy the S3 branch as a separate Instance and send new data to it, or perform an explicit index migration before retiring the local branch.

### Access control and API behavior

- **Public health**: `GET /api/health` returns HTTP `200` with `{"status":"ok"}` and requires no session. All three Rootprint probes use this endpoint.
- **Anonymous API session**: `GET /api/indexes` without a session returns HTTP `401` with error code `UNAUTHORIZED`. Authenticated browser sessions use Better Auth cookies stored in PostgreSQL.
- **Ingest authentication**: `POST /api/ingest/ndjson`, `POST /v1/logs`, and `POST /v1/traces` require a Bearer ingest key. A missing token returns HTTP `401` (`INGEST_MISSING_BEARER` for NDJSON and an OTLP status for protobuf); an invalid token returns HTTP `403` (`INGEST_INVALID_TOKEN` or the protobuf equivalent).
- **Known-route checks**: `/api/ingest` without `/ndjson` returns JSON HTTP `404` with `ROUTE_NOT_FOUND`, and unknown `/api/*` paths return the same JSON `404` contract.
- **SPA routes and assets**: Browser routes such as `/does-not-exist` and missing `/assets/*.js` paths return the Svelte SPA HTML shell with HTTP `200`, while existing assets such as `/favicon.ico` return their own content type. This behavior is useful when distinguishing a bad API path from a stale frontend asset reference.
- **Role-based access**: Administrators manage users, service accounts, ingest keys, index settings, and cluster diagnostics under `/settings/*`. Members receive log and trace read access according to key and role rules; read-only MCP and personal API keys serve agent and automation access.

## Storage and Persistence

- **PostgreSQL claim (`data-${{ defaults.app_name }}-pg-postgresql-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`. It stores the `rootprint` database, including Better Auth users, sessions, credential hashes, invite tokens, index settings, saved views, ingest key records, share links, and search activity.
- **Quickwit claim (`vn-quickwitvn-qwdata-${{ defaults.app_name }}-quickwit-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/quickwit/qwdata` in every storage mode. In local mode it holds the metastore, index splits, WAL, and working data; in S3 mode it holds WAL, indexing work, caches, and delete-task state.
- **S3 bucket (`${{ defaults.app_name }}`)**: Present only when `enable_s3_storage=true`. Quickwit stores its metastore and index splits there under private policy; inspection and direct download require signed credentials.
- **KubeBlocks lifecycle**: The PostgreSQL Cluster uses `terminationPolicy: Delete`, and the template-owned Instance resources reference the PostgreSQL claim and Quickwit claim. Deleting the Instance removes these derived resources.
- **Backup set**: For local mode, back up the PostgreSQL claim and the Quickwit claim together. For S3 mode, back up the PostgreSQL claim and the private object storage bucket. Restore PostgreSQL before Quickwit so accounts, keys, and index settings are available when the search service starts.
- **Capacity growth**: The default claims support initial setup and low-volume validation. Expand the PostgreSQL claim as users, audit history, and metadata grow; expand the Quickwit claim or object bucket as log volume, trace retention, compaction, and cached splits grow.

## Scaling

This template fixes the Rootprint Deployment and Quickwit StatefulSet at one replica using `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`, and runs one KubeBlocks PostgreSQL replica. Rootprint's runtime auth rebuild and in-memory rate limiting assume a single API process per deployment, while Quickwit uses a single-node metastore with replication factor `1`. The template creates no HorizontalPodAutoscaler.

Increase one container's limits through Canvas resource cards or by editing the Deployment or StatefulSet, then rolling the affected Pod. The validated low-load baseline is:

- Rootprint: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- Quickwit: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- `wait-for-dependencies` and `pg-init`: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- PostgreSQL `16.4.0`: requests `50m` CPU / `51Mi` memory, limits `500m` CPU / `512Mi` memory.

Change one dimension at a time. After each change, repeat cold start, administrator sign-in, ingest key creation, NDJSON ingestion, search filtering, S3 reads when enabled, a Pod replacement, and a 60-second cgroup sample. Check `kubectl top pod`, OOM events, restart counts, readiness transitions, CFS throttling, and Quickwit indexing latency. Raise Rootprint memory before larger query concurrency or saved-view usage, raise Quickwit memory before large ingestion batches, split caches, traces, and retention growth, and raise PostgreSQL memory for many users, keys, views, or long audit windows.

The two `1Gi` claims and the optional S3 bucket form the storage growth path. Expand claims when their storage class supports online expansion; otherwise build larger replacement claims and migrate during a maintenance window. Move high-volume index storage to S3 mode when bucket capacity and independent object retention are preferred.

## Troubleshooting

### First-time setup, sign-in, or password recovery fails

Confirm the deployment is using a fresh PostgreSQL database and that `/api/auth/bootstrap` reports `needsSetupAdmin: true`. Rootprint accepts passwords from 8 to 128 characters for first-admin creation and invite setup. After an administrator exists, `/auth/setup-admin` redirects to `/auth/sign-in`, and `POST /api/auth/setup-admin` returns HTTP `409` with `Admin already exists`.

```bash
kubectl -n <namespace> get pods,svc | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=200 | grep -i -E 'auth|boot|migration|error|warn'
curl -fsS https://<app-host>.<Sealos domain>/api/auth/bootstrap
kubectl -n <namespace> exec <postgres-pod> -c postgresql -- psql -U postgres -d rootprint -tAc 'SELECT email, role FROM "user" ORDER BY created_at;'
```

When the sole administrator password is lost, use the recovery invite flow in [Login and First Boot](#login-and-first-boot). When a regular user cannot sign in, an administrator can open **Settings -> Users -> Reset password** and share the generated 48-hour link. Invites expire after 48 hours, and copied links must keep the exact public `ORIGIN` hostname.

### Quickwit is unreachable or ingested logs do not appear

Check the Quickwit Pod, its Service, the Rootprint `wait-for-dependencies` init container, and the built-in indexes. Rootprint returns `503` when Quickwit is unavailable, while the UI may show an empty result or a cluster health warning.

```bash
kubectl -n <namespace> get statefulset,pod,svc,pvc | grep -E '<app-name>|quickwit'
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=200 | grep -i -E 'error|warn|failed|metastore|s3'
kubectl -n <namespace> logs deployment/<app-name> -c wait-for-dependencies --tail=120
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=200 | grep -i -E 'quickwit|ingest|reject|error'
```

Confirm the ingest key belongs to `otel-logs-v0_9`, the request uses `Authorization: Bearer <key>`, and the line matches the strict document mapping. A legacy `ts` field fails validation; use `timestamp_nanos`, `severity_text`, `severity_number`, `service_name`, and `body.message`. Quickwit commits small batches within about 5 seconds; wait and rerun the search. For OTLP traffic, verify `/v1/logs` or `/v1/traces` receives `application/x-protobuf`.

### S3 mode reports bucket or credential errors

Check the `ObjectStorageBucket`, its generated Secrets, the Quickwit storage variables, and network access to the object storage endpoint.

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret object-storage-key \
  "object-storage-key-<service-account>-<app-name>" -o name
kubectl -n <namespace> get statefulset <app-name>-quickwit \
  -o jsonpath='{range .spec.template.spec.containers[0].env[*]}{.name}={.valueFrom.secretKeyRef.name}{"\n"}{end}'
kubectl -n <namespace> logs statefulset/<app-name>-quickwit --tail=240 | grep -i -E 's3|metastore|access|denied|credential|endpoint'
```

Confirm the bucket has `spec.policy: private`, the Secret keys `accessKey`, `secretKey`, `external`, and `bucket` exist, and Quickwit's `QW_METASTORE_URI` points to `s3://<bucket>/metastore`. Keep the local `qwdata` claim mounted because Quickwit still writes WAL and indexing state there. Anonymous HTTP `403` responses are expected for private buckets; signed access from a credential helper should return `200`.

### Pods restart, hit OOM, or show CFS throttling

The validated low-load profile uses `128Mi` memory for Rootprint and Quickwit and `512Mi` for PostgreSQL. Live tuning measured `56.61Mi` peak memory for Rootprint and `23.23Mi` for Quickwit, with zero OOM kills and zero restarts. Larger queries, trace waterfalls, bulk ingestion, compactions, or high-cardinality fields can push memory and CPU higher.

```bash
kubectl -n <namespace> top pod --containers | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{range .items[*].status.containerStatuses[*]}{.name} restarts={.restartCount} last={.lastState}{"\n"}{end}'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --previous --tail=200
```

Raise the affected workload to the next Sealos resource ladder tier and repeat ingest, search, and the 60-second sampling window. Check `fsGroup: 1000` on Quickwit when the `qwdata` claim logs permission failures. Check the PostgreSQL PVC and credentials when migrations or user queries fail. Keep `BETTER_AUTH_SECRET` stable across replacement Pods so existing sessions and encrypted OAuth tokens remain readable.

### Getting help

- [Rootprint GitHub Issues](https://github.com/rootprint/rootprint/issues)
- [Rootprint Documentation](https://docs.rootprint.io/)
- [Rootprint installation guide](https://docs.rootprint.io/install/docker-compose)
- [Rootprint API overview](https://docs.rootprint.io/api/overview)
- [Quickwit Documentation](https://quickwit.io/docs)
- [Sealos Documentation](https://sealos.io/docs)

## License

Rootprint is licensed under the [Apache License 2.0](https://github.com/rootprint/rootprint/blob/v0.4.7/LICENSE). Quickwit follows its own upstream license. This Sealos template follows the license of the `labring-actions/templates` repository.
