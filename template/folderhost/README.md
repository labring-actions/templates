# Deploy and Host FolderHost on Sealos

FolderHost is a self-hosted file cloud for storing, organizing, sharing, and collaboratively editing files. This Sealos template runs the official FolderHost v26.11.0 image with SQLite, a persistent data volume, generated HTTPS, real-time WebSocket editing, user permissions, public share links, a recovery bin, and audit logs.

![FolderHost website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/folderhost/website-screenshot.webp)

## About Hosting FolderHost

FolderHost presents a familiar file explorer backed by a Go server and a React web interface. Users can create folders, upload and download files, rename or move items, open text files in a browser editor, publish password-protected share links, and review recent activity from one application.

This template runs one StatefulSet with one application container on port `5000`. A 1Gi ReadWriteOnce volume at `/data` holds the SQLite database, `config.yml`, the shared file tree, recovery bin, temporary files, and the optional Docker service definition. The `prepare-data` init container creates the required directories and copies the initial configuration only when `/data/config.yml` is absent.

The administrator account is created from the deployment inputs. There is no first-user signup flow and no built-in web form for changing the administrator account. The username and password are written to `/data/config.yml`; later administrator changes are made in that file followed by a StatefulSet restart. Additional users are created from the Users page with their own scope and granular permissions.

## Common Use Cases

- **Personal file cloud**: keep documents, images, archives, and project files in one private web interface.
- **Small-team file sharing**: create separate accounts and use scoped folders and permission controls for team members.
- **Client delivery**: publish expiring or password-protected links for individual files without exposing the full file tree.
- **Lightweight code collaboration**: open small text, configuration, and source files in the browser and edit them together in real time.
- **Recoverable shared storage**: keep deleted files in a seven-day recovery bin and review who uploaded, renamed, downloaded, or removed them.
- **Private infrastructure**: run the complete file service inside a dedicated Kubernetes namespace with persistent storage and HTTPS.

## Dependencies for FolderHost Hosting

The template creates a FolderHost StatefulSet, a bootstrap ConfigMap, a `prepare-data` init container, an application container, a 1Gi data volume, a ClusterIP Service, an HTTP edge Ingress, a dedicated `/ws` WebSocket Ingress, and a Sealos App entry. The application image includes the web server, SQLite, file manager, sharing service, WebSocket editor, account database, recovery bin, and audit log. FolderHost does not require an external database, cache, object store, or message broker.

### Deployment Dependencies

- [FolderHost official website](https://folderhost.org/) - Product overview, quick start, feature summary, and documentation entry
- [FolderHost GitHub repository](https://github.com/MertJSX/folderhost) - Source code, releases, issues, discussions, and contribution guide
- [Official Docker instructions](https://github.com/MertJSX/folderhost/blob/v26.11.0/README.md#docker) - Docker run command, port, volume, and default configuration
- [Official production Compose file](https://github.com/MertJSX/folderhost/blob/v26.11.0/docker-compose.prod.yml) - Upstream single-service volume and port mapping
- [Official production Dockerfile](https://github.com/MertJSX/folderhost/blob/v26.11.0/Dockerfile.prod) - Linux image build and runtime definition
- [FolderHost releases](https://github.com/MertJSX/folderhost/releases) - Version tags, binaries, and release notes
- [FolderHost Docker Hub image](https://hub.docker.com/r/mertjsx/folderhost) - Published container image
- [FolderHost issues](https://github.com/MertJSX/folderhost/issues) - Bug reports and deployment support

## Implementation Details

**Architecture Components:**

- **FolderHost StatefulSet**: one replica with one main application container running the digest-pinned FolderHost v26.11.0 image on container port `5000`.
- **Application container**: runs the Go web server and serves the React interface, file operations API, SQLite database, sharing API, WebSocket editor, user administration, recovery bin, and audit log.
- **`prepare-data` init container**: runs `busybox:1.37.0`, copies the initial `config.yml`, creates `/data/host`, `/data/recovery_bin`, and `/data/tmp`, and preserves an existing configuration on later starts.
- **Bootstrap ConfigMap**: stores the initial `config.yml` under a path-converted key and mounts it read-only at `/bootstrap/config.yml` in the init container.
- **Persistent data volume**: a 1Gi ReadWriteOnce volume mounted at `/data`; it contains `config.yml`, `database.db`, `host`, `recovery_bin`, `tmp`, and the generated `services.yml`.
- **Service and Ingresses**: the ClusterIP Service exposes port `80` to the named `http` container port. The HTTP edge Ingress publishes the generated Sealos hostname with 32Mi request bodies, disabled proxy buffering, HTTP/1.1 upstream transport, and the standard 300-second read and send timeouts. The `/ws` WebSocket Ingress raises both timeouts to 3600 seconds.
- **Sealos App entry**: a desktop and Launchpad shortcut that opens the generated public HTTPS URL.
- **Security context**: the Pod runs as UID/GID `1000` with `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `mertjsx/folderhost:v26.11.0@sha256:71b8b347cf18dfc701506f240ae678b03112b20ddfb9e0cf3329e541c2a047cf`
- **Container port**: `5000`; the Service listens on `80` and targets the named `http` port
- **Runtime directory**: `workingDir=/data`, `HOME=/data`, and the main process runs as `/app/folderhost`
- **Administrator input**: `admin_username` defaults to `admin`; `admin_password` is required; choose a strong password of 8-64 characters without double quotes
- **Storage input**: `storage_limit` defaults to `10 GB` and sets FolderHost's logical shared-folder quota; an empty value removes the application-level quota
- **First boot**: the init container copies the rendered configuration to `/data/config.yml`, then FolderHost creates `database.db` and reconciles the administrator record from that file
- **Administrator changes**: edit `/data/config.yml` and restart the StatefulSet; changing only the template inputs on an existing deployment leaves the persisted configuration untouched
- **JWT signing**: `secret_jwt_key` is generated once per deployment with `random(64)` and is stored in `config.yml`; keep it unchanged so existing sessions remain valid
- **SQLite and sharing state**: `database.db` stores users, permissions, share records, and recovery metadata; the file tree lives below `/data/host`
- **Recovery bin**: enabled by default with a `5 GB` application-level limit and automatic cleanup after `7d`; deleted files move to `/data/recovery_bin`
- **Audit logging**: enabled with seven-day retention; the Logs page lists login, upload, download, rename, delete, recover, share, and user-management actions
- **Timezone and identity**: `TZ=Asia/Shanghai`; the Pod uses fixed UID/GID `1000` and an `fsGroup` of `1000`
- **Health checks**: startup, readiness, and liveness probes request `/`; startup allows up to 300 seconds, readiness checks every ten seconds, and liveness checks every twenty seconds
- **Upload path**: the Ingress and Fiber server both accept request bodies up to 32Mi; the web client chunks larger uploads into 16Mi requests
- **Editor path**: the browser editor accepts text files up to 200KiB and synchronizes edits through `/ws/<path>`
- **Sharing path**: public links use `/share/<id>` and can include a password and an expiry time
- **Optional Docker services**: the Services page remains empty because this Kubernetes template does not expose a Docker socket; file storage, sharing, editing, users, recovery, and logs work without it

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| FolderHost | 100m | 1 | 25Mi | 256Mi | 1Gi ReadWriteOnce PVC at `/data` |
| `prepare-data` init container | 50m | 500m | 12Mi | 128Mi | Shared `/data` PVC |

Live Sealos validation covered administrator login, folder creation, a 1MiB upload and download with matching bytes, rename, password-protected public sharing, recovery-bin restore, a read-only scoped user, real-time WebSocket editing with two clients, the Users, Recovery, Services, and Logs pages, and a Pod replacement that preserved files, users, configuration, share records, and recovery records with zero restarts. The final `1` CPU and `256Mi` memory tier became Ready in about 13 seconds, sampled at `7-30m` CPU and `71-139Mi` memory over 60 seconds, and recorded 8.2% CFS throttled periods. A `128Mi` memory tier was rejected after an `OOMKilled` termination during upload.

## Why Deploy FolderHost on Sealos?

- **One-click file cloud**: create the application, storage volume, startup preparation, Service, Ingresses, and desktop entry from one template.
- **Managed HTTPS and WebSocket routing**: publish the interface over a TLS hostname while preserving long-lived editor connections through the dedicated `/ws` Ingress.
- **Persistent application state**: keep accounts, permissions, files, shares, recovery records, and audit history across Pod replacements.
- **Predictable storage**: start with a persistent 1Gi volume and expand it from the Sealos volume resource card as the file tree grows.
- **Kubernetes operations**: inspect Pods, logs, resource cards, and events from Canvas or the Sealos AI dialog.
- **Namespace isolation**: keep the complete file service and its SQLite database inside a dedicated namespace.
- **Pay-as-you-go capacity**: use a small CPU request and scale the limits or data volume when the number of users or file operations increases.

## Deployment Guide

1. Open the [FolderHost template](https://sealos.io/products/app-store/folderhost) and click **Deploy Now**.
2. Set the administrator username and password. Keep the generated application name and host, and optionally change the logical storage limit from `10 GB`.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first image pull can take longer.
4. Open the public HTTPS URL after the StatefulSet becomes Ready and sign in with the administrator credentials entered in step 2.
5. Before storing more than 1Gi of files, expand the `/data` volume from the StatefulSet volume claim or the Sealos volume resource card. The `storage_limit` input is a logical quota and cannot exceed the available volume capacity.
6. Create a folder, upload a small file, and download it to confirm the browser-to-Pod path.
7. Open the file actions menu, create a share link, and test the generated `/share/<id>` page in a private browser window.
8. Open **Users > Add User** to create a normal account, choose its scope and permissions, then sign in as that user to confirm the restricted file view.
9. Back up the entire `/data` volume before upgrades or large permission changes.

## Login and Access

The login entry is `https://<app_host>.<Sealos domain>/login`. The username is the `admin_username` deployment input, which defaults to `admin`. The password is the required `admin_password` input. FolderHost does not create a random administrator password and does not offer first-user registration.

On the first login, enter the administrator username and password, then open **Explorer**. The administrator can create files and folders, manage all users, review the recovery bin and logs, and publish shares. Additional accounts are created from **Users > Add User**; each account has a username, password, optional root scope such as `/team`, and explicit read, upload, download, edit, delete, recovery, user, and log permissions.

The administrator record is reconciled from `/data/config.yml` on every start and cannot be changed from the web panel. To change the administrator username, password, email, or permissions, open the configuration inside the running Pod and restart the StatefulSet:

```bash
kubectl exec -n <namespace> -it <app-name>-0 -c <app-name> -- vi /data/config.yml
kubectl rollout restart -n <namespace> statefulset/<app-name>
```

The command also serves as administrator password recovery when the current password is unavailable. Keep `secret_jwt_key` unchanged during the edit; replacing it invalidates every signed-in session. The image includes `vi` and `sed`, so a non-interactive replacement is possible when the new password contains no characters that need shell or sed escaping.

## Using FolderHost

- **Explorer**: use **Create a new item** for a folder or empty file, **Upload files** for the browser uploader, and the item actions for rename, copy, move, download, share, and delete.
- **Real-time editor**: open a text file in the browser editor. Multiple clients connected to the same WebSocket path receive each other's insert, delete, and replace events; the server writes the resulting file to the shared volume.
- **Public sharing**: create a share from a file, optionally set a password and expiry time, and open `/share/<id>`. A protected share requires its password before the download link is issued.
- **Users and permissions**: create a user with a scope and select only the required permissions. A scoped user sees the configured subtree as the root and receives HTTP `403` for operations outside the granted permissions.
- **Recovery**: deleting an item moves it to the Recovery Bin instead of removing it immediately. Restore it to its original parent or remove the recovery record permanently.
- **Logs**: the Logs page records user actions and can be filtered by account. Auto-cleanup removes entries older than seven days.
- **Storage quota**: the Explorer header shows the logical quota. The real capacity remains the size of the `/data` volume.

## File Storage, Sharing, and Real-Time Editing

The persistent `/data` volume contains `database.db` for structured application state, `config.yml` for runtime configuration, `host` for the shared file tree, and `recovery_bin` for deleted items. Uploaded files keep their original names and bytes. Share records, password hashes, expiry times, download counts, and recovery paths live in SQLite.

The HTTP edge Ingress uses the standard 300-second read and send timeouts for regular requests. The `/ws` WebSocket Ingress uses the `WS` backend protocol, HTTP/1.1, disabled proxy buffering, and 3600-second read and send timeouts so editor connections remain open. A custom reverse proxy placed in front of Sealos must forward `Upgrade` and `Connection` headers, disable response buffering for `/ws/`, and use similarly long timeouts.

Public shares expose one file through `/share/<id>`. A share with a password returns no download link until the correct password is posted. A share that expires or points to a removed file is deleted or rejected on the next request. Use share links for individual files; the application does not publish the full Explorer as an unauthenticated directory listing.

## Backup and Restore

Back up the complete `/data` volume. It includes the SQLite database, administrator configuration, JWT signing key, user accounts, share records, the `host` file tree, recovery items, and audit state. A file-level copy of only `/data/host` preserves uploaded files but omits accounts and sharing metadata.

Use a Sealos volume snapshot or a storage-level copy of the PersistentVolumeClaim for a consistent backup. For a manual filesystem copy, scale the StatefulSet to zero first, copy `/data`, and scale it back to one:

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# Copy or snapshot the /data volume.
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

Restore both `database.db` and `config.yml` together. Restoring the database with a different `secret_jwt_key` signs out all sessions; restoring a database without the matching `host` directory leaves share and recovery records pointing to missing files.

## Scaling

The template pins one StatefulSet replica and sets the Sealos minimum and maximum replicas to `1`. SQLite and the ReadWriteOnce `/data` volume use a single-writer model, so running multiple application Pods against the same files would duplicate writes and break share and recovery consistency. Horizontal scaling requires an external database, shared file system, and a separate application review.

The tested vertical profile uses a `100m` CPU request, a `1` CPU limit, a `25Mi` memory request, and a `256Mi` memory limit. A `500m` CPU limit produced 12.8% CFS throttling and a slower cold start, while the `1` CPU tier stayed at 8.2% and became Ready in about 13 seconds. The `128Mi` memory tier was terminated with `OOMKilled` during a 1MiB upload, so keep at least `256Mi`; use `512Mi` for many simultaneous users, large directory listings, or repeated archive operations.

The `/data` claim starts at 1Gi and can be expanded from the StatefulSet volume claim or the Sealos volume resource card. Raise the logical `storage_limit` only after the volume has enough free capacity. Existing files remain on the resized filesystem after a Pod replacement.

## Troubleshooting

### Administrator credentials from a redeployment are ignored

The init container copies the rendered configuration only when `/data/config.yml` is absent. A redeployment reuses the existing volume and keeps the previous administrator credentials. Edit `/data/config.yml` inside the Pod, then run `kubectl rollout restart -n <namespace> statefulset/<app-name>`. Changing `secret_jwt_key` in the same edit signs out every account.

### The Pod is terminated with `OOMKilled`

The server keeps SQLite, directory caches, upload buffers, and the web interface in one container. The `128Mi` tier was killed during a 1MiB upload; set the memory limit to at least `256Mi` and use `512Mi` for heavier use. Confirm the termination reason and restart count:

```bash
kubectl describe pod -n <namespace> <app-name>-0
```

### Uploads fail when the volume still has free space

Check both limits. `storage_limit` is the logical quota in `config.yml`, while the `/data` PersistentVolumeClaim provides the physical capacity. Expand the claim and update the configuration when the quota is lower than the available storage. Also confirm that each request stays below the 32Mi Ingress and Fiber body limit; the web client uses 16Mi chunks for large files.

### The Explorer shows an old size after a collaborative edit

Directory data is cached for performance. WebSocket writes can leave the current file list showing the previous size until the directory is refreshed. Click **Refresh** or disable directory caching from the Explorer settings before relying on size values for quota calculations.

### The editor reconnects or does not synchronize

The editor uses `/ws/<path>` with a JWT in the query string. Keep the dedicated WebSocket Ingress on the `WS` backend protocol with `proxy-buffering` disabled, HTTP/1.1 upstream transport, and 3600-second read and send timeouts. A custom edge proxy must forward WebSocket upgrade headers. Sign in again after a token expiry or after changing the public hostname.

### The Services page says that no services are configured

FolderHost can manage Docker-backed helper services from `services.yml`, but this template deliberately runs the app without a Docker socket. The Services page therefore stays empty. File management, sharing, users, collaboration, recovery, and logs run normally; deploy helper services as separate Kubernetes workloads and connect to them through their public or cluster URLs.

### A scoped user receives HTTP 403

The account's scope is relative to the shared root. A user with scope `/team` receives access only below `/data/host/team`, and each operation also requires the matching permission. Open **Users**, choose the account, and verify the scope plus the read, upload, download, change, delete, recovery, and administration toggles.

### Deleted files are missing from the live file tree

With the recovery bin enabled, Delete moves an item to `/data/recovery_bin` rather than removing it. Open the **Recovery** page to restore the item or remove it permanently. Recovery items older than the configured `7d` cleanup window are removed automatically.

### Getting Help

- [FolderHost documentation](https://folderhost.org/)
- [FolderHost configuration reference](https://github.com/MertJSX/folderhost/blob/v26.11.0/README.md#configuration)
- [FolderHost GitHub issues](https://github.com/MertJSX/folderhost/issues)
- [FolderHost releases](https://github.com/MertJSX/folderhost/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

FolderHost is distributed under the [GNU General Public License v3.0](https://github.com/MertJSX/folderhost/blob/v26.11.0/LICENSE). This Sealos template is distributed under the templates repository license.
