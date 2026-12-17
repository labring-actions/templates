# Deploy and Host Tzeentch on Sealos

Tzeentch is a self-hosted book and audiobook tracker for recording reading status, ratings, dates, tags, and notes without social features. This Sealos template runs the official GHCR image pinned by digest as one StatefulSet replica with a `1Gi` persistent volume, a public HTTPS Ingress, and no mandatory deployment inputs.

![Tzeentch official GitHub repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tzeentch/website-screenshot.webp)

## About Hosting Tzeentch

The deployment creates one Tzeentch StatefulSet, a `1Gi` ReadWriteOnce volume mounted at `/app/data`, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The Node.js and Express server serves the React interface and REST API from port `3000`. The interface provides Overview charts, Reading, Read, Backlog, Wishlist, and Dropped shelves, card and list views, global search, book detail editing, theme and field settings, Goodreads CSV import, CSV export, and optional Audiobookshelf sync.

All runtime state stays on the persistent volume. The application uses SQLite with WAL enabled at `/app/data/library.sqlite`, stores downloaded covers under `/app/data/covers`, and keeps saved interface preferences in `/app/data/ui-config.json` when settings are changed. The upstream project provides no account system, permissions, or login page, so the public URL opens the library directly and every visitor can add, edit, delete, import, or export books. Use an external authentication proxy or keep the endpoint private before storing a real library. The preview image uses the official GitHub repository page because the project publishes no standalone product website.

Tzeentch supports metadata lookup through Open Library, Audible, and Goodreads, which requires outbound HTTPS from the Pod. Live validation on Sealos reached the Pod-ready state, displayed the homepage, opened the Add Tome panel, rendered Overview charts, switched shelves and views, updated reading status and dates, confirmed SQLite persistence across rollouts, created and searched books through the REST API, and imported and exported CSV data. During validation the cluster could not reach Open Library, so metadata search returned HTTP `500` while local CRUD, CSV import, CSV export, and persistence continued to work.

## Common Use Cases

- **Private reading ledger without social features**: Track books you are reading, have read, plan to read, abandoned, or want to buy in one focused web interface.
- **Mixed print, ebook, and audiobook library**: Record ratings, narrators, series, page counts, reading dates, tags, and personal notes across all three formats.
- **Goodreads migration**: Import a Goodreads CSV export, preserve shelves as statuses and tags, and export the library back to CSV at any time.
- **Audiobookshelf companion**: Enable the optional sync action to mirror Audiobookshelf book libraries, progress, and metadata into Tzeentch.
- **Personal lab archive behind an auth proxy**: Run a single low-resource StatefulSet and protect the public address with Keycloak, Authentik, Authelia, Caddy basic auth, or VPN access.

## Dependencies for Tzeentch Hosting

- A Sealos workspace able to schedule one StatefulSet replica with `1` CPU and `128Mi` memory limits.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/app/data`.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination.
- A modern browser with JavaScript enabled for the React interface.
- Outbound HTTPS access to `openlibrary.org`, `covers.openlibrary.org`, Audible metadata endpoints, and `www.goodreads.com` when adding books through metadata search or downloading covers; optional reachability to your Audiobookshelf server when that integration is enabled.
- An external authentication proxy or restricted network path when the library contains personal data and the deployment is reachable from the internet.

### Deployment Dependencies

- [Tzeentch GitHub repository](https://github.com/h-quer/Tzeentch) - Official source code, issue tracker, screenshots, and project documentation.
- [Tzeentch upstream README](https://github.com/h-quer/Tzeentch/blob/main/README.md) - Feature overview, Docker setup, security guidance, and Audiobookshelf notes.
- [Official Dockerfile](https://github.com/h-quer/Tzeentch/blob/main/Dockerfile) - Node.js 22 runtime, `better-sqlite3`, port `3000`, and `/app/data` volume declaration.
- [Official Docker Compose file](https://github.com/h-quer/Tzeentch/blob/main/docker-compose.yml) - Upstream single-container deployment, `ABS_INTEGRATION=False`, and `/app/data` mount.
- [GNU General Public License v3](https://github.com/h-quer/Tzeentch/blob/main/LICENSE) - Upstream license terms.
- [Tzeentch GitHub issues](https://github.com/h-quer/Tzeentch/issues) - Upstream bug reports and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/tzeentch`)**: Defines the English and Chinese metadata, GitHub repository, icon, screenshot, category `tool`, generated `app_name` and `app_host`, and the Sealos App URL. The template declares no required user inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations set to `1`, a stable StatefulSet identity, and one application container named after the generated app name.
- **Application container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/h-quer/tzeentch@sha256:0e25cc3166894e7b49e38cce7a90c81628715b08637b3a7e5427280163ff0887`, listens on `3000/tcp` with the named `http` port, serves the React UI and `/api/*` routes, and mounts the data volume at `/app/data`.
- **Persistent volume claim (`vn-appvn-data-${{ defaults.app_name }}-0`)**: The `volumeClaimTemplates` entry named `vn-appvn-data` requests `1Gi` ReadWriteOnce from `openebs-backup`, carries the standard application and Launchpad labels, and stores SQLite, covers, custom CSS, and saved UI configuration.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `3000`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, `64k` header and proxy buffers, 300-second read and send timeouts, and 30-day caching for scripts, styles, GIFs, JPEGs, and PNGs.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links the generated HTTPS address and GitHub-hosted `logo.png` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet with one Pod, one `1Gi` PVC, one Service, one Ingress, and one App entry. The template creates no init container, Job, KubeBlocks cluster, Redis, ObjectStorageBucket, ConfigMap, or Secret.

**Configuration:**

- **Image and runtime variables**: Pins `ghcr.io/h-quer/tzeentch@sha256:0e25cc3166894e7b49e38cce7a90c81628715b08637b3a7e5427280163ff0887` with `imagePullPolicy: IfNotPresent`. Sets `ABS_INTEGRATION=False` and `DATABASE_PATH=/app/data/library.sqlite`. The upstream server listens on port `3000`.
- **Generated addresses and replicas**: `app_name` and `app_host` default to `tzeentch-${{ random(8) }}`. The App URL and Ingress host are derived from `app_host` and `SEALOS_CLOUD_DOMAIN`; StatefulSet minimum and maximum replicas are both fixed at `1`.
- **Persistence layout**: `/app/data/library.sqlite` stores books and normalized tags in SQLite WAL mode, with `library.sqlite-wal` and `library.sqlite-shm` alongside it. On boot the server creates `data/covers` and a default `data/custom.css`, initializes or migrates the schema, normalizes published dates, repairs tag references, and resyncs tag rows. A legacy `library.csv` is migrated once and renamed to `library.csv.bak`; later CSV exports are generated directly from SQLite by `GET /api/export`.
- **UI configuration**: When settings are saved in the interface, `/app/data/ui-config.json` stores theme, card and list fields, per-shelf view modes, sorting, and optional Audiobookshelf credentials. The file lives on the same PVC and survives Pod replacement.
- **Authentication boundary**: Upstream intentionally provides no login, user roles, API tokens, or signup flow. `/`, `/api/books`, `/api/stats`, `/api/export`, `/api/import/goodreads`, and all mutating endpoints accept requests without authentication. The template ships no credentials and defines no password-recovery path. Protect the Ingress with an external auth proxy or restrict network access before storing personal data.
- **Audiobookshelf integration**: Disabled by default through `ABS_INTEGRATION=False`. Set the environment variable to the exact case-sensitive value `True` on the StatefulSet and restart the Pod to show the top-bar sync action, then configure the Audiobookshelf URL, API key, and optional library name in the dialog. Upstream stores the API key in plain text inside `/app/data/ui-config.json`. External Audiobookshelf sync was not exercised because no Audiobookshelf server was available during template validation.
- **Metadata lookup and timezone**: Add Tome searches Open Library (`openlibrary.org`), Audible (`api.audible.com` and regional Audible domains for ASIN queries), and Goodreads (`www.goodreads.com`). No container `TZ` is set. Reading dates are stored as `YYYY-MM-DD` text, and the UI uses the browser's local date for its Today shortcuts.
- **Health probes**: Startup, readiness, and liveness call `GET /api/stats` on the named `http` port. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Security context**: The Pod runs as non-root UID/GID/fsGroup `1000` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Ingress limits**: The root Ingress allows request bodies up to `32m` and uses 300-second upstream read and send timeouts. CSV imports and cover downloads remain far below this limit under normal personal-library usage.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tzeentch StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

Live Sealos tuning on 2026-12-18 rejected `500m / 256Mi` because its `0.5365`-core peak exceeded the 70% CPU headroom bound and the stability window recorded `6.74%` CFS throttling, accepted `1 / 256Mi`, and selected `1 / 128Mi` with `100m / 12Mi` requests after a final cold rollout completed `/`, `/api/stats`, `/api/books`, global search, CSV export, book creation, update, filtered listing, tags, and a 68-second stability window with a `0.349`-core sampled peak (`34.9%` of the limit), `0.73%` CFS throttling, `100.85Mi` memory peak, zero OOM kills, and zero restarts.

## Why Deploy Tzeentch on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, providing the compute, storage, HTTPS, and operations layer for a personal book tracker:

- **One-click deployment**: Create the StatefulSet, `1Gi` persistent claim, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS access**: Receive a certificate-backed hostname without maintaining a separate ingress controller or certificate pipeline.
- **Persistent storage**: Keep SQLite data, covers, custom CSS, and interface preferences on a managed claim that survives Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `100m / 12Mi` requests and `1 / 128Mi` limits, then raise CPU, memory, or storage as your library grows.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same workspace and resource cards.

## Deployment Guide

1. Open the [Tzeentch template](https://sealos.io/products/app-store/tzeentch) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template has no required inputs and no deploy-time credentials.
3. A typical deployment completes in 2-3 minutes. Open Canvas after deployment to follow the StatefulSet, Pod, PVC, Service, Ingress, and App resources while the image is pulled and the volume binds.
4. Wait for the StatefulSet Pod to report `1/1 Running` with zero restarts and the `1Gi` claim to report `Bound`.
5. Open the App card or generated `https://<app-host>.<Sealos domain>` address. Tzeentch opens the Overview screen directly because the application has no login page.
6. Confirm that Overview charts load, switch between **Reading**, **Read**, **Backlog**, **Wishlist**, and **Dropped**, click **Add Tome** to inspect the search dialog, and open **Settings** to review views, fields, Goodreads import, and CSV export.
7. Inspect the Pod log for repeated errors and establish a backup routine for `/app/data` before storing a production library. Add an authentication proxy if the address is reachable from the public internet.

## Access and Security

The public entry is `https://<app-host>.<Sealos domain>/`. Tzeentch has no built-in authentication, no user accounts, no default username or password, no signup page, no roles, and no password-recovery flow. Upstream documents this as an intentional design decision and recommends an authentication proxy for any network-exposed deployment. The template reproduces that upstream behavior and creates no credentials.

1. Open `https://<app-host>.<Sealos domain>/` in a browser.
2. The library opens immediately on **Overview** when the database is empty or populated. No login prompt or first-user setup appears.
3. Anyone who can reach the URL can view the library, create, edit, or delete books, change settings, import CSV files, call `/api/export`, and read or modify every API route.
4. Treat the generated URL as a private access link. For real personal data, place a tested authentication proxy in front of the endpoint, such as Keycloak, Authentik, Authelia, or Caddy basic auth, or reach the service through a VPN or private network.
5. Because the application has no accounts, password reset and recovery happen in that external authentication layer. Rotating the proxy credentials has no effect on book data stored in SQLite.

If the URL was shared publicly, protect the endpoint first, then review the library because earlier visitors had full write and export access. Deleting the Pod or changing the host alone does not clear the PVC.

## Using Tzeentch

### Shelves, overview, and book details

The top navigation exposes **Overview**, **Reading**, **Read**, **Backlog**, **Wishlist**, and **Dropped**. Overview renders category, format, rating, and reading-completion charts from `/api/stats`. Each shelf can use cards or a list, and global search queries `/api/search/global` across the local library. Opening a book shows its details, dates, rating, tags, cover, and notes; existing books can be edited and saved from the detail dialog.

Live validation covered the homepage, overview charts, Add Tome dialog, shelf views, a book detail dialog, changing a book from Wishlist to Reading and clearing its dates, closing the dialog, and confirming the saved record after a Pod rollout. The SQLite record and CSV export remained available across all resource-tuning restarts.

### Adding books and metadata lookup

**Add Tome** opens a search interface with **Open Library**, **Audible**, and **Goodreads** sources. The Pod must be able to resolve and reach those public services over HTTPS. During Sealos validation, requests from the Pod to Open Library timed out, and searching for `Dune` returned HTTP `500` with a network timeout in the log. This is an outbound network dependency of the upstream metadata search.

When external lookup works, search by title, author, ISBN, or ASIN, select a result, choose a shelf and format, set dates, rating, and tags, and save the book. When external lookup is unavailable, use the Goodreads CSV importer, or create a minimal book through the public API and complete the details in the book dialog:

```bash
curl -X POST https://<app-host>.<Sealos domain>/api/books \
  -H 'Content-Type: application/json' \
  -d '{"title":"The Left Hand of Darkness","author":"Ursula K. Le Guin","status":"Backlog","format":"Print"}'
```

The API returns the created record including its numeric `id`. Open the book in the UI to fill in dates, rating, series, tags, and notes. Existing-record updates use `PATCH /api/books/<id>`, and deletion uses `DELETE /api/books/<id>`.

### CSV import and export

Open **Settings → Data** to import a Goodreads CSV export or extract the current library. The importer accepts the standard Goodreads columns (`Book Id`, `Title`, `Author`, `ISBN`, `ISBN13`, `My Rating`, `Publisher`, `Binding`, `Number of Pages`, `Year Published`, `Date Read`, `Date Added`, `Bookshelves`, `Exclusive Shelf`, and `My Review`). It maps `currently-reading` to Reading, `read` to Read, `to-read` to Wishlist, preserves personal shelves as tags, and parses series suffixes such as `(Hainish Cycle, #5)`. An optional format selector can force every imported row to Print, Ebook, or Audiobook.

Live validation imported a correctly quoted Goodreads CSV row with HTTP `200` and verified status Read, rating `5`, series `Hainish Cycle` number `5`, ISBN `9780061054884`, publisher, page count, dates, tags, and review notes in the resulting record. A malformed row with an unquoted comma in its title shifted columns, so quote any field containing commas. Background cover downloads may fail when outbound metadata access is unavailable; the imported book record still persists.

Export is available from **EXTRACT ARCHIVE** in Settings or directly from `GET /api/export`. Live validation returned `text/csv` with the complete column header and book rows. Save exports outside the Pod or download them before deleting a PVC.

### Optional Audiobookshelf sync

The template starts with `ABS_INTEGRATION=False`, matching the official Compose default. To enable the sync action, set the StatefulSet environment variable to the exact value `True` and restart the Pod:

```bash
kubectl -n <namespace> set env statefulset/<app-name> ABS_INTEGRATION=True
kubectl -n <namespace> rollout restart statefulset/<app-name>
```

After the Pod becomes Ready, open the sync icon in the top bar and enter the Audiobookshelf server URL, API key, and optional library name. Choose all items or items updated from a date, and choose an overwrite mode: fill empty fields, preserve existing reading dates, or overwrite all metadata. Saving credentials writes them to `/app/data/ui-config.json`, where the API key is stored as plain text. Protect the PVC and its backups accordingly.

### Health and runtime checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/stats
curl -fsS https://<app-host>.<Sealos domain>/api/books
curl -sS -o /tmp/tzeentch-library.csv -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/export
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

Healthy responses return HTTP `200` for `/api/stats`, `/api/books`, and `/api/export`. The export endpoint returns a CSV attachment named `library_export.csv`. Normal startup logs include `Resyncing tags across all books on startup`, `Retroactively normalizing published dates`, and `Server running on http://localhost:3000`. Missing static assets fall back to the React `index.html` with HTTP `200` because the server serves a single-page application; unknown `/api/*` paths are handled by the page fallback in production mode as well.

## Data Persistence and Backups

The `1Gi` ReadWriteOnce claim mounted at `/app/data` holds the entire persistent state:

- `library.sqlite`, `library.sqlite-wal`, and `library.sqlite-shm` contain books, reading dates, statuses, ratings, notes, and tag relationships. WAL mode keeps recent writes in the `-wal` file until checkpointing, so include all three files in a cold backup.
- `covers/` stores locally downloaded book covers, including covers imported from Goodreads or synced from Audiobookshelf.
- `ui-config.json` stores saved view, theme, sort, and optional Audiobookshelf settings, including its plaintext API key.
- `custom.css` stores optional theme overrides and is recreated with the default template when missing.
- `library.csv` is read only for legacy one-time migration and is renamed to `library.csv.bak` after a successful import.

For a consistent backup, use the **EXTRACT ARCHIVE** CSV export for a human-readable copy and stop writes before copying the SQLite files. On a running Pod, `sqlite3 /app/data/library.sqlite ".backup '/tmp/library.sqlite'"` runs inside the container and creates a consistent snapshot only if the `sqlite3` CLI is present; the image may omit it, so the reliable portable method is exporting CSV through the UI or API and archiving `/app/data` during a maintenance stop. Back up `covers/` and `ui-config.json` alongside the database if you need covers and saved Audiobookshelf settings.

Reusing the same `app_name` reconnects the new Pod to the existing StatefulSet claim. Deploying with a new `app_name` creates a new empty claim. Keep backups private because `ui-config.json` can contain API credentials and the library itself may contain personal notes.

## Scaling

This template intentionally fixes the StatefulSet to one replica with `spec.replicas: 1`, Launchpad minimum and maximum annotations of `1`, SQLite storage on a ReadWriteOnce volume, and process-local state such as the search cache and last active tab. Running multiple replicas would split SQLite writes, attach the same ReadWriteOnce claim to multiple Pods, and produce inconsistent reading state. Scale vertically by adjusting CPU, memory, or the `1Gi` claim.

Use the Sealos resource cards or `kubectl set resources statefulset/<app-name>` and move one Sealos ladder step at a time. The measured personal low-load baseline is `requests: cpu 100m, memory 12Mi` and `limits: cpu 1, memory 128Mi`. The `500m` CPU tier exceeded the 70% headroom bound and produced `6.74%` CFS throttling; `1 / 128Mi` passed with a `0.349`-core peak and `100.85Mi` memory peak. For large CSV imports, big cover archives, or heavier concurrent browsing, raise memory to `256Mi` first and re-run a 60-second stability check with zero OOM kills and zero restarts. If outbound metadata search becomes available, include those interactive searches in the validation flow.

Storage growth lives on the `1Gi` claim. Back up first, then expand the PVC through the `openebs-backup` StorageClass if it supports volume expansion, or restore into a larger claim. Covers and SQLite WAL files can grow with library size. Recheck `/app/data` usage and keep free space for SQLite checkpoints and temporary CSV import uploads.

## Troubleshooting

### Add Tome metadata search times out or returns HTTP 500

Metadata lookup depends on outbound HTTPS from the Pod. Check connectivity from the application container:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- \
  node -e "fetch('https://openlibrary.org/search.json?title=Dune&limit=1').then(r=>console.log(r.status)).catch(console.error)"
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

In the 2026-12-18 Sealos test, the container could not connect to Open Library and the UI search surfaced HTTP `500`. Verify cluster egress rules, DNS, proxies, and upstream availability. Until outbound metadata lookup works, import a Goodreads CSV, or create a minimal record through `POST /api/books` and complete its details in the book modal. Local editing, search, shelves, and CSV export do not require internet access.

### The public deployment opens without a login prompt

This behavior is expected because Tzeentch ships without authentication. Every visitor with the URL can mutate and export the library. Do not treat the URL as a secret or store sensitive notes until you place an authentication proxy in front of it, such as Keycloak, Authentik, Authelia, or Caddy basic auth, or restrict access to a private network. There is no application password to reset because no application account exists. Review and clean the library if an unprotected URL was reachable by untrusted users.

### Pod is OOMKilled, restarting, or throttled

Inspect events and the last container state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

Use `requests: cpu 100m, memory 12Mi` and `limits: cpu 1, memory 128Mi` as the baseline. The `500m` CPU tier failed CPU headroom during cold start, while `128Mi` passed with a `100.85Mi` peak. Larger libraries, many covers, CSV imports, or metadata requests need more memory; raise to `256Mi`, restart, and repeat a 60-second check for zero OOM kills and restarts.

### PVC stays Pending or `/app/data` is not writable

Check the claim and StorageClass:

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-appvn-data-<app-name>-0
```

The template requests `1Gi` ReadWriteOnce from `openebs-backup` and runs as UID/GID/fsGroup `1000` with `fsGroupChangePolicy: OnRootMismatch`. Confirm the StorageClass exists and the claim is `Bound`. If you changed the security context, preserve write access for UID/GID `1000` on `/app/data`. Deleting the PVC destroys the library, covers, and saved settings.

### Library is missing after redeployment or the volume is full

StatefulSet claims are named from the application name. A deployment with a new `app_name` creates an empty claim; reusing the original name reattaches the previous data when the namespace and claim still exist. Check the Pod and PVC logs before deleting anything:

```bash
kubectl -n <namespace> get statefulset,pod,pvc
kubectl -n <namespace> exec statefulset/<app-name> -- df -h /app/data
```

If SQLite reports `SQLITE_FULL`, free space in the claim or expand it after backing up. Remove unused covers or large duplicate imports only after exporting a CSV copy. Use the same `app_name` when restarting or resizing the deployment.

### Imported CSV loses columns or dates

Goodreads CSV files quote fields containing commas, such as series suffixes in titles and multi-line reviews. Editing the file without quotes shifts columns and produces malformed records. Re-export from Goodreads, keep all commas inside double quotes, use ISO `YYYY-MM-DD` dates where possible, and remove the malformed record before importing again. The importer maps `Date Added` to started reading and `Date Read` to finished reading.

### Get help

Review the [Tzeentch README](https://github.com/h-quer/Tzeentch/blob/main/README.md), [official Dockerfile](https://github.com/h-quer/Tzeentch/blob/main/Dockerfile), and [Tzeentch GitHub issues](https://github.com/h-quer/Tzeentch/issues). When reporting a deployment problem, include the template name, image digest, Pod status, recent sanitized logs, storage status, outbound connectivity results, and the exact HTTP response from the failing route.

## License

Tzeentch is released under the [GNU General Public License v3.0](https://github.com/h-quer/Tzeentch/blob/main/LICENSE). Review the upstream license and the terms of any metadata provider, identity proxy, Audiobookshelf server, or backup service you connect before redistributing or operating this template in production.
