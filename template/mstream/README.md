# Deploy and Host mStream on Sealos

mStream is a self-hosted personal music streaming server with a browser player, playlists, library scanning, uploads, transcoding, and official mobile apps. This Sealos template runs mStream 6.35.0 with an administrator account, persistent configuration, a persistent music library, and managed HTTPS.

![mStream album view and web player](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mstream/website-screenshot.webp)

## About Hosting mStream

mStream runs as one LinuxServer.io S6 container in a StatefulSet on port `3000`. The image contains the Node.js server, web application, scanner, and media APIs. A small init container writes the first-run administrator configuration, and mStream imports that configuration into SQLite when the Pod starts.

The template provisions two 1Gi volumes. `/config` stores the database, album art, waveform cache, logs, and runtime state, while `/music` stores the music library. Both volumes remain attached when the Pod is replaced, so accounts, library metadata, uploads, and playback state survive a restart.

Public access uses a Sealos-managed HTTPS hostname. The Ingress accepts uploads up to 32Mi, streams request bodies without buffering, and allows 300 seconds for long transfer or playback requests. The required `admin_password` input seeds the administrator account only when `/config/config.json` is absent.

## Common Use Cases

- **Personal music cloud**: Stream a private music collection from a browser or the official mStream mobile apps.
- **Home media server**: Centralize music files on persistent cloud storage and access them across devices.
- **Curated listening**: Build playlists, browse by artist, album, genre, or recent activity, and favorite tracks.
- **Shared family library**: Create additional users and assign access to the same music directory from the admin panel.
- **Remote playback**: Use transcoding and HTTP Range support for browser playback and mobile streaming over variable connections.

## Dependencies for mStream Hosting

- A Sealos workspace with at least 1Gi of available memory.
- Two 1Gi persistent volumes for configuration and music.
- A strong administrator password supplied during deployment.
- A modern browser for the web player and administration panel.
- Network access to `lscr.io` for the initial image pull.
- Optional: the official Android or iOS app for mobile playback.

### Deployment Dependencies

- [mStream website](https://mstream.io) - Product overview, server downloads, and hosted demo
- [mStream live demo](https://demo.mstream.io) - Browser-accessible product demonstration
- [mStream GitHub repository](https://github.com/IrosTheBeggar/mStream) - Source code and release notes
- [mStream installation guide](https://github.com/IrosTheBeggar/mStream/blob/master/docs/install.md) - Binary, Docker, and source installation details
- [mStream JSON configuration reference](https://github.com/IrosTheBeggar/mStream/blob/master/docs/json_config.md) - Users, folders, scanning, storage, and transcoding settings
- [mStream OpenAPI reference](https://github.com/IrosTheBeggar/mStream/blob/master/docs/openapi.yaml) - Authentication, library, admin, and media endpoints
- [LinuxServer.io mStream image](https://github.com/linuxserver/docker-mstream) - Container documentation and environment variables
- [Official mStream mobile clients](https://github.com/IrosTheBeggar/mstream_music) - Android and iOS application source
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **mStream StatefulSet**: One replica running the mStream 6.35.0 server, scanner, API, admin panel, and web player on port `3000`.
- **seed-config init container**: Creates `/config/config.json` on an empty configuration volume with an administrator account, library mapping, generated JWT secret, upload access, and scan defaults.
- **Configuration volume**: A 1Gi ReadWriteOnce volume at `/config` for `config.json`, `/config/db/mstream.db`, album art, logs, waveform cache, and runtime state.
- **Music volume**: A 1Gi ReadWriteOnce volume at `/music` containing the library exposed to mStream as the `library` virtual path.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port on the StatefulSet Pod.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, disabled request buffering, enlarged request headers, and 300-second proxy timeouts.
- **App entry**: Opens the mStream web player at `/`; visitors sign in before accessing the library.
- **Admin panel**: Available at `/admin` for user management, library directories, scans, settings, and password changes.
- **Persistent database**: SQLite stores users and library metadata after the initial JSON configuration import.
- **Health checks**: HTTP `GET /` drives startup, readiness, and liveness probes.

**Configuration:**

- **Image**: `lscr.io/linuxserver/mstream:6.35.0`
- **Container port**: `3000`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Administrator username**: `admin`
- **Initial password**: The required `admin_password` input is read by `seed-config` and hashed with PBKDF2-SHA512 using 15,000 iterations and a random salt.
- **JWT secret**: `defaults.secret_key` generates a stable 64-character secret so sessions survive a Pod restart.
- **Library path**: `/music`, registered as the `library` virtual path with upload and directory-creation permissions for the administrator.
- **Scan schedule**: The startup scan begins after 3 seconds, recurring scans run every 1.5 hours, and the scanner pauses between files to limit CPU spikes.
- **Uploads**: Enabled for the administrator; the Ingress permits request bodies up to 32Mi with request buffering disabled.
- **Runtime user**: LinuxServer.io runs with `PUID=1000`, `PGID=1000`, and Pod `fsGroup: 1000`; the init container runs as UID and GID `1000`.
- **Timezone**: `TZ=Asia/Shanghai`
- **Storage**: `vn-config` at `/config` and `vn-music` at `/music`, each 1Gi.
- **Security**: The init container drops all capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile.
- **First boot**: The init container seeds `/config/config.json`; mStream then migrates the JSON configuration into `/config/db/mstream.db`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| mStream | 200m | 2 | 102Mi | 1024Mi | 1Gi config + 1Gi music |
| seed-config (init) | 50m | 500m | 25Mi | 256Mi | - |

A live scan with a 1 CPU limit was throttled in 119 of 610 CFS periods and accumulated 7,839,436us of throttled time. The final 2 CPU template completed a three-track upload and scan with 15 throttled periods out of 376 and 889,032us of throttled time. After a Pod recreation, the first login, album query, and Range request produced a `kubectl top` sample of `274m` CPU and `90Mi` memory, while cgroup current memory was 175Mi. Album data and all three music files matched their pre-restart hashes, and the application reported zero restarts.

## Why Deploy mStream on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It packages the compute, storage, HTTPS entry, and operations surface needed by mStream into one deployment flow:

- **One-click deployment**: Create the StatefulSet, two volumes, Service, Ingress, and App entry from a single template.
- **Managed HTTPS**: Publish the player and admin panel on a stable hostname with an automatically managed certificate.
- **Persistent music library**: Keep uploads and database state on dedicated volumes across Pod restarts.
- **Elastic capacity**: Adjust CPU and memory from the resource card as library scans and concurrent streams grow.
- **Operational visibility**: Inspect Pod health, logs, events, storage, and resource metrics from Canvas or the Sealos AI dialog.
- **Pay-as-you-go resources**: Start with a small profile and add capacity when the collection or listener count grows.

## Deployment Guide

1. Open the [mStream template](https://sealos.io/products/app-store/mstream) and click **Deploy Now**.
2. Enter a strong administrator password.
3. Keep the generated application name and the default 1Gi volumes.
4. Deploy and wait 2-3 minutes for the Pod, health checks, and HTTPS certificate to become ready.
5. Open the App card, sign in as `admin`, and upload the first tracks.

### Access and Initial Setup

Open the public URL and sign in with username `admin` and the password supplied as `admin_password`. A wrong password returns HTTP `401`; a correct login creates a session and opens the music library. The admin account has access to the `library` path and can manage users, folders, scans, and settings from `/admin`.

The seed password applies while `/config` has no configuration. mStream imports that value into `/config/db/mstream.db` on first start. To change the password later, open **Admin Panel**, select the user, and set a new password there. Redeploying with a different `admin_password` leaves an existing configuration volume unchanged.

If the administrator password is lost and no other administrator account exists, back up the music volume, remove the instance and both claims, and deploy again with a new password. This creates a fresh configuration database and keeps the replacement deployment predictable.

### Uploading and Organizing Music

Open **File Explorer** in the player, select the `library` folder, and use the upload control to add audio files. Uploaded files are written under `/music` on the music volume. The seed configuration enables upload and folder creation for the administrator.

The startup scan begins a few seconds after the server is ready. Recurring scans run every 1.5 hours and update albums, artists, genres, playlists, album art, and waveform data. Trigger a scan from the admin panel after a large import, then refresh the browser to update the library views.

The web player supports album and artist browsing, genres, recent tracks, playlists, favorites, search, and a persistent play queue. Media requests use HTTP Range responses, so the browser can seek within a track. The official mobile apps connect to the same public URL and account.

### Playing Music and Using Mobile Apps

Choose an album or track from the player and use the bottom transport controls for play, pause, skip, volume, shuffle, and repeat. The **Now Playing** panel shows the current track, album, artist, and liked state. Playback continues through the managed HTTPS route, including range requests for seeking.

Install the official mStream app from Google Play or the App Store, add the Sealos public URL, and sign in with the same account. Keep the public URL stable because saved server addresses on mobile devices refer to that hostname.

## Scaling

This template keeps one replica because mStream uses a ReadWriteOnce configuration volume, embedded SQLite, an in-process scanner, and a local music directory. Start with the tested 2 CPU and 1Gi memory limits. Raise CPU when initial scans or metadata updates create sustained throttling, and raise memory when a large library, album-art generation, or many concurrent listeners increase working-set size.

Apply resource changes from the workload or resource card. The Pod restarts with the new limits while both volumes remain attached. The default deployment provides 1Gi for `/config` and 1Gi for `/music`, a total of 2Gi. Expand `vn-music` as the collection grows, and expand `vn-config` when album art, waveform previews, logs, SQLite data, and transcode state approach its capacity.

Horizontal scaling requires shared storage and coordinated access to one mStream database and media directory. This template keeps a single writer so uploads, scans, and library metadata remain consistent.

## Troubleshooting

### The administrator password is rejected

Confirm the username is `admin` and the password matches the deployment input used when `/config` was created. A changed `admin_password` value has no effect on an existing database. Sign in with the original account and change the password in **Admin Panel**, or deploy a fresh instance against new volumes when the original credential is unavailable.

### Uploaded music does not appear

Confirm the files exist under `/music` and that the `library` folder in **File Explorer** points to that mount. Check the scanner log at `/config/logs`, trigger a manual scan from the admin panel, and refresh the library. Files copied outside `/music` live in the container filesystem and disappear when the Pod is replaced.

### A large upload returns HTTP 413

The Ingress accepts request bodies up to 32Mi. Confirm the file and any intermediary proxy stay below that limit. For larger files, split the import, copy media into the music volume through a supported storage workflow, or raise the Ingress body-size annotation together with the actual upload requirement.

### The music volume or configuration volume fills up

The default deployment provides 1Gi for music and 1Gi for configuration. Check volume usage in Sealos, remove unused uploads, and expand the relevant claim before reaching capacity. The configuration volume also grows with album art, waveform cache, logs, SQLite tables, and temporary transcode data.

### The first start takes several minutes

The first boot imports the seeded JSON configuration into SQLite and can run the schema migration through many revisions. Watch the container log for scan and migration messages. The startup probe allows 300 seconds; a very large existing library can still need a manual scan after the server becomes ready.

### Scans are slow or the Pod is throttled

Compare CPU throttling and memory metrics in the resource card during a scan. The tested 2 CPU profile reduced cold-scan throttling substantially versus the 1 CPU profile. Raise the CPU limit for large imports, raise memory for larger metadata and waveform workloads, and schedule bulk imports outside active listening periods.

### Playback pauses or seeking fails

Open the public HTTPS URL and retry the track. The Ingress supports 300-second proxy timeouts, disabled request buffering, and Range responses for seeking. Check the mStream log when a specific file fails, and confirm the browser or mobile app can reach the Sealos hostname without an intermediary proxy that rewrites Range requests.

### The admin panel or API is unreachable

mStream serves the admin UI at `/admin` and uses the same account session as the player. Verify the Pod is Ready, inspect the Ingress host, and confirm the generated public URL. The template sets `adminAccess.mode: all`, so the administrator can reach remote admin actions; use a strong password and consider additional network restrictions for sensitive deployments.

### Getting Help

- [mStream documentation](https://github.com/IrosTheBeggar/mStream/tree/master/docs)
- [mStream GitHub issues](https://github.com/IrosTheBeggar/mStream/issues)
- [LinuxServer.io mStream support](https://github.com/linuxserver/docker-mstream/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

mStream is released under the [GNU General Public License v3.0](https://github.com/IrosTheBeggar/mStream/blob/master/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the mStream project. This Sealos template is distributed under the templates repository license.
