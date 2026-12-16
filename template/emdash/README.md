# Deploy and Host EmDash on Sealos

EmDash is an open-source, full-stack TypeScript CMS built on Astro. It combines a visual content admin, drafts, revisions, scheduled publishing, media management, menus, taxonomies, REST APIs, and an MCP server for agent workflows. This Sealos template runs the EmDash 1.8.0 Node.js server with SQLite persistence, Passkey administration, a public HTTPS endpoint, and a choice between local media storage and a private Sealos ObjectStorageBucket.

![EmDash website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/emdash/website-screenshot.webp)

## About Hosting EmDash

The template deploys one StatefulSet with one application container. EmDash listens on port `4321`, serves the public Astro site at `/`, and exposes the administration workspace at `/_emdash/admin`. SQLite stores accounts, sessions, content, revisions, menus, settings, and scheduling metadata in `/app/data`.

The default deployment uses `enable_s3_storage=false` and keeps uploaded media in a second 1Gi volume mounted at `/app/uploads`. Setting `enable_s3_storage=true` replaces that media volume with one private `ObjectStorageBucket`. EmDash then stores media in the bucket while serving downloads through its application media route.

The first administrator completes a three-step setup at `/_emdash/admin/setup`: site details, account details, and Passkey creation. The template has no preseeded administrator, password, or fixed credential. Passkey authentication requires HTTPS, which Sealos provides for the generated public hostname.

## Common Use Cases

- **Personal publication**: Run a blog or documentation site with a visual editor, scheduled publishing, revisions, previews, and a public Astro frontend.
- **Small editorial team**: Give writers and editors a shared CMS with roles, bylines, taxonomies, menus, redirects, and media reuse.
- **Agent-assisted content operations**: Connect an MCP-capable client to draft, search, edit, and schedule content through EmDash's built-in MCP server.
- **Private media archive**: Select the Sealos object-storage branch to keep uploaded media outside the application Pod while retaining authenticated admin access.
- **Content migration**: Import WordPress exports and reproduce pages, posts, media, categories, and tags inside a self-hosted deployment.

## Dependencies for EmDash Hosting

- A Sealos workspace able to schedule one application replica with `1` CPU and `128Mi` memory limits.
- One 1Gi persistent claim for SQLite data. Local storage mode adds a second 1Gi claim for uploaded media; object-storage mode uses a private `ObjectStorageBucket`.
- A browser with Passkey support on a public HTTPS hostname.
- Outbound HTTPS access when remote images, external content sources, or optional integrations are used in published content.
- The template includes SQLite and media storage. No external database, Redis cache, message broker, search cluster, or sidecar is required.

### Deployment Dependencies

- [EmDash official website](https://emdashcms.com/) - Product overview, playground, and feature documentation.
- [EmDash documentation](https://docs.emdashcms.com/) - Configuration, database adapters, authentication, storage, APIs, and deployment guides.
- [EmDash GitHub repository](https://github.com/emdash-cms/emdash) - Source code, releases, issues, and product roadmap.
- [EmDash Node.js deployment guide](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/docs/src/content/docs/deployment/nodejs.mdx) - Official standalone Node.js runtime, proxy, Passkey, and storage guidance.
- [EmDash Dockerfile](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/Dockerfile) - Official Node.js image build used as the runtime baseline.
- [EmDash Compose file](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/compose.yaml) - Official single-service topology and persistent data/uploads volumes.
- [EmDash issues](https://github.com/emdash-cms/emdash/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/emdash`)**: Defines the localized title, official URL, repository, bilingual descriptions and README links, icon, screenshot, generated `app_name`, `app_host`, and `emdash_encryption_key`, plus the `enable_s3_storage` boolean input.
- **EmDash StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, `serviceName` matching the application Service, and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting and applies `RuntimeDefault` seccomp.
- **EmDash container (`${{ defaults.app_name }}`)**: Runs the pinned Sealos EmDash image on named port `http` at `4321/tcp`. It serves the public Astro site, setup wizard, admin SPA, content and media APIs, and RSS feed.
- **SQLite data volume (`vn-appvn-data`)**: A 1Gi ReadWriteOnce claim on `openebs-backup`, annotated with `path: /app/data` and mounted at `/app/data`. It stores `data.db`, WAL files, accounts, sessions, site content, revisions, menus, and settings.
- **Local uploads volume (`vn-appvn-uploads`)**: Created only when `enable_s3_storage=false`; a 1Gi ReadWriteOnce claim mounted at `/app/uploads` as the EmDash local media directory.
- **Private object storage (`${{ defaults.app_name }}`)**: When `enable_s3_storage=true`, one `ObjectStorageBucket` stores media objects privately. The container reads the endpoint, bucket, access key, and secret key from Sealos-generated object-storage Secrets.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as `http` and forwards to container port `4321/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes the generated HTTPS hostname with TLS, HTTP-to-HTTPS redirect, 32Mi request bodies, 64k request and proxy buffers, 300-second proxy timeouts, and 30-day caching for common script, style, and image assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS root URL from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered template contains one StatefulSet, one Service, one Ingress, one App entry, and one SQLite volume. Local mode adds the uploads volume; S3 mode adds one private bucket. The template creates no init container, Job, sidecar, external database, Redis, or message broker.

**Configuration:**

- **Image and port**: `ghcr.io/yangchuansheng/emdash@sha256:d83c279f2ad59e4da0cbd0482b7e36962de476a593e2529debd65842cb495d5d`, built from EmDash `1.8.0` source at commit `7dc0c9564fdb82a6184ac43e889091f3cfb14b96` with the Sealos storage adapter, and pinned with `imagePullPolicy: IfNotPresent`.
- **Runtime**: `HOST=0.0.0.0`, `PORT=4321`, `NODE_ENV=production`, and `TZ=Asia/Shanghai`.
- **Public origin and encryption**: `EMDASH_SITE_URL=https://<app-host>.<Sealos domain>` supplies the HTTPS origin used for Passkey registration and absolute URLs. `EMDASH_ENCRYPTION_KEY` is generated from a durable template default and must remain stable for the deployment lifetime.
- **Storage selection**: `enable_s3_storage` defaults to `false`. The false branch sets `EMDASH_STORAGE_BACKEND=local` and mounts `/app/uploads`. The true branch sets `EMDASH_STORAGE_BACKEND=s3`, region `us-east-1`, and wires the private bucket, external endpoint, access key, and secret key from the Sealos object-storage Secrets.
- **S3 upload behavior**: The Sealos image disables browser direct-to-bucket signed uploads because the private bucket does not expose the browser CORS contract EmDash expects. EmDash uses its authenticated server-side upload route, and the application writes the authenticated object to the private bucket. Admin media URLs use `/_emdash/api/media/file/<object-key>`.
- **Persistence paths**: SQLite always uses `/app/data`. Local media uses `/app/uploads`. S3 media objects live in the private bucket. The SQLite claim exists in both storage modes.
- **Health probes**: Startup, readiness, and liveness call `GET /` on port `4321`. Startup runs every 5 seconds with a 5-second timeout and failure threshold `60`; readiness runs every 10 seconds with threshold `6`; liveness runs every 30 seconds with threshold `3`.
- **Security context**: The Pod uses `RuntimeDefault` seccomp, disables privilege escalation, drops all Linux capabilities, and does not mount a ServiceAccount token. The official `node:22-slim` runtime uses its default container user.
- **First-boot behavior**: The SQLite database is created and migrated automatically. EmDash seeds the selected starter content during the setup wizard. The first visitor creates the administrator and Passkey at `/_emdash/admin/setup`; later visits sign in at `/_emdash/admin/login`.
- **Ingress limits**: The public Ingress accepts request bodies up to 32Mi and uses 300-second read and send timeouts for editor and media operations.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| EmDash application | 100m | 1 | 12Mi | 128Mi | Local: two 1Gi claims; S3: one 1Gi claim plus a private bucket |

Live Sealos validation on 2026-12-17 exercised both storage branches with the final pinned image. A `500m` CPU candidate recorded `29/165` throttled CFS periods (`17.6%`), so the final profile uses the lower passing `1` CPU tier. In a 75-second S3 run that included Pod replacement, the application recorded `7/130` throttled periods (`5.38%`), a steady-state peak of `0.0895` CPU cores, `67.4MiB` peak memory, zero OOM kills, zero restarts, and continuous readiness. The lowest available `128Mi` memory tier passed setup, login, content publishing, media upload, and replacement of both local and S3 Pods.

## Why Deploy EmDash on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, storage, HTTPS, and operations layer EmDash needs from one workspace:

- **One-click deployment**: Create the StatefulSet, persistent storage, Service, TLS Ingress, and App entry from one template.
- **Managed HTTPS for Passkeys**: Use a generated certificate and hostname so WebAuthn Passkeys work without maintaining a separate reverse proxy.
- **Persistent content and media**: Keep SQLite and local uploads on persistent claims, or move media to a private Sealos object bucket.
- **Kubernetes operations**: Inspect Pod state, logs, events, resource use, and persistent volumes from Canvas.
- **Pay-as-you-go resources**: Start at the tested `1` CPU / `128Mi` profile and raise resources one ladder step at a time.
- **AI dialog and Canvas**: Review deployment health and receive operational guidance in the same Sealos workspace.

## Deployment Guide

1. Open the [EmDash template](https://sealos.io/products/app-store/emdash) and click **Deploy Now**.
2. Keep the generated application name and host. Leave `enable_s3_storage` disabled for a self-contained deployment with two local 1Gi volumes, or enable it to create a private Sealos ObjectStorageBucket for media.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas to follow the StatefulSet, Pod, PVCs, optional bucket, Service, Ingress, and App entry.
4. Wait for the EmDash Pod to report `1/1 Running` with zero restarts and for every expected PVC to report `Bound`.
5. Open the Pod log and confirm the `@astrojs/node` server starts on port `4321`. A Node.js `ExperimentalWarning` about SQLite is expected on Node.js 22.
6. Open the App card or the generated HTTPS URL and select the admin entry. A fresh deployment redirects to `/_emdash/admin/setup`.
7. Complete the setup wizard, create the first administrator and Passkey, then create or publish a test post and upload a test image.
8. Delete the Pod and confirm that the administrator can sign in again, published content remains available, and media downloads with the same bytes after the replacement.
9. Remove temporary content and delete unused deployments after validation. Review the bucket and PVCs in Canvas before deleting a production instance.

## Login and Initial Setup

The public website is `https://<app-host>.<Sealos domain>/`. The administration entry is `https://<app-host>.<Sealos domain>/_emdash/admin`, and a fresh deployment opens `/_emdash/admin/setup`.

No administrator account or password is included. The first visitor becomes the site administrator through the setup wizard:

1. Set the site title and subtitle, and choose starter content, an empty site, or an existing EmDash import.
2. Enter the administrator's email address and display name.
3. Select **Create Passkey**. The browser or device asks for its built-in authenticator, security key, fingerprint, face, PIN, or device password.
4. EmDash stores the public credential and signs the new administrator in. Select **Open Dashboard** to enter `/_emdash/admin`.

Later sign-ins use `/_emdash/admin/login` and the same Passkey. The administrator can manage additional users, credentials, and roles from the admin workspace. EmDash derives the Passkey relying party from `EMDASH_SITE_URL`; keep the generated HTTPS hostname stable while using an existing credential. Register a new Passkey after changing the hostname.

The login page also displays an email-link option. The shipped template configures Passkey authentication and does not include an outbound mail provider, so use the Passkey flow for administration. Custom deployments that need email links must configure a supported mail delivery integration and test its callback URL.

## Using EmDash

After sign-in, **Posts** and **Pages** provide the rich-text editor, draft and published versions, preview, revisions, scheduling, SEO fields, bylines, categories, and tags. The validated publishing flow created `Sealos EmDash S3 Persistence`, published it, and loaded `https://<host>/posts/sealos-emdash-s3-persistence` without authentication.

**Media** uploads images, video, and documents and reports the file URL, dimensions, format, and usage. The live S3 validation uploaded a 68-byte PNG through the admin UI, downloaded it through `/_emdash/api/media/file/<object-key>`, and matched the SHA-256 digest before and after two Pod replacements.

The admin also exposes menus, redirects, widgets, reusable sections, comments, content types, byline schemas, users, plugins, WordPress import, and site settings. The public Astro site renders published content at `/`, collection routes, page routes, and `/rss.xml`.

EmDash includes an MCP server for agent workflows and exports equivalent operations through its REST API and CLI. Use a dedicated account or role for automation, review each tool's permissions, and restrict access to the admin hostname when the site contains private editorial work.

## Media Storage Modes

### Local storage

`enable_s3_storage=false` is the default. EmDash writes uploads to `/app/uploads` on the `vn-appvn-uploads` claim and stores media metadata in SQLite at `/app/data`. The application serves media through `/_emdash/api/media/file/<object-key>`.

Live validation uploaded a PNG, confirmed the same SHA-256 file in `/app/uploads`, downloaded it through the public application route with HTTP 200, replaced the Pod, and downloaded the same 68 bytes again. The local branch creates two 1Gi claims: one for SQLite and one for media.

### Sealos object storage

`enable_s3_storage=true` creates one private `ObjectStorageBucket` and removes the local uploads claim. EmDash writes objects to the bucket through the API server. The media proxy route reads the object and returns it to an authorized browser or public visitor according to the media record's access policy.

The private bucket intentionally rejects unsigned raw object requests. In validation, the application proxy returned HTTP 200 with the uploaded 68-byte PNG and matching SHA-256, while the direct object URL returned HTTP 403 `AccessDenied` before and after Pod replacement. Keep the bucket private and use EmDash's media URLs for delivery.

Changing `enable_s3_storage` on an existing deployment does not migrate media. Export or copy existing files, deploy the new storage mode, verify the new bucket or claim, and update media records before retiring the old instance.

## Data Persistence and Backup

SQLite data is stored in `/app/data/data.db` with its WAL and shared-memory files on the 1Gi `vn-appvn-data` claim. Accounts, Passkey records, sessions, entries, revisions, settings, media metadata, menus, and redirects survive Pod replacement. Sessions can expire after a replacement or encryption-key change; the administrator can sign in again with the registered Passkey.

The template keeps `EMDASH_ENCRYPTION_KEY` in the generated template value. Preserve that value when recreating the deployment because encrypted database fields and authentication state depend on it. For a backup, stop writes, copy `/app/data`, and download the local `/app/uploads` volume or export the private bucket with an S3-compatible tool such as `rclone`.

StatefulSet claims can remain after deleting an Instance or App. Review PVCs and the ObjectStorageBucket in Canvas before assuming cleanup is complete. Restore a local deployment by placing the database and uploads into fresh claims with matching permissions. Restore an S3 deployment by placing the database in `/app/data` and the bucket objects under their original keys.

## Scaling

This template runs one EmDash replica because the shipped configuration uses SQLite and a ReadWriteOnce database claim. The Launchpad minimum and maximum replica annotations are fixed to `1`, so horizontal replicas that share one SQLite volume are outside the supported topology.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses `100m` CPU / `12Mi` memory requests and `1` CPU / `128Mi` memory limits. Raise one Sealos ladder step at a time, perform a fresh rollout, and repeat Passkey login, content publish, media upload/download, Pod replacement, log review, OOM checks, and a 60-second stability window. Add CPU first for concurrent editors or media-heavy traffic and memory for large imports or plugin workloads.

For horizontal web replicas, follow EmDash's official PostgreSQL or libSQL deployment guidance, select the S3 media branch, configure a shared database and session strategy, and test co-editing and scheduling. That topology requires a custom database and multiple-container configuration beyond this template.

SQLite and the uploads claim each start at 1Gi. Monitor storage growth in Canvas and expand supported claims before they fill. In S3 mode, grow the local claims for SQLite and monitor bucket usage and the Sealos object-storage quota for media retention.

## Troubleshooting

### Passkey setup does not open or fails

Passkeys require the HTTPS hostname in `EMDASH_SITE_URL`, or `localhost` during local development. Confirm that the browser is on the generated `https://` URL and that cookies and WebAuthn are allowed for the site. A Passkey registered for an old hostname cannot authenticate on a new hostname. Keep the host stable or register a new Passkey after changing it.

Check the Pod log and browser console:

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
```

### S3 media upload fails in the admin

The Sealos image routes S3 media through EmDash's server-side upload API because private Sealos buckets do not provide the browser CORS response required by direct uploads. Confirm that `enable_s3_storage=true`, the `ObjectStorageBucket` exists, and both `object-storage-key` and `object-storage-key-<service-account>-<app-name>` are readable.

Inspect the bucket and application state:

```bash
kubectl get objectstoragebucket,secret,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=300
```

A fresh request to the raw `objectstorageapi` object URL should return HTTP 403. Use `/_emdash/api/media/file/<object-key>` to retrieve media through EmDash. After changing storage mode, redeploy and migrate old files because media migration is manual.

### A local upload disappears after recreation

Confirm that the deployment used `enable_s3_storage=false`, the `vn-appvn-uploads` claim is `Bound`, and `/app/uploads` contains the object file. A StatefulSet recreated with a different app name gets new generated claim names and starts with an empty database and uploads directory.

```bash
kubectl get pvc,pod -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -- sh -c 'find /app/uploads -type f -exec sha256sum {} \;'
```

Restore from a backup with the same `EMDASH_ENCRYPTION_KEY` and app identity. Never point two running replicas at the same ReadWriteOnce SQLite claim.

### The Pod becomes Ready but setup reports a server error

Inspect the startup log, PVC binding, and public-origin environment:

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --tail=300
kubectl get pvc -n <namespace> | grep <app-name>
```

`EMDASH_SITE_URL` must be a valid HTTPS origin matching the Ingress hostname. A missing or invalid value can prevent Passkey setup or produce incorrect absolute links. Confirm `/app/data` is writable, the SQLite WAL files can be created, and the Pod has no OOM termination.

### The Pod is OOMKilled or the editor is slow

The final low-load profile uses `1` CPU and `128Mi` memory. The lower `500m` CPU tier exceeded the CFS throttling threshold during validation. Importing large content, installing plugins, or serving several concurrent editors can require a higher tier.

Inspect live usage and restart reasons:

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl top pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/memory.events
```

Raise one CPU or memory ladder step, create a fresh rollout, and repeat the full media, publishing, login, and 60-second stability checks.

### Uploads return HTTP 413

The Ingress allows request bodies up to 32Mi. Reduce or split the file, or raise `nginx.ingress.kubernetes.io/proxy-body-size` for your deployment. Confirm that the browser and any upstream proxy use the same limit.

### Email-link sign-in is unavailable

The shipped template validates Passkey administration and does not configure SMTP or another outbound mail provider. Use the registered Passkey. For email-link sign-in, add and test the mail integration required by your EmDash runtime, configure the exact public callback origin, and verify deliverability before relying on it for account recovery.

### The public site works while the admin redirects to login

The public Astro routes and `/_emdash/admin` use separate session checks. After a Pod replacement, cookie expiry, or changed host, open `/_emdash/admin/login` and authenticate with the registered Passkey. If the credential is lost and no secondary administrator exists, create a new site or restore the database and recover the original hostname; the template does not contain a password reset backdoor.

### Getting Help

- [EmDash documentation](https://docs.emdashcms.com/)
- [EmDash Node.js deployment guide](https://docs.emdashcms.com/deployment/nodejs/)
- [EmDash GitHub issues](https://github.com/emdash-cms/emdash/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

EmDash is released under the [MIT License](https://github.com/emdash-cms/emdash/blob/7dc0c9564fdb82a6184ac43e889091f3cfb14b96/LICENSE). This Sealos template is distributed under the templates repository license.
