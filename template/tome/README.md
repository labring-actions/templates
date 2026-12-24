# Deploy and Host Tome on Sealos

Tome is a self-hosted ebook library server with reading statistics, KOReader sync, OPDS access, and a browser reader for EPUB, PDF, CBZ, and CBR files. This template deploys Tome 3.4.0 as one StatefulSet with three persistent volumes and an HTTPS endpoint on Sealos Cloud.

![Tome website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tome/website-screenshot.webp)

## About Hosting Tome

Tome stores its SQLite database, cover cache, and generated signing key under `/data`. The ebook library lives under `/books`, while `/bindery` provides an inbox for new files. The FastAPI server combines the React web interface, reader, metadata tools, OPDS feed, and reading-session API in one process.

This template runs the official `ghcr.io/bndct-devops/tome:3.4.0` image on port `8080` as UID and GID `1000`. It creates one StatefulSet, three 1Gi ReadWriteOnce volumes, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The first visit opens a setup wizard that creates the administrator account.

The public URL is passed through `TOME_PUBLIC_URL`, so KOReader pairing and generated links use the Sealos HTTPS origin. Tome creates `secret.key` in `/data` on first start and reuses it after Pod replacement, which preserves sessions and signed links.

## Common Use Cases

- **Personal Ebook Library**: Organize EPUB, PDF, comic, and manga files in one browser-accessible collection.
- **KOReader Sync**: Record sessions and synchronize positions between KOReader devices and the web reader.
- **Reading Analytics**: Track streaks, reading time, goals, calendars, series progress, and yearly summaries.
- **Shared Family Library**: Assign libraries, roles, and per-user visibility to household members.
- **OPDS and Mobile Access**: Browse and download books from compatible e-readers and mobile applications.
- **Metadata Curation**: Compare metadata from Hardcover, Google Books, and OpenLibrary, then edit covers and details.

## Dependencies for Tome Hosting

The template includes the Tome application, SQLite storage, the ebook library volume, the bindery inbox, a Service, an Ingress, and an App entry. PostgreSQL, Redis, and external object storage are unnecessary.

### Deployment Dependencies

- [Tome website](https://tome.bndct.sh/) - Product overview, screenshots, and installation guide
- [Tome documentation](https://tome.bndct.sh/docs) - Reader, library, sync, and administration guides
- [Tome GitHub repository](https://github.com/bndct-devops/tome) - Source code, issues, and release notes
- [Container package](https://github.com/bndct-devops/tome/pkgs/container/tome) - Published image tags and platforms
- [Tome releases](https://github.com/bndct-devops/tome/releases) - Version history and upgrade notes
- [KOReader](https://koreader.rocks/) - E-reader application supported by TomeSync

## Implementation Details

**Architecture Components:**

- **Tome StatefulSet**: One replica running `ghcr.io/bndct-devops/tome:3.4.0` on container port `8080`.
- **Data volume**: A 1Gi ReadWriteOnce claim at `/data` stores SQLite, covers, thumbnails, and the generated JWT signing key.
- **Library volume**: A 1Gi ReadWriteOnce claim at `/books` stores imported ebook files.
- **Bindery volume**: A 1Gi ReadWriteOnce claim at `/bindery` receives files for optional automatic import.
- **Service**: ClusterIP port `80` forwards to the Tome HTTP port.
- **Ingress**: A Sealos-managed HTTPS host with a `32m` upload limit, larger request headers, 300-second proxy timeouts, and static-asset caching.
- **App entry**: Opens the Tome library from the Sealos desktop.

**Configuration:**

- **Image**: `ghcr.io/bndct-devops/tome:3.4.0`
- **Web port**: `8080`
- **Service port**: `80`
- **Public origin**: `TOME_PUBLIC_URL` uses the generated Sealos HTTPS hostname
- **Runtime identity**: UID and GID `1000`, with `fsGroupChangePolicy: OnRootMismatch`
- **Database**: SQLite at `/data/tome.db`
- **Upload limit**: `TOME_MAX_UPLOAD_MB=32`, aligned with the Ingress body limit
- **Signing key**: Generated at `/data/secret.key` and persisted across Pod replacement
- **Network services**: `TOME_TELEMETRY=false` and `TOME_UPDATE_CHECK=false`
- **Health checks**: HTTP startup, readiness, and liveness probes against `/api/health`
- **Timezone**: `Asia/Shanghai`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Ephemeral Storage | Persistent Storage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tome | 50m | 500m | 25Mi | 256Mi | 1Gi / 2Gi | 3 × 1Gi |

Live validation covered first-run administrator creation, an EPUB upload with metadata retrieval, title search, the book detail page, and the built-in reader. Subsequent Pod replacements preserved the administrator session and the uploaded book with zero main-container restarts. Runtime memory stayed between `91Mi` and `122Mi`; a cold-start and library-reload sample reached `258m` CPU, while a settled sample was near `28m`.

## Why Deploy Tome on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Tome on Sealos gives you:

- **One-Click Deployment**: Launch the StatefulSet, three persistent volumes, Service, Ingress, and App entry as one application.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the library and reader.
- **Durable Library Storage**: Keep the database, covers, library, and bindery inbox on dedicated persistent volumes.
- **Browser-Based Access**: Read and manage the library from laptops, tablets, and other trusted devices.
- **KOReader Integration**: Use the stable public URL for device pairing and position synchronization.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Controlled Growth**: Expand the library or adjust CPU and memory from the StatefulSet resource card.

## Deployment Guide

1. Open the [Tome template](https://sealos.io/products/app-store/tome) and click **Deploy Now**.
2. Keep the generated application name and hostname, then confirm the deployment.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and complete the first-run form with a username, email address, password, and password confirmation.
5. Select **All books**, click **Upload**, and choose an EPUB, PDF, CBZ, or CBR file.
6. Confirm that the uploaded book appears with a cover and metadata, then open it in the built-in reader.

## Login and Access

Tome uses a first-run setup wizard. The first account created through `/setup` receives the administrator role. No deployment-time password is generated or stored in the template. Use a strong password and keep the administrator email under your control.

Later visits use the normal sign-in page or the **Quick Connect** code flow. An administrator can create additional users, assign roles, and restrict visibility to selected libraries. The public endpoint provides full browser access after sign-in, so restrict Sealos namespace access to trusted operators.

The access code for KOReader appears in Tome settings after login. Keep it private because it grants library and reading-session access. Tome uses `/api/health` for unauthenticated health monitoring.

## Scaling

Tome runs one StatefulSet because SQLite and the library directories use ReadWriteOnce volumes. Multiple browsers and e-readers can share the same replica. Separate teams should use separate Tome instances and volumes.

Increase CPU or memory from the StatefulSet resource card when scanning large libraries, importing many files, or serving several readers at once. Set `TOME_SCAN_WORKERS` above `1` only after allocating additional CPU and memory; each scan worker can use roughly 60-80Mi. Expand the three claims through the Sealos storage interface when the storage class supports online expansion, and take a backup before changing capacity.

A second replica would require shared-writer storage and coordinated SQLite access. Scale this template vertically and create a separate instance for independent libraries.

## Troubleshooting

### The public URL shows the setup wizard

The `/setup` page appears while Tome has no administrator account. Complete the first-run form once. If the form returns after a data-volume change, confirm the `/data` claim is the original Bound volume.

### An upload returns HTTP 413

The Ingress and application both use a `32m` limit. Raise `TOME_MAX_UPLOAD_MB` and the Ingress `proxy-body-size` together, then restart the StatefulSet. A larger `TOME_MAX_UPLOAD_MB` alone remains blocked by the proxy.

### The uploaded book disappears after an update

Confirm the StatefulSet still mounts `vn-books` at `/books` and that its PVC remains Bound. Deleting the Instance or its claims removes the books. Back up the three volumes before recreating the application.

### Permission errors appear while scanning or writing files

The template runs Tome as UID and GID `1000`. Keep the `runAsUser`, `runAsGroup`, and `fsGroup` values aligned, and allow the storage class to apply group ownership to newly created claims.

### Users must sign in again after a restart

Tome signs sessions with `/data/secret.key`. If that file is missing, Tome generates a new key and invalidates existing sessions. Confirm the `/data` volume is Bound and persistent before accepting new sign-ins.

### Metadata search returns quota or network errors

Tome contacts Hardcover, Google Books, and OpenLibrary for metadata. Check cluster egress and add `TOME_HARDCOVER_TOKEN` or `TOME_GOOGLE_BOOKS_KEY` when the upstream service requires an account quota.

### Getting Help

- [Tome documentation](https://tome.bndct.sh/docs)
- [Tome GitHub issues](https://github.com/bndct-devops/tome/issues)
- [Tome discussions](https://github.com/bndct-devops/tome/discussions)

## License

Tome is licensed under the GNU Affero General Public License v3.0. The source repository contains the complete license text and third-party notices.
