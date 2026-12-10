# Deploy and Host Libre Closet on Sealos

Libre Closet is a self-hosted wardrobe organizer for cataloging garments, building outfits, scheduling looks, and sharing a wardrobe with other people. This Sealos template runs the official Libre Closet 0.6.0 image with JWT accounts, SQLite, local image storage, and optional KubeBlocks PostgreSQL 16.4 and private Sealos object storage.

![Libre Closet website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/libre-closet/website-screenshot.webp)

## About Hosting Libre Closet

Libre Closet gives a household or a stylist one private place for clothing photos, categories, outfit combinations, a weekly outfit calendar, and weather-aware planning. Garment photos are resized to WebP and receive background removal during upload, and the installed PWA keeps the wardrobe usable on a phone.

The default topology is one StatefulSet with one container on port `3000`, a 1Gi volume at `/app/data`, SQLite at `/app/data/sqlite3.db`, and image files in the same directory. This compact profile suits a personal or family wardrobe and keeps the whole application state on one persistent volume.

Two boolean inputs change the storage layer. `enable_postgresql=true` creates a KubeBlocks PostgreSQL 16.4 cluster, a database initialization Job, a `wait-for-postgres` init container, and a corrected copy of the 0.6.0 PostgreSQL migration. `enable_s3_storage=true` creates a private Sealos `ObjectStorageBucket` and moves garment images from the local volume to object storage. The two inputs compose, so a deployment can use PostgreSQL with local images, SQLite with S3 images, or both managed services.

## Common Use Cases

- **Personal wardrobe catalog**: photograph garments, record brand, size, color, notes, and washing details, then browse and filter the collection.
- **Outfit planning**: combine tops, bottoms, footwear, and accessories into saved looks with the visual outfit builder.
- **Weekly look scheduling**: assign outfits to calendar days, mark what was worn, and review the schedule from a phone.
- **Weather-aware dressing**: view an Open-Meteo forecast beside upcoming days before choosing an outfit.
- **Wardrobe sharing**: invite a partner, friend, or stylist with view or edit permission and keep separate wardrobes for each account.
- **Private image hosting**: keep clothing photos on a local volume or in a private Sealos bucket with no third-party image service.

## Dependencies for Libre Closet Hosting

The template creates a Libre Closet StatefulSet, a generated JWT signing secret, a storage-mode or database-mode ConfigMap, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The default path adds a 1Gi application volume. The PostgreSQL path adds a KubeBlocks PostgreSQL 16.4 cluster, a database initialization Job, a `wait-for-postgres` init container, RBAC resources, and a migration-patch ConfigMap. The S3 path adds a private `ObjectStorageBucket` and consumes the Sealos-managed object storage Secrets.

### Deployment Dependencies

- [Libre Closet official website](https://librecloset.lazz.tech) - Hosted demo, registration entry, and product overview
- [Libre Closet GitHub repository](https://github.com/Lazztech/Libre-Closet) - Source code, releases, discussions, and issue tracker
- [Official self-hosting guide](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#self-hosting) - Docker run, Compose example, environment variables, and deployment recommendations
- [Official Dockerfile](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/docker/Dockerfile) - Image build definition used by the published container
- [Libre Closet releases](https://github.com/Lazztech/Libre-Closet/releases) - Release notes and image tags
- [Libre Closet container package](https://github.com/Lazztech/Libre-Closet/pkgs/container/libre-closet) - Published GHCR image
- [Libre Closet discussions](https://github.com/Lazztech/Libre-Closet/discussions) - Community help and deployment questions

## Implementation Details

**Architecture Components:**

- **Libre Closet StatefulSet**: one replica with one application container running the digest-pinned official image on port `3000`.
- **Application container**: runs the NestJS server, applies MikroORM migrations at startup, serves the wardrobe UI and `/file/<name>` image routes, and writes runtime data below `/app/data`.
- **Default application volume**: a 1Gi ReadWriteOnce volume mounted at `/app/data`; it holds `sqlite3.db` and locally stored WebP garment images.
- **`storage-mode` ConfigMap**: created on the local-storage path with `FILE_STORAGE_TYPE=local`.
- **`database-mode` ConfigMap**: created on the SQLite path with `DATABASE_TYPE=sqlite` and `DATABASE_SCHEMA=/app/data/sqlite3.db`.
- **`wait-for-postgres` init container**: runs on the PostgreSQL path and waits until the generated credentials can query the `libre_closet` database.
- **KubeBlocks PostgreSQL Cluster**: one `postgresql-16.4.0` replica with a 1Gi data volume and a generated connection Secret.
- **PostgreSQL initialization Job**: idempotently creates the `libre_closet` database before the application starts.
- **Workload ConfigMap**: on the PostgreSQL path, a ConfigMap named after the StatefulSet stores the corrected `Migration20260612010041.js`; the `-cm` volume mounts it over the image copy so `garment.color` remains `varchar(255)`.
- **Private object storage path**: creates an `ObjectStorageBucket` with `policy: private`; the application reads the endpoint, bucket, access key, and secret key from Sealos-managed Secrets.
- **Service and Ingress**: the ClusterIP Service exposes port `80` to the named `http` container port; the Ingress publishes the generated hostname with TLS redirect, 32Mi request bodies, 64k buffers, and 300-second proxy timeouts.
- **Sealos App entry**: a desktop shortcut that opens the generated public HTTPS URL.
- **Security context**: the Pod runs as UID/GID `1000` with `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `ghcr.io/lazztech/libre-closet:0.6.0@sha256:65d1e30cab596ad2b1c4a163a7c8bde61cc7e39d724e302730f8dfdf3ef955ae`
- **Application settings**: `NODE_ENV=production`, `APP_NAME=Libre Closet`, `PORT=3000`, `TZ=Asia/Shanghai`, and `SITE_URL=https://<app_host>.<Sealos domain>`
- **Authentication**: `AUTH_ENABLED=true` and `DISABLE_REGISTRATION=false`; accounts use email plus password, and each account owns a separate wardrobe
- **Session signing**: `ACCESS_TOKEN_SECRET` receives a random 64-character value from the template defaults and must stay unchanged for the life of the instance
- **PWA and prompts**: `PWA_ENABLED=true` and `SUPPORTER_PROMPT_ENABLED=false`
- **Default database**: `DATABASE_TYPE=sqlite` with `DATABASE_SCHEMA=/app/data/sqlite3.db`
- **Optional database**: `DATABASE_TYPE=postgres`, `DATABASE_SCHEMA=libre_closet`, and host, port, user, and password from the KubeBlocks connection Secret; SSL stays disabled on the cluster network
- **Default file storage**: `FILE_STORAGE_TYPE=local`; files land in `/app/data` with the SQLite database
- **Optional object storage**: `FILE_STORAGE_TYPE=object`, `OBJECT_STORAGE_ENDPOINT=https://<Sealos object storage host>`, `OBJECT_STORAGE_REGION=us-east-1`, path-style requests, and the generated bucket and credentials
- **Health checks**: startup, readiness, and liveness probes call `/`; startup allows 60 attempts at five-second intervals, readiness runs every five seconds, and liveness runs every twenty seconds
- **Persistence**: one 1Gi volume at `/app/data` in every mode; PostgreSQL keeps its data on a separate KubeBlocks volume and S3 keeps images in the bucket
- **Request limits**: the Ingress accepts images up to 32Mi; the application resizes uploaded photos to a maximum of 1080 by 1080 WebP
- **First boot**: MikroORM applies the database migrations automatically, then the registration page creates the first account

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Libre Closet | 200m | 2 | 25Mi | 256Mi | 1Gi PVC at `/app/data`; 1Gi ephemeral request, 2Gi ephemeral limit |
| `wait-for-postgres` init (PostgreSQL mode) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL init Job (PostgreSQL mode) | 50m | 500m | 12Mi | 128Mi | Database only |
| KubeBlocks PostgreSQL (PostgreSQL mode) | 50m | 500m | 51Mi | 512Mi | 1Gi data |

Live Sealos validation covered registration, logout and login, garment creation with a 4000 by 4000 PNG upload and background removal, outfit creation, wardrobe readback, and a Pod replacement that preserved the account, garment, outfit, and image with zero restarts. Memory settled near `133Mi` and peaked around `190Mi` during the large upload. A `500m` CPU limit produced about `10.7%` CFS throttling and a `1` CPU limit produced about `32%`, while the final `2` CPU limit stayed near `2%`.

## Why Deploy Libre Closet on Sealos?

- **One-click full stack**: create the application, optional PostgreSQL, optional private bucket, Service, HTTPS Ingress, and desktop entry from one template.
- **Managed HTTPS**: publish the wardrobe at a public TLS hostname without running a certificate or edge proxy workflow.
- **Persistent wardrobe data**: keep accounts, garments, outfits, schedules, and images across Pod replacements.
- **Flexible storage**: start with one SQLite volume, enable KubeBlocks PostgreSQL for a managed database, and move images to a private bucket when needed.
- **Phone-ready PWA**: install the wardrobe to a home screen and keep the interface available with an offline cache.
- **Kubernetes operations**: inspect Pods, logs, volumes, database health, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: start from the tested profile and raise CPU, memory, or storage as the wardrobe grows.

## Deployment Guide

1. Open the [Libre Closet template](https://sealos.io/products/app-store/libre-closet) and click **Deploy Now**.
2. Keep the generated application name and host, then choose `enable_postgresql` and `enable_s3_storage` for the storage topology you need.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first image pull and a new PostgreSQL cluster can take longer.
4. Open the public HTTPS URL after the StatefulSet, and any selected database, becomes Ready.
5. Open `/auth/register`, create the first account with an email address and a password, and submit the form. No email verification step is required.
6. Create a garment, upload a photo, and confirm that the wardrobe grid shows the processed WebP image.
7. Create an outfit, add the garment to a slot, save it, and open the outfit list to confirm the core workflow.
8. Open the calendar to schedule the outfit, then install the PWA from the browser menu if phone access is needed.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. The template enables authentication and leaves registration open, so the first visit to `/auth/register` creates an account immediately. Libre Closet has no default email address or password, and the first account receives its own wardrobe with no separate administrator role.

The password must contain at least eight characters, one uppercase letter, one lowercase letter, and one digit. After registration the session cookie is set and the profile page opens; the wardrobe is available from the navigation bar or the bottom mobile bar. Every later account is isolated and owns a separate wardrobe, while wardrobe sharing uses invite links from the profile page.

Sign out with `/auth/logout` and sign back in with `/auth/login`. The template does not configure SMTP, so the forgot-password email flow cannot deliver a message. Keep the account credentials safe; an instance without SMTP has no in-app email recovery path. To enable email resets, add the official `EMAIL_FROM_ADDRESS`, `EMAIL_TRANSPORT`, and `EMAIL_API_KEY` variables and restart the StatefulSet.

The JWT signing secret is generated once per deployment and stored in the StatefulSet environment. Keep the same `ACCESS_TOKEN_SECRET` when upgrading an existing instance; replacing it invalidates every signed-in session.

## Using Libre Closet

- **Wardrobe**: add garments with name, category, brand, size, colors, acquisition date, washing details, notes, and a photo.
- **Photo processing**: upload a camera or gallery image and let the application resize it, convert it to WebP, and remove the background.
- **Outfits**: combine garments by category in the visual builder, save the look, and reopen it from the outfit list.
- **Calendar**: assign outfits to dates, mark a look as worn, and review the weekly schedule.
- **Weather**: open a scheduled day to see the Open-Meteo forecast for the instance location; forecasts are cached for 30 minutes.
- **Sharing**: create an invite link from the profile page and choose view or edit permission for the other account.
- **PWA**: install the site to a phone home screen for a standalone window and an offline application shell.

## Optional PostgreSQL

Set `enable_postgresql=true` to create a KubeBlocks PostgreSQL 16.4 cluster, the `libre_closet` database, a database initialization Job, and a `wait-for-postgres` init container. The application then uses PostgreSQL for users, garments, outfits, schedules, shares, and file metadata while images stay on the selected file backend.

The pinned 0.6.0 image ships a PostgreSQL migration that changes `garment.color` to `smallint`, while the application writes string color values such as `black`. The template mounts a corrected migration from the `pg-migration-patch` ConfigMap so the column stays `varchar(255)`. Live validation on a fresh PostgreSQL instance confirmed the corrected column type, account registration, garment creation, outfit creation, and data persistence across a Pod replacement.

Switching an existing SQLite instance to PostgreSQL requires a data migration; the template does not copy the SQLite file into the cluster. Export or recreate the wardrobe before changing `enable_postgresql` on a production instance.

## Optional S3 Storage

Set `enable_s3_storage=true` to create a private Sealos `ObjectStorageBucket`. Garment images then upload through the S3 API with an authenticated request, and the application serves them through `/file/<uuid>.webp`. Users, outfits, schedules, and file metadata remain in SQLite or PostgreSQL.

Live validation uploaded a garment image, read it back through the application with HTTP `200`, listed the object in the private bucket, received HTTP `403` for an anonymous object request, and confirmed that the image survived a Pod replacement. The bucket uses the Sealos external endpoint, region `us-east-1`, and path-style addressing.

Switching an existing local-storage instance to S3 requires copying images from `/app/data` to the bucket; the template starts with an empty bucket and a fresh image index. Keep the bucket private and use application authentication or a presigned URL for access.

## Scaling

The template pins one StatefulSet replica and sets the Sealos minimum and maximum replicas to `1`. SQLite and the ReadWriteOnce application volume use a single-writer model, so the supported scaling path is vertical: raise CPU and memory on the Libre Closet resource card when large photo processing, many simultaneous wardrobe edits, or a growing PWA cache increases demand.

The tested profile uses a `2` CPU limit to keep CFS throttling near `2%` during cold start and image processing. A `500m` limit measured about `10.7%` throttling and a `1` CPU limit measured about `32%`, so lower limits are suitable only for a quiet single-user instance. Memory stayed below `190Mi` in the tested workflow; keep at least `256Mi` for headroom during a large upload and raise it if background removal of very large photos pushes the Pod toward the limit.

The application volume is 1Gi and can be expanded from the StatefulSet volume claim or the Sealos volume resource card. PostgreSQL data grows on its own 1Gi KubeBlocks volume and can be expanded from the database resource card. With S3 enabled, images grow in the private bucket while the application volume holds only SQLite data and temporary files.

Horizontal scaling needs a shared database, shared image storage, and a load-balanced Service review. The template keeps one replica because the default topology relies on a single SQLite file and a ReadWriteOnce volume.

## Troubleshooting

### The Pod stays in `Init:0/1` in PostgreSQL mode

Inspect the `wait-for-postgres` init container log. Confirm that the KubeBlocks PostgreSQL cluster reports `Running`, that the `<app-name>-pg-conn-credential` Secret exists, and that the PostgreSQL initialization Job completed. The init container retries for up to six minutes while the managed database starts.

### Garment creation returns HTTP 500 in PostgreSQL mode

A response containing `invalid input syntax for type smallint` means the database has the original 0.6.0 `garment.color` column type. Confirm that the ConfigMap named after the StatefulSet exists, that the Pod mounts its `Migration20260612010041.js` key at `/app/dist/dal/migrations/postgres/Migration20260612010041.js`, and that the column type is `character varying`:

```bash
kubectl exec -n <namespace> <app-name>-pg-postgresql-0 -- \
  psql -U postgres -d libre_closet -c \
  "SELECT data_type FROM information_schema.columns WHERE table_name='garment' AND column_name='color';"
```

For an instance created before this template revision, alter the column once with `ALTER TABLE garment ALTER COLUMN color TYPE varchar(255) USING color::varchar(255);` and restart the application.

### Image upload fails after enabling S3

Confirm that the private `ObjectStorageBucket` exists and that both the `object-storage-key` Secret and the bucket-specific Secret are present. The `OBJECT_STORAGE_ENDPOINT` must include `https://`, the region must be `us-east-1`, and path-style addressing must stay enabled. An anonymous object request returns HTTP `403` by design; verify access through the authenticated application or a presigned URL.

### Registration redirects to the login page

`DISABLE_REGISTRATION=true` closes public signup and sends `/auth/register` to `/auth/login`. The template sets it to `false`; if the value was changed, restore it and restart the StatefulSet. An existing account can still sign in normally.

### The password reset email never arrives

The template has no SMTP configuration, so the reset endpoint cannot send mail. Add `EMAIL_FROM_ADDRESS`, `EMAIL_TRANSPORT`, and `EMAIL_API_KEY` from the [official configuration table](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#configuration), then restart the StatefulSet. Without SMTP, keep the original credentials and create a new account if the old password is lost; each account owns a separate wardrobe.

### The PWA shows an old interface after an upgrade

The service worker caches application assets. Close the installed PWA, clear its site data or reinstall it from the browser, then reopen the public URL. A normal browser hard reload refreshes the web view.

### Getting Help

- [Libre Closet self-hosting guide](https://github.com/Lazztech/Libre-Closet/blob/v0.6.0/README.md#self-hosting)
- [Libre Closet GitHub issues](https://github.com/Lazztech/Libre-Closet/issues)
- [Libre Closet discussions](https://github.com/Lazztech/Libre-Closet/discussions)
- [Libre Closet releases](https://github.com/Lazztech/Libre-Closet/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

Libre Closet is distributed under the [GNU Affero General Public License v3.0](https://github.com/Lazztech/Libre-Closet/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
