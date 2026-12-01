# Deploy and Host Rustrak on Sealos

Rustrak is a self-hosted, Sentry-compatible error tracking platform written in Rust. This Sealos template runs Rustrak `v0.36.1` in one container with SQLite storage, a public HTTPS address, and an App entry for issues, logs, releases, performance events, crons, and alerts.

![Rustrak homepage with the error tracking dashboard preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustrak/website-screenshot.webp)

## About Hosting Rustrak

Rustrak accepts events from the official Sentry SDKs and serves the ingestion API, REST API, and dashboard from container port `8080`. The application groups incoming events into issues, stores logs and releases, and exposes performance, Web Vitals, cron, alert, and agent views from one interface.

This template runs one StatefulSet replica with SQLite inside the same container. The database lives at `/data/rustrak.db`, uploaded source maps live under `/data/sourcemaps`, and a 1Gi ReadWriteOnce volume keeps both across Pod replacements and upgrades. Sealos adds a ClusterIP Service, a managed HTTPS Ingress, and an App entry for the dashboard.

On the first start with an empty database, Rustrak creates the owner account from the `admin_email` and `admin_password` inputs. Sign in with those credentials, create a project, and copy its DSN into the Sentry SDK of your application.

## Common Use Cases

- **Self-hosted error tracking**: Keep application exceptions, stack traces, and release context on infrastructure you control.
- **Sentry SDK compatibility**: Point existing JavaScript, Python, Go, Rust, or mobile Sentry SDKs at a Rustrak DSN.
- **Small-team monitoring**: Combine issues, logs, releases, performance events, Web Vitals, crons, and alerts in one workspace.
- **Side projects and internal tools**: Run a lightweight tracker for services that need a private ingestion endpoint.
- **Agent and automation monitoring**: Capture errors and traces from AI agents and background jobs through the same Sentry-compatible protocol.

## Dependencies for Rustrak Hosting

- A Sealos workspace with capacity for one Rustrak replica and one 1Gi persistent volume.
- A modern browser for the dashboard, project setup, and DSN management.
- Network access to Docker Hub for the `rustrak/rustrak-server:v0.36.1` image.
- An SMTP relay when you enable email alerts or team invitations.

### Deployment Dependencies

- [Rustrak website](https://rustrak.dev) - Product overview and self-hosting documentation
- [Rustrak installation guide](https://rustrak.dev/getting-started/installation) - Docker, Compose, SQLite, and PostgreSQL setup
- [Rustrak environment variables](https://rustrak.dev/configuration/environment) - Server, database, security, email, and rate-limit settings
- [Rustrak production checklist](https://rustrak.dev/configuration/production) - HTTPS, session secrets, backups, and reverse-proxy guidance
- [Rustrak GitHub repository](https://github.com/rustrak/rustrak) - Source code, releases, and issue tracker
- [Rustrak Docker image](https://hub.docker.com/r/rustrak/rustrak-server) - Published server tags
- [Rustrak v0.36.1 release](https://github.com/rustrak/rustrak/releases/tag/v0.36.1) - Release notes for the deployed version
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Rustrak StatefulSet**: One replica running `rustrak/rustrak-server:v0.36.1` on container port `8080`, serving the dashboard, REST API, and Sentry event ingestion.
- **SQLite data volume**: One 1Gi ReadWriteOnce claim named `vn-data`, mounted at `/data`, holding `/data/rustrak.db` and uploaded source maps under `/data/sourcemaps`.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, 64k client and proxy buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens the dashboard at `/`; unauthenticated visitors reach the `/login` page.
- **Health probes**: Startup and readiness call `GET /health/ready`; liveness calls `GET /health`.
- **Runtime security**: The Pod runs as UID/GID `65532` with `runAsNonRoot`, `fsGroup`, the `RuntimeDefault` seccomp profile, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `rustrak/rustrak-server:v0.36.1`
- **Container port**: `8080`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Public URL variable**: `PUBLIC_URL` receives the generated HTTPS address and is embedded in every project DSN.
- **Administrator bootstrap**: `CREATE_SUPERUSER` combines `admin_email` and `admin_password`; Rustrak uses it only when the database has no users.
- **Session secret**: `SESSION_SECRET_KEY` receives `${{ base64(random(64)) }}`, about 88 characters, and remains stable for the life of the deployment.
- **HTTPS proxy mode**: `SSL_PROXY=true` enables secure cookies and correct scheme handling behind the Sealos Ingress.
- **Telemetry**: `RUSTRAK_TELEMETRY=off` disables the anonymous six-hour usage report.
- **Timezone**: `TZ=Asia/Shanghai` sets the container timezone; Rustrak log timestamps use their own configurable timezone.
- **Persistence**: The SQLite database and source maps share the 1Gi `/data` volume; container storage stays stateless.
- **Health checks**: The startup probe allows 180 seconds, readiness runs every 10 seconds, and liveness runs every 20 seconds.
- **First-boot behavior**: Rustrak creates the owner account, applies migrations, and starts serving the dashboard and ingestion endpoints.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rustrak | 50m | 500m | 12Mi | 128Mi | 1Gi |

A live deployment reached `1/1 Ready` with zero restarts and answered `/health` and `/health/ready` with HTTP 200. Deleting the Pod preserved the owner account, the `Sealos QA` project, and its stored event; the replacement Pod returned to Ready with zero restarts. A 12-view authenticated navigation pass stayed near 24Mi of memory, and the replacement Pod idled near 16Mi with about 1m CPU.

## Why Deploy Rustrak on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines the application, storage, HTTPS entry, and operations surface in one deployment flow:

- **One-click deployment**: Create the Rustrak StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Persistent SQLite storage**: Keep issues, events, source maps, and account data across Pod restarts and upgrades.
- **Public HTTPS**: Publish the dashboard and ingestion endpoint on a generated Sealos hostname with managed certificates.
- **Resource control**: Inspect and adjust CPU, memory, and storage from Canvas or the Sealos AI dialog.
- **Kubernetes foundation**: Run the tracker with health probes, non-root security, and declarative resources.
- **Pay-as-you-go capacity**: Start with the tested 128Mi profile and raise resources as event volume or retention grows.

## Deployment Guide

1. Open the [Rustrak template](https://sealos.io/products/app-store/rustrak) and click **Deploy Now**.
2. Enter the administrator email address and a strong password. Rustrak creates this owner account on the first start.
3. Keep the generated application name and hostname, and deploy with the default 1Gi volume.
4. Wait 2-3 minutes for the StatefulSet, PersistentVolumeClaim, Service, Ingress, and HTTPS certificate to become ready.
5. Open the generated Rustrak URL and sign in at `/login` with the email and password from step 2.
6. Create a project, open its settings, and copy the DSN.
7. Install the Sentry SDK in your application, set the DSN, and send a test event. The project issue list shows the event after ingestion.

### Login and Access

The dashboard entry is `/login`, and the initial account is the owner. Rustrak creates it from `admin_email` and `admin_password` only while the SQLite database has no users. Later changes to those inputs leave the existing account unchanged; the startup log reports `Superuser created` on the first boot or that creation was skipped because users already exist.

The session secret stays stable across Pod replacements, so an authenticated browser session survives a restart. Use **Settings → Members** to add team members and manage roles. Email invitations and alert emails require SMTP variables such as `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM`; the template ships without an SMTP relay.

Rustrak has no dashboard password-reset flow. Store the owner password securely. When another administrator can sign in, that administrator can remove the account under **Settings → Members** and invite it again with a new password.

## Scaling

This template runs one Rustrak replica because SQLite and the `/data` ReadWriteOnce volume use a single writer. The single replica supports personal projects, small teams, and the documented SQLite range of about 1,000 events per hour.

Scale vertically from the Rustrak StatefulSet resource card. Increase memory when event ingestion, source-map processing, or long retention raises the working set, and increase CPU when request handling sustains throttling. Expand the 1Gi volume from the persistent-volume card as the database and stored source maps grow.

The server enforces global limits of 60,000 events per minute and 1,000,000 events per hour by default, with per-project limits of 20,000 events per minute and 300,000 events per hour. Lower `MAX_EVENTS_PER_MINUTE`, `MAX_EVENTS_PER_HOUR`, `MAX_EVENTS_PER_PROJECT_PER_MINUTE`, and `MAX_EVENTS_PER_PROJECT_PER_HOUR` for constrained deployments.

For sustained ingestion beyond the SQLite range, follow the official installation guide to deploy PostgreSQL and set `DATABASE_URL`. Keep one writer replica unless the official documentation for your target release confirms a broader topology.

## Troubleshooting

### Rustrak exits with a session secret length error

With `SSL_PROXY=true`, Rustrak requires a `SESSION_SECRET_KEY` of at least 64 characters. A 32-byte Base64 value produces 44 characters and fails with `SESSION_SECRET_KEY is 44 bytes, but at least 64 are required`. The template default uses 64 random bytes, which produces about 88 characters. Keep the generated value, or supply at least 64 characters when customizing the deployment.

### The administrator login fails after changing the inputs

`CREATE_SUPERUSER` creates an account only when the database has no users. Changing `admin_email` or `admin_password` on an existing deployment leaves the original account and password in place. Use the credentials from the first deployment, or sign in with another administrator, remove the account under **Settings → Members**, and invite it again. Clear browser cookies for the Rustrak hostname when an old session conflicts with the current account.

### Events do not arrive from an application

Confirm that the SDK uses the DSN shown in the project settings and that `PUBLIC_URL` matches the public HTTPS hostname. The template injects the generated Ingress hostname automatically; after changing the hostname or moving the instance, update `PUBLIC_URL` and restart the Pod. Send a request to `/health/ready` to confirm the server is ready, then inspect the application logs and the project issue list.

### The Pod restarts under a large event burst

SQLite is documented for about 1,000 events per hour. A burst above the rate limits, large source maps, or long retention can raise memory above the 128Mi limit. Check the Pod memory graph, lower the `MAX_EVENTS_PER_*` values, reduce source-map size, and raise the memory limit to the next tested tier. For sustained higher volume, move the database to PostgreSQL.

### Source-map uploads return HTTP 413

The Ingress accepts request bodies up to 32Mi. Raise the `nginx.ingress.kubernetes.io/proxy-body-size` annotation when your source-map upload exceeds that size, and confirm the application-side source-map limit before retrying. The volume also needs free space for every stored map.

### The dashboard loads but API requests fail

Check the Ingress host and TLS certificate, then call `/health` and `/health/ready` through the public URL. Review the Pod log for database errors, secret validation failures, or volume permission problems. The container runs as UID `65532`; the `fsGroup` setting keeps the `/data` volume writable for that user.

### Getting Help

- [Rustrak installation guide](https://rustrak.dev/getting-started/installation)
- [Rustrak environment variables](https://rustrak.dev/configuration/environment)
- [Rustrak production checklist](https://rustrak.dev/configuration/production)
- [Rustrak GitHub issues](https://github.com/rustrak/rustrak/issues)
- [Rustrak Docker image](https://hub.docker.com/r/rustrak/rustrak-server)
- [Sealos documentation](https://sealos.io/docs)

## License

Rustrak is released under the [GNU Affero General Public License v3.0](https://github.com/rustrak/rustrak/blob/v0.36.1/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Rustrak project. This Sealos template is distributed under the templates repository license.
