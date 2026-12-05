# Deploy and Host Alexandrie on Sealos

Alexandrie is an open-source, offline-first Markdown knowledge base for linked notes, nested pages, workspaces, full-text search, file attachments, and local backups. This Sealos template runs Alexandrie 8.14.4 as separate frontend and backend Deployments, stores structured data in a KubeBlocks MySQL cluster, keeps attachments in Sealos Object Storage, and publishes one HTTPS address for the editor and the API.

![Alexandrie website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/alexandrie/website-screenshot.webp)

## About Hosting Alexandrie

Alexandrie keeps users, sessions, document nodes, permissions, tags, and settings in MySQL. The Nuxt frontend serves the editor and dashboard on port `8200`, and the Go backend serves `/api` on port `8201`. Both containers run as non-root users with dropped capabilities and the RuntimeDefault seccomp profile. A ClusterIP Service fronts each Deployment, and two Ingresses share the generated HTTPS host: the root path reaches the frontend, and `/api` reaches the backend.

The template provisions a single-replica KubeBlocks MySQL 8.0.30 cluster with a 1Gi volume, plus a one-shot Job that creates the `alexandrie` database. When object storage is enabled, the template also creates two Sealos buckets: a public-read bucket for editor images and downloads, and a private bucket for backup archives. The backend creates missing buckets on first boot, runs the schema migrations, and starts the HTTP server after MySQL is reachable.

Registration is open by default, and the first registered account is a regular user. Administrator access comes from the `admin_accounts` template input, which accepts comma-separated Alexandrie user IDs. The backend re-evaluates that list on every start, so granting or revoking admin access uses the same input and a backend restart. `JWT_SECRET` is generated once by the template; keep it stable to preserve login sessions across Pod replacements and redeployments.

## Common Use Cases

- **Personal knowledge base**: Capture daily notes in Markdown, link related pages, nest documents, and search across the whole workspace.
- **Team documentation**: Create workspaces for projects, invite collaborators, and manage page permissions for internal runbooks, specs, and onboarding material.
- **Notion or Obsidian migration**: Import Markdown files and keep nested page structures, tags, and attachments inside your own infrastructure.
- **Research notes**: Store long-form notes with math, diagrams, code blocks, tables, and image attachments in a single searchable library.
- **Private publishing**: Keep a public-read attachment bucket for shared images while backups stay in a private bucket owned by the workspace.
- **Multi-tenant notes**: Run separate workspaces for different teams or clients on one Alexandrie instance with isolated content and permissions.

## Dependencies for Alexandrie Hosting

This deployment needs a Sealos workspace with capacity for roughly `0.7` CPU, `0.63Gi` of memory, and `1Gi` of persistent storage. The cluster pulls the frontend and backend images from `ghcr.io`, and the KubeBlocks MySQL image from the database provider. Object storage is provided by the Sealos ObjectStorage service in the same region.

Core editing, search, login, and persistence work without external egress. Optional OIDC/SSO providers and outbound SMTP require network access from the backend Pod to those services. The public hostname must stay stable because cookies, generated links, and uploaded attachment URLs embed it.

### Deployment Dependencies

- [Alexandrie official site](https://alexandrie-hub.fr) - Product overview, feature tour, hosted demo, and pricing
- [GitHub repository](https://github.com/Smaug6739/Alexandrie) - Source code, releases, issue tracker, and changelog
- [Self-hosting wiki](https://github.com/Smaug6739/Alexandrie/wiki) - Installation, configuration, backup, and upgrade notes
- [Docker Compose deployment](https://github.com/Smaug6739/Alexandrie/blob/main/docker-compose.yml) - Official multi-container reference with MySQL, object storage, and the frontend/backend pair
- [Environment reference](https://github.com/Smaug6739/Alexandrie/blob/main/.env.example) - Runtime variables for authentication, database, storage, mail, and OIDC
- [GitHub releases](https://github.com/Smaug6739/Alexandrie/releases) - Published versions and release notes
- [Sealos App Store](https://sealos.io/products/app-store/alexandrie) - One-click deployment entry for this template

## Implementation Details

**Architecture Components:**

- **Frontend Deployment**: `ghcr.io/smaug6739/alexandrie-frontend:v8.14.4` runs the Nuxt server on port `8200`, serves the landing page, signup, login, dashboard, editor, settings, CDN browser, and admin pages, and reads the public hostname from `NUXT_PUBLIC_BASE_URL`.
- **Backend Deployment**: `ghcr.io/smaug6739/alexandrie-backend:v8.14.4` runs the Go API on port `8201`, handles authentication, documents, nodes, permissions, tags, uploads, backups, and migrations, and connects to MySQL through the provider secret.
- **MySQL wait init container**: `mysql:8.0.46-debian` runs `mysqladmin ping` against the provider Service before the backend starts, retrying for up to four minutes so a cold MySQL cluster does not crash the backend process.
- **MySQL cluster**: KubeBlocks `ac-mysql-8.0.30-1` runs one `mysql` component with a 1Gi `openebs-backup` volume and exposes port `3306` through the `<app>-mysql-mysql` Service. The connection secret is `<app>-mysql-conn-credential`.
- **Database initialization Job**: `mysql:8.0.46-debian` waits for MySQL, then creates the `alexandrie` database with `utf8mb4` and `utf8mb4_unicode_ci`.
- **Object storage buckets**: With `enable_s3_storage=true`, the template creates a `publicRead` bucket for editor files and a `private` bucket for backups. The backend uses the internal S3 endpoint on port `80`; browsers use the public `objectstorageapi` host.
- **Frontend Service and Ingress**: A ClusterIP Service maps port `80` to `8200`; a root-path HTTPS Ingress publishes the generated host and caches static images, scripts, and styles for 30 days.
- **API Service and Ingress**: A ClusterIP Service maps port `80` to `8201`; a prefix Ingress sends `/api` to the backend on the same host.
- **App entry**: A Sealos desktop link opens the generated Alexandrie URL.
- **Authentication model**: Native username/password signup is enabled, sessions are signed with `JWT_SECRET`, cookies are host-only, and the optional OIDC provider list starts empty.

**Configuration:**

- **Images**: `ghcr.io/smaug6739/alexandrie-frontend:v8.14.4` and `ghcr.io/smaug6739/alexandrie-backend:v8.14.4`, both pinned by digest in `index.yaml`
- **Ports**: frontend `8200`, backend `8201`, Services `80`, and the public HTTPS Ingress on `443`
- **Public URL**: `NUXT_PUBLIC_BASE_URL`, `NUXT_PUBLIC_BASE_API`, and `FRONTEND_URL` all use `https://<app_host>.<cloud_domain>`; `ALLOW_UNSECURE=false` enforces HTTPS
- **Database**: `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USER`, and `DATABASE_PASSWORD` come from the KubeBlocks connection secret; `DATABASE_NAME=alexandrie`
- **Object storage**: `MINIO_ENDPOINT=object-storage.objectstorage-system.svc.cluster.local:80`, `MINIO_SECURE=false`, and the public CDN base comes from the `object-storage-key` secret
- **Attachments**: The Ingress accepts request bodies up to `32m`; the frontend exposes the CDN browser and the editor image picker; uploaded files receive public read access through the bucket policy
- **Backups**: A private `<app>-backups` bucket stores local backup archives; the backend logs a warning when the provider rejects a lifecycle policy, and backup files still upload normally
- **Administrators**: `admin_accounts` accepts comma-separated user IDs; the backend grants the admin role to matching accounts at startup and removes it from accounts omitted from the list
- **Sessions**: `JWT_SECRET` is generated with 64 random characters; keep the same value across upgrades to keep existing sessions valid
- **Persistence**: MySQL keeps structured data on a 1Gi ReadWriteOnce volume; application containers are stateless and hold no persistent files
- **First boot**: The `wait-for-mysql` init container confirms the provider Service accepts connections; the backend then creates missing buckets, applies schema migrations, and starts on port `8201`, while the frontend starts independently and retries API calls until the backend is ready
- **Health checks**: The frontend uses `/` for startup and readiness probes and TCP for liveness; the backend uses TCP for startup, readiness, and liveness probes with a 10-minute startup window
- **Runtime security**: Frontend UID/GID `1000`, backend UID/GID `65532`, dropped capabilities, disabled privilege escalation, no service-account token, and the RuntimeDefault seccomp profile
- **Deployment inputs**: `admin_accounts` starts empty; `enable_s3_storage` defaults to `true` and can be cleared for an instance without attachments or backups

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alexandrie frontend | 50m | 500m | 51Mi | 512Mi | None |
| Alexandrie backend | 50m | 500m | 51Mi | 512Mi | None |
| MySQL wait init container | 50m | 500m | 12Mi | 128Mi | None |
| MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| MySQL initialization Job | 50m | 500m | 51Mi | 512Mi | None |
| Public attachment bucket | Managed by Sealos | Managed by Sealos | Managed by Sealos | Managed by Sealos | Object storage |
| Private backup bucket | Managed by Sealos | Managed by Sealos | Managed by Sealos | Managed by Sealos | Object storage |

The final template instance reached `1/1 Ready` for both Deployments with zero restarts; the `wait-for-mysql` init container completed before the backend process started. With the same images and environment settings, the functional validation registered `sealos-qa`, created the `Sealos QA Notes` document with a `sealos-qa` tag, uploaded a 320x180 PNG, confirmed the public attachment URL returned `200 image/png`, verified the Markdown preview rendered the image, and reloaded the page to confirm the document and tag persisted. A backend Pod replacement preserved the login session and the document. The replaced Pod measured about `5m` CPU and `7Mi` memory in the backend, about `5m` and `52Mi` in the frontend, and about `8m` and `238Mi` in MySQL.

## Why Deploy Alexandrie on Sealos?

Sealos turns the Alexandrie frontend, backend, MySQL cluster, initialization Job, object storage buckets, Services, Ingresses, TLS certificate, public hostname, and App entry into one deployable application. The workspace provides Kubernetes scheduling, Pod replacement, resource cards in Canvas, pay-as-you-go CPU and memory, and persistent storage that survives Pod and node changes. The App Store entry delivers the template in one click, and the generated HTTPS address provides a production-ready editor without a separate reverse proxy or certificate workflow.

## Deployment Guide

1. Open the [Alexandrie template](https://sealos.io/products/app-store/alexandrie) and click **Deploy Now**.
2. Keep the generated application name and public host, or replace them with your own values. The template supplies defaults for every field.
3. Leave `enable_s3_storage` enabled to use Sealos Object Storage for attachments and backups. Clear it to run an instance without attachments or backups.
4. Leave `admin_accounts` empty for the first deployment. Review the resource quota and submit the deployment.
5. Wait for the MySQL cluster, the initialization Job, and both Deployments to become ready. A typical first deployment completes in 2-3 minutes.
6. Open the generated HTTPS URL and choose **Sign up** to create the first account.
7. Sign in and create a document, add a tag, and upload an image from the editor toolbar to verify the storage path.

### Signing In and Creating the First Account

The public URL opens the Alexandrie landing page. Choose **Sign up**, enter a username, an email address, a password, and the password confirmation, then submit the form. Alexandrie redirects to the login page after registration; sign in with the same username and password.

Registration is open while `CONFIG_DISABLE_SIGNUP=false`. Create your own account before sharing the address. Alexandrie has no default administrator credentials: every account starts as a regular user, and the first registered account is not special.

If SMTP is not configured, password reset emails are unavailable. Keep the administrator account credentials in a safe place, or configure `SMTP_HOST`, `SMTP_MAIL`, and `SMTP_PASSWORD` on the backend Deployment before relying on email recovery.

### Granting Administrator Access

Alexandrie grants the administrator role from the `admin_accounts` input. The value is a comma-separated list of Alexandrie user IDs, for example `784504333285851137,784504333285851138`.

To find your user ID, register and sign in, then request the public user record:

```bash
curl -s https://<your-host>/api/users/public/<username>
```

The response contains the `id` field. Enter that ID in `admin_accounts` when redeploying or updating the instance, then restart the backend Deployment so the new environment takes effect. The next backend start logs `User <name> has been granted admin role.` and the top navigation shows the admin icon, which opens `/dashboard/admin`.

Removing an ID from `admin_accounts` and restarting the backend revokes the administrator role. The list replaces the previous administrator set on every start.

### Using Alexandrie

- **Dashboard**: Review document and workspace counts, create a new document, or join an existing workspace.
- **Markdown editor**: Write with headings, lists, task lists, tables, math, diagrams, code blocks, links, footnotes, and images; the Save button persists the title, description, tags, and content together.
- **CDN and attachments**: Open the image picker from the editor toolbar to upload a file, search existing images, and insert a public URL; the CDN page lists uploaded files with preview links.
- **Search**: Use the search field in the sidebar or the Command Center to find documents by title and tag across the workspace.
- **Workspaces and permissions**: Create workspaces, invite collaborators, and assign page-level permissions from the document menu.
- **Settings**: Update the profile, appearance, editor preferences, snippets, backup options, and security settings; the Backup page downloads a workspace archive.

### Backups and Restore

Alexandrie writes structured data to MySQL and attachment files to the public bucket. A complete backup combines a logical MySQL dump with the contents of the attachment and backup buckets. Download a workspace archive from **Settings → Backup** for document-level recovery, and keep a database dump for account, permission, and session recovery.

Keep `JWT_SECRET` with the backup. The same secret preserves signed sessions; a different secret invalidates existing sessions after a restore.

## Scaling

Run one frontend replica, one backend replica, and one MySQL replica with this template. The backend applies schema migrations at startup, and a single writer keeps those migrations deterministic. The frontend is stateless and can serve more traffic, while the backend handles uploads and backups with shared MySQL and object storage.

Vertical scaling is the supported path. Raise the backend CPU or memory limit when uploads, imports, or concurrent editing grow, and raise the frontend limit when dashboard or editor traffic grows. Raise the MySQL limit together with the backend limit because the database holds all structured content.

The MySQL volume starts at 1Gi. Increase the PVC request when document history, permissions, or session data approaches the volume limit, and verify that the storage class supports expansion before changing the request. Attachment and backup storage lives in Sealos Object Storage, so media growth consumes object storage capacity rather than the MySQL volume.

## Troubleshooting

### The backend stays at "Embedded configuration loaded successfully"

The backend initializes object storage before it starts the HTTP server. If the internal endpoint is unreachable, the startup hangs at this log line. Confirm that `object-storage.objectstorage-system.svc.cluster.local:80` resolves and accepts TCP connections from the namespace. Keep `MINIO_ENDPOINT` on port `80` and `MINIO_SECURE=false`; the default MinIO port `9000` is not exposed by the Sealos object storage Service.

If the workspace has no object storage service, set `enable_s3_storage=false` and redeploy. The instance starts without attachments and backups.

### The frontend returns 502 or 503 after deployment

The frontend can become ready before MySQL and the backend finish starting. Check the MySQL cluster phase, the initialization Job, and the backend logs:

```bash
kubectl get cluster,pods,jobs -n <namespace>
kubectl logs deploy/<app>-api -n <namespace>
```

The backend logs `Starting server on port: 8201` after migrations complete. Wait for that line, then reload the page. A failed initialization Job usually means the MySQL connection secret is missing or the database provider is still provisioning.

### The Admin icon or `/dashboard/admin` is missing

Alexandrie grants admin rights only to IDs listed in `admin_accounts`. Fetch your ID from `/api/users/public/<username>`, add it to the input, and restart the backend Deployment. Confirm the log line `User <name> has been granted admin role.` and sign in again so the frontend refreshes the role.

### Uploaded images return 403 or do not render

Confirm that `enable_s3_storage=true`, that both buckets exist, and that the public bucket policy is `publicRead`. The Sealos provider manages bucket policies outside the S3 API, so the backend may log `Failed to set public bucket policy ... Access Denied` while the bucket remains publicly readable. Open the attachment URL from the CDN page in a new browser tab; a `200 image/png` response confirms the path.

Check the Ingress body limit when large uploads fail with `413`. The template sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`; raise it together with the application upload limit for larger files.

### Sessions disappear after a redeploy

A redeploy that regenerates `JWT_SECRET` invalidates existing sessions. Keep the original secret in the deployment values, or copy it from the running backend Deployment before replacing the instance. After restoring the same secret, existing browser cookies remain valid.

### MySQL Pod stays Pending or the PVC does not bind

Check the storage quota and the `openebs-backup` storage class:

```bash
kubectl describe pvc -n <namespace> | grep -A5 -i event
kubectl describe cluster <app>-mysql -n <namespace>
```

Free workspace storage or raise the quota, then recreate the cluster. The template requests 1Gi for the MySQL data volume.

### Getting Help

- [Alexandrie wiki](https://github.com/Smaug6739/Alexandrie/wiki)
- [Alexandrie GitHub issues](https://github.com/Smaug6739/Alexandrie/issues)
- [Alexandrie discussions](https://github.com/Smaug6739/Alexandrie/discussions)

## License

Alexandrie is licensed under the [MIT License](https://github.com/Smaug6739/Alexandrie/blob/main/LICENSE).
