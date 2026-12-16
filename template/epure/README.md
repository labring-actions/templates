# Deploy and Host Epure on Sealos

Epure is an open-source, Sentry-SDK-compatible error tracking platform for small software teams. This Sealos template runs Epure 0.2.2 as one StatefulSet replica with one KubeBlocks PostgreSQL 16.4 replica, one 1Gi artifacts volume, one 1Gi database volume, and generated HTTPS access.

![Epure website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/epure/website-screenshot.webp)

## About Hosting Epure

The template creates the Epure StatefulSet, a KubeBlocks PostgreSQL cluster with a dedicated database initialization Job, two persistent volume claims, a ClusterIP Service, a TLS Ingress, and a Sealos App entry. One Epure binary runs the dashboard, Sentry-compatible ingestion endpoint, durable worker, release and source-map handling, alerting, webhooks, and Cron Monitor processing. PostgreSQL stores issue, event, receipt, session, workspace, and configuration state; `/data/artifacts` stores uploaded release artifacts.

Authentication uses email and password with secure session cookies. A fresh installation has no preseeded account or fixed password. Public workspace registration is enabled while `EPURE_REGISTRATION` is unset, so each completed registration creates a workspace and owner membership. After the required workspaces exist, set `EPURE_REGISTRATION=false` to close public signup while retaining sign-in and invitation links.

The generated Ingress supplies the public HTTPS origin used by `EPURE_PUBLIC_URL`, CORS, and secure sessions. The database is private inside the workspace. KubeBlocks creates the connection Secret consumed by the application and initialization Job, while Epure runs its embedded migrations and applies separate credentials for the `epure_ingest` and `epure_app` database roles at startup.

## Common Use Cases

- **Application error monitoring**: Keep the official Sentry SDK and point it at an Epure DSN to collect exceptions and readable stack traces.
- **Small-team SaaS operations**: Group issues, track releases and regressions, add alerts and webhooks, and triage new failures from one dashboard.
- **Private production telemetry**: Keep error payloads, source maps, projects, and account data in a self-hosted PostgreSQL database under your control.
- **Multi-project engineering teams**: Organize applications into workspaces with projects, members, roles, DSN rotation, and database row-level security.
- **Lightweight issue tracking**: Use keyboard triage, spike protection, Cron Monitors, and test fixtures without operating a large observability stack.

## Dependencies for Epure Hosting

- A Sealos workspace able to schedule one Epure replica at `500m / 128Mi` and one KubeBlocks PostgreSQL replica at `500m / 512Mi`.
- Two `1Gi` ReadWriteOnce claims on the `openebs-backup` StorageClass: one for PostgreSQL and one for Epure artifacts.
- A public HTTPS hostname for secure browser sessions, ingestion, CORS, and generated project links. Sealos supplies the Ingress hostname and certificate.
- A modern browser for registration, project setup, issue triage, release uploads, and settings.
- A Sentry-compatible SDK or a direct Envelope API client for sending events. The official JavaScript fixture was validated with this deployment.
- Outbound network access for optional OAuth, webhook, alert-email, or public source-map integrations. Core registration, ingestion, issue grouping, and triage use the deployed services.
- The template includes the web UI, ingestion worker, and job loops in one Epure container. It requires no Redis cache, message broker, Kafka, ClickHouse, or object-storage bucket.

### Deployment Dependencies

- [Epure official website](https://epure.sh) - Product overview, hosted service, and documentation entry.
- [Epure documentation](https://epure.sh/docs) - Architecture, deployment, DSN migration, platforms, and self-hosting guides.
- [Epure GitHub repository](https://github.com/epure-sh/epure) - Source code, releases, issues, and release notes.
- [Epure production Compose file](https://github.com/epure-sh/epure/blob/v0.2.2/deploy/docker-compose.prod.yml) - Official HTTPS, PostgreSQL, role URL, session, and health-check configuration.
- [Epure runtime image definition](https://github.com/epure-sh/epure/blob/v0.2.2/Dockerfile.runtime) - Release image layout, non-root user, `/data/artifacts`, port, and entry command.
- [Epure durable ingestion contract](https://github.com/epure-sh/epure/blob/v0.2.2/docs/durable-ingestion.md) - PostgreSQL acceptance boundary, retry behavior, quotas, and readiness details.
- [Epure installation guide](https://epure.sh/docs/self-hosting/installation) - Upstream self-hosting guidance and supported platforms.
- [Epure GitHub issues](https://github.com/epure-sh/epure/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/epure`)**: Defines the title, official site and repository, localized descriptions, README links, icon, screenshot, generated `app_name`, and generated `app_host`.
- **Database RBAC (`${{ defaults.app_name }}-pg`)**: Creates a ServiceAccount, namespace-scoped Role, and RoleBinding for the KubeBlocks database components.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Runs PostgreSQL `16.4.0` with one replica, a `1Gi` ReadWriteOnce data claim on `openebs-backup`, and a generated connection Secret named `${{ defaults.app_name }}-pg-conn-credential`.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL, create or update the `epure` login role, create the `epure` database when absent, and assign database ownership. It reads host, port, username, and password from the KubeBlocks connection Secret.
- **Epure StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1` and fixed Launchpad minimum and maximum replica annotations. Its `wait-for-epure-database` init container verifies that the `epure` role can query the `epure` database before the application starts.
- **Epure container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/epure-sh/epure:v0.2.2` with `EPURE_MODE=all`, listens on `8080/tcp`, serves the dashboard and Sentry ingestion API, and runs the durable worker, alert jobs, and lifecycle jobs in the same process.
- **Artifact volume (`vn-data`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and mounted at `/data`; `EPURE_ARTIFACTS_DIR` points to `/data/artifacts`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service publishes port `80/tcp` and forwards traffic to the Epure container port named `http`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes the generated hostname with managed TLS, HTTPS redirect, a `32m` request-body limit, 64k request and proxy buffers, 300-second read and send timeouts, and 30-day caching for common scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered resources include one KubeBlocks Cluster, one initialization Job, one application StatefulSet with one init container, two data claims, the application Service, the provider-created database Services, one Ingress, one App entry, and provider-created Secrets and ConfigMaps. The template creates no Redis, message broker, object bucket, or application ConfigMap.

**Configuration:**

- **Image and port**: `ghcr.io/epure-sh/epure:v0.2.2@sha256:2fb473a841fef7f57c838d311cc5719fd77ddf80e8d8f9021fecda904431251a`, version `0.2.2`, with `imagePullPolicy: IfNotPresent`. The application listens on `0.0.0.0:8080`.
- **Runtime mode**: `EPURE_MODE=all`, `EPURE_BIND=0.0.0.0:8080`, `EPURE_ARTIFACTS_DIR=/data/artifacts`, and `TZ=Asia/Shanghai`.
- **Public origin**: `EPURE_PUBLIC_URL` and `EPURE_CORS_ORIGINS` both use `https://<app-host>.<Sealos domain>`. A hostname change requires updating both values so secure sessions, API calls, and generated links use the browser origin.
- **Session security**: `EPURE_SESSION_SECURE=1` restricts dashboard cookies to HTTPS. Serve the deployment through its generated TLS Ingress and keep the public URL on HTTPS.
- **Default password policy**: `EPURE_ALLOW_EXAMPLE_PASSWORDS=0` rejects the published local-development database passwords. KubeBlocks generates a private credential, which the init Job and application consume from the same connection Secret.
- **Database URLs**: The application receives `DATABASE_URL` for the owner role, `EPURE_INGEST_DATABASE_URL` for `epure_ingest`, and `EPURE_APP_DATABASE_URL` for `epure_app`. Startup runs all embedded migrations and applies the supplied role passwords through `DATABASE_URL`; the two restricted roles support row-level security boundaries.
- **Registration control**: `EPURE_REGISTRATION` is initially unset, matching upstream behavior and allowing the first workspace owner to register. Set it to `false` after provisioning and restart the StatefulSet. Public signup closes; password login and invitation registration remain available.
- **Persistence layout**: PostgreSQL holds transactional data, events, receipts, issue groups, sessions, and workspace configuration on its `1Gi` KubeBlocks claim. `/data/artifacts` on the StatefulSet claim stores uploaded release files and source maps.
- **Health probes**: Startup and readiness call `GET /health/ready`; startup runs every 5 seconds with failure threshold `60`, and readiness runs every 10 seconds with threshold `6`. Liveness calls `GET /health` every 30 seconds with threshold `3`. Readiness verifies both restricted database pools and fails on a dead-letter job or ingestion lag above five minutes.
- **Ingress request handling**: The Ingress accepts request bodies up to `32m` and uses 300-second proxy timeouts. Epure separately enforces its documented ingestion and release-upload limits, including a `32Mi` release-file ceiling.
- **Runtime identity**: The Epure Pod runs as non-root UID/GID `65532`, uses `fsGroup: 65532` with `OnRootMismatch`, applies `RuntimeDefault` seccomp, disables ServiceAccount token mounting, prevents privilege escalation, and drops all Linux capabilities.
- **Optional surfaces**: `EPURE_MCP_ENABLED=false` keeps the embedded MCP surface disabled. Google and GitHub OAuth remain disabled until their upstream credentials are supplied; password authentication is enabled.
- **Initialization behavior**: The init Job waits up to five minutes for PostgreSQL, the database wait container tolerates a slow first KubeBlocks rollout, and the application startup probe allows five minutes for migrations and durable-worker initialization.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Epure application | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce |
| `wait-for-epure-database` init container | 50m | 500m | 12Mi | 128Mi | Shared Epure claim |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | No claim |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-17 exercised account registration, workspace onboarding, project creation, DSN generation, an official Sentry browser-envelope request that returned HTTP 202, Issue rendering, missing-asset HTTP 404, unauthenticated API HTTP 401, and `/health/ready`. The `128Mi` Epure limit passed the complete workflow with zero restarts. An 84-second post-action sample recorded a `0.0212`-core CPU peak, `25.2Mi` memory peak, `0/639` throttled CFS periods, zero OOM kills, and continuous readiness. The retained Epure limits are `500m` CPU and `128Mi` memory. KubeBlocks PostgreSQL remains on the `500m / 512Mi` provider starting profile with a `1Gi` claim.

## Why Deploy Epure on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, database lifecycle, persistent storage, public HTTPS, and operations layer for a self-hosted Epure workspace:

- **One-click deployment**: Create Epure, PostgreSQL, database initialization, persistent claims, networking, TLS, and the App entry from one template.
- **Managed Kubernetes foundation**: Let KubeBlocks and Sealos handle database resources, Services, Secrets, storage claims, and scaling primitives.
- **Public HTTPS by default**: Use the generated hostname and certificate for secure sessions and Sentry ingestion.
- **Persistent storage**: Keep transactional data and release artifacts on Kubernetes claims that survive Pod replacement.
- **Pay-as-you-go resources**: Start from the validated Epure profile and raise CPU, memory, or storage as event volume and retention grow.
- **Canvas and AI dialog**: Inspect Pods, logs, events, database status, Claims, and readiness inside the same Sealos workspace.

## Deployment Guide

1. Open the [Epure template](https://sealos.io/products/app-store/epure) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template creates Epure, PostgreSQL, the initialization Job, TLS routing, and the App entry.
3. A typical deployment completes in 2-3 minutes. A first KubeBlocks PostgreSQL rollout can take about four minutes while its image layers and data volume initialize; follow the Cluster, Job, StatefulSet, Pods, Services, and claims in Canvas.
4. Wait for the PostgreSQL Cluster to report `Running`, the `pg-init` Job to report `Completed`, the Epure Pod to report `1/1 Running` with zero restarts, and both `1Gi` claims to report `Bound`.
5. Open the App card or the generated HTTPS address and choose the account registration action.
6. Register with an email address and a password of at least 12 characters. Successful registration creates a workspace with the new account as its owner.
7. Complete the project setup or create a project from **Projects**, select a client stack, and copy the project DSN.
8. Send one test error through an official Sentry SDK with tracing, replay, and profiling sample rates set to `0`, or use the project's test-event action. Confirm the ingest request is accepted and the issue appears under **Issues**.
9. Open `/health/ready` and confirm `"status":"ok"`, `"database":"ok"`, zero queue depth, and zero dead letters. Inspect the Pod log for continuing errors.
10. After the needed workspaces exist, set `EPURE_REGISTRATION=false` in the Epure container environment, restart the StatefulSet, and confirm `/api/v1/auth/config` reports `registration_enabled:false` while email login still works.
11. Before retiring a deployment, review both persistent volume claims and any backup or restore requirements. Removing an app can leave storage claims behind for inspection.

## Login and Initial Setup

The public entry is `https://<app-host>.<Sealos domain>/`, which leads to `/login` when signed out. This template has no preselected administrator email, default username, or fixed password. Account credentials come from registration, workspace invitations, or optional OAuth providers that an operator configures.

1. Open `/login` and choose the account registration action.
2. Enter an email address and a password of at least 12 characters.
3. Epure signs the new account in and creates its first workspace with `owner` membership.
4. Complete the onboarding flow or open **Projects**, create a project, and copy the DSN from the setup wizard or **Settings → SDK connection**.
5. Use the DSN in an application, trigger one test error, open **Issues**, and confirm the grouped issue and event count.
6. Sign out and back in with the registered email and password to confirm access.

Public registration stays open while `EPURE_REGISTRATION` is unset. Set `EPURE_REGISTRATION=false` after the intended accounts and invitations are provisioned; Epure then rejects public workspace registration while password sign-in and invitation-based registration continue to work. Workspace owners manage members and roles from **Team**.

Signed-in users can change their password from the account security settings after entering the current password. Epure self-hosting in this release does not send password-reset email. Preserve access by inviting a second workspace owner before a sole owner could lose access, and keep a tested PostgreSQL backup for account recovery. A backup restore provides the supported recovery path for a sole-owner credential loss.

## Using Epure

### Send errors with a Sentry SDK

Create a project and copy its DSN, which includes the public key and numeric project ID. Configure the official Sentry SDK with that DSN and set `tracesSampleRate`, replay sample rates, and `profilesSampleRate` to `0`. Epure stores errors, grouped issues, stack traces, source maps, releases, regressions, alerts, webhooks, and Cron Monitor data. It focuses on error tracking, so tracing, replay, profiling, generic logs, and infrastructure metrics are outside its stored payload scope.

The validated workflow used the official browser Envelope fixture with a matching DSN. The ingest request returned HTTP 202 and the dashboard displayed `TypeError: Cannot read property 'x' of undefined` with one event on the Issues page. The project also showed the expected generated DSN during the five-step onboarding flow.

### Group, triage, and alert

**Issues** groups repeated errors and exposes event counts, last-seen time, priority, stack traces, and release context. **Releases** and source-map artifacts connect errors to application builds. **Alerts** and **Output Channels** configure notification rules and destinations for new issues, regressions, and spikes. **Cron Monitors** track scheduled check-ins.

The Epure image enforces PostgreSQL row-level security with separate `epure_app` and `epure_ingest` roles. Workspace membership, role checks, project DSNs, and durable ingestion receipts are stored in PostgreSQL, so Pod replacement preserves the account, project, DSN, issues, and settings as long as the original claims remain attached.

### Health and operational checks

`GET /health/ready` returns HTTP 200 with JSON containing the application and database status, lost-event counter, queue depth, durable queue bytes, dead-letter count, and ingest lag. In live validation it returned:

```json
{"status":"ok","database":"ok","lost_event_count":0,"queue_depth":0,"durable_queue_bytes":0,"dead_letter_count":0,"ingest_lag_ms":0}
```

Readiness returns HTTP 503 when either restricted database pool fails, when a dead-letter job exists, or when the oldest accepted job has waited more than five minutes. This protects event durability by removing an unhealthy instance from traffic. `GET /health` is the lightweight liveness endpoint and returns `{"status":"ok"}`.

The Epure container handles web, ingestion, and background execution together. Startup runs schema migrations, applies role passwords, initializes the session store, and starts the durable worker and scheduled jobs. Inspect current and previous container logs after upgrades, database maintenance, or an unexpected restart.

## Data Persistence and Backup

Two `1Gi` ReadWriteOnce claims hold durable state. The KubeBlocks PostgreSQL claim stores users, workspaces, memberships, sessions, projects, DSNs, issues, event bodies, receipts, alerts, webhooks, monitors, releases, and configuration. The Epure `vn-data` claim mounted at `/data` stores uploaded artifacts under `/data/artifacts`, including release files and source maps.

Back up PostgreSQL and `/data/artifacts` together so issue records, source maps, and releases remain aligned. Use a consistent PostgreSQL backup method such as `pg_dump` or a volume snapshot, and record the Epure image version, database role configuration, and KubeBlocks connection Secret with the backup. Source-map uploads reference release artifacts in `/data/artifacts`; restoring only one side leaves release debugging incomplete.

Pod replacement with the same application name reuses both claims and keeps accounts, projects, DSNs, issues, and uploaded artifacts. A new application name creates fresh claims and an empty workspace. Review unused StatefulSet and KubeBlocks claims in Canvas before deleting a deployment permanently.

## Scaling

This template fixes Epure to one replica through `spec.replicas` and the Launchpad minimum and maximum replica annotations. Version `0.2.2` supports `EPURE_MODE=all`, and the ReadWriteOnce `/data` claim holds release artifacts for that one application process. Horizontal availability requires a multi-replica architecture with shared artifact access and worker coordination; use this template as the single-replica baseline for that design.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses requests of `50m` CPU and `12Mi` memory and limits of `500m` CPU and `128Mi` memory. Change one resource step at a time, create a new rollout, and repeat account login, project access, a real Envelope ingestion, Issues rendering, `/health/ready`, OOM checks, CFS throttling inspection, and a 60-second stability sample. Raise memory first for larger event bursts, source-map workloads, or higher retention, and raise CPU for sustained ingestion or dashboard concurrency. PostgreSQL has an independent KubeBlocks resource profile and can be scaled separately.

Both claims start at `1Gi`. Monitor PostgreSQL and `/data/artifacts` usage in Canvas, then expand the corresponding storage through its StorageClass before event bodies, indexes, receipts, source maps, or release files consume the remaining capacity. Preserve the full contents of each volume when moving to larger claims.

## Troubleshooting

### Login succeeds, then the browser returns to the sign-in page

Epure uses HTTPS-only session cookies because the template sets `EPURE_SESSION_SECURE=1`. Open the generated HTTPS hostname, confirm the Ingress serves a valid certificate, and verify that `EPURE_PUBLIC_URL` and `EPURE_CORS_ORIGINS` equal the browser origin with `https://` and no trailing slash. An HTTP-only probe can reach `/health` while the dashboard session fails. After changing the hostname, update both environment values and restart the Pod.

### The Epure Pod stays unready during first deployment

KubeBlocks must finish provisioning PostgreSQL, the `pg-init` Job must create the `epure` role and database, and Epure must run its migrations before the application becomes ready. This took about four minutes on the first rollout during Sealos validation. Inspect status and logs:

```bash
kubectl get cluster,job,statefulset,pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <epure-pod> -c wait-for-epure-database --tail=200
kubectl logs -n <namespace> <epure-pod> -c <app-name> --tail=300
```

If `/health/ready` returns HTTP 503 after startup, check the response fields. Database connectivity failures, any dead-letter job, or ingestion lag above five minutes remove the Pod from readiness. Repair the database or dead-letter cause and inspect durable-ingestion records before bypassing probes.

### Public registration is disabled or creates the wrong workspace

`EPURE_REGISTRATION=false` blocks new public workspace signup with HTTP 403 while email login and invitation tokens continue to work. Set the value to `true` or remove it, restart the StatefulSet, and confirm `registration_enabled` through `GET /api/v1/auth/config`. After the intended owners register, restore `false` and verify the same endpoint. Each self-service registration creates a separate workspace with that user as owner.

### Events are rejected or do not appear under Issues

Use the exact DSN from the target project. The ingest route is `/api/<project-id>/envelope/?sentry_key=<public-key>`, and a successful official Envelope request returned HTTP 202 during validation. Confirm that the SDK uses the current DSN, sends error envelopes, and disables unsupported tracing, replay, and profiling sample rates. Check `/health/ready` for queue depth, dead letters, and ingest lag, then inspect the application log. A missing static path returns HTTP 404, while an unauthenticated project API request returns HTTP 401.

### The container restarts or resource use grows

Inspect termination reason, memory events, CFS throttling, and live usage before raising one resource tier:

```bash
kubectl describe pod -n <namespace> <epure-pod>
kubectl exec -n <namespace> <epure-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <epure-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
```

The validated application limit is `500m` CPU and `128Mi` memory with zero OOM kills and zero restarts during the complete core workflow and stability sample. Raise memory for higher traffic, larger source maps, or longer retention, and raise CPU for sustained ingestion concurrency. Confirm that PostgreSQL remains on a separate healthy `500m / 512Mi` profile and has claim capacity available.

### Accounts, projects, or issue history disappear after recreation

Application identity determines the generated Service, claims, KubeBlocks Cluster, Job, Secret, and Ingress names. Creating a deployment with a new name creates an empty stack. Check that the current StatefulSet and PostgreSQL Cluster still reference the original claims:

```bash
kubectl get statefulset,cluster,pod,pvc -n <namespace> | grep <app-name>
```

Restore PostgreSQL and `/data/artifacts` together into the claims for the original application identity. Keep the KubeBlocks connection Secret consistent with the restored database roles; the Epure startup migration applies role passwords from the three database URLs before the deployment reports ready.

### Getting Help

- [Epure documentation](https://epure.sh/docs)
- [Epure installation guide](https://epure.sh/docs/self-hosting/installation)
- [Epure durable ingestion contract](https://github.com/epure-sh/epure/blob/v0.2.2/docs/durable-ingestion.md)
- [Epure GitHub issues](https://github.com/epure-sh/epure/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Epure is licensed under the [GNU Affero General Public License v3.0](https://github.com/epure-sh/epure/blob/v0.2.2/LICENSE). The `@epure-sh/cli` and `@epure-sh/mcp` client packages use Apache-2.0. This Sealos template is distributed under the templates repository license.
