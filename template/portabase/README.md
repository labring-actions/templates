# Deploy and Host Portabase on Sealos

Portabase is a self-hosted database backup and restore dashboard for PostgreSQL, MySQL, MariaDB, MongoDB, SQLite, Redis, Valkey, Firebird, Microsoft SQL Server, Docker volumes, and files. This Sealos template runs the official Portabase 1.37.1 image with a KubeBlocks PostgreSQL metadata database, a persistent data volume, a public HTTPS login page, and a measured resource profile.

![Portabase official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/portabase/website-screenshot.webp)

## About Hosting Portabase

Portabase combines a Next.js dashboard and API, an nginx edge process, a tus upload service, local restic and sync relay servers, and PostgreSQL-backed account, project, agent, storage, notification, and backup metadata. The dashboard creates projects, registers backup agents, defines storage channels, schedules policies, monitors backup freshness, and starts restore or migration workflows.

This template creates one Portabase StatefulSet, one KubeBlocks PostgreSQL 16.4 cluster, a 1Gi volume at `/data`, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The application volume preserves uploaded files, the instance master key, RSA keys, session encryption material, and local relay data across Pod replacement. PostgreSQL stores users, organizations, projects, sessions, agents, policies, backup history, and job metadata.

The Portabase dashboard is the management plane. Backing up an external database requires the separately published [Portabase agent](https://github.com/Portabase/agent-rust) on a host that can reach the target database. The template includes a working dashboard with a managed metadata database; add agents and storage channels after the first login according to the databases and backup targets in your environment.

## Common Use Cases

- **Scheduled database backups**: automate PostgreSQL, MySQL, MariaDB, MongoDB, SQLite, Redis, Valkey, Firebird, and SQL Server backups from one dashboard.
- **On-demand restoration**: choose a stored backup, verify its metadata, and start a restore workflow from the browser.
- **Backup observability**: monitor backup success rate, freshness, capacity, and per-location history.
- **Project and agent separation**: group databases by project and run a dedicated agent beside each database host or network segment.
- **Storage policy management**: keep local retention on `/data` and add S3-compatible, SFTP, WebDAV, SMB, or other supported destinations.
- **Migration and copy workflows**: snapshot, sync, copy, or migrate eligible backup chains between environments.

## Dependencies for Portabase Hosting

The template supplies the Portabase StatefulSet, KubeBlocks PostgreSQL 16.4 cluster, application volume, database volume, Service, HTTPS Ingress, App entry, health probes, and first-boot administrator bootstrap. You provide a Sealos namespace with quota for two Pods, up to `1.5` CPU, `1.5Gi` memory, and `2Gi` persistent storage.

Portabase accepts three required or optional deployment values: an administrator email, a strong administrator password, and a display name. The basic dashboard has no external API dependency. Actual database backups need a Portabase agent, network access from that agent to the target database, and a reachable storage destination. Email delivery, OAuth providers, and external storage credentials are configured after deployment.

### Deployment Dependencies

- [Portabase GitHub repository](https://github.com/Portabase/portabase) - Source code, installation guide, supported data sources, and release history
- [Portabase official website](https://portabase.io) - Product overview, dashboard documentation, and hosted service reference
- [Portabase installation guide](https://portabase.io/docs/dashboard/setup) - CLI, Docker, Docker Compose, Unraid, and Helm installation paths
- [Portabase 1.37.1 release](https://github.com/Portabase/portabase/releases/tag/1.37.1) - Upstream release used by this template
- [Official production Dockerfile](https://github.com/Portabase/portabase/blob/1.37.1/docker/dockerfile/Dockerfile) - Next.js, nginx, tusd, restic, rclone, and runtime image definition
- [Official production Compose file](https://github.com/Portabase/portabase/blob/1.37.1/docker-compose.prod.yml) - External PostgreSQL and `/data` volume reference topology
- [Portabase Helm chart](https://github.com/Portabase/portabase/tree/1.37.1/helm) - Kubernetes health checks, persistence, Secret, and ingress patterns
- [Portabase environment reference](https://github.com/Portabase/portabase/blob/1.37.1/.env.example) - Authentication, project URL, storage, notification, and cleanup variables
- [Portabase agent](https://github.com/Portabase/agent-rust) - Rust agent used to connect external database servers
- [Portabase container package](https://github.com/Portabase/portabase/pkgs/container/portabase) - Published GHCR image
- [Portabase GitHub issues](https://github.com/Portabase/portabase/issues) - Upstream support and known issues
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Portabase StatefulSet**: one replica, one application container, and one ReadWriteOnce volume mounted at `/data`.
- **Portabase application container**: starts tusd on `1080`, the Next.js standalone server on `3000`, and nginx on `80`; nginx is the only public container port.
- **Next.js dashboard and API**: serves login, dashboard, project, agent, storage, notification, access, health, and backup-management routes.
- **Migration and bootstrap runtime**: applies the bundled Drizzle migrations, creates the `Default Organization`, creates the configured superadmin on the first boot, and marks onboarding complete.
- **tusd upload service**: accepts resumable uploads under `/tus/files/`, stores temporary files at `/data/private/uploads/tmp`, and calls the internal Next.js hooks endpoint.
- **Local relay services**: serve restic and sync storage under `/storage/restic/` and `/storage/sync/`; nginx proxies both paths to the application container.
- **`wait-for-postgres` initContainer**: waits for the KubeBlocks connection before the application starts migrations, preventing a first-boot connection race.
- **KubeBlocks PostgreSQL cluster**: one `postgresql-16.4.0` component with a 1Gi data claim; stores Portabase account and operational metadata.
- **`vn-data` volume**: one 1Gi ReadWriteOnce claim on `openebs-backup`; persists `/data`, including master keys, RSA keys, uploads, and local storage relay data.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day static-asset cache rule.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated HTTPS URL from Sealos Desktop and Launchpad.
- **Runtime security context**: the Pod uses `RuntimeDefault` seccomp and disables privilege escalation. The image entrypoint runs as root so nginx can bind port `80` and prepare its internal directories.

**Configuration:**

- **Image**: `ghcr.io/portabase/portabase:1.37.1@sha256:9ce9755cd6205c77a4137615ed3cca647ce623ae802aad1a0c8d125718c04ab9`
- **Database**: `DATABASE_URL` is composed from the KubeBlocks `portabase-<name>-pg-conn-credential` host, port, username, and password values and points to the `postgres` database.
- **Public URL**: `PROJECT_URL` and `TRUSTED_DOMAINS` use `https://<app_host>.<Sealos domain>`; the same URL is published through the Ingress and App entry.
- **Project secret**: `PROJECT_SECRET` is generated as a 64-character lowercase hexadecimal value and survives in the Template defaults.
- **Administrator inputs**: `admin_email` and `admin_password` are required; `admin_name` defaults to `Portabase Admin`.
- **Password policy**: use at least 8 characters with one uppercase letter, one lowercase letter, one number, and one special character.
- **Account mode**: the first boot creates a verified `superadmin` and attaches it to the `Default Organization`; later starts skip creation when a superadmin exists.
- **Authentication controls**: email/password login is enabled, public signup is disabled, and passkey login is disabled.
- **Onboarding**: `SKIP_ONBOARDING=true` makes the fresh instance ready after login with the seeded administrator account.
- **Ports**: container `80/tcp` is public; Next.js `3000` and tusd `1080` remain internal to the container.
- **Persistence**: `/data` uses one 1Gi ReadWriteOnce claim; the KubeBlocks PostgreSQL data directory uses a separate 1Gi claim.
- **Health checks**: startup, readiness, and liveness probes request `/api/health` on the `http` port; the startup window is five minutes.
- **Timezone**: `TZ=Asia/Shanghai`.
- **Telemetry**: application telemetry is disabled by the template.
- **Email**: SMTP is not configured by the template. The Forgot Password page can send mail only after SMTP settings are added and the Pod is restarted.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Portabase container | 100m | 1 | 102Mi | 1024Mi | 1Gi at `/data` |
| `wait-for-postgres` initContainer | 50m | 500m | 12Mi | 128Mi | - |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/data` |
| `vn-data` PVC | - | - | - | - | 1Gi |
| KubeBlocks PostgreSQL PVC | - | - | - | - | 1Gi |

Live Sealos validation used the KubeBlocks PostgreSQL backend, initialized the superadmin, logged out, logged in again, created the `Sealos QA` project, opened the default local storage channel, and visited the agent and statistics pages. A `512Mi` application limit produced a V8 heap out-of-memory failure and HTTP 502, so `1024Mi` is retained. At `2` CPUs, a 66-second sample peaked at `0.3824` cores with `19.12%` usage and `3.68%` CFS-throttled periods. At the final `1` CPU limit, a 67-second sample peaked at `0.4503` cores with `45.03%` usage and `8.59%` CFS-throttled periods. Peak memory was `525.9Mi`; the container stayed Ready with zero restarts.

## Why Deploy Portabase on Sealos?

- **One-click management plane**: create the Portabase dashboard, migrations, administrator, metadata database, persistent storage, HTTPS route, and App entry from one template.
- **Persistent backups and keys**: keep upload staging, relay data, master keys, and RSA keys on a managed volume across Pod replacement.
- **Managed metadata database**: run PostgreSQL through KubeBlocks with a separate persistent claim and the standard database operations view.
- **Public HTTPS access**: use the generated Sealos certificate and domain from a desktop or mobile browser.
- **Measured resources**: start with a tested profile that covers database startup, first login, project creation, and dashboard navigation.
- **Kubernetes operations**: inspect Pods, logs, events, database state, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from the StatefulSet resource card and expand each volume independently.
- **Namespace isolation**: keep backup metadata, credentials, uploads, and agent records inside a dedicated namespace.

## Deployment Guide

1. Open the [Portabase template](https://sealos.io/products/app-store/portabase) and click **Deploy Now**.
2. Keep the generated application name and public host.
3. Enter the administrator email, a password that satisfies the upstream policy, and the display name.
4. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas to watch the StatefulSet, KubeBlocks PostgreSQL cluster, two PVCs, Service, Ingress, and Pods.
5. Wait until the Portabase Pod reports `1/1 Running`, the PostgreSQL Pod reports `4/4 Running`, and both claims report `Bound`.
6. Open `https://<app-host>` and confirm the page redirects to `/login`.
7. Enter the deployment email and password, then sign in.
8. Confirm `https://<app-host>/api/health` returns `{"success":true}`.

## Access and First Login

The login entry is `https://<app-host>/login`. The initial email address comes from `admin_email`, the password comes from `admin_password`, and the display name comes from `admin_name`. The template creates no fixed or random default password.

First login:

1. Open `https://<app-host>/login`.
2. Enter the exact administrator email and password supplied during deployment.
3. Click **Login**. The dashboard opens at `/dashboard/home`.
4. Confirm the account menu shows the configured display name and email, and the organization selector shows `Default Organization`.
5. Open **Projects**, create the first project, and confirm the success notification.
6. Open **Administration > Storages > Channels** and confirm the built-in `local` storage channel is available.
7. Open **Administration > Agents** to create the first database agent.
8. Use **Account Settings** from the user menu to change the password after the initial login.

Portabase creates the configured superadmin on the first boot. When a superadmin already exists, later Pod starts preserve that account and skip the seed operation. Forgot-password email requires SMTP configuration; while SMTP remains unconfigured, use the current authenticated session to change the password.

## Using Portabase

- **Dashboard**: review organizations, online agents, database counts, backup status, backup history, success rate, storage capacity, and database usage.
- **Projects**: group databases and backup policies; the validated instance created the `Sealos QA` project successfully.
- **Agents**: create an agent record, deploy the upstream Portabase agent on the database host, and connect it with outbound access to the public Portabase URL.
- **Notifications**: add notification channels for backup success, failure, missed schedules, or stale backups.
- **Storages**: use the built-in local channel under `/data`, or add S3-compatible, SFTP, WebDAV, SMB, and other supported destinations.
- **Access management**: manage users, organizations, roles, and project permissions.
- **Statistics**: inspect database and backup trends across the organization.
- **Migration**: move or copy eligible backup chains between sources and destinations.
- **Health API**: monitor `GET /api/health`; the validated endpoint returned HTTP 200 with `{"success":true}`.
- **Agent bootstrap**: follow the upstream dashboard and agent documentation when installing the agent package outside this StatefulSet.

The validated deployment persisted the `Sealos QA` project and administrator session across multiple StatefulSet Pod replacements. The application log reported successful migrations, master-key reuse, RSA-key reuse, and a skipped duplicate superadmin seed after restart.

## Scaling

The template runs one Portabase replica. The application uses one ReadWriteOnce volume at `/data`, while the KubeBlocks PostgreSQL instance runs a single primary component. Horizontal application scaling needs an external database, shared object storage or ReadWriteMany storage, coordinated tus upload handling, and a load-balanced session model; that topology is outside this tested template.

Vertical scaling is available from the StatefulSet resource card. The validated profile uses a `100m` CPU request, a `1` CPU limit, a `102Mi` memory request, and a `1024Mi` memory limit. Keep at least `1024Mi` in production; `512Mi` caused a V8 heap failure during live validation. Raise CPU or memory before running many concurrent browser sessions, large uploads, or backup migration workflows.

The application volume starts at 1Gi. Expand `/data` as upload staging and local relay storage grow. The metadata PostgreSQL volume also starts at 1Gi and can be expanded through its KubeBlocks storage controls. Back up `/data` and the PostgreSQL cluster together before major version upgrades or namespace migration.

## Troubleshooting

### The page returns HTTP 502 during first startup

The application waits for PostgreSQL, applies migrations, creates the default organization, and seeds the administrator before it becomes Ready. Check both Pods and follow the startup logs:

```bash
kubectl get pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
kubectl get cluster -n <namespace> <app-name>-pg
```

Wait for the Portabase container and the PostgreSQL component to report Ready. The first deployment typically completes in 2-3 minutes.

### The container logs `JavaScript heap out of memory`

The application exceeded its memory limit. Set the Portabase container memory limit to `1024Mi` or higher and restart the StatefulSet. The validated `512Mi` candidate raised a V8 heap error and served HTTP 502; `1024Mi` completed the real login and dashboard flows with zero restarts.

```bash
kubectl set resources statefulset/<app-name> -n <namespace> \
  --containers=<app-name> --limits=memory=1024Mi --requests=memory=102Mi
```

### Login rejects the deployment credentials

Confirm the email and password collected during deployment satisfy the Portabase policy. The administrator seed runs only when no superadmin exists, so changing Template inputs after first boot leaves the existing account unchanged. Use an existing authenticated session to change the password under **Account Settings**. A fresh namespace and empty database are required to rerun the initial administrator seed.

### The Forgot Password page does not send email

SMTP is unconfigured by default. Add the upstream `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `SMTP_SECURE` environment variables to the StatefulSet, then restart the Pod. Until then, use an authenticated session to change the password.

### An agent remains offline

Create the agent in the dashboard and run the upstream agent package on a host that can reach both the target database and the public Portabase URL. Check agent logs, DNS, firewall rules, and the generated enrollment command. The dashboard Pod alone cannot reach databases inside another private network.

### A backup upload returns HTTP 413

The Sealos Ingress accepts a single request up to `32m`. For large manual uploads, raise `nginx.ingress.kubernetes.io/proxy-body-size` on the Ingress and ensure the upstream tus or storage path supports the same size. The application image’s internal nginx and tusd settings allow larger bodies; the public Ingress is the network edge that needs adjustment.

### PostgreSQL reports a connection error

Inspect the KubeBlocks cluster, its connection Secret, and the initContainer result:

```bash
kubectl get cluster,pod,secret -n <namespace> | grep <app-name>-pg
kubectl describe cluster -n <namespace> <app-name>-pg
kubectl logs -n <namespace> <app-name>-0 -c wait-for-postgres --tail=100
```

Confirm the application and database Pods are in the same namespace and that the generated portabase-<name>-pg-conn-credential Secret contains non-empty host, port, username, and password values.

### Getting Help

- [Portabase installation guide](https://portabase.io/docs/dashboard/setup)
- [Portabase documentation](https://portabase.io/docs)
- [Portabase GitHub issues](https://github.com/Portabase/portabase/issues)
- [Portabase agent repository](https://github.com/Portabase/agent-rust)
- [Sealos documentation](https://sealos.io/docs)

## License

Portabase is licensed under the [Apache License 2.0](https://github.com/Portabase/portabase/blob/1.37.1/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
