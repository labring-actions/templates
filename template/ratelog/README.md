# Deploy and Host Ratelog on Sealos

Ratelog is an open-source, self-hosted movie and TV tracking and multi-category rating web app with TMDB search, Letterboxd import, custom ranked lists, and multi-user authentication. This Sealos template deploys Ratelog `v2.7.0` (Kotlin/Spring Boot) backed by a managed KubeBlocks PostgreSQL `16.4.0` database.

![Ratelog GitHub repository](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ratelog/website-screenshot.webp)

## About Hosting Ratelog

Ratelog stores users, ratings, watch progress, custom lists, reviews, and TMDB metadata configuration inside PostgreSQL via Flyway migrations (`V1` through `V24`, 17 tables total). Although upstream Docker Compose references PostgreSQL 18, all 24 Flyway migrations in `v2.7.0` were verified to apply cleanly on KubeBlocks PostgreSQL `16.4.0` in `0.59s`.

This template provisions an idempotent `pg-init` Job to create the `ratelog` database, a `wait-for-pg` init container so the Spring Boot app waits until `ratelog` accepts queries, and `/api/health` startup, readiness, and liveness probes. On first boot, migration `V20__add_role_and_seed_admin.sql` seeds a `SUPERADMIN` bootstrap account (`admin` / `admin`, email `admin@admin.com`). Sign in immediately after deployment, change the administrator password, and paste your TMDB API key under **Configuration** (`/admin/configuration`).

## Common Use Cases

- **Personal and family media tracking**: Log movies, TV series, seasons, and episode progress with custom multi-category ratings.
- **Ranked top lists and reviews**: Generate ranked lists, write reviews, and share community ratings across multiple users.
- **Letterboxd migration**: Bulk import existing Letterboxd ratings and watchlists.
- **Mobile PWA access**: Install Ratelog to an iOS or Android home screen directly from the login and app UI.

## Dependencies for Ratelog Hosting

### Deployment Dependencies

- [Ratelog GitHub repository](https://github.com/golmenero/ratelog)
- [Ratelog Docker Compose reference](https://github.com/golmenero/ratelog/blob/v2.7.0/docker-compose.yml)
- [TMDB API key registration](https://www.themoviedb.org/settings/api)

## Implementation Details

**Architecture Components:**

- **Deployment (`${{ defaults.app_name }}`)**: Single-replica Ratelog `v2.7.0` Spring Boot container on port `8080`, probing `GET /api/health`, preceded by a `wait-for-pg` init container.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with RBAC (`ServiceAccount`, `Role`, `RoleBinding`) and `1Gi` `ReadWriteOnce` storage on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL and create the `ratelog` database idempotently.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service mapping port `80` to container port `http` (`8080`).
- **Ingress (`${{ defaults.app_name }}`)**: Public HTTPS Ingress with automatic TLS, `32m` body limit, and `300s` timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/golmenero/ratelog:v2.7.0@sha256:83c8838ed8657ca35606a46e4c4d1af4504a1bf80` (`amd64`, ~112 MB compressed) and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Deployment Inputs**: Zero required template inputs; PostgreSQL credentials are wired automatically from KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential`.
- **Database Wiring**: `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`, with `POSTGRES_DB=ratelog` and `PORT=8080`.
- **Health Probes**: HTTP `startupProbe` (`180s` budget), `readinessProbe`, and `livenessProbe` on `GET /api/health` (`{"status":"ok"}`).
- **Persistence**: PostgreSQL `data` (`1Gi` `ReadWriteOnce`, 17 tables after 24 Flyway migrations).

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ratelog (`${{ defaults.app_name }}`) | 200m | 2 | 51Mi | 512Mi | None |
| Init container (`wait-for-pg`) | 50m | 500m | 12Mi | 128Mi | None |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23): initial `1 CPU / 512Mi` recorded `276/337` (`81.9%`, `33.26s`) CFS throttling during JVM startup at `252.2MiB` memory. Upgrading to `2 CPU / 512Mi` (`200m / 51Mi` requests) cut throttled time 51× from `33.26s` down to `0.65s` (`40/147` cold-start periods) at `250.3MiB` memory with zero OOM kills and zero restarts.

## Why Deploy Ratelog on Sealos?

- **One-click Spring Boot + PostgreSQL stack**: Provision Ratelog, KubeBlocks PostgreSQL `16.4.0`, the init Job, HTTPS Ingress, and App card together.
- **Zero local volume overhead**: All state lives inside PostgreSQL for clean backups and easy Pod replacement.
- **Pay-as-you-go resources**: Lean `2 CPU / 512Mi` ceiling gives snappy JVM startup and low steady memory usage.
- **Automatic HTTPS**: Serves the responsive web UI and installable mobile PWA over managed TLS certificates.
- **Kubernetes visibility**: Inspect Flyway migration logs, probes, and database status inside an isolated namespace.
- **Canvas operations**: Manage environment overrides, restarts, and resource limits from Sealos Canvas.
- **Sealos AI dialog**: Ask the built-in assistant to check PostgreSQL readiness or JVM startup logs.
- **Multi-user ready**: Supports independent accounts, ratings, lists, and admin configuration out of the box.

## Deployment Guide

1. Open the [Ratelog template](https://sealos.io/products/app-store/ratelog) and click **Deploy Now**.
2. Wait 2-3 minutes for image pull, PostgreSQL `16.4.0` startup, `ratelog` database creation, 24 Flyway migrations, and Spring Boot startup (~26s on cold boot).
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}-pg` is `Running` and `${{ defaults.app_name }}` is `1/1 Ready`.
4. Open the **Ratelog** App card (or visit `https://<app-host>.<Sealos domain>`) to reach the login screen.

## First-Time Login and Configuration

- **Entry URL**: `https://<app-host>.<Sealos domain>` (redirects `HTTP 302` to `/login`).
- **Credential source**: Flyway migration `V20__add_role_and_seed_admin.sql` seeds the default `SUPERADMIN` account: username `admin`, password `admin`, email `admin@admin.com`.
- **First-login steps**:
  1. Open the public URL and sign in with `admin` / `admin`.
  2. Immediately change the administrator password from your profile/admin settings.
  3. Open **Configuration** (`/admin/configuration`) and save your TMDB API key (required for search, trending, and movie/TV metadata).
  4. Browse **Search** (`/`), **Movies** (`/movies`), **TV Shows** (`/tvshows`), **Community** (`/community`), and **Profile** (`/profile/1`).
- **Expected unauthenticated responses**: `GET /` and `GET /admin/configuration` return `HTTP 302` to `/login`; `GET /api/health` returns `HTTP 200 {"status":"ok"}`.

## Scaling

Ratelog is stateless outside PostgreSQL. Keep the default `1` replica for personal or small-group instances; if traffic grows, raise CPU/memory limits or increase Deployment replicas in Sealos Canvas while keeping PostgreSQL at `1Gi`+ (`openebs-backup`). Expand the PostgreSQL PVC in storage management if media metadata grows beyond `1Gi`.

## Troubleshooting

### Home page shows `A TMDB API key must be configured for Ratelog to work.`

- **Symptom**: After login, search returns no movies or TV shows and displays a TMDB API key prompt.
- **Fix**: Create a free API key at [TMDB API settings](https://www.themoviedb.org/settings/api), open **Configuration** (`/admin/configuration`) as `admin`, paste the key, and save.

### Slow cold start or high CPU throttling during JVM boot

- **Symptom**: Startup takes 30-45 seconds when CPU limit is set to `1` core or below.
- **Fix**: Keep the tuned `2 CPU / 512Mi` (`200m / 51Mi` requests) limit set by this template.

### Official Support

- [Ratelog GitHub Issues](https://github.com/golmenero/ratelog/issues)
- [Ratelog README](https://github.com/golmenero/ratelog/blob/v2.7.0/README.md)

## License

Ratelog is distributed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](https://github.com/golmenero/ratelog/blob/v2.7.0/LICENSE).
