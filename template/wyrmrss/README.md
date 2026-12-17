# Deploy and Host WyrmRSS on Sealos

WyrmRSS is a self-hosted RSS reader and aggregator for web, mobile, and desktop, with feed discovery, folders, filters, Read Later, archive, webhooks, multiple accounts, and a managed PostgreSQL 16 database. This Sealos template runs WyrmRSS `0.43.1` as separate server and web UI Deployments backed by one KubeBlocks PostgreSQL replica and generated HTTPS access.

![WyrmRSS website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/wyrmrss/website-screenshot.webp)

## About Hosting WyrmRSS

The template creates a server Deployment, a web UI Deployment, a `pg-init` Job, a KubeBlocks PostgreSQL `16.4.0` Cluster with a `1Gi` database claim, database RBAC, two ClusterIP Services, a TLS Ingress, and a Sealos App entry. The web UI runs nginx on port `3000`, serves the React single-page application, and proxies `/api` requests—including the optional `/api/fever` endpoint—to the server Service on port `3001`. The Rust server runs migrations at startup, polls feeds with an in-process worker, serves the REST and Fever APIs, and stores accounts, sessions, feeds, posts, folders, preferences, webhooks, and host credentials in PostgreSQL.

Authentication uses username and password with HTTP-only sessions. A fresh deployment has no default account or fixed password: the UI shows **Set up the owner account**, and the first owner requires a one-time setup token printed in the server log. The server validates that token once, creates the administrator, and disables further setup. User registration is closed by default; the administrator can open sign-up, manage users, and promote other administrators in Settings. The template sets `WYRM_PUBLIC_URL` to the generated HTTPS origin and uses the `Asia/Shanghai` timezone.

WyrmRSS supports feed discovery from a site or feed URL, three display modes (River, Feed Only, and Radar), per-feed filters, OPML import and export, full-text search with `pg_trgm`, Read Later, archive, keyboard shortcuts, webhooks, optional RSSHub, optional Fever API, and optional OpenID Connect sign-in. This template leaves RSSHub, Fever, and OpenID Connect unconfigured by default; they can be enabled through Settings or environment variables after deployment.

## Common Use Cases

- **Personal RSS reading hub**: Follow blogs, news sites, release notes, and YouTube or HLS video feeds with folders, Read Later, archive, and keyboard-driven reading.
- **Team or community newsroom**: Host multiple accounts on one instance, assign administrators, and control whether users can self-register.
- **Research and monitoring workflows**: Combine folders, display modes, per-feed include/exclude filters, full-text search, and webhooks to track topics and route new posts to Slack, Discord, or custom endpoints.
- **Privacy-focused feed aggregation**: Keep subscriptions, reading history, and account data in a self-hosted PostgreSQL database with a generated HTTPS endpoint.
- **Automation and reader-app integration**: Connect Fever-compatible reader apps after enabling Fever, or route sites without native RSS through an RSSHub instance.

## Dependencies for WyrmRSS Hosting

- A Sealos workspace able to schedule two `500m / 128Mi` replicas, one `500m / 512Mi` KubeBlocks PostgreSQL replica, and one short-lived `pg-init` Job.
- One `1Gi` ReadWriteOnce PostgreSQL volume on the `openebs-backup` StorageClass.
- A public HTTPS hostname for the generated TLS Ingress and secure session cookies. Sealos supplies the hostname and wildcard certificate.
- A modern browser for first-run owner setup, feed management, and reading.
- Outbound HTTPS access from the server Pod to configured feed URLs, icons, and webhook or RSSHub endpoints. Private and loopback addresses are blocked by default.
- Optional identity-provider credentials and callback access for OpenID Connect, and an optional reachable RSSHub deployment.

### Deployment Dependencies

- [WyrmRSS official website](https://wyrmrss.com/) - Product overview and documentation.
- [WyrmRSS GitHub repository](https://github.com/wyrmrss/WyrmRSS) - Source code, releases, and issue tracker.
- [WyrmRSS v0.43.1 README](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/README.md) - Features, stack, and installation links.
- [WyrmRSS Docker guide](https://wyrmrss.com/getting-started/docker/) - Official PostgreSQL, server, and UI Compose setup.
- [WyrmRSS Docker Compose file](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/templates/docker-compose.yaml) - Official server, UI, and PostgreSQL configuration.
- [WyrmRSS Kubernetes manifest](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/templates/kubernetes.yaml) - Official server and UI Deployment topology.
- [WyrmRSS first-run setup guide](https://wyrmrss.com/getting-started/setup/) - Owner creation and setup token behavior.
- [WyrmRSS accounts documentation](https://wyrmrss.com/configuration/accounts/) - Registration, roles, password changes, and account management.
- [WyrmRSS server configuration](https://wyrmrss.com/configuration/server/) - Environment variables and OIDC settings.
- [WyrmRSS GitHub issues](https://github.com/wyrmrss/WyrmRSS/issues) - Upstream bugs and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/wyrmrss`)**: Defines the title, website, repository, localized descriptions, README links, icon, screenshot, generated `app_name`, and generated `app_host`. The template declares no user inputs.
- **Server Deployment (`${{ defaults.app_name }}-server`)**: Runs one replica of `ghcr.io/wyrmrss/wyrm-server:0.43.1`, with `revisionHistoryLimit: 1`, fixed single-replica Launchpad annotations, and one `wait-for-postgresql` init container.
- **Server container (`${{ defaults.app_name }}-server`)**: Runs as non-root UID/GID `1000`, listens on `3001/tcp`, runs Diesel migrations at startup, starts the feed worker, and serves the REST and optional Fever APIs.
- **Database waiter (`wait-for-postgresql`)**: Runs `postgres:16.4-alpine` as UID/GID `70` and waits until the `wyrm` database and `pg_trgm` extension are available before starting the server.
- **Web UI Deployment (`${{ defaults.app_name }}-ui`)**: Runs one replica of `ghcr.io/wyrmrss/wyrm-ui:0.43.1`, with `revisionHistoryLimit: 1`, fixed single-replica Launchpad annotations, and one container.
- **Web UI container (`${{ defaults.app_name }}-ui`)**: Runs as non-root UID/GID/fsGroup `101`, listens on `3000/tcp`, serves the React SPA and static assets, and proxies API traffic to the internal server Service.
- **PostgreSQL RBAC (`${{ defaults.app_name }}-pg`)**: Creates a ServiceAccount, namespace-scoped Role, and RoleBinding for the KubeBlocks PostgreSQL components.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Runs PostgreSQL `16.4.0` with one replica, `terminationPolicy: Delete`, a `1Gi` ReadWriteOnce claim on `openebs-backup`, and a generated connection Secret named `${{ defaults.app_name }}-pg-conn-credential`.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: Runs one `postgres:16.4-alpine` Pod, waits for PostgreSQL readiness, creates the `wyrm` database idempotently, and enables the `pg_trgm` extension. The Job uses `backoffLimit: 6` and `ttlSecondsAfterFinished: 600`.
- **Server Service (`${{ defaults.app_name }}-server`)**: A ClusterIP Service publishes port `3001/tcp` and forwards to the server container's named `http` port for internal UI proxy traffic.
- **Web UI Service (`${{ defaults.app_name }}-ui`)**: A ClusterIP Service publishes port `80/tcp` and forwards to the UI container's named `http` port.
- **Root Ingress (`${{ defaults.app_name }}-ui`)**: Publishes `https://<app-host>.<Sealos domain>` to the UI Service with managed TLS, HTTPS redirect, a `32m` body limit, 64k request and proxy buffers, 300-second read and send timeouts, and 30-day caching for common scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: A rendered deployment contains two Deployments, two Pods, one `pg-init` Job and its Pod, one KubeBlocks Cluster and its PostgreSQL Pod, one PVC, two application Services plus provider-created database Services, one Ingress, one App entry, database RBAC, and provider-created Secrets and ConfigMaps. The template creates no Redis, message broker, or object-storage bucket.

**Configuration:**

- **Images and ports**: Server `ghcr.io/wyrmrss/wyrm-server:0.43.1@sha256:e5d6f153ba9efbdd58590403f4f5e488647469cb56c7f3bd50e6fb884782b00a` on `3001/tcp`; UI `ghcr.io/wyrmrss/wyrm-ui:0.43.1@sha256:dfa44e82863b7a37888ae6a113ee2802b74a3b5229ad96e5b2a53e0f96bade17` on `3000/tcp`. Both use `imagePullPolicy: IfNotPresent`.
- **Public routing**: The public HTTPS origin reaches the UI Service on port `80`, which forwards to nginx on port `3000`. `WYRM_BACKEND_URL=http://${{ defaults.app_name }}-server:3001` keeps browser API calls same-origin while nginx proxies them to the private server Service.
- **Public origin**: `WYRM_PUBLIC_URL` is `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with no path, query, fragment, or embedded credentials. The server refuses to start when this origin is missing or invalid, and uses it for CSRF origin validation and OIDC redirect URLs.
- **Database wiring**: `WYRM_DATABASE_CONNECTION=postgres://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/wyrm?sslmode=disable` is composed from the KubeBlocks connection Secret. `WYRM_DATABASE_POOL_SIZE=30`. The server runs bundled migrations at startup, while `pg-init` creates `wyrm` and `pg_trgm` idempotently.
- **Runtime variables**: `WYRM_PORT=3001`, `WYRM_WEB_PORT=3000`, and `TZ=Asia/Shanghai` on the server and UI workloads. No registry, SMTP, OIDC, or RSSHub credentials are required for the default deployment.
- **Health probes**: The server uses TCP probes on port `3001`: startup every 5 seconds with threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`. The UI uses HTTP `GET /` on port `3000`: startup every 5 seconds with threshold `36`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Runtime identity**: Both Deployments set `runAsNonRoot: true`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, and drop all Linux capabilities. The server uses UID/GID/fsGroup `1000`; the nginx UI uses UID/GID/fsGroup `101` with `fsGroupChangePolicy: OnRootMismatch`. Init and Job containers use the Alpine `postgres` UID/GID `70`.
- **Database compatibility**: The template initializes a `wyrm` database and `pg_trgm` extension before the server starts, and the server verifies migrations on every cold start. The KubeBlocks `16.4.0` database replaces the PostgreSQL `18` container used in the upstream Compose example and was validated with all schema migrations and feed operations.
- **First-boot behavior**: When no owner exists, the server logs `No owner account yet. Open Wyrm and enter this setup token: <token>` and the UI shows **Set up the owner account**. The one-time token is generated at server startup and is replaced if the server restarts before setup. After successful setup, the owner account is created, the session is signed in, and subsequent setup attempts return HTTP `409`.
- **Account rules**: Usernames are normalized to 3-32 lowercase ASCII letters, digits, or underscores. Passwords must contain 8-128 characters and are hashed with Argon2id. The first account is an administrator. Registration is closed by default (`registration_mode: closed`), and sign-up can be opened later in Settings → Instance.
- **Session and API security**: The session cookie is HTTP-only, `SameSite=Lax`, and `Secure`; authenticated non-GET API calls require the `x-wyrm-csrf: 1` header. Unauthenticated API requests return HTTP `401`, missing API routes return HTTP `404`, and missing static assets return the SPA HTML shell with HTTP `200`.
- **Persistence layout**: All durable state lives in the KubeBlocks PostgreSQL `1Gi` claim: users, sessions, instance settings, feeds, folders, posts, archive entries, bookmarks, webhooks, host credentials, and per-user preferences. Neither application Deployment mounts a persistent volume.
- **Ingress behavior**: TLS redirect is enabled. Request bodies up to `32m` pass through the Ingress, with 64k header and proxy buffers, 300-second proxy read and send timeouts, and static asset caching for 30 days.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| WyrmRSS server | 50m | 500m | 12Mi | 128Mi | None |
| WyrmRSS web UI | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | Shared database Secret |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | Shared database Secret |
| KubeBlocks PostgreSQL 16.4 | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-18 completed fresh template deployment, first-owner setup with the logged setup token, folder and feed creation, discovery of 10 Rust Blog posts, authenticated feed listing, manual polling, search, Read Later, archive, logout and re-login, and Pod replacement with preserved account, feed, and post data. The server's final `50m / 12Mi` request and `500m / 128Mi` limit tier peaked at `0.0524` CPU cores and `25.39Mi` in a 60-sample, 60-second stability window with zero throttled CFS periods; fresh owner setup peaked at `0.0673` CPU cores and `33.73Mi` with `1.27%` CFS throttling. The UI at `50m / 12Mi → 500m / 128Mi` peaked at `0.0107` CPU cores and `26.81Mi`, with `0%` throttling during its 60-second window and `1.34%` cumulative startup throttling. Both ran with zero OOM kills and zero restarts, and the `pg-init` Job completed cold at `50m / 12Mi → 500m / 128Mi`. PostgreSQL uses the KubeBlocks `50m / 51Mi → 500m / 512Mi` profile and a `1Gi` claim.

## Why Deploy WyrmRSS on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, database lifecycle, persistent storage, public HTTPS, and operations layer for a self-hosted WyrmRSS instance:

- **One-click deployment**: Create the WyrmRSS server, web UI, PostgreSQL, initialization Job, TLS Ingress, and App entry from one template.
- **Managed Kubernetes foundation**: Let Sealos and KubeBlocks handle Deployments, the database Cluster, Services, Secrets, storage claims, rollouts, and Pod recovery.
- **Public HTTPS by default**: Use the generated hostname and certificate for secure owner setup, login sessions, and browser access.
- **Persistent storage**: Keep accounts, subscriptions, posts, folders, archive entries, and settings in a PostgreSQL claim that survives Pod replacement.
- **Pay-as-you-go resources**: Start from the validated low-load profile of `50m / 12Mi` requests and `500m / 128Mi` limits for both application Deployments, then raise CPU, memory, or PostgreSQL storage as usage grows.
- **Canvas and AI dialog**: Inspect Pods, logs, events, database status, PVCs, and readiness inside the same Sealos workspace.

## Deployment Guide

1. Open the [WyrmRSS template](https://sealos.io/products/app-store/wyrmrss) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template needs no credential inputs and creates the server, UI, PostgreSQL, database RBAC, initialization Job, TLS Ingress, and App entry.
3. A typical deployment completes in 2-3 minutes. Follow the Deployments, Job, KubeBlocks Cluster, Pods, Services, Ingress, and PVC in Canvas.
4. Wait for the PostgreSQL Cluster to report `Running`, `pg-init` to report `Complete`, both application Pods to report `1/1 Running` with zero restarts, and the `1Gi` claim to report `Bound`.
5. Open the server Pod log in Canvas, or run the command below in the workspace namespace, and copy the setup token:

   ```bash
   kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
   ```

6. Open the App card or generated HTTPS address. Enter the setup token, choose a username (3-32 lowercase letters, digits, or underscores), set a password of 8-128 characters, and choose **Create account**.
7. Open Settings → Folders and create a folder, then subscribe to a blog homepage or RSS/Atom URL. Confirm the feed fetches posts and that the feed count matches the expected articles.
8. Open a post, save it to **Read Later**, archive it, search for a title or description, and reload the page to confirm the reading state persists.
9. Sign out from Settings → Account and sign in again with the same username and password.
10. Check `GET https://<app-host>.<Sealos domain>/api/v1/instance`, confirm an unauthenticated `GET /api/v1/feeds` returns HTTP `401`, and inspect server and UI logs for errors.
11. Before relying on the instance for production data, confirm the `1Gi` PostgreSQL claim health and configure a backup routine.

## Login and Initial Setup

The public entry is `https://<app-host>.<Sealos domain>/`. On a fresh database, the UI displays **Set up the owner account**; after an owner exists, it displays **Sign in**. The template ships no default username, email address, or password.

The setup token comes from the running server Pod log. The server prints `No owner account yet. Open Wyrm and enter this setup token: <token>` whenever it starts without an owner, and regenerates the token on each restart until setup completes:

```bash
kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
```

1. Open the generated HTTPS URL and wait for the **Set up the owner account** form.
2. Paste the current setup token from the server log.
3. Choose a username. Usernames are case-insensitive, normalized to lowercase, and must contain 3-32 ASCII letters, digits, or `_`. The form pre-fills `admin`; choose a unique name if needed.
4. Enter a password of 8-128 characters and confirm it. Passwords are processed with Argon2id.
5. Choose **Create account**. The first account becomes the administrator and signs in automatically.
6. Confirm the feed reader opens. Use **Settings → Account → Sign out** to end the session, then sign in again with the same username and password.
7. To create additional readers, open **Settings → Instance**, set **Sign-up** to **Open**, and save. New accounts created through **Sign up** are non-administrators. Administrators can promote, demote, or remove users under **Settings → Users**.

WyrmRSS has no built-in email password recovery. A signed-in user can change the password from **Settings → Account**, which requires the current password and signs out other sessions. If all administrators lose access, restore the PostgreSQL volume from a verified backup or deploy a fresh instance with a new application name; keep a tested backup and secure administrator credentials before storing production data.

## Using WyrmRSS

### Feeds, folders, and OPML

Subscribe by entering either a site homepage or a direct RSS/Atom URL. WyrmRSS discovers the feed, stores its icon, and fetches posts immediately. Each feed has a refresh interval (`ttl`, in minutes; the UI default is `60`), can be assigned to a folder, and supports River, Feed Only, or Radar display modes. The default manual refresh limit is `60` seconds, so repeated refresh clicks inside one minute return HTTP `429`; automatic polling and per-feed TTL still run independently.

Use **Settings → OPML** to import or export subscriptions. Import infers folder names from OPML folders and skips duplicate feed URLs. Use **Settings → Feeds** to review feed health, last fetch time, errors, pause state, and per-feed filters. Filters can include or exclude entries by URL, title, or content.

### Reading, search, Read Later, and archive

Open a post from the River, a feed page, or search results to read it in the built-in reader. Posts can be marked read on open, on scroll, manually, or not automatically, configured under **Settings → General**. Page size and optional deletion of old read or unread posts are also configured there. Read Later and archived posts are never deleted by post-expiry settings.

Use the bookmark action to add a post to **Read Later**, and the archive action to move it to **Archive**. Both views persist the saved posts and remain available across restarts and Pod replacement. Search covers post titles and descriptions. Keyboard shortcuts can be reviewed or rebound under **Settings → Shortcuts**.

### Settings, accounts, webhooks, and integrations

Administrators manage instance-wide polling, HTTP timeouts, retries, user agent, private-address access, registration mode, and sign-in methods under **Settings → Instance**. `allow_private_addresses` is `false` by default, which blocks loopback and private networks for feeds, icons, and webhooks. Enable it only for trusted accounts that need internal feeds.

Admins can manage accounts under **Settings → Users**. Each account has its own feeds, posts, folders, filters, webhooks, settings, shortcuts, and host credentials.

Webhooks can be configured from the webhooks section and attached to feeds for new-post notifications to Discord, Slack, or custom endpoints. Optional RSSHub support can be enabled under **Settings → Integrations** by supplying a reachable RSSHub URL. Optional OpenID Connect sign-in can be enabled by setting `WYRM_OIDC_ISSUER_URL`, `WYRM_OIDC_CLIENT_ID`, and, for confidential clients, `WYRM_OIDC_CLIENT_SECRET`; use `WYRM_OIDC_ALLOWED_SUBJECTS` to restrict access. The template does not set these variables by default.

The optional Fever API is disabled by default. An administrator can enable it under **Settings → Integrations**, and each reader sets a separate Fever password used by Fever-compatible clients at `/api/fever` (with or without a trailing slash).

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/v1/instance
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/v1/feeds
```

`GET /api/v1/instance` is public and returns HTTP `200` with `is_setup` and runtime settings. An unauthenticated `GET /api/v1/feeds` returns HTTP `401`, an authenticated missing API route returns HTTP `404`, and a missing static asset returns the SPA HTML shell with HTTP `200`. The server log records feed polling and errors without exposing account passwords.

## Data Persistence and Backup

All durable application state is stored in the `1Gi` ReadWriteOnce PostgreSQL claim mounted inside the KubeBlocks PostgreSQL Pod. Accounts, password hashes, sessions, instance settings, feeds, folders, posts, archive entries, bookmarks, webhooks, host credentials, and user preferences are kept in the `wyrm` database. The server and UI containers are stateless and mount no persistent volumes.

Replacing either application Pod, rolling both Deployments, or upgrading the image with the same application name preserves the database Cluster, its PVC, and all reading data. Creating a new application name creates a fresh PostgreSQL Cluster and an empty instance. The upstream Compose example uses PostgreSQL 18, while this template uses the KubeBlocks PostgreSQL 16.4 provider; migrations and feed operations were validated against that version.

Back up the database with a consistent method such as `pg_dump` or a storage snapshot, and keep the database connection Secret with the backup metadata. Monitor PostgreSQL disk usage in Canvas, especially for many feeds, long article retention, or large attachment links. Post expiry settings under **Settings → General** can reduce unread or read post growth, while Read Later and archived posts remain retained until removed.

## Scaling

The template fixes both Deployments to one replica through `spec.replicas: 1` and matching Launchpad minimum and maximum annotations. The official Compose and Kubernetes manifests also run one server and one UI replica. Scaling the server horizontally would duplicate the in-process feed worker and scheduled tasks unless the architecture introduces shared worker coordination; keep the validated single-replica baseline. The UI is stateless, but the template keeps it at one replica to match the official topology.

Scale vertically through the Deployment resource cards. The validated personal low-load profile uses `50m` CPU and `12Mi` memory requests with `500m` CPU and `128Mi` memory limits for both server and UI. When many accounts or large feed refreshes increase server load, raise one CPU or memory tier at a time and verify first-owner setup or login, feed polling, manual refresh, search, archive, OOM events, CFS throttling, and a 60-second stability window. Raise PostgreSQL CPU and memory through the KubeBlocks Cluster when database activity grows.

The PostgreSQL claim starts at `1Gi`. Monitor database usage in Canvas and expand the claim through its StorageClass before posts, indexes, folders, or session data fill the volume. Back up the database before a storage expansion or image upgrade.

## Troubleshooting

### The setup form rejects the token or shows Setup again after a restart

The setup token is generated each time the server starts while no owner exists, so a token copied before a Pod restart is stale. Read the current token from the running server Pod log:

```bash
kubectl logs -n <namespace> <server-pod> -c <app-name>-server | grep "setup token"
```

Confirm the username uses 3-32 lowercase ASCII letters, digits, or `_`, and the password contains 8-128 characters. After an owner is created, the setup endpoint returns HTTP `409` and displays **Sign in** instead.

### Login works through curl but the browser returns `csrf check failed` or loses the session

WyrmRSS validates mutation requests against `WYRM_PUBLIC_URL` and marks the session cookie `Secure`. Open the exact generated `https://<app-host>.<Sealos domain>` URL, confirm TLS is valid, and verify the server Deployment's `WYRM_PUBLIC_URL` matches that origin with no path, port mismatch, or trailing subpath. If you change the application hostname, update `WYRM_PUBLIC_URL` and restart the server. API clients that send POST, PATCH, or DELETE requests must include `x-wyrm-csrf: 1` and retain the session cookie.

### Manual refresh returns HTTP 429 or no new posts appear

The default manual refresh limit is 60 seconds per user, while automatic polling runs every 900 seconds and each feed has its own TTL in minutes. Repeated refresh clicks within one minute return HTTP `429`; wait for the cooldown or let the worker poll automatically. For a failing feed, open **Settings → Feeds** to inspect its last error, check that the feed URL is reachable from the cluster, and verify outbound DNS and HTTPS access. If the feed is on a private or local address, leave `allow_private_addresses` disabled until you trust the accounts and then enable it under **Settings → Instance**.

### The server Pod stays unready or the UI returns `502 Bad Gateway`

Inspect the `pg-init` Job, PostgreSQL Cluster, PVC, database Secret, and both application logs:

```bash
kubectl get cluster,pod,pvc,job -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <pg-init-pod> --tail=200
kubectl logs -n <namespace> <server-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <server-pod> -c <app-name>-server --tail=300
kubectl logs -n <namespace> <ui-pod> -c <app-name>-ui --tail=200
```

If `pg-init` fails, verify the KubeBlocks PostgreSQL Cluster is `Running`, the `1Gi` claim is `Bound`, and the `${{ defaults.app_name }}-pg-conn-credential` Secret exists. If `wait-for-postgresql` times out, check for a missing `wyrm` database or `pg_trgm` extension. If the server reaches Ready but the UI shows `502`, verify the server Service name and port match `WYRM_BACKEND_URL=http://<app-name>-server:3001`.

### The UI restarts with an nginx permission error

The official `wyrm-ui` image uses the nginx user with UID/GID `101`. The template sets `runAsUser`, `runAsGroup`, and `fsGroup` to `101` so `/etc/nginx/conf.d` and `/etc/nginx/templates` are writable. If you customize the UI Deployment, keep UID/GID `101` or use a matching writable config or `emptyDir` mount; running the image as UID `1000` prevents nginx from writing its generated configuration and listening on port `3000`.

### The Pod is OOMKilled, restarts, or becomes slow under load

Inspect restarts, termination reasons, and cgroup metrics:

```bash
kubectl describe pod -n <namespace> <pod>
kubectl exec -n <namespace> <pod> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <pod> -- cat /sys/fs/cgroup/cpu.stat
```

The validated low-load minimum uses `500m` CPU and `128Mi` memory limits with `50m` CPU and `12Mi` memory requests for server and UI. Raise the limit one ladder tier at a time, restart the rollout, and repeat setup or login, feed poll, search, archive, OOM inspection, and a 60-second stability sample. Large feed refreshes or many concurrent accounts may require more server memory or CPU; large post histories may require expanding the PostgreSQL claim.

### Password recovery or account lockout

WyrmRSS does not send password-reset emails. A signed-in user can change the password from **Settings → Account** after entering the current password; all other sessions are signed out. If an administrator cannot sign in, restore the PostgreSQL database from a verified backup or deploy a fresh instance with a new application name. Keep at least one administrator account accessible and test backups before relying on the deployment.

### Getting Help

- [WyrmRSS README](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/README.md)
- [WyrmRSS first-run setup](https://wyrmrss.com/getting-started/setup/)
- [WyrmRSS server configuration](https://wyrmrss.com/configuration/server/)
- [WyrmRSS GitHub issues](https://github.com/wyrmrss/WyrmRSS/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

WyrmRSS is licensed under the [GNU Affero General Public License v3.0](https://github.com/wyrmrss/WyrmRSS/blob/v0.43.1/LICENSE). This Sealos template is distributed under the templates repository license.
