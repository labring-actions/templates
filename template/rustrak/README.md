# Deploy and Host Rustrak on Sealos

Rustrak is a self-hosted, Sentry-compatible error tracking platform written in Rust. This template runs Rustrak `v0.38.1` with SQLite by default or a managed KubeBlocks PostgreSQL database, persistent storage, a public HTTPS endpoint, and a ready-to-use dashboard.

![Rustrak error tracking website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustrak/website-screenshot.webp)

## About Hosting Rustrak

Rustrak accepts application events through the Sentry envelope and store protocols, so existing Sentry SDKs can send exceptions, messages, releases, and performance data by switching the DSN. The dashboard groups events into issues and provides search, stack traces, event timelines, project settings, logs, performance views, uptime checks, crons, alerts, and AI agent traces from one interface.

Rustrak runs as one StatefulSet replica on container port `8080`. The default SQLite database lives at `/data/rustrak.db`; the PostgreSQL option uses the `v0.38.1-postgres` image and a KubeBlocks PostgreSQL 16.4.0 cluster. A 1Gi `/data` volume also keeps uploaded source maps, ingest artifacts, plugins, and other local runtime files across Pod replacements and upgrades.

Sealos provisions the ClusterIP Service, managed HTTPS Ingress, certificate, App entry, persistent volume, and optional PostgreSQL cluster. On the first start with an empty database, Rustrak creates the owner account from the required `admin_email` and `admin_password` inputs. Sign in at `/login`, create a project, copy its DSN, and send an event from a Sentry SDK.

## Common Use Cases

- **Self-hosted error tracking**: Keep stack traces, events, issues, and release context inside your own cloud workspace.
- **Sentry SDK compatibility**: Point JavaScript, Python, Go, Rust, PHP, mobile, or backend Sentry SDKs at a Rustrak DSN.
- **Small-team application monitoring**: Bring issues, logs, releases, performance events, uptime checks, crons, and alerts into one workspace.
- **Private side projects and internal tools**: Run a compact tracker with a generated HTTPS address and a persistent data volume.
- **AI agent and job monitoring**: Capture failures and traces from agents, automations, workers, and scheduled jobs through the Sentry protocol.

## Dependencies for Rustrak Hosting

- A Sealos workspace with capacity for one Rustrak replica and one 1Gi application volume.
- The SQLite backend requires no external database; PostgreSQL adds one KubeBlocks cluster and one 1Gi database volume.
- A valid email address and a strong password for the initial owner account.
- Network access to Docker Hub for `rustrak/rustrak-server:v0.38.1` or `rustrak/rustrak-server:v0.38.1-postgres`.
- A modern browser for the dashboard, project setup, and DSN management.
- Optional: an SMTP relay for email invitations and alert delivery.

### Deployment Dependencies

- [Rustrak website](https://rustrak.dev) - Product overview and self-hosting entry point
- [Rustrak installation guide](https://rustrak.dev/getting-started/installation) - Docker, Compose, SQLite, and PostgreSQL setup
- [Rustrak environment variables](https://rustrak.dev/configuration/environment) - Server, database, security, email, and rate-limit settings
- [Rustrak production checklist](https://rustrak.dev/configuration/production) - HTTPS, session secrets, backups, and reverse-proxy guidance
- [Rustrak GitHub repository](https://github.com/rustrak/rustrak) - Source code, releases, and issue tracker
- [Rustrak v0.38.1 release](https://github.com/rustrak/rustrak/releases/tag/v0.38.1) - Release notes for the deployed version
- [Rustrak Docker image](https://hub.docker.com/r/rustrak/rustrak-server) - Published server tags
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Rustrak StatefulSet**: One replica running `rustrak/rustrak-server:v0.38.1` for SQLite or `rustrak/rustrak-server:v0.38.1-postgres` for PostgreSQL on container port `8080`.
- **Dashboard and ingestion API**: The same process serves the browser dashboard at `/`, authentication at `/login`, the management API under `/api`, and Sentry-compatible ingestion endpoints.
- **Application volume**: One 1Gi ReadWriteOnce volume named `vn-data`, mounted at `/data` for the SQLite database, source maps, ingest artifacts, plugins, and local runtime state.
- **SQLite backend**: The default database at `/data/rustrak.db`, suited to personal projects and small teams.
- **PostgreSQL backend**: A KubeBlocks PostgreSQL 16.4.0 cluster named `<app>-pg` with one replica and a 1Gi volume; the `<app>-pg-init` Job creates the `rustrak` database, and a `wait-for-postgres` init container gates application startup.
- **Service and Ingress**: A ClusterIP Service on port `80` forwards to the named `http` port; a Sealos-managed Ingress publishes the dashboard and ingestion endpoint over HTTPS.
- **App entry**: Opens the Rustrak public URL and redirects unauthenticated visitors to `/login`.
- **Health probes**: `/health` drives startup and liveness checks; `/health/ready` verifies the database and digest service before traffic is accepted.
- **Runtime security**: The application Pod runs as UID/GID `65532` with `runAsNonRoot`, `fsGroup`, `allowPrivilegeEscalation: false`, all capabilities dropped, and the `RuntimeDefault` seccomp profile.

**Configuration:**

- **Image selection**: `enable_postgresql: "false"` uses the SQLite image; `enable_postgresql: "true"` uses the PostgreSQL image and creates the managed database.
- **Container port**: `8080`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Public URL variable**: `PUBLIC_URL` receives the generated HTTPS address and is embedded in each project DSN.
- **Owner bootstrap**: `CREATE_SUPERUSER` receives `admin_email:admin_password`; Rustrak uses it only while the selected database contains no users.
- **Session secret**: `SESSION_SECRET_KEY` receives a stable Base64 value generated from 64 random bytes, producing about 88 characters for secure sessions behind the HTTPS proxy.
- **HTTPS proxy mode**: `SSL_PROXY=true` enables secure cookies and correct external scheme handling.
- **PostgreSQL connection**: `DATABASE_URL` is composed from the KubeBlocks credential Secret, and `DATABASE_MAX_CONNECTIONS=10` sets the application pool limit.
- **Telemetry**: `RUSTRAK_TELEMETRY=off` disables the anonymous usage report.
- **Timezone**: `TZ=Asia/Shanghai`
- **Ingress limits**: Request bodies up to 32Mi, 64k client and proxy buffers, enlarged request headers, and 300-second proxy timeouts support source-map uploads and long ingestion requests.
- **Stateful topology**: One Rustrak process and one writer serve each database; the StatefulSet, Service, Ingress, and App entry share the same application identity.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rustrak | 50m | 500m | 12Mi | 128Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| wait-for-postgres (init) | 50m | 500m | 12Mi | 128Mi | - |
| pg-init Job | 50m | 500m | 12Mi | 128Mi | - |

Live validation covered both database branches. The SQLite deployment reached Ready with zero restarts, created an owner and project, accepted a Sentry event, and displayed the stack trace. A replacement Pod returned to Ready in 8 seconds with the owner, project, and event intact; an 18-sample steady-state run used about `15Mi` memory and `4m` CPU. The PostgreSQL deployment completed database provisioning, the init Job, migrations, login, project creation, DSN ingestion, and event detail rendering with zero restarts; the application database contained one user, one issue, and one event.

## Why Deploy Rustrak on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines the application, database, storage, HTTPS entry, and operations surface in one deployment flow:

- **One-click deployment**: Create the StatefulSet, volume, Service, Ingress, App entry, and optional PostgreSQL cluster from one template.
- **Backend choice**: Start with SQLite for a compact footprint or enable KubeBlocks PostgreSQL for a dedicated database service.
- **Persistent storage**: Keep the SQLite database, source maps, plugins, and local runtime files on a managed volume.
- **Managed HTTPS**: Publish the dashboard and Sentry ingestion endpoint on a generated hostname with an automatically managed certificate.
- **Resource control**: Inspect and adjust CPU, memory, and storage from Canvas or the Sealos AI dialog.
- **Kubernetes operations**: Run with health probes, non-root security, declarative storage, and visible Pod logs and events.
- **Pay-as-you-go capacity**: Start with the tested 128Mi profile and add resources as event volume, source maps, or retention grow.

## Deployment Guide

1. Open the [Rustrak template](https://sealos.io/products/app-store/rustrak) and click **Deploy Now**.
2. Enter a valid `admin_email` and a strong `admin_password`.
3. Keep `enable_postgresql` off for SQLite or enable it for a KubeBlocks PostgreSQL database.
4. Keep the generated application name, public hostname, and 1Gi volume, then deploy.
5. Wait 2-3 minutes for the StatefulSet, database resources, health checks, and HTTPS certificate to become ready.
6. Open the generated Rustrak URL and sign in at `/login` with the email and password from step 2.
7. Create a project, copy its DSN, configure a Sentry SDK, and send a test event. The issue appears in the project issue list.

### Login and First-Run Setup

The initial account is the Rustrak owner. The template passes `admin_email` and `admin_password` through `CREATE_SUPERUSER`; Rustrak creates the account only while the database has no users. After the first user exists, later changes to those inputs keep the current account and password unchanged. The startup log reports `Superuser created` on the first boot and `CREATE_SUPERUSER set but users already exist. Skipping superuser creation.` on later restarts.

Open `/login` and use the configured owner credentials. The login page serves sign-in for existing users; new users join through the owner’s team and project workflow. Use **Settings → Members** to add team members and assign roles. Email invitations and alert emails require an SMTP relay through variables such as `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`; the template ships without SMTP configuration.

Rustrak has no self-service password-reset flow in the dashboard. Store the owner password securely. When another owner account exists, it can remove and recreate an account under **Settings → Members**. When the sole owner password is unavailable, keep a backup of `/data` and the database before replacing the deployment.

### Selecting a Database Backend

Choose the backend during deployment. SQLite keeps the database and local artifacts together in `/data` and suits a small, single-node footprint. PostgreSQL uses the dedicated KubeBlocks cluster and stores application rows outside `/data`; source maps, ingest artifacts, and plugins remain on the application volume.

The `enable_postgresql` input selects the matching server image and database wiring. Use a fresh deployment when moving an existing installation to the alternate backend, and migrate the relevant data through a tested application-level process.

## Scaling

This template keeps one Rustrak replica for both backends. Rustrak documents one process per database, and the `/data` ReadWriteOnce volume carries local artifacts for a single writer. The single replica supports personal projects, small teams, and the documented SQLite range of about 1,000 events per hour; PostgreSQL handles larger event volumes while the application topology stays at one writer.

Scale vertically from the Rustrak StatefulSet resource card. Increase memory when event ingestion, source-map processing, or long retention raises the working set. Increase CPU when request handling sustains throttling. Expand the 1Gi `/data` volume as source maps, plugins, and local artifacts grow; PostgreSQL mode also exposes a separate 1Gi database volume to expand as event retention increases.

The server defaults to 60,000 events per minute and 1,000,000 events per hour globally, with project limits of 20,000 events per minute and 300,000 events per hour. Adjust `MAX_EVENTS_PER_MINUTE`, `MAX_EVENTS_PER_HOUR`, `MAX_EVENTS_PER_PROJECT_PER_MINUTE`, and `MAX_EVENTS_PER_PROJECT_PER_HOUR` for constrained deployments.

For sustained growth, keep the database and application pool within the available CPU and memory, monitor the PostgreSQL cluster separately, and increase storage before the event database or `/data` approaches capacity. Introduce horizontal application scaling only after confirming a shared database, shared artifact storage, and a supported multi-writer topology for the target release.

## Troubleshooting

### The administrator login fails after changing deployment inputs

`CREATE_SUPERUSER` creates an account only when the database has no users. Changing `admin_email` or `admin_password` on an existing deployment leaves the original account and password in place. Use the credentials from the first deployment, or sign in with another owner, remove the account under **Settings → Members**, and create it again. Clear browser cookies for the Rustrak hostname when an old session conflicts with the current account.

### The PostgreSQL cluster remains in Creating

Inspect the `<app>-pg` KubeBlocks cluster, the PostgreSQL Pod, and the `<app>-pg-init` Job. The application waits for PostgreSQL readiness before starting migrations, and the Job creates the `rustrak` database after the database port becomes ready. A slow image pull, insufficient workspace capacity, or an unavailable KubeBlocks storage class delays the whole chain. Confirm the cluster reaches `Running`, the init Job reaches `Complete`, and the Rustrak Pod becomes Ready.

### The Pod exits under a large event burst

The tested application profile uses a 128Mi memory limit. Large source maps, long retention, or a burst above the configured rate limits can raise memory use above that tier. Check Pod memory, `OOMKilled` status, and restart counts; lower the `MAX_EVENTS_PER_*` values and raise the memory limit to the next Sealos tier. Enable PostgreSQL for sustained event volume.

### Source-map uploads return HTTP 413

The Ingress accepts request bodies up to 32Mi. Raise the `nginx.ingress.kubernetes.io/proxy-body-size` annotation when a source-map upload exceeds that size, and confirm the application-side source-map limit. The `/data` volume also needs enough free space for every stored map.

### The dashboard loads while API requests fail

Check the Ingress host and TLS certificate, then call `/health` and `/health/ready` through the public URL. Review the Pod log for database errors, session-secret validation failures, or volume permission problems. The application runs as UID `65532`; `fsGroup` keeps `/data` writable for that user. For PostgreSQL mode, also verify the credential Secret, the `rustrak` database, and the KubeBlocks cluster status.

### Sessions end after a configuration change

The template generates a stable `SESSION_SECRET_KEY` for the deployment. Replacing that value invalidates existing cookies, and changing the public hostname also changes the cookie origin. Restore the original secret or sign in again on the new hostname. Keep the generated secret when updating unrelated settings.

### Getting Help

- [Rustrak installation guide](https://rustrak.dev/getting-started/installation)
- [Rustrak environment variables](https://rustrak.dev/configuration/environment)
- [Rustrak production checklist](https://rustrak.dev/configuration/production)
- [Rustrak GitHub issues](https://github.com/rustrak/rustrak/issues)
- [Rustrak Docker image](https://hub.docker.com/r/rustrak/rustrak-server)
- [Sealos documentation](https://sealos.io/docs)

## License

Rustrak is released under the [GNU Affero General Public License v3.0](https://github.com/rustrak/rustrak/blob/v0.38.1/LICENSE). This template is an independent deployment definition maintained in the Sealos templates repository and is distributed under the repository license.
