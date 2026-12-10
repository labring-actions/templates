# Deploy and Host HolyArrs on Sealos

HolyArrs is a self-hosted media manager that combines Explore, requests, library folders, downloads, subtitles, calendars, and alerts in one application. This Sealos template runs the official HolyArrs 1.3.32 image with persistent configuration and media volumes, generated HTTPS, and a desktop App entry.

![HolyArrs website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/holyarrs/website-screenshot.webp)

## About Hosting HolyArrs

HolyArrs presents movies, shows, music, people, and release metadata in a streaming-style interface. The owner can add titles to a library, configure quality rules, connect downloaders, add indexers, invite other people, and review requests from one place. A built-in metadata server supplies posters, descriptions, ratings, trailers, and air dates without requiring a TMDB or TVDB API key.

This template runs one StatefulSet with one application container on port `6262`. A 1Gi volume at `/config` stores the SQLite database, settings, the encryption master key, backups, and logs. A second 1Gi volume at `/media` provides starter directories for movies, shows, music, and downloads. The `prepare-media` init container creates `/media/movies`, `/media/tv`, `/media/music`, and `/media/downloads` before the application starts.

The public HTTPS Ingress publishes the generated Sealos hostname, and `HOLYARRS_ALLOWED_HOSTS` automatically trusts that hostname for first-run setup and later save operations. The first visitor creates the owner account; there is no default username or password. Other applications such as qBittorrent, SABnzbd, Prowlarr, Jackett, Plex, Jellyfin, or Emby remain separate services and connect through the HolyArrs settings pages.

## Common Use Cases

- **Personal media library**: browse metadata, add movies and shows, and keep a single catalog of titles across a household.
- **Family requests**: invite family members, review their title requests, and approve what enters the library.
- **Release automation**: connect an external downloader and Torznab or Newznab sources, then apply quality and size rules to incoming releases.
- **Subtitle management**: choose subtitle languages and keep matching subtitle files beside library videos.
- **Media server consolidation**: replace separate Sonarr, Radarr, Lidarr, Prowlarr, Bazarr, and Seerr login flows with one interface while keeping existing downloaders and media servers.
- **Private operations**: keep configuration, metadata, backups, API keys, and media directories inside a dedicated Kubernetes namespace.

## Dependencies for HolyArrs Hosting

The template creates a HolyArrs StatefulSet, the application container, a `prepare-media` init container, a 1Gi `/config` volume, a 1Gi `/media` volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The application image contains the web server, SQLite, metadata client, request workflow, and background scheduler. Media playback and downloads depend on external media servers and downloaders that the owner connects after deployment.

### Deployment Dependencies

- [HolyArrs official website](https://holyarrs.com/) - Product overview, screenshots, roadmap, and release notes
- [HolyArrs GitHub repository](https://github.com/HolyArrs/HolyArrs) - Source code, releases, issues, and security policy
- [Official Docker guide](https://github.com/HolyArrs/HolyArrs/blob/1.3.32/README.md#usage) - Docker Compose, Docker CLI, ports, volumes, and environment variables
- [HolyArrs first-run guide](https://docs.holyarrs.com/start/first-run/) - Owner creation, setup steps, folders, downloaders, and sources
- [HolyArrs environment variables](https://docs.holyarrs.com/reference/env-vars/) - Allowed hosts, trusted proxies, URL base, and advanced runtime settings
- [HolyArrs backups](https://docs.holyarrs.com/run/backups/) - Backup downloads, restore behavior, and master key handling
- [HolyArrs Docker Hub image](https://hub.docker.com/r/holyarrs/holyarrs) - Published amd64, arm64, and armv7 images
- [HolyArrs community](https://community.holyarrs.com/) - Deployment questions, ideas, and community support

## Implementation Details

**Architecture Components:**

- **HolyArrs StatefulSet**: one replica running the digest-pinned official image on container port `6262`.
- **Application container**: runs the web interface, authentication, SQLite database, library index, request workflow, metadata client, scheduler, and API.
- **`prepare-media` init container**: runs `busybox:1.37.0` and creates the movies, TV, music, and downloads directories below `/media`.
- **Configuration volume**: a 1Gi ReadWriteOnce volume mounted at `/config` for the database, settings, `holyarrs.key`, backups, logs, and plugin state.
- **Media volume**: a 1Gi ReadWriteOnce volume mounted at `/media`; the generated directories are `/media/movies`, `/media/tv`, `/media/music`, and `/media/downloads`.
- **Service and Ingress**: a ClusterIP Service exposes port `80` to the named `http` container port; the Ingress publishes the generated hostname with TLS redirect, 32Mi request bodies, 64k buffers, and 300-second proxy timeouts.
- **Sealos App entry**: a desktop shortcut that opens the generated public HTTPS URL.
- **Security context**: the Pod runs as UID/GID `1000`, uses `RuntimeDefault` seccomp, disables privilege escalation, and drops all Linux capabilities.

**Configuration:**

- **Image**: `holyarrs/holyarrs:1.3.32@sha256:6c5d4023a10fb912c842db07a0d9bc023e8b307081eedc10177dd4ec5bf27181`
- **Container port**: `6262`; `HOLYARRS_PORT=6262`; the Service listens on `80` and targets the named `http` port
- **Timezone**: `TZ=Asia/Shanghai`
- **Runtime identity**: `PUID=1000` and `PGID=1000`; the image detects that the container already runs as `1000:1000`
- **Allowed host**: `HOLYARRS_ALLOWED_HOSTS=<app_host>.<Sealos domain>`; the value matches the Ingress host and is required for browser writes and first-run owner creation
- **Configuration persistence**: `/config`, 1Gi ReadWriteOnce; the database, settings, master key, backups, and logs survive Pod replacement
- **Media persistence**: `/media`, 1Gi ReadWriteOnce; library and download paths survive Pod replacement
- **Health checks**: startup, readiness, and liveness probes call `/healthz`; startup allows 60 attempts at five-second intervals, readiness checks every five seconds, and liveness checks every twenty seconds
- **Memory mode**: the image enables low-memory mode from the container limit and targets a 192Mi working set; the final `256Mi` limit leaves room for page loads and metadata refreshes
- **First boot**: the first visitor creates the owner account, signs in, and completes or skips the setup wizard; there is no seeded password
- **Startup preparation**: the init container creates the media directories so the Settings folder picker can accept `/media/movies`, `/media/tv`, `/media/music`, and `/media/downloads`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| HolyArrs | 50m | 500m | 25Mi | 256Mi | 1Gi `/config` PVC and 1Gi `/media` PVC |
| `prepare-media` init container | 50m | 500m | 12Mi | 128Mi | Shared `/media` PVC |

Live Sealos validation covered first-owner creation, Explore, Requests, Movies and TV library pages, Settings, creation of `/media/movies` and `/media/tv`, adding the show `Signal` to the library, a 60-second stability window, and a Pod replacement that preserved the owner session, both folder settings, and the library title. CPU peaked at `230m`, memory peaked at `103Mi`, and the main container stayed at zero restarts. A `128Mi` memory tier was also tested; it reached `111Mi` and drove CPU to `426m`, so the final tier keeps `256Mi`.

## Why Deploy HolyArrs on Sealos?

- **One-click application stack**: create the application, configuration volume, media volume, startup preparation, Service, HTTPS Ingress, and desktop entry from one template.
- **Managed HTTPS**: publish the media manager at a public TLS hostname without running a certificate or reverse-proxy workflow.
- **Persistent state**: keep accounts, settings, the master key, backups, library metadata, and media directories across Pod replacements.
- **Automatic host trust**: derive the public hostname from the Sealos domain and pass it to HolyArrs so first-run setup works through the Ingress.
- **Kubernetes operations**: inspect Pods, logs, volumes, resource cards, and events from Canvas or the Sealos AI dialog.
- **Namespace isolation**: keep the application and its configuration inside a dedicated namespace while connecting external downloaders and media servers.
- **Pay-as-you-go capacity**: start with the tested `500m/256Mi` profile and expand CPU, memory, or the two volumes as the library grows.

## Deployment Guide

1. Open the [HolyArrs template](https://sealos.io/products/app-store/holyarrs) and click **Deploy Now**.
2. Keep the generated application name and host. The template has no additional deployment inputs.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first image pull can take longer.
4. Open the public HTTPS URL after the StatefulSet becomes Ready.
5. Create the owner account on the first screen. Use a name and a password of at least eight characters. No default credentials exist.
6. Sign in and complete the setup wizard, or choose **Skip setup for now**. The wizard can import settings from Sonarr, Radarr, Lidarr, Prowlarr, Bazarr, Seerr, Overseerr, qBittorrent, or SABnzbd.
7. Open **Settings > Library folders** and add `/media/movies` for Movies and `/media/tv` for Shows. Add `/media/music` for Music when needed.
8. Connect a downloader and a Torznab or Newznab source under Settings, then add a title from Explore and confirm it appears under Library.
9. Download the master key kit from **Settings > Backups** and store `holyarrs.key` outside the cluster.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. There are no default credentials. On a fresh instance, the first visitor creates the owner account with a name and a password of at least eight characters. That visitor becomes the owner and can finish setup, invite other users, connect downloaders and sources, and manage the library.

The template passes the generated public hostname through `HOLYARRS_ALLOWED_HOSTS`. Browser writes and first-run owner creation are accepted on that hostname. When a custom domain is added, add the exact hostname to the same environment variable and restart the StatefulSet. A missing allowed host produces a `403` message that names the refused host.

Sign out from the account menu. The owner password can be changed under **My account**. If the owner password is lost, run the built-in recovery command inside the Pod:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /holyarrs reset-owner
```

The command asks for a new owner name and password and signs everyone out. The image has no shell, so call `/holyarrs` directly. A reset also removes every API key; recreate the keys afterwards.

## Using HolyArrs

- **Explore**: browse featured titles, categories, trending releases, and genre rows. The metadata server supplies posters, descriptions, ratings, and trailers.
- **Library**: add a movie or show, choose a library folder and quality rule, and follow missing episodes or upgrade status from the Movies and TV shows pages.
- **Requests**: invited users can ask for titles; the owner or an admin approves or declines them. Owner additions go directly into the library.
- **Downloads**: connect qBittorrent, Transmission, Deluge, rTorrent, aria2, SABnzbd, or NZBGet and follow active grabs in one table.
- **Sources**: connect Prowlarr, Jackett, or any Torznab or Newznab indexer, then define size, quality, language, and preference rules.
- **Subtitles**: choose subtitle languages and keep matching subtitle files beside the library video.
- **Calendar and alerts**: follow air dates and send notifications through Discord, email, Telegram, ntfy, Gotify, Pushover, or a webhook.
- **Import**: copy titles, folders, quality profiles, indexers, download clients, and request history from supported applications without changing the source applications.

## Media Storage and Integrations

The template provides one 1Gi `/media` volume. It is a starter volume with the four directories created by the init container. Expand the volume from the StatefulSet volume claim or the Sealos volume resource card before storing a real media collection. Keep downloads and library folders on the same filesystem when possible so imports use hard links and avoid a full copy.

The application container does not include a downloader or media server. Deploy or connect qBittorrent, SABnzbd, or another supported downloader, and use Plex, Jellyfin, Emby, or Silo for playback. HolyArrs manages search, requests, imports, naming, and library state; the downloader transfers files and the media server indexes and plays them.

The `/config` volume stores the SQLite database, settings, logs, and backups. `holyarrs.key` lives there and encrypts stored passwords and API keys. Backups do not contain the master key, so download the key kit from **Settings > Backups** and keep a separate copy. Losing the key makes encrypted credentials unrecoverable; losing `/config` removes the owner account, settings, library metadata, and backup history.

## Scaling

This template pins one StatefulSet replica and sets the Sealos minimum and maximum replicas to `1`. SQLite and the ReadWriteOnce volumes use a single-writer model, so horizontal scaling would open the same database files from multiple Pods. The supported scaling path is vertical: raise CPU and memory from the StatefulSet resource card when page loads, metadata refreshes, imports, or multiple users increase demand.

The tested profile uses `500m` CPU and `256Mi` memory. The 60-second sample peaked at `230m` and `103Mi`, leaving CPU headroom for metadata pages and library updates. The `128Mi` memory tier reached `111Mi` and drove CPU to `426m`, so keep at least `256Mi` for this workload. Increase the memory limit to `512Mi` when enabling many plugins or importing a large library.

The `/config` and `/media` claims are both 1Gi and can be expanded independently. Configuration grows slowly; the media claim should be sized for the actual library and download cache. A larger media collection can use additional PersistentVolumeClaims mounted into the StatefulSet, while the two starter claims remain for configuration and initial directories.

## Troubleshooting

### First-run setup returns HTTP 403 for an allowed host

The response names the refused hostname. Confirm that `HOLYARRS_ALLOWED_HOSTS` contains the exact public hostname and that it matches the Ingress host. The value uses the host-only form `<app_host>.<Sealos domain>` with no scheme and no port. After changing a custom domain, restart the StatefulSet and retry the browser action.

### Someone else created the owner account

On a fresh instance, the first visitor becomes the owner. Run `/holyarrs reset-owner` inside the Pod to replace the account and sign everyone out:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /holyarrs reset-owner
```

Create the intended owner immediately after the reset and keep the public URL private until setup is complete.

### Add to Library reports that no folder exists

Open **Settings > Library folders** and add a folder for the title kind. Use `/media/movies` for Movies, `/media/tv` for Shows, and `/media/music` for Music. Confirm that the `/media` PVC is Bound and that the `prepare-media` init container completed. The folder must exist inside the container before HolyArrs accepts it.

### Titles stay in Missing or no episodes are found

HolyArrs needs a downloader and at least one Source before it can search for releases. Open **Settings > Downloads** and connect qBittorrent, SABnzbd, or another supported client. Open **Settings > Sources** and add Prowlarr, Jackett, or a Torznab or Newznab indexer. Confirm that the external service is reachable from the Pod and that its API key is valid.

### The media volume is too small

The starter `/media` volume is 1Gi. Expand the claim from the StatefulSet volume configuration or the Sealos volume card, then restart the Pod if the filesystem does not refresh automatically. A production library normally needs tens or hundreds of gigabytes, so size the volume for the media collection and download cache before adding titles.

### Stored passwords or API keys stop working

`holyarrs.key` encrypts saved credentials and is excluded from backups. Restore the original key file into `/config`, then restart the Pod. If the key is lost, re-enter the affected downloader, indexer, notification, and media-server credentials. Keep a separate copy of the key kit from **Settings > Backups**.

### The Pod is killed with an out-of-memory error

The application runs the web server, metadata cache, scheduler, and SQLite in one container. The tested `256Mi` tier peaked at `103Mi`; a lower `128Mi` tier reached `111Mi` and increased CPU pressure. Raise the memory limit to `256Mi`, then to `512Mi` for a large library or many plugins. Check the container restart count and the last termination reason before changing CPU.

### The public hostname changes after redeployment

The template derives the Ingress host, App URL, and `HOLYARRS_ALLOWED_HOSTS` from the generated `app_host`. Change all three together when using a custom domain. A mismatch produces a host-refused error on save, a wrong App shortcut, or a TLS hostname error.

### Getting Help

- [HolyArrs first-run guide](https://docs.holyarrs.com/start/first-run/)
- [HolyArrs troubleshooting](https://docs.holyarrs.com/help/troubleshooting/)
- [HolyArrs environment variables](https://docs.holyarrs.com/reference/env-vars/)
- [HolyArrs GitHub issues](https://github.com/HolyArrs/HolyArrs/issues)
- [HolyArrs community](https://community.holyarrs.com/)
- [Sealos documentation](https://sealos.io/docs)

## License

HolyArrs is distributed under the [GNU Affero General Public License v3.0](https://github.com/HolyArrs/HolyArrs/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
