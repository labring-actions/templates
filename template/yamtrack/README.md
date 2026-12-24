# Deploy and Host Yamtrack on Sealos

Yamtrack is a self-hosted media tracker for movies, TV shows, anime, manga, games, books, comics, and board games. This Sealos template runs Yamtrack 0.26.3 with SQLite, managed Redis, persistent tracking data, personal lists, and managed HTTPS.

![Yamtrack personal media list](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/yamtrack/website-screenshot.webp)

## About Hosting Yamtrack

Yamtrack runs in one StatefulSet on port `8000`. The container starts nginx, two Gunicorn workers, a Celery worker, and Celery beat through Supervisor. SQLite stores accounts, tracked media, progress, ratings, notes, lists, sessions, and calendar state on a 1Gi volume at `/yamtrack/db`. A KubeBlocks Redis 7.2.7 cluster provides the cache and Celery broker through one Redis replica and one Sentinel replica.

The template enables public registration for initial account creation, keeps the Django admin interface disabled, and generates a stable 64-character Django secret. HTTPS is provided by Sealos on a generated hostname.

A `seed-watch-regions` init container writes the TMDB watch-provider region list into Redis before Yamtrack starts. This keeps the Preferences page responsive when the cluster cannot reach `api.themoviedb.org`; metadata search and imports still require outbound access to their upstream providers.

## Common Use Cases

- **Personal media journal**: Track films, series, anime, books, comics, games, and board games in one private collection.
- **Shared household library**: Create separate accounts for family members with independent scores, progress, notes, and lists.
- **Watch planning**: Use status, progress, release calendars, and notifications to plan upcoming media.
- **Curated lists**: Build personal or collaborative lists for seasonal picks, backlogs, favorites, and themed collections.
- **Migration and automation**: Import supported services, export CSV data, subscribe to the calendar feed, and connect Jellyfin, Plex, or Emby integrations.

## Dependencies for Yamtrack Hosting

- A Sealos workspace with at least 1Gi of available memory for the application and 1Gi for the managed Redis cluster.
- A 1Gi persistent volume for Yamtrack plus two 1Gi volumes for Redis and Sentinel.
- A modern browser for registration, tracking, lists, settings, and statistics.
- Network access to `ghcr.io` for the initial image pull.
- Outbound access to TMDB and the metadata providers used by search and imports. Manual custom entries remain available without those services.

### Deployment Dependencies

- [Yamtrack website](https://yamtrack.fuzzygrim.com) - Product overview and public demo
- [Yamtrack documentation](https://fuzzygrim.github.io/Yamtrack/) - Setup, administration, authentication, imports, and environment references
- [Yamtrack GitHub repository](https://github.com/FuzzyGrim/Yamtrack) - Source code and release notes
- [Yamtrack setup guide](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/docs/setup.md) - Docker Compose, SQLite, PostgreSQL, and reverse-proxy guidance
- [Yamtrack environment variables](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/docs/env-variables.md) - Media provider, Redis, authentication, and health-check settings
- [Yamtrack container image](https://github.com/FuzzyGrim/Yamtrack/pkgs/container/yamtrack) - GHCR image used by this template
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Yamtrack StatefulSet**: One replica running nginx, Gunicorn with two workers, the Celery worker, Celery beat, and the Django web application on container port `8000`.
- **Seed-watch-regions init container**: Loads the bundled TMDB region list into the Django Redis cache before the application starts, with retries while the managed Redis service becomes ready.
- **Watch-regions ConfigMap**: Stores the region list and the cache-seeding Python script mounted read-only at `/config`.
- **Yamtrack data volume**: A 1Gi ReadWriteOnce volume at `/yamtrack/db` containing `db.sqlite3`, its SQLite sidecar files, sessions, tracked media, lists, and calendar state.
- **Redis Cluster**: KubeBlocks Redis 7.2.7 with one `redis` replica and one `redis-sentinel` replica, one service account, one namespace Role, one RoleBinding, and a 1Gi volume for each component.
- **Redis credentials**: KubeBlocks creates the password Secret consumed by Yamtrack and the cache-seeding init container.
- **Service**: ClusterIP port `80` forwarding to the named `http` port on the application Pod.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, enlarged header buffers, 300-second proxy timeouts, and 30-day caching for common static assets.
- **App entry**: Opens Yamtrack at `/` and redirects unauthenticated visitors to `/accounts/login/`.
- **Health endpoint**: `GET /health/` checks the Django cache, database, Celery ping, and Redis; the same endpoint drives startup, readiness, and liveness probes.

**Configuration:**

- **Image**: `ghcr.io/fuzzygrim/yamtrack:0.26.3`
- **Container port**: `8000`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Django secret**: `SECRET` receives the generated `defaults.secret_key` and remains stable across Pod restarts.
- **Allowed URLs**: `URLS` receives the generated HTTPS address for CSRF and host validation.
- **Registration**: `REGISTRATION=true` enables `/accounts/signup/`; set it to `false` after creating the required accounts.
- **Django admin**: `ADMIN_ENABLED=false`; account and application settings remain available through the Yamtrack UI.
- **Web workers**: `WEB_CONCURRENCY=2` keeps health checks responsive while a metadata request waits on an external provider.
- **Redis connection**: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, and `REDIS_URL` connect the cache and Celery broker to the managed Redis primary.
- **Celery health timeout**: `HEALTHCHECK_CELERY_PING_TIMEOUT=5` allows five seconds for the worker ping.
- **SQLite path**: `/yamtrack/db/db.sqlite3`
- **Runtime user**: `PUID=1000`, `PGID=1000`, and Pod `fsGroup: 1000`.
- **Timezone**: `TZ=Asia/Shanghai`
- **Watch-provider cache**: The init container seeds all 140 TMDB regions with no expiry, so Preferences stays usable without provider-network access.
- **Health checks**: HTTP `GET /health/`; the startup probe allows 300 seconds, readiness runs every 10 seconds, and liveness runs every 20 seconds.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yamtrack | 200m | 2 | 102Mi | 1024Mi | 1Gi |
| seed-watch-regions (init) | 50m | 500m | 25Mi | 256Mi | - |
| Redis | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Redis Sentinel | 50m | 500m | 51Mi | 512Mi | 1Gi |

A 1 CPU cold start throttled 76 of 328 CFS periods and accumulated `8,802,537us` of throttled time. The final 2 CPU profile recorded 21 throttled periods out of 127 while starting two Gunicorn workers, Redis, Celery, and the initial tracking data. A 60-second authenticated session completed 62 page navigations across home, media libraries, lists, statistics, and settings with no additional throttled periods or errors; `kubectl top` peaked at `406m` CPU during navigation and settled near `50m`, memory stayed between `410Mi` and `428Mi`, and the cgroup current memory was about `450Mi`. The application reported zero restarts.

## Why Deploy Yamtrack on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It packages the compute, storage, managed database, HTTPS entry, and operations surface needed by Yamtrack into one deployment flow:

- **One-click deployment**: Create the application, managed Redis, persistent volumes, Service, Ingress, and App entry from one template.
- **Managed HTTPS**: Publish registration, tracking, and sharing pages on a stable hostname with an automatically managed certificate.
- **Persistent collection**: Keep accounts, media records, ratings, notes, lists, and sessions on a dedicated volume across Pod restarts.
- **Resource control**: Adjust application and database resources from Sealos while keeping the SQLite single-writer model intact.
- **Operational visibility**: Inspect Pod health, events, logs, resource metrics, and storage from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: Start with the tested profile and increase memory, CPU, or storage as the collection and number of users grow.

## Deployment Guide

1. Open the [Yamtrack template](https://sealos.io/products/app-store/yamtrack) and click **Deploy Now**.
2. Keep the generated application name and default 1Gi volumes.
3. Deploy and wait 2-3 minutes for the Redis cluster, application Pod, health checks, and HTTPS certificate to become ready.
4. Open the App card and select **Sign in** followed by **Create account**.
5. Create the first account, keep registration enabled while adding users, then disable registration when account creation is complete.

### Access and Initial Setup

Registration is available at `/accounts/signup/` with a username, password, and password confirmation. Yamtrack has no built-in email verification in this template, so anyone who reaches the public URL can create an account while `REGISTRATION=true`. Create the accounts you need, set `REGISTRATION=false` in the workload environment, and restart the Pod.

Sign in at `/accounts/login/`. The first account receives the same ordinary application permissions as later accounts; this template leaves the Django admin interface disabled. Use the **Settings** entry for profile changes, password changes, notification configuration, imports, exports, and preferences.

Change the password from `/settings/account` by entering the current password and the new password twice. When the password is lost, open a shell in the Yamtrack Pod and run `python manage.py changepassword <username>`. Keep the data volume attached while resetting the credential.

### Tracking Media and Building Lists

Use the search field and media-type selector to find a title, then open its detail page to set status, score, progress, start and end dates, repeats, and notes. The **Create Custom** page adds entries that are unavailable from the configured providers. Media libraries provide grid and table views, and **Statistics** summarizes activity across account data.

Create a list from **Lists** and add items from each detail page's **Add to lists** action. Lists support descriptions and collaborators, and their grid or table layout can be changed from the list toolbar. The calendar exposes upcoming releases and can be subscribed to through its iCalendar feed.

### External Metadata and Imports

TMDB supplies movie and TV metadata, watch-provider regions, and some list recommendations. Anime, manga, games, books, comics, and board games use additional upstream APIs documented by Yamtrack. Confirm that the cluster can reach the required providers when search results or automatic metadata updates fail.

The import section supports data from Yamtrack, Trakt, SIMKL, MyAnimeList, AniList, Kitsu, Goodreads, and other supported sources. Large imports run through Celery and can take several minutes. Keep the Redis cluster healthy and monitor the Celery worker log while an import is active.

## Scaling

This template runs one Yamtrack replica because SQLite and the ReadWriteOnce data volume use a single-writer model. The container supports multiple application users, media libraries, and concurrent sessions within that replica. Raise the 2 CPU limit when page compilation, imports, or metadata updates produce sustained throttling; raise the 1024Mi memory limit when the collection, imports, or worker queue grows.

Apply resource changes from the workload or resource card. The Pod restarts with the new limits while `/yamtrack/db` remains attached. Expand the Yamtrack volume as the SQLite database, sessions, and calendar data grow. Expand the Redis and Sentinel volumes when cache, Celery queues, task results, and snapshot storage approach capacity.

Horizontal scaling requires a PostgreSQL-backed Yamtrack deployment and shared configuration so several application replicas can use one database. The shipped template retains SQLite and one application replica for predictable self-hosted operation.

## Troubleshooting

### The Pod waits with CreateContainerConfigError

A new deployment can briefly report `CreateContainerConfigError` while KubeBlocks creates the Redis password Secret. Confirm that `yamtrack-<id>-redis-redis-account-default` exists and that the Redis Cluster reports `Running`. The kubelet retries the init and application containers automatically when the Secret appears.

### Registration is open to every visitor

`REGISTRATION=true` is the initial setup mode. Create the required accounts, change the environment value to `false`, and restart the Pod. Confirm that `/accounts/signup/` no longer accepts a new account. Keep the public URL private while registration remains enabled.

### Preferences hangs or the Pod restarts during setup

The upstream Preferences page calls TMDB for watch-provider regions and can wait up to 120 seconds when that API is unreachable. This template seeds the region list from the ConfigMap into Redis before startup. Check the `seed-watch-regions` init log, the Redis Cluster status, and the `tmdb_watch_provider_regions` cache value when the page becomes slow.

### Metadata search returns network errors

Open **Settings** and retry a known title. Check cluster egress to `api.themoviedb.org:443`, `image.tmdb.org:443`, and the provider required by the selected media type. Manual custom entries use the application database and continue to work when provider APIs are unavailable.

### The health endpoint or Celery worker fails

`GET /health/` checks cache, database, Redis, and Celery. Inspect the Yamtrack, Redis, and Sentinel Pods together with the generated Redis Secret. A restarting Celery worker, missing Redis credential, or full disk can make every probe fail. Restore Redis first, then confirm that `/health/` returns HTTP `200`.

### The SQLite or Redis volume fills up

The template allocates 1Gi for Yamtrack, 1Gi for Redis, and 1Gi for Sentinel. Check usage in the Sealos volume view. Expand the affected claim before capacity is reached. A full Yamtrack volume can prevent SQLite writes and invalidate sessions; a full Redis volume can interrupt Celery tasks and cache writes.

### An import or long metadata request causes throttling

Compare CPU and memory during the operation from the resource card. The tested profile uses 2 CPU limits, two Gunicorn workers, and 1Gi application memory. Raise CPU for long imports and memory for a larger database or worker queue. Schedule bulk imports outside peak browser use.

### Getting Help

- [Yamtrack documentation](https://fuzzygrim.github.io/Yamtrack/)
- [Yamtrack setup and administration](https://github.com/FuzzyGrim/Yamtrack/tree/v0.26.3/docs)
- [Yamtrack GitHub issues](https://github.com/FuzzyGrim/Yamtrack/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Yamtrack is released under the [GNU Affero General Public License v3.0](https://github.com/FuzzyGrim/Yamtrack/blob/v0.26.3/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Yamtrack project. This Sealos template is distributed under the templates repository license.
