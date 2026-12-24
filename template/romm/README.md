# Deploy and Host RomM on Sealos

RomM is a self-hosted ROM manager that scans a game library, enriches titles with metadata, organizes collections, and plays supported systems in the browser. This Sealos template runs RomM 5.4.1 with PostgreSQL 16.4, an internal Valkey cache, persistent storage, and a managed HTTPS endpoint.

![RomM dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/romm/website-screenshot.webp)

## About Hosting RomM

RomM provides one interface for a personal game library. It identifies platforms and ROM files, fetches covers and metadata from enabled providers, tracks play sessions and saves, supports collections, and launches browser-based emulators for compatible systems. A built-in Valkey instance handles cache and background task data, while PostgreSQL stores users, platforms, games, metadata, collections, devices, and activity.

This template creates one RomM StatefulSet and one KubeBlocks PostgreSQL cluster. RomM listens on port `8080`; the Service and Ingress publish the web interface through a managed HTTPS host. Two 1Gi volumes preserve `/romm` and `/redis-data`, and a third 1Gi volume belongs to PostgreSQL. The template requests `800m` CPU and `204Mi` memory for RomM with limits of `8` CPU and `2048Mi`; the database uses the standard `500m / 512Mi` profile.

The first visit opens RomM's three-step setup wizard. Select the platforms to create, choose the initial administrator credentials, and review the enabled metadata sources. The `ROMM_AUTH_SECRET_KEY` is generated during deployment and stays stable across Pod restarts so sessions, encrypted configuration, and notification secrets remain valid.

## Common Use Cases

- **Consolidate a game library**: Scan ROM folders by platform and manage titles, files, covers, manuals, saves, and screenshots in one catalog.
- **Play in the browser**: Use the bundled EmulatorJS, Ruffle, js-dos, PICO-8, EasyRPG, and PSX runtimes where the platform and file format support them.
- **Organize favorites**: Create standard and smart collections, mark favorites, and expose selected collections to other users.
- **Share a family library**: Add users and permission groups without sharing the administrator account.
- **Preserve game state**: Store saves, save states, screenshots, and metadata on persistent volumes.
- **Track play activity**: Review recent additions, play sessions, achievements, and library statistics from the dashboard.

## Dependencies for RomM Hosting

The template includes RomM, the PostgreSQL cluster, the database credential Secret, two application volumes, the internal Valkey cache, Service, HTTPS Ingress, and App entry. A browser is required for setup and administration. ROM downloads, metadata lookups, and remote artwork may use outbound internet access depending on the metadata providers and emulator options you enable.

### Deployment Dependencies

- [RomM website](https://romm.app) - Product overview and hosting plans
- [RomM documentation](https://docs.romm.app) - Installation, folder structure, metadata, and usage guides
- [RomM source repository](https://github.com/rommapp/romm) - Source code, releases, and issue tracker
- [RomM container image](https://hub.docker.com/r/rommapp/romm) - Official image used by this template
- [RomM folder structure](https://docs.romm.app/latest/Getting-Started/Folder-Structure/) - Platform and game directory conventions
- [KubeBlocks documentation](https://kubeblocks.io/docs) - PostgreSQL cluster operations and backups
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **RomM StatefulSet**: One replica running `rommapp/romm:5.4.1` on port `8080` with the web server, database migrations, library watcher, scheduler, and background workers in one supervised container.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL 16.4 with one replica, a 1Gi volume, and generated credentials.
- **Database connection**: RomM reads the host, port, username, and password from the KubeBlocks `-pg-conn-credential` Secret and uses the `postgresql` driver.
- **Internal Valkey**: The official image runs a local cache on port `6379`; its state is stored on the `/redis-data` volume.
- **Persistent library**: `/romm` stores the game library, resources, assets, configuration, and upload cache.
- **Initialization container**: Waits for PostgreSQL before RomM starts migrations and the supervised runtime.
- **Service and Ingress**: ClusterIP port `80` forwards to port `8080`, with managed TLS, a 32Mi request-body limit, and 300-second proxy timeouts.
- **App entry**: Opens the RomM dashboard and sends new installations to the setup wizard.

**Configuration:**

- **Image**: `rommapp/romm:5.4.1`
- **Container port**: `8080`
- **Database**: PostgreSQL 16.4, database name `postgres`
- **Database storage**: 1Gi ReadWriteOnce volume
- **Application storage**: 1Gi `/romm` and 1Gi `/redis-data`
- **Authentication secret**: Generated with `defaults.auth_secret`
- **Public base URL**: Uses the generated HTTPS host
- **Scan workers**: `2`
- **Web server concurrency**: `4`
- **Timezone**: `Asia/Shanghai`
- **Bundled players**: EmulatorJS, Ruffle, js-dos, PICO-8, EasyRPG, and PSX runtimes included in the image
- **Security context**: Runs as UID and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile
- **Health check**: `GET /api/heartbeat`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| RomM | 800m | 8 | 204Mi | 2048Mi | 2Gi |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final profile completed a cold start with `3.5%` CFS throttled periods. Memory reached about `1.07Gi` during a 60-second navigation window while the web server, scheduler, watcher, and queue workers were active. The template was redeployed from the final file, and the resulting Pod remained ready with zero restarts.

## Why Deploy RomM on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, database, storage, networking, and operations layer for RomM in one interface:

- **One-click deployment**: Create RomM, PostgreSQL, credentials, storage, Service, HTTPS Ingress, and App entry from one template.
- **Managed database**: Run PostgreSQL through KubeBlocks with generated credentials and a persistent volume.
- **Managed HTTPS**: Publish the dashboard and API through a TLS endpoint without configuring a reverse proxy.
- **Persistent library**: Keep game files, artwork, saves, configurations, and cache data across Pod restarts.
- **Resource control**: Adjust application and database CPU, memory, and storage as the library grows.
- **Operational visibility**: Inspect Pods, logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [RomM template](https://sealos.io/products/app-store/romm) and click **Deploy Now**.
2. Review the generated application name and HTTPS host, then deploy the template.
3. Wait 2-3 minutes for PostgreSQL, database migrations, the StatefulSet, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. RomM sends the first visitor to `/setup`.
5. On the platform step, select the systems to create inside `roms/{platform}/{game}` and continue.
6. Create the initial administrator with a username, optional email, and a strong password.
7. Review the metadata sources and finish the wizard.
8. Sign in at `/login`, then upload a ROM or place files in the library volume and run a scan.

### First Login and Administrator Creation

RomM creates the first administrator through the setup wizard while the user table is empty. The required fields are username, password, and password confirmation; email is optional. Save the credentials before finishing the wizard. Later visits use `/login`, and the initial setup pages stop accepting anonymous changes after an administrator exists.

The generated `ROMM_AUTH_SECRET_KEY` signs sessions and protects encrypted configuration. Keep it stable by preserving the deployed Instance defaults. Changing it invalidates existing sessions and makes some encrypted notification configuration unreadable.

### Uploading and Scanning Games

Use **Upload games** from the home page to send files through the browser, or mount the library through the `/romm` volume and use **Run scan**. RomM follows the `roms/{platform}/{game}` structure. A platform must exist in RomM before files uploaded through the API or discovered on disk can be assigned to it.

The Ingress accepts request bodies up to `32Mi`. RomM splits larger files into chunks in the browser, while very large uploads may still be limited by browser memory and the client's network. The Service and Ingress use a 300-second read and send timeout for each request.

## Using RomM

**Home** shows recently added games, random picks, anniversaries, library statistics, platforms, and collections. **Platforms** groups games by system and opens scanning and platform settings. **Collections** stores user-created groups and smart filters. **Search** queries titles across the library.

A game page exposes files, metadata, covers, manuals, notes, saves, save states, screenshots, and compatible players. Administrators can edit metadata, lock provider fields, rescan a game, and manage platform folders. The account menu opens profile and administration settings.

Metadata providers are configured at deployment through environment variables or later through RomM settings. Libretro metadata is enabled by default in this template. IGDB, ScreenScraper, MobyGames, SteamGridDB, RetroAchievements, Hasheous, and other providers require their own credentials and outbound access.

## Backups and Persistence

The RomM library and configuration live on `/romm`. The internal Valkey cache lives on `/redis-data`. PostgreSQL stores the relational catalog, users, collections, permissions, devices, and activity. The template uses 1Gi volumes for each path, so attach additional storage when a larger ROM library is required.

Back up the PostgreSQL database with the `-pg-conn-credential` Secret or the workspace's KubeBlocks backup capability. Back up `/romm` together with the database so file paths and catalog rows remain consistent. Deleting the PostgreSQL Cluster with its `Delete` termination policy removes the database volume.

## Scaling

Start with more memory when scanning large libraries, generating artwork, or running several browser players. The tested `2048Mi` limit handled a small library and normal administration. Large collections can justify `4096Mi` or more, and SSD-backed volumes improve scan and metadata performance.

The official image runs multiple supervised processes in one container, so scale vertically first. For higher web concurrency, increase `WEB_SERVER_CONCURRENCY` and memory together, then raise the CPU limit if scans overlap with dashboard use. Scale PostgreSQL CPU, memory, connections, and storage separately as the catalog grows.

## Troubleshooting

### The browser stays on the setup wizard

Confirm that no administrator exists and that `/api/heartbeat` reports `SHOW_SETUP_WIZARD: true`. The setup endpoints require a writable `/romm` volume and a reachable PostgreSQL database. If a previous attempt created an administrator, use `/login` and the saved credentials.

### The Pod stays in `Init` or reports a database error

Check the PostgreSQL Cluster status and the `-pg-conn-credential` Secret. The `wait-for-postgres` init container needs a reachable host and port. Inspect PostgreSQL logs and RomM migration logs before changing credentials.

### The dashboard returns HTTP 502 or 503

RomM runs database migrations and starts several supervised processes before the web server becomes ready. Wait for the startup probe, then inspect logs for migration failures, OOM exits, or a volume permission error. A cold image pull can take several minutes.

### An upload returns HTTP 413

The Ingress limit is `32Mi`; the backend also caps each chunk at `64Mi`. Use the browser's chunked upload flow for large files or split the request into smaller chunks. Confirm that no upstream proxy imposes a smaller body limit.

### The library stays empty after a scan

Confirm that the platform folder exists and that the game files match the `roms/{platform}/{game}` structure. Check the platform's filesystem slug and the scan task result. RomM reports unidentified files separately from files it cannot read.

### A metadata provider fails

Provider credentials and outbound network access are required. Open the provider heartbeat or system settings, confirm the key is valid, and retry the scan. Providers can rate-limit or temporarily fail without blocking the rest of the library.

### Data disappears after deleting the deployment

The library, cache, and database volumes belong to the StatefulSet and PostgreSQL Cluster. Preserve the volumes and database credentials before removing or recreating the Instance. The template's `Delete` termination policy removes the database when the Cluster is deleted.

### The Pod restarts with `OOMKilled`

The tested profile kept memory near `1.07Gi` under a `2048Mi` limit. Large scans, metadata bursts, and multiple players raise usage. Increase the memory limit to `4096Mi` or the next available tier, then rerun the operation.

### Getting Help

- [RomM documentation](https://docs.romm.app/)
- [RomM GitHub issues](https://github.com/rommapp/romm/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

RomM is released under the [GNU Affero General Public License v3.0](https://github.com/rommapp/romm/blob/master/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
