# Deploy and Host Soundsible on Sealos

Soundsible is a self-hosted music service with catalog search, local library discovery, playlists, favourites, lyrics, podcasts, Auto DJ mixing, and multi-user accounts. This Sealos template runs the official pinned `0.51.0` image as one StatefulSet replica with five `1Gi` ReadWriteOnce volumes, a public HTTPS address at `/player/`, and required `admin_username` and `admin_password` inputs.

![Soundsible official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/soundsible/website-screenshot.webp)

## About Hosting Soundsible

The template creates one Soundsible StatefulSet, one `bootstrap-owner-password` init container, five `1Gi` ReadWriteOnce claims on `openebs-backup`, one ClusterIP Service, one TLS Ingress, one ConfigMap, and one Sealos App entry. The Python and FFmpeg application listens on port `5005` and serves `/player/`, `/api/*`, the health endpoint, and the bundled web player from one container. The App entry opens the `/player/` route directly.

All runtime state stays on the five claims: `/config` stores configuration, accounts, sessions, per-user libraries, and playlists; `/data` stores queues, import jobs, telemetry, and preserved artwork; `/cache` stores rebuildable media and preview caches; `/logs` is mounted for runtime logs; and `/music` stores the local music library. The image includes an Auto DJ model, FFmpeg, and the compiled web player, so no external database, Redis, message queue, or ObjectStorageBucket is required.

Live validation on Sealos confirmed the first-boot bootstrap, login, wrong-password rejection, authenticated library access, discovery settings reads and updates, playlist creation, password change and restoration, account administration, Pod replacement persistence, and clean main-container logs. The cluster could not complete outbound HTTPS requests to YouTube during validation: the YouTube search route returned HTTP `500` with `ConnectionResetError(104, 'Connection reset by peer')`, while local login, library, playlists, settings, and persistence continued to work.

## Common Use Cases

- **Personal music hub across devices**: Stream a self-hosted library from a phone, desktop, or browser through a public HTTPS address.
- **Local collection and playlist management**: Keep playlists, favourites, listening history, and discovery preferences together on persistent storage.
- **Household and small-team listening**: Create separate admin and member accounts with individual libraries, playlists, and queues over one shared music collection.
- **Private lab media server**: Run a compact `1`-replica StatefulSet with local music storage and no external database dependency.
- **Centralized music discovery and import**: Use the player's discovery and import tools alongside a local `/music` collection; acquisition features depend on outbound internet access.

## Dependencies for Soundsible Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `2` CPU and `128Mi` memory limits, plus `1Gi` permanent storage for each of the five claims.
- Five `1Gi` ReadWriteOnce claims on the `openebs-backup` StorageClass, mounted at `/config`, `/data`, `/cache`, `/logs`, and `/music`.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination.
- Required `admin_username` and `admin_password` inputs for the initial administrator account; `admin_password` must be non-empty.
- A modern browser with JavaScript enabled for `/player/`.
- Outbound HTTPS access from the Pod to YouTube for search and audio acquisition, Deezer and MusicBrainz for metadata, LRCLIB and lrc.red for lyrics, and Apple for podcast search. Region-restricted or rate-limited YouTube requests may also require yt-dlp cookies or an outbound proxy.

### Deployment Dependencies

- [Soundsible official website](https://arzuparreta.github.io/soundsible.github.io/) - Product overview, screenshots, downloads, and documentation entry points.
- [Soundsible GitHub repository](https://github.com/Arzuparreta/soundsible) - Source code, release history, issues, and project documentation.
- [Soundsible v0.51.0 README](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/README.md) - Feature overview, privacy boundaries, and upstream external-service list.
- [Official Docker guide](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/DOCKER.md) - Published GHCR image, five named volumes, health endpoint, and container operating notes.
- [Official configuration guide](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/CONFIGURATION.md) - Runtime variables, storage backends, accounts, sessions, and data paths.
- [Official FAQ](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/FAQ.md) - Common operational questions and deployment guidance.
- [Official Docker Compose file](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/compose.yaml) - Published image, port `5005`, five volumes, health check, and baseline environment variables.
- [Official Dockerfile](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/Dockerfile) - Python 3.13 runtime, FFmpeg, UID/GID `1000`, Auto DJ model, and compiled web assets.
- [Soundsible v0.51.0 release](https://github.com/Arzuparreta/soundsible/releases/tag/v0.51.0) - Release notes and version history.
- [Soundsible GitHub issues](https://github.com/Arzuparreta/soundsible/issues) - Upstream bug reports and support requests.
- [MIT License](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/LICENSE) - Upstream license terms.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/soundsible`)**: Defines the English and Chinese metadata, official website, GitHub repository, icon, screenshot, category `tool`, generated `app_name` and `app_host`, and the required `admin_username` and `admin_password` inputs.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the `owner-password.py` bootstrap script and mounts it read-only at `/bootstrap/owner-password.py` in the init container.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations set to `1`, a stable StatefulSet identity, the tested resource annotation, and one application container named after the generated app name.
- **First-boot init container (`bootstrap-owner-password`)**: Runs the pinned application image with `PYTHONPATH=/app`, mounts `/config` and `/data`, calls `ensure_multiuser_layout()`, and converts the initial passwordless `owner` administrator into the supplied `admin_username` with `admin_password`. Later runs leave stored accounts untouched.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/arzuparreta/soundsible:0.51.0@sha256:ba62697034df1257f0000016703c3d3e0c635e7e216fc9ee5afd9cc3aff71ede`, listens on `5005/tcp` with the named `http` port, serves the web player and API, and mounts all five persistent paths.
- **Persistent volume claims (`vn-config`, `vn-data`, `vn-cache`, `vn-logs`, `vn-music`)**: Each `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce from `openebs-backup` and mounts at `/config`, `/data`, `/cache`, `/logs`, and `/music`; the StatefulSet creates five claims per deployment.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `5005`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, `64k` header and proxy buffers, 300-second read and send timeouts, and 30-day caching for scripts, styles, GIFs, JPEGs, and PNGs.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links `https://<app-host>.<Sealos domain>/player/` and the GitHub-hosted `logo.png` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet with one Pod, five `1Gi` PVCs, one ConfigMap, one Service, one Ingress, and one App entry. The template creates no Job, Secret, KubeBlocks cluster, Redis, database workload, or ObjectStorageBucket.

**Configuration:**

- **Image and environment**: Pins `ghcr.io/arzuparreta/soundsible:0.51.0@sha256:ba62697034df1257f0000016703c3d3e0c635e7e216fc9ee5afd9cc3aff71ede` with `imagePullPolicy: IfNotPresent`. Sets `SOUNDSIBLE_HTTPS_URL`, `SOUNDSIBLE_ALLOWED_ORIGINS`, and `SOUNDSIBLE_SOCKET_CORS_ORIGINS` to the generated HTTPS origin, `SOUNDSIBLE_YT_SEARCH_SOURCE=youtube`, `SOUNDSIBLE_PREVIEW_CACHE_MB=2048`, and `SOUNDSIBLE_COMMUNITY_DISABLED=false`. No container `TZ` is set.
- **Initial administrator input**: `admin_username` is required and accepts 2-32 characters using letters, digits, dot, dash, or underscore, starting with a letter or digit. `admin_password` is required and must be non-empty. On first boot, the init container renames the single passwordless `owner` admin to `admin_username` and assigns `admin_password`. The bootstrap condition is false once that account has a password, so later input edits do not overwrite the stored credential.
- **Generated addresses and replicas**: `app_name` and `app_host` default to `soundsible-${{ random(8) }}`. The App URL and Ingress host derive from `app_host` and `SEALOS_CLOUD_DOMAIN`; StatefulSet minimum and maximum replicas are fixed at `1`.
- **First-boot storage mode**: The upstream container skips the native setup wizard and writes `/config/config.json` with `provider: local`, `endpoint: /music`, `watch_folders: [/music]`, `cache_location: /cache`, `cache_max_size_gb: 50`, and `quality_preference: high`. The native setup page offers local disk, NAS, Cloudflare R2, and Backblaze B2, while its generic S3 provider remains unimplemented; this template provisions no object storage bucket and uses the five persistent claims.
- **Persistence layout**: `/config` stores `config.json`, `instance.db` and its WAL files, `loudness.sqlite3`, `music_dir.json`, `output_dir`, and per-user accounts, libraries, and playlists. `/data` stores queues, import jobs, telemetry, and artwork; `/cache` stores covers, previews, and DJ analysis; `/logs` is the mounted log directory; `/music` stores imported/downloaded audio and local library metadata.
- **Authentication and sessions**: Successful login sets a 90-day HttpOnly `sb_session` cookie whose server-side session is stored as a hash in `/config/instance.db`. Unauthenticated `GET /api/library` returns HTTP `401`; a wrong password returns HTTP `401`; a correct login returns HTTP `200`; unknown API routes return HTTP `404`. `SOUNDSIBLE_ADMIN_TOKEN` is unset, and normal browser authentication uses the multi-user session cookie.
- **Password change and account APIs**: `POST /api/auth/password` requires the signed-in user's current password, returns HTTP `403` when it is wrong, rotates other sessions, and sets a fresh session cookie. Admin users manage accounts through `GET|POST /api/users`, `PATCH|DELETE /api/users/<id>`, `POST /api/users/<id>/password`, sessions, and invite links under `/api/invites`.
- **Health probes**: Startup, readiness, and liveness call `GET /api/health` on the named `http` port. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod runs as non-root UID/GID/fsGroup `1000` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`. Both init and main containers apply the restricted security context.
- **Outbound integrations**: YouTube supplies search and audio acquisition, Deezer and MusicBrainz supply metadata, LRCLIB and lrc.red supply lyrics, and Apple supplies podcast search. In live Sealos validation, the Pod's YouTube request failed with `ConnectionResetError(104, 'Connection reset by peer')` and the search route returned HTTP `500`. Local library, playlists, settings, login, and persistence remain usable without that outbound call.
- **Cache and community switches**: `SOUNDSIBLE_PREVIEW_CACHE_MB=2048` sets the preview cache budget, and `SOUNDSIBLE_COMMUNITY_DISABLED=false` leaves community endpoints available in the upstream server. Scrobbling and Live rooms remain off until configured through the application.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Soundsible StatefulSet | 200m | 2 | 12Mi | 128Mi | 5 × 1Gi ReadWriteOnce |
| `bootstrap-owner-password` init container | 50m | 500m | 12Mi | 128Mi | Uses `/config` and `/data` claims |

Live Sealos tuning on 2026-12-18 rejected `500m / 128Mi` with a `0.5243`-core sampled peak and `20.93%` CFS throttling, and rejected `1 / 128Mi` with a `0.9861`-core peak that exceeded the 70% CPU headroom bound. The selected `2 / 128Mi` profile with `200m / 12Mi` requests completed cold start, login, library and discovery settings reads and updates, playlist creation and deletion, missing-route checks, and a 71-second stability window with a `1.0151`-core sampled peak (`50.8%` of the limit), `0%` CFS throttling, a `90.78Mi` memory peak, zero OOM kills, and zero restarts. The init container passed cold execution at its `500m / 128Mi` limit with `50m / 12Mi` requests.

## Why Deploy Soundsible on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, HTTPS, and operations layer for a self-hosted personal music service:

- **One-click deployment**: Create the StatefulSet, five persistent claims, ConfigMap, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS access**: Receive a certificate-backed hostname for the player, API, and realtime connections without maintaining a separate ingress controller.
- **Persistent storage**: Keep configuration, accounts, playlists, caches, logs, and local music on managed claims that survive Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `200m / 12Mi` requests and `2 / 128Mi` limits, then increase CPU, memory, or individual claims as your library grows.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same workspace and resource cards.

## Deployment Guide

1. Open the [Soundsible template](https://sealos.io/products/app-store/soundsible) and click **Deploy Now**.
2. Enter a required `admin_username` (2-32 characters, starting with a letter or digit, using letters, digits, dot, dash, or underscore) and a non-empty `admin_password`. Keep the generated application name and public host or choose your own.
3. Submit the deployment. A typical deployment completes in 2-3 minutes.
4. Open Canvas after deployment to follow the StatefulSet, `bootstrap-owner-password` init container, Pod, five PVCs, ConfigMap, Service, Ingress, and App resources while the image is pulled and the claims bind.
5. Wait for the init container to complete, the Pod to report `1/1 Running` with zero restarts, and all five PVCs to report `Bound`.
6. Open the App card or generated `https://<app-host>.<Sealos domain>/player/` address.
7. Sign in at `/player/` with the `admin_username` and `admin_password` supplied during deployment.
8. Confirm that Home, Discover, Playlists, Settings, and Account load, create a playlist to verify writes, inspect the Pod log for repeated errors, and establish a backup routine for `/config`, `/data`, and `/music`.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/player/`. The template ships no fixed default username or password. On first boot, `bootstrap-owner-password` takes the sole passwordless `owner` account created by the application and sets its username and password from the required deployment inputs.

1. Open `https://<app-host>.<Sealos domain>/player/`.
2. Enter the `admin_username` specified during deployment and its `admin_password`, then choose **Sign in**.
3. A wrong credential stays on the sign-in page and returns HTTP `401`. A successful login sets a 90-day HttpOnly `sb_session` cookie and opens the player with administrator access.
4. Open **Settings → Account** to change the account name, username, or password, or to manage other users. Changing the password requires the current password; a wrong current password returns HTTP `403`, and a successful change rotates other sessions and issues a new cookie.
5. The first-boot bootstrap runs only while the sole `owner` account has no password. Editing `admin_username` or `admin_password` after the first successful boot leaves the stored account unchanged.

Use **Settings → Account → People** to manage accounts. An administrator can click **Add someone**, **Create invite link** (single-use, valid for 7 days), **Set password**, **Enable**, **Disable**, and **Delete**. Resetting another user's password from **People** signs that user out everywhere; deleting an account removes that person's library, playlists, and history while leaving shared audio files under `/music`.

If the administrator password is forgotten, reset it through the upstream account CLI. At the default `128Mi` memory limit, starting an additional Python process inside the running Pod was observed to trigger `OOMKilled` (`exit code 137`), so raise the memory limit temporarily to `256Mi`, run the command, and restore `128Mi` afterward:

```bash
kubectl -n <namespace> patch statefulset <app-name> --type=strategic -p '{"spec":{"template":{"spec":{"containers":[{"name":"<app-name>","resources":{"limits":{"memory":"256Mi"}}}]}}}}'
kubectl -n <namespace> rollout status statefulset/<app-name>
kubectl -n <namespace> exec -it statefulset/<app-name> -- \
  python -c 'from shared.identity.users_cli import main; import sys; raise SystemExit(main(sys.argv[1:]))' \
  passwd <username>
kubectl -n <namespace> patch statefulset <app-name> --type=strategic -p '{"spec":{"template":{"spec":{"containers":[{"name":"<app-name>","resources":{"limits":{"memory":"128Mi"}}}]}}}}'
```

The command prompts for the new password twice when `--password` is omitted. For automation, pass `--password '<new-password>'` after the username; keep the value out of shell history. The account CLI was validated with `list`, `create`, `passwd`, and `delete` at a `256Mi` limit.

## Using Soundsible

### Library, discovery, and playlists

After login, the player opens **Home** with navigation for **Discover**, **Library**, **Playlists**, **Podcasts**, **Live**, **Downloads**, **Settings**, and **Account**. Live validation opened Home, Discover, Playlists, Settings, and Account, read and updated discovery settings, created the playlist `Sealos QA Mix`, restarted the Pod, and confirmed that the account, login, and playlist survived. The upstream interface also documents Spotify and Apple Music library imports; live validation covered local playlist creation, settings, and persistence.

The container automatically configures `/music` as a local library provider on first boot. Place supported audio under `/music` through Kubernetes storage access if you want to seed an existing collection, then use the library scan action in the interface. Playlists, favourites, account settings, and library indexes persist on `/config`, while `/music` holds the shared audio files.

### External music services

Soundsible uses YouTube for catalog search and audio acquisition, Deezer and MusicBrainz for metadata, LRCLIB and lrc.red for lyrics, and Apple for podcast search. The Pod must resolve these hosts and complete outbound HTTPS requests. In the Sealos validation environment, a YouTube search for `Daft Punk` returned HTTP `500` with `ConnectionResetError(104, 'Connection reset by peer')`; the Pod log recorded the outbound failure. Local login, library reads, playlists, discovery settings, and persistence remained healthy. If your cluster blocks or resets a provider, configure a permitted outbound proxy or, where supported by upstream, supply yt-dlp cookies in the administrator settings.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/library
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/definitely-missing
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress,configmap
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

`/api/health` returns HTTP `200` with `status: healthy`, `ffmpeg.available: true`, and version `0.51.0` when the Pod is ready. Unauthenticated `GET /api/library` returns `401`, and an unknown API path returns `404`; these responses are normal. Healthy startup logs include `SOUNDSIBLE ONLINE`, `API: Core services initialized successfully`, and requests to `/api/health` returning `200`. Investigate repeated tracebacks, outbound connection resets during acquisition, OOM kills, or restarts.

## Data Persistence and Backups

| Claim | Mount | Stored data | Backup priority |
| --- | --- | --- | --- |
| `vn-config` | `/config` | `config.json`, `instance.db` and WAL files, accounts, sessions, per-user libraries, playlists, favourites, `loudness.sqlite3`, `music_dir.json`, `output_dir` | Critical |
| `vn-data` | `/data` | Download and import queues, jobs, telemetry, preserved artwork and artwork index | Important |
| `vn-cache` | `/cache` | Covers, previews, media cache, and DJ analysis cache | Rebuildable |
| `vn-logs` | `/logs` | Runtime log directory reported by the application | Optional |
| `vn-music` | `/music` | Imported and downloaded audio, local library metadata, temporary files, and shared tracks | Critical when it holds the only audio copy |

Each claim requests `1Gi` ReadWriteOnce from `openebs-backup`. Deleting the StatefulSet Pod leaves the claims intact; deleting the claims or deploying with a new `app_name` creates a fresh empty instance. Reusing the same `app_name` in the same namespace reconnects the existing claims.

For a consistent backup, quiesce writes or take a storage volume snapshot of `/config`, `/data`, and `/music` together. Copying a live SQLite database directly can miss transactions held in `instance.db-wal`; stop application writes or use a consistent SQLite backup before archiving `/config`. Back up `/music` separately whenever it contains the only copy of uploaded or downloaded audio. Treat backups as sensitive because `/config` contains password hashes, session hashes, and potentially third-party integration credentials.

## Scaling

This template intentionally fixes Soundsible to one replica through `spec.replicas: 1` and matching Launchpad min/max annotations. The application uses SQLite databases under `/config` and five ReadWriteOnce volumes, including a shared `/music` library, so running multiple Pods would split account state and compete for local storage. Scale vertically by changing CPU, memory, or PVC sizes while keeping one replica.

Adjust the StatefulSet through the Sealos resource card or `kubectl set resources`, changing one Sealos ladder step at a time. The measured low-load baseline is `requests: cpu 200m, memory 12Mi` and `limits: cpu 2, memory 128Mi`. The `500m / 128Mi` tier recorded `20.93%` CFS throttling, and `1 / 128Mi` peaked at `0.9861` cores beyond the 70% headroom target; the selected `2 / 128Mi` tier passed a 71-second stability window with `0%` throttling, `90.78Mi` memory peak, zero OOM kills, and zero restarts. Raise memory to `256Mi` or higher for heavy concurrent use, large library imports, or temporary CLI administration, then re-run a 60-second stability check and confirm zero OOM kills and restarts.

Each of the five claims starts at `1Gi`. Grow `/music` first when storing a large local collection, `/config` as accounts, playlists, and databases grow, and `/data` if import jobs or preserved artwork accumulate. `/cache` can be cleared when the application is stopped because covers, previews, and DJ analysis are rebuildable. Back up before expanding a claim and confirm whether `openebs-backup` supports online volume expansion; otherwise restore the backup into a larger claim.

## Troubleshooting

### Sign-in fails or the administrator password is lost

Confirm the username and password match the required deployment inputs. The init container applies those inputs only while the sole `owner` account has no password; later changes to the template inputs leave the database credential unchanged. If another administrator account exists, open **Settings → Account → People** and use **Set password**. For the owner account, temporarily raise the memory limit to `256Mi` and run the account CLI shown in **Login and Access**, then restore `128Mi` and sign in again. A wrong password returns HTTP `401`; a wrong current password on password change returns HTTP `403`.

### YouTube search or audio acquisition returns HTTP 500

The Pod needs outbound HTTPS access to YouTube. On 2026-12-18, the Sealos Pod logged `ConnectionResetError(104, 'Connection reset by peer')` and returned HTTP `500` for YouTube search. Check cluster egress policy, DNS, proxy configuration, and upstream service availability:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -- \
  python -c "import urllib.request; print(urllib.request.urlopen('https://www.youtube.com/', timeout=10).status)"
```

This command creates a second Python process and requires the temporary `256Mi` memory limit described above. If outbound access is blocked, allow the required hosts or configure a proxy; local login, playlists, settings, and already-downloaded music continue to work offline.

### Pod is OOMKilled, restarts, or shows CPU throttling

Inspect the Pod events and last container state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

Restore the tested baseline of `requests: cpu 200m, memory 12Mi` and `limits: cpu 2, memory 128Mi`. At `128Mi`, an extra Python CLI process triggered `OOMKilled`; use a temporary `256Mi` limit for CLI work and restore `128Mi` afterward. Lower CPU limits caused measurable throttling during cold start, so keep `2` CPU for the baseline. If future workloads need more headroom, raise one ladder step at a time and repeat a 60-second stability window.

### Large uploads fail or requests time out

The Ingress sets `proxy-body-size: 32m` and 300-second read/send timeouts. Browser or API uploads above `32m` are rejected by the proxy. Reduce the file size, place large audio files directly into the `/music` claim through Kubernetes storage access, or deliberately raise `nginx.ingress.kubernetes.io/proxy-body-size` and retry with adequate memory. Keep the Ingress TLS redirect enabled when exposing the player publicly.

### Player assets or realtime updates fail after changing the hostname

The template sets `SOUNDSIBLE_HTTPS_URL`, `SOUNDSIBLE_ALLOWED_ORIGINS`, and `SOUNDSIBLE_SOCKET_CORS_ORIGINS` to the generated HTTPS origin so browser API and Socket.IO connections pass CORS checks. If you change the hostname or Ingress manually, update all three environment variables to the new HTTPS origin, restart the StatefulSet, and confirm that `/api/health`, `/player/`, and discovery updates load without CORS errors.

### PVCs stay Pending or data disappears after redeployment

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-config-<app-name>-0
```

Confirm that `openebs-backup` exists and all five claims are `Bound`. The Pod runs as UID/GID/fsGroup `1000`; keep that identity when customizing security settings so `/config`, `/data`, `/cache`, `/logs`, and `/music` remain writable. Changing `app_name` creates a new empty set of claims; reuse the same `app_name` in the same namespace to reconnect existing data. Delete claims only after a verified backup.

### Getting Help

Review the [official website](https://arzuparreta.github.io/soundsible.github.io/), [v0.51.0 README](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/README.md), [Docker guide](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/DOCKER.md), [configuration guide](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/docs/CONFIGURATION.md), and [GitHub issues](https://github.com/Arzuparreta/soundsible/issues). When reporting an issue, include the template name, image digest, Pod status, recent redacted logs, PVC state, the exact failing route, and whether YouTube or other outbound services are reachable from the cluster.

## License

Soundsible is released under the [MIT License](https://github.com/Arzuparreta/soundsible/blob/v0.51.0/LICENSE), copyright 2026 Arzuparreta. Review the upstream license and the terms of any external media service, import source, or proxy you connect before redistributing or using this template in production.
