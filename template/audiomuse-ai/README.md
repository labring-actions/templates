# Deploy and Host AudioMuse-AI on Sealos

AudioMuse-AI is an open-source, self-hosted sonic analysis and intelligent playlist platform for Navidrome, Jellyfin, LMS, Lyrion, Emby, and Plex. This Sealos template deploys AudioMuse-AI `3.8.4` as a separate Flask web server StatefulSet and queue worker StatefulSet backed by a managed KubeBlocks PostgreSQL `16.4.0` database with `pg_trgm` and `unaccent` extensions.

![AudioMuse-AI official documentation](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/audiomuse-ai/website-screenshot.webp)

## About Hosting AudioMuse-AI

AudioMuse-AI analyzes songs locally using bundled audio and text models (MusiCNN, DCLAP, GTE, Whisper ONNX, and optional neural fingerprinting) to surface forgotten tracks, build music maps, and create mood- or lyrics-based playlists without relying on external metadata services.

This template follows the upstream `deployment/deployment.yaml` architecture: one Flask web workload (`SERVICE_TYPE=flask`) exposing port `8000` and `/api/health`, one dedicated queue worker workload (`SERVICE_TYPE=worker`) running `queue-worker-default`, `queue-worker-high`, and `queue-maintenance` under `supervisord`, and one KubeBlocks PostgreSQL `16.4.0` cluster. An idempotent init Job (`${{ defaults.app_name }}-pg-init`) creates the `audiomusedb` database and installs `unaccent` and `pg_trgm` before both workloads start. Each StatefulSet mounts its own `1Gi` `ReadWriteOnce` volume at `/app/plugin/installed`, and both set `ephemeral-storage` (`500Mi` request / `2Gi` limit) so `/app/temp_audio`, `/tmp/numba_cache`, and `/app/ivf_cache` stay within bounds without triggering default `100Mi` LimitRange evictions.

No default username or password is baked into the image. On first visit, `/` redirects to the built-in Setup Wizard (`/setup`), where authentication is enabled by default (`AUTH_ENABLED=True`). Saving your first music server together with an administrator account writes the configuration to PostgreSQL, restarts both Flask and Worker processes via database notifications, and secures API and UI routes behind `/login`.

## Common Use Cases

- **Sonic playlist generation**: Build instant playlists, track-to-track song paths, album flows, and artist similarity graphs across Navidrome, Jellyfin, Emby, Lyrion, LMS, or Plex libraries.
- **Natural-language and lyrics discovery**: Search your music collection by sound description (DCLAP), lyric meaning (GTE), or recorded snippets once analysis completes.
- **Multi-server library alignment**: Connect multiple media servers in the Setup Wizard and let AudioMuse-AI deduplicate shared songs by audio fingerprint.
- **Plugin and API automation**: Install community plugins into the persistent `/app/plugin/installed` volumes and call REST endpoints documented at `/apidocs/` using an API token configured in the wizard.

## Dependencies for AudioMuse-AI Hosting

### Deployment Dependencies

- [AudioMuse-AI official documentation](https://neptunehub.github.io/AudioMuse-AI/)
- [AudioMuse-AI GitHub repository](https://github.com/NeptuneHub/AudioMuse-AI)
- [AudioMuse-AI deployment guide](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/docs/DEPLOYMENT.md)
- [AudioMuse-AI authentication guide](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/docs/AUTH.md)
- [AudioMuse-AI Kubernetes manifest](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/deployment/deployment.yaml)

## Implementation Details

**Architecture Components:**

- **Flask StatefulSet (`${{ defaults.app_name }}`)**: Single-replica AudioMuse-AI `3.8.4` web server running with `SERVICE_TYPE=flask`, Gunicorn on port `8000`, `wait-for-pg` init container, and `1Gi` `ReadWriteOnce` plugin storage at `/app/plugin/installed`.
- **Worker StatefulSet (`${{ defaults.app_name }}-worker`)**: Single-replica AudioMuse-AI `3.8.4` queue worker running with `SERVICE_TYPE=worker` (`queue-worker-default`, `queue-worker-high`, `queue-maintenance`), `wait-for-pg` init container, headless Service (`${{ defaults.app_name }}-worker`), and its own `1Gi` `ReadWriteOnce` plugin storage at `/app/plugin/installed`.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with RBAC (`ServiceAccount`, `Role`, `RoleBinding`) and `1Gi` `ReadWriteOnce` data claim on `openebs-backup`.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL, create `audiomusedb`, and enable the `unaccent` and `pg_trgm` extensions idempotently.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service mapping port `80` to container port `http` (`8000`).
- **Ingress (`${{ defaults.app_name }}`)**: Public HTTPS Ingress with automatic TLS, `32m` body limit, and `300s` proxy timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/neptunehub/audiomuse-ai:3.8.4@sha256:567ee9eef893c5fe1a3b9a56de1de117d7b50a4c767f55448d609cbfacaac2e4` (`amd64` and `arm64`, ~2.06 GB compressed) and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Deployment Inputs**: Zero required template inputs; PostgreSQL credentials are injected automatically from KubeBlocks Secret `${{ defaults.app_name }}-pg-conn-credential`, and media-server and admin settings are entered in `/setup`.
- **Database Wiring**: `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`, with `POSTGRES_DB=audiomusedb`, `TZ=UTC`, and `TEMP_DIR=/app/temp_audio`.
- **Security Context**: Both workloads run with `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `automountServiceAccountToken: false`, and `enableServiceLinks: false`.
- **Ports and Routing**: Container port `8000` (`http`), Service port `80`, worker headless placeholder port `9999`, public HTTPS URL `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Ephemeral Storage**: Both Flask and Worker containers request `500Mi` and limit `2Gi` of `ephemeral-storage` to accommodate temporary audio processing (`/app/temp_audio`), Numba JIT cache (`/tmp/numba_cache`), and IVF disk caches.
- **Health Probes**: Flask configures HTTP `startupProbe` (`300s` budget), `readinessProbe`, and `livenessProbe` on `GET /api/health` (auth-exempt endpoint returning `{"status":"ok"}`).
- **Persistence**: Two `1Gi` `ReadWriteOnce` plugin volumes (`/app/plugin/installed`) plus `1Gi` `ReadWriteOnce` PostgreSQL data. First boot creates 29 tables in `audiomusedb`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AudioMuse-AI Flask (`${{ defaults.app_name }}`) | 200m | 2 | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/app/plugin/installed` (`ephemeral-storage` `500Mi` / `2Gi`) |
| AudioMuse-AI Worker (`${{ defaults.app_name }}-worker`) | 200m | 2 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce at `/app/plugin/installed` (`ephemeral-storage` `500Mi` / `2Gi`) |
| Init containers (`wait-for-pg`) | 50m | 500m | 12Mi | 128Mi | None |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23) showed the Worker experiencing `114/259` (`44.0%`, `20.68s`) CFS throttled periods at `1 CPU` (`100000 100000`) while idling at `292-301MiB`. Upgrading Worker to `2 CPU / 1024Mi` (`200m / 102Mi` requests) kept `1024Mi` headroom for forked analysis child processes and held `305.9-306.0MiB` steady memory with `20/77` cold-start throttling and `0` new throttled periods over a 10-second steady check. Flask at `2 CPU / 512Mi` (`200m / 51Mi` requests) held `213.0-213.2MiB` steady memory with `7/151` (`4.6%`) cold-start throttling and `0` new throttled periods, zero OOM kills, and zero restarts across both workloads.

## Why Deploy AudioMuse-AI on Sealos?

- **One-click multi-workload stack**: Provision Flask, Worker, KubeBlocks PostgreSQL `16.4.0`, the extension init Job, PVCs, HTTPS Ingress, and App card together.
- **Dedicated worker separation**: Keep heavy audio analysis tasks isolated from web serving with separate CPU, memory, and plugin storage budgets.
- **Pay-as-you-go scaling**: Start on the live-validated idle profile and raise Worker CPU/memory only while analyzing large music libraries.
- **Persistent storage**: Retain music server settings, analysis vectors, users, and installed plugins across Pod replacements.
- **Kubernetes visibility**: Inspect Pods, PVCs, init Jobs, logs, and PostgreSQL state inside an isolated namespace.
- **Canvas operations**: Manage environment overrides, restarts, and resource quotas from Sealos Canvas.
- **Sealos AI dialog**: Ask the built-in assistant to inspect worker logs, probe failures, or PostgreSQL readiness.
- **Automatic HTTPS**: Serve the Setup Wizard, login screen, dashboard, and `/apidocs/` over managed TLS certificates.

## Deployment Guide

1. Open the [AudioMuse-AI template](https://sealos.io/products/app-store/audiomuse-ai) and click **Deploy Now**.
2. Wait 2-3 minutes for KubeBlocks PostgreSQL `16.4.0` startup, `audiomusedb` + extension initialization (`unaccent`, `pg_trgm`), and `wait-for-pg` checks (typically 4-6 minutes total on a cold node while pulling the ~2.06 GB image).
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}-pg` is `Running`, both `${{ defaults.app_name }}` and `${{ defaults.app_name }}-worker` are `1/1 Ready`, and both plugin PVCs are `Bound`.
4. Open the **AudioMuse-AI** App card (or visit `https://<app-host>.<Sealos domain>`) to launch the Setup Wizard.

## First-Time Setup and Login

- **Entry URL**: `https://<app-host>.<Sealos domain>` (redirects `HTTP 302` to `/setup` on a fresh install, then to `/login` once setup is saved).
- **Credential source**: No default username or password exists. You create the administrator account during the first-run Setup Wizard (with `AUTH_ENABLED=True` by default and an auto-generated JWT secret saved in PostgreSQL).
- **First-login steps**:
  1. Open the public URL to land on **AudioMuse-AI - Setup Wizard** (`/setup`).
  2. Click **+ Add server** and configure at least one reachable media server (Jellyfin, Emby, Navidrome / OpenSubsonic, Lyrion, or Plex). AudioMuse-AI requires a valid media-server configuration before saving initial setup.
  3. Under **Authentication**, keep **Enable authentication** set to `True`, enter **Admin Username**, **Admin Password**, and **Confirm Admin Password**, and optionally set an **API token** for plugins or scripts.
  4. Click **Save configuration**. Flask restarts itself and signals the worker pod via PostgreSQL (`worker_restart_acknowledged: true`).
  5. Reload the public URL to land on `/login`, sign in with your administrator credentials, and access **Dashboard** (`/`), **Analysis and Clustering** (`/analysis`), **Setup Wizard** (`/setup`), and **Users** (`/users`).
- **Expected unauthenticated responses**: Before setup, `GET /` returns `HTTP 302` to `/setup`, `GET /api/health` returns `HTTP 200 {"status":"ok"}`, `GET /api/playlists` returns `HTTP 403`, and missing static assets return `HTTP 404`. After setup and logout, `GET /api/playlists`, `GET /api/users`, and `POST /api/setup` return `HTTP 401`.

## Scaling

Keep the **Flask** StatefulSet at **1 replica** because it caches in-memory map projections and plugin files on a `ReadWriteOnce` volume. Increase the **Worker** StatefulSet replicas or raise its CPU and memory limits during initial library analysis; each worker replica automatically attaches its own `1Gi` `ReadWriteOnce` plugin volume and pulls queued jobs from PostgreSQL. AudioMuse-AI sizes worker and ONNX thread caps from the container CPU limit.

If your analyzed music catalog or installed plugins outgrow `1Gi`, expand the PostgreSQL `data` PVC and `/app/plugin/installed` PVCs from Sealos storage management; existing data stays intact.

## Troubleshooting

### Image pull takes several minutes on first deploy

- **Symptom**: Both StatefulSet Pods remain in `PodInitializing` or `ContainerCreating` for 3-5 minutes after PostgreSQL starts.
- **Fix**: `ghcr.io/neptunehub/audiomuse-ai:3.8.4` is ~2.06 GB compressed because it bundles audio and text analysis models. Wait for the pull to finish rather than deleting the StatefulSet mid-pull.

### Setup Wizard will not save without a media server

- **Symptom**: Clicking **Save configuration** stays on `/setup` or reports incomplete media server configuration.
- **Fix**: AudioMuse-AI v3.8.4 enforces a valid media server configuration (`MEDIASERVER_TYPE` plus server URL and credentials) before completing `/setup`. Add your reachable Jellyfin, Emby, Navidrome / OpenSubsonic, Lyrion, or Plex server first, then save your admin credentials.

### Transient `InFailedSqlTransaction` log line on first Worker boot

- **Symptom**: During the very first cold start, `queue-worker-high` logs `psycopg2.errors.InFailedSqlTransaction` once and restarts after 1 second.
- **Fix**: Both worker processes attempt `ensure_schema()` concurrently on an empty database; `supervisord` restarts the second process immediately and both listeners enter `RUNNING` state once the 29 tables are initialized.

### Official Support

- [AudioMuse-AI documentation](https://neptunehub.github.io/AudioMuse-AI/)
- [AudioMuse-AI GitHub Issues](https://github.com/NeptuneHub/AudioMuse-AI/issues)

## License

AudioMuse-AI is distributed under the [GNU Affero General Public License v3.0 (AGPL-3.0)](https://github.com/NeptuneHub/AudioMuse-AI/blob/v3.8.4/LICENSE).
