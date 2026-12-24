# Deploy and Host Doory on Sealos

Doory is an open-source Canva alternative for collaborative canvas editing, presentations, print layouts, posters, and PDF export. This Sealos template runs the pinned `0.4.1` all-in-one container with a managed KubeBlocks PostgreSQL `16.4.0` database, a one-shot database initialization Job, persistent volumes for uploads and exports, and separate HTTP and WebSocket Ingress routes.

![Doory official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/doory/website-screenshot.webp)

## About Hosting Doory

The deployment creates one single-replica Doory StatefulSet (`gunicorn`, `uvicorn`, and `nginx`), one `wait-for-pg` init container, one single-replica KubeBlocks PostgreSQL `16.4.0` cluster, one `pg-init` Job that creates the `doory` database, two `1Gi` ReadWriteOnce claims mounted at `/app/media` and `/app/exports`, one ClusterIP Service, two TLS Ingress rules (`/` for HTTP and `/ws` for WebSocket real-time co-editing), and one Sealos App entry.

On startup, `railway-start.sh` drops privileges to the `doory` user, runs Django migrations, collects static assets, seeds 14 template categories, 5 starter photos, and 10 starter design templates, and launches the API on `127.0.0.1:8000`, the real-time server on `127.0.0.1:8001`, and `nginx` on container port `8080`. Health probes query `GET /api/v1/health/` with `Host: localhost` so Kubernetes verifies `nginx`, Django, and PostgreSQL before routing traffic.

Live Sealos validation confirmed that `doory-pg` reached `Running`, the StatefulSet rolled out with zero restarts, `/api/v1/health/` returned HTTP `200`, `/api/v1/size-presets/` returned HTTP `200` (`378KB`), unknown API paths returned HTTP `404`, browser self-registration opened the workspace dashboard, creating a design opened the canvas editor, and `wss://<host>/ws/designs/<id>/` upgraded cleanly (`[accepted]`, `role=owner`).

## Common Use Cases

- **Collaborative graphic design**: Edit cards, social posts, posters, flyers, and logos in the browser with real-time WebSocket co-editing.
- **Presentations and pitch decks**: Start from built-in multi-slide templates and customize typography, colors, and layouts.
- **Print and PDF export**: Generate downloadable server-side PDFs with headless Chromium inside the container (`SERVER_PDF_ENABLED=true`).
- **Brand kits and asset libraries**: Save reusable palettes, fonts, and uploaded media per account with persistent storage.
- **Private team alternative to Canva**: Self-host creative workflows with PostgreSQL persistence and no external design SaaS dependency.

## Dependencies for Doory Hosting

- A Sealos workspace able to schedule one StatefulSet (`2` CPU / `1024Mi` limit) and one KubeBlocks PostgreSQL `16.4.0` cluster (`500m` CPU / `512Mi` limit).
- Two `1Gi` ReadWriteOnce claims on `openebs-backup` for `/app/media` and `/app/exports`, plus one `1Gi` ReadWriteOnce claim for PostgreSQL data.
- A modern browser with WebSocket support for the real-time collaborative canvas.

### Deployment Dependencies

- [Doory official website](https://doory.art) - Product overview and live showcase.
- [Doory GitHub repository](https://github.com/shaongitbd/doory) - Source code, releases, and documentation.
- [Doory all-in-one startup script](https://github.com/shaongitbd/doory/blob/main/deploy/railway/start.sh) - Runtime contract for `gunicorn`, `uvicorn`, and `nginx` on port `8080`.
- [Doory GitHub issues](https://github.com/shaongitbd/doory/issues) - Upstream bug reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/doory`)**: Declares metadata, icon, screenshot, README URLs, `tool` and `frontend` categories, generated `app_name` and `app_host`, and an auto-generated 64-character `django_secret_key`.
- **PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Single-replica KubeBlocks PostgreSQL `16.4.0` cluster with `1Gi` ReadWriteOnce storage on `openebs-backup` and accompanying ServiceAccount, Role, and RoleBinding.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses pinned `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` to wait for PostgreSQL readiness via `pg_isready` and idempotently create the `doory` database.
- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica workload running `ghcr.io/shaongitbd/doory:0.4.1@sha256:71d6d25b841734751f1e25c3d94095e56fc69a5cce72fa20feaa2e3ad0bd57a1`, with a `wait-for-pg` init container that polls the `doory` database before startup.
- **Persistent Claims (`vn-appvn-media`, `vn-appvn-exports`)**: Two `1Gi` ReadWriteOnce volumes mounted at `/app/media` and `/app/exports`. Shared memory (`/dev/shm`) uses the container runtime's default writable `tmpfs` so `gunicorn`'s `--worker-tmp-dir /dev/shm` runs cleanly as the non-root `doory` user.
- **Service & Ingresses**: ClusterIP Service mapping `80/tcp` to container port `8080/tcp`, root HTTP Ingress (`/`), and WebSocket Ingress (`/ws`, `backend-protocol: WS`, 3600s timeouts).
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens `https://<app_host>.<Sealos domain>` from Launchpad and Canvas.

**Configuration:**

- **Image & Port**: `ghcr.io/shaongitbd/doory:0.4.1@sha256:71d6d25b841734751f1e25c3d94095e56fc69a5cce72fa20feaa2e3ad0bd57a1`, listening on `8080/tcp` via `nginx`.
- **Database & Cache**: `DATABASE_URL` assembled from the KubeBlocks secret targeting database `doory`; `CACHE_URL=dbcache://doory_cache`.
- **Origins & Security**: `DJANGO_SETTINGS_MODULE=doory.settings.prod`, auto-generated `DJANGO_SECRET_KEY`, `SITE_URL` and `CSRF_TRUSTED_ORIGINS` bound to `https://<app_host>.<Sealos domain>`, and `DJANGO_ALLOWED_HOSTS` set to the public host plus `localhost,127.0.0.1`.
- **Features**: `SIGNUP_ENABLED=true`, `DOORY_SEED_TEMPLATES=true`, `SERVER_PDF_ENABLED=true`, `VIDEO_ENABLED=false`, `EXPORT_CHROMIUM_NO_SANDBOX=true`, `REALTIME_WORKERS=1`, and `WEB_CONCURRENCY=2`.
- **Health Probes**: Startup (`periodSeconds: 5`, `failureThreshold: 60`), readiness (`10s`), and liveness (`30s`) call `GET /api/v1/health/` on port `http` with header `Host: localhost`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doory StatefulSet | 200m | 2 | 102Mi | 1024Mi | 1Gi RWO `/app/media` + 1Gi RWO `/app/exports` |
| `wait-for-pg` / `pg-init` | 20m | 200m | 25Mi | 256Mi | None |
| PostgreSQL `16.4.0` | 50m | 500m | 51Mi | 512Mi | 1Gi RWO `/data` |

Live Sealos cgroup sampling on `2` CPU / `1024Mi` recorded `148` throttled CFS periods during initial migrations and static collection, followed by `0/290` throttled periods in steady state, `317.0MiB` memory usage (`332451840` bytes), zero OOM events, and zero restarts.

## Why Deploy Doory on Sealos?

- **One-click full stack**: Provision the app container, KubeBlocks PostgreSQL database, database init Job, persistent volumes, and WebSocket-enabled Ingress from one template on [Sealos](https://sealos.io).
- **Managed PostgreSQL**: Run production persistence on KubeBlocks PostgreSQL `16.4.0` with automated credentials and volume management.
- **Automatic HTTPS and WebSockets**: Receive TLS termination for both HTTP API traffic and real-time collaborative `/ws` connections.
- **Persistent media and exports**: Retain uploaded assets and generated PDFs across Pod replacements.
- **Pay-as-you-go scaling**: Start at `200m / 102Mi` requests and resize cleanly from Canvas as team usage grows.

## Deployment Guide

1. Open the [Doory template](https://sealos.io/products/app-store/doory) and click **Deploy Now**.
2. Confirm the generated app name and public hostname, then submit the deployment. No manual secret inputs are required.
3. A typical deployment completes in 2-3 minutes once the image is pulled. Wait for `doory-pg` to reach `Running` and the Doory StatefulSet to reach `1/1 Running` with `0` restarts (including migrations and starter template seeding).
4. Open the generated HTTPS address or App card from Canvas.
5. Verify `/api/v1/health/` returns HTTP `200` with `{"status":"ok"}`.
6. Create an account at `/signup` or start directly from `/create`, then verify starter templates load and real-time collaboration connects in the editor.
7. Delete test designs and unused deployments once validation finishes.

## Login and Access

Doory enables public email/password registration by default (`SIGNUP_ENABLED=true`) and ships without any hardcoded default admin account.

1. Open `https://<app_host>.<Sealos domain>/signup`.
2. Enter an optional display name, an email address, and a password (at least 8 characters, mixed with non-numeric characters), then click **Create free account**.
3. The browser redirects immediately to `/dashboard` for the newly created user.
4. Existing users sign in at `/login`. Visitors can also explore the landing page and starter templates at `/` and `/templates`.
5. To disable open sign-ups after creating team accounts, set `SIGNUP_ENABLED=false` in the StatefulSet environment.

## Using Doory

### Creating Designs and Real-Time Collaboration

Click **Start designing** (`/create`) or open a starter template from `/templates`. The canvas editor loads under `/design/<uuid>/`, displays the live collaboration indicator, and connects over `wss://<app_host>.<Sealos domain>/ws/designs/<uuid>/`. Text, shapes, stickers, uploads, undo/redo, comments, and sharing controls are available immediately.

### Brand Kits, Templates, and Uploads

From `/dashboard`, use **Designs**, **Starred**, **Templates**, **My templates**, **Brand**, **Uploads**, **Trash**, and **Settings** to organize projects. The template pre-seeds 14 categories, 5 starter photos, and 10 design templates automatically on first boot.

## Storage and Persistence

Two `1Gi` ReadWriteOnce claims store uploaded images and brand assets (`/app/media`) and exported print/PDF artifacts (`/app/exports`). Structured accounts, designs, comments, fonts, and collaboration records persist in the `doory` database on the `1Gi` KubeBlocks PostgreSQL volume. Replacing the Pod preserves all media, exports, and database records. Do not mount a root-owned PVC at `/dev/shm`; the default container `tmpfs` is required by `gunicorn`.

## Scaling

This template fixes Doory at `1` replica because `REALTIME_WORKERS=1` holds WebSocket rooms in memory without Redis, and the media/export claims use `ReadWriteOnce`. Scale vertically by raising CPU and memory one Sealos tier at a time if concurrent users or headless Chromium PDF exports increase memory pressure. For multi-replica real-time editing, configure an external Redis instance (`REDIS_URL`) and shared object storage before raising replicas.

## Troubleshooting

### `PermissionError: '/dev/shm/...'` on startup

Do not attach a PVC to `/dev/shm`. OpenEBS ext4 volumes mount as `root:root` mode `0755`, preventing the non-root `doory` user from creating `gunicorn` worker heartbeat files. Keep `/dev/shm` unmounted so Kubernetes provides a writable `tmpfs`.

### First boot returns 502 while migrating

Startup takes roughly 45-60 seconds while Django migrates PostgreSQL, collects static files, and seeds starter templates. Wait for the `/api/v1/health/` readiness probe to pass; the template intentionally probes `/api/v1/health/` with `Host: localhost` instead of static nginx `/healthz`.

### Missing starter fonts warning in logs

Logs note that fonts such as `Anton`, `Inter`, and `Poppins` use fallbacks until synced. Install optional fonts inside the Pod with `python manage.py sync_fonts ...` if exact template typography is required.

### Real-time collaboration disconnects

Verify the `/ws` Ingress exists with `nginx.ingress.kubernetes.io/backend-protocol: WS` and 3600-second read/send timeouts, and inspect `uvicorn` logs for `WebSocket /ws/designs/... [accepted]`.

### Getting Help

- [Doory GitHub repository](https://github.com/shaongitbd/doory)
- [Doory GitHub issues](https://github.com/shaongitbd/doory/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Doory is open-source software; check the [Doory GitHub repository](https://github.com/shaongitbd/doory) for the upstream license terms. This Sealos template is distributed under the templates repository license.
