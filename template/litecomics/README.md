# Deploy and Host LiteComics on Sealos

LiteComics is a lightweight self-hosted web library for reading comics and image-based ebooks and for playing video and audio files directly in a browser. This Sealos template runs the digest-pinned Go server as a hardened single-replica StatefulSet, publishes it through a public HTTPS Ingress, and keeps configuration, media, and thumbnail cache on a `1Gi` ReadWriteOnce volume at `/data`.

![LiteComics official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/litecomics/website-screenshot.webp)

## About Hosting LiteComics

LiteComics is a compact Go web application with an embedded responsive interface, so it needs no database, external worker, or companion service. It browses folders of comic archives (`CBZ`, `ZIP`, `CBR`, `RAR`, `CB7`, `7Z`, and image-only `EPUB`), generates page thumbnails, serves individual pages inside an archive, and plays common browser-supported audio and video files. Thumbnail images are cached on disk so subsequent library visits avoid reopening every archive for cover art.

Upstream publishes the product overview at `https://asaday.github.io/LiteComics/`. The template image is built from the official `Dockerfile` flow at commit `fba89051521690d6da6ef88179040870dbc82c38` and pinned as `ghcr.io/yangchuansheng/litecomics:fba8905@sha256:6d86e44395fb02881fd08fc6f0cfc0a319e27c8ffc9e7bda9d83fff2bb374990`. The runtime image uses Alpine 3.20, runs `/app/litecomics` as non-root UID/GID `65532:65532`, and listens on port `8539`.

Live validation on 2026-12-22 deployed the final template to Sealos in `ns-pt2kqczm`. The public library loaded with HTTP `200`, `/api/dir` exposed the `Home` root at `/data`, and `/api/settings/config` reported the default `allowFileOperations=false` and `allowUpload=false` flags. In the browser, Settings enabled both flags, saved `/data/config.json`, and restarted the server in place. Dragging four local files (`CBZ`, `EPUB`, `WAV`, and text) into the library uploaded them through the UI. The `CBZ` archive listed two pages and rendered both in the viewer, the `EPUB` archive listed its image page, the first thumbnail request returned `X-Cache: MISS`, the second returned `X-Cache: HIT`, file download returned the exact text payload, and the audio page loaded the `WAV` file with a one-second duration. Folder create, rename, and delete actions succeeded. Replacing the Pod preserved the configuration, all uploaded files, and three thumbnail cache files, and the next thumbnail request still returned `X-Cache: HIT`. Pod logs contained only startup and configuration messages with no errors or tracebacks.

## Common Use Cases

- **Personal comic and manga library**: Keep `CBZ`, `CBR`, `CB7`, `ZIP`, `RAR`, and `7Z` collections in one searchable folder tree and read them from desktop, tablet, or phone browsers.
- **Image-based ebook shelf**: Browse image-only `EPUB` files alongside comic archives using the same thumbnail grid and page viewer.
- **Small media library**: Play browser-supported video and audio files from the same file browser without deploying a separate media server.
- **Family or home-lab reading hub**: Run one small StatefulSet on persistent storage and open a single HTTPS address from devices on any network.
- **Reviewing exported archives**: Upload or mount batches of archives, compare cover thumbnails, and rename, move, archive, or clean up folders from the web interface when file operations are enabled.

## Dependencies for LiteComics Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica StatefulSet, one ClusterIP Service, one TLS Ingress, one App entry, and one `1Gi` ReadWriteOnce PVC. The validated profile requests `50m` CPU and `25Mi` memory, with limits of `500m` CPU and `256Mi` memory.
- The namespace's `openebs-backup` StorageClass or a compatible replacement. The StatefulSet volume claim is named `vn-data` and creates PVC `vn-data-<app-name>-0`, mounted at `/data`.
- A modern browser for the library, viewer, audio/video player, and Settings page. No user account, API key, external database, cache service, or object storage bucket is required.
- Public HTTPS access through the Sealos Ingress. The application ships without authentication, so restrict the generated URL or place an access-control layer in front of it when the library contains private material.
- Sufficient PVC capacity for the library files and thumbnail cache. The template starts at the Sealos `1Gi` minimum; upstream recommends several hundred megabytes for cache data when reading large archive collections.

### Deployment Dependencies

- [LiteComics official website](https://asaday.github.io/LiteComics/) — Feature overview, screenshots, and online demo links.
- [LiteComics GitHub repository](https://github.com/asaday/LiteComics) — Official Go source code, releases, documentation, and issues.
- [LiteComics README](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/README.md) — Installation options, supported formats, system requirements, and usage controls.
- [Official Dockerfile](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/Dockerfile) — Go 1.25 Alpine build, embedded frontend assets, port `8539`, and runtime layout.
- [Official Docker Compose file](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docker-compose.yml) — Reference deployment with `/data`, `CONFIG_PATH`, and `CACHE_DIR`.
- [Configuration reference](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docs/CONFIG.md) — `port`, `roots`, `disableGUI`, TLS, external player handlers, and configuration behavior.
- [ISC license](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/LICENSE) — Upstream license for LiteComics.
- [LiteComics GitHub issues](https://github.com/asaday/LiteComics/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/litecomics`)**: Declares the LiteComics title, official website and Git repository, author `asaday`, bilingual descriptions and README links, PNG icon, website screenshot, `tool` category, and generated `app_name` and `app_host`. The template requires no deployment inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and a 30-second termination grace period.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned LiteComics image, starts `/app/litecomics` from `/app`, listens on named port `http` (`8539`), and serves the embedded web interface, archive viewer, media player, settings page, and JSON APIs.
- **Persistent volume claim template (`vn-data`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, mounts at `/data`, and creates `vn-data-<app-name>-0`. The volume holds `/data/config.json`, uploaded or preloaded comics and media, and thumbnail cache files under `/data/cache/thumbnail`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`8539`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, 32m request-body capacity, 300-second proxy read/send timeouts, 64k proxy and client buffers, larger header buffers, and 30-day client caching for JavaScript, CSS, GIF, JPEG, and PNG responses.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `LiteComics` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: One StatefulSet, one application container, one `volumeClaimTemplates` entry, one PVC, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no ConfigMap, Secret, Job, CronJob, sidecar, database cluster, Redis, ObjectStorageBucket, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/litecomics:fba8905@sha256:6d86e44395fb02881fd08fc6f0cfc0a319e27c8ffc9e7bda9d83fff2bb374990`, with `imagePullPolicy: IfNotPresent`. The image follows the official Dockerfile build at commit `fba89051521690d6da6ef88179040870dbc82c38`: Go static build, minified embedded frontend assets, and an Alpine 3.20 runtime pinned by digest, running as UID/GID `65532:65532`.
- **Generated names**: `app_name` and `app_host` both default to `litecomics-${{ random(8) }}`. The StatefulSet, Service, Ingress, App, and PVC prefix follow `${{ defaults.app_name }}`; the public host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Runtime environment**: `HOME=/data`, `CONFIG_PATH=/data/config.json`, and `CACHE_DIR=/data/cache` keep all mutable paths inside the PVC. No `TZ` variable is set, so Alpine process logs use UTC. The template sets no credential variables because the application has no authentication mode.
- **First-boot configuration**: With an empty PVC, no `/data/config.json` exists. LiteComics starts with its built-in defaults: port `8539`, one root directory `/data` named `Home`, `allowFileOperations=false`, `allowUpload=false`, and `disableGUI=false`. Saving Settings writes `/data/config.json`; the live test produced `{"port":8539,"roots":[{"path":"/data","name":"Home"}],"allowFileOperations":true,"allowUpload":true}` after enabling both write features.
- **Settings and restart behavior**: The browser Settings page at `/settings/` loads and saves through `/api/settings/config`. **Save Settings** writes the JSON file, and **Save & Restart Server** reloads the in-process HTTP server through `/api/settings/restart` without replacing the Pod. Manual edits to `/data/config.json` require a server or Pod restart. Setting `disableGUI: true` removes the settings and restart APIs and blocks `/settings.html`; recovery requires editing the JSON file and replacing the Pod.
- **Storage and file operations**: The PVC stores `config.json`, library files, and `/data/cache/thumbnail`. File operations (copy, move, rename, delete, new folder, archive, and transfer) respond with HTTP `403` until `allowFileOperations` is enabled. Local drag-and-drop uploads also return HTTP `403` until `allowUpload` is enabled. Enabling either flag grants any visitor who can reach the public URL write access to `/data`.
- **Cache behavior**: Thumbnails are cached on disk under `/data/cache/thumbnail` with a maximum of 4096 entries, while archive image lists use an in-memory cache of up to 256 entries. Existing thumbnail metadata loads at startup. A fresh archive returns `X-Cache: MISS` on its first thumbnail request and `X-Cache: HIT` on later requests, including after Pod replacement.
- **Supported library formats**: Archives: `CBZ`, `ZIP`, `CBR`, `RAR`, `CB7`, `7Z`, and `EPUB` (image pages only). Video: `MP4`, `MKV`, `WebM`, `AVI`, `MOV`, `M2TS`, `TS`, `WMV`, `FLV`, `MPG`, and `MPEG`. Audio: `MP3`, `FLAC`, `WAV`, `OGG`, `M4A`, `AAC`, `WMA`, and `OPUS`. Images inside archives and the library: `JPG`, `JPEG`, `PNG`, `GIF`, `WEBP`, `BMP`, and `AVIF`.
- **Public routes and APIs**: Verified routes include `GET /` → `200`, `GET /api/dir` → `200`, `GET /api/dir/Home` → `200`, `GET /api/settings/config` → `200`, `GET /api/book/Home/<archive>/list` → `200`, `GET /api/book/Home/<archive>/image/0` → `200`, `GET /api/book/Home/<archive>/thumbnail` → `200`, `GET /api/file/Home/<file>` → `200`, and a missing static asset → `404`. File mutation posts use `/api/command/mkdir`, `/api/command/rename`, `/api/command/remove`, `/api/command/upload`, `/api/command/transfer`, and `/api/command/archive`.
- **Health probes**: Startup, readiness, and liveness all call `GET /api/dir` on named port `http`. Startup runs every 2 seconds with a 2-second timeout and failure threshold 30 (up to 60 seconds); readiness runs every 10 seconds with a 3-second timeout and threshold 3; liveness runs every 30 seconds with a 3-second timeout and threshold 3.
- **Ingress behavior**: HTTP redirects to HTTPS. The Ingress allows request bodies up to `32m`, sets 300-second proxy read/send timeouts and 64k client-body and proxy buffers, configures 64k header buffers plus four 128k large header buffers, and applies a 30-day `expires` cache to `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses.
- **Security context**: The Pod sets `runAsNonRoot: true`, UID/GID `65532:65532`, `fsGroup: 65532` with `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, and drops all Linux capabilities. The only writable mount is `/data`.
- **Persistence and first boot**: An empty volume exposes an empty `Home` library. Configuration changes, uploaded files, and thumbnail cache entries survive Pod replacement. Deleting the Instance does not remove the StatefulSet claim unless your platform cleanup removes it, so delete `vn-data-<app-name>-0` explicitly when discarding data.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| LiteComics StatefulSet (`${{ defaults.app_name }}`) | 50m | 500m | 25Mi | 256Mi | `1Gi` ReadWriteOnce at `/data` (`vn-data-<app-name>-0`) |

Live tuning on 2026-12-22 used a fresh Pod rollout and container cgroup sampling across an 82.56-second Ready window. The `500m` / `256Mi` profile completed cold start in `0.93` seconds; the first startup sample averaged `0.0562` cores (`11.24%` of the CPU limit), the sampled steady peak reached `0.0229` cores (`4.58%`), CFS recorded `0/152` throttled periods (`0%`), memory peaked at `4.50Mi`, and all 48 API and file-operation checks passed with zero OOM kills, zero restarts, and zero readiness flaps. Upstream documents a `256MB` memory minimum and Sealos sets `500m` as the main-container CPU floor, so `500m` CPU / `256Mi` memory with `50m` / `25Mi` requests is the lowest passing ladder tier.

## Why Deploy LiteComics on Sealos?

- **One-click self-hosted library**: Create the StatefulSet, PVC, Service, TLS Ingress, and App card from one reviewed template with generated HTTPS naming.
- **Persistent local library**: Keep configuration, comics, media, and thumbnail cache on a dedicated PVC that survives Pod replacement.
- **Compact runtime**: One Go container with embedded assets needs no database, Redis, object storage bucket, init job, or sidecar.
- **Hardened container**: Run as non-root UID/GID `65532`, drop all Linux capabilities, block privilege escalation, disable ServiceAccount tokens, and keep the root filesystem read-only.
- **Public HTTPS access**: Terminate TLS at the Sealos Ingress and share one browser-friendly address with desktop, tablet, and phone clients.
- **Kubernetes operations**: Inspect the StatefulSet, Pod, PVC, Ingress, events, and logs through Canvas, `kubectl`, and the Sealos AI dialog.
- **Pay-as-you-go control**: Adjust CPU, memory, and storage through resources you control and monitor actual usage in graph and resource cards.
- **Measured baseline**: Start from the validated `50m` / `25Mi` requests and `500m` / `256Mi` limits that passed cold-start headroom and 60-second stability checks.
- **Open-source control**: Run the ISC-licensed application on infrastructure you own and extend configuration or storage as your library grows.

## Deployment Guide

1. Open the [LiteComics template](https://sealos.io/products/app-store/litecomics) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. The template asks for no inputs, databases, or storage choices. Pulling the pinned image, provisioning the `1Gi` volume, and passing the startup probe typically completes in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, the PVC `vn-data-<app-name>-0` is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect the generated endpoint and container logs:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

The startup log shows `Using embedded public files` and `LiteComics Server started (HTTP) on port 8539`. Confirm the public library and API:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -sS "$BASE/api/dir"
```

Both responses should return HTTP `200`; `/api/dir` lists the `Home` root and reports `allowFileOperations: false` and `allowUpload: false` on a new deployment.
5. Open the App card or `$BASE/` in a browser. The library opens directly with no login screen. Click `Home` to browse `/data`.
6. To add files through the browser, open the menu (☰) → **Settings**, enable **Allow File Operations** and **Allow Local File/Folder Uploads**, then click **Save Settings** or **Save & Restart Server**. Return to the library, drag files or folders from your computer into the file list, confirm the upload dialog, and wait for the list to refresh.
7. Click a `CBZ`, `ZIP`, `EPUB`, or other supported archive to open the page viewer. Use the on-screen controls or keyboard shortcuts (`←`/`→`, `↑`/`↓`, `S` for single/double page, `D` for reading direction). Click an audio or video file to open the media player.
8. Optionally inspect the persisted configuration and run a replacement test:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

After the replacement Pod is Ready, reload the library and confirm the same files and Settings remain available.
9. When finished, delete the Sealos Instance. Then delete the retained PVC explicitly if the library data is no longer needed:

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

## Accessing LiteComics and First Login

The public entry is `https://<app-host>.<Sealos domain>/`. LiteComics has no user accounts, login page, sign-up flow, default credentials, API tokens, or password-recovery mechanism. Every visitor with the public URL reaches the configured library roots directly.

1. Open the App card or the generated HTTPS URL. The file list shows the `Home` root; click it to browse `/data`. You may see the `cache` directory and filesystem `lost+found` alongside your media.
2. Open the menu (☰) → **Settings** to view the active configuration path `/data/config.json`, roots, port `8539`, and the write-feature switches. Both **Allow File Operations** and **Allow Local File/Folder Uploads** start disabled.
3. To manage files from the browser, enable the needed switches and click **Save Settings** for a configuration write or **Save & Restart Server** to reload the server immediately. Settings persist in `/data/config.json` inside the PVC.
4. Return to the library and upload archives or media by dragging them into the file list. Open archives in the viewer and media files in the player.
5. Because the public route has no authentication, use the Settings flags deliberately. Keep `allowFileOperations` and `allowUpload` disabled for public or untrusted audiences, or protect the Ingress with an external authentication proxy. When enabled, any visitor can create, rename, move, archive, upload, or delete files in `/data`.
6. If `disableGUI` is enabled, the Settings API is unavailable. Edit `/data/config.json` to remove `"disableGUI": true` (default is `false` when omitted) and restart LiteComics or replace the Pod to restore Settings access.

## Data, Backup, and Recovery

All mutable data lives on the `vn-data-<app-name>-0` PVC at `/data`:

- `/data/config.json` stores port, root definitions, write-feature flags, TLS options, and other LiteComics settings.
- The root directory listed in Settings (`Home` by default) stores comics, ebooks, video, audio, and other files.
- `/data/cache/thumbnail` stores up to 4096 generated thumbnail files, keyed by a hash of the archive path. Archive image lists use an in-memory cache and rebuild after restart.

To back up a live instance, snapshot the PVC through your storage platform or copy the files while writes are paused. A quick configuration and content inventory is available from inside the Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -c \
  'cat /data/config.json; echo; find /data -maxdepth 2 -type f | head -50'
```

For a consistent file-level copy, scale the StatefulSet to zero or stop writes, snapshot or copy `/data`, then restore files with UID/GID `65532:65532` ownership. The cache directory is disposable: deleting `/data/cache/thumbnail` and restarting the Pod regenerates thumbnails from the first image of each archive. Deleting the PVC permanently removes configuration, library files, and cache, so verify backups first.

## Scaling

The template pins one replica through `spec.replicas: 1`, `deploy.cloud.sealos.io/minReplicas: "1"`, and `deploy.cloud.sealos.io/maxReplicas: "1"`. LiteComics stores its configuration, library, and cache on one `ReadWriteOnce` volume, and each instance reads a local filesystem root. Running multiple replicas against separate volumes would split the library and settings, so horizontal scaling and HorizontalPodAutoscaler fan-out fit outside this single-library deployment model. Create separate LiteComics instances when you need independent libraries.

Use vertical scaling for a busy library. Open Canvas, select the LiteComics StatefulSet resource card, and increase CPU or memory one Sealos ladder step at a time. Keep requests aligned with the ladder table. The validated floor is `50m` CPU and `25Mi` memory requests with `500m` CPU and `256Mi` memory limits; upstream specifies `256MB` as the minimum memory, and `500m` is the lowest main-container CPU tier. Before lowering or raising the profile, trigger a fresh Pod rollout, repeat library, archive, thumbnail, upload, and media checks, and observe at least 60 seconds with zero OOM kills, zero restarts, CPU below `70%` of the limit, and CFS throttling below `10%`.

Storage growth follows the library size and thumbnail cache. The template starts at the smallest Sealos claim, `1Gi`. For large comic archives or media files, expand the PVC or provision a larger volume before uploading, then verify available space in Kubernetes events and on `/data`. Keep at least several hundred megabytes free for thumbnail caching and upload staging; archive extraction and uploads require temporary space inside `/data`.

## Troubleshooting

### File Operations or Uploads Return HTTP 403

**Symptoms:** The library loads, but creating a folder, renaming, deleting, or dragging local files produces an error or HTTP `403`.

**Cause and fix:** LiteComics disables file mutations and uploads by default. Open **Settings**, enable **Allow File Operations** and/or **Allow Local File/Folder Uploads**, then click **Save Settings** or **Save & Restart Server**. Confirm the saved flags inside the Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> get ingress <app-name> -o yaml
```

The settings API responds with `"allowFileOperations": true` and `"allowUpload": true` after saving. Remember that enabling these flags lets any visitor to the public URL modify `/data`; restrict access when the library contains private data.

### Uploads Fail with HTTP 413 or Connection Reset

**Symptoms:** Small files upload successfully, while larger archives or videos fail with `413 Request Entity Too Large`, a truncated request, or a gateway timeout.

**Cause and fix:** The template's Ingress sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`, which caps requests at 32 megabytes even though the application accepts up to 20 GiB per upload. Increase `proxy-body-size` on the Ingress and the application's upload limits together, or upload files in batches smaller than 32 MB. Also check `proxy-read-timeout` and `proxy-send-timeout`, which default to 300 seconds in this template, and inspect Ingress or gateway logs for `413` and `504` responses.

### Settings Page Loads but Cannot Save Changes

**Symptoms:** The Settings page loads, but saving reports an error or the settings API is unavailable.

**Cause and fix:** Check whether `disableGUI` is set to `true` in `/data/config.json`, or whether the PVC is full or read-only. Inspect the file and Pod events:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- cat /data/config.json
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

If `disableGUI` is `true`, edit `/data/config.json` through a helper Pod or restore a backup that sets it to `false`, then replace the Pod. If the PVC is full, free space or expand the volume before retrying.

### Screenshots or Library View Appears Empty

**Symptoms:** The library opens, but archives or media do not appear after copying files.

**Cause and fix:** Confirm that files are stored under `/data` or another path listed in `roots`, that the path is readable by UID/GID `65532`, and that the filename extension is supported. Check the directory API directly:

```bash
curl -sS "$BASE/api/dir"
curl -sS "$BASE/api/dir/Home"
kubectl -n <namespace> exec statefulset/<app-name> -- ls -la /data
```

If `/api/dir` lists `Home` but `/api/dir/Home` omits the files, inspect ownership and permissions. Files copied by another user should remain world-readable (for example `644`) or owned by `65532:65532`.

### Thumbnails Stay Stale or EPUB Shows No Text

**Symptoms:** Replacing an archive at the same path shows the old cover, or an `EPUB` opens with pages only and no book text.

**Cause and fix:** Thumbnail cache keys derive from the archive path, so replacing a file without renaming it can reuse the cached cover. Delete `/data/cache/thumbnail` and restart the Pod to rebuild thumbnails. Upstream `EPUB` support extracts image pages from the archive; it does not render XHTML text. Convert text-heavy ebooks into image pages or use an image-based `EPUB`/`CBZ`.

### Public URL Returns 502, 503, or 504 After Deployment

**Symptoms:** The browser or `curl` returns a gateway error, or a newly replaced Pod is not reachable even though it exists.

**Cause and fix:** Confirm the Pod is `1/1 Running`, the Service has endpoints, the Ingress host matches the generated `app_host`, and the TLS secret exists. After a Pod replacement, wait briefly for Service endpoints and the gateway to converge:

```bash
kubectl -n <namespace> get pod,endpoints,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

If memory was lowered below the validated `256Mi` limit, restore it and check for `OOMKilled` in `describe pod`. Confirm the startup log includes `LiteComics Server started (HTTP) on port 8539`.

### Old Interface or Assets Remain After an Image Update

**Symptoms:** The StatefulSet is updated, but the browser continues loading older JavaScript or CSS files.

**Cause and fix:** The Ingress applies a 30-day `expires` policy to `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses. Force-refresh the browser or clear its site cache after updating the image. If the configuration file was edited manually rather than through **Save & Restart Server**, restart the Pod so the process reloads `/data/config.json`.

For additional upstream help, consult the [LiteComics GitHub issues](https://github.com/asaday/LiteComics/issues) and the [configuration reference](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/docs/CONFIG.md). For platform operations, see [Sealos documentation](https://sealos.io/docs).

## License

LiteComics is licensed under the [ISC License](https://github.com/asaday/LiteComics/blob/fba89051521690d6da6ef88179040870dbc82c38/LICENSE). The container image includes Go runtime artifacts and embedded web assets under their respective licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
