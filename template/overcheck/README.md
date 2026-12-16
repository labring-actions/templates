# Deploy and Host Overcheck on Sealos

Overcheck is an open-source, API-first uptime monitoring platform with status pages, alert channels, multi-user roles, and YAML configuration. This Sealos template runs Overcheck `v0.1.1` as a single StatefulSet replica backed by one KubeBlocks PostgreSQL 16.4 replica, a 1Gi database volume, and generated HTTPS access.

![Overcheck project page](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/overcheck/website-screenshot.webp)

## About Hosting Overcheck

The template creates an Overcheck StatefulSet, a KubeBlocks PostgreSQL 16.4 cluster with a dedicated PostgreSQL volume, database RBAC, an application Service, a TLS Ingress, and a Sealos App entry. One Overcheck process runs the server-rendered dashboard, REST API, check scheduler, alert dispatcher, and public status-page renderer. PostgreSQL stores users, sessions, monitors, check history, alert channels, status pages, and incidents.

Overcheck authenticates users with email and password and HTTP-only session cookies. A fresh deployment has no default account or fixed password: the first visitor to `/login` receives the setup form, and the account created there becomes the administrator. The template sets `SECURE_COOKIES=true` for the generated HTTPS Ingress, retains 90 days of check history, and applies the `Asia/Shanghai` timezone.

Overcheck is API-first: every dashboard write goes through the same REST API documented at `/api/docs`. Monitors and alert channels can also be declared in YAML and applied with `@overcheck/cli apply`; status pages and incidents are currently managed through the API or dashboard. The upstream project has no separate official website, so the template and screenshot use the GitHub repository page.

## Common Use Cases

- **Website and API uptime monitoring**: Track HTTP status, response time, degraded thresholds, and keyword matches for public endpoints.
- **Network service checks**: Test TCP ports and ping reachability for internal gateways, databases, and infrastructure hosts.
- **Public status communication**: Publish selected monitors on branded `/status/<slug>` pages with uptime history, response-time charts, and incident records.
- **Team operations**: Assign admin, editor, and viewer roles to separate configuration, read-only viewing, and service administration.
- **Automation and configuration as code**: Use the REST API or YAML and `@overcheck/cli` to manage monitors and alert channels from scripts and repositories.

## Dependencies for Overcheck Hosting

- A Sealos workspace able to schedule one Overcheck replica at `500m / 128Mi` and one KubeBlocks PostgreSQL replica at `500m / 512Mi`.
- One `1Gi` ReadWriteOnce PostgreSQL volume on the `openebs-backup` StorageClass.
- A public HTTPS hostname for secure login cookies, dashboards, and public status pages. Sealos supplies the Ingress hostname and wildcard certificate.
- A modern browser for initial administrator creation, monitor setup, and status-page management.
- Outbound network access from the Pod to every monitored HTTP, keyword, TCP, or ping target, and to configured Slack or webhook endpoints.
- Optional SMTP configuration for email alerts. The template does not set SMTP variables, so email alert delivery remains unavailable until an operator supplies them.

### Deployment Dependencies

- [Overcheck GitHub repository](https://github.com/overcheck/overcheck) - Source code, releases, issues, and roadmap.
- [Overcheck v0.1.1 README](https://github.com/overcheck/overcheck/blob/v0.1.1/README.md) - Feature overview, quickstart, and architecture.
- [Overcheck Docker Compose example](https://github.com/overcheck/overcheck/blob/v0.1.1/docker-compose.yml) - Official PostgreSQL and application deployment configuration.
- [Overcheck server Dockerfile](https://github.com/overcheck/overcheck/blob/v0.1.1/packages/server/Dockerfile) - Official runtime image definition.
- [Overcheck config-as-code documentation](https://github.com/overcheck/overcheck/blob/v0.1.1/docs/config-as-code.md) - YAML schema, CLI install, apply, export, retention, and authentication behavior.
- [Overcheck GitHub issues](https://github.com/overcheck/overcheck/issues) - Upstream bug reports and feature requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/overcheck`)**: Defines the title, repository URL, localized descriptions, README links, icon, screenshot, generated `app_name`, and generated `app_host`.
- **Database RBAC (`${{ defaults.app_name }}-pg`)**: Creates a ServiceAccount, namespace-scoped Role, and RoleBinding for the KubeBlocks PostgreSQL components.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Runs PostgreSQL `16.4.0` with one replica, a `1Gi` ReadWriteOnce claim on `openebs-backup`, and a generated connection Secret named `${{ defaults.app_name }}-pg-conn-credential`.
- **Overcheck StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, a fixed single-replica Launchpad annotation, and a `wait-for-postgresql` init container.
- **Overcheck container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/overcheck/overcheck:v0.1.1` as non-root UID/GID `1000`, listens on `3000/tcp`, and serves the dashboard, REST API, status pages, scheduler, and alert dispatcher.
- **Database waiter (`wait-for-postgresql`)**: Runs `postgres:16.4-alpine`, reads the KubeBlocks connection Secret, and waits up to five minutes until PostgreSQL accepts a `SELECT 1` query before starting the application.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service publishes port `80/tcp` and forwards traffic to the Overcheck container port named `http`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with managed TLS, HTTPS redirect, a `32m` request-body limit, 64k request and proxy buffers, 300-second read and send timeouts, and 30-day caching for common scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered resources include one KubeBlocks Cluster, one application StatefulSet with one init container, one PostgreSQL claim, one application Service, provider-created database Services, one Ingress, one App entry, and provider-created Secrets and ConfigMaps. The template creates no Redis, message broker, or object-storage bucket.

**Configuration:**

- **Image and port**: `ghcr.io/overcheck/overcheck:v0.1.1@sha256:0c3874ea9bd6e748d2cbd243706abfaa6c2b76a22aba329b9fff8d09cef0a89c`, version `v0.1.1`, with `imagePullPolicy: IfNotPresent`. Overcheck listens on `0.0.0.0:3000`.
- **Database connection**: `DATABASE_URL` uses `postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/postgres?sslmode=disable`. The credential fields come from the KubeBlocks connection Secret. Overcheck runs its bundled `node-pg-migrate` migrations at startup, so no separate migration Job is required.
- **Runtime settings**: `NODE_ENV=production`, `PORT=3000`, `CHECK_RETENTION_DAYS=90`, `SESSION_TTL_HOURS=168`, `SECURE_COOKIES=true`, and `TZ=Asia/Shanghai`.
- **Session security**: `SECURE_COOKIES=true` marks login cookies as HTTPS-only. Open the generated HTTPS hostname; a plain HTTP endpoint cannot keep a browser authenticated.
- **Persistence layout**: PostgreSQL stores `users`, `sessions`, `monitors`, `check_results`, `alert_channels`, `monitor_alert_channels`, `status_pages`, `status_page_monitors`, `incidents`, `incident_updates`, and `incident_monitors`. The template has no application-side filesystem volume.
- **Health probes**: Startup, readiness, and liveness call `GET /health` on the named `http` port. Startup runs every 5 seconds with failure threshold `48`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Runtime identity**: The Pod uses UID/GID `1000`, `runAsNonRoot: true`, `fsGroup: 1000`, `OnRootMismatch`, `RuntimeDefault` seccomp, no automounted ServiceAccount token, no privilege escalation, and all Linux capabilities dropped.
- **First-boot behavior**: A fresh database shows `Set up Overcheck` at `/login`. The first email-and-password registration creates the sole initial administrator; later attempts return HTTP 403. Passwords must contain at least 8 characters. No default administrator email or password is created.
- **Alert configuration**: The upstream alert dispatcher supports Slack, webhook, and email channels. `SMTP_HOST` and `SMTP_FROM` are required for email delivery; neither is set by this template. Slack webhooks and generic webhook channels work without SMTP.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overcheck application | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | Shared database Secret |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-17 completed first-administrator setup, logout and re-login, HTTP and keyword monitors with real check results, API-created and API-listed monitors, two alert channels, a public status page, Pod replacement with preserved state, and database-checked `/health`. The final `50m / 12Mi` request and `500m / 128Mi` limit profile passed a 96.4-second, 60-sample stability window with a `0.0931`-core CPU peak, `120.91Mi` memory peak, `2/274` throttled CFS periods (`0.73%`), zero OOM kills, zero restarts, and continuous readiness. PostgreSQL uses the provider’s `50m / 51Mi` request and `500m / 512Mi` limit profile with a `1Gi` claim.

## Why Deploy Overcheck on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, database lifecycle, persistent storage, public HTTPS, and operations layer for a self-hosted Overcheck instance:

- **One-click deployment**: Create Overcheck, PostgreSQL, database RBAC, a persistent claim, TLS Ingress, and the App entry from one template.
- **Managed Kubernetes foundation**: Let KubeBlocks and Sealos handle database resources, Services, Secrets, storage claims, rollouts, and Pod recovery.
- **Public HTTPS by default**: Use the generated hostname and certificate for secure session cookies and public status pages.
- **Persistent storage**: Keep monitors, accounts, alert channels, status pages, and check history in PostgreSQL on a claim that survives Pod replacement.
- **Pay-as-you-go resources**: Start from the validated `50m / 12Mi` request and `500m / 128Mi` limit profile, then raise CPU, memory, or PostgreSQL storage as monitor count and retention grow.
- **Canvas and AI dialog**: Inspect Pods, logs, events, database status, Claims, and readiness in the same Sealos workspace.

## Deployment Guide

1. Open the [Overcheck template](https://sealos.io/products/app-store/overcheck) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template creates Overcheck, PostgreSQL, database RBAC, the TLS Ingress, and the App entry.
3. A typical deployment completes in 2-3 minutes. Follow the KubeBlocks Cluster, StatefulSet, Pods, Services, Ingress, and claim in Canvas.
4. Wait for the PostgreSQL Cluster to report `Running`, the Overcheck Pod to report `1/1 Running` with zero restarts, and the `1Gi` claim to report `Bound`.
5. Open the App card or the generated HTTPS address. A fresh deployment opens `/login` with the **Set up Overcheck** form.
6. Create the first administrator with an email address and a password of at least 8 characters. This account becomes the initial Admin.
7. Choose **+ New monitor**, select HTTP, keyword, TCP, or ping, set an interval of at least 10 seconds, and save the monitor. Confirm that checks appear in the monitor detail view.
8. Open **Alert channels** to add a webhook or Slack destination, then assign it to a monitor. Use **Send test alert** to verify an externally reachable endpoint.
9. Open **Status pages** to create a page and choose the monitors to publish. Confirm the public `/status/<slug>` page returns HTTP 200.
10. Check `/health` on the public hostname and inspect the Pod log. Before retiring a deployment, review the PostgreSQL claim and any backup requirements.

## Login and Initial Setup

The public entry is `https://<app-host>.<Sealos domain>/`. An unauthenticated visit to `/dashboard` redirects to `/login`. On a fresh database, `/login` shows **Set up Overcheck**; after the first account exists, it shows **Sign in**.

This template creates no default username, email, or password. The credential source is the account created at first setup, an account created by an existing administrator through `POST /api/users`, or an existing PostgreSQL database restored from another deployment.

1. Open the generated HTTPS URL and wait for `/login`.
2. Enter the administrator email address and a password of at least 8 characters, then choose **Create admin account**. The new account receives the `admin` role and signs in automatically.
3. Confirm the header shows the signed-in email and `Admin`, and that `/dashboard/monitors` opens.
4. To sign out, choose **Sign out** in the sidebar. Use **Sign in** with the same email and password to confirm access.
5. Additional users can be created with the required email, password, and `admin`, `editor`, or `viewer` role through `POST /api/users` with an administrator session or bearer token.

Overcheck has no built-in email password reset UI. To recover access, restore a PostgreSQL backup or use an administrator bearer token to update a user with `PATCH /api/users/:id` and a new `password` value of at least 8 characters. Keep a tested database backup before creating production data.

## Using Overcheck

### Monitors and checks

Open **Monitors → + New monitor** to create HTTP, keyword, TCP, or ping checks. The minimum interval is 10 seconds. HTTP and keyword monitors support URL, expected status, request method, timeout, retries, and degraded response-time threshold; keyword monitors also require a body substring. TCP and ping monitors use a host and, for TCP, a port.

Live validation created an HTTP monitor named `Sealos public site` and a keyword monitor named `Sealos website keyword`, both at `10s` intervals. The keyword monitor recorded `up` checks with responses near 700ms, while the HTTP monitor’s response-time threshold marked it `Degraded` when responses exceeded its configured threshold. An API-created HTTP monitor also recorded real `up` results after the 128Mi rollout. Degraded status reflects configured response-time thresholds rather than server availability.

### Alert channels

Open **Alert channels → + New channel** to configure `webhook`, `slack`, or `email`. Webhook channels use `{"url":"https://..."}`; Slack channels use `{"webhookUrl":"https://hooks.slack.com/services/..."}`. Email channels require `{"to":"..."}` and an SMTP server configured through `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_SECURE`. The template leaves SMTP unset.

Live validation created one webhook channel and one Slack-format channel. Both persisted across Pod replacement. Test-alert delivery requires an externally reachable destination; use a real webhook endpoint you control.

### Status pages and incidents

Open **Status pages → + New status page** to create a branded page with an optional logo URL, accent color, selected monitor groups, and a lowercase slug matching `^[a-z0-9-]+$`. The public page is server-rendered at `https://<app-host>.<Sealos domain>/status/<slug>` and supports `24h`, `7d`, `30d`, and `90d` windows. The matching JSON endpoint is `/api/public/status-pages/<slug>?window=7d`.

Live validation created `Sealos Status` with slug `sealos`, displayed `Degraded Performance` for the selected HTTP monitor, and confirmed the public page rendered monitor status, uptime, response time, and incident history.

### REST API and config as code

Open `/api/docs` for the OpenAPI interface. Authenticate JSON API requests with `Authorization: Bearer <token>` from `POST /api/auth/login`, or use a dashboard session cookie. Unauthenticated API calls return HTTP 401. The dashboard is a client of the same API, so monitors, alert channels, status pages, and users are manageable programmatically.

To manage monitors and alert channels from YAML, install the CLI, export a baseline, edit it, and apply it:

```bash
npm install -g @overcheck/cli
export OVERCHECK_URL=https://<app-host>.<Sealos domain>
export OVERCHECK_API_KEY=<bearer-token>
overcheck export -o monitors.yaml
overcheck apply -f monitors.yaml
```

`apply` creates or updates resources by name and deletes resources omitted from the file. Status pages and incidents are not covered by the CLI in `v0.1.1`; manage them through the API or dashboard.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/monitors
```

`GET /health` returns HTTP 200 with `{"status":"ok","checks":{"database":"ok"}}` and a timestamp. `/api/monitors` without credentials returns HTTP 401. `GET /dashboard` redirects to `/login`. Missing routes return HTTP 404. Overcheck `v0.1.1` exposes no Prometheus `/metrics` endpoint.

## Data Persistence and Backup

All durable application state lives in the KubeBlocks PostgreSQL `1Gi` claim: users, sessions, monitors, check results, alert channels, monitor-channel assignments, status pages, incidents, and incident updates. The application container has no persistent local filesystem.

Pod replacement with the same application name reuses the PostgreSQL Cluster and claim, preserving accounts, monitor definitions, check history, alert channels, and public status pages. Creating a new application name creates a fresh PostgreSQL Cluster and an empty Overcheck deployment. Back up PostgreSQL with a consistent method such as `pg_dump` or a volume snapshot; include the Overcheck image version and the KubeBlocks connection Secret when documenting a restore.

The 90-day check retention window bounds check-result growth. Monitor count, check frequency, and retention determine database size, so reduce `CHECK_RETENTION_DAYS` if you run many high-frequency checks on a small claim.

## Scaling

This template fixes Overcheck to one replica through `spec.replicas: 1` and matching Launchpad minimum and maximum annotations. The application uses PostgreSQL for shared state, while its in-process scheduler owns active timers. Horizontal scale-out requires an explicit scheduling and leader/worker design; use this template as a single-replica baseline.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses requests of `50m` CPU and `12Mi` memory and limits of `500m` CPU and `128Mi` memory. Change one tier at a time, restart the rollout, and repeat administrator login, monitor listing, creation of a real monitor, public status-page rendering, `/health`, OOM checks, CFS throttling inspection, and a 60-second stability sample. Raise memory for many concurrent monitors, larger dashboards, or heavy incident history, and raise CPU for sustained check frequency or API concurrency.

The PostgreSQL claim starts at `1Gi`. Monitor `check_results` growth and database usage in Canvas, then expand the claim through its StorageClass before check history, indexes, or incident records exhaust it. Scale PostgreSQL resources through its KubeBlocks Cluster if database CPU or memory becomes the limit.

## Troubleshooting

### The first visit still shows Sign in

A database with at least one user always shows **Sign in** at `/login`. Confirm you opened the intended application URL and inspect the users table through the API or PostgreSQL. If you need a clean setup, deploy a new application name or restore an empty database; deleting only the browser session does not reset accounts.

### Login succeeds but the next page returns to Sign in

The template sets `SECURE_COOKIES=true`. Use the generated `https://` Ingress hostname and verify the certificate and HTTPS redirect. Browser access over plain HTTP will not return a Secure session cookie. Confirm the Ingress hostname matches the host used in the browser and inspect the response headers for `Set-Cookie`.

### A monitor stays Degraded or Down

Open the monitor detail view and inspect recent check errors and response times. Confirm the Sealos Pod can reach the target over DNS and network, and verify the expected HTTP status, keyword substring, TCP port, or ping destination. Check `degradedAfterMs`: an `up` response slower than that threshold is displayed as `Degraded`. Raise timeout or retries for slow targets and confirm outbound policy allows the monitored destination.

### Status page returns 404

Confirm the status page exists under **Status pages**, its exact lowercase slug matches the URL, and at least the intended monitors are associated. The public routes are `/status/<slug>` and `/api/public/status-pages/<slug>`. A missing slug returns HTTP 404.

### Overcheck Pod is unready or login returns a server error

Check PostgreSQL first, then the init container and application log:

```bash
kubectl get cluster,statefulset,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <overcheck-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <overcheck-pod> -c <app-name> --tail=300
kubectl describe pod -n <namespace> <overcheck-pod>
```

If `wait-for-postgresql` times out, inspect the KubeBlocks Cluster, its PostgreSQL Pod, the generated connection Secret, and the `1Gi` claim. If the application exits after the waiter succeeds, check `DATABASE_URL` and the migration log. If the container OOMKills or throttles heavily, inspect `/sys/fs/cgroup/memory.events` and `/sys/fs/cgroup/cpu.stat`, then raise the validated `500m / 128Mi` limit rather than lowering below it.

### Email alerts do not send

This template configures no SMTP server. Add `SMTP_HOST`, `SMTP_FROM`, and the required port and credential variables to the StatefulSet, restart the rollout, and retest an email channel. Slack and webhook alerts do not require SMTP; verify that their target URLs are reachable from the cluster.

### Getting Help

- [Overcheck README](https://github.com/overcheck/overcheck/blob/v0.1.1/README.md)
- [Overcheck config-as-code documentation](https://github.com/overcheck/overcheck/blob/v0.1.1/docs/config-as-code.md)
- [Overcheck GitHub issues](https://github.com/overcheck/overcheck/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Overcheck is licensed under the [GNU Affero General Public License v3.0 or later](https://github.com/overcheck/overcheck/blob/v0.1.1/LICENSE). This Sealos template is distributed under the templates repository license.
