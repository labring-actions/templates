# Deploy and Host Lalabase on Sealos

Lalabase is an open-source project workspace for client work that keeps projects, tickets, time tracking, documents, meeting notes, and an AI assistant in one place. This Sealos template runs the official Lalabase 2026.12.1 image as a web and worker pair, backed by a KubeBlocks PostgreSQL 16.4 cluster with pgvector, a KubeBlocks Redis 7.2.7 cluster with Sentinel, two persistent volumes, generated HTTPS routes, and a seeded administrator account.

![Lalabase official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/lalabase/website-screenshot.webp)

## About Hosting Lalabase

Lalabase combines a Rails web application, a Solid Queue worker, PostgreSQL with vector search, and Redis for Action Cable and background coordination. Client organisations, projects, tickets, time entries, knowledge notes, uploaded files, meetings, and AI context live in PostgreSQL. Uploaded attachments use Active Storage on the persistent `/rails/storage` volume, while Rails cache fragments and Solid Queue cache data use `/rails/tmp/cache/store`.

This template creates one Lalabase StatefulSet with a web container and a worker container, two 1Gi ReadWriteOnce volumes, a ClusterIP Service, a root HTTPS Ingress, a dedicated `/cable` WebSocket Ingress, and a Sealos App entry. A KubeBlocks PostgreSQL 16.4 cluster runs with the embedded pgvector extension, and a KubeBlocks Redis 7.2.7 replication cluster provides Redis and Sentinel services.

Two Jobs prepare the instance. The `pg-init` Job creates the `lalabase` database and enables the `vector` extension. The `setup` Job runs Rails database preparation once and creates the first backend administrator when no administrator exists. The web and worker containers start only after PostgreSQL contains an administrator and Redis answers `PING`.

## Common Use Cases

- **Client project delivery**: keep requirements, tickets, meeting notes, documents, and delivery status together for each client engagement.
- **Agency time tracking**: record billable and non-billable time against tickets and review open time in organisation reports.
- **Project knowledge base**: write internal notes, upload client files, and search project knowledge from one workspace.
- **Meeting follow-up**: keep meeting notes next to the tickets and documents they affect.
- **Private AI-assisted project memory**: run the workspace and its source-citing assistant inside your own Kubernetes namespace.

## Dependencies for Lalabase Hosting

The template supplies the Lalabase web and worker workloads, the PostgreSQL and Redis clusters, the database and cache preparation Jobs, both persistent volumes, the Service, both HTTPS Ingresses, and the App entry. You provide a Sealos namespace with enough quota for one application Pod with two containers, one PostgreSQL Pod, one Redis Pod, one Sentinel Pod, and five 1Gi volumes.

The web and worker containers connect to PostgreSQL through the `-pg-conn-credential` Secret on port `5432`. The worker and web containers connect to Redis through the `-redis-redis-account-default` Secret on port `6379`. The two application volumes are ReadWriteOnce, so the web and worker containers run in the same StatefulSet Pod and share the mounts.

The template does not configure outbound email. Lalabase works without SMTP: the administrator creates users and receives a one-time temporary password in the admin console. Email-based password reset requires SMTP settings such as `SMTP_ADDRESS`, `SMTP_PORT`, `SMTP_USERNAME`, and `SMTP_PASSWORD` in the application environment.

### Deployment Dependencies

- [Lalabase official website](https://lalabase.com) - Product overview, feature tour, pricing, and demo
- [Lalabase documentation](https://lalabase.com/docs) - Installation, administration, and feature guides
- [Lalabase GitHub repository](https://github.com/lalabase/lalabase) - Source code, issues, releases, and deployment files
- [Lalabase 2026.12.1 release](https://github.com/lalabase/lalabase/releases/tag/2026.12.1) - Release used by this template
- [Official Docker Compose file](https://github.com/lalabase/lalabase/blob/2026.12.1/compose.yml) - Web, worker, PostgreSQL, Redis, and Caddy topology
- [Lalabase container image](https://github.com/lalabase/lalabase/pkgs/container/lalabase) - Published GHCR image used by this template
- [Lalabase GitHub issues](https://github.com/lalabase/lalabase/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Sealos platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Lalabase StatefulSet**: one replica with a web container running Puma on port `3000` and a worker container running `bundle exec rails solid_queue:start`.
- **Web container**: serves the Rails application, organisation and project pages, the `/admin` backend, Action Cable, Active Storage endpoints, and the `/up` health endpoint.
- **Worker container**: runs the Solid Queue supervisor, dispatcher, worker, and scheduler for notifications, documentation polling, cleanup, embeddings maintenance, and other recurring jobs.
- **Application storage volume**: one 1Gi ReadWriteOnce volume mounted at `/rails/storage` in both containers for Active Storage uploads and other persisted application files.
- **Application cache volume**: one 1Gi ReadWriteOnce volume mounted at `/rails/tmp/cache/store` in both containers for Rails cache entries and Solid Queue cache data shared by web and worker.
- **PostgreSQL Cluster**: a KubeBlocks `postgresql` Cluster on `postgresql-16.4.0` with one replica, a 1Gi data volume, the `Noop` switch policy, and the `kubeblocks.io/extra-env` annotation `KB_EMBEDDED_PGVECTOR=on`.
- **PostgreSQL credentials**: the `<app-name>-pg-conn-credential` Secret supplies `host`, `port`, `username`, and `password` to the Jobs, init containers, web container, and worker container.
- **Redis Cluster**: a KubeBlocks `redis` replication Cluster on `redis-7.2.7` with one Redis replica and one Sentinel replica, each with a 1Gi data volume.
- **Redis credentials**: the `<app-name>-redis-redis-account-default` Secret supplies the Redis password to the web container, worker container, and `wait-for-redis` init container.
- **`pg-init` Job**: waits for PostgreSQL, creates the `lalabase` database when absent, and enables the `vector` extension.
- **`setup` Job**: runs `bundle exec rails db:prepare` and executes `lalabase:setup` when the `beusers` table has no administrator.
- **`wait-for-pgvector` init container**: gates the `setup` Job until the `vector` extension exists in the `lalabase` database.
- **`wait-for-postgres` init container**: gates the application Pod until pgvector is present and the `beusers` table contains an administrator.
- **`wait-for-redis` init container**: gates the application Pod until Redis answers `PING` with the generated password.
- **PostgreSQL RBAC**: a dedicated ServiceAccount, Role, and RoleBinding for the KubeBlocks PostgreSQL provider.
- **Redis RBAC**: a dedicated ServiceAccount, Role, and RoleBinding for the KubeBlocks Redis provider.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `3000`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for static assets.
- **WebSocket Ingress**: publishes `/cable` on the same host with `backend-protocol: WS`, a `32m` request-body limit, and 3600-second read and send timeouts for Action Cable.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public HTTPS URL from the Sealos desktop and Launchpad.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, runs as UID/GID `1000` with `fsGroup` `1000`, disables privilege escalation, drops all capabilities, and mounts no service account token.

**Configuration:**

- **Image**: `ghcr.io/lalabase/lalabase:2026.12.1@sha256:38abadceef49b7d2655646327dbe9e3e29190fcb0ace765c5a49e1cf32d17af4`
- **Ports**: container `3000`, Service `80/tcp`, public HTTPS through the root Ingress, and WebSocket traffic through the `/cable` Ingress
- **Public URL**: `LALABASE_HOST=<app_host>.<Sealos domain>`; `LALABASE_FORCE_SSL=true` keeps cookies and redirects on HTTPS
- **Web concurrency**: `RAILS_MAX_THREADS=3` for Puma; the web container does not run Solid Queue, so three connections cover the web pool
- **Worker concurrency**: `RAILS_MAX_THREADS=5` for Solid Queue; three worker threads plus the heartbeat and polling connections use the five-connection pool
- **Rails secrets**: `SECRET_KEY_BASE` receives a random 96-character value at deployment; keep it stable across restarts and backups
- **Active Record encryption**: `ACTIVE_RECORD_ENCRYPTION_PRIMARY_KEY`, `ACTIVE_RECORD_ENCRYPTION_DETERMINISTIC_KEY`, and `ACTIVE_RECORD_ENCRYPTION_KEY_DERIVATION_SALT` receive random values at deployment; changing them makes existing encrypted fields unreadable
- **Database**: `DATABASE_NAME=lalabase`; host, port, username, and password come from the `-pg-conn-credential` Secret
- **Redis**: `REDIS_URL=redis://:<password>@<redis-host>:6379/0`; the host uses the generated Redis Service and the password comes from the `-redis-redis-account-default` Secret
- **Administrator inputs**: `admin_email` and `admin_password` are required. They create the first backend administrator only while no administrator exists.
- **Persistence**: `/rails/storage` and `/rails/tmp/cache/store`, each on a 1Gi ReadWriteOnce volume
- **Health checks**: startup and readiness probes request `/up` every ten seconds; liveness requests `/up` every thirty seconds. Startup allows ten minutes for first-boot migrations and administrator creation.
- **Timezone**: `TZ=Asia/Shanghai`
- **First boot**: `pg-init` creates the database and enables pgvector, `setup` prepares the schema and administrator, and the application Pod starts after PostgreSQL contains an administrator and Redis is reachable

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lalabase web container | 200m | 2 | 51Mi | 512Mi | Two 1Gi ReadWriteOnce volumes, shared with the worker |
| Lalabase worker container | 100m | 1 | 102Mi | 1024Mi | Same two 1Gi ReadWriteOnce volumes |
| `wait-for-postgres` and `wait-for-redis` init containers | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-pgvector` init container | 50m | 500m | 12Mi | 128Mi | None |
| `setup` Job | 100m | 1 | 102Mi | 1024Mi | None |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| Application volumes | - | - | - | - | Two 1Gi ReadWriteOnce PVCs |

Live Sealos validation exercised the fresh deployment through administrator login, creation of a regular user with a temporary password, user sign-in, project and ticket creation, a 30-minute time entry, and a knowledge note. The web container settled near `346Mi` memory with zero CFS-throttled periods at a `2` CPU limit. The worker settled near `373Mi` memory with about `1.5%` CFS-throttled periods at a `1` CPU limit. A `512Mi` worker limit reached about `486Mi` memory after the stability window, so the template keeps `1024Mi` for the worker. The tested Pod completed three resource-driven replacements with zero restarts and retained the administrator, user, project, ticket, time entry, and note.

## Why Deploy Lalabase on Sealos?

- **One-click project workspace**: create the application, two databases, persistent volumes, HTTPS routes, and desktop entry from one template.
- **Managed data services**: KubeBlocks supplies PostgreSQL 16.4 with pgvector and Redis 7.2.7 with Sentinel through generated credentials and storage.
- **Persistent client data**: keep projects, tickets, time entries, notes, and attachments across Pod replacements.
- **Public HTTPS and WebSocket routing**: publish the workspace and Action Cable through the generated Sealos host.
- **Kubernetes operations**: inspect Pods, Jobs, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start with measured requests and raise CPU or memory from the workload resource card.
- **Namespace isolation**: keep application state, database credentials, and Redis credentials inside a dedicated namespace.
- **AI-ready project context**: run the source-citing assistant inside your own infrastructure and control outbound model access.

## Deployment Guide

1. Open the [Lalabase template](https://sealos.io/products/app-store/lalabase) and click **Deploy Now**.
2. Keep the generated application name and public host. Set `admin_email` to the first administrator address and `admin_password` to a strong password with at least 12 characters.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first boot can take longer while PostgreSQL, Redis, and the two preparation Jobs finish. Open Canvas after deployment to watch the workloads and Jobs.
4. Wait until the PostgreSQL Cluster and Redis Cluster report `Running`, the `<app-name>-pg-init` Job reports `Completed`, the `<app-name>-setup` Job reports `Completed`, and the Lalabase Pod reports `2/2 Running`.
5. Open `https://<app-host>/admin`. The admin login page opens at `/admin/log_in`.
6. Sign in with the configured `admin_email` and `admin_password`.
7. Create the first regular user from `/admin/users/new`, choose a new or existing organisation, and copy the one-time temporary password shown after creation.
8. Sign out of the admin console, open `/users/sign_in`, and sign in as the new user. Create a project, add a ticket, record time, and add a knowledge note to confirm the workspace.
9. Expand the two 1Gi application volumes and the database volumes before attachments, cache entries, or metadata approach their limits.

## Login and Access

The administrator entry URL is `https://<app-host>/admin`, which redirects to `/admin/log_in`. The username is the required `admin_email` input. The password is the required `admin_password` input. The `setup` Job creates this backend administrator only while the `beusers` table has no administrator.

First login:

1. Open `/admin/log_in`.
2. Enter the configured administrator email and deployment password.
3. Open **Verwaltung > Benutzer** or navigate to `/admin/users/new`.
4. Create a user, choose **Neue Organisation erstellen** or an existing organisation, and submit the form.
5. Copy the temporary password displayed once in the success notice. The regular user signs in at `/users/sign_in` and lands in the organisation workspace.

Public self-registration is enabled by default at `/users/sign_up`. An administrator can disable it under **Systemeinstellungen > Registrierungseinstellungen** and set the message shown to blocked sign-ups. The template does not configure SMTP, so email-based password reset and confirmation messages require SMTP environment settings. Without SMTP, create a new temporary password by creating the user again from the admin console or by resetting the account there.

## Using Lalabase

- **Overview**: review active projects, open tickets, pending time, recent activity, notifications, and weekly time statistics.
- **Projects and tickets**: create a project with default status and priority attributes, then add tickets with descriptions, tags, assignments, attachments, and comments.
- **Time tracking**: record duration, date, and description against a ticket, then review open, billable, and billed time for the organisation.
- **Knowledge**: write notes or upload files to the project knowledge area; the same content is available to search and the AI assistant.
- **Meetings**: keep meeting records alongside the project and link follow-up work to tickets.
- **Inbox and people**: review mentions, notifications, organisation members, and their project access.
- **Admin console**: manage organisations, users, administrators, background jobs, email delivery logs, system monitoring, registration rules, and account deletion settings.

The validated flow created the organisation `Sealos QA 3`, the project `Sealos QA Project 3`, ticket `#1`, a 30-minute time entry, and the knowledge note `Sealos QA note`. The overview, tickets, time tracking, meetings, and knowledge pages all returned HTTP 200, and the project data remained after three Pod replacements.

## Scaling

The template runs one Lalabase replica. The web and worker containers share two ReadWriteOnce volumes, so they stay in one Pod. The PostgreSQL and Redis clusters also use single-replica data volumes and the `Noop` switch policy. Horizontal scaling requires shared ReadWrite storage or object storage, an external queue topology, and a database topology that supports multiple writers; that configuration is outside the tested template.

Vertical scaling is available from the StatefulSet resource card. The validated profile uses a `200m` CPU request and `2` CPU limit for the web container, a `100m` CPU request and `1` CPU limit for the worker, `51Mi` and `102Mi` memory requests, and `512Mi` and `1024Mi` memory limits. Raise worker memory only after checking queue concurrency and per-job memory use; keep the worker at `1024Mi` or higher because a `512Mi` candidate reached about `486Mi` during validation. Raise the setup Job memory in step with the application image when migrations grow.

Expand the `/rails/storage` volume for attachments and the `/rails/tmp/cache/store` volume for cache growth from the StatefulSet volume claims or the Sealos volume resource cards. Expand the PostgreSQL, Redis, and Sentinel volumes independently as their data grows. Back up PostgreSQL and both application volumes together to preserve database rows, attachments, and cache metadata at the same point.

## Troubleshooting

### The setup Job stays in Init because pgvector is missing

The `wait-for-pgvector` init container waits for `SELECT 1 FROM pg_extension WHERE extname='vector'`. Check that the PostgreSQL Cluster is `Running`, that the Cluster carries the `kubeblocks.io/extra-env` annotation with `KB_EMBEDDED_PGVECTOR=on`, and that the `pg-init` Job completed. A missing `-pg-conn-credential` Secret also keeps the Job in Init.

```bash
kubectl get cluster,job,pod,secret -n <namespace>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> job/<app-name>-setup -c wait-for-pgvector
```

### The administrator cannot sign in at /users/sign_in

The seeded account is a backend administrator. Sign in at `/admin/log_in`; the regular user login at `/users/sign_in` accepts organisation users only. If the admin password is lost and SMTP is unavailable, create a replacement administrator with access to the database or restore the administrator row from a backup, then sign in at `/admin/log_in`.

### The web log shows Solid Queue and a connection-pool warning

The Puma configuration enables Solid Queue whenever `SOLID_QUEUE_IN_PUMA` is set to any string, including `0`. This template leaves the variable unset so the web container runs Puma only and the worker container owns the queue. If the web log shows `SolidQueue Supervisor` and `Solid Queue needs at least 5 database connections ... pool is 3`, remove `SOLID_QUEUE_IN_PUMA` from the web container and restart the StatefulSet.

### The worker restarts with exit code 137

Exit code 137 means the worker exceeded its memory limit. Solid Queue loads Rails and can grow during scheduler, documentation, and embedding work. Validation showed a `512Mi` worker limit reaching about `486Mi` after the stability window, leaving too little headroom. Set the worker memory limit to `1024Mi` and keep its CPU limit at `1` or higher.

```bash
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c <app-name>-worker --previous
```

### Attachments or cache entries disappear after a Pod replacement

Confirm that both volume claim templates exist and that the StatefulSet mounts `vn-railsvn-storage` at `/rails/storage` and `vn-railsvn-tmpvn-cachevn-store` at `/rails/tmp/cache/store`. A missing or resized volume keeps the Pod in `Pending` or starts the application without persisted files. Check the claims and the Pod events.

```bash
kubectl get pvc,pod -n <namespace>
kubectl describe pod -n <namespace> <app-name>-0
```

### Password reset emails are not delivered

The template does not set SMTP variables. Add `SMTP_ADDRESS`, `SMTP_PORT`, `SMTP_DOMAIN`, `SMTP_USERNAME`, and `SMTP_PASSWORD` to the web and worker containers, restart the StatefulSet, and test delivery from the admin email dashboard. Until SMTP is configured, use administrator-created temporary passwords.

### Getting Help

- [Lalabase documentation](https://lalabase.com/docs)
- [Lalabase GitHub issues](https://github.com/lalabase/lalabase/issues)
- [Lalabase Docker Compose reference](https://github.com/lalabase/lalabase/blob/2026.12.1/compose.yml)
- [Sealos documentation](https://sealos.io/docs)

## License

Lalabase is licensed under the [GNU Affero General Public License v3.0 only](https://github.com/lalabase/lalabase/blob/2026.12.1/LICENSE). Review the upstream license before modifying, distributing, or offering the application as a network service.
