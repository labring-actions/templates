# Deploy and Host Papra on Sealos

Papra is a self-hosted document archive for organizing scanned files, invoices, contracts, manuals, and other records in shared organizations. It adds tags, custom properties, full-text search, share links, API keys, and an administration area to a private document library. This Sealos template runs Papra 26.7.1 with a generated authentication secret and 1Gi of persistent storage.

![Papra document management interface](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/papra/website-screenshot.webp)

## About Hosting Papra

Papra runs as one StatefulSet with a single Node.js container. The same process serves the web client, the API, and scheduled maintenance tasks on port `1221`. Documents and metadata live under `/app/app-data`: SQLite stores users, organizations, tags, properties, and document records, while the original files and thumbnails stay in the document directory.

The template generates a 96-character `AUTH_SECRET` and sets `APP_BASE_URL` to the public HTTPS host. The first registered account receives the administrator role and creates the first organization. Registration stays available so teammates can join, while the administration area can manage users and organizations after the initial setup.

The tested profile uses requests of `200m` CPU and `25Mi` memory with limits of `2` CPU and `256Mi` memory. A `500m` CPU limit and a `1` CPU limit produced sustained CFS throttling during the Node.js cold start; `2` CPU reduced throttling to about 3% of periods. Registration, organization creation, document upload, search, logout and login, and a Pod restart all passed with about `120Mi` of memory in use and zero container restarts.

## Common Use Cases

- **Personal document archive**: Keep tax records, insurance papers, manuals, and receipts in one searchable library.
- **Small-team records room**: Separate personal and shared documents into organizations with member access.
- **Invoice processing**: Upload PDFs and scans, tag them by vendor or year, and attach custom properties.
- **Reference library**: Store research papers and product documentation with full-text search.
- **Long-term file preservation**: Keep original files on a dedicated persistent volume that survives Pod and template updates.

## Dependencies for Papra Hosting

- A Sealos workspace with at least `256Mi` of memory and `1Gi` of persistent storage.
- A modern browser for the Papra web interface.
- An email address and password for the first administrator account.
- Cluster egress only when you enable optional SMTP, AI extraction, or webhook integrations.
- No external database, Redis, or object storage for the default deployment.

### Deployment Dependencies

- [Papra website](https://papra.app) - Project homepage and hosted service
- [Papra GitHub repository](https://github.com/papra-hq/papra) - Source code, releases, and issue tracker
- [Papra Docker guide](https://docs.papra.app/self-hosting/using-docker) - Official rootless image and volume instructions
- [Papra Docker Compose guide](https://docs.papra.app/self-hosting/using-docker-compose) - Reference multi-setting deployment
- [Papra configuration reference](https://docs.papra.app/self-hosting/configuration) - Authentication, storage, SMTP, and feature settings
- [Papra troubleshooting guide](https://docs.papra.app/resources/troubleshooting) - Storage permissions and application-origin errors
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Papra StatefulSet**: One replica running the Node.js web server, API, background task worker, and compiled frontend on port `1221`.
- **Application volume**: A 1Gi volume at `/app/app-data` containing the SQLite database, uploaded originals, thumbnails, and optional configuration files.
- **Service**: ClusterIP port `80` forwarding to the Papra HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit and 300-second proxy timeouts for document operations.
- **App entry**: Opens the login page; a new installation links to account registration and first-organization setup.
- **Health probe**: `GET /api/ping` confirms that the HTTP server is accepting requests without running a database query on every probe.

**Configuration:**

- **Image**: `ghcr.io/papra-hq/papra:26.7.1-rootless`
- **HTTP port**: `1221`
- **Persistent root**: `/app/app-data`
- **Database**: `/app/app-data/db/db.sqlite`
- **Document storage**: `/app/app-data/documents`
- **Public base URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Authentication secret**: generated 96-character `AUTH_SECRET`, used for session signing
- **Registration**: enabled by default; the first user becomes the administrator
- **Email delivery**: the image uses the dry-run driver until SMTP variables are added
- **Security context**: runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Papra | 200m | 2 | 25Mi | 256Mi | 1Gi |

The values above are the live-tested profile. The Pod reached Ready with zero restarts; account registration, organization creation, a document upload, search, logout and login, and a Pod restart all succeeded. The `2` CPU limit brought cold-start throttling down to 3% of CFS periods. Memory settled near `120Mi`, including the SQLite connection, document indexing, and the web client.

## Why Deploy Papra on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for Papra in one interface:

- **One-Click Deployment**: Create the StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Private Document Storage**: Keep the SQLite database and every uploaded file on a dedicated volume.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate for uploads and share links.
- **Resource Control**: Adjust CPU and memory from the resource card as the archive grows.
- **Persistent Data**: Survive Pod restarts and template updates without exporting the document library.
- **Operational Visibility**: Inspect Pod logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Papra template](https://sealos.io/products/app-store/papra) and click **Deploy Now**.
2. Confirm the generated application name and start the deployment.
3. Wait 2-3 minutes for the Pod to become ready and for the HTTPS certificate to be issued.
4. Open the App card and select **Register**.
5. Enter an email address, display name, and password; the first account becomes the administrator.
6. Name the first organization, then upload a document from its home page.

### First Login

Papra has no separate setup wizard and no seeded password. The first successful registration receives the administrator role. Choose the email address and password carefully, then use the same credentials at `/login` on later visits. The user menu links to account settings, API keys, invitations, language, and theme controls.

The administration page at `/admin` lists users and organizations. Keep registration enabled while teammates create accounts, then set `AUTH_IS_REGISTRATION_ENABLED=false` in the Pod environment and restart the Pod if the instance should accept invited users only.

## Using Papra

The organization home page shows document totals, storage use, and recently imported files. **Upload documents** accepts one or more files; drag-and-drop works as well. Each document can receive a name, issue date, notes, tags, and custom-property values. The **Documents** view supports filtering and full-text search across extracted content.

Share links publish a selected document without exposing the rest of the organization. API keys allow scripts to upload or read documents through the Papra API. The built-in tagging rules can apply tags from file names or document content. SMTP and external content-extraction providers remain optional; the default deployment stores files and searches locally.

## Scaling

Papra uses one writable SQLite database and a local document directory, so the template runs one replica. Scale vertically by increasing the CPU limit during heavy upload windows and by raising the memory limit when indexing very large PDFs. Expand the volume as the archive grows, and take a volume snapshot before resizing storage.

Horizontal scaling would require replacing SQLite with a shared database driver and moving originals to shared object storage. For a read-heavy deployment with one writer, place a cache in front of static assets and keep all uploads directed to the single active Pod. The 32Mi Ingress body limit covers typical scanned documents; raise it together with the application upload settings for larger files.

## Troubleshooting

### Login fails with an invalid application origin

Papra validates the browser `Origin` header. Confirm that `APP_BASE_URL` exactly matches the public HTTPS address, including the scheme and host, then restart the Pod. Custom domains need the same value updated before login. Multiple trusted origins can be added through `TRUSTED_ORIGINS`.

### The Pod logs a permission error under `app-data`

The rootless image runs as a non-root user, and the template starts it as UID `1000` with `fsGroup: 1000`. A volume with incompatible ownership blocks database creation. Recreate the StatefulSet so the claim template applies the expected group, or correct the directory ownership before the next start.

### Registration is open to unexpected visitors

The first account becomes the administrator, and registration remains enabled by default. Complete the initial sign-up immediately after deployment, review users under `/admin`, and set `AUTH_IS_REGISTRATION_ENABLED=false` when account creation should be invitation-only.

### Password reset does not send email

The official image enables the dry-run email driver by default. Add the `SMTP_*` variables and a working mail relay to the Pod before relying on password-reset messages. Until then, an administrator can reset a password from the user management area.

### Search misses document contents

Papra indexes supported text and PDF content locally. Confirm that the file finished uploading and that the document detail page shows an extracted text section. Encrypted files, image-only scans without OCR, and archives require an external extraction provider or manual metadata.

### Uploads return HTTP 413

The Sealos Ingress accepts request bodies up to 32Mi. Raise `nginx.ingress.kubernetes.io/proxy-body-size` in the template and redeploy, then confirm the application and any upstream proxy use a matching limit. Very large uploads also need enough memory headroom for request processing.

### The Pod restarts with `OOMKilled`

The tested `256Mi` limit covers startup, registration, document upload, and search with about `120Mi` in use. Large PDFs, many concurrent uploads, or optional AI extraction can raise memory use. Move to the next memory tier and keep the 2 CPU limit during indexing-heavy workloads.

### Getting Help

- [Papra documentation](https://docs.papra.app)
- [Papra GitHub issues](https://github.com/papra-hq/papra/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Papra is released under the [AGPL-3.0 License](https://github.com/papra-hq/papra/blob/main/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Papra project. This Sealos template is distributed under the templates repository license.
