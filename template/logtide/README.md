# Deploy and Host LogTide on Sealos

LogTide is a self-hosted observability platform and SIEM that unifies logs, traces, and metrics with search, live tail, alerts, Sigma detections, uptime monitoring, and hardware health. This Sealos template runs LogTide 1.8.2 with nginx, a KubeBlocks PostgreSQL/TimescaleDB cluster, a background worker, generated credentials, and a public HTTPS endpoint.

![LogTide official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logtide/website-screenshot.webp)

## About Hosting LogTide

LogTide gives engineering, SRE, and security teams one workspace for application logs, distributed traces, metrics, error groups, incidents, alerts, and security detections. The interface includes a log explorer with a query language, facet filters, saved searches, live tail, dashboards, project-level API keys, and multi-organization access.

This template creates five long-running Pods: an nginx entry Deployment, a frontend Deployment, a backend API Deployment, a worker Deployment, and a KubeBlocks PostgreSQL Pod running TimescaleDB. A one-shot `pg-init` Job prepares the `logtide` database and the required extensions. nginx routes `/api/`, `/health`, `/mcp`, and `/v1/otlp` to the backend and sends all other requests to the frontend.

The first registered account becomes the instance administrator; no administrator credentials are pre-seeded. PostgreSQL stores users, organizations, projects, API keys, logs, traces, metrics, alerts, and audit data in a 1Gi volume. Backend and worker each keep SIEM enrichment caches and source-map uploads in their own 1Gi persistent volume, so this data survives Pod replacement.

## Common Use Cases

- **Centralized application logging**: collect logs from services, containers, and agents, then search and filter them from one browser workspace.
- **Full-stack observability**: correlate logs with distributed traces, metrics, session data, Web Vitals, and error groups.
- **Security monitoring and SIEM**: apply Sigma rules, review detection events, audit activity, and investigate incidents.
- **Uptime and infrastructure health**: monitor endpoints, status pages, hosts, and hardware metrics alongside application telemetry.
- **Privacy-first operations**: keep telemetry inside your own namespace with full control over retention, access, and database storage.
- **Multi-project teams**: separate applications and environments with organizations, projects, API keys, and per-project retention.

## Dependencies for LogTide Hosting

The template supplies nginx, frontend, backend, worker, PostgreSQL/TimescaleDB, generated API and database credentials, health probes, the HTTPS Ingress, and the Sealos App entry. A namespace needs capacity for five long-running Pods, one short-lived init Job, up to `3` CPU and `1.75Gi` memory in declared limits, and `3Gi` persistent storage.

LogTide works with the bundled services; no external database, Redis, or object storage is required. SMTP is not configured, so email notifications, invitations, and password-recovery messages stay disabled until SMTP settings are added. The public endpoint must be reachable from every service that sends logs, traces, or metrics.

### Deployment Dependencies

- [LogTide official website](https://logtide.dev) - Product overview, cloud plan, screenshots, and feature summary
- [LogTide documentation](https://logtide.dev/docs) - Installation, deployment, SDK, API, and operations guides
- [Self-hosting deployment guide](https://logtide.dev/docs/deployment) - Docker Compose topology, environment variables, and deployment options
- [LogTide GitHub repository](https://github.com/logtide-dev/logtide) - Source code, releases, issues, and contribution guides
- [LogTide 1.8.2 release](https://github.com/logtide-dev/logtide/releases/tag/v1.8.2) - Upstream release used by this template
- [Official simplified Compose topology](https://github.com/logtide-dev/logtide/blob/v1.8.2/docker/docker-compose.simple.yml) - PostgreSQL/TimescaleDB, backend, worker, and frontend wiring
- [Backend container image](https://hub.docker.com/r/logtide/backend) - Published API and worker image tags
- [Frontend container image](https://hub.docker.com/r/logtide/frontend) - Published web image tags
- [LogTide GitHub issues](https://github.com/logtide-dev/logtide/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **nginx Deployment and ConfigMap**: one nginx `1.31.9-alpine` replica; the ConfigMap mounts `/etc/nginx/conf.d/default.conf`, proxies `/api/`, `/health`, `/mcp`, and `/v1/otlp` to the backend, proxies `/` to the frontend, supports WebSocket upgrades, and sets 64k proxy buffers for application headers.
- **Frontend Deployment**: one official LogTide frontend container on port `3000`; receives `ORIGIN` and `PUBLIC_API_URL`, and serves the dashboard, onboarding, authentication, and documentation links.
- **Backend Deployment**: one official LogTide backend container on port `8080`; runs database migrations at startup, serves the REST API, ingestion endpoints, live tail, MCP, and OTLP receivers.
- **Backend init container**: `wait-for-postgres` polls the `logtide` database through the KubeBlocks connection Secret for up to six minutes before the API starts.
- **Worker Deployment**: one official LogTide backend container started with the `worker` argument; runs graphile-worker jobs for alerts, Sigma detection, incident grouping, retention cleanup, notifications, webhooks, log pipelines, and digest generation.
- **Worker init container**: the same `wait-for-postgres` gate protects the worker from starting before the database is reachable.
- **KubeBlocks PostgreSQL Cluster**: PostgreSQL 16.16 with TimescaleDB 2.20.0, one replica, a 1Gi volume at the data directory, the `timescale` license enabled, and a ServiceAccount, Role, and RoleBinding for KubeBlocks management.
- **`pg-init` Job**: waits for PostgreSQL, creates the `logtide` database when missing, and installs the `timescaledb`, `uuid-ossp`, and `pgcrypto` extensions.
- **Writable data volumes**: backend and worker each mount a dedicated 1Gi PersistentVolumeClaim at `/app/packages/backend/data` for GeoLite2, IPsum, NetAPI caches, and source maps.
- **Application Services**: ClusterIP Services expose nginx `80`, frontend `3000`, backend `8080`, and the KubeBlocks PostgreSQL `5432` and pgbouncer `6432` ports inside the namespace.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/`, with TLS, a `32m` request-body limit, 64k header buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Security context**: backend, worker, and frontend run as UID/GID `1000` with `RuntimeDefault` seccomp, privilege escalation disabled, and all capabilities dropped; nginx runs with privilege escalation disabled; PostgreSQL runs under KubeBlocks' Spilo security model.

**Configuration:**

- **Images**: backend `logtide/backend:1.8.2@sha256:e6889face3c6c7c4e00e0ff50c2529d32e08f6d98de978eb5fab45765c6dadc1`; frontend `logtide/frontend:1.8.2@sha256:5c7274d521da9eebf433c173bf18e6301100ec09e2abe6c865b5fd1f526a2897`; nginx `nginx:1.31.9-alpine@sha256:fb4658584bd9a916ffb6f6e365f97c25cfdb2923801f551ea08356e695f14ff7`.
- **Database image**: `ghcr.io/yangchuansheng/spilo:16.16.0-timescale-2.20`, carrying PostgreSQL 16.16 and TimescaleDB 2.20.0 with the TSL license. TimescaleDB 2.20 is required for LogTide's foreign-key constraints on compressed hypertables.
- **Generated defaults**: `app_name` and `app_host` use `logtide-<random>`; `api_key_secret` is a generated 64-character hexadecimal value.
- **Database credentials**: KubeBlocks creates the `-pg-conn-credential` Secret with host, port, username, and password; the template uses the `postgres` account and the `logtide` database.
- **Public URL**: `FRONTEND_URL`, `ORIGIN`, the Ingress host, and the App entry use `https://<app_host>.<Sealos domain>`.
- **Ports and routes**: nginx `80/tcp` is public; frontend `3000/tcp`, backend `8080/tcp`, PostgreSQL `5432/tcp`, and pgbouncer `6432/tcp` stay internal. Only nginx is exposed by the Ingress.
- **Storage engine**: `STORAGE_ENGINE=timescale`; `timescaledb.license=timescale` is injected through the Spilo configuration.
- **Authentication**: registration is open. The first account created at `/register` becomes the administrator; later accounts are regular users.
- **API keys**: each project receives a `lp_` API key shown once during onboarding; ingestion uses the `X-API-Key` header.
- **Email behavior**: SMTP variables are unset, so email verification, invitations, alert emails, and password-recovery delivery are disabled.
- **Internal logging**: `INTERNAL_LOGGING_ENABLED=false` avoids self-ingestion loops; enable it only after planning a separate internal project.
- **Database bootstrap**: the `pg-init` Job and the backend migrations both ensure the TimescaleDB, `uuid-ossp`, and `pgcrypto` extensions exist.
- **Persistence**: PostgreSQL, backend, and worker each use a 1Gi ReadWriteOnce volume.
- **Health checks**: backend uses HTTP `/health`; nginx uses `/nginx-health`; frontend uses `/`; the `pg-init` Job and application init containers use `pg_isready` and SQL checks.
- **Timezone**: timestamps are stored in UTC and rendered in the browser's selected timezone; the live validation used UTC+8.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx container | 50m | 500m | 12Mi | 128Mi | - |
| Frontend container | 50m | 500m | 12Mi | 128Mi | - |
| Backend container | 100m | 1 | 51Mi | 512Mi | 1Gi |
| Worker container | 50m | 500m | 51Mi | 512Mi | 1Gi |
| `wait-for-postgres` init containers | 50m | 500m | 12Mi | 128Mi | - |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | - |
| PostgreSQL 16.16 / TimescaleDB 2.20.0 | 50m | 500m | 51Mi | 512Mi | 1Gi |

Live Sealos validation registered the first administrator, created organization `Sealos QA` and project `Production`, issued an API key, ingested 3,000+ logs, verified search and facet filters, enabled live tail for a new error log, and confirmed the data survived a backend Pod replacement. Measured usage settled near `232Mi` for the backend, `216Mi` for the worker, `197Mi` for PostgreSQL, `26Mi` for the frontend, and `25Mi` for nginx. The five Pods stayed Ready with no OOM kills or sustained restarts after tuning.

## Why Deploy LogTide on Sealos?

- **One-click observability stack**: create the public entry, frontend, API, worker, PostgreSQL/TimescaleDB, credentials, and HTTPS route from one template.
- **Managed database lifecycle**: KubeBlocks provisions PostgreSQL, generates the connection Secret, and keeps the database in the same namespace as the application.
- **Persistent telemetry**: keep users, projects, API keys, logs, traces, metrics, alerts, and security events across Pod replacement.
- **Public ingestion endpoint**: send logs from any service through the generated Sealos certificate and domain.
- **Measured resource profile**: start with CPU and memory values tested through registration, onboarding, ingestion, search, live tail, and persistence checks.
- **Kubernetes operations**: inspect Pods, Jobs, Services, Ingress, PVCs, KubeBlocks resources, and logs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust workload resources from cards and expand the PostgreSQL volume as telemetry grows.
- **Data ownership**: run the complete observability and SIEM workflow inside your own namespace.

## Deployment Guide

1. Open the [LogTide template](https://sealos.io/products/app-store/logtide) and click **Deploy Now**.
2. Keep the generated application name and host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first deployment can take a few minutes longer while the PostgreSQL image is pulled. Open Canvas to watch the five Pods, the `pg-init` Job, the Service, Ingress, PVC, and KubeBlocks Cluster.
4. Wait for nginx, frontend, backend, worker, and the PostgreSQL Cluster to report Ready.
5. Open `https://<app-host>/register` and create the first account. This account becomes the instance administrator.
6. Complete onboarding: name the organization, name the first project, and copy the API key shown once.
7. Send a test log with the cURL snippet from onboarding, then open **Logs** and confirm the record appears.
8. Configure additional projects, alerts, and SDK integrations from the dashboard.

## Access and First Login

The entry is `https://<app-host>`, the registration page is `/register`, and the sign-in page is `/login`. No administrator credentials are pre-seeded. The backend reads `INITIAL_ADMIN_*` variables only when they are explicitly set; this template leaves them unset, so the first registered user becomes the administrator.

First login:

1. Open `https://<app-host>/register`.
2. Enter a name, email address, and a password of at least 12 characters. The password strength meter uses zxcvbn, so use several unrelated words or a long random phrase.
3. Submit **Create account**. The first account receives the administrator role automatically.
4. Complete onboarding: enter an organization name and a first project name, then click **Create workspace**.
5. Copy the API key on the **Connect your first app** step. The key is shown once and cannot be displayed again.
6. Send the cURL test log and click **Continue** when the page reports `Received logs`.
7. Open **Logs** to search the ingested records, enable **Live tail**, and verify new events arrive.
8. Sign out and sign in at `/login` to confirm the account persists.

Password recovery depends on email delivery. SMTP is unset in this template, so recovery messages are not delivered. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` on the backend and worker before relying on email-based recovery or notifications.

### Ingestion Example

```bash
curl -X POST "https://<app-host>/api/v1/ingest" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: lp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -d '{"logs":[{"time":"2026-12-14T02:00:00.000Z","level":"info","service":"checkout","message":"Sealos QA hello from LogTide"}]}'
```

A successful request returns `{"received":1,"timestamp":"..."}`. The `time` field accepts ISO 8601 timestamps, and the `service` value becomes a facet in the log explorer.

## Using LogTide

- **Log explorer**: search with field filters such as `level:error service:checkout`, apply facets, save searches, and switch between table and terminal views.
- **Live tail**: stream new events into the current view without refreshing the page.
- **Traces and metrics**: inspect distributed traces, span timings, and metric series with project-level retention.
- **Error groups**: group repeated exceptions, inspect stack traces, and link affected sessions.
- **Alerts and incidents**: create threshold or query alerts, route notifications, and group related events into incidents.
- **Security**: apply Sigma rules, review detection events, audit user activity, and export findings.
- **Uptime and hardware**: monitor endpoints, status pages, host health, disk, CPU, memory, and network metrics.
- **MCP and OTLP**: connect AI agents through MCP and send OpenTelemetry data to `/v1/otlp`.

## Scaling

The template runs one nginx, frontend, backend, worker, and PostgreSQL replica. PostgreSQL uses a ReadWriteOnce volume, the backend runs migrations at startup, and the worker consumes a shared PostgreSQL queue. This is a tested single-writer deployment with predictable migrations and queue behavior.

The frontend and nginx are stateless and can be raised vertically from their resource cards. Horizontal backend scaling requires reviewing session affinity, live-tail connections, queue concurrency, and migration ownership. The worker can run additional replicas when graphile-worker queue throughput becomes the bottleneck; keep the backend at one replica while migrations run. PostgreSQL remains a single primary with a ReadWriteOnce volume; move to a reviewed KubeBlocks high-availability topology before scaling the database.

Vertical scaling is available from each workload card. The tested profile uses `100m` CPU and `51Mi` memory requests with `1` CPU and `512Mi` memory limits for the backend, `50m` and `51Mi` requests with `500m` and `512Mi` limits for the worker, and `50m` CPU and `12Mi` memory requests with `500m` and `128Mi` limits for the frontend. Raise backend memory before large migration or ingestion bursts, and raise worker memory when Sigma enrichment or GeoLite2 processing spikes.

PostgreSQL starts with 1Gi. Expand the volume as log, trace, metric, and audit retention grows; TimescaleDB compression keeps older chunks compact, so size the volume against the longest retention window. Backend and worker each have a 1Gi volume for enrichment caches and source maps; expand them when uploaded source maps or cache data approach capacity.

## Troubleshooting

### `/login` or `/register` returns HTTP 502 with `upstream sent too big header`

The inner nginx proxy buffer is too small for the application's response headers. This template sets `proxy_buffer_size 64k`, `proxy_buffers 8 64k`, and `proxy_busy_buffers_size 128k`. Confirm the rendered ConfigMap and restart nginx after changing buffers:

```bash
kubectl get configmap -n <namespace> <app-name> -o yaml | grep -A3 proxy_buffer
kubectl rollout restart deployment/<app-name> -n <namespace>
```

### Backend or worker crashes with `EACCES: permission denied, mkdir '/app/packages/backend/data/geolite2'`

LogTide initializes SIEM enrichment caches under `process.cwd()/data`. Both backend and worker must mount a writable volume at `/app/packages/backend/data`. This template mounts dedicated 1Gi PersistentVolumeClaims with `fsGroup: 1000`. Confirm the volumes and security context:

```bash
kubectl get deployment -n <namespace> <app-name>-backend -o yaml | grep -A4 volumeMounts
kubectl get deployment -n <namespace> <app-name>-worker -o yaml | grep -A4 volumeMounts
kubectl logs -n <namespace> deployment/<app-name>-backend --tail=100
```

### Migrations fail with `column "organization_id" must be used for segmenting`

LogTide creates foreign-key constraints on compressed hypertables. TimescaleDB 2.20 or newer is required. This template uses a Spilo image with PostgreSQL 16.16 and TimescaleDB 2.20.0 and sets `timescaledb.license=timescale`. Verify the PostgreSQL image and license:

```bash
kubectl get cluster -n <namespace> <app-name>-pg -o yaml | grep -E 'image:|timescaledb.license'
kubectl exec -n <namespace> <postgres-pod> -c postgresql -- \
  psql -U postgres -d logtide -c "SHOW timescaledb.license"
```

The expected output is `timescale`. If the output is `apache` or the image reports TimescaleDB 2.14, replace the PostgreSQL component image before retrying migrations.

### PostgreSQL Cluster stays in `Creating` while the Pod reports `4/4 Running`

KubeBlocks matches the running container image against the image in the ComponentSpec. A digest-only image reference can be reported by the runtime as a bare config digest, which prevents the readiness match. Use the tag reference shown in **Configuration** and confirm the InstanceSet reports an available replica:

```bash
kubectl get instanceset -n <namespace> <app-name>-pg-postgresql \
  -o jsonpath='{.status.availableReplicas}{"/"}{.status.replicas}{"\n"}'
```

### Logs are ingested but the explorer shows no results

Check the selected project and time range, then confirm the backend and worker logs show the ingestion and pipeline jobs:

```bash
kubectl logs -n <namespace> deployment/<app-name>-backend --tail=100 | grep -i ingest
kubectl logs -n <namespace> deployment/<app-name>-worker --tail=100 | grep -i -E 'log-pipeline|Completed task'
```

Verify the API key belongs to the selected project and that the request returned HTTP `200`. A `401` response means the key is invalid or was revoked; create a new key from project settings.

### Getting Help

- [LogTide documentation](https://logtide.dev/docs)
- [Self-hosting deployment guide](https://logtide.dev/docs/deployment)
- [LogTide GitHub issues](https://github.com/logtide-dev/logtide/issues)
- [LogTide GitHub discussions](https://github.com/logtide-dev/logtide/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

LogTide is licensed under the [GNU Affero General Public License v3.0](https://github.com/logtide-dev/logtide/blob/v1.8.2/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
