# Deploy and Host DroppedNeedle on Sealos

DroppedNeedle is a self-hosted music request, download orchestration, library management, and streaming service that searches MusicBrainz, drives your own slskd, SABnzbd, NZBGet, Deemix, or plugin download sources, and serves music through its web player plus Subsonic and Jellyfin-compatible apps. This Sealos template runs DroppedNeedle v3.4.0 as a single-replica StatefulSet with five persistent volumes, public HTTPS, first-run administrator setup, and server-sent events for background updates.

![DroppedNeedle website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/droppedneedle/website-screenshot.webp)

## About Hosting DroppedNeedle

DroppedNeedle gives one person, family, or small community a private workspace for requesting and organizing a music library. Users search the MusicBrainz catalog, request whole albums or single tracks, review candidates, and let DroppedNeedle follow approved downloads through your own download clients. The service verifies files, identifies tracks against MusicBrainz and AcoustID, applies optional library management previews, discovers new releases, and streams the result in the browser or from compatible mobile and desktop players.

This template deploys the digest-pinned official DroppedNeedle v3.4.0 container as one StatefulSet, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, and five 1Gi ReadWriteOnce volumes. DroppedNeedle listens on HTTP port `8688`, serves the web UI and API through Sealos Ingress at `https://<app-host>.<Sealos domain>`, and stores its SQLite database, backups, cover cache, encryption key, plugins, drop-import staging files, and media library on persistent storage. The template provisions no external database, Redis, message broker, or object storage bucket.

Download clients and media servers remain separate services that you connect inside the web UI. The example deployment in live validation configured `/data/music` as the library folder, uploaded a WAV file, ran an incremental scan, and confirmed one album, one artist, and one track. Real-world requests also depend on your own slskd, SABnzbd, NZBGet, or Deemix instance and on outbound HTTPS access to metadata and artwork providers.

## Common Use Cases

- **Personal music request desk**: search MusicBrainz, request albums or tracks, and follow downloads from a single private dashboard.
- **Self-hosted library organization**: scan existing music, identify releases with MusicBrainz and AcoustID, preview tag and artwork changes, and review uncertain matches.
- **Multi-user music library**: give household members or friends Admin, Trusted, or User roles with approval queues and shared playlists.
- **Mobile and living-room playback**: expose OpenSubsonic and Jellyfin-compatible endpoints to apps such as Symfonium, Finamp, Feishin, Jellyify, Manet, and Music Assistant.
- **Private discovery and listening**: build weekly picks, daily mixes, radio, playlists, lyrics, scrobbling, and playback history without exposing the library to a third-party host.

## Dependencies for DroppedNeedle Hosting

The template bundles every DroppedNeedle application component: one StatefulSet, one application container, one ClusterIP Service, one TLS Ingress, one Sealos App entry, and five 1Gi ReadWriteOnce volume claims mounted at `/app/config`, `/app/cache`, `/app/plugins`, `/app/imports`, and `/data`. No external database, cache, message broker, object storage bucket, or SMTP provider is required for deployment, administrator setup, local library scanning, or browser playback.

Download requests require at least one external download client that you run and connect under **Settings → Download Client**: slskd, SABnzbd or NZBGet with Newznab indexers or Prowlarr, Deemix, or an installed plugin. The container needs outbound HTTPS access to MusicBrainz, Cover Art Archive, ListenBrainz, AcoustID, and optional metadata providers for catalog search, matching, artwork, and discovery. Live validation showed that temporary provider timeouts are logged while local library scanning and the rest of the application remain available.

### Deployment Dependencies

- [DroppedNeedle website](https://droppedneedle.com/) - Official product website, feature overview, and deployment entry
- [DroppedNeedle GitHub repository](https://github.com/DroppedNeedle/DroppedNeedle) - Source code, releases, issue tracker, and documentation
- [DroppedNeedle v3.4.0 quick start](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/README.md#quick-start) - Official Docker Compose, first-run, library, and client connection guidance
- [Official Docker Compose example](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docker-compose.example.yml) - Recommended ports, volumes, environment variables, and optional slskd sidecar
- [Official Dockerfile](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/Dockerfile) - Upstream image build, exposed port, and bundled runtime
- [Docker Hub image](https://hub.docker.com/r/droppedneedle/droppedneedle) - Published `droppedneedle/droppedneedle` images and tags
- [Configuration guide](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/configuration.md) - Environment variables, persisted folders, permissions, and settings locations
- [Download clients guide](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/download-clients.md) - slskd, SABnzbd, NZBGet, Deemix, and drop imports
- [Accounts and sign-in guide](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/accounts-and-sign-in.md) - Roles, first-admin setup, recovery codes, OIDC, and app passwords
- [Connect your music app](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/connect-your-app.md) - OpenSubsonic and Jellyfin-compatible server URLs and app passwords
- [Reverse proxy and security](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/reverse-proxy-and-security.md) - Trusted proxies, public address, HSTS, and content-security policy
- [Backups and restore](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/backups-and-restore.md) - In-app backups, restore commands, and the encryption key
- [Troubleshooting guide](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/troubleshooting.md) - Downloads, reverse proxy, disk space, sign-in, and startup issues
- [DroppedNeedle GitHub Issues](https://github.com/DroppedNeedle/DroppedNeedle/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, networking, persistent storage, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **DroppedNeedle StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, uses `fsGroup: 1000` with `OnRootMismatch`, enables `RuntimeDefault` seccomp, and mounts all five persistent claims.
- **Application container (`${{ defaults.app_name }}`)**: runs the digest-pinned official DroppedNeedle v3.4.0 image as non-root UID/GID `1000:1000`, listens on `8688/tcp`, runs database migrations and background jobs, serves the web UI and API, runs local scans, and streams live updates through `/api/v3/events/stream`. It uses `GET /health` for startup, readiness, and liveness checks.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` and forwarding to the container's `http` port (`8688/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the application Service, permits bodies up to `32m`, sets 64k client and proxy buffers plus enlarged header buffers, disables proxy buffering, uses HTTP/1.1 upstream proxying, configures 300-second read and send timeouts, and caches common image and script assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent volume `vn-appvn-config`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/app/config`. It stores `data_enc.key`, the key that seals saved secrets.
- **Persistent volume `vn-appvn-cache`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/app/cache`. It stores `library.db`, database backups, undo copies, cover art, metadata cache, and the served web UI.
- **Persistent volume `vn-appvn-plugins`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/app/plugins`. It preserves installed plugins across Pod replacement.
- **Persistent volume `vn-appvn-imports`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/app/imports`. It stages uploaded files that wait for matching.
- **Persistent volume `vn-data`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/data`. It holds the shared media parent, including the verified library folder `/data/music` and the configured slskd completions path `/data/slskd/complete`.

**Configuration:**

- **Image**: `docker.io/droppedneedle/droppedneedle:v3.4.0@sha256:1c49c2fffedd530b65535983c063623347306093637f248334389d7b5c112fa9`, pinned to DroppedNeedle v3.4.0.
- **Generated defaults**: `app_name` and `app_host` use the `droppedneedle-<random>` pattern and can be changed during deployment.
- **Template inputs**: none. The first administrator, library folders, download clients, roles, and application settings are configured inside the application after deployment.
- **Public and internal URLs**: the public entry is `https://<app_host>.<Sealos domain>`, generated from `app_host` and the Sealos domain and written to the App entry. The container binds `0.0.0.0:8688`; the Service exposes port `80` internally; the root Ingress terminates TLS and forwards HTTP, API, and SSE traffic.
- **Runtime settings**: `TZ=Asia/Shanghai`, `PUID=1000`, `PGID=1000`, `UMASK=027`, `PORT=8688`, `BIND_HOST=0.0.0.0`, `TRUSTED_PROXY_IPS=*`, `LOG_LEVEL=INFO`, and `SLSKD_DOWNLOADS_PATH=/data/slskd/complete`.
- **Persistence and first-boot behavior**: DroppedNeedle creates `data_enc.key` in `/app/config`, initializes SQLite at `/app/cache/library.db`, runs database migrations, and serves the web UI from `/app/cache/static`. Live validation confirmed startup logs reported completed migrations and `serving the web UI root=/app/cache/static`.
- **Health probes**: startup, readiness, and liveness probes call `GET /health` on port `8688`. Startup checks every 5 seconds with 60 failures allowed, readiness every 10 seconds with 6 failures allowed, and liveness every 30 seconds with 3 failures allowed.
- **Security context**: the Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, disabled privilege escalation, and all Linux capabilities dropped.
- **Administrator bootstrap**: a fresh instance returns `{"setup_required":true,"code_required":false}` from `/api/v3/auth/setup/status` and exposes `/setup` for creating the first administrator. After setup completes, the status changes to `setup_required: false` and later visits to `/setup` redirect to `/login`. No default administrator credentials are preseeded.
- **Live updates and reverse proxy behavior**: open tabs keep a long-lived connection to `/api/v3/events/stream` for now-playing, scan progress, and download updates. The Ingress disables proxy buffering and uses HTTP/1.1 with 300-second timeouts. Live validation confirmed an authenticated response with HTTP `200`, `text/event-stream`, `x-accel-buffering: no`, and `stream.hello`, `downloads.changed`, and `activity.changed` events.
- **Download and discovery integrations**: DroppedNeedle connects to slskd over its HTTP API and supports SABnzbd, NZBGet, Deemix, Newznab indexers, Prowlarr, plugins, and drop imports. Catalog search, identification, artwork, lyrics, and discovery use outbound HTTPS providers such as MusicBrainz, Cover Art Archive, ListenBrainz, AcoustID, and optionally Plex, Jellyfin, Navidrome, Last.fm, Spotify, YouTube, Ticketmaster, and Skiddle.
- **Library behavior**: the verified library root `/data/music` was saved with the label `Sealos Music`; an uploaded 16KB WAV file was identified by an incremental scan as one album, one artist, and one track with WAV format detection. DroppedNeedle never renames or retags existing files unless library management is previewed and explicitly applied.
- **Reverse proxy trust**: `TRUSTED_PROXY_IPS=*` trusts the Sealos Ingress layer, which supplies the browser Host and forwarded protocol headers. If you place another reverse proxy in front of Sealos Ingress, preserve `Host`, `X-Forwarded-Proto`, and unbuffered streaming for `/api/v3/events/stream`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| DroppedNeedle application container | 100m | 1 | 12Mi | 128Mi | 1Gi at `/app/config`, 1Gi at `/app/cache`, 1Gi at `/app/plugins`, 1Gi at `/app/imports`, and 1Gi at `/data` |

Live Sealos validation on 2026-12-16 exercised cold startup, first-admin setup, logout and login, library folder configuration, incremental WAV scanning, settings save, authenticated SSE streaming, and a 72-second stability window. The `500m / 128Mi` profile completed the full workflow with zero OOM kills and about `106Mi` memory use, yet recorded `13/81` (`16.0%`) cumulative CFS throttled periods, above the 10% CPU acceptance limit. The final `1 / 128Mi` limit with `100m / 12Mi` requests reached Ready about 2 seconds after container start, recorded `5/459` (`1.09%`) cumulative CFS throttled periods, peaked at about `106Mi` cgroup memory, and finished with zero restarts and zero OOM kills.

## Why Deploy DroppedNeedle on Sealos?

- **One-click complete stack**: deploy the StatefulSet, Service, TLS Ingress, App entry, and all five persistent volumes from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate ready for the browser player, API, and long-lived SSE updates.
- **Persistent self-hosted state**: keep the encryption key, SQLite database, backups, plugins, imports, and media library on Kubernetes persistent volumes.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, Service, Ingress, and PVCs in Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and storage through resource cards as the music library and user count grow.
- **Security-focused defaults**: use a digest-pinned image, non-root runtime, dropped capabilities, disabled privilege escalation, seccomp, masked ServiceAccount tokens, and managed TLS.
- **Canvas and AI dialog**: review container health, logs, resource usage, SSE behavior, and storage consumption from the Sealos workspace.
- **Portable music ecosystem**: serve the same library to the web player, desktop apps, mobile Subsonic clients, Jellyfin apps, and home automation music servers.

## Deployment Guide

1. Open the [DroppedNeedle template](https://sealos.io/products/app-store/droppedneedle) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or supply valid alternatives. The template requires no additional inputs, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVCs, Service, Ingress, and container logs.
4. Wait for the Pod to report `1/1 Running`, all five PVCs to report `Bound`, and restarts to remain at zero. Open `https://<app-host>.<Sealos domain>` and confirm DroppedNeedle opens the administrator setup page.
5. Create the first administrator at `/setup`. Choose a strong password of at least eight characters, then complete or skip the guided setup checklist.
6. Sign out and sign back in at `/login` to confirm the saved credentials. Add additional people under **Settings → Users** and assign Admin, Trusted, or User roles.
7. Open **Settings → Library**, add `/data/music` as a library folder, and click **Scan for changes**. Upload or place audio under `/data/music` first if the folder is empty.
8. Open **Settings → Download Client** to connect an external slskd, SABnzbd, NZBGet, or Deemix service, then click **Test connection** and save.
9. Review container logs, resource cards, SSE connectivity, and PVC usage in Canvas before relying on the deployment for production library management.

## Login and First Access

The public entry is `https://<app-host>.<Sealos domain>`. A fresh deployment has no preseeded account. The first visitor creates the administrator at `/setup`, and that account becomes the Admin role. Live validation used this flow to create the administrator, finish onboarding, configure a library folder, save settings, sign out, and sign back in through `/login`.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>/setup`.
2. Choose an administrator username and a password of at least eight characters, then submit the form.
3. Complete or skip the setup guide, which checks for common local client paths and mounted library folders.
4. Open **Settings → Library**, add `/data/music`, and run **Scan for changes**.
5. Sign out from the account menu and sign back in at `/login` to verify the credentials.
6. Add other users under **Settings → Users**. Admins manage settings and approve User requests; Trusted users manage curation and drop imports; Users submit requests that wait for approval.

To let an administrator create a password recovery code for another account, open **Settings → Users** and use the recovery action for that user. The one-time code works for 15 minutes and is entered through **Forgot password?** on the sign-in page.

If no administrator can sign in, stop the server and run the upstream recovery tool against the same `/app/config` and `/app/cache` volumes, for example:

```bash
droppedneedle-tool recovery-code --list-admins
droppedneedle-tool recovery-code <username>
```

The command refuses to run while DroppedNeedle is active. In Kubernetes, scale the StatefulSet down, run the command in a temporary Pod using the same image and PVCs, and scale the StatefulSet back to one replica afterward. The generated code is valid for 15 minutes, works once, and is used with **Forgot password?** at `/login`. Anyone with access to the data volumes can run this command, so protect `/app/config` and `/app/cache` as sensitive credentials.

## Using DroppedNeedle

- **Configure download clients**: open **Settings → Download Client** and add an external slskd, SABnzbd, NZBGet, or Deemix instance. Click **Test connection** before saving. The template provides no download client container.
- **Build the library**: add `/data/music` under **Settings → Library**, place audio files there, and click **Scan for changes**. The verified incremental scan detected a WAV file as one album, one artist, and one track.
- **Request music**: search the catalog from the top search bar, open an artist or album, and choose **Request**. Approved downloads appear on the Downloads page and update live through `/api/v3/events/stream`.
- **Manage tags and artwork**: open **Settings → Library** to configure Library Management profiles, preview file and tag changes, and apply or undo changes after review.
- **Discover and play**: use Home, Discover, library browsers, playlists, Daily Mixes, radio, and the queue player. Playback and library stats remain available to signed-in users even when external recommendation providers time out.
- **Use external players**: enable OpenSubsonic and Jellyfin-compatible APIs under **Settings → Connect Apps**, create an app password under **Profile → Connect Apps**, and enter `https://<app-host>.<Sealos domain>/subsonic` or `/jellyfin` in the player.
- **Health and API checks**: `GET /health` returns HTTP `200`. Anonymous `GET /api/v3/library/stats` and `/api/v3/events/stream` return HTTP `401`; a missing API route returns HTTP `404`. Authenticated SSE returns `text/event-stream` with `x-accel-buffering: no`.
- **Backups and restore**: open **Settings → Backups** for in-app backup controls, and keep `/app/config/data_enc.key`, `/app/cache/backups`, and `/data` together. The encryption key is required to read the backed-up database.

## Scaling

Keep the DroppedNeedle StatefulSet at one replica. The application uses a single SQLite database at `/app/cache/library.db` plus five ReadWriteOnce volumes (`/app/config`, `/app/cache`, `/app/plugins`, `/app/imports`, and `/data`), so multiple replicas cannot safely share the persistent state. Launchpad's minimum and maximum replica annotations are fixed to `1` to match this topology.

Use the container resource card for vertical scaling and keep values on the Sealos resource ladder. The verified profile is requests `100m / 12Mi` and limits `1 / 128Mi`. A `500m` CPU limit completed the functional flow with zero OOM kills but recorded `16.0%` cumulative CFS throttling; `1` CPU brought throttling down to `1.09%` with about `106Mi` peak memory. After changing resources, repeat cold startup, login, a scan, and at least 60 seconds of stability checks while inspecting `kubectl top`, `/sys/fs/cgroup/cpu.stat`, OOM events, and restart count.

As the library, cover cache, and backups grow, expand the 1Gi `vn-data` claim first and then `vn-appvn-cache` as needed. The plugins and imports claims usually need more room only when you install many plugins or stage large uploads; `vn-appvn-config` holds a small encryption key. Use a storage class that supports volume expansion, or create a larger replacement claim and restore the data before switching the StatefulSet.

## Troubleshooting

### Saves return `403 Origin not allowed` or login cookies behave incorrectly

DroppedNeedle accepts writes only from the public address it believes it is served at. Sealos Ingress supplies the browser Host and forwarded protocol headers, and the template sets `TRUSTED_PROXY_IPS=*` so those headers are trusted. If you add another proxy or a custom domain that rewrites or hides HTTPS, preserve `Host` and `X-Forwarded-Proto`. When saving is still refused, open **Settings → Security → Public address** and enter the exact browser address, such as `https://<app-host>.<Sealos domain>`. If the UI cannot save because every write is refused, stop the server and run `droppedneedle-tool public-address https://<app-host>.<Sealos domain>` against the same volumes, then restart.

### Live updates stop appearing until the page is reloaded

The web UI keeps one long-lived connection to `/api/v3/events/stream`. The template Ingress disables proxy buffering, uses HTTP/1.1, and sets 300-second read and send timeouts. Verify the Service, Ingress, and Pod, then inspect the authenticated stream and logs:

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i -N --max-time 5 'https://<app-host>.<Sealos domain>/api/v3/events/stream'
```

Anonymous requests return HTTP `401`. A signed-in browser receives HTTP `200`, `text/event-stream`, `x-accel-buffering: no`, and initial stream events. If a custom proxy sits in front of Sealos, disable response buffering and compression for this route and preserve long-lived HTTP/1.1 connections.

### Pod restarts, OOMs, or logs report low disk space

The initial `500m / 128Mi` profile completed all tested actions with no OOM kills, yet exceeded the 10% CFS throttling threshold. The verified profile uses `1` CPU and `128Mi` memory, with `100m / 12Mi` requests. Check live consumption, termination reasons, CPU throttling, and memory events:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

DroppedNeedle checks free space every five minutes across its data, cache, imports, and library folders. Live validation logged a low-space warning because every template claim starts at 1Gi; expand `vn-data` and `vn-appvn-cache` as the library and backups grow. Keep the database on a local persistent filesystem that supports SQLite locking, `fsync`, and atomic replacement.

### MusicBrainz, artwork, or discovery requests time out

DroppedNeedle uses outbound HTTPS for catalog search, album matching, artwork, lyrics, scrobbling, and discovery. Live validation showed temporary timeouts to some providers while `/health`, login, local scanning, settings, and SSE remained healthy. Check connectivity from the Pod and inspect Diagnostics:

```bash
kubectl exec -n <namespace> <app-pod> -- curl -I --max-time 10 https://musicbrainz.org/
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'timeout|provider|musicbrainz'
```

Open **Settings → Diagnostics** to review recent provider failures and background jobs. Existing local library files, playback, and custom download clients keep working while external providers are unreachable. Configure `CONTACT_EMAIL` only when you need a custom contact address for heavy MusicBrainz usage.

### Download requests finish in the client but never enter the library

DroppedNeedle writes files into `/data/music` and reads completed downloads from `/data/slskd/complete` by default. In **Settings → Download Client**, verify the client URL, API key, and download path with **Test connection**, and confirm the client writes completions where the Pod can see them. For slskd, mount and share at least one folder; Soulseek restricts clients that share nothing. Check logs for path or permission errors:

```bash
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'slskd|download|import|permission'
kubectl exec -n <namespace> <app-pod> -- ls -la /data/music /data/slskd/complete
```

Keep `PUID=1000`, `PGID=1000`, and `fsGroup: 1000` aligned with volume ownership. Restore the verified path values if a custom deployment changes them.

### Administrator access is lost or the server refuses to start

Use **Forgot password?** at `/login` with a one-time recovery code created under **Settings → Users** or by `droppedneedle-tool recovery-code <username>`. If no administrator can sign in, scale the StatefulSet to zero, run the recovery helper in a temporary Pod with the same image and `/app/config` and `/app/cache` claims, capture the code, and scale back to one replica. The code expires after 15 minutes and works once.

If the Pod stops with an error about the encryption key, confirm that `/app/config/data_enc.key` is present and belongs to the same database as `/app/cache/library.db`. Startup log messages about `lost+found` while scanning `/app/plugins` are harmless filesystem entries; installed plugin manifests remain usable.

### Getting help

- [DroppedNeedle troubleshooting guide](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/troubleshooting.md)
- [DroppedNeedle configuration reference](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/docs/configuration.md)
- [DroppedNeedle GitHub Issues](https://github.com/DroppedNeedle/DroppedNeedle/issues)
- [DroppedNeedle Discord](https://discord.gg/B5suDg7gu2)
- [Sealos documentation](https://sealos.io/docs)

## License

DroppedNeedle is licensed under the [GNU Affero General Public License v3.0](https://github.com/DroppedNeedle/DroppedNeedle/blob/v3.4.0/LICENSE). The official container image bundles FFmpeg under the LGPL, along with Rust crates, a sound-analysis model, and web UI packages; license notices and upstream source details are included inside the image under `/usr/share/doc/droppedneedle/` and `/usr/share/doc/ffmpeg/`. Review the upstream license before modifying, redistributing, or offering the service over a network.
