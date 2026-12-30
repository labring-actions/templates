# Deploy and Host Logchef on Sealos

Logchef is an open-source log analytics workspace for ClickHouse, VictoriaLogs, and Grafana Loki. This Sealos template runs the official Logchef 2.8.3 image with built-in local authentication, a persistent SQLite metadata store or an optional KubeBlocks PostgreSQL 16.4 database, HTTPS ingress, and automatic administrator bootstrap.

![Logchef official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logchef/website-screenshot.webp)

## About Hosting Logchef

Logchef provides a query-first interface for logs that already live in ClickHouse, VictoriaLogs, or Loki. Teams can use LogchefQL or native query languages, build dashboards, inspect alerts and audit activity, and manage source access without moving log data into another storage layer. The self-hosted binary includes local email-and-password authentication, role-based access control, teams, datasource configuration, and a built-in MCP endpoint.

This template deploys one Logchef Deployment behind a ClusterIP Service and a TLS-enabled Ingress. The administrator email, administrator password, and a generated 64-character API-token secret are injected through environment variables. By default, `enable_postgres=false` stores metadata in `/data/local.db` on a 1Gi ReadWriteOnce volume. Setting `enable_postgres=true` provisions a KubeBlocks PostgreSQL 16.4 cluster, creates the `logchef` database through a one-shot Job, and connects Logchef to PostgreSQL through an initialization wait container.

Logchef stores application metadata, users, teams, settings, and audit records; log data remains in your configured ClickHouse, VictoriaLogs, or Loki backend. The first boot reconciles the configured administrator account, after which an administrator creates the first team and adds log datasources from the administration console.

## Common Use Cases

- **Unified log exploration**: query ClickHouse, VictoriaLogs, and Loki through one web workspace with LogchefQL, native queries, live tail, and saved views.
- **Operational dashboards**: combine panels from multiple log backends on shared time ranges for incident triage and service health monitoring.
- **Alerting and audit review**: evaluate scheduled alert rules, inspect notification deliveries, and review sign-ins, configuration changes, query activity, and exports.
- **Team-based access control**: organize users into teams and grant scoped access to production, staging, or tenant-specific log datasources.
- **Private self-hosting and automation**: keep credentials and metadata inside your own Kubernetes namespace and connect the Logchef CLI or MCP clients to the self-hosted instance.

## Dependencies for Logchef Hosting

This template supplies the pinned Logchef image, Deployment, Service, Ingress, App entry, administrator configuration, and either a 1Gi SQLite volume or a KubeBlocks PostgreSQL 16.4 cluster with a database-init Job and a wait container. The default SQLite branch needs one ReadWriteOnce volume on the `openebs-backup` storage class. The PostgreSQL branch needs KubeBlocks PostgreSQL 16.4 and the same storage class for its 1Gi database volume.

Public HTTPS is provided by the Sealos Ingress at `https://<app-host>.<Sealos domain>`. Logchef only queries logs that you connect: external ClickHouse, VictoriaLogs, or Loki endpoints must be reachable from the Pod and supplied with their own credentials. No log backend, SMTP server, or OIDC provider is provisioned by this template. Optional AI features require provider credentials configured inside Logchef after deployment.

### Deployment Dependencies

- [Logchef official website](https://logchef.app/) - Product overview, live demo, release notes, and documentation entry point
- [Logchef documentation](https://logchef.app/docs/) - Installation, administration, authentication, query, and integration guides
- [Logchef database backend guide](https://logchef.app/operations/database-backends/) - SQLite and PostgreSQL metadata-store guidance
- [Logchef VictoriaLogs guide](https://logchef.app/tutorials/victorialogs/) - Official VictoriaLogs onboarding tutorial
- [Logchef MCP integration](https://logchef.app/integration/mcp-server/) - Model Context Protocol server setup and OAuth reference
- [Docker Compose deployment file](https://github.com/mr-karan/logchef/blob/v2.8.3/deployment/docker/docker-compose.yml) - Official container image, port, healthcheck, and sample configuration reference
- [Logchef GitHub repository](https://github.com/mr-karan/logchef) - Source code, releases, issues, and contribution guides
- [Logchef 2.8.3 release](https://github.com/mr-karan/logchef/releases/tag/v2.8.3) - Upstream release pinned by this template
- [Official Helm values](https://github.com/mr-karan/logchef/blob/v2.8.3/deployment/helm/values.yaml) - Kubernetes probes, persistence, security context, and resource defaults
- [Logchef container package](https://github.com/mr-karan/logchef/pkgs/container/logchef) - Published image tags and digests
- [Logchef GitHub issues](https://github.com/mr-karan/logchef/issues) - Upstream defect reports and community support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and Kubernetes operations guides

## Implementation Details

**Architecture Components:**

- **Logchef Deployment (`${{ defaults.app_name }}`)**: one replica using `strategy: Recreate` and running the pinned Logchef image on container port `8125/tcp`. The Pod runs as UID and GID `1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all Linux capabilities dropped, and the ServiceAccount token unmounted.
- **SQLite metadata volume (`${{ defaults.app_name }}-data`)**: created only when `enable_postgres=false`; a 1Gi ReadWriteOnce PersistentVolumeClaim on `openebs-backup` mounted at `/data`. Logchef stores its SQLite database at `/data/local.db`.
- **KubeBlocks PostgreSQL 16.4 cluster (`${{ defaults.app_name }}-pg`)**: created only when `enable_postgres=true`; one `postgresql` component with a 1Gi ReadWriteOnce data volume on `openebs-backup`. Connection values are read from the generated `${{ defaults.app_name }}-pg-conn-credential` Secret. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: created only in PostgreSQL mode; waits for PostgreSQL readiness through `pg_isready`, creates the `logchef` database when absent, and verifies connectivity to that database. It uses the official PostgreSQL 16.4 Alpine image, retries up to 10 times, and expires completed Job objects after 600 seconds.
- **`wait-for-database` init container**: created only in PostgreSQL mode inside the Logchef Pod; polls the `logchef` database with `psql` and holds application startup until the schema database is reachable.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` and forwarding traffic to the Logchef container's `http` port (`8125/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and routes `/` to the application Service on port `80`. It enables TLS redirect, HTTP/1.1 upstream proxying, disabled proxy buffering, 64k client and proxy buffers, a `32m` request-body limit, 300-second read and send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS URL from Launchpad and Desktop using the Logchef logo.
- **Generated secrets**: `logchef_api_token_secret` generates a random 64-character HMAC secret for API tokens. The required `logchef_admin_email` and `logchef_admin_password` inputs configure the initial local administrator.

**Configuration:**

- **Image**: `ghcr.io/mr-karan/logchef:v2.8.3@sha256:e4eb8cefc47a277f723652eac23b35967bd35370663c72b65119793e3748d4ae`.
- **Generated defaults**: `app_name` and `app_host` use the `logchef-<random>` pattern; `logchef_api_token_secret` generates a random 64-character value.
- **Database selector**: `enable_postgres` is an optional boolean input with default `'false'`. The `false` branch uses `LOGCHEF_DATABASE__DRIVER=sqlite` and `LOGCHEF_SQLITE__PATH=/data/local.db`. The `true` branch uses `LOGCHEF_DATABASE__DRIVER=postgres` and a DSN targeting database `logchef` with `sslmode=disable`, injected from `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` secret references.
- **Server settings**: `LOGCHEF_SERVER__HOST=0.0.0.0`, `LOGCHEF_SERVER__PORT=8125`, `LOGCHEF_SERVER__FRONTEND_URL=https://<app-host>.<Sealos domain>`, and `LOGCHEF_SERVER__SECURE_COOKIE=true`. `TZ=Asia/Shanghai` sets the container timezone.
- **Authentication**: `LOGCHEF_AUTH__LOCAL__ENABLED=true`, `LOGCHEF_AUTH__LOCAL__ADMIN_EMAIL` and `LOGCHEF_AUTH__LOCAL__ADMIN_PASSWORD` come from the two required inputs, and `LOGCHEF_AUTH__ADMIN_EMAILS` grants the same email global administrator access. Passwords must contain at least 10 characters. `LOGCHEF_AUTH__API_TOKEN_SECRET` receives the generated 64-character secret.
- **Logging**: `LOGCHEF_LOGGING__LEVEL=info`; the process writes structured startup, HTTP, authentication, team, and audit messages to the container log.
- **Ports and routes**: Logchef listens on `8125/tcp`; the Service exposes `80/tcp`; the Ingress publishes `https://<app-host>.<Sealos domain>` on `/` and redirects HTTP to HTTPS. Anonymous browser requests are redirected to `/auth/login?redirect=/`.
- **Persistence**: SQLite mode uses one 1Gi ReadWriteOnce volume at `/data`. PostgreSQL mode uses one 1Gi ReadWriteOnce KubeBlocks volume for database data and attaches no local volume to the Logchef Pod.
- **Health probes**: startup, readiness, and liveness probes request `GET /api/v1/health` on port `http`. Startup checks run every 5 seconds with a 60-failure allowance; readiness checks run every 10 seconds with a 6-failure allowance; liveness checks run every 30 seconds with a 3-failure allowance.
- **First-boot behavior**: in PostgreSQL mode, the KubeBlocks cluster becomes Ready, `pg-init` creates the `logchef` database, migrations apply automatically, and `wait-for-database` releases the application container. Logchef then reconciles the local administrator from the input values and creates or updates the account idempotently.
- **Runtime permissions**: the Pod uses UID `1000`, GID `1000`, `fsGroup: 1000`, and `fsGroupChangePolicy: OnRootMismatch`, so the mounted metadata volume is writable by the non-root process.
- **Reverse-proxy limits**: the Ingress accepts request bodies up to `32m` and allows up to 300 seconds for upstream read and send operations. Logchef's built-in query and export settings control query size, concurrency, timeouts, CSV/NDJSON export row limits, and audit retention.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logchef container | 50m | 500m | 12Mi | 128Mi | 1Gi at `/data` in SQLite mode |
| `wait-for-database` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi database volume |

Live Sealos validation tested both database branches at `500m` CPU and `128Mi` memory. The SQLite branch completed cold start, administrator login, team creation, admin-page navigation, and a 60-second stability window using `16Mi` to `19Mi` memory, with `3/127` CFS throttled periods (`2.4%`) and zero restarts. The PostgreSQL branch reached `Cluster STATUS=Running`, completed `pg-init`, applied all 33 migrations, accepted administrator login and team creation, and preserved the session and team across Pod replacement, using `10Mi` to `12Mi` memory with `2/104` throttled periods (`1.9%`) and zero restarts. Neither branch recorded an OOM kill at the `128Mi` tier.

The `500m` CPU tier is the Sealos application minimum and kept usage and throttling within the required headroom. A fresh deployment from the final template confirmed `500m/128Mi` limits, `50m/12Mi` requests, HTTP `200` for `/api/v1/health`, and HTTP `200` for administrator login and `/api/v1/me`. The initialization containers and Job use the same tested `50m/12Mi` requests and `500m/128Mi` limits; the KubeBlocks database component retains the Sealos database baseline of `50m/51Mi` requests and `500m/512Mi` limits.

## Why Deploy Logchef on Sealos?

- **One-click application stack**: create the Logchef Deployment, Service, Ingress, App entry, persistent metadata store, and optional KubeBlocks PostgreSQL cluster from one template.
- **Managed public HTTPS**: receive a Sealos domain and TLS certificate, with HTTP-to-HTTPS redirect and secure cookie settings already aligned.
- **Persistent metadata in either mode**: keep users, teams, settings, and audit history in an attached SQLite volume or in KubeBlocks PostgreSQL across Pod replacement.
- **Kubernetes-native operations**: inspect Pods, Deployments, PVCs, Secrets, Jobs, and KubeBlocks clusters from Sealos Canvas.
- **Pay-as-you-go capacity**: adjust CPU, memory, and storage through Sealos resource cards as team traffic and metadata volume grow.
- **Built-in identity and access control**: start with local email-and-password sign-in and administrator bootstrap, then organize access with Logchef teams.
- **Fast upgrades**: update the pinned Logchef image while retaining the selected metadata database and volume.
- **AI and automation readiness**: use Sealos Canvas and the AI dialog to operate the stack, and connect Logchef CLI or MCP clients to the deployed endpoint.

## Deployment Guide

1. Open the [Logchef template](https://sealos.io/products/app-store/logchef) and click **Deploy Now**.
2. Enter a valid administrator email in `logchef_admin_email` and a password of at least 10 characters in `logchef_admin_password`. Leave `enable_postgres` disabled for SQLite, or enable it to create a KubeBlocks PostgreSQL 16.4 database. Keep the generated application name and host or supply valid alternatives, then submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first image pull and KubeBlocks initialization can take longer. Open Canvas to monitor the Deployment, Pod, PVC, Service, Ingress, and, in PostgreSQL mode, the KubeBlocks Cluster, `pg-init` Job, and `wait-for-database` init container.
4. Wait for the Logchef Pod to report `1/1 Running` with zero restarts. In PostgreSQL mode, also confirm the KubeBlocks cluster reports `Running` and the `pg-init` Job is `Completed`.
5. Open `https://<app-host>` in a browser. Logchef redirects anonymous visitors to `/auth/login?redirect=/`.
6. Sign in with `logchef_admin_email` and `logchef_admin_password`.
7. After the first login, open **Admin** (`/admin`) and create a team under **Teams**. Team membership controls which datasources and dashboards the administrator can open in the explorer.
8. Open **Admin** > **Sources** to add a ClickHouse, VictoriaLogs, or Loki datasource reachable from the Logchef Pod.
9. Return to `/logs/explore`, select the team and datasource, and run a LogchefQL or native query.
10. Review resource usage and logs from Canvas before adding users or scheduling alerts. The default SQLite volume and PostgreSQL volume each start at 1Gi.

## Access and First Login

The public entry is `https://<app-host>`. Anonymous users are routed to `/auth/login?redirect=/`. The template has no shared default password: the initial global administrator is created from the required `logchef_admin_email` and `logchef_admin_password` inputs, and `LOGCHEF_AUTH__ADMIN_EMAILS` grants that email administrator privileges.

First-login steps:

1. Open `https://<app-host>`.
2. Enter the email address from `logchef_admin_email` and the password from `logchef_admin_password`.
3. Click **Sign in**. Successful login opens `/logs/explore`.
4. Because a new deployment has no teams yet, open **Admin** in the sidebar or navigate to `/admin/teams`.
5. Click **Add team**, enter a name and optional description, and create the team.
6. Open **Admin > Sources** and configure a ClickHouse, VictoriaLogs, or Loki endpoint reachable from the cluster.
7. Return to `/logs/explore?team=<team-id>` to browse logs and create dashboards or alerts.

The login page, `/api/v1/me`, and the administration pages require an authenticated session; an unauthenticated `GET /api/v1/me` returns HTTP `401`. Live validation confirmed administrator login, `/api/v1/me` returning the `admin` role, team creation through both the administration UI and API, and persistence of the account, session, and team after Pod replacement on both database branches.

To rotate or recover the local administrator password, update `LOGCHEF_AUTH__LOCAL__ADMIN_PASSWORD` in the Deployment's environment or redeploy with a new `logchef_admin_password` value, then restart the Pod. Logchef reconciles the configured local administrator at startup. The template configures no SMTP server or external OIDC provider, so email-based password reset and SSO are unavailable until those upstream features are configured.

## Using Logchef

- **Log explorer**: use `/logs/explore` with LogchefQL or native ClickHouse SQL, LogsQL, or LogQL. Choose a team and datasource, set a time range and row limit, and run or tail queries.
- **Teams and access control**: use `/admin/teams` to create teams and assign members, roles, and datasource access. New deployments begin with zero teams.
- **Datasources**: use `/admin/sources` to register ClickHouse, VictoriaLogs, or Loki connections with source-specific authentication and tenant settings. Check connectivity from `/admin/sources/stats`.
- **Dashboards and saved views**: build dashboards from stats, time-series, breakdown, and table panels, and save frequently used queries.
- **Alerts and reports**: configure alert rules, notification destinations, silences, and scheduled reports. Email delivery and webhook destinations require reachable external services and credentials.
- **Audit and query activity**: inspect sign-ins, configuration changes, team changes, and query activity from `/admin/audit-log` and `/admin/query-activity`.
- **Health endpoint**: `GET /api/v1/health` returns HTTP `200` with build and status metadata and backs the Pod's startup, readiness, and liveness probes.
- **Automation**: create service-account API tokens in the admin console for the Logchef CLI, API clients, or the MCP server.

Live validation confirmed browser login, administrator role metadata, creation of teams in both SQLite and PostgreSQL branches, loading of `/admin/teams` and `/logs/explore`, HTTP `401` for unauthenticated API access, HTTP `404` for a missing static asset, and clean application logs without repeated errors. Adding an external log backend supplies the query data source; no log backend is bundled in this template.

## Scaling

The template runs one Logchef Deployment replica with `strategy: Recreate`. Keep the SQLite branch at one replica because SQLite stores metadata in one ReadWriteOnce volume and supports a single writer. The PostgreSQL branch uses a separate KubeBlocks metadata database and prepares the application for upstream multi-replica operation; the shipped template keeps replicas at `1` and uses `Recreate` for predictable personal-use upgrades. To run additional replicas, move to the PostgreSQL branch, adjust the Deployment replica count and rollout strategy together, and confirm shared metadata, background-job leases, and ingress behavior before increasing capacity.

Adjust CPU and memory from the Deployment resource card. The tested profile is `50m/12Mi` requests and `500m/128Mi` limits; `500m` is the Sealos application CPU floor, while `128Mi` is the lowest Sealos memory ladder tier and passed both database branches. Raise memory before large exports, long audit retention periods, or larger user and query-activity volumes, and raise CPU for concurrent users and dashboards. Keep requests aligned with the Sealos ladder when moving up.

In SQLite mode, increase the `${{ defaults.app_name }}-data` volume as users, teams, settings, dashboards, alerts, and audit events grow. In PostgreSQL mode, increase the KubeBlocks PostgreSQL volume and monitor cluster storage. Log storage and retention remain under the control of your ClickHouse, VictoriaLogs, or Loki backend; this template does not provision that backend.

## Troubleshooting

### Login fails, cookies are dropped, or the browser loops back to `/auth/login`

`LOGCHEF_SERVER__SECURE_COOKIE=true` requires HTTPS, and `LOGCHEF_SERVER__FRONTEND_URL` must match the public Ingress address. Open the generated `https://<app-host>.<Sealos domain>` URL directly and confirm the Ingress host and TLS secret:

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml
kubectl logs -n <namespace> deploy/<app-name> --tail=150 | grep -i -E 'auth|login|cookie|frontend'
```

Verify that `LOGCHEF_SERVER__FRONTEND_URL` uses the exact public host. Confirm that `logchef_admin_password` contains at least 10 characters; the container fails startup validation when the password is shorter.

### PostgreSQL mode stays on `wait-for-database` or the Pod remains Pending

The application container waits until the KubeBlocks cluster is `Running`, `pg-init` has created the `logchef` database, and the generated connection Secret exists. Inspect the cluster, Job, init-container logs, PVC, and events:

```bash
kubectl get cluster,job,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> job/<app-name>-pg-init --tail=150
kubectl logs -n <namespace> <app-pod> -c wait-for-database --tail=150
kubectl get secret -n <namespace> <app-name>-pg-conn-credential -o yaml
```

Confirm that the KubeBlocks PostgreSQL and KubeBlocks ClusterDefinition operators are installed and that `openebs-backup` can bind the 1Gi volume. If an earlier `pg-init` Job exhausted its retry limit, verify PostgreSQL connectivity and recreate the Instance so the Job and wait container run from a clean state.

### Sign-in succeeds, but the explorer reports that no team or datasource is available

New installations have an administrator account and zero teams. Open `/admin/teams`, create a team, then open `/admin/sources` and add a reachable ClickHouse, VictoriaLogs, or Loki endpoint. After the team and datasource exist, return to `/logs/explore?team=<team-id>`. If the source is listed but queries fail, check `/admin/sources/stats` and Pod logs for DNS, TLS, authentication, or network-policy errors between the cluster and the log backend:

```bash
kubectl logs -n <namespace> deploy/<app-name> --tail=150 | grep -i -E 'datasource|clickhouse|victorialogs|loki|query|error'
```

### The Pod restarts, memory usage grows, or large exports time out

The tested `128Mi` memory limit is sufficient for administration and low-load queries, while heavier exports, long audit retention, and many concurrent users can need a higher tier. Check current usage, OOM state, and recent logs:

```bash
kubectl top pod -n <namespace> <app-pod> --containers
kubectl get pod -n <namespace> <app-pod> -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl logs -n <namespace> deploy/<app-name> --tail=150
```

Raise the memory limit to `256Mi` or `512Mi` and keep the request aligned with the ladder (`25Mi` or `51Mi`). For large metadata and audit history, raise CPU to `1` with a `100m` request. The Ingress accepts bodies up to `32m` and has 300-second proxy timeouts; reduce oversized queries or raise those limits deliberately after confirming Pod headroom.

### The metadata volume or database fills up

SQLite data is stored on the 1Gi volume at `/data/local.db`, and PostgreSQL data is stored on the 1Gi KubeBlocks database volume. Inspect PVC consumption and audit or query-history growth:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl describe pvc -n <namespace> <app-name>-data
```

Expand the active metadata volume or shorten retention and export behavior in Logchef's runtime settings. Log volumes remain separate in the external ClickHouse, VictoriaLogs, or Loki deployment.

### Getting Help

- [Logchef documentation](https://logchef.app/docs/)
- [Logchef database backend guide](https://logchef.app/operations/database-backends/)
- [Logchef GitHub issues](https://github.com/mr-karan/logchef/issues)
- [Logchef releases](https://github.com/mr-karan/logchef/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

Logchef is licensed under the [GNU Affero General Public License v3.0](https://github.com/mr-karan/logchef/blob/v2.8.3/LICENSE). Review the upstream license obligations before modifying, distributing, or operating the service.
