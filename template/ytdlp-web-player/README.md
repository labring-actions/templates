# Deploy and Host YT-DLP Web Player on Sealos

YT-DLP Web Player is a self-hosted browser player that uses `yt-dlp` to resolve media URLs and stream or download the resulting video and audio. This Sealos template runs release `v1.3.4` with a public HTTPS endpoint, a persistent cache volume, readiness and liveness probes, and a measured resource profile for a personal low-load deployment.

![YT-DLP Web Player website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ytdlp-web-player/website-screenshot.webp)

## About Hosting YT-DLP Web Player

The template deploys one StatefulSet backed by one 1Gi ReadWriteOnce volume mounted at `/app/data`. The image listens on port `5000`, serves the player directly from `/`, and keeps media metadata, thumbnails, direct-stream manifests, and user-requested downloads in the persistent data directory.

The validated profile sets `DISABLE_TRANSCODING=True`, the upstream low-resource mode. Compatible HLS streams remain available through the browser player, and `/download` returns requested media files. This mode avoids the background transcoding downloads that exceeded the 512Mi memory limit during live validation and keeps the template within the 1Gi persistent-volume budget.

The application has no built-in authentication. Anyone who can reach the public URL can submit URLs for `yt-dlp`, request metadata, and start downloads. Place access controls in front of the deployment before exposing it to untrusted users.

## Common Use Cases

- **Personal media player**: Open supported video URLs in a clean browser interface with resolution selection and direct streaming.
- **HLS playback**: Play an HLS source through the player when the source already exposes compatible video and audio renditions.
- **Single-video download**: Resolve a URL with `yt-dlp` and download the selected media to a local device.
- **Playlist and search workflow**: Use the upstream playlist and search interface to move through multiple media results.
- **Private media console**: Keep cached metadata and downloaded files on a dedicated Kubernetes volume behind a Sealos-managed HTTPS hostname.

## Dependencies for YT-DLP Web Player Hosting

- A Sealos workspace with at least `2` CPU, `512Mi` memory, and `1Gi` persistent storage for the validated profile.
- Outbound HTTPS access to the media sites submitted to the player. The live Sealos test reached MDN media URLs and Mux HLS streams.
- Outbound HTTPS access to `pypi.org` and GitHub so the application can check for `yt-dlp` updates and resolve JavaScript challenges for supported sites.
- A modern browser with HLS and HTML5 video support for playback.
- No external database, Redis cache, message broker, or object-storage bucket is required.

### Deployment Dependencies

- [YT-DLP Web Player repository](https://github.com/Matszwe02/ytdlp_web_player) - Application source, release notes, and usage documentation.
- [YT-DLP Web Player Docker image](https://hub.docker.com/r/matszwe02/ytdlp_web_player) - Official container image used by this template.
- [Runtime environment reference](https://github.com/Matszwe02/ytdlp_web_player/blob/v1.3.4/src/example.env) - Supported environment variables and defaults.
- [Docker installation guide](https://github.com/Matszwe02/ytdlp_web_player#docker) - Official Docker and Docker Compose commands.
- [yt-dlp project](https://github.com/yt-dlp/yt-dlp) - Extractor and download engine used by the application.
- [YT-DLP Web Player issues](https://github.com/Matszwe02/ytdlp_web_player/issues) - Upstream bug reports and compatibility notes.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/ytdlp-web-player`)**: Defines the template title, repository, description, icon, screenshot, English and Chinese README links, generated `app_name` and `app_host` defaults, and the public App Store metadata. The template exposes no user inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one application replica with `revisionHistoryLimit: 1`, a fixed Launchpad range of `1` to `1`, and `serviceName` matching the application Service. The Pod disables ServiceAccount token mounting, uses `RuntimeDefault` seccomp, disables privilege escalation, and drops all Linux capabilities.
- **YT-DLP Web Player container (`${{ defaults.app_name }}`)**: Runs the digest-pinned `docker.io/matszwe02/ytdlp_web_player:v1.3.4` image, listens on named port `http` at `5000/tcp`, and serves the browser player, metadata API, direct-media route, and download route.
- **Persistent cache volume (`vn-appvn-data`)**: A 1Gi ReadWriteOnce claim template annotated with `path: /app/data`, mounted at `/app/data`. It stores URL-keyed metadata, thumbnails, direct-stream manifests, generated sprites, and requested downloads.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposing `80/tcp` as `http` and forwarding to container port `5000/tcp`. Its `app` and `cloud.sealos.io/app-deploy-manager` labels match the StatefulSet and selector.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with managed TLS, HTTP-to-HTTPS redirect, 32Mi request bodies, 64k buffers, proxy buffering disabled, HTTP/1.1 upstream transport, 300-second read and send timeouts, and 30-day caching for common static asset extensions.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS root URL from Launchpad and the Sealos Desktop App view.
- **Runtime inventory**: The template renders one Template CR, one StatefulSet, one 1Gi volume claim, one Service, one Ingress, and one App entry. It creates no database, cache, Job, CronJob, sidecar, Secret, ConfigMap, or object-storage bucket.

**Configuration:**

- **Image and port**: `docker.io/matszwe02/ytdlp_web_player:v1.3.4@sha256:dc47131d0ddf65bfd2761e34d24bb914164ab0b01b9185f4a0f87b1df124fce1`, with `imagePullPolicy: IfNotPresent`, container port `5000`, and `PORT=5000`.
- **Public routing**: The root path serves the player at `https://<app-host>.<Sealos domain>/`. `/watch?url=<encoded-url>` renders the player view, `/info?url=<encoded-url>` returns metadata and available formats, and `/download?url=<encoded-url>` returns a requested media file.
- **Validated playback mode**: `DISABLE_TRANSCODING=True` selects the upstream low-resource mode. Compatible HLS streams play through the browser and `/download` returns requested media files, while on-demand transcoding and its background source downloads remain disabled for the validated `2` CPU / `512Mi` profile.
- **Public URL behavior**: `PUBLISH_WITH_CLOUDFLARE=False` keeps the application bound to the Sealos-managed HTTPS Ingress. The Upstream temporary Cloudflare tunnel path remains disabled.
- **Timezone and storage**: `TZ=Asia/Shanghai`, `DATA_PATH=/app/data`, and a 1Gi ReadWriteOnce claim are mounted at `/app/data`. The image prunes inactive URL caches using its default one-hour `MAX_VIDEO_AGE` policy.
- **Generated deployment fields**: Sealos generates both `app_name` and `app_host` with an eight-character random suffix. The template provides no override inputs.
- **Health probes**: Startup, readiness, and liveness all call `GET /` on port `5000`. Startup uses a 5-second period, 5-second timeout, and failure threshold `60`; readiness uses 10 seconds, 5 seconds, and threshold `6`; liveness uses 30 seconds, 5 seconds, and threshold `3`.
- **Runtime identity and security**: The image runs as its default `root` user because the mounted data directory is writable as root. The workload retains `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, all capabilities dropped, and no ServiceAccount token.
- **Startup and updates**: The image contains `yt-dlp`, Deno, and FFmpeg. Although transcoding is disabled for this profile, the background updater still checks PyPI for a newer `yt-dlp` release and can resolve JavaScript challenges through GitHub components.
- **No built-in authentication**: The deployment has no login screen, default account, signup flow, or password-recovery mechanism. Access control must be provided by the Ingress, an identity-aware proxy, or a private network.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| YT-DLP Web Player | 200m | 2 | 51Mi | 512Mi | 1Gi at `/app/data` |

Live Sealos validation on 2026-12-17 first tested the upstream default transcoding mode: background processing of a 10-minute HLS source exhausted the `512Mi` limit and produced an `OOMKilled` restart. The final template applies the official low-resource `DISABLE_TRANSCODING=True` mode and uses `200m` CPU / `51Mi` memory requests with `2` CPU / `512Mi` memory limits. After a cold Pod replacement, the final profile returned HTTP `200` for `/` and `/info`, delivered a `video/mp4` download of `1,128,375` bytes, returned HTTP `404` for a missing static asset, and played a reachable Mux HLS stream past `10` seconds. A 140.8-second measurement recorded a `1.04`-core peak (`52%` of the limit), `6/1391` throttled CFS periods (`0.43%`), `380.5Mi` peak memory, zero OOM kills, zero restarts, and no readiness flaps after startup.

## Why Deploy YT-DLP Web Player on Sealos?

- **One-click browser player**: Create the StatefulSet, persistent cache, Service, Ingress, and App entry from one Sealos template.
- **Managed HTTPS access**: Receive a public hostname and certificate without configuring a separate reverse proxy or temporary Cloudflare tunnel.
- **Persistent metadata and downloads**: Keep URL caches and requested files on the `/app/data` claim across Pod replacements.
- **Measured low-load profile**: Start with requests of `200m` CPU and `51Mi` memory plus limits of `2` CPU and `512Mi` memory validated for HLS playback and media downloads.
- **Kubernetes operations**: Inspect Pods, logs, PVC usage, probes, events, and resource cards in Sealos Canvas.
- **Pay-as-you-go resources**: Adjust CPU, memory, and storage through the Sealos resource controls as usage changes.
- **Canvas and AI dialog**: Review workload health and apply operational guidance from the same Sealos workspace.

## Deployment Guide

1. Open the [YT-DLP Web Player template](https://sealos.io/products/app-store/ytdlp-web-player) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host`, confirm the `1Gi` data claim, and submit the deployment. The template requires no additional account or database inputs.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to follow the StatefulSet, Pod, PVC, Service, Ingress, and App entry.
4. Wait for the Pod to report `1/1 Running`, the `vn-appvn-data` PVC to report `Bound`, and restarts to remain at zero.
5. Inspect the container logs for `Uvicorn running on http://0.0.0.0:5000` and successful startup of the player. The first `yt-dlp` update check requires outbound access to PyPI.
6. Open the App card or the generated HTTPS root URL. Paste a supported media page URL or a reachable HLS manifest into the home-page input and submit it.
7. Wait for the player view to resolve the title and available quality. Start playback and confirm that the video advances with no browser error.
8. Use the download action or call `/download?url=<encoded-url>` to verify that the selected file downloads with a media content type.
9. Review Pod logs after playback and download, confirm zero restarts and OOM kills, then delete temporary URLs, downloaded files, and unused test deployments.

## Access and Login

The access entry is `https://<app-host>.<Sealos domain>/`. YT-DLP Web Player has no login page, default account, or first-user registration flow. Every visitor who can reach the public URL can use the player.

First-use steps:

1. Open the Sealos App link or the generated HTTPS root URL.
2. Paste a supported media URL or HLS manifest into the input field and submit it.
3. Select an available quality in the player, start playback, and confirm that the title and duration appear in the player view.
4. Use the download control or `/download?url=<encoded-url>` to save a media file to your device.
5. Confirm that `/info?url=<encoded-url>` returns JSON with `disable_transcoding: true` for this template profile.

There is no built-in password-recovery path because the application has no user accounts. For private use, restrict the Ingress with an authentication proxy or private network. The application attempts to block requests to local-network addresses, and that protection is best-effort. Review the upstream security note before exposing the deployment publicly.

## Using YT-DLP Web Player

The home page accepts a direct media URL, a supported site URL, an HLS manifest, or a search query supported by `yt-dlp`. After submission, the application opens `/watch`, resolves metadata, and presents the available quality sources in the browser player.

Use the metadata endpoint to inspect what the application resolved:

```bash
BASE=https://<your-app-host>
MEDIA_URL='https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4'

curl -sS --get --data-urlencode "url=$MEDIA_URL" "$BASE/info"
```

For the validated MDN sample, `/info` returned HTTP `200` and reported the title `flower`, one video format, a video source, and an audio source. `/download?url=<encoded-url>` returned HTTP `200`, `video/mp4`, and `1,128,375` bytes. The container serves the browser player at `/`, renders `/watch` for submitted URLs, and returns `404` for an unknown static asset.

The live browser test used the Mux HLS sample `https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8`. The player resolved the 720p rendition, displayed a duration of `634.58` seconds, and advanced beyond `10` seconds with no browser video error. This verifies HLS streaming under the validated template configuration.

The upstream image also supports playlists, search, thumbnails, livestreams, browser-extension handoff, and other features documented by the project. The template validation covers the browser entry, metadata resolution, HLS playback, MP4 download, persistence, and missing-route behavior. Features that require external site authentication or site-specific cookies need additional configuration.

The default template keeps on-demand transcoding disabled to preserve the `512Mi` memory limit and 1Gi volume budget. Sources that offer browser-compatible HLS work with this profile, and direct media files can be retrieved through `/download`. Sources that require FFmpeg conversion need a custom deployment with transcoding enabled, more memory, and larger storage.

## Storage and Cache Behavior

The StatefulSet mounts `vn-appvn-data`, a 1Gi ReadWriteOnce claim, at `/app/data`. The application creates URL-keyed directories beneath this path for metadata, thumbnails, direct-stream manifests, sprites, and requested media downloads. Deleting the claim removes the cache and requires the application to resolve those URLs again.

The upstream image periodically removes inactive URL directories using `MAX_VIDEO_AGE`, whose default is `3600` seconds. User downloads and long videos can exceed the available 1Gi claim. Monitor PVC usage in Canvas, remove downloaded files you no longer need, or expand the claim with a storage class that supports volume expansion.

Keep `/app/data` stable across image upgrades so frequently used metadata and direct manifests remain available. For backups, copy only the URL metadata and downloaded files you need; the cache can be rebuilt from the source URLs.

## Scaling

This template runs one replica because the application writes URL-keyed caches and downloads to one ReadWriteOnce volume and keeps process-local download workers in the container. The template fixes Launchpad minimum and maximum replicas to `1` and binds `serviceName`, the Service, and the Ingress to the same StatefulSet. Horizontal scale-out requires a shared external cache and download architecture that this template does not deploy.

Scale vertically through the StatefulSet resource card. The validated profile uses `200m` CPU and `51Mi` memory requests with `2` CPU and `512Mi` memory limits. The measured workload peaked at `1.04` CPU cores and `380.5Mi` memory during playback and download checks, so increase one Sealos ladder step at a time for concurrent users or heavier extractor work. After every change, perform a fresh rollout and repeat HLS playback, MP4 download, `/info`, missing-route, log, OOM, and 60-second stability checks.

The initial data claim is 1Gi. Expand it for larger user downloads or longer cache retention, or delete unneeded files through the application workflow. If you enable transcoding in a custom deployment, provision additional memory and storage before starting FFmpeg work; the default template profile disables that background pipeline.

## Troubleshooting

### The Pod reports `OOMKilled` or keeps restarting

Inspect the Pod events, container state, cgroup counters, and logs:

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

The validated template sets `DISABLE_TRANSCODING=True` and limits memory to `512Mi`. Enabling on-demand transcoding caused a background HLS download worker to exhaust this limit during live testing. Keep the low-resource mode for the shipped profile. A custom transcoding deployment needs additional memory, CPU, and storage, followed by a fresh rollout and a repeat of the playback and OOM checks.

### A media site fails to resolve or returns a network error

The Pod needs outbound HTTPS access to the source site, PyPI for `yt-dlp` updates, and GitHub for JavaScript challenge components. During the live Sealos test, YouTube and Vimeo connections reset, Bilibili returned HTTP `412`, and archive.org timed out, while MDN and Mux endpoints worked. Confirm the Pod can reach the source from inside the cluster, inspect `yt-dlp` messages in the container log, and choose a source that is reachable from the deployment network.

### The page loads but a plain MP4 URL does not play

A generic file URL can resolve without width and height metadata. The upstream player may then choose an unsuitable quality or require conversion. Use `/download?url=<encoded-url>` when you only need the file, or use a supported media page or HLS manifest that exposes resolution and streaming metadata. Run `/info` first to confirm the resolved title, formats, sources, and `disable_transcoding` value.

### Playback continues while the log shows `/external` errors

The upstream direct-HLS path can emit transient segment-proxy errors while the browser fetches adjacent segments. In the live test, playback advanced beyond `10` seconds and the Pod remained Ready with zero restarts. After playback stopped, the log returned to a stable idle state. Refresh the player, start from the lowest available quality, and verify that `/download` works when a provider presents unstable segment URLs.

### The 1Gi data volume is full

User downloads and longer videos can consume the single 1Gi claim. Check usage from Canvas or Kubernetes, delete downloaded files you no longer need, and allow the upstream one-hour cache retention policy to remove inactive URL directories. For sustained large-file use, expand the `vn-appvn-data` claim with a storage class that supports expansion or redeploy with a larger persistent-volume configuration.

### `yt-dlp` reports an older version or fails its update

The image checks PyPI during startup and every 24 hours. A failed update leaves the bundled version active. Confirm Pod egress to `pypi.org` and GitHub, inspect the log for `Downloading latest yt-dlp`, `yt-dlp downloaded`, or a warning, and restart the Pod after restoring network access.

### Getting Help

- [YT-DLP Web Player deployment and configuration](https://github.com/Matszwe02/ytdlp_web_player#configuration)
- [YT-DLP Web Player Docker instructions](https://github.com/Matszwe02/ytdlp_web_player#docker)
- [YT-DLP Web Player issues](https://github.com/Matszwe02/ytdlp_web_player/issues)
- [yt-dlp support documentation](https://github.com/yt-dlp/yt-dlp/wiki)
- [Sealos documentation](https://sealos.io/docs)

## License

YT-DLP Web Player is distributed under the [GNU General Public License v2.0](https://github.com/Matszwe02/ytdlp_web_player/blob/v1.3.4/LICENSE). Review the upstream license and the licenses of `yt-dlp`, FFmpeg, Deno, and other bundled runtime components before redistributing or modifying the application.
