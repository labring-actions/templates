# Deploy and Host Karakeep on Sealos

Karakeep is a self-hosted bookmark manager that saves links together with full-text search, automatic tagging, full-page archives, screenshots, and PDFs. This Sealos template runs Karakeep 0.35.0 with Chrome, Meilisearch, three persistent volumes, and a managed HTTPS endpoint.

![Karakeep dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/karakeep/website-screenshot.webp)

## About Hosting Karakeep

Karakeep gives one searchable library for bookmarks, articles, images, and documents. A saved URL can keep its readable text, a full-page HTML archive, a screenshot, and a PDF. Lists, tags, highlights, archived bookmarks, full-text search, AI tagging, and browser, mobile, API, and feed integrations help organize a growing collection.

This template creates one StatefulSet with three containers. The Karakeep container runs the Next.js web application and the background crawler workers on port `3000`. The Chrome container provides headless Chromium on port `9222` for rendering, screenshots, and PDF capture. The Meilisearch container provides full-text and vector search on port `7700`. All three communicate over Pod-local `127.0.0.1` addresses.

The deployment uses three 1Gi volumes. Karakeep stores its SQLite database, assets, archives, screenshots, PDFs, and application data under `/data`. Chrome gets a separate `/dev/shm` volume for shared memory. Meilisearch keeps its database under `/meili_data`. The generated authentication and search secrets, HTTPS certificate, and public host stay stable for the deployment lifetime.

## Common Use Cases

- **Build a personal knowledge library**: Save articles, documentation, and reference pages with readable text and permanent archives.
- **Keep a searchable reading list**: Full-text search, tags, lists, and highlights make saved material easy to revisit.
- **Preserve changing pages**: Keep HTML, screenshots, and PDFs before a source changes or disappears.
- **Collect research material**: Use the browser extension, mobile app, REST API, and single sign-on links to capture links from any device.
- **Organize team reading**: Share lists, invite users, and use per-user collections with the first account as administrator.
- **Discover related content**: Use automatic tagging and AI-assisted summaries when a model provider is configured.

## Dependencies for Karakeep Hosting

The template includes the Karakeep web application and worker, headless Chrome, Meilisearch, generated secrets, three persistent volumes, a Service, a managed HTTPS Ingress, and an App entry. A browser is required for first-time registration and administration. Crawling, screenshots, full-page archives, PDFs, metadata, and favicons need outbound access to the sites you save. Automatic tagging and summaries need an OpenAI-compatible model provider.

### Deployment Dependencies

- [Karakeep website](https://karakeep.app) - Product overview, hosted service, and release notes
- [Karakeep documentation](https://docs.karakeep.app) - Installation, configuration, administration, and API guides
- [Karakeep source repository](https://github.com/karakeep-app/karakeep) - Source code, releases, and issue tracker
- [Karakeep container images](https://github.com/karakeep-app/karakeep/pkgs/container/karakeep) - Official application and Chrome images used by this template
- [Karakeep environment variables](https://docs.karakeep.app/configuration/environment-variables) - Supported runtime settings
- [Karakeep security guide](https://docs.karakeep.app/administration/security-considerations) - Public exposure and archive considerations
- [Meilisearch documentation](https://www.meilisearch.com/docs) - Search engine configuration and operations
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Karakeep StatefulSet**: One replica running `ghcr.io/karakeep-app/karakeep:0.35.0` on port `3000`. It serves the Next.js application and runs the crawler, search, inference, asset, and maintenance workers in the same process group.
- **Chrome sidecar**: `ghcr.io/karakeep-app/karakeep-chrome:158.0.8127.88-r2` on port `9222`, launched with `--disable-gpu`, `--disable-dev-shm-usage`, hidden scrollbars, automation-control flags, and a `1440x900` window. The application reaches it through `BROWSER_WEB_URL=http://127.0.0.1:9222`.
- **Meilisearch sidecar**: `getmeili/meilisearch:v1.55.0` on port `7700`, protected by a generated master key. It runs in production mode with telemetry disabled, one indexing thread, a `512MiB` indexing budget, and reduced indexing memory usage.
- **Application storage**: The `/data` volume holds `DATA_DIR`, the SQLite database, uploaded assets, readable content, full-page archives, screenshots, PDFs, and per-bookmark data.
- **Chrome shared memory**: The `/dev/shm` volume gives Chromium writable shared memory without relying on the node's default size.
- **Search storage**: The `/meili_data` volume stores `MEILI_DB_PATH=/meili_data/data.ms`.
- **Archive profile**: `CRAWLER_FULL_PAGE_ARCHIVE=true` and `CRAWLER_STORE_PDF=true` preserve a complete local webpage and a PDF for each crawl. `CRAWLER_ENABLE_ADBLOCKER=false` skips adblock-list downloads that this deployment cannot fetch from GitHub.
- **Crawler limits**: `CRAWLER_PARSE_TIMEOUT_SEC=180` gives large pages enough time to finish metadata and readable-content extraction. `CRAWLER_JOB_TIMEOUT_SEC=300`, `CRAWLER_FULL_PAGE_ARCHIVE_MAX_SIZE_MB=32`, `CRAWLER_PARSER_MEM_LIMIT_MB=768`, and `CRAWLER_SCREENSHOT_TIMEOUT_SEC=30` bound each job while keeping a 4.9 MB standards page within reach.
- **Service and Ingress**: ClusterIP port `80` forwards to Karakeep on port `3000`. The managed Ingress provides TLS, a `32m` request-body limit, 300-second proxy timeouts, and larger header buffers.
- **App entry**: Opens the generated HTTPS address and lands on the sign-in page for an existing library or the registration page for a new installation.

**Configuration:**

- **Karakeep image**: `ghcr.io/karakeep-app/karakeep:0.35.0`
- **Chrome image**: `ghcr.io/karakeep-app/karakeep-chrome:158.0.8127.88-r2`
- **Meilisearch image**: `getmeili/meilisearch:v1.55.0`
- **Application port**: `3000`
- **Authentication URL**: `NEXTAUTH_URL=https://<generated-host>`
- **Authentication secret**: Generated with `defaults.nextauth_secret` and reused across restarts
- **Search secret**: Generated with `defaults.meili_master_key` and shared by the application and Meilisearch
- **Application data**: `DATA_DIR=/data` on a 1Gi volume
- **Chrome shared memory**: `/dev/shm` on a 1Gi volume
- **Search data**: `MEILI_DB_PATH=/meili_data/data.ms` on a 1Gi volume
- **Crawler browser**: `BROWSER_WEB_URL=http://127.0.0.1:9222`
- **Full-page archive**: Enabled
- **PDF capture**: Enabled
- **Adblocker**: Disabled
- **Parse timeout**: `180` seconds
- **Job timeout**: `300` seconds
- **Parser memory**: `768MiB` for the parse subprocess
- **Timezone**: `Asia/Shanghai`
- **Health checks**: Karakeep uses `/api/health`, Chrome uses `/json/version`, and Meilisearch uses `/health`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Karakeep | 300m | 3 | 204Mi | 2048Mi | 1Gi data + 500Mi-2Gi ephemeral |
| Chrome | 100m | 1 | 102Mi | 1024Mi | 1Gi shm + 1Gi-5Gi ephemeral |
| Meilisearch | 100m | 1 | 102Mi | 1024Mi | 1Gi data + 100Mi-1Gi ephemeral |

The final template reached `3/3 Ready` with zero restarts. A 60-second workflow of 65 page transitions across bookmarks, search, tags, lists, favourites, archive, and a bookmark preview added zero CFS throttled periods in all three containers, averaged `13.8m`, `0.5m`, and `0.1m` CPU, and kept memory near `636Mi`, `229Mi`, and `22Mi`. A crawl of the 4.9 MB RFC 9110 page produced a `1,689,330`-byte full-page archive, a `1,745,690`-byte PDF, a `135,744`-byte screenshot, and a `5,798`-byte readable HTML asset. Search returned the bookmark, and a Pod restart preserved the administrator account, bookmark, all four attachments, search results, and Reader content.

The namespace LimitRange assigns every container `100Mi` of ephemeral storage by default. Chrome writes its profile and temporary render data to the container filesystem, so that default evicted the Pod during a large crawl. The template sets explicit requests and limits for all three containers; the performance figures above come from a Pod created with those fields.

## Why Deploy Karakeep on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the runtime, storage, networking, and operations layer for Karakeep in one interface:

- **One-click deployment**: Create Karakeep, Chrome, Meilisearch, secrets, volumes, Service, Ingress, and App entry from one template.
- **Kubernetes foundation**: Run the full bookmark stack as one StatefulSet with health checks and resource controls.
- **Pay-as-you-go resources**: Start with the measured request and limit profile and adjust CPU, memory, or storage from the Canvas resource cards.
- **Persistent archives**: Keep the database, preserved pages, screenshots, PDFs, and search index across Pod restarts.
- **Public HTTPS**: Publish the dashboard through a managed TLS host with no separate reverse proxy.
- **Operational visibility**: Inspect Pods, logs, events, resource usage, and restarts from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Karakeep template](https://sealos.io/products/app-store/karakeep) and click **Deploy Now**.
2. Review the generated application name and HTTPS host. The template needs no additional inputs.
3. Wait 2-3 minutes for the StatefulSet, Chrome, Meilisearch, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. A new installation shows the sign-in page with a **Sign Up** entry.
5. Create the first account under **Sign Up**. The first registered user becomes the administrator.
6. Add a bookmark with **New Bookmark**, paste a URL, and wait for crawling, screenshots, archives, and search indexing to finish.
7. Open `/admin/overview` to verify the Meilisearch, Chrome, and storage connections.
8. Install the browser extension or mobile app from `/help/quick-sharing` for faster capture.

### First Login and Administrator Creation

Karakeep promotes the first registered user to administrator. Open **Sign Up**, enter a name, email address, and password, and submit the form. After registration, sign in with the same credentials. The administrator can view `/admin/overview`, manage users, and change instance settings.

The template ships no default administrator account and stores password hashes in SQLite. Save the first account in a password manager before leaving the registration page. Registration stays open by default; after the administrator exists, set `DISABLE_SIGNUPS=true` in the Canvas environment settings when you want to restrict public sign-ups.

### Saving and Archiving Bookmarks

Use **New Bookmark**, paste a URL, choose a list, and submit. Karakeep stores the bookmark immediately and queues crawl work. The worker opens the page in Chrome, captures metadata and readable text, writes a screenshot, asks Monolith for a full-page HTML archive, and prints a PDF when the target site allows it.

Bookmark cards show the available preserved formats. Open a bookmark to switch between the readable view, the original page, the screenshot, the HTML archive, and the PDF. Full-text search becomes available after the search worker indexes the bookmark.

### Enabling AI Tagging

Automatic tagging and summaries are optional. Add an OpenAI-compatible provider through the environment or the instance settings, then enable inference for the account or instance. Without a provider, crawling, screenshots, archives, PDFs, search, tags, and manual organization continue to work; the inference worker reports that no client is configured and skips the job.

## Using Karakeep

**Bookmarks** is the main library with list and card views, sorting, filters, bulk actions, and archived items. **Lists** groups bookmarks for a person or team. **Tags** provides cross-list organization. **Highlights** stores annotated passages. **Search** queries the Meilisearch index. **Settings** manages account preferences, API keys, and integrations. **Admin** shows user, storage, and service status.

The quick-sharing page at `/help/quick-sharing` links to browser extensions and mobile apps. The REST API accepts bearer tokens created in account settings, so scripts and automation can add or query bookmarks.

## Backups and Persistence

Back up the `/data` volume together with the `/meili_data` volume. `/data` contains the authoritative SQLite database, uploaded assets, preserved pages, screenshots, and PDFs. `/meili_data` contains the search index and can be rebuilt from `/data`, but backing up both shortens recovery and preserves ranking state.

The `/dev/shm` volume is runtime scratch space and does not need a content backup. Keep the generated `NEXTAUTH_SECRET` and `MEILI_MASTER_KEY` with the volume backup so a restored deployment can decrypt sessions and reconnect to an existing search database.

## Scaling

Scale vertically first. Increase the Karakeep memory limit when many crawls, full-page archives, or PDFs run together. Raise the Chrome limit when rendering large or JavaScript-heavy pages. Raise the Meilisearch memory limit and indexing budget together for a larger library.

The template uses one StatefulSet replica because Karakeep, Chrome, Meilisearch, and the ReadWriteOnce volumes share one Pod. For a larger deployment, separate the workers and search service, move assets to shared object storage, and use an external database before adding replicas.

## Troubleshooting

### The first visit opens the sign-in page

An administrator already exists in SQLite, so Karakeep no longer treats the installation as new. Use the saved administrator credentials. If the password is lost and no email provider is configured, reset it through the database or recreate the deployment with its volumes removed.

### The Pod stays in `ContainerCreating` or `Pending`

Check that all three 1Gi PVCs are bound and that the node has enough CPU and memory for the requested resources. The StatefulSet needs three volumes before any container can start. Inspect Pod events for image-pull, scheduling, or volume-provisioning errors.

### Chrome or PDF capture fails

Check the `chrome` container logs and confirm that `/json/version` returns ready on port `9222`. The template gives Chrome a dedicated `/dev/shm` volume and starts it with `--disable-dev-shm-usage`. Some sites block automation, require authentication, or render pages too large for the configured limits; those pages can still keep their readable text and metadata.

### Chrome is evicted with an ephemeral storage error

Pod events show `Container chrome exceeded its local ephemeral storage limit`. Confirm that the Chrome container declares both `requests.ephemeral-storage` and `limits.ephemeral-storage`; clusters with a LimitRange will otherwise assign a small default to every container. The template uses `1Gi` / `5Gi` for Chrome, `500Mi` / `2Gi` for Karakeep, and `100Mi` / `1Gi` for Meilisearch.

### Full-page archives or PDFs are missing

Confirm that `CRAWLER_FULL_PAGE_ARCHIVE=true` and `CRAWLER_STORE_PDF=true` are present on the Karakeep container, then refresh the bookmark's crawl. The archiver downloads page sub-resources and can fail on sites that block those requests. PDFs can also be empty when Chrome cannot print the page; inspect the crawler log for the capture result.

### Large pages stay in the parsing stage or fail with a timeout

The parse subprocess extracts metadata and readable text after Chrome loads the page. Pages several megabytes in size can need more than the default 60 seconds and more than 512 MiB of parser memory. The template raises `CRAWLER_PARSE_TIMEOUT_SEC` to `180` and `CRAWLER_PARSER_MEM_LIMIT_MB` to `768`. If a larger page still times out, raise the parse timeout and parser memory together, then confirm the Karakeep container has enough memory headroom.

### The crawler logs adblock download errors

The template sets `CRAWLER_ENABLE_ADBLOCKER=false` because its deployment cannot fetch adblock lists from GitHub. This keeps crawling and archiving available. Enable the adblocker only after the Pod can reach the list source.

### Search returns no results

Check the Meilisearch container health and logs, then confirm that the search worker completed indexing. A bookmark becomes searchable after its crawl and indexing jobs finish. If `/meili_data` is lost, the index can be rebuilt from the application data.

### The dashboard returns HTTP 502 or 503

Karakeep starts its web server while the crawler and search workers initialize. A cold image pull or a large database migration can take several minutes. Check the startup probe, Pod events, and container logs for database, volume, Chrome, or Meilisearch errors before restarting the deployment.

### Getting Help

- [Karakeep documentation](https://docs.karakeep.app)
- [Karakeep GitHub issues](https://github.com/karakeep-app/karakeep/issues)
- [Karakeep Discord](https://discord.gg/karakeep)
- [Sealos documentation](https://sealos.io/docs)

## License

Karakeep is released under the [GNU Affero General Public License v3.0](https://github.com/karakeep-app/karakeep/blob/main/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
