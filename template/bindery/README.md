# Deploy and Host Bindery on Sealos

Bindery is a self-hosted e-book and comic converter that watches upload folders, turns EPUB files into Kobo-ready KEPUB files with kepubify, and converts comic archives with Kindle Comic Converter (KCC). This Sealos template runs the official Bindery 4.3.2 image with six persistent volumes, a public HTTPS WebUI, generated download links, and a measured resource profile.

![Bindery GitHub project page](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/bindery/website-screenshot.webp)

The screenshot uses the official GitHub project page as the project home.

## About Hosting Bindery

Bindery provides a Flask WebUI on port `5000` with a file drop zone, processing status, live logs, a file browser, KCC device profiles, kepubify settings, and optional Apprise notifications. Background threads poll `/Books_in`, `/Comics_in`, and `/Comics_raw` every 10 seconds, wait for files to become stable, and move successful outputs into `/Books_out` or `/Comics_out`.

This template creates one Bindery StatefulSet, six 1Gi ReadWriteOnce volumes, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The volumes preserve application configuration, job history, source files, converted books, comic archives, and raw image folders independently. A Pod replacement keeps the job history and converted downloads available.

The upstream WebUI has no account system. Anyone who can reach the public URL can upload files, change conversion settings, and download outputs. Keep the URL inside a trusted network, add an access-control layer in front of it, or delete the test application after use.

## Common Use Cases

- **Kobo library preparation**: convert EPUB books to KEPUB with Kobo-specific layout and reading enhancements.
- **Kindle and e-reader comic conversion**: apply KCC device profiles, panel splitting, cropping, color correction, and manga page order.
- **Household media pipeline**: provide one browser-based drop zone and download page for several readers and device profiles.
- **NAS or home-server replacement**: keep watched folders, conversion history, and outputs on persistent Sealos volumes.
- **Automated notification flow**: send conversion success or failure events to ntfy, Discord, Slack, Telegram, email, or another Apprise destination.

## Dependencies for Bindery Hosting

The template supplies the Bindery StatefulSet, six persistent volume claims, Service, HTTPS Ingress, App entry, probes, and security context. You provide a Sealos namespace with quota for one Pod, `4` CPU, `256Mi` memory, and `6Gi` of persistent storage.

Bindery includes kepubify and KCC in the official image. Conversion runs locally and requires no external account, API key, or database. Optional Apprise notifications need network access to the configured notification service.

### Deployment Dependencies

- [Bindery GitHub repository](https://github.com/jarynclouatre/bindery) - Source code, WebUI documentation, and configuration reference
- [Bindery v4.3.2 release](https://github.com/jarynclouatre/bindery/releases/tag/v4.3.2) - Release used by this template
- [Official Dockerfile](https://github.com/jarynclouatre/bindery/blob/v4.3.2/Dockerfile) - kepubify, KCC, Python, Gunicorn, and image build definition
- [Official Docker Compose file](https://github.com/jarynclouatre/bindery/blob/v4.3.2/docker-compose.yml) - Ports, volume layout, and runtime environment
- [Bindery container image](https://hub.docker.com/r/dinkeyes/bindery) - Multi-architecture Docker Hub image used by this template
- [Bindery usage guide](https://github.com/jarynclouatre/bindery#readme) - Folder behavior, KCC settings, device profiles, notifications, and file browser
- [Bindery GitHub issues](https://github.com/jarynclouatre/bindery/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Sealos platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Bindery StatefulSet**: one replica with one application container and six ReadWriteOnce volumes.
- **Bindery container**: runs Gunicorn with one worker on port `5000` and serves the WebUI, upload API, status API, live logs, file browser, and `/health`.
- **Watcher threads**: poll the book, comic, and raw-image input folders every 10 seconds, enforce the file stability timeout, and queue conversion jobs.
- **kepubify worker**: converts uploaded or dropped `.epub` files into `.kepub` output.
- **KCC worker**: converts `.cbz`, `.cbr`, `.zip`, `.rar`, and `.pdf` comics with the selected device profile and KCC options.
- **`vn-appvn-config`**: a 1Gi volume mounted at `/app/config`; stores `settings.json`, `jobs.json`, `converted.json`, `stats.json`, and `bindery.log`.
- **`vn-booksvn-in`**: a 1Gi volume mounted at `/Books_in` for EPUB source files.
- **`vn-booksvn-out`**: a 1Gi volume mounted at `/Books_out` for converted KEPUB downloads.
- **`vn-comicsvn-in`**: a 1Gi volume mounted at `/Comics_in` for comic archives and device-profile folders.
- **`vn-comicsvn-out`**: a 1Gi volume mounted at `/Comics_out` for converted comic output.
- **`vn-comicsvn-raw`**: a 1Gi volume mounted at `/Comics_raw` for image folders that Bindery packages into CBZ files.
- **Service**: a ClusterIP Service maps port `80` to the named `http` container port `5000`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and a 30-day cache rule for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated HTTPS URL from Sealos Desktop and Launchpad.
- **Security context**: the Pod uses `RuntimeDefault` seccomp, runs as UID/GID `1000` with `fsGroup: 1000`, disables privilege escalation, drops all capabilities, and mounts no service account token.

**Configuration:**

- **Image**: `dinkeyes/bindery:4.3.2@sha256:0c8b6ec5bba2d2c48432636bb86b613578856ffb271fb68184048cbdadac486a`
- **Startup command**: `/usr/local/bin/gunicorn --workers 1 --bind 0.0.0.0:5000 --timeout 300 --worker-tmp-dir /dev/shm --no-control-socket app:app`
- **Runtime user**: UID `1000`, GID `1000`, `fsGroup: 1000`, with the six volume roots writable by the application group.
- **Ports**: container `5000`, Service `80/tcp`, and public HTTPS through the root Ingress.
- **Public URL**: `https://<app_host>.<Sealos domain>`; no application-specific base URL or callback variable is required.
- **Template inputs**: none; Bindery is configured at runtime through the WebUI.
- **Watched folders**: `/Books_in`, `/Books_out`, `/Comics_in`, `/Comics_out`, and `/Comics_raw`.
- **Persistence**: all six paths use separate 1Gi ReadWriteOnce claims on `openebs-backup`; configuration and job history survive Pod replacement.
- **Upload behavior**: the WebUI writes files into a hidden `.uploading` directory and renames them into the watched folder, so the scanner sees complete files.
- **Watcher mode**: polling runs every 10 seconds; the default file stability timeout is 60 seconds and can be changed in Bindery Settings.
- **Upload request limit**: the Sealos Ingress accepts requests up to `32m`; larger files can be copied directly into the matching persistent folder with `kubectl cp`.
- **Health checks**: startup, readiness, and liveness probes request `/health` on port `5000`; startup allows five minutes for container initialization.
- **Timezone**: `TZ=Asia/Shanghai`.
- **First boot**: the image starts with empty folders, creates its default `settings.json` values, begins polling, and serves the WebUI without a setup or sign-in step.
- **Authentication**: the upstream WebUI is unauthenticated; restrict network access at the Sealos route or a proxy when the deployment is not private.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bindery container | 400m | 4 | 25Mi | 256Mi | `6` ReadWriteOnce PVCs, `1Gi` each |
| `vn-appvn-config` PVC | - | - | - | - | 1Gi at `/app/config` |
| `vn-booksvn-in` PVC | - | - | - | - | 1Gi at `/Books_in` |
| `vn-booksvn-out` PVC | - | - | - | - | 1Gi at `/Books_out` |
| `vn-comicsvn-in` PVC | - | - | - | - | 1Gi at `/Comics_in` |
| `vn-comicsvn-out` PVC | - | - | - | - | 1Gi at `/Comics_out` |
| `vn-comicsvn-raw` PVC | - | - | - | - | 1Gi at `/Comics_raw` |

Live Sealos validation covered cold start, an EPUB conversion, a CBZ comic conversion, an output download, a Pod replacement, and a 60-second representative-action window. Both conversions reported `SUCCESS`; the KEPUB files passed archive validation and remained downloadable after the Pod restarted. `128Mi` was OOMKilled during KCC conversion, while `256Mi` completed both conversions with zero restarts. CPU limits of `500m`, `1`, `2`, and `3` either saturated the limit or exceeded the 70% headroom target; `4` CPU peaked at `2.402` cores, or `60.1%` of the limit, with `0.25%` average CFS-throttled periods.

## Why Deploy Bindery on Sealos?

- **One-click converter stack**: create the WebUI, watcher, KCC toolchain, persistent folders, HTTPS route, and App entry from one template.
- **Persistent media workflow**: keep settings, history, source files, and converted downloads across Pod replacement.
- **Public HTTPS access**: use the generated Sealos certificate and domain from a desktop or mobile browser.
- **Measured resources**: start with a tested CPU and memory profile for real EPUB and comic conversions.
- **Kubernetes operations**: inspect Pods, logs, events, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: raise CPU or memory from the StatefulSet resource card and grow each persistent volume independently.
- **Namespace isolation**: keep uploaded books, comics, outputs, and job history inside a dedicated namespace.

## Deployment Guide

1. Open the [Bindery template](https://sealos.io/products/app-store/bindery) and click **Deploy Now**.
2. Keep the generated application name and public host. The template needs no additional inputs.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas after deployment to watch the StatefulSet, six volume claims, Service, Ingress, and Pod.
4. Wait until the Bindery Pod reports `1/1 Running` and all six persistent volume claims report `Bound`.
5. Open `https://<app-host>`.
6. Drag an EPUB or comic archive onto the upload area, or click **browse** to select a file.
7. Follow the status row until it reports `SUCCESS`, then use **Books Out** or **Comics Out** in the File Browser to download the converted file.
8. Configure device profiles, KCC options, kepubify options, notification URLs, and source handling in the settings cards below the status table.

## Access and Security

The entry is `https://<app-host>`. Bindery has no username, password, setup wizard, default account, or password recovery flow. The WebUI opens directly for every visitor who can reach the URL.

First use:

1. Open the public URL.
2. Drop an EPUB, CBZ, CBR, ZIP, RAR, or PDF file into the upload area.
3. Wait for the Processing Status row to become `SUCCESS`.
4. Open the matching output tab and click **Download**.
5. Open the settings cards to choose the reader profile and conversion behavior.

Treat the public URL as sensitive. For a private deployment, place Sealos or an upstream proxy access control in front of the route, or use the generated URL only from a trusted network. During validation, the WebUI was reached without credentials, both conversion rows showed `SUCCESS`, and the download endpoints returned valid KEPUB archives.

## Using Bindery

- **Upload**: drag files onto the page or use the browse button; EPUB files go to `/Books_in`, and comic formats go to `/Comics_in` or a selected device-profile folder.
- **Processing Status**: review filename, type, status, elapsed time, source and output sizes, and the Retry action for failed jobs.
- **KCC settings**: choose the exact device profile, output format, manga order, splitting, cropping, borders, gamma, color controls, and custom dimensions.
- **Device profiles**: create separate profile pills and folders for each Kobo, Kindle, reMarkable, or KCC-supported reader.
- **Books settings**: choose the KEPUB extension, punctuation, hyphenation, dummy title page, fullscreen fixes, custom CSS, and find-and-replace rules.
- **File Browser**: switch between Books Out and Comics Out, list outputs by date, and download files through the WebUI.
- **Notifications**: add one Apprise URL per line and select success and failure events.
- **Raw folders**: place image folders in `/Comics_raw` to have Bindery package them into CBZ and move them through the conversion queue.
- **Live logs**: inspect recent activity and streamed conversion output directly in the WebUI.

The validated EPUB produced a `2,390`-byte KEPUB from a `1,649`-byte source. The validated CBZ produced a `101,507`-byte KEPUB from a `9,753`-byte source with two `900x1300` JPEG pages. Both output archives passed `unzip -t`, and both remained available after a StatefulSet Pod replacement.

## Scaling

The template runs one Bindery replica. The watcher, job registry, SQLite-backed settings files, and in-process conversion queue assume one active worker. Multiple replicas can duplicate scans and compete for the same ReadWriteOnce folders, so horizontal scaling requires ReadWriteMany shared storage, an external job queue, and coordinated locks; that setup is outside the tested template.

Vertical scaling is available from the StatefulSet resource card. The validated profile uses a `400m` CPU request, a `4` CPU limit, a `25Mi` memory request, and a `256Mi` memory limit. KCC and kepubify use parallel image processing during conversion; keep the `4` CPU limit for bursts and raise the memory limit before converting very large or high-resolution comic archives.

Each of the six volumes starts at 1Gi. Expand `/app/config` as job history and logs grow, and expand the five source and output folders independently from the StatefulSet volume controls. For a large library, attach additional storage through a dedicated workflow after reviewing the single-replica and ReadWriteOnce constraints.

Back up `/app/config`, `/Books_in`, `/Books_out`, `/Comics_in`, `/Comics_out`, and `/Comics_raw` together. The conversion history and the downloaded files must be captured at the same point to preserve a consistent library view.

## Troubleshooting

### The Pod restarts with exit code 137

KCC image processing exceeded the container memory limit. Raise the memory limit from the StatefulSet resource card and retry the failed file. The final `256Mi` profile completed the sample EPUB and comic conversions with zero restarts; a `128Mi` candidate was OOMKilled during the comic conversion.

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'
```

### Upload returns HTTP 413

The Sealos Ingress limits one request to `32m`. Use a smaller archive or copy the source file directly into the matching folder:

```bash
kubectl cp ./book.epub <namespace>/<app-name>-0:/Books_in/book.epub
kubectl cp ./comic.cbz <namespace>/<app-name>-0:/Comics_in/comic.cbz
```

The watcher detects the copied file on its next 10-second scan.

### A file stays queued or has no conversion result

Bindery waits for file stability before starting a job. Confirm that the upload is complete, check the file stability timeout, and review Recent Activity or the Pod log:

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

Folders dropped into `/Comics_in` are treated differently from individual archives; verify the folder layout against the upstream usage guide.

### A conversion reports failed

Bindery renames a failed source with the `.failed` suffix and exposes a **Retry** button in Processing Status. Validate the archive and inspect the conversion log:

```bash
unzip -t "comic.cbz"
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- ls -la /Comics_in /Comics_out
```

Replace a corrupt archive, then retry the job.

### The public WebUI is reachable by anyone

The upstream application has no login. Add access control at the ingress or proxy layer, keep the route private, or delete the deployment when the conversion task is complete. Restrict the namespace to trusted operators.

### A converted file is missing from File Browser

Check that the job reached `SUCCESS`, then inspect `/Books_out` or `/Comics_out` inside the Pod. A previous OOM restart can leave a source queued for recovery; wait for the new Pod to scan the folder again.

```bash
kubectl exec -n <namespace> <app-name>-0 -c <app-name> -- find /Books_out /Comics_out -maxdepth 2 -type f -ls
```

### Getting Help

- [Bindery usage guide](https://github.com/jarynclouatre/bindery#readme)
- [Bindery GitHub issues](https://github.com/jarynclouatre/bindery/issues)
- [Bindery Docker Compose reference](https://github.com/jarynclouatre/bindery/blob/v4.3.2/docker-compose.yml)
- [Sealos documentation](https://sealos.io/docs)

## License

Bindery is licensed under the [MIT License](https://github.com/jarynclouatre/bindery/blob/v4.3.2/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
