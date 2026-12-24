# Deploy and Host TRIP on Sealos

TRIP (Tourism and Recreational Interest Points) is a self-hosted map tracker and trip planner. This Sealos template runs TRIP `1.50.1` in one container with SQLite storage, a public HTTPS address, and an App entry for places, multi-day itineraries, bookings, packing lists, and trip sharing.

![TRIP trip planner with a two-day London itinerary and OpenStreetMap view](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/trip/website-screenshot.webp)

## About Hosting TRIP

TRIP combines an OpenStreetMap-based place tracker with a day-by-day trip planner. The FastAPI backend serves the Angular frontend, REST API, JWT authentication, image processing, PDF attachments, calendar feeds, and backup exports from container port `8000`.

This template runs one StatefulSet replica with SQLite inside the same container. The database lives at `/app/storage/trip.sqlite`, uploaded images and generated assets live under `/app/storage/assets`, PDF attachments live under `/app/storage/attachments`, and backup archives live under `/app/storage/backups`. One 1Gi ReadWriteOnce volume keeps every path across Pod replacements and upgrades. Sealos provides a ClusterIP Service, a managed HTTPS Ingress, and an App entry for the map.

The first account that registers becomes the administrator. Registration is enabled by default, so the administrator can create the initial account and then close registration when the instance is ready for a private group.

## Common Use Cases

- **Personal travel planning**: Keep a map of saved places and turn them into day-by-day itineraries.
- **Group trips**: Invite travel companions, assign bookings, and share packing and checklist lists.
- **Place research**: Collect restaurants, museums, outdoor spots, and accommodation candidates in one map.
- **Itinerary sharing**: Publish a read-only trip link or subscribe to trip dates through an ICS calendar feed.
- **Small self-hosted deployments**: Run a private travel workspace with SQLite and one persistent volume.

## Dependencies for TRIP Hosting

- A Sealos workspace with capacity for one TRIP replica and one 1Gi persistent volume.
- A modern browser for the map, place editor, trip planner, and administration views.
- Network access to `ghcr.io` for the `ghcr.io/itskovacs/trip:1.50.1` image.
- Outbound HTTPS access to OpenStreetMap tiles and optional geocoding or routing providers.
- Storage capacity for place images, PDF attachments, and backup archives inside the 1Gi volume.

### Deployment Dependencies

- [TRIP documentation](https://itskovacs.github.io/trip/docs/intro) - Product overview and feature guides
- [TRIP deployment guide](https://itskovacs.github.io/trip/docs/getting-started/deploy) - Docker Compose and Docker run instructions
- [TRIP configuration reference](https://itskovacs.github.io/trip/docs/getting-started/configuration) - Environment settings, authentication, storage paths, and import limits
- [TRIP GitHub repository](https://github.com/itskovacs/trip) - Source code, releases, and issue tracker
- [TRIP 1.50.1 release](https://github.com/itskovacs/trip/releases/tag/1.50.1) - Release notes for the deployed version
- [TRIP demo](https://itskovacs-trip.netlify.app) - Public English demo of the map and trip planner
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **TRIP StatefulSet**: One replica running `ghcr.io/itskovacs/trip:1.50.1` on container port `8000`, serving the Angular frontend, FastAPI REST API, JWT authentication, static assets, and backup jobs.
- **SQLite data volume**: One 1Gi ReadWriteOnce claim named `vn-appvn-storage`, mounted at `/app/storage`, holding the database, assets, attachments, backups, and the generated `config.env`.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, 64k client and proxy buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens the map at `/home`; unauthenticated visitors reach `/auth`.
- **Health probes**: Startup, readiness, and liveness call `GET /api/info`, which returns the running version.
- **Runtime security**: The Pod runs as UID/GID `1000` with `runAsNonRoot`, `fsGroup`, the `RuntimeDefault` seccomp profile, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `ghcr.io/itskovacs/trip:1.50.1`
- **Container port**: `8000`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Time zone**: `TZ=Asia/Shanghai`
- **Persistence**: `/app/storage` holds `trip.sqlite`, `assets`, `attachments`, `backups`, and `config.env`.
- **Session secret**: TRIP generates `SECRET_KEY` into `/app/storage/config.env` on first start and reuses it after every restart.
- **Registration**: `REGISTER_ENABLE` defaults to `true`; the first registered account receives the administrator role.
- **Administrator recovery**: `BOOTSTRAP_ADMIN_USERNAME` promotes an existing user when the instance has no administrator.
- **Attachments**: The application accepts PDF files up to the default `ATTACHMENT_MAX_SIZE` of 10MiB.
- **Backup import**: `BACKUP_IMPORT_MAX_ENTRY_SIZE` defaults to 100MiB and `BACKUP_IMPORT_MAX_TOTAL_SIZE` to 500MiB.
- **Health checks**: The startup probe allows 180 seconds, readiness runs every 10 seconds, and liveness runs every 20 seconds.
- **First-boot behavior**: TRIP creates the database schema, seeds the default category set, generates the session secret, and starts the web server.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| TRIP | 50m | 500m | 51Mi | 512Mi | 1Gi |

A live deployment reached `1/1 Ready` with zero restarts and answered `/api/info` with `{"version":"1.50.1"}`. The first registered account received the administrator role, and the test created a place, a two-day trip, three itinerary items, a 218-byte PDF attachment, and a 941-byte backup archive. Deleting the Pod preserved the account, trip, place, attachment, backup, and the original `SECRET_KEY`; the previous JWT session continued to work on the replacement Pod. The idle Pod used about 4m CPU and 111Mi to 119Mi of memory.

## Why Deploy TRIP on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines the application, persistent storage, HTTPS entry, and operations surface in one deployment flow:

- **One-click deployment**: Create the TRIP StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Persistent travel data**: Keep places, trips, images, attachments, backups, and the session secret across Pod restarts and upgrades.
- **Public HTTPS**: Publish the map and trip planner on a generated Sealos hostname with managed certificates.
- **Resource control**: Inspect and adjust CPU, memory, and storage from Canvas or the Sealos AI dialog.
- **Kubernetes foundation**: Run the application with health probes, non-root security, and declarative resources.
- **Pay-as-you-go capacity**: Start with the tested 512Mi memory profile and raise resources as maps, images, and backups grow.

## Deployment Guide

1. Open the [TRIP template](https://sealos.io/products/app-store/trip) and click **Deploy Now**.
2. Keep the generated application name and hostname, and deploy with the default 1Gi volume.
3. Wait 2-3 minutes for the StatefulSet, PersistentVolumeClaim, Service, Ingress, and HTTPS certificate to become ready.
4. Open the generated TRIP URL and select **Create an account** on the authentication page.
5. Register the first account. TRIP assigns the administrator role to this account automatically.
6. Add places on the map, create a trip, add days and itinerary items, and upload PDF attachments as needed.
7. Open **Settings → About → Admin** to manage users, review configuration, or generate a full backup.

### Login and Access

The map entry is `/home`, and unauthenticated visitors are redirected to `/auth`. Registration is open by default. The first registered username and password become the administrator credentials; later registrations create regular users.

The administrator can disable open registration after the initial setup. Add `REGISTER_ENABLE=false` to `/app/storage/config.env` and restart the Pod, or change the value through the administration configuration view. With registration closed, the administrator can create a Magic Link for a new user; the link is valid for 24 hours and for one use.

To recover an instance that has users but no administrator, set `BOOTSTRAP_ADMIN_USERNAME` to an existing username in `/app/storage/config.env` and restart the Pod. TRIP promotes that user on the next start. The administrator can reset a user password from the administration user list.

The `SECRET_KEY` in `/app/storage/config.env` signs access and refresh tokens. Keep the volume with the instance so existing browser sessions survive Pod replacements.

## Scaling

This template runs one TRIP replica because SQLite and the `/app/storage` ReadWriteOnce volume use a single writer. The single replica supports personal planning, family trips, and small travel groups.

Scale vertically from the TRIP StatefulSet resource card. Increase memory when large place images, PDF attachments, or backup creation raise the working set, and increase CPU when map interactions or batch imports sustain throttling. Expand the 1Gi volume from the persistent-volume card as images, attachments, and backups accumulate.

Keep the replica count at one for the SQLite topology. Moving to multiple replicas requires a shared relational database and shared object storage; the official deployment guide covers the supported single-container topology.

## Troubleshooting

### The map tiles do not load

TRIP requests OpenStreetMap tiles from the browser, so the user's browser needs access to `tile.openstreetmap.org`. A self-hosted tile server can replace `DEFAULT_TILE` in `/app/storage/config.env` or in the administrator configuration view. After changing the tile URL, reload the map page.

### A PDF attachment is rejected

TRIP accepts PDF attachments only. The upload must use the `application/pdf` content type and begin with the `%PDF-` header. The default maximum size is 10MiB. Convert other document formats to PDF, keep the file below `ATTACHMENT_MAX_SIZE`, and retry the upload.

### A backup import fails with HTTP 413

The template Ingress accepts request bodies up to 32MiB, and TRIP limits a single archive entry to 100MiB and the declared total to 500MiB. Check the archive size and the `BACKUP_IMPORT_MAX_ENTRY_SIZE` and `BACKUP_IMPORT_MAX_TOTAL_SIZE` values. Increase the Ingress `proxy-body-size` annotation when a larger archive is required.

### The administrator cannot sign in after changing the inputs

The administrator role belongs to the first registered account in the database. Changing deployment inputs does not create another administrator on a populated instance. Set `BOOTSTRAP_ADMIN_USERNAME` to an existing username and restart the Pod, or use another administrator account to reset the password from the administration user list.

### The Pod restarts during a large import

Backup imports, image processing, and PDF handling run inside the 512Mi memory limit. Check the Pod memory graph, raise the memory limit to the next tested tier, and import one archive at a time. The 512Mi limit passed the functional and navigation tests in this template; larger archives can require more headroom.

### Getting Help

- [TRIP documentation](https://itskovacs.github.io/trip/docs/intro)
- [TRIP deployment guide](https://itskovacs.github.io/trip/docs/getting-started/deploy)
- [TRIP configuration reference](https://itskovacs.github.io/trip/docs/getting-started/configuration)
- [TRIP GitHub issues](https://github.com/itskovacs/trip/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

TRIP is released under the [MIT License](https://github.com/itskovacs/trip/blob/1.50.1/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the TRIP project. This Sealos template is distributed under the templates repository license.
