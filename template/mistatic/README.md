# Deploy and Host MiStatic on Sealos

MiStatic is a minimal self-hosted static site management platform built with PocketBase, SvelteKit, and Go. This Sealos template runs the pinned `v2.0.0` image as a single-replica StatefulSet with two `1Gi` persistent volumes, a public HTTPS Ingress, and required first-boot PocketBase superuser inputs.

![MiStatic repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mistatic/website-screenshot.webp)

## About Hosting MiStatic

The template provisions one hardened single-replica MiStatic StatefulSet, one main container, two `1Gi` ReadWriteOnce volumes on `openebs-backup`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The Alpine-based container embeds the Go binary, PocketBase, and the static SvelteKit dashboard, listens on port `8090`, and stores PocketBase data at `/pb/pb_data` and extracted static sites at `/sites`. The deployment requires no external database, cache, queue, or object storage service.

The required `superuser_email` and `superuser_password` inputs seed the first PocketBase `_superusers` record during the initial migration. MiStatic's dashboard uses a separate PocketBase `users` collection where every account has the required role `Admin` or `Reader`. First-boot setup therefore creates a PocketBase superuser from the deployment inputs, then creates the first `Admin` application user in the PocketBase Admin UI at `/_/`, and finally signs in to MiStatic at `/login` with that application account.

Live Sealos validation on 2026-12-19 verified PocketBase superuser login, `Admin` and `Reader` account creation, MiStatic login, site creation, zip and multi-file deployment, immutable activation and rollback, file manifest inspection, zip download with matching content, SPA fallback, missing-page `404`, request-log capture, private-site SSO redirect and return, and Pod replacement with users, sites, deployments, and files preserved. The final `50m / 12Mi` request and `500m / 128Mi` limit profile reached Ready in about 15 seconds and recorded a `13.88Mi` memory peak with zero OOM kills, zero restarts, and zero CFS throttling periods during the measured window.

## Common Use Cases

- **Demo and preview hosting**: Publish HTML, CSS, JavaScript, assets, and complete site bundles without building or maintaining a separate NGINX or Caddy configuration for every project.
- **AI-generated and proof-of-concept sites**: Drop a generated `index.html` or zip archive into a persistent site and share a stable HTTPS path while iterating on new versions.
- **Private client portals and documentation**: Protect a site behind the built-in SSO flow and distribute read-only `Reader` accounts to collaborators, clients, or reviewers.
- **Immutable releases and instant rollback**: Keep every uploaded deployment as an immutable revision, compare manifests, download prior archives, and reactivate a known-good release in the dashboard.
- **Small multi-site estates**: Manage multiple static properties from one PocketBase-backed dashboard, optionally enabling per-site request logs for traffic verification and troubleshooting.

## Dependencies for MiStatic Hosting

- A Sealos workspace that can schedule one single-replica StatefulSet with validated requests of `50m` CPU and `12Mi` memory and limits of `500m` CPU and `128Mi` memory.
- Two `1Gi` ReadWriteOnce volumes on `openebs-backup`: one mounted at `/pb/pb_data` for PocketBase databases, settings, authentication records, and artifact archives, and one mounted at `/sites` for extracted deployment files.
- Required deployment inputs `superuser_email` (a valid email address) and `superuser_password` (at least 8 characters) that seed the initial PocketBase superuser on the first migration.
- A public HTTPS hostname with managed TLS. The packaged Ingress accepts request bodies up to `32m`, configures 64k headers and proxy buffers, uses HTTP/1.1 proxying with 300-second read and send timeouts, and caches JavaScript, CSS, GIF, JPEG, and PNG assets for 30 days.
- A modern browser with JavaScript support. MiStatic's dashboard is a static SvelteKit application that calls PocketBase REST endpoints over `/api/`.
- Operator-managed backups of both `/pb/pb_data` and `/sites`. The SQLite database, deployment metadata, archived artifacts, and extracted site files form one restore unit.
- A real SMTP service in a customized deployment when PocketBase password-reset or verification emails are required. The template sets loopback placeholder SMTP values so the upstream settings migration validates, and those placeholder values provide no mail delivery.

### Deployment Dependencies

- [MiStatic GitHub repository](https://github.com/VictorioBerra/mistatic) - Source code, issue tracker, release history, and project overview.
- [MiStatic v2.0.0 release](https://github.com/VictorioBerra/mistatic/releases/tag/v2.0.0) - Release matching the pinned container image.
- [Official Docker deployment guide](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/README.md#docker-deployment) - Docker CLI, Compose, `APP_DOMAIN`, optional `ROOT_DOMAIN`, and volume guidance for `v2.0.0`.
- [Official Dockerfile](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/Dockerfile) - Multi-stage Node.js, Go, and Alpine image build definition.
- [MiStatic Docker Hub image](https://hub.docker.com/r/torydocker12784/mistatic) - Published image referenced by this template.
- [PocketBase documentation](https://pocketbase.io/docs/) - Collections, API rules, authentication, settings, and filesystem behavior used by MiStatic.
- [MiStatic GitHub issues](https://github.com/VictorioBerra/mistatic/issues) - Upstream bug reports and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/mistatic`)**: Declares the `MiStatic` title, GitHub repository and project URL, bilingual descriptions, SVG icon, website screenshot, README links, `tool` and `dev-ops` categories, generated `app_name` and `app_host` defaults, and required `superuser_email` and `superuser_password` inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one fixed replica with `revisionHistoryLimit: 1`, `serviceName` matching the generated name, and Launchpad minimum and maximum replica annotations fixed at `1`. The Pod disables ServiceAccount token mounting, sets `terminationGracePeriodSeconds: 30`, uses `RuntimeDefault` seccomp, runs as UID/GID `65532:65532` with `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch`, drops all Linux capabilities, and disallows privilege escalation.
- **MiStatic main container (`${{ defaults.app_name }}`)**: Runs `docker.io/torydocker12784/mistatic:2.0.0@sha256:4615bad96187a2a0b7d9990df8d7f3a0da16b8bc68496e8620233ecc9a87c52c` with `imagePullPolicy: IfNotPresent`. The Go binary embeds PocketBase and the compiled SvelteKit 3 dashboard, serves the admin UI and static sites on named port `http` at `8090/tcp`, and applies migrations from the bundled `pb_migrations` directory on first startup.
- **PocketBase data volume (`vn-pbvn-pbvn-data`)**: A `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce on `openebs-backup`, mounts at `/pb/pb_data`, and creates PVC `vn-pbvn-pbvn-data-<app_name>-0` at runtime. It stores PocketBase SQLite databases, settings, superusers, application users, sites, deployments, custom domains, request logs, and uploaded deployment artifact archives.
- **Sites volume (`vn-sites`)**: A second `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce on `openebs-backup`, mounts at `/sites`, and creates PVC `vn-sites-<app_name>-0`. Each deployment extracts its immutable static files into `/sites/<site-id>/<deployment-id>/`, and the router serves files from that directory tree.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` on named port `http` and forwards traffic to the container's `8090/tcp` listener, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, a `32m` request body limit, 64k header and proxy buffers, HTTP/1.1 backend proxying, 300-second read and send timeouts, and a 30-day cache rule for common static asset extensions.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `MiStatic` opens the generated public HTTPS address from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one StatefulSet with one main container, two `1Gi` ReadWriteOnce PVCs, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no init containers, sidecars, Jobs, ConfigMaps, Secrets, external databases, caches, or object storage buckets.

**Configuration:**

- **Image and listener**: `docker.io/torydocker12784/mistatic:2.0.0@sha256:4615bad96187a2a0b7d9990df8d7f3a0da16b8bc68496e8620233ecc9a87c52c` with `imagePullPolicy: IfNotPresent`. The entrypoint runs `/app/mistatic serve --http=0.0.0.0:8090 --dir=/pb/pb_data`, binding container port `8090`; the Service maps port `80` to named port `http`.
- **Public host and routing variables**: `APP_DOMAIN` receives `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, and `SSO_DASHBOARD_URL` receives `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. The Ingress host and App URL use the same generated host. Defaults create `mistatic-${{ random(8) }}` for both the application name and host label.
- **Build-time UI hosts**: The published image compiles `PUBLIC_APP_DOMAIN=app.mistatic.local` and `PUBLIC_ROOT_DOMAIN=mistatic.local`. The header's **Admin UI** link and the dashboard's default **Visit Site** link therefore display local development hostnames. Use the public paths `https://<app_host>.<Sealos domain>/_/` for PocketBase and `https://<app_host>.<Sealos domain>/site/<subdomain>/` for static sites.
- **Bootstrap superuser**: Required inputs `superuser_email` and `superuser_password` map to `POCKETBASE_SUPERUSER_EMAIL` and `POCKETBASE_SUPERUSER_PASSWORD`. On the initial database migration, the bundled settings migration creates a `_superusers` record with that email and password. Later input changes do not overwrite the stored superuser.
- **Application roles**: The `users` PocketBase auth collection requires `role` with values `Admin` or `Reader`. `Admin` accounts can sign in at `/login`, manage sites, upload deployments, inspect logs, and access private sites. `Reader` accounts can authenticate only through the private-site SSO redirect flow and receive read-only site access.
- **PocketBase metadata and SMTP**: The template sets `POCKETBASE_META_APP_NAME=MiStatic`, `POCKETBASE_META_SENDER_NAME=MiStatic`, `POCKETBASE_META_SENDER_EMAIL=noreply@<app_host>.<Sealos domain>`, and `POCKETBASE_META_APP_URL=https://<app_host>.<Sealos domain>`. PocketBase `0.43.3` stores the URL under `meta.appURL`, while the upstream migration writes `meta.appUrl`, so the Admin UI settings may continue to display `http://localhost:8090`; MiStatic routing uses `APP_DOMAIN` and `SSO_DASHBOARD_URL`. `POCKETBASE_SMTP_HOST=127.0.0.1`, `POCKETBASE_SMTP_PORT=25`, and `POCKETBASE_SMTP_TLS=false` satisfy the unconditional SMTP settings validation with a loopback placeholder that sends no mail.
- **Timezone and rate limits**: `TZ=UTC` sets the container timezone. PocketBase rate limiting remains enabled because `POCKETBASE_RATE_LIMITS_ENABLED` is unset. The migration also sets `trustedProxy.headers` to `["CF-Connecting-IP"]`.
- **Health probes**: Startup calls `GET /api/health` every `5` seconds with a `3`-second timeout and failure threshold `30`; readiness calls the same path every `10` seconds with a `3`-second timeout and threshold `3`; liveness calls it every `20` seconds with a `5`-second timeout and threshold `3`. A healthy response is HTTP `200` with `{"message":"API is healthy.","code":200,"data":{}}`.
- **Runtime security and permissions**: The Pod runs non-root as UID/GID `65532:65532` with `fsGroup: 65532`, `RuntimeDefault` seccomp, no privilege escalation, all capabilities dropped, and ServiceAccount token automounting disabled. `fsGroupChangePolicy: OnRootMismatch` makes both mounted volumes writable by the application process.
- **Ingress behavior**: The root Ingress enables TLS redirection, accepts bodies up to `32m`, sets `client_header_buffer_size 64k` and `large_client_header_buffers 4 128k`, uses 64k proxy buffers, and sets 300-second read and send timeouts. Static JavaScript, CSS, GIF, JPEG, and PNG responses receive a 30-day public cache policy.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| MiStatic main container | 50m | 500m | 12Mi | 128Mi | Two `1Gi` ReadWriteOnce volumes on `openebs-backup` at `/pb/pb_data` and `/sites` |

Live tuning on 2026-12-19 deployed the final `50m / 12Mi` request and `500m / 128Mi` limit profile and sampled the Pod for 81 seconds across 48 status observations and 44 valid cgroup metric observations. Cold startup reached Ready in about 15 seconds. During startup, CPU peaked at `67.57m`; after Ready, CPU peaked at `31.01m` and averaged `18.79m`. Memory peaked at `14,553,088` bytes (`13.88Mi`). The measured window recorded `135` CFS periods with `0` throttled periods (`0%`), zero OOM kills, zero restarts, zero readiness flapping, and Pod logs containing only the expected missing `.env` notice followed by the server listening on port `8090`.

## Why Deploy MiStatic on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, combining compute, storage, networking, and operations for self-hosted static site publishing:

- **One-click deployment**: Create the StatefulSet, both persistent volumes, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect the StatefulSet, Pod, PVCs, logs, events, Service, and Ingress in Canvas while keeping MiStatic isolated in one non-root Pod.
- **Persistent storage**: Keep PocketBase records, deployment artifacts, and extracted static site files on dedicated volumes that survive Pod replacement.
- **Automatic public HTTPS**: Receive a managed TLS hostname, HTTPS redirect, 32 MiB upload allowance, and long-lived proxy timeouts without operating a separate web server or certificate stack.
- **Pay-as-you-go sizing**: Start from the measured `50m / 12Mi` requests and validated `500m / 128Mi` limits, then adjust CPU, memory, or storage as site count and deployment archives grow.
- **Canvas, AI dialog, and resource cards**: Review resource pressure, inspect logs, and tune CPU, memory, or storage interactively from the Sealos desktop.
- **Open-source foundation**: Run the MIT-licensed MiStatic `v2.0.0` image with PocketBase storage under your own backup and retention policy.

## Deployment Guide

1. Open the [MiStatic template](https://sealos.io/products/app-store/mistatic) and click **Deploy Now**.
2. Enter `superuser_email` using a valid email address and `superuser_password` using at least 8 characters. Confirm the generated application name and public host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes once the image is available. Open Canvas and inspect the MiStatic StatefulSet, Pod, two PVCs, Service, Ingress, and App entry.
4. Wait for the Pod to report `1/1 Running` with zero restarts and for both `vn-pbvn-pbvn-data-<app-name>-0` and `vn-sites-<app-name>-0` to report `Bound`. Confirm `/api/health` returns HTTP `200`.
5. Open `https://<app-host>.<Sealos domain>/_/` and sign in with the `superuser_email` and `superuser_password` from step 2. In the `users` collection, create the first application account with a valid email, a password, and `role` set to `Admin`.
6. Open `https://<app-host>.<Sealos domain>/login` and sign in with that `Admin` application account. Create a site with a name and subdomain, then upload an `index.html`, a folder, or a zip archive.
7. Open `https://<app-host>.<Sealos domain>/site/<subdomain>/` and confirm the deployed content loads. Activate an older deployment to test rollback, open the deployment manifest view, download a deployment zip, and verify the archive contents.
8. Optionally create a second `users` record with `role` set to `Reader`, enable private mode on a site, and open its `/site/<subdomain>/` URL to confirm the SSO redirect, login, and return flow.
9. Replace the Pod and confirm users, sites, deployment history, and static files remain available. Before production use, remove QA records and configure backups for both PVCs.

## Login and First-Boot Setup

The public entry points are `https://<app-host>.<Sealos domain>/_/` for PocketBase administration and `https://<app-host>.<Sealos domain>/login` for the MiStatic dashboard. There are no preset application accounts or default credentials.

1. On the first startup, PocketBase runs its bundled migrations. The migration creates the initial `_superusers` record from `superuser_email` and `superuser_password`, creates the collections and indexes, installs app roles, and prepares settings.
2. Open `https://<app-host>.<Sealos domain>/_/` and sign in with the deployment superuser credentials. Use this direct URL because the dashboard's built-in **Admin UI** link points to the image's compiled local host.
3. Open the `users` collection and create an application account with an email, a password, and `role: Admin`. This account is separate from `_superusers` and is required to access the MiStatic dashboard.
4. Open `https://<app-host>.<Sealos domain>/login` and sign in with the `Admin` account. Successful sign-in opens the site list at `/`.
5. For read-only access to private sites, create a `users` record with `role: Reader`. `Reader` accounts cannot sign in from `/login` directly; open a private site URL at `/site/<subdomain>/`, follow the redirect to `/sso` and the login form, sign in, and the callback sets the `mistatic_auth` cookie and returns to the requested site path.
6. MiStatic has no public sign-up route and no built-in self-service password-reset flow. A PocketBase superuser can reset any account password from the `users` collection at `/_/`; an `Admin` account can do the same through PocketBase collection APIs or the Admin UI. Configure real SMTP in PocketBase settings only if email-based PocketBase flows are required.
7. The `superuser_email` and `superuser_password` inputs seed the first migration only. Changing deployment inputs after the database exists leaves the stored superuser unchanged; manage passwords in PocketBase at `/_/`.
8. The `mistatic_auth` cookie used for private-site SSO is `HttpOnly`, `Secure` behind HTTPS, and `SameSite=None`. Always use the generated HTTPS hostname. PocketBase rate limits remain enabled for authentication endpoints.

## Using MiStatic

### Sites and Dashboard

After signing in at `/login`, the dashboard lists every site with its subdomain, public or private mode, active deployment, and management controls. Click **New Site** to set a site name, a lowercase subdomain of at least two characters, the initial privacy mode, SPA fallback, and request logging. Subdomains are normalized to lowercase letters, digits, and hyphens, and conflicts with existing sites or custom domains are rejected.

Open **Manage** on a site to edit its public/private state, SPA fallback flag, request logging flag, deployment list, and custom-domain records. Use `https://<app-host>.<Sealos domain>/site/<subdomain>/` as the shared public URL. The server's `ROOT_DOMAIN` setting uses the upstream `mistatic.local` default in this template, so the dashboard's `<subdomain>.mistatic.local` link is a local-development artifact; the `/site/<subdomain>/` path is the validated route through the Sealos hostname.

### Deployments and Rollbacks

Upload a single `index.html`, multiple files with optional relative paths, a folder selection, or one `.zip` archive. The deployment endpoint saves each revision as an immutable record, extracts files into `/sites/<site-id>/<deployment-id>/`, stores an artifact zip under PocketBase storage, and marks the site's `active_deployment`. Previous deployments remain available for activation, manifest inspection, and zip download.

- **Activate and roll back**: Select **Activate** on any prior deployment to make it the live version without re-uploading files.
- **Inspect manifest**: Open a deployment to list every extracted path, directory marker, and file size from `/api/mistatic/deploy/<site-id>/<deployment-id>/files`.
- **Download archive**: Use **Download Zip** to stream the stored artifact from `/api/mistatic/deploy/<site-id>/<deployment-id>/download`.
- **Delete deployment**: Removing a deployment clears its `/sites` directory through a record hook; activating a known-good revision first avoids broken links.
- **Upload ceiling**: The container's deployment artifact field accepts up to 500 MB, while the packaged Ingress sets `proxy-body-size: 32m`. The effective public upload limit is 32 MiB unless a customized deployment raises the Ingress limit.

### Public and Private Sites

Sites default to public serving. With SPA fallback enabled, requests for missing files return the site's index document (`index.html` by default), which supports client-side routers. With SPA fallback disabled, missing paths return HTTP `404`.

Private sites require a valid `mistatic_auth` cookie, verified as a `users` account with role `Admin` or `Reader`. An anonymous request to a private `/site/<subdomain>/...` path redirects to `/sso`, authenticates at `/login`, posts the session token to `/xapi/sso-callback`, sets the SSO cookie, and returns to the originally requested path.

### Request Logs and Health

Enable **Enable request logging** on a site to persist per-request records in the `request_logs` collection. Each entry records the HTTP method, request path, duration in milliseconds, user agent, and client IP resolved from `CF-Connecting-IP`, the first `X-Forwarded-For` entry, `X-Real-IP`, or the remote address. Disable the flag when logging is unnecessary to avoid extra database writes.

The application health endpoint is public and returns HTTP `200`:

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

Expected response:

```json
{"message":"API is healthy.","code":200,"data":{}}
```

The deployment endpoints under `/api/mistatic/deploy/...` require an authenticated `Admin` application account and verify site ownership. PocketBase collection endpoints remain available under `/api/collections/...` for browser clients and administration.

## Storage and Persistence

MiStatic stores persistent state across two independent `1Gi` ReadWriteOnce volumes on `openebs-backup`:

- **PocketBase data (`vn-pbvn-pbvn-data`, `/pb/pb_data`)**: Stores PocketBase SQLite databases, settings, `_superusers`, application `users`, `sites`, `deployments`, `custom_domains`, `request_logs`, and uploaded deployment artifact archives.
- **Extracted sites (`vn-sites`, `/sites`)**: Stores the immutable deployment directory trees served by the static router. Deleting a site or deployment removes the matching `/sites/<site-id>/...` directory, while prior active revisions remain on disk until deleted.

Both claims use `ReadWriteOnce` access and remain bound across Pod deletion and recreation by the StatefulSet. The Pod writes as UID/GID `65532` with `fsGroup: 65532`, and both directories are created with matching volume semantics. Recreating the StatefulSet with the same application name reuses the StatefulSet's volume templates; renaming the application starts with fresh empty volumes.

Back up both volumes from a consistent point in time. Restoring only `/pb/pb_data` loses extracted static files, and restoring only `/sites` loses database metadata and users. Deleting either PVC permanently removes that part of the application state. Monitor PVC usage and clean old deployments when `1Gi` fills; if the StorageClass supports expansion, enlarge the claim, otherwise stop writes and migrate to a larger volume.

## Scaling

The template fixes the StatefulSet to one replica through `spec.replicas: 1`, matching `serviceName`, and Launchpad minimum and maximum replica annotations set to `1`. MiStatic uses embedded SQLite and two ReadWriteOnce volumes, and the router serves extracted files from local disk. Horizontal scaling to multiple Pods would require shared SQLite-compatible database storage, ReadWriteMany or shared static files, and session coordination. Deploy additional isolated MiStatic instances with distinct `app_name` and `app_host` values when more capacity or separated site portfolios are needed. The template includes no HorizontalPodAutoscaler.

For vertical tuning, use Canvas resource cards or adjust the StatefulSet with `kubectl set resources statefulset/<app-name>`. Start from the validated `50m` CPU / `12Mi` memory requests and `500m` CPU / `128Mi` memory limits. Increase one resource at a time, then re-run site login, deployment upload, rollback, private-site SSO, zip download, Pod replacement, log inspection, OOM/restart checks, and at least a 60-second stability sample. Resource changes are applied by the StatefulSet controller and restart the Pod.

Storage grows with site history, retained deployment archives, and request logs. Delete unused deployments or sites, or expand each `1Gi` PVC independently when the StorageClass supports volume expansion. Archive exports and database backups before removing historical data.

## Troubleshooting

### Pod stays Pending or PVCs do not bind

Confirm the cluster has at least `2Gi` available storage on `openebs-backup` and that the workspace quota allows two `1Gi` claims. Check the StatefulSet, Pod events, and both PVCs:

```bash
kubectl -n <namespace> get statefulset,pod,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
```

An unbound `vn-pbvn-pbvn-data-<app-name>-0` or `vn-sites-<app-name>-0` keeps the Pod from starting. Resolve the storage class or quota issue, then wait for the StatefulSet to recreate the Pod.

### First login fails or `/_/` opens a local host

Use the direct public path `https://<app-host>.<Sealos domain>/_/` for PocketBase and sign in with `superuser_email` and `superuser_password`. The dashboard's **Admin UI** link uses the image's compile-time `app.mistatic.local` host and does not reach the Sealos deployment. If the superuser login fails, check the deployment inputs from the original install because later changes do not update the existing `_superusers` record. A superuser or `Admin` can create or reset `users` records in `/_/`.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

The log line `No .env file found (expected in prod)` is expected because the container uses environment variables. Confirm the log also contains `Server started at http://0.0.0.0:8090`.

### MiStatic dashboard returns to `/login` or reports invalid credentials

The MiStatic dashboard authenticates against the `users` collection, with a separate email and password from `_superusers`. Confirm a `users` record exists, its `role` is exactly `Admin` or `Reader`, and the password meets PocketBase's minimum requirements. `Reader` accounts only authenticate through a private-site `/sso` redirect. Clear stale browser storage for the host and sign in again at `/login`.

### Public site returns `404` or the default site link fails

Verify the site has an active deployment and open the validated path `https://<app-host>.<Sealos domain>/site/<subdomain>/`. The dashboard's default `Visit Site` link uses the compiled `mistatic.local` root domain, so select the `/site/<subdomain>/` link shown beside it. Confirm the deployment status is `success` and the desired revision is active.

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> exec <app-name>-0 -- sh -lc 'find /sites -maxdepth 3 -type f | head -30'
```

If a single-page application returns `404` on client-side routes, enable `spa_fallback` on the site. If files are missing after a Pod replacement, confirm `vn-sites-<app-name>-0` is still `Bound` and was not recreated under a different application name.

### Deployment upload returns `413` or fails extraction

The Ingress limits request bodies to `32m`. Reduce the zip or file set below that limit, or increase `nginx.ingress.kubernetes.io/proxy-body-size` in a customized deployment. Confirm the upload is a valid zip or file set without path traversal entries, and confirm both PVCs still have free space. Check Pod logs for `Failed to` messages.

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200 | grep -i -E 'deploy|upload|zip|artifact|error'
```

### Private-site SSO loops or a Reader cannot sign in

Open the private site URL directly at `/site/<subdomain>/` rather than `/login`. The redirect carries the original return path through `/sso` and `/login`, and `Reader` accounts require that redirect parameter. Confirm `APP_DOMAIN` and `SSO_DASHBOARD_URL` match the public HTTPS host and that `mistatic_auth` is stored as a secure cookie over HTTPS.

### Email delivery or PocketBase settings look incomplete

The template sets a loopback SMTP placeholder (`127.0.0.1:25`, TLS disabled) to satisfy the upstream settings migration. No mail server runs inside the Pod, so password-reset and verification emails cannot be delivered with those values. Configure real SMTP credentials in PocketBase `/_/` or in a customized deployment. Separately, PocketBase `0.43.3` may display `http://localhost:8090` for `meta.appURL` because the upstream migration writes `meta.appUrl`; MiStatic routing uses `APP_DOMAIN` and `SSO_DASHBOARD_URL` and remains unaffected.

### Pod restarts or SQLite writes fail

Keep `replicas: 1` and `serviceName` equal to the StatefulSet name. Confirm both PVCs are `Bound`, the Pod uses UID/GID `65532` and `fsGroup: 65532`, and no second workload writes to the same volumes. Inspect Pod state, previous logs, and volume events.

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --previous
```

### Getting Help

- [MiStatic Docker deployment guide](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/README.md#docker-deployment)
- [PocketBase documentation](https://pocketbase.io/docs/)
- [MiStatic GitHub issues](https://github.com/VictorioBerra/mistatic/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

MiStatic is released under the [MIT License](https://github.com/VictorioBerra/mistatic/blob/v2.0.0/LICENSE), copyright (c) 2026 Victorio Berra. The upstream repository and GitHub metadata both report `MIT`. This Sealos template follows the `labring-actions/templates` repository license.
