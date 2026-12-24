# Deploy and Host Inkvoice on Sealos

Inkvoice is a self-hosted invoicing application for freelancers and small teams, with invoices, quotes, recurring billing, expenses, multi-currency reporting, online payment integrations, and single-file SQLite storage. This Sealos template runs the digest-pinned official Inkvoice v0.6.1 image in a single-replica StatefulSet with public HTTPS, persistent storage, required Owner credentials, and a tested low-load resource profile.

![Inkvoice website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/inkvoice/website-screenshot.webp)

## About Hosting Inkvoice

Inkvoice combines a Bun and Hono backend with an embedded React web interface in one container on port `3000`. The same process serves the browser application, REST API, public invoice views, and `/health` probe, and stores all application state in one SQLite database at `/app/data/invoice.db`. The product includes an onboarding flow, dashboard, customers, products, invoices, quotes, recurring invoices, credit notes, expenses, taxes, templates, reports, CSV exports, multi-user roles, API tokens, and five interface languages.

This Sealos template creates one single-replica StatefulSet, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, and one 1Gi ReadWriteOnce volume mounted at `/app/data`. The template requires `admin_username` and `admin_password` inputs to create the initial Owner account on the first database boot, generates a 64-character `JWT_SECRET`, sets `PUBLIC_BASE_URL` to the generated public HTTPS origin, and enables secure cookies and HSTS.

The template provisions the core invoicing service and SQLite storage. Optional integrations such as SMTP delivery, Stripe or PayPal payments, OIDC single sign-on, PEPPOL transport, outgoing webhooks, and an external HTML-to-PDF renderer are available in Inkvoice when their environment variables, credentials, and outbound network access are configured separately. The template includes no external database, Redis cache, object storage bucket, SMTP server, or PDF renderer.

## Common Use Cases

- **Freelance and small-business invoicing**: issue numbered invoices, quotes, recurring invoices, and credit notes while keeping business records on your own infrastructure.
- **Customer and product management**: maintain client contact and tax details, a reusable product and service catalog, pricing units, tags, and multi-currency records.
- **Tax and accounting reporting**: track revenue, outstanding balances, aging, taxes, payments, and expenses, then export CSV files or accounting reports for an accountant.
- **Client payment workflow**: publish read-only invoice links, record payments manually, and enable Stripe or PayPal checkout when gateway credentials are supplied.
- **Private multi-user collaboration**: give an Owner, Admins, Accountants, Viewers, and External Accountants scoped access to invoices, customers, settings, and exports.

## Dependencies for Inkvoice Hosting

The deployed workload uses one StatefulSet, one ClusterIP Service, one TLS Ingress, one App entry, and one 1Gi persistent volume. The container image is self-contained and includes Bun `1.4.5`, the Hono backend, the built React frontend, bundled invoice HTML templates, and `bun:sqlite`. The Pod runs without a ServiceAccount token and needs no Kubernetes API permissions.

Public browser access uses the generated HTTPS hostname from `app_host` and the Sealos cloud domain. Core invoicing, login, database writes, reports, and backups run locally inside the Pod. Optional update checks, email delivery, payment webhooks, OIDC discovery, PEPPOL transmission, exchange-rate lookups, and external integrations require outbound HTTPS access and their own configuration. This template does not provision an SMTP server, payment gateway, OIDC provider, or Gotenberg/Browserless renderer.

### Deployment Dependencies

- [Inkvoice official website](https://inkvoice.app) - Product overview, hosted and self-hosted options, and mobile app links
- [Inkvoice documentation](https://docs.inkvoice.app) - Getting started, deployment, configuration, API, features, and operations guides
- [Inkvoice deployment guide](https://docs.inkvoice.app/guide/deployment) - Docker, reverse-proxy, backup, and upgrade instructions
- [Inkvoice configuration reference](https://docs.inkvoice.app/guide/configuration) - Environment variables, SMTP, payments, OIDC, PDF rendering, and security settings
- [Inkvoice getting started guide](https://docs.inkvoice.app/guide/getting-started) - First-run setup and initial environment variables
- [Official Docker Compose configuration](https://github.com/pigontech/inkvoice/blob/v0.6.1/docker-compose.yml) - Reference container runtime, `/app/data` volume, required secrets, and optional services
- [Inkvoice architecture overview](https://github.com/pigontech/inkvoice/blob/v0.6.1/docs/ARCHITECTURE.md) - Bun, Hono, SQLite, React SPA, API layout, and backup model
- [Official Inkvoice container image](https://github.com/pigontech/inkvoice/pkgs/container/inkvoice) - Multi-architecture `ghcr.io/pigontech/inkvoice` images
- [Inkvoice GitHub repository](https://github.com/pigontech/inkvoice) - Source code, releases, issues, and project documentation
- [Inkvoice v0.6.1 README](https://github.com/pigontech/inkvoice/blob/v0.6.1/README.md) - Feature overview, quick start, and community links
- [Inkvoice GitHub Issues](https://github.com/pigontech/inkvoice/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, public networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/inkvoice`)**: defines the Inkvoice metadata, English and Chinese descriptions, `https://inkvoice.app` URL, GitHub repository, icon, website screenshot, README links, hero categories (`tool`, `backend`), generated defaults, and required deployment inputs.
- **Inkvoice StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token mounting, uses UID/GID `1000:1000` and `fsGroup: 1000` with `fsGroupChangePolicy: OnRootMismatch`, enables `RuntimeDefault` seccomp, blocks privilege escalation, drops all Linux capabilities, and mounts `vn-appvn-data` at `/app/data`.
- **Inkvoice main container (`${{ defaults.app_name }}`)**: runs the digest-pinned official v0.6.1 image and exposes port `3000/tcp` named `http`. Bun runs the Hono server, which serves `/api/v1/*`, `/health`, public invoice pages, and the built React single-page application. SQLite stores users, settings, customers, products, invoices, items, payments, expenses, templates, plugins, and activity logs in `/app/data/invoice.db`.
- **Persistent volume (`vn-appvn-data`)**: one 1Gi ReadWriteOnce claim on `openebs-backup`, annotated with `path: /app/data` and mounted at `/app/data`. It stores `invoice.db` together with SQLite WAL/SHM files and Inkvoice's automatic pre-migration database backups. Replace or expand the claim only with the workload stopped and a verified backup available.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` and forwarding to the main container's `http` port `3000/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and HTTP-to-HTTPS redirect, routes `/` to the application Service on port `80`, permits `32m` request bodies, enlarges header and proxy buffers to `64k`, sets `300`-second read and send timeouts, disables proxy buffering, and caches common script, style, and image assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop with the Inkvoice name and icon.
- **Runtime inventory**: the template emits the Template CR, StatefulSet, Service, Ingress, and App resources. It provisions no separate database Cluster, Redis, ObjectStorageBucket, ConfigMap, Secret, Job, or sidecar container.

**Configuration:**

- **Image**: `ghcr.io/pigontech/inkvoice:0.6.1@sha256:5ed2fedecbcb6a5446b5464604a1aac7824fad70e81b1d3b5ab9196cbf685a13`, pinned to the official multi-architecture v0.6.1 image digest with `imagePullPolicy: IfNotPresent`.
- **Generated defaults**: `app_name` and `app_host` use the `inkvoice-<random(8)>` pattern, while `jwt_secret` generates 64 random characters and is passed to `JWT_SECRET`. Preserve `jwt_secret` across restores and upgrades; changing it invalidates existing browser sessions.
- **Required deployment inputs**: `admin_username` maps to `ADMIN_USER` and `admin_password` maps to `ADMIN_PASS`. Both are required strings with no defaults. On the first start of an empty database, Inkvoice creates the Owner account from these values. The password must be non-empty and distinct from the rejected value `changeme`; using at least 12 characters matches the application's later password-change and user-creation rules. Later starts ignore both variables once the database contains the Owner account.
- **Public origin and TLS**: `PUBLIC_BASE_URL` is set to `https://<app_host>.<Sealos domain>` so emailed links, invoice share URLs, password-reset links, and payment return URLs use the generated HTTPS origin. The template sets `COOKIE_SECURE=true`, `ENABLE_HSTS=true`, and `TRUST_PROXY=private` for the Sealos reverse proxy.
- **Runtime environment**: `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=3000`, `DATABASE_PATH=/app/data/invoice.db`, and `DEMO_MODE=false`. Public signup and demo credentials stay disabled, and live validation confirmed `/api/v1/public/config` reports `demo_mode=false` and `oidc_enabled=false`.
- **Authentication and sessions**: membership uses role-based permissions with Owner, Admin, Accountant, Viewer, and ExternalAccountant roles. Login sets an `HttpOnly`, `Secure`, `SameSite=Strict` JWT cookie with a one-hour default session lifetime. Failed logins are rate-limited by default to five attempts per 15-minute window per client address. The template's live validation confirmed login, `/api/v1/auth/me`, logout, re-login, and session retention after Pod replacement.
- **Persistence and backups**: all durable application state lives under `/app/data`, with the active database at `/app/data/invoice.db`. The application exposes Owner-only backup controls under **Settings → Data** and authenticated endpoints `/api/v1/export/sqlite` and `/api/v1/export/backup`. The SQLite download uses `VACUUM INTO` for a consistent live snapshot; JSON export is useful for inspection and partial migration.
- **Health probes**: `GET /health` on container port `3000` checks SQLite connectivity, scheduler state, and core application readiness. The startup probe uses a 5-second period, 5-second timeout, and failure threshold `60`; readiness uses a 10-second period, 5-second timeout, and failure threshold `6`; liveness uses a 30-second period, 5-second timeout, and failure threshold `3`.
- **Security context**: the container runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`. The official image's `bun` user owns `/app/data`.
- **Ingress and request limits**: the Ingress allows request bodies up to `32m`, uses 64k client and proxy buffers, and applies 300-second proxy read and send timeouts. Inside the application, API bodies have a 10MiB default limit, with 11MiB allowed for expense receipt multipart uploads.
- **Optional integrations**: SMTP email, Stripe and PayPal checkout, OIDC login, PEPPOL transport, outgoing webhooks, and external PDF rendering through Gotenberg or Browserless require additional environment variables or settings plus outbound network access. The default template keeps core invoicing and SQLite operation self-contained and validates with `demo_mode=false` and `oidc_enabled=false`.
- **Startup and upgrades**: Inkvoice runs pending SQLite migrations automatically on startup and logs migration completion. Back up `/app/data` or download the SQLite snapshot before changing the image. Keep `jwt_secret` unchanged when restoring an existing instance.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inkvoice main container | 100m | 1 | 12Mi | 128Mi | 1Gi at `/app/data` |

Live Sealos validation on 2026-12-16 cold-started the StatefulSet and exercised login, authenticated profile lookup, customer creation, product creation, invoice creation, list queries, and dashboard queries, then observed a 60-second stability window. The `500m` CPU limit failed the 30% headroom requirement with a cold-start peak of `0.490` cores and `2.71%` CFS throttling at `128Mi` memory. The `1` CPU / `128Mi` tier passed with a `0.326`-core peak, `0.29%` CFS throttling (`2/692` periods), `53.9Mi` peak memory, seven-second readiness, zero OOM kills, zero restarts, and zero readiness flaps. Requests follow the Sealos ladder mapping as `100m` CPU and `12Mi` memory.

## Why Deploy Inkvoice on Sealos?

- **One-click invoicing stack**: create the StatefulSet, persistent volume, Service, TLS Ingress, App entry, required Owner credentials, and runtime secret from a single template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate for the web application, invoice links, and API, with `PUBLIC_BASE_URL`, secure cookies, and HSTS aligned automatically.
- **Persistent SQLite storage**: keep invoices, customers, products, payments, reports, settings, and users in `/app/data/invoice.db` on a Kubernetes persistent volume.
- **Validated low-load profile**: start with `100m / 12Mi` requests and `1 CPU / 128Mi` limits measured across cold start, authenticated writes, and a 60-second stability window.
- **Pay-as-you-go resources**: adjust CPU, memory, and storage through Sealos resource cards as your invoice volume and team grow.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVC, Service, Ingress, logs, probes, events, and resource usage in Sealos Canvas.
- **Canvas and AI dialog**: monitor workload health and storage consumption in the workspace and use the Sealos AI dialog for operational guidance.
- **Security-focused defaults**: run as non-root with dropped capabilities, seccomp, disabled ServiceAccount tokens, a digest-pinned image, required bootstrap credentials, TLS termination, secure cookies, and HSTS.
- **Built-in backup and restore**: download consistent SQLite snapshots or JSON exports from the Owner interface and restore SQLite backups without external tooling.
- **Expandable application capabilities**: enable email, online payments, OIDC, e-invoicing, plugins, API tokens, and multi-user roles when your workflow requires them.

## Deployment Guide

1. Open the [Inkvoice template](https://sealos.io/products/app-store/inkvoice) and click **Deploy Now**.
2. Enter a non-empty `admin_username` and a strong `admin_password` for the first Owner account. Confirm the generated `app_name`, `app_host`, and 64-character `jwt_secret`, then submit the deployment. Save the Owner credentials in a password manager.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Service, Ingress, logs, and resource cards.
4. Wait for the Inkvoice Pod to report `1/1 Running`, the `vn-appvn-data` PVC to report `Bound`, and restarts to remain at zero.
5. Open Canvas and inspect the Inkvoice container logs for schema migration completion, `Schema migrations up to date`, `Admin user created`, and `Server running` on port `3000`.
6. Open the App URL from Launchpad or `https://<app-host>.<Sealos domain>/login` and sign in with the `admin_username` and `admin_password` supplied during deployment.
7. On a fresh database, complete or skip `/onboarding`, then confirm the dashboard loads. Live validation used **Skip setup** and reached the dashboard successfully.
8. Create a test customer, add a product or service with a price, and create a draft invoice with line items. Confirm the calculated total appears in the invoice list and dashboard.
9. Open **Settings → Data** to download a SQLite snapshot, then sign out and sign back in to verify the Owner account and session flow.
10. Review Pod logs, PVC usage, resource cards, `/health`, and the backup file before relying on the instance for production invoicing.

## Login and First Access

The public login entry is `https://<app-host>.<Sealos domain>/login`. Inkvoice requires the deployer to provide `admin_username` and `admin_password` in the Sealos deployment form. The template has no default Owner password and does not expose a public first-user registration page. On the first startup with an empty SQLite database, Inkvoice creates the Owner account from `ADMIN_USER` and `ADMIN_PASS`; on later startups those environment variables are ignored.

First-login steps:

1. Open the Sealos App link or `https://<app-host>.<Sealos domain>/login`.
2. Sign in with the exact `admin_username` and `admin_password` entered during deployment.
3. Complete the onboarding form when prompted, or choose **Skip setup** to open the dashboard directly.
4. Open **Customers**, create a client record, then open **Products** and add a service with its unit price.
5. Open **Invoices**, create a draft invoice with at least one line item, and verify the subtotal, tax, and total.
6. Open the account menu and choose **Logout**, then sign in again to confirm the credentials remain valid.

### Password Recovery and User Management

The first Owner can manage additional users and roles under **Users**. New users and password changes require at least 12 characters. An Owner or Admin can set a new password for another user; the change signs out that user's existing browser and device sessions.

Because this template does not include an SMTP server, the **Forgot password?** email flow remains unavailable until email delivery is configured outside the template. A fresh deployment cannot reuse `admin_password` to recover a locked-out Owner because Inkvoice ignores that variable once the Owner exists. For an operator-controlled recovery, first download a SQLite backup or copy `/app/data/invoice.db*`, stop the StatefulSet, remove the existing database files from the PVC, and redeploy with the new `admin_username` and `admin_password`. This creates a new empty database and a new Owner account while the backup preserves the old records.

## Using Inkvoice

- **Onboarding and dashboard**: after login, Inkvoice shows `/onboarding` on a new database. Completing or skipping it leads to the dashboard with revenue, outstanding balances, invoice counts, client counts, activity, and recent invoices. Live validation confirmed the onboarding skip flow and dashboard queries.
- **Customers and products**: create customers with contact, address, tax, currency, language, and tag fields; create products or services with prices, units, categories, and descriptions. Live browser validation created a customer and a priced product, and live API validation repeated both actions.
- **Invoices and quotes**: build invoices with line items, quantities, unit prices, taxes, discounts, due dates, payment terms, notes, tags, and multiple currencies. Inkvoice supports draft workflow, invoice publication, quotes, recurring invoices, credit notes, and invoice history import. Live validation created draft invoices through both the browser and API and verified calculated totals.
- **Payments, expenses, and reporting**: record manual payments, track expenses with receipts, and review revenue, tax, aging, and outstanding-balance reports. CSV exports are available for invoices, customers, products, and accounting workflows. Online Stripe and PayPal checkout requires external gateway credentials and webhooks.
- **Templates and PDF output**: customize invoice appearance with Mustache HTML templates and browser print for PDFs. An optional external Gotenberg or Browserless service enables direct PDF downloads and email attachments when `PDF_RENDERER_URL` is configured.
- **Users, roles, and API access**: the Owner manages users and permissions; Owners and Admins manage settings and webhooks. Create scoped long-lived API tokens under **Settings → API and webhooks** and send them as `Authorization: Bearer ink_...` for integrations.
- **Backups and restore**: Owners can open **Settings → Data → Backup** and choose **Download SQLite** for a consistent restorable snapshot or **Download JSON** for inspection. The same tab provides **Restore from backup** and keeps the replaced database on disk as a recovery copy. The API equivalents are `GET /api/v1/export/sqlite` and `GET /api/v1/export/backup`.
- **Persistence across Pod replacement**: the PVC stores the Owner account, customers, products, and invoices across Pod restarts. Live validation deleted the Pod, waited for the replacement Pod to become Ready, and confirmed that login state, the customer, the product, and the draft invoice remained available.
- **Health and API behavior**: `GET /health` returned HTTP `200`, `/api/v1/public/config` returned HTTP `200` with `demo_mode=false` and `oidc_enabled=false`, and an authenticated unknown API route returned HTTP `404` with JSON `{"success":false,"error":"Not found"}`. Container logs showed completed migrations, Administrator creation, scheduler and worker startup, and no recurring errors.
- **Logs and diagnostics**: Inkvoice logs structured JSON request and lifecycle entries to standard output. Review logs in Canvas or with `kubectl logs` after login, writes, pod replacement, and upgrades.

## Scaling

Keep the Inkvoice StatefulSet at one replica. SQLite runs as a single local file on a ReadWriteOnce volume, and the Bun process owns the database connection, migrations, scheduled jobs, and transaction writes. The template fixes Launchpad minimum and maximum replicas to `1` and binds `serviceName`, Service, and Ingress to the same workload. Horizontal scaling requires a shared external database architecture that this template does not deploy; use vertical Pod scaling and storage expansion for growth.

Adjust CPU and memory through the StatefulSet resource card. The validated starting profile uses `100m` CPU and `12Mi` memory requests with `1` CPU and `128Mi` memory limits. In live validation, the `500m` CPU tier reached `0.490` cores during cold start and failed the 30% headroom threshold; the `1` CPU tier peaked at `0.326` cores, `0.29%` CFS throttling, and `53.9Mi` memory with zero OOM kills, zero restarts, and zero readiness flaps. Increase CPU and memory one Sealos ladder step at a time for larger customer lists, reports, plugins, or concurrent users. After each adjustment, run a fresh rollout and verify cold start, login, customer/product/invoice writes, `/health`, logs, OOM counters, and at least 60 seconds of stability.

The initial `/app/data` claim is 1Gi. As customers, invoices, attachments, expenses, and migration backups grow, expand the claim with a storage class that supports online expansion, or stop the StatefulSet, create a larger replacement claim, restore the SQLite snapshot and `/app/data` contents, and start one replica again. Download a verified SQLite backup through **Settings → Data → Backup** before resizing or restoring. Preserve `jwt_secret` with the backup so restored sessions and configuration stay compatible.

## Troubleshooting

### The Pod stays Pending, reports `0/1`, or keeps restarting

Inspect the Pod events, PVC state, image pull status, resource limits, and container logs:

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

Confirm the `vn-appvn-data` PVC is `Bound`, the image digest pulled successfully, and `/health` responds on port `3000` inside the Pod. A failure containing `FATAL: JWT_SECRET` points to a missing or short runtime secret; the template generates a 64-character value, so reapply the final template if that variable was removed manually. A database path or permission error points to a volume mount or `fsGroup` issue; keep the workload at UID/GID `1000:1000` and retain `/app/data` as the mount path.

### Login fails, cookies fail over HTTP, or the Owner password is rejected

Use the generated HTTPS URL at `/login`. `COOKIE_SECURE=true` means browsers send the session cookie only over HTTPS, and `PUBLIC_BASE_URL` must match the public hostname. Check the Pod and application logs for authentication errors:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'auth|login|admin|error'
curl -i 'https://<app-host>.<Sealos domain>/health'
```

On the first boot of an empty database, `ADMIN_USER` and `ADMIN_PASS` create the Owner. The password cannot be empty or equal to `changeme`. Once the database exists, changing `admin_password` in the deployment form does not update the existing Owner password. After five failed attempts within 15 minutes, the login rate limiter blocks further attempts from that client address; wait for the window or remove the blocked source before retrying. Confirm that `jwt_secret` has not changed since the account was created.

### The Owner is locked out or password-reset email is unavailable

This template configures no SMTP server, so `/forgot-password` cannot deliver reset mail and the login page may omit the link. If another Owner or Admin account exists, use **Users** to assign a new password of at least 12 characters. For a sole locked-out Owner, restore an earlier SQLite snapshot that has a known password, or perform an operator reset:

1. Download the latest SQLite backup from an existing session, or copy `/app/data/invoice.db*` off the PV after stopping the StatefulSet.
2. Scale the StatefulSet to zero and keep the backup in a safe location.
3. Remove the existing `invoice.db`, `invoice.db-wal`, and `invoice.db-shm` files from the mounted `/app/data` volume.
4. Redeploy with the desired `admin_username` and `admin_password` so Inkvoice creates a fresh database and Owner.
5. Restore selected records through a SQLite backup, JSON export, or CSV import after signing in.

### CPU throttling, `OOMKilled`, or slow cold startup

Inspect live CPU and memory usage, restart reasons, and cgroup counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

The validated final tier is `1` CPU and `128Mi` memory with `100m / 12Mi` requests. The `500m` limit produced a `0.490`-core cold-start peak and failed the required 70% usage ceiling; keep at least `1` CPU unless later workloads show sustained lower peaks. If reassignment or higher activity causes an `OOMKilled` event, increase memory to the next Sealos ladder tier (`256Mi`), trigger a fresh rollout, and repeat login, write actions, log review, and a 60-second stability check.

### Data disappears after a Pod replacement, redeploy, or claim change

Confirm the PVC remains Bound and the container mounts it at `/app/data`:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -lah /app/data
```

Inkvoice stores `/app/data/invoice.db` on the StatefulSet volume claim. Deleting the StatefulSet PVC, changing the mount path, or starting a fresh volume creates a new empty database. Back up the SQLite snapshot before upgrades and storage changes. Keep `jwt_secret` unchanged across restore so existing sessions remain valid; changing `jwt_secret` signs users out.

### A new image fails with a schema or migration error

Inkvoice applies schema migrations automatically and writes a backup before migration. Review startup logs and database state before retrying:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'migration|schema|database|backup|error'
ls -lah /app/data
```

If an older image refuses a newer SQLite schema, deploy the newer pinned image again or stop the workload and restore the pre-upgrade SQLite backup from `/app/data`. Keep the same `jwt_secret` when rolling back. For controlled upgrades, download a SQLite snapshot, update the image digest, monitor the rollout, and verify `/health`, login, invoice creation, and persistence after Pod replacement.

### Optional email, payment, SSO, or PDF features do not appear

Inkvoice keeps these capabilities disabled until their dependencies are configured. SMTP requires `SMTP_HOST`, `SMTP_PORT`, sender credentials, and a reachable mail server. Stripe and PayPal require gateway keys and webhook secrets/IDs. OIDC requires an issuer URL, client ID, client secret, and the public callback URL. Direct PDF files require `PDF_RENDERER_URL` pointing to a reachable Gotenberg or Browserless service. Verify outbound HTTPS from the Pod, confirm `PUBLIC_BASE_URL` matches the public origin, and restart the workload after changing environment variables. Live validation confirmed `demo_mode=false` and `oidc_enabled=false` in the default deployment.

### Getting Help

- [Inkvoice deployment guide](https://docs.inkvoice.app/guide/deployment)
- [Inkvoice configuration reference](https://docs.inkvoice.app/guide/configuration)
- [Inkvoice architecture overview](https://github.com/pigontech/inkvoice/blob/v0.6.1/docs/ARCHITECTURE.md)
- [Inkvoice GitHub Issues](https://github.com/pigontech/inkvoice/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Inkvoice is released under the [MIT License](https://github.com/pigontech/inkvoice/blob/v0.6.1/LICENSE). Review the upstream license and trademark policy before copying, modifying, or redistributing the application.
