# Deploy and Host Gonic on Sealos

Gonic is a lightweight, self-hosted music streaming server written in Go. It implements the Subsonic API, scans a local music library, transcodes audio on the fly with the bundled ffmpeg, and provides a small web administration console. This Sealos template runs Gonic 0.23.0 with separate 1Gi volumes for application data and music, plus managed HTTPS access.

![Gonic web administration console](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gonic/website-screenshot.webp)

## About Hosting Gonic

Gonic runs as a single StatefulSet with one Go container and a short BusyBox init job. The server listens on port `4747`, keeps its SQLite database, artwork, transcodes, playlists, and podcast data under `/data`, and reads audio files from `/music`. The init job creates the cache, playlist, and podcast directories with the container user's ownership before the server starts.

The first start creates an administrator account with the upstream default credentials `admin` / `admin`. The web console manages users, scans, playlists, podcasts, Last.fm integration, and transcode settings; Subsonic clients use the same HTTPS host with their own username and password.

In live testing the Pod became ready with zero restarts, indexed a one-track test album, answered `ping` and `getIndexes` on the Subsonic API, and kept the library after the Pod was deleted and recreated. Idle usage settled near `1m` CPU and `33Mi` of memory.

## Common Use Cases

- **Personal music streaming**: Keep a private library and stream it to phones, tablets, and desktop clients through the Subsonic API.
- **Subsonic client backend**: Connect Airsonic Refix, Amperfy, Symfonium, DSub, Jamstash, Strawberry, or another compatible client to one server.
- **Shared family library**: Create separate Gonic users with individual playlists and transcoding preferences.
- **Format conversion**: Stream MP3 to bandwidth-limited clients while keeping FLAC masters in the library.
- **Podcast and playlist hub**: Store podcast subscriptions and M3U playlists next to the music collection.

## Dependencies for Gonic Hosting

- A Sealos workspace with at least 256Mi of memory and 2Gi of persistent storage across the two volumes.
- Audio files copied into the `/music` volume, organized one album per folder.
- A Subsonic-compatible client for playback; the bundled web console is for administration.
- No external database, Redis, object storage, or message queue.

### Deployment Dependencies

- [Gonic GitHub repository](https://github.com/sentriz/gonic) - Source code, releases, and feature list
- [Gonic Docker Hub image](https://hub.docker.com/r/sentriz/gonic) - Official container image used by this template
- [Gonic installation wiki](https://github.com/sentriz/gonic/wiki/installation) - Docker run examples and configuration details
- [Subsonic API documentation](https://www.subsonic.org/pages/api.jsp) - Protocol reference for compatible clients
- [ffmpeg](https://ffmpeg.org/) - Transcoding engine included in the image
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Gonic StatefulSet**: One replica running the Go server and web console on port `4747`, with Subsonic endpoints under `/rest`.
- **prepare-data init container**: BusyBox job that creates `/data/cache`, `/data/playlists`, and `/data/podcasts` before each start.
- **Data volume**: 1Gi volume at `/data` for `gonic.db`, artwork, transcodes, playlists, and podcast files.
- **Music volume**: 1Gi volume at `/music` for the audio library; the `lost+found` directory is excluded from scans.
- **Service**: ClusterIP port `80` forwarding to the Gonic HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens the Gonic root path, which redirects to the admin console at `/admin/home`.

**Configuration:**

- **Image**: `sentriz/gonic:v0.23.0`, including ffmpeg 8.1.2 and mpv
- **HTTP port**: `4747`
- **Music path**: `/music`
- **Database**: `/data/gonic.db`
- **Cache path**: `/data/cache`
- **Playlists path**: `/data/playlists`
- **Podcast path**: `/data/podcasts`
- **Startup scan**: `GONIC_SCAN_AT_START_ENABLED=true`
- **Filesystem watcher**: `GONIC_SCAN_WATCHER_ENABLED=true`
- **Excluded paths**: `GONIC_EXCLUDE_PATTERN=lost\+found`
- **Transcode cache**: `GONIC_TRANSCODE_CACHE_SIZE=512` (MB)
- **Timezone**: `TZ=Asia/Shanghai`
- **Initial administrator**: `admin` / `admin`, changed from the user page at `/admin/change_password?user=admin`
- **Health checks**: `GET /ping` for startup, readiness, and liveness
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **Security context**: Runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gonic | 50m | 500m | 25Mi | 256Mi | 1Gi + 1Gi |
| prepare-data (init) | 50m | 500m | 12Mi | 128Mi | - |

The values above are the live-tested profile. The Pod became ready with zero restarts, the default administrator signed in, a test MP3 produced one album, one artist, and one track, both Subsonic endpoints returned `status: ok`, and deleting the Pod preserved the database and music. Idle usage was about `1m` CPU and `33Mi` of memory.

## Why Deploy Gonic on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for Gonic in one interface:

- **One-Click Deployment**: Create the StatefulSet, two volumes, Service, Ingress, and App entry from one template.
- **Separate Storage**: Keep the music library on its own volume so database maintenance leaves audio files untouched.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate, ready for mobile and desktop clients.
- **Resource Control**: Adjust CPU and memory from the resource card as the library and listener count grow.
- **Persistent Data**: Survive Pod restarts and updates with persistent volumes for the database and music.
- **Operational Visibility**: Inspect logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Gonic template](https://sealos.io/products/app-store/gonic) and click **Deploy Now**.
2. Confirm the generated application name and deploy with the default resources.
3. Wait 2-3 minutes for the Pod to become ready and for the HTTPS certificate to be issued.
4. Open the App card to reach the admin console.
5. Sign in with `admin` / `admin` and change the password immediately.

### First Login

Gonic creates the administrator account on first start with the upstream default `admin` / `admin`. Use the **change password** link on the admin home page, or open `/admin/change_password?user=admin`, and set a strong password before exposing the service to clients.

Gonic has no email-based password recovery. If the administrator password is lost, scale the StatefulSet to zero, back up and remove `/data/gonic.db`, then start it again: Gonic recreates the database and the default `admin` account, and the music library is rebuilt by the next scan. Playlist files under `/data/playlists` remain on the volume.

### Add Music

Copy audio files into the `/music` volume. For a running Pod, `kubectl cp ./Album <pod>:/music/` works; for large libraries, mount the music PVC into a temporary helper Pod and copy the files there. Keep every album in its own folder and keep all tracks of an album in the same folder, which is required for Gonic's folder and album views.

After uploading, open the admin console and click **scan (i)** for an incremental scan. The stats panel shows the indexed folders, albums, artists, album artists, and tracks. New files are also picked up by the filesystem watcher.

### Connect a Subsonic Client

Use the deployment's HTTPS host as the server URL, for example `https://gonic-xxxxxxxx.sealoshzh.site`, and sign in with the Gonic username and password. Most clients append `/rest` automatically; the raw API endpoint is `https://<host>/rest/ping.view`. Clients that support token authentication can use the newer salt and token scheme; username and password authentication also works.

## Using Gonic

The admin console at `/admin/home` reports library statistics, recent scans, and the current server version. From the same page you can start incremental or full scans, manage users, edit playlists, configure podcasts, set a Last.fm API key, and change the display preferences of each user.

Transcoding runs through the ffmpeg binary in the image and caches results in `/data/cache`, bounded by the 512 MB transcode cache setting. Multiple users can choose different bitrates, and the cache is shared across clients. Jukebox playback through mpv is available in the image but stays disabled in this template; enable it with `GONIC_JUKEBOX_ENABLED=true` when server-side playback is needed.

## Scaling

Gonic stores metadata in a single SQLite database and mounts both volumes as ReadWriteOnce, so the template runs one replica. Scale vertically by raising the CPU limit during large scans or heavy transcoding, and raise the memory limit when many clients stream concurrently. Adjust resources from the Deployment resource card; the Pod restarts with the new values.

The music volume starts at 1Gi to match the App Store storage policy. When the library outgrows it, expand the `vn-music` PVC request from the volume panel on a storage class that supports volume expansion, or reduce the on-disk footprint by removing unused files. The transcode cache shares `/data` with the database, so monitor free space during transcoding-heavy use. Take a volume snapshot before storage changes.

## Troubleshooting

### The admin login rejects `admin` / `admin`

The default password works only until it is changed in the console. If the current password is unknown, stop the StatefulSet, back up and delete `/data/gonic.db`, then start it again to restore the default account. A new scan rebuilds the library metadata; the audio files on `/music` stay intact.

### The library stays empty after uploading files

Confirm the files are inside `/music` and follow the album-folder rule: all tracks of one album in the same folder, one album per folder. Run **scan (i)** from the admin console and inspect the scan log in the Pod output. A volume mounted at the wrong path or a file format without readable tags produces an empty index even though the files exist.

### The Pod crashes before the web console starts

Check the init container logs first with `kubectl logs <pod> -c prepare-data`. The job must be able to create `/data/cache`, `/data/playlists`, and `/data/podcasts`. A read-only or full volume, or a volume owned by a different user, blocks the Gonic process after the init job and produces `permission denied` or disk-space errors in the main container log.

### Transcoding fails for a track

The image bundles ffmpeg, so a failure usually points to the source file or the requested output format. Read the Gonic log for the ffmpeg command and error line, verify the file plays locally, and retry with a different client bitrate. Clearing stale files in `/data/cache` frees space when the 512 MB cache limit is reached.

### The music volume runs out of space

The template requests 1Gi for `/music`. Expand the `vn-music` PVC from the volume panel, then verify the filesystem size inside the Pod. Keep the transcode cache on `/data` free as well; a full data volume stops scans and database writes even when the music volume has room.

### Getting Help

- [Gonic wiki](https://github.com/sentriz/gonic/wiki)
- [Gonic GitHub issues](https://github.com/sentriz/gonic/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Gonic is released under the [GNU General Public License v3.0](https://github.com/sentriz/gonic/blob/master/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Gonic project. This Sealos template is distributed under the templates repository license.
