# Deploy and Host Calibre-Web Automated on Sealos

Calibre-Web Automated is a self-hosted ebook library manager that combines the Calibre-Web interface with automatic ingest, format conversion, metadata enforcement, duplicate detection, reading statistics, OPDS, and Kobo or KOReader sync. This Sealos template runs version `v4.0.8` as one StatefulSet with three 1Gi ReadWriteOnce volumes for configuration, the Calibre library, and the automatic ingest queue.

![Calibre-Web Automated dark library view with an imported test book](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/calibre-web-automated/website-screenshot.webp)

## About Hosting Calibre-Web Automated

Calibre-Web Automated starts with the familiar Calibre-Web book grid and adds background services around the Calibre toolchain. New files placed in the ingest directory are checked, repaired, converted when configured, imported into the Calibre library, and indexed for browsing, download, search, OPDS clients, and compatible e-readers.

The official `crocodilestick/calibre-web-automated:v4.0.8` image serves the web interface on container port `8083` and installs Calibre `9.1.0` during container startup. The image is available for Linux `amd64` and `arm64`. A first deployment takes several minutes because the compressed image is roughly 600MB and startup prepares the Calibre binaries, databases, and background watchers.

This template keeps `/config`, `/calibre-library`, and `/cwa-book-ingest` on separate persistent volumes. The web application, ingest watcher, metadata detector, conversion jobs, and auto-zipper share one Pod. Sealos adds a ClusterIP Service, a managed HTTPS Ingress, and an App card for the generated public address.

## Common Use Cases

- **Personal ebook library**: Browse, search, download, and read a private collection from desktop and mobile browsers.
- **Automatic library intake**: Place completed downloads in `/cwa-book-ingest` and let CWA repair, convert, and import them.
- **Format normalization**: Convert supported source documents to EPUB, MOBI, AZW3, KEPUB, or PDF with EPUB as the default target.
- **E-reader access**: Publish the OPDS catalog, use Kobo sync, or install the built-in KOReader progress-sync plugin.
- **Metadata maintenance**: Edit covers and book details from the web interface and enforce those changes into the stored ebook files.
- **Household or small-team sharing**: Create separate users and permissions while keeping the library on one managed deployment.

## Dependencies for Hosting Calibre-Web Automated

- A Sealos workspace with at least 3Gi of persistent storage for the three application volumes.
- A browser for the library, administrator settings, and the first password change.
- Network access to Docker Hub for the roughly 600MB multi-platform image.
- Outbound HTTPS access when CWA checks GitHub releases or fetches optional metadata.
- SMTP settings when you enable Send-to-eReader or email-based account workflows.
- A completed ebook file before transfer into `/cwa-book-ingest`; partial downloads can create duplicate or broken imports.

### Deployment Dependencies

- [Calibre-Web Automated repository](https://github.com/crocodilestick/Calibre-Web-Automated) - Source code, issues, releases, and feature documentation
- [Calibre-Web Automated wiki](https://github.com/crocodilestick/Calibre-Web-Automated/wiki) - Installation, settings, and operational guides
- [Calibre-Web Automated v4.0.8 release](https://github.com/crocodilestick/Calibre-Web-Automated/releases/tag/v4.0.8) - Release notes for the deployed version
- [Docker Compose reference](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/docker-compose.yml) - Ports, volumes, and environment variables
- [Docker Hub image](https://hub.docker.com/r/crocodilestick/calibre-web-automated) - Published tags and supported architectures
- [Calibre-Web upstream repository](https://github.com/janeczku/calibre-web) - The web interface and library foundation used by CWA
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Calibre-Web Automated StatefulSet**: One replica running `crocodilestick/calibre-web-automated:v4.0.8` on container port `8083`, with the web application, ingest watcher, metadata detector, conversion tooling, process recovery, and scheduled maintenance in one Pod.
- **Configuration volume**: One 1Gi ReadWriteOnce claim named `vn-config`, mounted at `/config`, holding Calibre-Web settings, users, logs, backups, processed originals, and CWA databases.
- **Library volume**: One 1Gi ReadWriteOnce claim named `vn-calibrevn-library`, mounted at `/calibre-library`, holding the Calibre `metadata.db`, book folders, covers, and stored formats.
- **Ingest volume**: One 1Gi ReadWriteOnce claim named `vn-cwavn-bookvn-ingest`, mounted at `/cwa-book-ingest`, watching for completed files and removing them after processing.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, 64k client and proxy buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens the generated HTTPS address and redirects unauthenticated visitors to `/login`.
- **Health probes**: Startup, readiness, and liveness call `GET /login`.
- **Runtime security**: The Pod uses the `RuntimeDefault` seccomp profile, `fsGroup: 1000`, no Service Account token, and an upstream LinuxServer init sequence that prepares ownership before application processes run as `abc` with UID/GID `1000`.

**Configuration:**

- **Image**: `crocodilestick/calibre-web-automated:v4.0.8`
- **Calibre version**: `9.1.0`, installed and verified during container startup.
- **Container port**: `8083`, configured with `CWA_PORT_OVERRIDE=8083`.
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Initial administrator**: Username `admin` and password `admin123`, provided by the official image. Change the password immediately after the first sign-in.
- **Runtime identity**: `PUID=1000` and `PGID=1000`; the application and background services use the `abc` account.
- **Timezone**: `TZ=Asia/Shanghai`.
- **SQLite mode**: `NETWORK_SHARE_MODE=false` keeps WAL enabled for the local block volumes.
- **Persistence**: `/config`, `/calibre-library`, and `/cwa-book-ingest` use separate 1Gi ReadWriteOnce volumes.
- **Automatic ingest**: 28 file types are recognized, including EPUB, MOBI, AZW3, PDF, CBZ, CBR, DOCX, RTF, TXTZ, HTML, and DJVU. Processed ingest files leave the queue automatically.
- **Automatic conversion**: Enabled by default with EPUB as the target. Supported targets include EPUB, MOBI, AZW3, KEPUB, and PDF.
- **Interface theme**: The upstream startup migration enforces the `caliBlur (Dark)` theme in `app.db`.
- **Health checks**: The startup probe allows 300 seconds; readiness and liveness require `/login` to answer.
- **First-boot behavior**: CWA creates `app.db`, prepares the Calibre library, installs Calibre, starts the watchers, and applies default CWA settings.
- **Architectures**: Docker Hub publishes Linux `amd64` and `arm64` images for `v4.0.8`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Calibre-Web Automated | 200m | 2 | 51Mi | 512Mi | 3 x 1Gi |

A live deployment reached `1/1 Ready` with zero restarts. The final profile completed a 42-second Pod replacement, two RTF-to-EPUB conversions, a 60-second authenticated navigation round, and a library rebuild that preserved the administrator password change and imported books. Memory peaked at approximately 381Mi during conversion and settled near 301Mi during navigation. The 2 CPU limit kept cold-start CFS throttling at 0.7%, while the lower `500m` and `1` CPU tiers exceeded the 10% startup throttling threshold.

## Why Deploy Calibre-Web Automated on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines the application, storage, HTTPS entry, and operations surface in one deployment flow:

- **One-click deployment**: Create the StatefulSet, three persistent volumes, Service, HTTPS Ingress, and App entry from one template.
- **Persistent library**: Keep the Calibre library, application configuration, and ingest queue across Pod replacements and upgrades.
- **Public HTTPS**: Publish the library and OPDS catalog through a managed Sealos hostname with automatic certificates.
- **Kubernetes operations**: Inspect Pods, logs, events, readiness, and storage from Canvas or the Sealos AI dialog.
- **Resource control**: Adjust CPU, memory, and volume capacity from the resource cards as the library grows.
- **Pay-as-you-go capacity**: Start with the validated 2 CPU and 512Mi profile and expand when imports or concurrent users require more headroom.

## Deployment Guide

1. Open the [Calibre-Web Automated template](https://sealos.io/products/app-store/calibre-web-automated) and click **Deploy Now**.
2. Keep the generated application name and hostname, confirm the three 1Gi volumes, and submit the deployment.
3. Wait 2-3 minutes for the StatefulSet, PersistentVolumeClaims, Service, Ingress, and TLS certificate to become ready. A first start can take longer while the image downloads and Calibre installs.
4. Open the App card and sign in at `/login` with username `admin` and password `admin123`.
5. Open the user menu, edit the `admin` account, set a strong password, and save the change.
6. Open **Admin → CWA Settings** to confirm the target format, conversion rules, ingest behavior, and duplicate handling.
7. Add an EPUB through the web upload control or transfer a completed ebook into `/cwa-book-ingest` from a Pod shell, then confirm that the book appears in **Books**.

### Login and Access

The public entry is `/`, and unauthenticated visitors reach `/login`. The initial credentials are `admin` / `admin123`. Change the password through **Admin → Users → admin** immediately after deployment; this value is published by the upstream image and stays active until an administrator changes it.

Administrators can create users, assign download, upload, edit, delete, and viewer permissions, and reset another user's password from the administration views. Store the administrator password securely. Configure SMTP before relying on Send-to-eReader or email workflows.

The OPDS catalog is available at `/opds`, the KOReader sync page at `/kosync`, and the administrative dashboard at `/admin/view`. E-reader clients can use the public HTTPS hostname for OPDS access.

## Using Calibre-Web Automated

**Books** displays the imported library in the selected layout. Use the search bar, advanced search, authors, series, categories, languages, ratings, and file-format views to navigate a large collection. The default dark theme is applied by the template.

The **Upload** action adds a book through the web interface. For automatic intake, copy a completed file into `/cwa-book-ingest` with `kubectl cp`; the ingest service detects it, applies EPUB repairs, converts it when needed, imports it, and removes the file from the queue. Use **Refresh Library** in the navigation bar when a completed ingest needs a manual retry.

**Admin → CWA Settings** controls the ingest behavior, target format, ignored formats, conversion policy, metadata enforcement, EPUB repair, duplicate detection, backups, and auto-zipper schedule. The default target is EPUB. The template's conversion test placed an RTF file in the ingest directory and received a readable EPUB entry in the Calibre library.

The **Books List** supports batch edits and deletion. Book detail pages expose format downloads, in-browser reading, metadata editing, cover replacement, and Send-to-eReader actions. OPDS clients and KOReader can use the same deployed account system.

## Data and Persistence

- `/config` contains `app.db`, user settings, CWA logs, `processed_books`, backups, and service state.
- `/calibre-library` contains `metadata.db` and every book folder, cover, and stored format.
- `/cwa-book-ingest` is a processing queue. Files leave this directory after CWA imports them.

All three paths use separate ReadWriteOnce volumes and survive Pod deletion, restarts, and image updates within the same Sealos Instance. Deleting the Instance removes the StatefulSet and its PVCs, including every user account and book.

For a consistent filesystem backup, stop the StatefulSet, copy `/config` and `/calibre-library`, and start it again. Keep both volumes together because the web application database references the Calibre library. The default 1Gi library volume is a starting size for a small collection; expand it from the Sealos storage card as books, covers, and extra formats accumulate.

Sealos block storage may create a `lost+found` directory at a volume root. Leave it in place. The template keeps ingest and library data on separate volumes because CWA expects distinct configuration, library, and ingest directories.

## Scaling

Run Calibre-Web Automated with one replica. SQLite databases, Calibre's library metadata, the ingest watcher, metadata change processing, and ReadWriteOnce volumes all depend on one active writer. Multiple replicas can double-import files or corrupt database state.

Scale vertically from the StatefulSet resource card. The validated profile uses `2` CPU and `512Mi` memory; raise memory for several concurrent conversions or very large libraries, and raise CPU when CFS throttling remains high during bulk imports. Expand `/calibre-library` first when the collection grows, and review `/config/processed_books` when retaining conversion backups.

Deploy separate instances for separate libraries, households, or tenants. Each instance keeps its own three volumes, administrator account, ingest queue, and public hostname.

## Troubleshooting

### The default administrator password still works

The official image creates `admin` with password `admin123`. Sign in and edit the account under **Admin → Users** immediately after deployment. Store the new password securely; the template does not rotate it automatically.

### A file remains in the ingest folder

Confirm that the transfer completed before moving the file into `/cwa-book-ingest`. Partial downloads can be retried or imported twice. Files should be readable by UID `1000`; use `kubectl cp` for a completed file, then check the ingest service log and select **Refresh Library** in the navigation bar when needed.

### The public page returns HTTP 502 during startup

The container repairs ownership, creates the databases, installs Calibre, and starts several background services. The startup probe allows five minutes. Confirm that all three PVCs are `Bound`, the Pod is Ready, and `GET /login` answers. A first image pull adds several minutes on a slow network.

### The library reports a permission error

The template keeps `PUID=1000` and `PGID=1000` aligned with `fsGroup: 1000`. Keep those values when customizing the StatefulSet, and confirm that the files were copied or uploaded by a compatible process. Restart the Pod after changing ownership settings.

### A conversion does not finish

Check the CWA logs for the source format and target format, confirm that the file is a supported type, and verify that `/calibre-library` and `/config` have free space. The `.acsm` format needs an additional Calibre plugin that this template does not install.

### The library volume fills up

The default library volume is 1Gi. Expand the `/calibre-library` claim from the Sealos storage card, remove unneeded duplicate formats, or move a larger existing library into a bigger volume. Keep `/config` available for conversion backups and service databases.

### The interface always opens in dark mode

CWA applies a one-time dark-theme migration to `app.db` during startup. This is expected for the template. Use the user theme preference after startup when a different interface theme is required.

### Getting Help

- [Calibre-Web Automated wiki](https://github.com/crocodilestick/Calibre-Web-Automated/wiki)
- [GitHub issues](https://github.com/crocodilestick/Calibre-Web-Automated/issues)
- [Docker Compose reference](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/docker-compose.yml)
- [Calibre-Web upstream wiki](https://github.com/janeczku/calibre-web/wiki)
- [Sealos documentation](https://sealos.io/docs)

## License

Calibre-Web Automated is released under the [GNU General Public License v3.0](https://github.com/crocodilestick/Calibre-Web-Automated/blob/v4.0.8/LICENSE). This Sealos template is an independent deployment definition and follows the templates repository license.
