# Deploy and Host Youtarr on Sealos

Youtarr is a self-hosted YouTube DVR that downloads channels and playlists, keeps a searchable media library, and syncs playlists and watch state with Plex, Jellyfin, and Emby. This Sealos template runs the official Youtarr v1.97.2 image with a KubeBlocks MySQL 8.0.30 database, four persistent volumes, HTTPS access, a dedicated WebSocket route, one-time setup-token authentication, and API keys for dashboards and automation.

![Youtarr website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/youtarr/website-screenshot.webp)

## About Hosting Youtarr

Youtarr combines a Node.js server, a React web interface, a MySQL metadata store, and the yt-dlp download engine in one application container. Channels, playlists, videos, download jobs, channel artwork, logs, and configuration stay on persistent storage, while Plex, Jellyfin, and Emby connections are configured from the settings pages.

This template creates one application StatefulSet, one KubeBlocks MySQL Cluster, a database initialization Job, four application volumes, a ClusterIP Service, a root HTTP Ingress, a dedicated `/ws` WebSocket Ingress, and a Sealos App entry. The application listens on port `3011`; the Service publishes port `80`; the generated HTTPS hostname terminates TLS at the Sealos edge.

Authentication is enabled by default. The first launch generates a one-time setup token in `/app/config/setup-token` and in the container logs. Completing the setup wizard stores a bcrypt password hash in `/app/config/config.json`. Sessions last seven days, and API keys provide scoped access for status dashboards, bookmarklets, and single-video downloads.

## Common Use Cases

- **Personal YouTube archive**: subscribe to channels and playlists and keep a local library that survives video removals and platform changes.
- **Media-server automation**: download new uploads automatically and publish native Plex, Jellyfin, and Emby playlists.
- **Watch-state synchronization**: import watched state from a media server and filter future downloads by rating, duration, or availability.
- **Remote downloads**: queue a video from a phone shortcut or browser bookmarklet through an API key.
- **Library monitoring**: expose library totals and active download counts to Homarr, LobsterBoard, or another dashboard through a read-only status key.
- **Private media infrastructure**: run the downloader, metadata database, and media files inside a dedicated Kubernetes namespace with HTTPS and persistent storage.

## Dependencies for Youtarr Hosting

The template includes the Youtarr application image, its MySQL database, the database bootstrap Job, persistent volumes, the Service, both Ingresses, and the App entry. You provide a Sealos namespace with outbound HTTPS access to YouTube and GitHub. Storage starts at five 1Gi claims: four application volumes and one MySQL data volume.

The Pod resolves YouTube pages and media through `www.youtube.com`, `youtube.com`, `youtu.be`, and the `googlevideo.com` CDN. yt-dlp update checks use GitHub releases, and the version badge queries Docker Hub. A network policy or proxy that blocks these hosts leaves the interface usable while downloads and update checks fail. Cookie-based authentication is available in Settings for videos that require a signed-in YouTube session.

### Deployment Dependencies

- [Youtarr official website](https://youtarr.com) - Product overview, feature summary, and installation entry
- [Youtarr documentation](https://dialmasterorg.github.io/Youtarr/) - Setup, configuration, integration, and API guides
- [Youtarr GitHub repository](https://github.com/DialmasterOrg/Youtarr) - Source code, releases, issues, and discussions
- [Official installation guide](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/INSTALLATION.md) - Docker prerequisites, first-run setup, and update procedures
- [Official Docker Compose file](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docker-compose.yml) - Reference service, volume, environment, and port layout
- [Authentication guide](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/AUTHENTICATION.md) - Setup token, password recovery, sessions, and API keys
- [Configuration reference](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/CONFIG.md) - Every `config.json` field and scheduling option
- [Youtarr container image](https://hub.docker.com/r/dialmaster/youtarr) - Published tags and image metadata
- [Youtarr troubleshooting guide](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/TROUBLESHOOTING.md) - Common download, database, and media-server failures

## Implementation Details

**Architecture Components:**

- **Youtarr StatefulSet**: one replica and one main container running the digest-pinned Youtarr v1.97.2 image on port `3011`.
- **Application container**: runs the Node.js server, React interface, yt-dlp download engine, MySQL client, scheduler, WebSocket server, and API key service.
- **`wait-for-youtarr-db` init container**: runs `mysql:8.0.46-debian`, waits for the `youtarr` schema to exist, and gates application startup on the initialized database.
- **MySQL Cluster**: a KubeBlocks `apecloud-mysql` 8.0.30 cluster with one replica, a 1Gi data volume, monitoring enabled, and a `Noop` switch policy.
- **`mysql-init` Job**: waits for the KubeBlocks credential secret, checks database connectivity, and creates the `youtarr` schema with `utf8mb4` and `utf8mb4_unicode_ci`.
- **Persistent application storage**: four 1Gi ReadWriteOnce volumes mounted at `/app/config`, `/app/jobs`, `/app/server/images`, and `/usr/src/app/data`.
- **Service and root Ingress**: the ClusterIP Service maps port `80` to the named `http` port `3011`. The root Ingress publishes the generated hostname with 32Mi request bodies and 300-second read and send timeouts.
- **WebSocket Ingress**: a dedicated `/ws` route uses the `WS` backend protocol, HTTP/1.1, disabled proxy buffering, and 3600-second read and send timeouts for live download progress, scheduling updates, and task status.
- **Sealos App entry**: a Launchpad and desktop shortcut that opens the generated public HTTPS URL.
- **Security context**: the Pod runs as UID/GID `1000` with `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped. The MySQL init Job and init container use the same restricted profile.

**Configuration:**

- **Image**: `dialmaster/youtarr:v1.97.2@sha256:6467cdd6cfb186a539d2c103bc3c0ab7001550af99319dbca904af2cab5954c5`
- **Ports**: container `3011`, Service `80/tcp`, public HTTPS through the root Ingress; `/ws` routes to the same Service through the WebSocket Ingress
- **Database wiring**: `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` come from the KubeBlocks `*-mysql-conn-credential` secret; `DB_NAME=youtarr`
- **Authentication**: `AUTH_ENABLED=true`; the first launch requires the one-time token from `/app/config/setup-token` or the container logs
- **Reverse-proxy trust**: `TRUST_PROXY=1` so Express reads the forwarded client address from the Sealos edge
- **Download directory**: `YOUTUBE_OUTPUT_DIR=/usr/src/app/data`, backed by the `vn-usrvn-srcvn-appvn-data` volume
- **Configuration volume**: `/app/config` stores `config.json`, the setup token, rolling logs, and runtime settings
- **Job and artwork volumes**: `/app/jobs` stores download job state; `/app/server/images` stores channel and video artwork
- **Timezone**: `TZ=Asia/Shanghai`; schedules and log timestamps use the container timezone
- **Health checks**: startup, readiness, and liveness probes request `/api/health`; startup allows five minutes, readiness checks every ten seconds, and liveness checks every twenty seconds
- **yt-dlp**: the image bundles yt-dlp `2026.11.23`; Settings -> YT-DLP can update it to the current stable release, and the default schedule checks daily at 04:00 server time
- **Logging**: `LOG_LEVEL=info`; rolling logs live under `/app/config/logs`, with 10MB per file and five older files by default
- **Runtime user**: fixed UID/GID `1000`, `fsGroup: 1000`, and `fsGroupChangePolicy: OnRootMismatch`
- **Outbound HTTPS**: YouTube pages and media, GitHub releases, and Docker Hub must be reachable from the Pod for downloads and version checks

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Youtarr | 100m | 1 | 102Mi | 1024Mi | 4 × 1Gi ReadWriteOnce PVCs |
| `wait-for-youtarr-db` init container | 50m | 500m | 51Mi | 512Mi | None |
| `mysql-init` Job | 50m | 500m | 51Mi | 512Mi | None |
| MySQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |

Live Sealos validation covered the one-time setup token flow, administrator login, the Channels & Playlists, Videos, Downloads, and Settings pages, API key creation, an authenticated `GET /api/status/summary` returning HTTP 200, a WebSocket handshake returning HTTP 101 with the `youtarr` subprotocol, logout and re-login, a manual yt-dlp update from `2026.11.23` to `2026.12.06`, and a Pod replacement that preserved the account, API key, configuration, and session. The final `1` CPU and `1024Mi` memory tier served a 60-second window at `76-83Mi` memory and about `0.35s` of CPU time with zero CFS throttled periods and zero restarts. A `500m` CPU tier throttled 69% of CFS periods during cold start, so the template keeps `1` CPU. A `512Mi` memory tier completed the interface window, while `1024Mi` provides headroom for the ffmpeg remux step that runs inside the same container during real downloads.

## Why Deploy Youtarr on Sealos?

- **One-click application stack**: create the application, MySQL cluster, database Job, volumes, Service, Ingresses, and desktop entry from one template.
- **Managed HTTPS and WebSocket routing**: publish the interface over TLS while keeping live download and scheduler updates on a dedicated long-timeout route.
- **Persistent media library**: keep videos, channel metadata, download jobs, artwork, settings, and the database across Pod replacements.
- **Kubernetes operations**: inspect Pods, logs, events, and resource cards from Canvas or the Sealos AI dialog.
- **Predictable storage growth**: start with 1Gi claims and expand the video, config, job, artwork, or MySQL volume independently.
- **Pay-as-you-go capacity**: use a small CPU request and raise limits when concurrent downloads or remuxing increase.
- **Namespace isolation**: keep the downloader, media files, and metadata database inside a dedicated namespace.

## Deployment Guide

1. Open the [Youtarr template](https://sealos.io/products/app-store/youtarr) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. This template has no credential inputs; the administrator account is created in the setup wizard.
3. A typical deployment completes in 2-3 minutes. The first image pull and the MySQL cluster bootstrap can take longer.
4. Wait until the MySQL Cluster reports `Running`, the `mysql-init` Job reports `Completed`, and the Youtarr Pod reports `1/1 Running`.
5. Retrieve the setup token. In the Sealos workload view, open the Youtarr Pod terminal and run `cat /app/config/setup-token`, or open the Pod logs and copy the token from the `Youtarr initial setup required` entry.
6. Open the public HTTPS URL. The first visit redirects to `/setup`; paste the 64-character token, choose a username of 1-32 characters, and set a password of 8-64 characters.
7. After setup completes, sign in at `/login`. Open **Channels & Playlists** to add a channel or playlist and confirm that the Pod can reach YouTube.
8. Optional: open **Settings -> API Keys & Bookmarklet** and create a read-only status key for a dashboard or a download key for a phone shortcut.
9. Before the library approaches 1Gi, expand the `/usr/src/app/data` volume from the StatefulSet volume claim or the Sealos volume resource card.

## Login and Access

The first-run entry is `https://<app_host>.<Sealos domain>/setup`; later visits use `/login`. Youtarr creates the administrator account from the setup wizard. The only initial secret is the one-time setup token.

Read the token from the running Pod:

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- cat /app/config/setup-token
```

The token is also written to the container log while setup is incomplete. Treat the log entry and the token file as sensitive until the wizard consumes the token. The file has mode `0600` and is owned by UID `1000`, which matches the container runtime user.

Complete the wizard with the token, a username of 1-32 characters, and a password of 8-64 characters. The token is consumed on success and the bcrypt password hash is stored in `/app/config/config.json`. A session lasts seven days and is kept in browser `localStorage`; use the logout button in the header to end it.

Password recovery without the current password:

1. Open `/app/config/config.json` inside the Pod.
2. Delete the `username` and `passwordHash` fields, keeping the JSON valid.
3. Restart the StatefulSet.
4. Open `/setup` again with the token from `/app/config/setup-token` and create a new administrator account.

API keys are managed under **Settings -> API Keys & Bookmarklet**. A read-only status key can call `GET /api/status/summary` with the `x-api-key` header. Download keys queue single videos through `POST /api/videos/download`. Keys are shown once, stored as hashes, and limited to 20 active keys per instance.

## Using Youtarr

- **Channels & Playlists**: add a channel or playlist, choose its tabs and download rules, and trigger an initial scan. The first metadata fetch requires YouTube access from the Pod.
- **Videos**: browse, filter, rate, and search the local library; open a video to inspect its metadata, download history, and files.
- **Downloads**: queue a manual download, start a channel or playlist sweep, pause the queue, and watch live progress through the WebSocket route.
- **Settings -> Core**: set the download quality, filename templates, subfolders, and automatic download behavior.
- **Settings -> Scheduling**: configure automatic downloads, watch-state sync, cleanup, rescan, and yt-dlp updates with cron expressions or presets.
- **Settings -> Plex, Jellyfin, Emby**: connect a media server, select libraries, and enable native playlist sync and watch-state import.
- **Settings -> API Keys & Bookmarklet**: create download keys, read-only status keys, and external access keys for dashboards, shortcuts, and automation.

## Storage and Database

The four application volumes hold separate data classes:

- `/app/config`: `config.json`, the setup token, rolling logs, and runtime settings
- `/app/jobs`: download job records and resumable job metadata
- `/app/server/images`: channel and video artwork
- `/usr/src/app/data`: downloaded video, audio, subtitle, thumbnail, and metadata files

The MySQL Cluster stores channels, playlists, videos, download history, API keys, sessions, scheduled task history, and watch-state mappings. The database runs on its own 1Gi volume and is reached through the KubeBlocks credential secret.

For a consistent backup, scale the Youtarr StatefulSet to zero, snapshot the four application claims and the MySQL claim, then scale back to one. A logical database dump is also valid:

```bash
kubectl exec -n <namespace> <mysql-pod> -- sh -c \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysqldump -h 127.0.0.1 -u "$MYSQL_USER" youtarr' \
  > youtarr.sql
```

Restore the database and the four volumes together. Video files without the matching database lose their channel, playlist, and download-history records; a database without the video volume points at missing files.

## Scaling

The template pins one Youtarr replica and one MySQL replica. The application uses ReadWriteOnce volumes and a single MySQL writer, so horizontal scaling would require a shared media filesystem, an external database, and an application-level review. Keep the StatefulSet at one replica.

Vertical scaling is supported from the workload resource card. The tested profile uses a `100m` CPU request, a `1` CPU limit, a `102Mi` memory request, and a `1024Mi` memory limit. Increase CPU to `2` and memory to `2048Mi` when several downloads run concurrently, when 4K streams are remuxed, or when the scheduler processes a large library. The upstream performance guide lists `2` CPUs and `2g` of memory as a tuning option for heavier installations.

Expand each PersistentVolumeClaim from the StatefulSet volume claim or the Sealos volume resource card. The video volume typically grows first; the config, jobs, and artwork volumes stay small. Raise the MySQL volume when scheduled task history, download history, and a large channel catalog increase the database size.

## Troubleshooting

### The first boot shows database errors or the setup page is delayed

The application runs migrations on every start and retries transient schema errors. Confirm that the MySQL Cluster is `Running`, the `mysql-init` Job is `Completed`, and the Youtarr Pod has passed its startup probe. On a cold cluster the first migration can take tens of seconds. Check the current state:

```bash
kubectl get cluster,job,pod -n <namespace>
kubectl logs -n <namespace> statefulset/<app-name> --since=10m
```

### A download fails with "YouTube did not return this video's details"

The Pod could not load the watch page. Check outbound HTTPS access to YouTube and the `googlevideo.com` CDN, then inspect the reason in the container log. For age-restricted, members-only, or bot-checked videos, upload a valid YouTube cookies file under **Settings -> Cookies** and retry. A datacenter IP can receive bot checks even with a valid cookie; retry later or route egress through a trusted network.

### `Failed to fetch Docker Hub version` repeats in the log

The version badge queries Docker Hub and logs an error when the registry is unreachable. Downloads, scheduling, and media-server sync continue to work. Allow `registry-1.docker.io` and `auth.docker.io` from the Pod, or ignore the warning when outbound Docker Hub access is intentionally restricted.

### The setup token is missing or already consumed

Read `/app/config/setup-token` from the Pod. If the file is absent, the wizard has already completed. To start over, remove `username` and `passwordHash` from `/app/config/config.json`, restart the StatefulSet, and use the token emitted on the next start. The token file is recreated while setup is incomplete.

### yt-dlp updates disappear after a Pod replacement

The update replaces `/opt/yt-dlp/yt-dlp` inside the container filesystem, which Kubernetes recreates from the image on every Pod replacement. Enable **Automatically update yt-dlp** so the daily schedule reapplies the current release, or deploy a newer Youtarr image that bundles the required yt-dlp version.

### Live progress or scheduler updates stop

The application uses `/ws` with a 3600-second timeout and the `WS` backend protocol. Keep the dedicated WebSocket Ingress and its annotations when editing the template. A custom proxy in front of Sealos must forward `Upgrade` and `Connection` headers, disable buffering for `/ws`, and allow long-lived connections. Refresh the page after a session expiry or a public hostname change.

### Downloads pause because storage is full

Check the free space on `/usr/src/app/data` and the storage-limit rules under **Settings -> Storage Limits**. Expand the video volume first, then review the cleanup rules under **Settings -> Auto Removal**. The template does not impose an application-level quota beyond the volume size.

### Getting Help

- [Youtarr documentation](https://dialmasterorg.github.io/Youtarr/)
- [Youtarr installation guide](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/INSTALLATION.md)
- [Youtarr troubleshooting guide](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/docs/TROUBLESHOOTING.md)
- [Youtarr GitHub issues](https://github.com/DialmasterOrg/Youtarr/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Youtarr is distributed under the [ISC License](https://github.com/DialmasterOrg/Youtarr/blob/v1.97.2/LICENSE.md). This Sealos template is distributed under the templates repository license.
