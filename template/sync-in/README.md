# Deploy and Host Sync-in on Sealos

Sync-in is a self-hosted file storage, synchronization, sharing, and collaboration platform for teams that want direct control of their data. This Sealos template runs the official Sync-in 2.7.0 server with MariaDB 11.4.7, persistent storage for files and database data, a public HTTPS endpoint, a seeded administrator account, and a measured resource profile.

![Sync-in official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/sync-in/website-screenshot.webp)

## About Hosting Sync-in

Sync-in combines a modern web file manager, personal and shared spaces, role-based permissions, public links, comments, activity tracking, WebDAV, desktop clients, file locking, and full-text content search. The web interface handles drag-and-drop uploads, previews, galleries, sorting, filtering, document creation, and multilingual access from a desktop or mobile browser.

This template creates two StatefulSets, two ClusterIP Services, two 1Gi ReadWriteOnce volumes, a ConfigMap-backed application configuration, one root HTTPS Ingress, and a Sealos App entry. The Sync-in workload stores managed files under `/app/data`; the MariaDB workload stores accounts, spaces, permissions, file metadata, shares, comments, search indexes, and application state under `/var/lib/mysql`.

The application uses a single Node.js worker with MySQL-backed cache and cluster WebSocket handling. The template creates the initial administrator from the required `admin_login` and `admin_password` inputs on first startup. Later Pod replacements reuse the persisted account and file data. The built-in text and Markdown document options remain available; external office, draw.io, OCR, mail delivery, and desktop-release hosting are configured separately when an installation needs those integrations.

## Common Use Cases

- **Private team storage**: provide personal and shared spaces for files, documents, photos, and project material.
- **Controlled external sharing**: publish expiring, password-protected links without exposing the complete workspace.
- **File synchronization**: connect the Sync-in desktop client or WebDAV-capable tools to a self-hosted endpoint.
- **Department collaboration**: separate teams with spaces, groups, guests, managers, nested shares, comments, and file locking.
- **Document discovery**: index common office and text formats for full-text search across authorized files.
- **Sovereign data hosting**: keep files readable on a managed volume while account and permission data stay in the namespace.

## Dependencies for Sync-in Hosting

The template supplies the Sync-in server, MariaDB 11.4.7, application configuration, administrator bootstrap, file and database volumes, Services, HTTPS Ingress, App entry, health probes, and tested CPU and memory requests and limits. You provide a Sealos namespace with capacity for two Pods, up to `2.5` CPU, about `1Gi` memory in declared limits, and `2Gi` persistent storage.

Core file management, authentication, sharing, WebDAV, desktop synchronization, and full-text indexing work inside the template. Optional office editors require additional Collabora Online, OnlyOffice, Euro-Office, or draw.io services; this template leaves those editor adapters disabled. OCR is disabled to keep the deployment compact. SMTP is unconfigured until an operator supplies a mail server. Desktop and CLI clients can connect through the public URL, while desktop release packages are distributed from the upstream project rather than this server.

### Deployment Dependencies

- [Sync-in official website](https://sync-in.com/) - Product overview, hosting options, demos, and enterprise information
- [Sync-in documentation](https://sync-in.com/docs) - Setup, administration, permissions, editors, WebDAV, clients, and operations guides
- [Official Docker setup guide](https://sync-in.com/docs/setup-guide/docker) - Environment file, administrator bootstrap, volumes, and Docker Compose reference
- [Official NPM setup guide](https://sync-in.com/docs/setup-guide/npm) - Node.js installation path and runtime prerequisites
- [Sync-in server repository](https://github.com/Sync-in/server) - Source code, releases, issues, discussions, and contributor documentation
- [Sync-in 2.7.0 release](https://github.com/Sync-in/server/releases/tag/v2.7.0) - Upstream release used by this template
- [Official Docker Compose topology](https://github.com/Sync-in/server/blob/v2.7.0/docker/docker-compose.yaml) - Sync-in, MariaDB, ports, environment variables, health dependency, and named volumes
- [Official environment reference](https://github.com/Sync-in/server/blob/v2.7.0/docker/environment.yaml) - Server, database, authentication, public URL, editor, and file settings
- [Published Sync-in container](https://hub.docker.com/r/syncin/server) - Official server image tags and image documentation
- [Sync-in desktop and CLI repository](https://github.com/Sync-in/desktop) - Windows, macOS, Linux, and command-line client source
- [Sync-in GitHub issues](https://github.com/Sync-in/server/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Sync-in StatefulSet**: one application replica with one ReadWriteOnce volume mounted at `/app/data`.
- **Sync-in server container**: runs the official `syncin/server:2.7.0` image on port `8080`, serves the Angular web interface and API, handles WebSocket traffic, and writes managed files to `/app/data`.
- **Application ConfigMap**: stores the mounted `/app/environment/environment.yaml` file with the public URL, MariaDB connection, cache, WebSocket, authentication, transfer, indexing, and trash settings.
- **MariaDB StatefulSet**: one MariaDB 11.4.7 container with one ReadWriteOnce volume mounted at `/var/lib/mysql`.
- **MariaDB configuration**: enables the event scheduler and InnoDB full-text cache, raises the packet limit to `1G`, selects `utf8mb4` with `utf8mb4_uca1400_ai_ci`, and ignores a storage-root `lost+found` directory.
- **Database credentials ConfigMap**: supplies the generated `MARIADB_ROOT_PASSWORD` to the MariaDB container without placing it directly in the StatefulSet manifest.
- **Sync-in Service**: a ClusterIP Service maps port `80` to the named `http` container port `8080`.
- **MariaDB Service**: a ClusterIP Service exposes port `3306` to the Sync-in Pod through the internal DNS name `<app-name>-mariadb`.
- **Two persistent volumes**: one 1Gi claim for managed files and one 1Gi claim for MariaDB data.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k buffers, 300-second read and send timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public URL from Sealos Desktop and Launchpad.
- **Runtime security**: both Pods disable service-account token mounting; the Sync-in Pod uses `fsGroup: 8888` with `fsGroupChangePolicy: OnRootMismatch`, and the entrypoint uses `PUID=8888` and `PGID=8888`.

**Configuration:**

- **Sync-in image**: `syncin/server:2.7.0@sha256:54135938375d302ca4edfd6e31aec5f30192357c7912835b73853b9b9adbc565`
- **MariaDB image**: `mariadb:11.4.7@sha256:39596f079862334be04f4231664862e55d4febe54309cc62f750f2297de85b06`
- **Database topology**: a native MariaDB 11 StatefulSet supplies the collation and stored-program support required by Sync-in 2.7.0. The KubeBlocks definitions available in this Sealos release provide MySQL 8 and MariaDB 10.6, so the template follows the existing `erpnext` pattern and packages MariaDB 11 directly.
- **Database settings**: database `sync_in`, user `root` over the namespace-internal MariaDB Service, `utf8mb4_uca1400_ai_ci`, `--event-scheduler=ON`, `--innodb_ft_cache_size=16000000`, and `--max-allowed-packet=1G`.
- **Generated secrets**: `mariadb_root_password`, `auth_encryption_key`, `access_token_secret`, and `refresh_token_secret` each default to a 64-character lowercase hexadecimal value.
- **Administrator inputs**: `admin_login` and `admin_password` are required. Use a password of at least four characters; a longer unique password is recommended.
- **First-boot administrator**: `INIT_ADMIN=true` creates the initial administrator only when the login and email are absent. The generated email is `<admin_login>@sync-in.com`; the test login `admin` produced `admin@sync-in.com`.
- **Public URL**: `SYNCIN_SERVER_PUBLICURL`, the mounted environment file, the Ingress, and the App entry all use `https://<app_host>.<Sealos domain>`.
- **Runtime mode**: one Node.js worker, `trustProxy: true`, `restartOnFailure: true`, MySQL cache with a 60-second TTL, and the cluster WebSocket adapter.
- **Authentication**: local MySQL accounts are enabled, TOTP support is enabled with issuer `Sync-in`, cookies use `SameSite=Strict`, access tokens last 15 minutes by default, and refresh tokens last four hours by default.
- **Encryption key behavior**: keep `auth_encryption_key` stable after users enroll in TOTP; changing it makes encrypted MFA secrets unreadable.
- **File storage**: managed files use `/app/data`; the directory is persisted by the `vn-appvn-data` claim.
- **Transfer limits**: the application accepts logical file sizes up to `5GB` and sets a `30MB` client chunk threshold. The Ingress accepts individual requests up to `32m`, so browsers and bundled clients use resumable chunks below the edge limit.
- **Full-text search**: content indexing is enabled; OCR is disabled, and office-document extraction uses the formats supported by the application.
- **Trash retention**: automatic user and space trash cleanup is disabled. Operators decide when to empty trash and monitor volume growth.
- **Sample documents**: the new-document dialog offers OpenDocument, Microsoft, and draw.io groups alongside text and Markdown.
- **Document editors**: Collabora Online, OnlyOffice, Euro-Office, and draw.io adapters are disabled in the template because their companion services are outside the packaged topology.
- **Mail**: SMTP is unconfigured. Add the upstream `mail.host`, port, sender, and authentication settings before relying on email notifications or email-based recovery.
- **Desktop releases**: the template does not mount `/app/static/releases`; install desktop and CLI clients from the upstream project and point them at the public URL.
- **Ports**: Sync-in container `8080/tcp` and MariaDB container `3306/tcp`; only Sync-in is published through the Ingress and App entry.
- **Persistence**: two 1Gi ReadWriteOnce claims, one for `/app/data` and one for `/var/lib/mysql`.
- **Health checks**: Sync-in startup, readiness, and liveness probes call `GET /healthz/ready` on the `http` port. MariaDB probes run `mariadb-admin ping` with the configured root password.
- **Timezone**: no custom `TZ` value is set; both containers use their image defaults.
- **Ingress behavior**: request bodies are limited to `32m`; the edge uses 64k client, header, and proxy buffers plus 300-second upstream timeouts.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sync-in application container | 200m | 2 | 51Mi | 512Mi | 1Gi at `/app/data` |
| MariaDB 11.4.7 container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/var/lib/mysql` |
| `vn-appvn-data` PVC | - | - | - | - | 1Gi |
| `vn-varvn-libvn-mysql` PVC | - | - | - | - | 1Gi |

Live Sealos validation created the administrator, opened the personal space, created the `Sealos QA` folder, uploaded a 38-byte text file and a 20MiB binary file, downloaded both files with matching SHA-256 digests, created a public share, and downloaded the shared file anonymously with a matching digest. A Pod replacement preserved the account, folder, files, and share. In a final 60-second sample, Sync-in used about `0.019` CPU cores and `189Mi` memory with no OOM event or CFS throttling; MariaDB used about `129Mi` and recorded no OOM event. Both containers remained Ready with zero restarts.

## Why Deploy Sync-in on Sealos?

- **One-click file platform**: create the Sync-in server, database, administrator, persistent storage, HTTPS route, and App entry from one template.
- **Persistent user data**: keep files and database state on managed volumes across Pod replacement.
- **Measured resources**: start with a profile validated through login, file upload, download, sharing, and restart persistence.
- **Public HTTPS access**: use the generated Sealos certificate and domain from desktop and mobile browsers.
- **Secure namespace networking**: keep MariaDB on a ClusterIP Service with internal DNS and no public database port.
- **Kubernetes operations**: inspect StatefulSets, Pods, logs, events, Services, Ingress, and PVCs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from workload resource cards and expand each volume independently.
- **Data control**: keep the file tree and database inside the namespace while giving users a familiar collaboration interface.

## Deployment Guide

1. Open the [Sync-in template](https://sealos.io/products/app-store/sync-in) and click **Deploy Now**.
2. Keep the generated application name and public host.
3. Enter the initial administrator login and a strong password of at least four characters.
4. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas to watch both StatefulSets, two PVCs, Services, Ingress, and App entry.
5. Wait until the Sync-in Pod and MariaDB Pod report `1/1 Running`, and both claims report `Bound`.
6. Open `https://<app-host>` and confirm the Sync-in sign-in page appears.
7. Sign in with `admin_login` and `admin_password`, then confirm the browser reaches `/#/spaces/files/personal`.
8. Confirm `https://<app-host>/healthz/ready` returns a successful readiness response.

## Access and First Login

The entry is `https://<app-host>`, and the browser login form posts to `/api/auth/login`. The initial account uses `admin_login` as its login name and `admin_password` as its password. The email is derived as `<admin_login>@sync-in.com`; the validated `admin` account used `admin@sync-in.com`. The first boot creates the account, sets the administrator role, gives it the login-based first name, and uses `Administrator` as the last name.

First login:

1. Open `https://<app-host>`.
2. Enter the exact `admin_login` value in **Login**.
3. Enter the exact `admin_password` value and submit the form.
4. Confirm the workspace opens at `/#/spaces/files/personal`.
5. Create a folder, upload a small file, and download it to confirm the file path and volume permissions.
6. Open the user menu and enable TOTP when an additional authentication factor is required.
7. Open the administration area to create users, groups, or spaces according to the organization model.

TOTP enrollment is optional and available after login. The template keeps MFA encryption material in `auth_encryption_key`; back up that value with the database and keep it unchanged after enrollment. SMTP is unconfigured, so email notifications and email-based recovery require a mail server before use. Until then, an administrator can manage account state from the administration interface.

## Using Sync-in

- **Personal files**: upload, download, rename, move, copy, delete, restore, preview, and organize files in the personal space.
- **Spaces**: create shared workspaces, nested folders, groups, guest access, managers, and granular permissions.
- **Public links**: share a file or folder with optional password protection, expiration, download controls, and access limits.
- **WebDAV**: mount the Sync-in workspace from a compatible file manager or mobile app.
- **Desktop and CLI clients**: connect the upstream client to the public URL for synchronization across operating systems.
- **Search**: search indexed file names and document contents within the files an account can access.
- **Document creation**: create text, Markdown, OpenDocument, Microsoft-format, and draw.io sample files from the web interface.
- **Collaboration controls**: use comments, activity history, notifications, recent updates, and file locking around shared work.
- **Gallery and previews**: browse images and preview supported documents directly in the browser.
- **Administration**: manage users, groups, spaces, permissions, quotas, and application settings from the administrator pages.

The validated deployment stored files under `/app/data/users/<login>/files/` and preserved them through a Pod replacement. The tested public link opened without a Sync-in session and downloaded the shared 38-byte file with a SHA-256 digest identical to the original. Use the built-in share controls for intentional public access and keep sensitive files in spaces with restricted membership.

### Storage and Transfer Behavior

The application accepts logical files up to `5GB` and uses resumable multipart transfers with a `30MB` client chunk threshold. The Ingress permits requests up to `32m`, which leaves room for a chunk and request overhead. Browser uploads, bundled clients, and the tested 20MiB binary transfer follow this path. Large direct WebDAV `PUT` requests need a higher `nginx.ingress.kubernetes.io/proxy-body-size` value, or a client that supports chunked transfer.

Managed files remain under `/app/data`, while metadata, shares, comments, permissions, and search state live in MariaDB. Back up the application volume and the MariaDB data volume as one unit so restored metadata matches the restored files.

### Optional Integrations

- **Office editors**: deploy a compatible Collabora Online, OnlyOffice, or Euro-Office service, then enable the matching adapter and server URL in the mounted environment file.
- **Draw.io**: deploy a draw.io service and enable the adapter when users need hosted diagram editing.
- **SMTP**: add a mail host, port, sender, and credentials before enabling notifications or email-based recovery.
- **OCR**: enable the upstream OCR block and supply the required Tesseract language data if scanned PDF indexing is needed.
- **Desktop release hosting**: add a release asset volume and mount it at `/app/static/releases` when the installation should serve desktop packages.

Changing the mounted `environment.yaml` requires restarting the Sync-in StatefulSet so the server reloads the configuration.

## Scaling

The template runs one Sync-in replica and one MariaDB replica. The application uses one ReadWriteOnce `/app/data` volume and a single Node.js worker, while MariaDB uses its own ReadWriteOnce database volume. This layout provides a tested single-writer deployment with straightforward backup and recovery.

Horizontal Sync-in scaling requires shared file storage, a shared cache, coordinated WebSocket sessions, and an external database path. The current template keeps one writer and one database primary. Expanding to multiple application replicas needs a deliberate topology change, such as ReadWriteMany or object-backed primary storage, Redis-backed cache and WebSocket state, and a separately managed database service.

Vertical scaling is available from each StatefulSet resource card. The validated profile uses `200m` CPU and `51Mi` memory requests for Sync-in, with a `2` CPU and `512Mi` memory limit. Raise memory before running content indexing over large office documents or many concurrent previews. Raise CPU before many simultaneous transfers or browser sessions. The MariaDB profile uses `50m` CPU and `51Mi` memory requests, with a `500m` CPU and `512Mi` memory limit; increase those limits when database size, search indexing, or concurrency grows.

Both volumes start at 1Gi. Expand `/app/data` as files, versions, previews, and trash grow, and expand `/var/lib/mysql` as accounts, metadata, comments, and full-text indexes grow. Snapshot the application volume and database volume together before major upgrades or namespace migrations.

## Troubleshooting

### The page returns HTTP 502 during startup

The Sync-in entrypoint waits for MariaDB, runs migrations, creates the initial administrator, sets data permissions, and starts the server. Inspect both workloads and the application log:

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=200
kubectl logs -n <namespace> <app-name>-mariadb-0 --tail=200
```

Wait for both Pods and PVCs to become Ready. The startup probe allows five minutes for the first database migration and image extraction.

### MariaDB stops with a storage-root error

Sync-in requires MariaDB 11 collation and stored-program behavior. The native MariaDB configuration includes `--ignore_db_dirs=lost+found` so a freshly formatted volume root cannot make the server reject its data directory. Keep that argument when customizing the MariaDB StatefulSet.

Confirm the database pod, Service, and data volume:

```bash
kubectl describe pod -n <namespace> <app-name>-mariadb-0
kubectl get service -n <namespace> <app-name>-mariadb
```

### The administrator cannot sign in

Use the exact `admin_login` and `admin_password` submitted with the deployment. The seed operation creates the configured login and the derived email only when both are absent. Changing Template inputs after first boot leaves the persisted administrator unchanged.

Verify the Pod environment and the bootstrap lines in the log:

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A2 INIT_ADMIN
kubectl logs -n <namespace> <app-name>-0 | grep -E 'INIT_ADMIN|Administrator|already exists'
```

To recover with the database, create or update an administrator through the upstream `create-user` command after reviewing the Sync-in account and permission documentation. Take a database backup first.

### Uploads return HTTP 413

The Sealos Ingress limits each request to `32m`. Single files up to `5GB` work when the client chunks them below the edge limit. Raise `nginx.ingress.kubernetes.io/proxy-body-size` for larger direct requests and keep the application `maxUploadSize` at or above the edge limit.

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
```

### Files cannot be written after a restart

The Sync-in Pod relies on `fsGroup: 8888` and `PUID`/`PGID` values of `8888`. Check the mount ownership and volume state:

```bash
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'id; ls -ld /app/data; ls -lah /app/data | head'
kubectl get pvc -n <namespace> | grep <app-name>
```

Keep `fsGroupChangePolicy: OnRootMismatch` so Kubernetes repairs root ownership when the volume root changes and skips a full recursive scan on ordinary Pod starts.

### Search misses scanned PDFs

Content indexing is enabled, and OCR is disabled in this template. Text-based PDFs and supported office formats can produce indexed content. For scanned images embedded in PDFs, enable the upstream OCR block and provide Tesseract language data, then restart the StatefulSet and allow the indexer to revisit the affected files.

### Notifications or password emails do not arrive

SMTP is unconfigured. Add the upstream mail host, port, sender, TLS, and authentication settings to the mounted environment file, restart Sync-in, and inspect the server log for Nodemailer connection errors. Keep credentials in a Kubernetes Secret when adapting the template for production mail delivery.

### A public share opens the wrong host or fails after a hostname change

The canonical public URL is set through `SYNCIN_SERVER_PUBLICURL` and the mounted `server.publicUrl`. When the Ingress host changes, update both values and restart Sync-in. Existing links generated with the old hostname continue to use that hostname until the share is regenerated.

### Getting Help

- [Sync-in Docker setup guide](https://sync-in.com/docs/setup-guide/docker)
- [Sync-in documentation](https://sync-in.com/docs)
- [Sync-in GitHub issues](https://github.com/Sync-in/server/issues)
- [Sync-in GitHub discussions](https://github.com/Sync-in/server/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

Sync-in server is licensed under the [GNU Affero General Public License v3.0 or later](https://github.com/Sync-in/server/blob/v2.7.0/LICENSE). Sync-in is a registered trademark; review the upstream [trademark policy](https://sync-in.com/trademark) before modifying, distributing, or operating a public service.
