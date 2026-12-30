# Deploy and Host SuggestArr on Sealos

SuggestArr is a self-hosted media recommendation automation service that reads watch history from Jellyfin, Plex, or Emby, finds similar titles through TMDb or an OpenAI-compatible LLM, and sends requests through Seer or directly to Radarr and Sonarr. This Sealos template deploys the digest-pinned official SuggestArr v3.7.0 container as a single-replica StatefulSet with persistent configuration, public HTTPS, authenticated web access, and an optional KubeBlocks PostgreSQL 16.4 database.

![SuggestArr website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/suggestarr/website-screenshot.webp)

## About Hosting SuggestArr

SuggestArr gives individuals, families, and small media-server communities a private control plane for recommendations and download requests. It combines recently watched items from Jellyfin, Plex, or Emby with TMDb discovery, optional AI recommendations, AI Search, public list imports, approval queues, scheduled jobs, and request delivery to Seer, Radarr, and Sonarr. Additional features include Trakt and Simkl history, content filters, cleanup automation, next-season follow-up, and a stable REST API with Swagger UI at `/docs`.

This template runs one StatefulSet, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, one ConfigMap with database synchronization scripts, and one 1Gi ReadWriteOnce volume mounted at `/app/config/config_files`. The default mode uses SQLite on that volume. Enabling the `enable_postgresql` input adds a KubeBlocks PostgreSQL 16.4 cluster, a `pg-init` Job that creates the `suggestarr` database, and a `wait-for-postgresql` init container, while the ConfigMap script writes the PostgreSQL connection settings into `config.yaml`.

Your own media server, TMDb API key, and request backend remain external dependencies that you configure in the setup wizard. Plex, Jellyfin, or Emby supplies watch history; TMDb or a compatible LLM supplies discovery; Seer, or Radarr v5+ and Sonarr v4+, receives approved requests. The Pod needs outbound HTTPS access to TMDb, optional AI and metadata providers, and any external services that are not reachable through in-cluster Kubernetes DNS.

## Common Use Cases

- **Personal media recommendations**: turn recent Jellyfin, Plex, or Emby watch history into scheduled movie and TV suggestions.
- **Household or small-community request desk**: use local accounts, approval queues, per-user media links, and request feedback to keep automation controlled.
- **AI-assisted discovery**: configure an OpenAI-compatible endpoint for explained suggestions and natural-language AI Search across one or more viewers.
- **Automated delivery to Seer, Radarr, and Sonarr**: queue requests into Seer or send them directly to Radarr and Sonarr with tags, quality profiles, root folders, and job filters.
- **Larger libraries and centralized backups**: enable the managed PostgreSQL branch for deployments with more users, jobs, or database administration needs.

## Dependencies for SuggestArr Hosting

The template bundles every SuggestArr runtime component: one StatefulSet with its main container and `sync-database-config` init container, a conditional `wait-for-postgresql` init container, one ConfigMap, one ClusterIP Service, one TLS Ingress, one Sealos App entry, and one 1Gi ReadWriteOnce volume. When `enable_postgresql` is enabled, the template also creates a KubeBlocks PostgreSQL 16.4 Cluster with a 1Gi volume and a `pg-init` Job. The template includes no Redis, message broker, or object storage bucket.

Before completing the setup wizard, prepare a [TMDb API key](https://www.themoviedb.org/settings/api), one media server (Plex, Jellyfin, or Emby) with its URL and access token, and a request backend. Use a Seer-compatible service such as Jellyseerr or Overseerr, or prepare Radarr v5+ and Sonarr v4+ with API keys, quality profiles, and root folders. Optional integrations include OMDb, MDBList, an OpenAI-compatible LLM, Trakt, and Simkl.

The SuggestArr Pod must reach those services over the network. Inside a Pod, `localhost` refers to the SuggestArr container itself, so configure an in-cluster Kubernetes Service FQDN or an external HTTPS address. Allow outbound HTTPS access to TMDb and any configured AI, metadata, or list providers.

### Deployment Dependencies

- [SuggestArr official website](https://giuseppe99barchetta.github.io/SuggestArr/) - Feature overview, workflow summary, and project links
- [SuggestArr GitHub repository](https://github.com/giuseppe99barchetta/SuggestArr) - Source code, releases, issues, and project documentation
- [SuggestArr v3.7.0 installation guide](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/INSTALLATION.md) - Docker, TrueNAS, Unraid, first-run setup, authentication, external database, backup, and troubleshooting guidance
- [Official Docker Compose file](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docker/docker-compose.yml) - Official single-container service, port, volume, and environment baseline
- [SuggestArr feature guide](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/FEATURES.md) - AI recommendations, list imports, cleanup automation, follow-up seasons, and request controls
- [SuggestArr public API guide](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/API.md) - `/api/v1` endpoints, API keys, webhooks, metrics, and Swagger UI
- [Docker Hub image](https://hub.docker.com/r/ciuse99/suggestarr) - Published `ciuse99/suggestarr` images and release tags
- [SuggestArr GitHub Issues](https://github.com/giuseppe99barchetta/SuggestArr/issues) - Upstream bug reports and support
- [SuggestArr Discord](https://discord.gg/JXwFd3PnXY) - Community discussion and setup help
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **SuggestArr StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, uses non-root UID/GID `1000:1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`, enables `RuntimeDefault` seccomp, drops all capabilities, and mounts the persistent application volume.
- **Application container (`${{ defaults.app_name }}`)**: runs the digest-pinned official SuggestArr v3.7.0 image with its standard image entrypoint, binds HTTP port `5000`, serves the Vue frontend, Python API, scheduler, setup wizard, Swagger UI at `/docs`, and `/api/v1` endpoints, and uses `GET /api/health/live` for startup, readiness, and liveness probes.
- **`sync-database-config` init container**: runs before every application Pod start using the same SuggestArr image. It executes the ConfigMap script that reads `enable_postgresql`, writes `DB_TYPE: postgres` plus secret-backed `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` values when PostgreSQL is enabled, or writes `DB_TYPE: sqlite` and removes stale `DB_*` keys when SQLite is selected. The script writes `config.yaml` atomically with mode `0600`.
- **`wait-for-postgresql` init container**: created only when `enable_postgresql` is `true`. It uses `public.ecr.aws/docker/library/postgres:16.4-alpine` and waits up to 240 seconds for `psql` to connect to the `suggestarr` database before the main container starts.
- **Configuration scripts ConfigMap (`${{ defaults.app_name }}`)**: stores the `sync-database-config` shell wrapper and Python script. They are mounted into the init container through the `${{ defaults.app_name }}-cm` volume at `/scripts/sync-database-config.sh` and `/scripts/sync-database-config.py`.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` and forwarding to the container's `http` port (`5000/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the application Service, allows request bodies up to `32m`, sets 64k client and proxy buffers with enlarged header buffers, uses HTTP backend proxying, configures 300-second read and send timeouts, and caches common script, style, and image assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Application volume (`vn-appvn-configvn-configvn-files`)**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/app/config/config_files`. It stores `config.yaml`, `requests.db` in SQLite mode, `secret.key`, `app.log`, and other persistent application state.
- **Optional PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: created when `enable_postgresql` is `true`, with one KubeBlocks PostgreSQL `16.4.0` component, a 1Gi ReadWriteOnce volume on `openebs-backup`, logging enabled for `running`, exporters disabled, and `switchPolicy: Noop`. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`), cleans it up with the cluster, and creates the database Services and the `${{ defaults.app_name }}-pg-conn-credential` Secret used by the Job and application Pod.
- **Optional database initialization Job (`${{ defaults.app_name }}-pg-init`)**: created when `enable_postgresql` is `true`. It waits up to 180 seconds for PostgreSQL and idempotently creates the `suggestarr` database when absent. It has a 600-second active deadline, five retries, and a 300-second finished-object TTL.

**Configuration:**

- **Image**: `docker.io/ciuse99/suggestarr:v3.7.0@sha256:c9acd7720c0a5259f08c302875cc4a5b2d4150b8a6d393d9351cbc2a9999ed69`, pinned to SuggestArr v3.7.0. Database helper containers use `public.ecr.aws/docker/library/postgres:16.4-alpine`.
- **Generated defaults**: `app_name` and `app_host` follow the `suggestarr-<random>` pattern and can be changed during deployment.
- **Template input**: `enable_postgresql` is a boolean defaulting to `false`. With `false`, SuggestArr stores its database in SQLite at `/app/config/config_files/requests.db` and the synchronization script removes database connection keys from `config.yaml`. With `true`, the template provisions KubeBlocks PostgreSQL 16.4, creates the `suggestarr` database, and writes the `DB_TYPE: postgres` connection settings from the KubeBlocks Secret into `config.yaml`.
- **Public and internal URLs**: the public entry is `https://<app_host>.<Sealos domain>`, generated from `app_host` and the Sealos domain and written to the App entry. The container listens on `5000/tcp`, the Service exposes port `80` internally, and the root Ingress terminates TLS and forwards HTTP traffic. `SUGGESTARR_ALLOWED_ORIGINS` is set to the generated HTTPS origin for browser and API requests.
- **Runtime settings**: `SUGGESTARR_PORT=5000`, `LOG_LEVEL=INFO`, `TZ=Asia/Shanghai`, `AUTH_MODE=enabled`, `ALLOW_REGISTRATION=false`, and `SUGGESTARR_ALLOWED_ORIGINS=https://<app_host>.<Sealos domain>`.
- **Persistence and first-boot behavior**: `/app/config/config_files` holds `config.yaml`, `secret.key`, `app.log`, and `requests.db` in SQLite mode. Keeping `secret.key` on the volume preserves JWT signing continuity across Pod replacement. On a fresh database, the web UI exposes first-admin creation through `/api/auth/setup`; after that endpoint succeeds once, it returns HTTP `403`. The template sets `ALLOW_REGISTRATION=false`, so `/api/auth/register` returns HTTP `403` and administrators create additional accounts under **Users**.
- **Authentication**: local authentication uses username and password through `AUTH_MODE=enabled`, with passwords of at least eight characters hashed with bcrypt. Users can change their own password from the profile area while signed in. The upstream release offers no self-service email password reset; an administrator can create accounts for other people, and recovery for a locked-out sole administrator requires restoring a backup or updating the `auth_users` record with database access.
- **Health probes**: startup, readiness, and liveness probes call `GET /api/health/live` on port `5000`. Startup checks every 5 seconds with 60 failures allowed, readiness every 10 seconds with 6 failures allowed, and liveness every 30 seconds with 3 failures allowed.
- **Security context**: the main Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, disabled privilege escalation, and all Linux capabilities dropped. The PostgreSQL tooling containers run as UID/GID `70:70` with restricted security contexts.
- **API and setup surfaces**: Swagger UI is available at `/docs`, the stable public API is under `/api/v1`, and API keys can be created after signing in. Live validation confirmed `/api/health/live` returns HTTP `200`, `/docs` and `/api/v1/status` load, an authenticated API key can query `/api/v1/jobs`, anonymous `/api/config/fetch` returns HTTP `401`, and a missing static asset returns HTTP `404`.
- **Database synchronization**: `sync-database-config` reconciles `config.yaml` on every Pod start, so the selected input remains authoritative. Switching an existing deployment between SQLite and PostgreSQL changes the connection configuration without migrating existing rows between databases; export data or perform a database migration first.
- **Operational integrations**: media servers and request backends remain separate services. The application reads Jellyfin, Plex, Emby, Seer, Radarr, Sonarr, TMDb, optional OpenAI-compatible LLM endpoints, and optional Trakt, Simkl, OMDb, and MDBList providers over the network.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SuggestArr application container | 100m | 1 | 12Mi | 128Mi | 1Gi at `/app/config/config_files` |
| `sync-database-config` init container | 50m | 500m | 12Mi | 128Mi | Shared application volume |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL 16.4 component | 50m | 500m | 51Mi | 512Mi | 1Gi at `/home/postgres/pgdata` |

Live Sealos validation on 2026-12-16 exercised both database branches. SQLite passed first-admin creation, login, logout, re-login, the `/setup` wizard, Swagger UI, `/api/v1/status`, API key creation, `/api/v1/jobs`, job creation, and the Requests, Connections, Users, Database, and Logs pages; anonymous `/api/config/fetch` returned `401` and a missing static asset returned `404`. The PostgreSQL branch created 46 public tables, persisted the administrator in `auth_users`, and passed admin creation, login, configuration save, setup completion, and the Users page. The `500m / 128Mi` profile recorded `42/72` throttled CFS periods during cold start and `54/300` after actions. The final `1 / 128Mi` limit with `100m / 12Mi` requests reached Ready in about 18 seconds, recorded `1/642` (`0.16%`) throttled CFS periods across cold start and a 60-second stability window, peaked at `91,738,112` bytes of cgroup memory (about `87.5Mi`), and finished with zero restarts and zero OOM kills. The PostgreSQL application container recorded `3/432` (`0.69%`) throttled periods near `81Mi` with zero restarts, while KubeBlocks PostgreSQL settled near `185Mi`.

## Why Deploy SuggestArr on Sealos?

- **One-click complete stack**: create the StatefulSet, init containers, ConfigMap, Service, TLS Ingress, App entry, persistent volume, and optional KubeBlocks PostgreSQL database from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate for the web UI, setup wizard, API, and Swagger UI.
- **Persistent self-hosted state**: keep configuration, SQLite data, signing keys, and logs on Kubernetes persistent storage, with an optional managed database volume.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, Service, Ingress, PVC, ConfigMap, Job, and PostgreSQL Cluster in Sealos Canvas.
- **Pay-as-you-go resources**: tune CPU, memory, and storage through resource cards as jobs, users, and database size grow.
- **Canvas and AI dialog**: review workload health, logs, resource use, and storage consumption from the Sealos workspace and use the AI dialog for operations guidance.
- **Security-focused defaults**: run as non-root with dropped capabilities, seccomp, disabled ServiceAccount tokens, authenticated access, closed self-registration, and a digest-pinned image.
- **API-ready automation**: use local accounts, API keys, `/api/v1`, webhooks, and Swagger documentation for external integrations.

## Deployment Guide

1. Open the [SuggestArr template](https://sealos.io/products/app-store/suggestarr) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or supply valid alternatives. Keep `enable_postgresql` disabled to use SQLite on the application volume, or enable it to create a dedicated KubeBlocks PostgreSQL 16.4 database. Submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Service, Ingress, and container logs.
4. Wait for the Pod to report `1/1 Running`, the application PVC to report `Bound`, and restarts to remain at zero. When PostgreSQL is enabled, also confirm the KubeBlocks Cluster is `Running`, the `pg-init` Job is `Complete`, and both init containers finish successfully.
5. Open `https://<app-host>.<Sealos domain>` and create the first administrator with a password of at least eight characters.
6. Complete the `/setup` wizard: enter the TMDb API key, choose and test the Plex, Jellyfin, or Emby media server, configure Seer or Radarr and Sonarr as the request backend, and select users and libraries.
7. Sign out and sign back in to confirm the administrator credentials, then create additional users under **Users** and assign permissions and media accounts.
8. Open **Connections → Where requests go** to confirm the delivery backend, create or adjust scheduled jobs on **Jobs**, and review **Requests**, **Logs**, and **Advanced** settings.
9. When PostgreSQL is enabled, open **Settings → Database** or inspect `config.yaml` to confirm `DB_TYPE: postgres` and the managed connection values. With SQLite selected, confirm `DB_TYPE: sqlite`.
10. Review container logs, resource cards, and PVC usage in Canvas before relying on the deployment for production automation.

## Login and First Access

The public entry is `https://<app-host>.<Sealos domain>`. A fresh deployment has no preseeded account. The first visitor creates the administrator through the **Create Admin Account** screen, backed by `POST /api/auth/setup`, which is available only while the database has no authentication accounts. The created account receives the `admin` role. Live validation used this flow to create the administrator, finish `/setup`, sign out, and sign back in.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>`.
2. On **Create Admin Account**, choose an administrator username and a password of at least eight characters, then submit the form.
3. After automatic sign-in, complete the `/setup` wizard with your TMDb API key, media server URL and token, and Seer URL and API key or Radarr and Sonarr connections.
4. Select the media users and libraries to manage, save the configuration, and verify the dashboard opens.
5. Sign out from the account menu and sign back in to confirm the saved credentials.
6. Create additional people under **Users** and assign their roles and media accounts. Self-registration stays disabled because the template sets `ALLOW_REGISTRATION=false`, and `POST /api/auth/register` returns HTTP `403`.
7. Each user links their own Plex, Jellyfin, or Emby profile under **Profile** so recommendations map to the correct media-server identities.

To change a password while signed in, open the profile area and update the password with the current password and a new password of at least eight characters. Changing a password ends existing sessions opened with the old password. If the sole administrator loses the password, restore a database and configuration backup or update the `auth_users` password hash, stored as a bcrypt cost-12 hash, through database access in `requests.db` or PostgreSQL, then restart the Pod and sign in again.

## Using SuggestArr

- **Connect services**: open **Settings → Services** or complete `/setup` to configure TMDb, optional OMDb, MDBList, the media server, Seer, Trakt, and Simkl. Use connection tests before saving.
- **Manage users**: open **Users** as an administrator to create accounts, control enabled sign-ins and permissions, and assign media-server and Seer identities. Individual users link their own media, Trakt, and Simkl accounts from **Profile**.
- **Create jobs**: open **Jobs** to configure scheduled discovery or recommendation jobs, per-job filters, result limits, dry runs, pause conditions, and request timing. Live validation confirmed job creation and listing through the UI and `/api/v1/jobs`.
- **Review requests**: use **Requests** and **Approvals** to inspect suggestions, record personal feedback, approve or decline items, and track delivery to Seer, Radarr, or Sonarr.
- **Use AI Search**: configure an OpenAI-compatible provider under **Settings → Advanced**, then use the **AI Search** tab for natural-language discovery and one-click requests.
- **Use the public API**: open `/docs` for Swagger UI, create API keys after signing in, and call the stable `/api/v1` endpoints. Live validation confirmed API key creation and authenticated `/api/v1/jobs` access.
- **Inspect database state**: with SQLite, `requests.db` lives at `/app/config/config_files/requests.db`. With PostgreSQL enabled, the live database contained 46 public tables, including `auth_users`, and the application kept the PostgreSQL connection configuration after setup.
- **Access health and diagnostics**: `GET /api/health/live` returns HTTP `200`; anonymous `GET /api/config/fetch` returns HTTP `401`; a nonexistent static asset returns HTTP `404`. Use **Logs** in the interface for application history and Canvas logs for container output.
- **Back up and move data**: use the footer **Export** and **Import** controls for configuration snapshots, with **Include all secrets (full backup)** when a restorable backup is required. Also back up `/app/config/config_files`, including `secret.key`, and use native dump tools for PostgreSQL when that branch is enabled.

## Scaling

Keep the SuggestArr StatefulSet at one replica. The template fixes the Launchpad minimum and maximum replica annotations to `1`, mounts one ReadWriteOnce configuration volume, and runs one scheduler inside the application container. Additional replicas would contend for the single ReadWriteOnce volume and could duplicate scheduled work. The optional PostgreSQL branch improves database capacity and backup flexibility while keeping the same single-replica application topology.

Scale vertically through the StatefulSet resource card. The validated starting configuration is `100m / 12Mi` requests with `1 / 128Mi` limits. Raise CPU or memory when jobs, AI calls, or API traffic increase, keeping requests aligned with the next Sealos resource tier. After each change, run a fresh rollout and verify cold start, login, a representative job or API action, logs, OOM events, and CFS throttling over at least 60 seconds.

Scale application storage by expanding the 1Gi `vn-appvn-configvn-configvn-files` claim as configuration, logs, and SQLite data grow. With PostgreSQL enabled, also expand the 1Gi KubeBlocks data claim as request history and metadata grow. If the storage class requires offline resizing, stop the workload, provision a larger replacement claim, restore the data, and reconnect the StatefulSet. For database mode changes, migrate data explicitly between `requests.db` and PostgreSQL before changing `enable_postgresql`.

## Troubleshooting

### Login loops, sessions expire after every restart, or the login page rejects cookies

SuggestArr keeps its JWT signing key in `/app/config/config_files/secret.key` and stores sessions in its database. Confirm the application PVC is `Bound`, the Pod is Running, and the volume contains `secret.key` and `config.yaml`:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -- ls -la /app/config/config_files
kubectl logs -n <namespace> <app-pod> --tail=200
```

If the volume is writable and `secret.key` persists, verify that the public URL in the browser matches `SUGGESTARR_ALLOWED_ORIGINS` and that the Ingress forwards the expected Host and HTTPS protocol. A changed or missing `secret.key` invalidates existing sessions; users must sign in again after restoring the correct volume state.

### Pod is Running but the page returns `502`, `503`, or incomplete static assets

Check the Pod readiness, startup probe, Service endpoints, and Ingress:

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i 'https://<app-host>.<Sealos domain>/api/health/live'
```

`/api/health/live` returning HTTP `200` confirms the backend is alive. A `502` or `503` usually means the Pod is still starting, failed its startup probe, or the Service selector does not match the Pod. A missing static file returning `404` is expected for a nonexistent asset. If `/` loads and a setup or save request fails with an origin error, confirm `SUGGESTARR_ALLOWED_ORIGINS` contains the exact browser HTTPS origin and that no extra proxy rewrites the Host header.

### First-admin setup is missing, or user registration returns `403`

Check `/api/auth/status` and inspect the database state:

```bash
curl -s 'https://<app-host>.<Sealos domain>/api/auth/status'
kubectl logs -n <namespace> <app-pod> --tail=200
```

The first-admin endpoint `/api/auth/setup` works only while no authentication accounts exist, then returns HTTP `403`. `POST /api/auth/register` also returns HTTP `403` because the template keeps `ALLOW_REGISTRATION=false`. Sign in as an administrator and create accounts under **Users**. If `/api/auth/status` cannot confirm database readiness, fix the application PVC or PostgreSQL connection first; SuggestArr returns HTTP `503` while database state is unavailable.

### PostgreSQL branch stays unready or the app cannot connect to the database

When `enable_postgresql` is enabled, verify the KubeBlocks Cluster, the initialization Job, the connection Secret, and both init containers:

```bash
kubectl get cluster.apps.kubeblocks.io -n <namespace> | grep <app-name>
kubectl get job,pod -n <namespace> | grep <app-name>
kubectl get secret <app-name>-pg-conn-credential -n <namespace>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql
kubectl logs -n <namespace> <app-pod> -c sync-database-config
```

The `pg-init` Job must reach `Complete`, the Cluster must reach `Running`, and `wait-for-postgresql` must exit successfully before the main container starts. Check that `config.yaml` contains `DB_TYPE: postgres`, the database name `suggestarr`, and connection values matching the KubeBlocks Secret. Switching from SQLite to PostgreSQL rewrites `config.yaml` and creates empty application tables in PostgreSQL; migrate existing SQLite data explicitly before changing the input.

### Media server, TMDb, Seer, Radarr, or Sonarr connection tests fail

Connection tests run from the SuggestArr Pod. Inside the container, `localhost` points to SuggestArr itself, so use an in-cluster Service FQDN or an externally reachable URL. Test DNS and HTTPS egress from the Pod:

```bash
kubectl exec -n <namespace> <app-pod> -- python3 -c "import urllib.request; print(urllib.request.urlopen('https://www.themoviedb.org', timeout=10).status)"
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i -E 'timeout|connection|401|403|error'
```

Confirm the TMDb key is valid, the media-server token has library access, the Seer key can manage requests, and Radarr or Sonarr has a default quality profile and root folder. For AI features, verify the base URL includes `/v1` where required and that the model exists or has been pulled. For Trakt and Simkl, each user must first link a media-server account and then link the personal account from **Profile**.

### OOMKilled, throttling, or slow cold starts

The `500m` CPU limit passed functional checks but recorded `42/72` throttled CFS periods during cold start and `54/300` after actions. The final `1` CPU and `128Mi` memory limits kept throttling at `1/642` (`0.16%`). Inspect current usage and CFS counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

Raise the CPU or memory limit through the StatefulSet resource card when workloads grow, then rerun a fresh rollout, representative actions, and a 60-second check. For boxed standard `kubectl`, these diagnostic commands assume the Sealos kubeconfig and `--insecure-skip-tls-verify`; use the namespace shown by Canvas.

### Administrator password is lost

SuggestArr has no self-service email password reset. While signed in, change the password from the profile area with the current password and a new password of at least eight characters. If the only administrator cannot sign in, restore a backup of `config_files` and the database, or stop the Pod and update the `auth_users` password hash in SQLite `requests.db` or PostgreSQL with a bcrypt cost-12 hash for a new password. Restart the Pod afterward and verify the new login. Protect `secret.key`, `config_files`, and database dumps as credentials.

### Getting Help

- [SuggestArr installation guide](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/INSTALLATION.md)
- [SuggestArr API guide](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/docs/API.md)
- [SuggestArr GitHub Issues](https://github.com/giuseppe99barchetta/SuggestArr/issues)
- [SuggestArr Discord](https://discord.gg/JXwFd3PnXY)
- [Sealos documentation](https://sealos.io/docs)

## License

SuggestArr is released under the [MIT License](https://github.com/giuseppe99barchetta/SuggestArr/blob/v3.7.0/LICENSE.md). Review the upstream license before copying, modifying, or redistributing the application.
