# Deploy and Host Freebie Radar on Sealos

Freebie Radar is a self-hosted deal and freebie aggregation service with 116 built-in sources, rule-based classification, optional AI review, a public resource feed, RSS output, and Telegram digests. This Sealos template runs Freebie Radar `v1.11.0` as a single StatefulSet replica with persistent SQLite storage, admin-token protection, and generated HTTPS access.

![Freebie Radar website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/freebie-radar/website-screenshot.webp)

## About Hosting Freebie Radar

The template creates one Freebie Radar StatefulSet, one `1Gi` ReadWriteOnce volume mounted at `/data`, a ClusterIP Service, a TLS Ingress, and a Sealos App entry. The Node.js process serves the web interface and API on port `8788`, stores SQLite data in `/data/radar.db`, and runs the built-in source scheduler and optional digest jobs in the same container.

By default the template runs with `SITE_MODE=selfhost`, which provides a single-person self-hosted site with shared global preferences and a public read-only resource feed. Administration is protected by the required `admin_token` input, passed to the container as `ADMIN_TOKEN`; no default administrator password or member account is created. The public base URL is set to the generated HTTPS origin, and the timezone is `Asia/Shanghai`.

Freebie Radar collects from enabled sources, categorizes and scores items, and exposes the result through the resource feed, search, channels such as open-source projects and deals, RSS, and optional Telegram push. The official Compose file also documents an optional FlareSolverr profile for Cloudflare-protected sources; this template does not enable that companion by default.

## Common Use Cases

- **Personal freebie and deal tracker**: Aggregate free-game offers, open-source resources, discounts, and community posts into one searchable feed.
- **Self-hosted community radar**: Run a private or team-facing site that keeps persistent SQLite data and management credentials inside your own workspace.
- **Topic monitoring and curation**: Review incoming items by channel, filter by time or category, and use optional AI review to reduce noise.
- **RSS and digest distribution**: Share selected resources through the RSS endpoint and configure optional Telegram delivery for daily updates.
- **Low-cost always-on aggregation**: Start from the validated `100m / 12Mi` requests and `1 / 128Mi` limits while keeping one persistent `1Gi` data volume.

## Dependencies for Freebie Radar Hosting

- A Sealos workspace able to schedule one Freebie Radar replica at `1` CPU and `128Mi` memory.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass, mounted at `/data`.
- A public HTTPS hostname for the generated TLS Ingress and `PUBLIC_BASE_URL`. Sealos supplies the hostname and wildcard certificate.
- A modern browser for the resource feed, search, and management workspace.
- Outbound network access from the Pod to enabled sources such as GitHub, RSS feeds, and optional AI, Telegram, or FlareSolverr endpoints. Some sources require a proxy or FlareSolverr because of regional egress or anti-bot challenges.
- A strong random `admin_token` of at least 24 characters. This value is the only management password for the deployed instance.

### Deployment Dependencies

- [Freebie Radar official website](https://radar.zichuanlan.top/) - Live product interface, resource feed, and feature overview.
- [Freebie Radar GitHub repository](https://github.com/ZiChuanLan/freebie-radar) - Source code, releases, configuration, and issue tracker.
- [Freebie Radar v1.11.0 English README](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/README.en.md) - Feature summary, environment variables, and `SITE_MODE` behavior.
- [Freebie Radar deployment guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/deploy.md) - Docker commands, environment reference, reverse-proxy notes, and `SITE_MODE` comparison.
- [Freebie Radar account and authentication guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/accounts.md) - `ADMIN_TOKEN`, public multi-user OAuth, and permission boundaries.
- [Freebie Radar security guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/security.md) - Management endpoint isolation, proxy deployment, and secret handling.
- [Official Docker Compose file](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docker-compose.yml) - Application and optional FlareSolverr services.
- [Official Dockerfile](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/Dockerfile) - Node.js 24 Alpine runtime, `/data` volume, and health check.
- [Freebie Radar GitHub issues](https://github.com/ZiChuanLan/freebie-radar/issues) - Upstream bugs, source-specific problems, and support requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/freebie-radar`)**: Defines the title, website, repository, localized descriptions, README links, icon, screenshot, generated `app_name`, generated `app_host`, and the required `admin_token` input with a Simplified Chinese description.
- **Freebie Radar StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, fixed single-replica Launchpad annotations, and one application container. StatefulSet identity is used so the single SQLite database is attached to one stable workload.
- **Application container (`${{ defaults.app_name }}`)**: Runs `zichuanlan/freebie-radar:v1.11.0`, listens on `0.0.0.0:8788`, serves the API and built UI, executes the interval source scheduler, and persists all application data to `/data/radar.db`.
- **Persistent volume (`vn-data-${{ defaults.app_name }}-0`)**: A `volumeClaimTemplates` claim named `vn-data` requests `1Gi` ReadWriteOnce from `openebs-backup`, is mounted at `/data`, and survives Pod replacement when the application name is unchanged.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service publishes `80/tcp` and forwards traffic to the container's named `http` port on `8788`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` to the application Service with managed TLS, HTTPS redirect, a `32m` body limit, 64k request and proxy buffers, 300-second read and send timeouts, and 30-day caching for common scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: One StatefulSet with one Pod, one `1Gi` PVC, one Service, one Ingress, one App entry, and one user input. The template creates no KubeBlocks database, Redis, message broker, object-storage bucket, or extra init container.

**Configuration:**

- **Image and port**: `zichuanlan/freebie-radar:v1.11.0@sha256:d6dd3a5d6f54b55a015edf517d85bc3b6a52ff8111fa3179e5aa81bb7cf14a9c` with `imagePullPolicy: IfNotPresent`. The container listens on `0.0.0.0:8788`.
- **Public routing**: The public HTTPS origin reaches the Service on port `80`, which forwards to the named `http` port on `8788`.
- **Runtime variables**: `SITE_MODE=selfhost`, `HOST=0.0.0.0`, `PORT=8788`, `DATABASE_PATH=/data/radar.db`, `PUBLIC_BASE_URL=https://<app_host>.<SEALOS_CLOUD_DOMAIN>`, and `TZ=Asia/Shanghai`.
- **Administrator input**: The required `admin_token` input is injected as `ADMIN_TOKEN`. Use a strong random value of at least 24 characters. The server compares the supplied token with a timing-safe digest check; missing or incorrect credentials receive HTTP `401` on management APIs.
- **Authentication boundary**: `SITE_MODE=selfhost` serves public content without member login and protects the management workspace and personal-state writes with `ADMIN_TOKEN`. The UI keeps the token only in the current browser tab. `/api/auth/check` publicly reports `protected: true` and `isAdmin: false` until the token is supplied.
- **Persistence layout**: All durable state lives in the `1Gi` `/data` volume, including sources, collected items, run history, digests, settings, invite codes, and generated internal tokens in `/data/radar.db`. SQLite runs in WAL mode. The container has no other persistent mount.
- **Scheduler behavior**: The image enables the scheduler by default (`ENABLE_SCHEDULER=true`), starts the interval source scheduler on boot, and begins collecting enabled sources whose `last_run_at` is due. The first startup therefore performs serial outbound collection; slow or blocked upstreams can occupy the scheduler for seconds to tens of seconds while the web UI remains responsive. Cron defaults are `COLLECT_CRON="0 */2 * * *"` and `DAILY_CRON="30 8 * * *"`.
- **Health probes**: Startup, readiness, and liveness call `GET /health` on the named `http` port. Startup runs every 5 seconds with failure threshold `60` (a 300-second window), readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`. The endpoint returns `{"ok":true,"version":"1.11.0",...}`.
- **Runtime identity**: The Pod runs as non-root UID/GID/fsGroup `1000` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Optional integrations**: The template leaves AI review, Telegram push, external proxies, FlareSolverr, and public multi-user OAuth variables unset. The official docs describe the corresponding `AI_*`, `TELEGRAM_*`, `HTTP_PROXY` / `HTTPS_PROXY`, `FLARESOLVERR_URL`, `LINUXDO_*`, and `GITHUB_*` settings; they can be added to the StatefulSet for deployments that need those features.
- **HTTP fallback behavior**: `GET /health` returns HTTP `200`; unauthenticated `GET /api/admin/overview` returns HTTP `401`; `POST` to an unknown `/api/*` route returns HTTP `404`. Because the SPA fallback serves `index.html` for unmatched GET paths, a missing static asset URL can return HTTP `200` with `text/html` content.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Freebie Radar StatefulSet | 100m | 1 | 12Mi | 128Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-18 first tested `50m / 25Mi` requests with `500m / 256Mi` limits. That CPU tier failed the headroom policy: cold-start average usage was `0.6902` cores, startup CFS throttling was `67.65%`, and cumulative throttling across the run reached `11.79%`. Raising the limit to `1` CPU (`100m` request) with the same `256Mi` memory passed with a `0.4236`-core sampled CPU peak, `3.59%` cumulative throttling, `62.21Mi` memory peak, zero OOM kills, and zero restarts. Lowering memory to `128Mi` (`12Mi` request) passed a fresh rollout and 65-sample stability window: cold-start average CPU was `0.4573` cores, sampled CPU peak was `0.1303` cores, cumulative CFS throttling was `3.77%` (`0.55%` in the window), memory peaked at `59.52Mi`, all functional and `401` checks passed, and there were zero OOM kills or restarts. Pod replacement also preserved the SQLite data.

## Why Deploy Freebie Radar on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, persistent storage, public HTTPS, and operations layer for a self-hosted Freebie Radar instance:

- **One-click deployment**: Create the StatefulSet, persistent volume claim, Service, TLS Ingress, App entry, and admin-token input from one template.
- **Managed Kubernetes foundation**: Let Sealos handle StatefulSet rolling updates, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS by default**: Use the generated hostname and certificate for the public feed, search, and management workspace.
- **Persistent storage**: Keep SQLite data and management settings on a `1Gi` claim that survives Pod replacement.
- **Pay-as-you-go resources**: Start from the validated `100m / 12Mi` request and `1 / 128Mi` limit profile, then raise CPU, memory, or storage as sources and history grow.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, logs, events, PVCs, Service endpoints, and Ingress readiness in the same Sealos workspace and resource cards.

## Deployment Guide

1. Open the [Freebie Radar template](https://sealos.io/products/app-store/freebie-radar) and click **Deploy Now**.
2. Keep the generated application name and public host, enter a strong random `admin_token` of at least 24 characters, and submit the deployment.
3. A typical deployment completes in 2-3 minutes. Follow the StatefulSet, Pod, PVC, Service, Ingress, and App resources in Canvas.
4. Wait for the StatefulSet Pod to report `1/1 Running` with zero restarts and the `1Gi` claim to report `Bound`.
5. Open the App card or the generated HTTPS address. The resource feed opens without a member login.
6. Open **Management Area** (管理区) in the left navigation, enter the `admin_token` you supplied, and click **Enter Management Area** (进入管理区). Confirm that the workspace shows **Admin area signed in** (已登录管理区).
7. Open **Data Source Operations** (数据源运维), trigger **Fetch now** (立即采集) for an accessible source such as `GitHub · free-for-dev`, and confirm the row records `ok` with items inserted. Open **Resource Flow** (资源流) and **All Items** (全部收录) to browse the collected items.
8. Run the health and permission checks below, then inspect the Pod log for persistent tracebacks or crash loops. Some upstream timeouts or HTML challenge responses are expected when a source is blocked by cluster egress.
9. Replacing the Pod with the same application name keeps `/data/radar.db`, invite codes, settings, and collected items. Before relying on the instance for production data, confirm the PVC is healthy and set up a backup routine.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. In the default `SITE_MODE=selfhost` deployment, resource browsing is public and there is no member signup or username/password login. The management workspace is unlocked with the `ADMIN_TOKEN` value supplied through the template's `admin_token` input.

The credential has no default value and is not stored in the template. It must be at least 24 characters; treat it as the administrator password for the instance.

1. Open the generated HTTPS URL and dismiss the first-visit feature tour with **Skip** if it appears.
2. Click **Management Area** (管理区) in the left navigation, or open the same host with `#admin`.
3. Enter the exact `ADMIN_TOKEN` value in the **Management Password** (管理密码) field and click **Enter Management Area** (进入管理区).
4. Confirm the page shows **Admin area signed in** (已登录管理区). The token is kept only in the current browser tab; closing that tab clears the credential.
5. Use **Sign out** (退出登录) to lock the management workspace again. To rotate the token, update the `ADMIN_TOKEN` environment variable in the StatefulSet or deploy with a new `admin_token`, then restart the Pod so the process reads the new value.

There is no built-in email or password recovery flow, because this template does not create member accounts in selfhost mode. If the administrator token is lost, update `ADMIN_TOKEN` on the StatefulSet and restart the Pod, or deploy a new instance with a new `admin_token`. Keep the token in a password manager and avoid pasting it into shared logs.

## Using Freebie Radar

### Resource feed and search

Open **Resource Flow** (资源流) to browse public content. Use **All Items** (全部收录) to clear channel restrictions, the resource search box to search titles and descriptions, and the time, category, sorting, and read filters to narrow the list. Channel buttons such as **Open Source Projects** (开源项目), **Freebies** (真福利), and **Deals** (黑五/好价) apply the upstream classification rules. The template sets the UI language by browser preference; the header can switch between Chinese and English.

### Data source operations

After unlocking the management area, open **Data Source Operations** (数据源运维) to inspect enabled and disabled sources, intervals, last-run time, status, error messages, and item counts. **Fetch now** (立即采集) runs one source immediately and reports the result in the row. **Run history** (采集记录) records completed and failed runs.

On first boot, the interval scheduler begins collecting due enabled sources automatically. Because sources are processed serially and several upstreams may time out or present anti-bot challenges, startup errors in the log typically indicate upstream reachability issues while the application remains responsive. Review the status column and disable sources that are not useful in your network.

### Site settings, invites, and classification

The **Site Settings** (站点设置) workspace manages content channels, access controls, invite codes, local users, announcements, and version information. In selfhost mode, the site is single-user and global; invite codes and local accounts are mainly relevant when the instance is later moved to a multi-user configuration.

The **Subscription and Blocking** (全站订阅与屏蔽) page manages keyword subscriptions and block rules. **Push Rules** (全站推送规则) configures push timing, thresholds, and quiet hours for supported channels. **AI Engine** (AI 引擎) controls optional rule-first review and model prompts, but it only becomes active after the operator configures the corresponding `AI_*` variables.

### Optional schedule, AI, and push configuration

The template keeps the upstream community defaults and does not provision external AI, Telegram, proxy, or OAuth services. To change those features, add the official environment variables to the StatefulSet container and restart the Pod:

- **Scheduler**: `ENABLE_SCHEDULER=true` is the default. `COLLECT_CRON="0 */2 * * *"` runs the cron collection pass, and `DAILY_CRON="30 8 * * *"` runs the daily digest job. Each source also has its own interval in the database.
- **AI review**: Set `AI_BASE_URL`, `AI_MODEL`, and `AI_API_KEY` if the provider requires a key. The UI and prompts become useful only after these values are configured.
- **Telegram**: Set `PUSH_CHANNEL=telegram`, `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_CHAT_ID` to enable digest delivery.
- **Blocked sources**: Set `FLARESOLVERR_URL` to a reachable FlareSolverr instance, or `HTTP_PROXY` / `HTTPS_PROXY` for an egress proxy. The official Compose file documents FlareSolverr as an optional companion service; it is not deployed by this template.
- **Public multi-user mode**: Set `SITE_MODE=public` and configure the official Linux DO and/or GitHub OAuth variables. Admin rights remain bound to `ADMIN_TOKEN`; an OAuth login never grants administrator access.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -s -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/admin/overview
```

`GET /health` returns HTTP `200` with `{"ok":true,"version":"1.11.0",...}`. An unauthenticated `GET /api/admin/overview` returns HTTP `401` with a `needAuth` marker, and the same request with `Authorization: Bearer <ADMIN_TOKEN>` returns HTTP `200`. A `POST` to an unknown `/api/*` path returns HTTP `404`; unmatched `GET` paths return the SPA HTML shell with HTTP `200`.

Inspect Pod state and logs with commands such as:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

The log records startup migrations, scheduler ticks, source-level collection results, and HTTP access lines. A clean deployment shows the listening message, scheduler startup, `/health` probes, and no recurring `TypeError` or unhandled exception traces.

## Data Persistence and Backup

All durable state is stored in `/data/radar.db` inside the `1Gi` ReadWriteOnce PVC. The database contains sources, collected items, runs, digests, settings, invite codes, and generated internal tokens. StatefulSet replacement, Pod restart, or image upgrade with the same `app_name` reuses the claim, so existing data and the current `ADMIN_TOKEN` remain in effect. Deploying with a new application name creates a new PVC and an empty database.

Back up SQLite with a SQLite-aware method such as `.backup`, `VACUUM INTO`, or a volume snapshot taken while the database is quiescent. Before a major upgrade, stop the Pod or scale it to zero, snapshot the `1Gi` claim, then restore the snapshot and recreate the Pod. Keep the admin token and the exact image digest with the backup metadata. The `1Gi` claim is sized for a personal low-load deployment; monitor `/data` growth in Canvas when you enable many long-retention sources, large digests, or public multi-user mode, and expand the claim through its StorageClass before it fills.

## Scaling

This template keeps Freebie Radar at one replica through `spec.replicas: 1` and matching Launchpad minimum and maximum replica annotations. The application uses a single SQLite database on a ReadWriteOnce volume and runs an in-process source scheduler, so running multiple replicas would create competing SQLite writers and duplicate background collection. Use the single-replica topology for production reliability unless you explicitly redesign the database and scheduler.

Scale vertically through the StatefulSet resource card. The validated personal low-load profile is `cpu: 100m`, `memory: 12Mi` requests and `cpu: 1`, `memory: 128Mi` limits. Raise one dimension by one Sealos ladder step at a time, restart the rollout, and repeat management login, a source collection, feed search, `/health`, OOM checks, CFS throttling inspection, and a 60-second stability window. The image sets `NODE_OPTIONS="--max-old-space-size=192"`; if you enable AI review, large digests, or many sources on a public multi-user instance, move to `256Mi` or higher memory and revalidate. Expand the `1Gi` PVC through its StorageClass when the SQLite file and WAL grow.

## Troubleshooting

### Management area returns HTTP 401 or refuses the token

Confirm that the value entered in the browser exactly matches the `admin_token` supplied at deployment, including case and without shell quotes or surrounding whitespace. Check the public status endpoint:

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/auth/check
```

It should report `"protected":true`. A request to `/api/admin/overview` without a bearer token returns HTTP `401`; with `Authorization: Bearer <ADMIN_TOKEN>` it returns HTTP `200`. If the token was changed in the StatefulSet environment, restart the Pod so the Node process reloads configuration. The token is held only in the current browser tab, so open the management area again after switching tabs or browsers.

### A source stays in an error state or returns an HTML anti-bot response

Freebie Radar reports the upstream failure in the source row and log. During live validation, some sources outside the cluster network timed out (`curl exit 28`) and another external API returned an HTML anti-bot page, producing an `invalid JSON` error. This indicates upstream egress or anti-bot challenge behavior while the Pod remains healthy. Verify DNS and outbound HTTPS from the Pod, disable sources that cannot be reached, or provide `HTTP_PROXY` / `HTTPS_PROXY` or a reachable `FLARESOLVERR_URL`; then run **Fetch now** again. For Cloudflare-protected sources, the official Compose file describes the optional FlareSolverr companion.

### Pod is OOMKilled, restarts, or becomes unready during collection

Inspect Pod events and the final container state:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
```

The template uses `1` CPU and `128Mi` memory limits after validation, because `500m` showed excessive cold-start CFS throttling. If AI review, large RSS bodies, or a public multi-user workload increases memory use, raise the memory limit to `256Mi` or `512Mi` and the CPU limit to `2` when needed. Restart the StatefulSet and recheck `/health`, login, a collection, and the 60-second stability window. The image's V8 heap cap is 192Mi, so raising the container limit may be necessary when the process approaches that cap.

### PVC stays Pending or the application cannot write `/data/radar.db`

Confirm that the namespace has the `openebs-backup` StorageClass available and that the `vn-data` claim is bound. The container runs as UID/GID `1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`; if you override the security context, keep `/data` writable by UID `1000` or choose a compatible group. Check the PVC events and the `openebs` provisioner log in Canvas. Avoid deleting the PVC while troubleshooting, because it holds the SQLite database and invite settings.

### Data disappears after redeployment or the `1Gi` volume fills

Reusing the same application name keeps the existing PVC, while a new application name creates a fresh claim and empty SQLite database. If the volume is full, the database can fail writes or the Pod can become unready; check `kubectl -n <namespace> get pvc` and the `/data` usage in Canvas. Increase the claim through the StorageClass after backing up the database, or reduce source retention and disable noisy sources before resizing. Do not delete the claim unless you have a verified backup.

### Getting Help

Review the [Freebie Radar deployment guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/deploy.md), the [account guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/accounts.md), and the [security guide](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/docs/security.md). For source-specific failures or product bugs, open an issue in the [Freebie Radar GitHub repository](https://github.com/ZiChuanLan/freebie-radar/issues) and include the source ID, timestamp, log line, and whether a proxy or FlareSolverr is configured.

## License

Freebie Radar is released under the [MIT License](https://github.com/ZiChuanLan/freebie-radar/blob/v1.11.0/LICENSE). Review the upstream license and the licenses of any optional AI, Telegram, or FlareSolverr services you connect before redistribution or production use.
