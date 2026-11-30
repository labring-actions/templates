# Deploy and Host Linkwarden on Sealos

Linkwarden is a collaborative bookmark manager that saves links, readable articles, screenshots, web archives, and PDFs in one searchable library. This Sealos template runs Linkwarden 2.17.0 with PostgreSQL 16.4, a bundled Meilisearch service, persistent storage, and a managed HTTPS endpoint.

![Linkwarden dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/linkwarden/website-screenshot.webp)

## About Hosting Linkwarden

Linkwarden gives individuals and teams one place to collect, read, annotate, and preserve web content. Each saved link can keep four formats: a full webpage archive, a screenshot, a PDF, and a reader-friendly article. Collections, tags, highlights, public sharing, RSS subscriptions, and full-text search make the saved material easy to revisit.

This template creates one StatefulSet with two containers. The Linkwarden container runs the Next.js web server and the background worker, while the Meilisearch container maintains the search index. A KubeBlocks PostgreSQL 16.4 cluster stores users, collections, links, tags, highlights, sessions, and application settings. The worker starts only after PostgreSQL migrations complete and the local Meilisearch health endpoint reports ready.

The deployment includes three 1Gi volumes. Linkwarden stores preserved pages, screenshots, PDFs, uploaded files, and local application data under `/data/data`. Meilisearch stores its database under `/meili_data/data.ms`. PostgreSQL keeps its relational data on a separate volume. The generated `NEXTAUTH_SECRET`, `MEILI_MASTER_KEY`, PostgreSQL credentials, HTTPS certificate, and public host remain stable for the lifetime of the deployment.

## Common Use Cases

- **Build a research library**: Save articles, documentation, videos, and reference pages with searchable text and permanent archives.
- **Collaborate with a team**: Group bookmarks into shared collections, invite collaborators, and publish selected collections.
- **Read without distractions**: Use the readable view to change typography, highlight passages, and add annotations.
- **Preserve changing content**: Keep a webpage snapshot, PDF, screenshot, and extracted article before a source changes or disappears.
- **Collect and organize links**: Use tags, nested collections, pinned links, bulk actions, and dashboard sections to manage a growing library.
- **Connect external workflows**: Use the REST API, access tokens, browser extension, mobile app, RSS subscriptions, and public sharing endpoints.

## Dependencies for Linkwarden Hosting

The template includes the Linkwarden web and worker processes, Meilisearch, PostgreSQL, generated credentials, three persistent volumes, a Service, a managed HTTPS Ingress, and an App entry. A browser is required for first-time registration and administration. Link preservation, metadata capture, favicons, screenshots, and PDF generation use outbound access to the sites you save.

### Deployment Dependencies

- [Linkwarden website](https://linkwarden.app) - Product overview, hosted service, and release notes
- [Linkwarden documentation](https://docs.linkwarden.app) - User guides, API reference, and self-hosting instructions
- [Linkwarden source repository](https://github.com/linkwarden/linkwarden) - Source code, releases, and issue tracker
- [Linkwarden container image](https://github.com/linkwarden/linkwarden/pkgs/container/linkwarden) - Official image used by this template
- [Linkwarden environment variables](https://docs.linkwarden.app/self-hosting/environment-variables) - Supported runtime settings
- [Linkwarden preservation guide](https://docs.linkwarden.app/usage/preservation) - Archive formats and preservation behavior
- [Meilisearch documentation](https://www.meilisearch.com/docs) - Search engine configuration and operations
- [KubeBlocks documentation](https://kubeblocks.io/docs) - PostgreSQL cluster lifecycle, storage, and backups
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Linkwarden StatefulSet**: One replica running `ghcr.io/linkwarden/linkwarden:v2.17.0` on port `3000`. The start script applies Prisma migrations, waits for Meilisearch, then starts the Next.js server and worker with `concurrently`.
- **Meilisearch sidecar**: `getmeili/meilisearch:v1.13.3` on port `7700`, protected by a generated master key. The application reaches it over `127.0.0.1` inside the Pod.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL 16.4 with one replica, a 1Gi ReadWriteOnce volume, generated credentials, and a dedicated `linkwarden` database schema.
- **Startup coordination**: An init container waits for the PostgreSQL host and port. The Linkwarden start script then applies migrations and polls `http://127.0.0.1:7700/health` before starting the web server and worker.
- **Preservation storage**: The `/data/data` volume stores the `STORAGE_FOLDER` content used for webpage archives, screenshots, PDFs, reader data, and uploaded files.
- **Search storage**: The `/meili_data` volume stores the Meilisearch database at `/meili_data/data.ms`.
- **Service and Ingress**: ClusterIP port `80` forwards to Linkwarden on port `3000`. The managed Ingress provides TLS, a `32m` request-body limit, 300-second proxy timeouts, and larger request-header buffers.
- **App entry**: Opens the generated HTTPS host and lands on registration for a new installation or the dashboard for an authenticated session.

**Configuration:**

- **Linkwarden image**: `ghcr.io/linkwarden/linkwarden:v2.17.0`
- **Meilisearch image**: `getmeili/meilisearch:v1.13.3`
- **Database**: PostgreSQL 16.4, database `postgres`, schema `linkwarden`
- **Database URL**: Built from the KubeBlocks connection Secret with `?schema=linkwarden` to keep Linkwarden tables separate from managed database objects.
- **Authentication URL**: `NEXTAUTH_URL` uses `https://<generated-host>/api/v1/auth`.
- **Authentication secret**: Generated with `defaults.nextauth_secret` and reused across Pod restarts.
- **Search secret**: Generated with `defaults.meili_master_key` and shared by the application and sidecar.
- **Search profile**: Production mode, telemetry disabled, one indexing thread, a `512MiB` indexing budget, reduced indexing memory usage, and a `1024Mi` container limit.
- **Application storage**: `STORAGE_FOLDER=/data/data` on a 1Gi volume.
- **Meilisearch storage**: `MEILI_DB_PATH=/meili_data/data.ms` on a 1Gi volume.
- **Timezone**: `Asia/Shanghai`
- **Security context**: Runs as UID and GID `1000`, disables privilege escalation, drops all Linux capabilities, and uses the `RuntimeDefault` seccomp profile.
- **Health checks**: Linkwarden uses HTTP probes on `/`; Meilisearch uses `/health`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Linkwarden | 400m | 4 | 204Mi | 2048Mi | 1Gi |
| Meilisearch | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |
| PostgreSQL wait init | 50m | 500m | 12Mi | 128Mi | - |

The final template was redeployed from the committed YAML and reached `2/2 Ready` with zero restarts. A 63-second workflow completed 28 navigations across the dashboard, links, pinned links, collections, link details, tags, and search. It added zero CFS throttled periods, used about `31m` CPU on average, kept Linkwarden near `389Mi` and Meilisearch near `24Mi`, and preserved the administrator session, collection, both links, search results, and all four archive formats after a Pod restart.

## Why Deploy Linkwarden on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the application runtime, managed database, persistent storage, networking, and operations layer for Linkwarden in one interface:

- **One-click deployment**: Create Linkwarden, Meilisearch, PostgreSQL, credentials, volumes, Service, Ingress, and App entry from one template.
- **Managed PostgreSQL**: Run PostgreSQL through KubeBlocks with generated credentials and persistent storage.
- **Managed HTTPS**: Publish Linkwarden through a TLS endpoint without configuring a reverse proxy or certificate.
- **Persistent archives**: Keep preserved pages, files, search data, and database records across Pod restarts.
- **Resource control**: Adjust CPU, memory, and storage independently as collections and archive jobs grow.
- **Operational visibility**: Inspect Pods, logs, events, resource usage, and database state from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Linkwarden template](https://sealos.io/products/app-store/linkwarden) and click **Deploy Now**.
2. Review the generated application name and HTTPS host. The template needs no additional inputs.
3. Wait 2-3 minutes for the PostgreSQL cluster, migrations, StatefulSet, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. A new installation sends the first visitor to `/register`.
5. Create the first account with a display name, username, and password of at least eight characters.
6. Sign in at `/login`. The first registered account has user ID `1` and receives administrator access.
7. Create a collection from the sidebar or dashboard, then use **New Link** to save a URL into it.
8. Wait for the preserved-format icons to appear on the link card, then open the link to inspect the webpage, screenshot, PDF, and readable views.

### First Login and Administrator Creation

Linkwarden creates the initial administrator through the normal registration page. Open `/register`, enter a display name, username, and password, and submit **Sign Up**. After the account is created, sign in at `/login` with the same username and password. The first account receives ID `1`, which Linkwarden treats as the administrator.

The template ships no default administrator account and stores passwords as bcrypt hashes in PostgreSQL. Save the credentials in a password manager before completing registration. Registration stays open by default; after the administrator account exists, add `NEXT_PUBLIC_DISABLE_REGISTRATION=true` through the Canvas environment settings when you want to restrict public sign-ups.

### Saving and Archiving Links

Use **New Link**, paste a URL, choose a collection, and submit. Linkwarden stores the bookmark immediately and queues preservation work. The worker captures the full webpage, screenshot, PDF, and readable article when the target site permits access.

The four icons on a saved link open the corresponding preserved format. Webpage archives use Monolith, screenshots use Chromium, PDFs use Chromium print-to-PDF, and the readable view stores extracted article content with typography settings. Search reads the indexed link title and text from Meilisearch.

## Using Linkwarden

**Dashboard** shows totals for links, collections, tags, and pinned items, along with recent and pinned links. **Links** provides the full library with list and card views, filters, sorting, bulk actions, and imports. **Pinned** collects important links. **Collections** groups links and supports nested collections, sharing, and collaborator access. **Tags** provides cross-collection organization.

The global search accepts plain text and operators such as `url:`, `tag:`, `pinned:true`, `before:`, and `after:`. Search results link back to the database records and preserved formats. Access tokens, browser extension setup, imports, public collections, RSS subscriptions, and account preferences are available from the application menus.

## Backups and Persistence

PostgreSQL stores the authoritative relational catalog, including users, collections, links, tags, highlights, sessions, and settings. Back up the KubeBlocks database together with the `/data/data` volume. The two resources form a consistent bookmark archive: the database identifies each item while `/data/data` contains the preserved webpage, screenshot, PDF, and readable files.

The `/meili_data` volume keeps the search index across restarts. Meilisearch is a derived service and can be rebuilt from the database when the index is lost. Keep the generated `MEILI_MASTER_KEY` with the application secrets so the worker can reconnect to an existing search database.

## Scaling

Scale vertically first. Increase the Linkwarden memory limit when many preservation jobs run at once or when users open several large readable articles. Raise the CPU limit when captures overlap with normal dashboard traffic. Increase the Meilisearch memory limit and indexing budget together for larger libraries.

The template uses one StatefulSet replica because Linkwarden, Meilisearch, and local preservation storage share one Pod and one set of ReadWriteOnce volumes. For a larger deployment, separate Meilisearch into its own workload, use shared object storage, and move the worker to a dedicated queue-backed deployment before adding replicas.

## Troubleshooting

### The first visit opens the login page

An administrator already exists in PostgreSQL, so Linkwarden no longer treats the installation as new. Use the saved administrator credentials at `/login`. If the password is lost and no email provider is configured, reset it through the database or recreate the deployment with its volumes removed.

### The Pod stays in `Init` or migrations fail

Check the PostgreSQL Cluster status and the generated `-pg-conn-credential` Secret. The `wait-for-postgres` init container needs a reachable host and port. Inspect PostgreSQL logs and the Linkwarden migration output before changing credentials. The template targets the dedicated `linkwarden` schema and applies all 105 migrations on first boot.

### Meilisearch exits with `OOMKilled`

Meilisearch reads host memory when calculating its default indexing budget and can exceed a small container limit on a large node. The template sets `MEILI_MAX_INDEXING_THREADS=1`, `MEILI_MAX_INDEXING_MEMORY=512MiB`, and `MEILI_EXPERIMENTAL_REDUCE_INDEXING_MEMORY_USAGE=true`. Keep the `1024Mi` container limit and the explicit `/meili_data/data.ms` path when customizing the deployment.

### The worker exits with `ECONNREFUSED 127.0.0.1:7700`

The worker started before Meilisearch accepted requests. The start script polls `/health` before launching the web and worker processes. Confirm that the Meilisearch container is running, its readiness probe passes, and both containers share the same Pod network. Inspect the Meilisearch database path and volume permissions if the sidecar restarts.

### The dashboard returns HTTP 502 or 503

Linkwarden applies database migrations and waits for Meilisearch before the web server starts. A cold image pull or a large migration can take several minutes. Check the startup probe, Pod events, and container logs for database, volume, or search errors before restarting the deployment.

### Login redirects to the wrong host

`NEXTAUTH_URL` must match the public HTTPS host and include `/api/v1/auth`. Recheck the generated Ingress host and the environment value after changing the application host. A mismatched callback URL breaks NextAuth sessions and login redirects.

### Search returns no results

Open the link detail and confirm that preserved content exists. Check Meilisearch logs for completed indexing tasks and inspect worker logs for indexing errors. The worker indexes link title and extracted text; a link becomes searchable after the indexing task completes.

### A preserved format is missing

Confirm that the target site is reachable from the Pod and allows browser access. Some sites block automation, require authentication, or return oversized pages. Open the link menu and refresh preserved formats after the target becomes reachable. Reader extraction can also fail on sites that provide limited article markup while the webpage, screenshot, and PDF formats remain available.

### Getting Help

- [Linkwarden documentation](https://docs.linkwarden.app)
- [Linkwarden GitHub issues](https://github.com/linkwarden/linkwarden/issues)
- [Linkwarden Discord](https://discord.gg/linkwarden)
- [Sealos documentation](https://sealos.io/docs)

## License

Linkwarden is released under the [GNU Affero General Public License v3.0](https://github.com/linkwarden/linkwarden/blob/main/LICENSE.md). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
