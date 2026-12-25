# Deploy and Host GeoLens on Sealos

GeoLens is an open-source, self-hosted geospatial data catalog for maps, stories, dashboards, OGC API, and STAC backed by PostGIS and pgvector. This Sealos template deploys GeoLens v1.37.0 with the React/Nginx frontend, FastAPI backend, Procrastinate background worker, TiTiler raster tile server, database init and Alembic migration Jobs, KubeBlocks PostgreSQL 16.4, and optional private Sealos object storage.

![GeoLens homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/geolens/website-screenshot.webp)

## About Hosting GeoLens

GeoLens packages the geospatial catalog into two Kubernetes workloads backed by a single KubeBlocks PostgreSQL 16.4 cluster with `postgis 3.4.2`, `pg_trgm 1.6`, `vector 0.8.0`, and `unaccent 1.1`. The unprivileged Nginx frontend serves the web UI on port `8080` and proxies `/api` requests to the API StatefulSet, which co-locates the FastAPI API (`8000`), background worker (`8001`), and TiTiler COG server (`8002`) so all three share one `1Gi` `ReadWriteOnce` `/app/staging` volume (`fsGroup: 1001`).

Self-service registration is disabled by default (`REGISTRATION_ENABLED=false`). On first startup, after the init and migration Jobs advance `catalog.alembic_version` to `0113_users_case_insensitive_names`, the API seeds the `admin`, `editor`, and `viewer` roles and creates the initial administrator account from `GEOLENS_ADMIN_USERNAME` (configurable input, default `admin`) and `GEOLENS_ADMIN_PASSWORD` (auto-generated 24-character secret).

## Common Use Cases

- **Self-Hosted GIS Catalog**: Publish vector, raster, and virtual raster datasets with provenance metadata, collections, and access controls.
- **Interactive Maps, Stories & Dashboards**: Build and share web maps, narrative stories, and attribute dashboards with teams or the public.
- **Standards-Based Interoperability**: Serve data to QGIS, ArcGIS Pro, scripts, and AI agents over OGC API and STAC endpoints.
- **Cloud-Optimized Raster Tiling**: Render GeoTIFF and COG layers dynamically through the co-located TiTiler server.

## Dependencies for GeoLens Hosting

This template provisions a KubeBlocks PostgreSQL `16.4.0` cluster, a `pg-init` Job (enables `postgis`, `pg_trgm`, `vector`, and `unaccent`, and creates `catalog` and `data` schemas), an Alembic migration Job, the API/worker/TiTiler StatefulSet, the Nginx frontend Deployment, ClusterIP Services, HTTPS Ingress, and a Sealos App entry. Enabling `enable_s3_storage` provisions a private Sealos `ObjectStorageBucket` instead of local `/app/staging` object storage.

### Deployment Dependencies

- [GeoLens official website](https://getgeolens.com) - Product overview, live demo, and release notes
- [GeoLens GitHub repository](https://github.com/geolens-io/geolens) - Source code, Docker Compose setup, and releases
- [GeoLens installation guide](https://github.com/geolens-io/geolens/blob/main/RUNBOOK.md) - Upstream deployment, storage, and operations runbook
- [TiTiler documentation](https://developmentseed.org/titiler/) - Dynamic raster tile server used by GeoLens

## Implementation Details

**Architecture Components:**

- **PostgreSQL (`-pg`)**: KubeBlocks `postgresql-16.4.0` single-replica Cluster with a `1Gi` `openebs-backup` PVC, plus RBAC (`ServiceAccount`, `Role`, `RoleBinding`).
- **Database init Job (`-pg-init`)**: Creates the `geolens` database, sets `pgaudit.log = 'none'` before installing `postgis 3.4.2`, installs `pg_trgm 1.6`, `vector 0.8.0`, and `unaccent 1.1`, and creates the `catalog` and `data` schemas.
- **Migration Job (`-migrate`)**: Waits for `postgis` and `unaccent`, then runs `uv run --no-dev alembic upgrade heads` to reach revision `0113_users_case_insensitive_names` (61 `catalog.*` tables).
- **API, Worker & TiTiler (`-api`)**: Single-replica StatefulSet co-locating the FastAPI API (`8000`), Procrastinate worker (`8001`), and TiTiler (`8002`) with a shared `1Gi` `ReadWriteOnce` `/app/staging` PVC (`fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`), gated on `catalog.alembic_version='0113_users_case_insensitive_names'`.
- **Frontend Web UI (`geolens`)**: Single-replica unprivileged Nginx Deployment on port `8080`, proxying `/api` to `http://<app>-api.<ns>.svc.cluster.local:8000` with `CLIENT_MAX_BODY_SIZE=32m`.
- **Storage Toggle (`ObjectStorageBucket` / `-local-storage`)**: `enable_s3_storage=true` creates a private Sealos `ObjectStorageBucket` and wires `S3_*` and GDAL `AWS_*` settings; `enable_s3_storage=false` creates a `-local-storage` marker ConfigMap and runs with `STORAGE_PROVIDER=local`.
- **Services & Ingress**: Internal ClusterIP Services for `-api` (`8000`) and `geolens` (`8080`); Sealos-managed HTTPS Ingress routes `/` to the frontend (`8080`) with `proxy-body-size: 32m` and a Sealos App entry.

**Configuration:**

- **Images**: `ghcr.io/geolens-io/geolens-api:1.37.0@sha256:ae24a9ade3f8c169e0e4f56753c1842f067a59bc0c30e2b59a682de337e1534d` (`api`, `worker`, `migrate`), `ghcr.io/developmentseed/titiler:2.5.1@sha256:c71447aad4d9fe3ad3917863c840f619cf70ca0fc9df9307a59e1989807fa576` (`titiler`), `ghcr.io/geolens-io/geolens-frontend:1.37.0@sha256:23ae87e610d01382c8a2efa64f2479be4cf068dc57bb609851cc5b47ba72c8a0` (`frontend`), and `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`pg-init`, wait containers)
- **Ports**: Frontend `8080` (public via HTTPS Ingress), API `8000` (internal), worker `8001` (internal), TiTiler `8002` (internal)
- **Public & internal URLs**: `PUBLIC_APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `PUBLIC_API_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/api`, `TITILER_BASE_URL=http://127.0.0.1:8002`, `API_UPSTREAM=http://<app>-api.<ns>.svc.cluster.local:8000`
- **Authentication**: `JWT_SECRET_KEY` (48-char random default; `SECRET_ENCRYPTION_KEY` is omitted so upstream derives encryption from `JWT_SECRET_KEY`), `GEOLENS_ADMIN_USERNAME` (required input, default `admin`), `GEOLENS_ADMIN_PASSWORD` (24-char auto-generated secret), `GEOLENS_ADMIN_PASSWORD_GENERATED=false`, `REGISTRATION_ENABLED=false`, `PASSWORD_LOGIN_ENABLED=true`
- **Storage mode**: `enable_s3_storage` boolean input (default `'false'`); sets `STORAGE_PROVIDER=local` on `/app/staging` (`1Gi`) when false, or `STORAGE_PROVIDER=s3` with `S3_ADDRESSING_STYLE=path`, `S3_ALLOW_HTTP=false`, `AWS_VIRTUAL_HOSTING=FALSE`, and `AWS_DEFAULT_REGION=us-east-1` when true
- **Runtime users & permissions**: `api`/`worker` run as `appuser` (`1001:1001`), `titiler` runs as `nonroot` (`65532:65532`) joining supplemental group `1001` via `fsGroup: 1001`, and `frontend` runs as `nginx`
- **Health probes**: API TCP `8000`; worker `GET /health/live` on `8001`; TiTiler `GET /healthz` on `8002`; frontend `GET /` on `8080`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend (`geolens`) | 50m | 500m | 12Mi | 128Mi | - |
| API (`-api` container) | 100m | 1 | 102Mi | 1024Mi | 1Gi (`/app/staging`) |
| Worker (`worker` container) | 100m | 1 | 102Mi | 1024Mi | shared `/app/staging` |
| TiTiler (`titiler` container) | 100m | 1 | 51Mi | 512Mi | shared `/app/staging` |
| PostgreSQL (`-pg`) | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Init & wait containers | 50m | 500m | 12Mi | 128Mi | - |
| Migrate Job (`-migrate`) | 100m | 1 | 51Mi | 512Mi | - |

Live validation on Sealos Cloud verified the `enable_s3_storage=false` branch end-to-end: `pg-init` installed `postgis 3.4.2`, `pg_trgm 1.6`, `vector 0.8.0`, and `unaccent 1.1`, Alembic migrated 61 `catalog.*` tables to `0113_users_case_insensitive_names`, `/api/health/live` and `/api/health/ready` returned `200`, unauthenticated `/api/datasets` returned `401`, missing `/api/nonexistent-check` returned `404`, admin login succeeded across `/collections`, `/maps`, and `/admin/overview` (database `31ms`, local storage `0.8ms`), `/app/staging` remained writable for both `appuser` (`1001`) and `nonroot` (`65532`) and persisted across StatefulSet pod recreation with zero restarts; measured memory was `35.8Mi` (frontend, `0/82 = 0%` CFS throttled), `297.2Mi` (API, `19/300 = 6.3%` CFS throttled), `205.6Mi` (worker, `19/486 = 3.9%` CFS throttled), and `170.1Mi` (TiTiler, raised from `500m` to `1` CPU after observing `64/160 = 40.0%` throttling at `500m`).

## Why Deploy GeoLens on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying GeoLens on Sealos gives you:

- **One-Click Deployment**: Provision KubeBlocks PostgreSQL with PostGIS, `pgvector`, and `unaccent`, run all 113 Alembic migrations automatically, and start the frontend, API, worker, and TiTiler stack.
- **Pay-As-You-Go Resources**: Keep compute aligned with measured baselines and scale memory or CPU when processing large rasters.
- **Automatic HTTPS & Origin Wiring**: Configure TLS certificates, `PUBLIC_APP_URL`, and `PUBLIC_API_URL` automatically for OGC API, STAC, and cookie-based auth.
- **Persistent Managed Database & Storage**: Keep catalog metadata in KubeBlocks PostgreSQL and datasets in `/app/staging` (`1Gi` PVC) or an optional private Sealos `ObjectStorageBucket`.
- **Canvas & AI Dialog Operations**: Inspect `GEOLENS_ADMIN_PASSWORD`, check logs across co-located containers, and adjust storage or compute directly in Sealos Canvas.

## Deployment Guide

1. Open the [GeoLens template](https://sealos.io/products/app-store/geolens) and click **Deploy Now**.
2. Confirm `admin_username` (default `admin`) and choose whether to enable `enable_s3_storage` (default `false` for local `/app/staging` storage), then start deployment.
3. Wait 2-3 minutes until PostgreSQL, `-pg-init`, `-migrate`, `-api` (`api`, `worker`, `titiler`), and `geolens` are Ready in Sealos Canvas.
4. Retrieve the auto-generated `GEOLENS_ADMIN_PASSWORD` from the `geolens-*-api` workload's **Environment Variables** panel in Sealos Canvas and sign in at `/login`.

## Login and Access

GeoLens disables self-service registration and seeds the initial administrator once when `catalog.users` is empty:

1. In **Sealos Canvas**, open the `<app>-api` StatefulSet -> **Environment Variables** and copy `GEOLENS_ADMIN_PASSWORD`.
2. Open `https://<app_host>.<domain>/login` (root `/` opens the public catalog search view).
3. Enter your `admin_username` (default `admin`) and the copied `GEOLENS_ADMIN_PASSWORD`, then submit. Because `GEOLENS_ADMIN_PASSWORD_GENERATED` is set to `'false'`, you enter the catalog directly without a forced password-change gate.
4. Open **Collections** (`/collections`), **Maps** (`/maps`), or **Admin -> Overview** (`/admin/overview`) to verify system status and manage users, groups, storage, and AI settings.
5. **Unauthenticated behavior**: Calling `/api/datasets` without a session returns HTTP `401`; `/api/health/live` and `/api/health/ready` return `200`.
6. **Password recovery**: `seed_initial_admin()` runs only when `catalog.users` has zero rows, so changing `GEOLENS_ADMIN_PASSWORD` later does not overwrite an existing account. Change passwords from the authenticated UI or using the upstream GeoLens admin CLI against PostgreSQL.

## Scaling

Keep PostgreSQL at `1` replica (`1Gi` `ReadWriteOnce` PVC) and keep the `-api` StatefulSet at `1` replica because `api`, `worker`, and `titiler` share the `ReadWriteOnce` `/app/staging` volume and the default cache runs in memory. For larger raster ingests or COG conversions, scale `-api` (`api`, `worker`, `titiler`) CPU and memory vertically in Sealos Canvas and expand the `/app/staging` PVC (or enable `enable_s3_storage=true` for object storage).

## Troubleshooting

### `pg-init` fails installing PostGIS on KubeBlocks PostgreSQL

KubeBlocks PostgreSQL enables `pgaudit.log` by default, which blocks `CREATE EXTENSION postgis`. This template sets `SET pgaudit.log = 'none';` inside the `-pg-init` session before installing `postgis`, alongside `pg_trgm`, `vector`, and `unaccent`. If you re-run initialization manually against another database, include that session setting.

### API or worker crashes with `schema skew: DB at []`

The `migrate` Job requires both `postgis` and `unaccent` extensions before running `alembic upgrade heads` (creating 61 tables under the `catalog` schema up to `0113_users_case_insensitive_names`). Inspect the `-migrate` Job logs in Sealos Canvas to confirm no extension or connection error interrupted the run.

### `Invalid SECRET_ENCRYPTION_KEY` at startup

Upstream requires `SECRET_ENCRYPTION_KEY` to be a valid url-safe base64 32-byte Fernet key. This template omits `SECRET_ENCRYPTION_KEY` so GeoLens derives encryption from `JWT_SECRET_KEY`; if you add a custom `SECRET_ENCRYPTION_KEY` later, generate one with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.

### Additional Support

- [GeoLens Documentation](https://getgeolens.com)
- [GeoLens GitHub Issues](https://github.com/geolens-io/geolens/issues)

## License

This Sealos template is provided under the template repository license. Upstream GeoLens is licensed under the Apache-2.0 License.
