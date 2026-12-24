# Deploy and Host Fredy on Sealos

Fredy is a self-hosted real estate search and notification service that watches property portals across Europe, deduplicates listings, and sends every new match to Slack, Telegram, email, Discord, ntfy, and other channels. This Sealos template runs Fredy 32.1.0 in a single-replica StatefulSet with SQLite and document storage on persistent volumes, public HTTPS, and server-sent events for live job status.

![Fredy website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/fredy/website-screenshot.webp)

## About Hosting Fredy

Fredy gives an individual or household one private workspace for monitoring apartments and houses across 37 built-in property portals in Germany, Austria, Switzerland, Spain, Italy, Portugal, France, Poland, and the Netherlands. Search jobs combine portal URLs with notification channels, deduplicate the same property across platforms, track price changes, and store every listing for filtering and review.

The template deploys the digest-pinned official Fredy container as one StatefulSet, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, and two 1Gi ReadWriteOnce volumes mounted at `/db` and `/conf`. Fredy runs as non-root UID/GID `1000:1000`, listens on HTTP port `9998`, and serves the web UI and API through Sealos Ingress on port `80` at `https://<app-host>.<Sealos domain>`. The bundled Clearcote Chromium handles portal scraping, including browser-only providers.

All application configuration, users, jobs, listings, notification channels, and uploaded documents live in SQLite at `/db/listings.db`. The `/conf` volume holds `/conf/config.json`, which Fredy creates on first boot with the database path. The template provisions no external database, Redis, message broker, or object storage bucket.

## Common Use Cases

- **Cross-portal apartment search**: monitor several European property portals from one dashboard and receive each matching property once.
- **Instant new-listing alerts**: route new listings to Console, Slack, Telegram, Discord, SMTP email, ntfy, Gotify, Pushover, Apprise, or other configured channels.
- **Personal relocation watchlist**: keep saved listings, notes, documents, price history, and area filters in one private workspace.
- **Financing and commute evaluation**: compare listing prices with local benchmarks, evaluate rent or purchase affordability, and add commute or travel-time filters.
- **Rental scam screening**: review Fredy's scam signals alongside listing details and save documents before a portal removes an advertisement.

## Dependencies for Fredy Hosting

This template provisions one StatefulSet with one application container, one ClusterIP Service, one root HTTP Ingress with TLS, one Sealos App entry, and two 1Gi ReadWriteOnce volume claims at `/db` and `/conf`. Fredy requires outbound HTTPS access to the property portals being monitored and to `nominatim.openstreetmap.org` for address geocoding used by maps and travel-time features. No external database, cache, object storage bucket, or SMTP provider is required for deployment and first login.

The root Ingress routes `/` and `/api` to the application Service on port `80`, permits request bodies up to `32m`, sets 64k header and proxy buffers, disables proxy buffering, uses HTTP/1.1 upstream proxying, configures 300-second read and send timeouts, and caches common static assets for 30 days. Disabled proxy buffering and long timeouts keep `/api/jobs/events` server-sent events connected while search jobs update the UI.

### Deployment Dependencies

- [Fredy website](https://fredy.living/) - Official product website, feature overview, and installation highlights
- [Fredy demo](https://demo.fredy.living/) - Public demonstration instance
- [Fredy GitHub repository](https://github.com/orangecoding/fredy) - Source code, releases, issue tracker, and documentation
- [Fredy quick start](https://github.com/orangecoding/fredy/blob/32.1.0/README.md#-quick-start) - Official Docker, Node.js, Unraid, passkey, and password-reset guidance
- [Official Docker Compose file](https://github.com/orangecoding/fredy/blob/32.1.0/docker-compose.yml) - Runtime volumes, port, healthcheck, and the official 1G memory guidance for Chromium
- [Official Dockerfile](https://github.com/orangecoding/fredy/blob/32.1.0/Dockerfile) - Upstream image build, non-root user, bundled Chromium, and exposed port
- [Providers and scraping guide](https://github.com/orangecoding/fredy/blob/32.1.0/doc/providers.md) - The 37 built-in portals, provider-specific behavior, and residential proxy guidance
- [Travel time guide](https://github.com/orangecoding/fredy/blob/32.1.0/doc/travel-time.md) - Address setup, travel modes, geocoding, and transit features
- [Fredy GitHub issues](https://github.com/orangecoding/fredy/issues) - Upstream bug reports and community support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, networking, persistent storage, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **Fredy StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, uses `fsGroup: 1000` with `OnRootMismatch`, enables `RuntimeDefault` seccomp, and mounts the `vn-db` and `vn-conf` claims at `/db` and `/conf`.
- **Application container (`${{ defaults.app_name }}`)**: runs the digest-pinned Fredy 32.1.0 image as non-root UID/GID `1000:1000`, listens on `9998/tcp`, serves the SPA and API, runs scheduled and manual jobs, launches bundled Chromium for portal scraping, and exposes `/api/jobs/events` for server-sent job updates. It uses `GET /` for startup, readiness, and liveness checks.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` and forwarding to the container's `http` port (`9998/tcp`).
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the application Service, permits request bodies up to `32m`, sets 64k client and proxy buffers, disables proxy buffering, uses HTTP/1.1 upstream proxying, configures 300-second read and send timeouts, and caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent volume `vn-db`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/db`. It stores `/db/listings.db`, including users, settings, jobs, listings, listing documents, notification channels, and cached geocoding data.
- **Persistent volume `vn-conf`**: one 1Gi ReadWriteOnce PVC on `openebs-backup` mounted at `/conf`. It stores `/conf/config.json`, which Fredy creates on first start and uses for the SQLite path.

**Configuration:**

- **Image**: `ghcr.io/orangecoding/fredy:32.1.0@sha256:1ebc905efcc4168e4cd34f79b26de3b9d0e7b162cc7e4e8821c80f05396c642e`, pinned to Fredy v32.1.0.
- **Generated defaults**: `app_name` and `app_host` use the `fredy-<random>` pattern and can be changed during deployment.
- **Template inputs**: none. Portal providers, notification channels, credentials, users, and application settings are configured inside the web UI after deployment.
- **Public and internal URLs**: the public entry is `https://<app_host>.<Sealos domain>`, generated from `app_host` and the Sealos domain and written to the App entry. The container listens on `0.0.0.0:9998`; the Service exposes port `80` internally, and the root Ingress terminates TLS and forwards all HTTP and SSE traffic.
- **Runtime settings**: `TZ=Asia/Shanghai`, `HOME=/home/node`, `NODE_ENV=production`, and `IS_DOCKER=true`.
- **Persistence and first-boot behavior**: Fredy runs SQLite migrations on a fresh `/db` volume, creates `/conf/config.json` when absent, seeds the administrator account, and starts the job scheduler. In live validation, a fresh boot completed 64 migrations, prepared the bundled Clearcote Chromium binary, logged the default-password warning, and reported `Started Fredy successfully`. Uploaded documents are stored in the SQLite database, so `/db` contains both listing data and attachments.
- **Health probes**: startup, readiness, and liveness probes call `GET /` on port `9998`. Startup checks every 5 seconds with 60 failures allowed, readiness every 10 seconds with 6 failures allowed, and liveness every 30 seconds with 3 failures allowed.
- **Security context**: the Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, disabled privilege escalation, and all Linux capabilities dropped.
- **Authentication behavior**: the first boot creates an administrator named `admin` with the initial password `admin`, and logs an explicit warning until the password is changed. After the password is changed, later starts use the stored credentials. Password-reset codes are written only to container logs.
- **Live events and reverse proxy behavior**: the frontend subscribes to `/api/jobs/events`. The Ingress disables proxy buffering, uses HTTP/1.1, and allows 300-second read and send timeouts. Live validation confirmed an authenticated SSE response with HTTP `200`, `text/event-stream`, `: connected`, and `event: hello`.
- **Provider and network behavior**: Fredy includes 37 property portal providers and uses bundled Clearcote Chromium for sites that require a browser. Live validation created an `InBerlinWohnen` provider using `https://inberlinwohnen.de/wohnungsfinder/` and ran a real crawl. Outbound HTTPS access to portals and `nominatim.openstreetmap.org` is required for listings, pacing, map pins, and travel-time calculations.
- **Notification adapters**: the UI supports Console, Apprise, Browser Notifications, Discord webhooks, Gotify, generic HTTP, MailJet, Mattermost, ntfy, Pushover, Resend, RSS, SendGrid, Slack, Slack webhooks, SMTP, SQLite, and Telegram. Live validation created a Console notification channel and a job that binds the channel to the provider.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fredy application container | 800m | 8 | 102Mi | 1024Mi | 1Gi ReadWriteOnce at `/db` and 1Gi ReadWriteOnce at `/conf` |

Live Sealos validation on 2026-12-16 exercised a real `InBerlinWohnen` crawl with Chromium. The initial `500m / 256Mi` and `500m / 512Mi` profiles were OOM-killed during crawling with restarts. `1 / 1024Mi` passed login and crawling without OOM but spent the CPU budget and recorded `1087/1314` (`82.7%`) CFS throttled periods. `2 / 1024Mi` recorded `521/1223` (`42.6%`) throttled periods, and `4 / 1024Mi` with requests `400m / 102Mi` recorded `200/1487` (`13.45%`) throttled periods. The final `8 / 1024Mi` profile with requests `800m / 102Mi` passed cold start, login, the real portal crawl, SSE updates, and a 90-second stability window. It recorded `2/1691` (`0.12%`) cumulative CFS throttled periods, CPU usage peaking at `1.802` cores (`22.5%` of the limit), memory peaking at `562Mi`, and zero restarts and zero OOM kills. The upstream Compose file likewise recommends a 1G memory limit to contain Chromium memory use.

## Why Deploy Fredy on Sealos?

- **One-click real estate watcher**: deploy the StatefulSet, Service, TLS Ingress, App entry, and both persistent volumes from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate prepared for the SPA, API, and long-lived SSE job updates.
- **Persistent self-hosted state**: keep SQLite, users, jobs, listings, notification settings, and uploaded documents on Kubernetes persistent volumes across Pod replacement.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, Service, Ingress, and PVCs in Sealos Canvas.
- **Pay-as-you-go resources**: adjust CPU, memory, and persistent storage through resource cards as provider count and listing volume grow.
- **Security-focused defaults**: use a digest-pinned image, non-root runtime, dropped capabilities, disabled privilege escalation, seccomp, masked ServiceAccount tokens, and managed TLS.
- **Bundled browser scraping**: rely on the image's Clearcote Chromium build and all required fonts and libraries without maintaining a separate scraping service.
- **Canvas and AI dialog**: review container health, logs, resource usage, and storage consumption from the Sealos workspace.

## Deployment Guide

1. Open the [Fredy template](https://sealos.io/products/app-store/fredy) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or supply valid alternatives. The template requires no additional inputs, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVCs, Service, Ingress, and container logs.
4. Wait for the Pod to report `1/1 Running`, both PVCs to report `Bound`, and restarts to remain at zero. Open `https://<app-host>.<Sealos domain>` and confirm the Fredy login page loads.
5. Sign in with username `admin` and password `admin`, then immediately change the password under **Administration → Users → admin**.
6. Open **User Settings → Notification channels**, create a channel such as Console or Slack, and test its configuration.
7. Open **Jobs → New Job**, add a provider URL sorted by date, bind one or more notification channels, save the job, and click **Run**. Confirm the job shows `Running`, updates arrive over `/api/jobs/events`, and logs report its progress.
8. Review container logs, resource cards, and PVC usage in Canvas before relying on the deployment for production searches.

## Login and First Access

The public entry is `https://<app-host>.<Sealos domain>`. Fredy seeds a built-in administrator named `admin` with the default password `admin` on a fresh database and logs a prominent warning until the password changes. Live validation signed in with these credentials, closed the onboarding tour, created a Console notification channel, configured `InBerlinWohnen`, created a job, and ran it.

First-login steps:

1. Open `https://<app-host>.<Sealos domain>` and wait for the sign-in form.
2. Enter username `admin` and password `admin`, then submit the form.
3. Dismiss the onboarding tour if shown.
4. Open **Administration → Users**, select the `admin` account, and set a strong new password immediately.
5. Confirm the new password by signing out and signing in again.
6. Create notification channels under **User Settings → Notification channels** before building jobs.

Fredy applies failed-login rate limits of 10 attempts per source IP and 5 attempts per account within a 15-minute window. A successful login clears the counters.

To reset a forgotten password or lost passkey, open **Forgot password/passkey?** on the login screen. Fredy writes a one-time code to its logs; retrieve it from the Pod:

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
```

Enter the username, one-time code, and new password in the form. The code is valid for 3 minutes, works once, and becomes invalid after five wrong attempts; another code can be requested after 3 minutes. A reset ends existing sessions and removes the account's passkey so password sign-in becomes available again. Anyone with log access can reset accounts, so protect Pod logs with the same care as the database.

Passkeys can be added under **User Settings → Sign-in**. They require an HTTPS hostname, which Sealos Ingress provides, and are bound to the exact browser origin used to create them. An administrator can also remove a lost passkey under **Administration → Users**.

## Using Fredy

- **Configure notification channels**: open **User Settings → Notification channels** and choose an adapter. Console writes notifications to Pod logs, which is useful for validation; SMTP, Slack, Telegram, Discord, ntfy, Gotify, Pushover, Apprise, Mattermost, SendGrid, MailJet, Resend, generic HTTP, webhooks, Browser Notifications, RSS, and SQLite adapters are also available.
- **Create a search job**: open **Jobs → New Job**, select a provider, paste a search URL sorted by date, choose channels, and save. Live validation used `InBerlinWohnen` with `https://inberlinwohnen.de/wohnungsfinder/`.
- **Run and observe a job**: click **Run** on the job card. Fredy launches Clearcote Chromium for browser providers, updates progress through `/api/jobs/events`, and stores results in `/db/listings.db`. Live validation confirmed the job entered `Running` and the SSE endpoint returned `: connected` and `event: hello`.
- **Review listings and details**: use **Listings**, **Map**, **Financing**, and **Overview** to filter imported properties, inspect price and market comparisons, review scam detection signals, and attach documents. Documents remain inside the SQLite database and are included in database backups.
- **Travel-time features**: configure home addresses and travel modes under **Administration → Travel time** or job settings. Map pins and travel-time calculations depend on successful geocoding through `nominatim.openstreetmap.org`.
- **Health and API checks**: `GET /` returns the SPA with HTTP `200`. Anonymous requests to `/api/login/user` return `{}` and unauthenticated access to `/api/jobs` returns HTTP `401`. Live validation confirmed a missing API route returns HTTP `404` without server failure.
- **Backups and restore**: use **Administration → Backup & restore** for in-app backup controls, and include both `/db` and `/conf` in cluster-level backups. `/db` contains all jobs, listings, settings, users, and uploaded documents; `/conf` contains the small configuration file.

## Scaling

Keep the Fredy StatefulSet at one replica. The application uses a single SQLite database at `/db/listings.db` and two ReadWriteOnce volumes (`/db` and `/conf`), so multiple replicas cannot safely share the persistent state. Launchpad's minimum and maximum replica annotations are fixed to `1` to match this topology.

Use the container resource card for vertical scaling and keep values on the Sealos resource ladder. The verified profile is requests `800m / 102Mi` and limits `8 / 1024Mi`. During a real Chromium crawl, `256Mi` and `512Mi` memory limits OOM-killed the container, `1` CPU and `2` CPUs produced high CFS throttling, and `4` CPU still recorded `13.45%` throttling. The final `8` CPU profile with `1024Mi` memory completed the crawl at `0.12%` cumulative throttling with zero restarts. After changing resources, retest a real portal crawl for at least 60 seconds and inspect `kubectl top`, `/sys/fs/cgroup/cpu.stat`, OOM events, and restart count.

As listings, images, and uploaded documents grow, expand the 1Gi `vn-db` claim; the `vn-conf` claim holds only `/conf/config.json` and fits comfortably in 1Gi. The storage class must support volume expansion, or you can create a larger replacement claim. Back up `/db` before resizing or upgrading. For larger multi-user deployments, keep SQLite on one replica and increase CPU, memory, and storage vertically.

## Troubleshooting

### Job runs are OOMKilled or the Pod restarts during crawling

Fredy launches bundled Clearcote Chromium for browser-based providers, and a full portal crawl is substantially heavier than idle operation. The upstream Compose file therefore sets a 1G memory limit. On lower profiles, live validation observed OOM kills at `256Mi` and `512Mi` and heavy CFS throttling at `1`, `2`, and `4` CPUs. Inspect resource use, termination reason, previous logs, and CFS counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl logs -n <namespace> <app-pod> --previous --tail=200
kubectl exec -n <namespace> <app-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

Restore the verified requests `800m / 102Mi` and limits `8 / 1024Mi`. Allow the request to finish at `1.802` cores peak CPU and `562Mi` peak memory, or narrow the portal search to reduce the number of pages scanned.

### The default `admin` account still uses `admin`, or the password is lost

The first boot logs a warning while the default password remains active. Sign in as `admin` with `admin`, then open **Administration → Users → admin** and set a strong password. The package does not expose a deployment input for the administrator password because Fredy performs optional first-run reconciliation inside the application.

For a forgotten password or lost passkey, use **Forgot password/passkey?** on the login page and read the one-time code with:

```bash
kubectl logs -n <namespace> <app-pod> --tail=200
```

The reset code expires after 3 minutes, works once, and locks after five wrong attempts. Reset ends existing sessions and removes the passkey. Treat Pod logs as sensitive credentials because any user who can read them can request and read a reset code.

### Live job status stops updating or the UI reconnects repeatedly

The browser receives job status over `/api/jobs/events` server-sent events. Confirm the Pod is Ready, the Ingress exists, and the public endpoint streams events with proxy buffering disabled:

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> --tail=200
curl -i -N --max-time 5 'https://<app-host>.<Sealos domain>/api/jobs/events'
```

Unauthenticated requests return HTTP `401`; an authenticated browser session receives HTTP `200`, `text/event-stream`, `: connected`, and `event: hello`. If a custom proxy is placed in front of Fredy, keep response buffering off and preserve HTTP/1.1 with long read and send timeouts. The template's Ingress already provides `proxy-buffering: off`, 300-second timeouts, and static asset caching.

### Geocoding timeouts leave listings without map pins or travel times

Fredy geocodes listing addresses through `https://nominatim.openstreetmap.org`. In live validation the crawler imported and processed listings, while outbound requests to Nominatim timed out with `ETIMEDOUT`, leaving geocoding errors in logs and deferring map coordinates. Listing data and jobs still worked. Confirm cluster egress to both the portal hosts and `nominatim.openstreetmap.org`:

```bash
kubectl logs -n <namespace> <app-pod> --tail=200 | grep -i geocod
kubectl exec -n <namespace> <app-pod> -- curl -I --max-time 10 https://nominatim.openstreetmap.org/
```

After egress is available, use the geocoding action in the UI or wait for the built-in six-hourly sweep to retry addresses that lack coordinates. Header or User-Agent rewriting that masks Fredy's upstream User-Agent can cause Nominatim refusals, so preserve the application's outbound HTTP headers.

### Pod stays Pending or startup logs report `/db` or `/conf` is unwritable

The entrypoint checks `/db` and `/conf` for write access when started as a non-root user and exits with an explicit list of unwritable paths. Inspect PVC binding, Pod events, and startup logs:

```bash
kubectl get pod,pvc,statefulset -n <namespace> | grep <app-name>
kubectl describe pvc vn-db-<app-name>-0 -n <namespace>
kubectl describe pvc vn-conf-<app-name>-0 -n <namespace>
kubectl logs -n <namespace> <app-pod> --tail=200
```

Pending pods typically point to storage quota or volume provisioning delays. For write errors, keep the template's non-root UID/GID `1000:1000`, `fsGroup: 1000`, and `OnRootMismatch` policy, and ensure both claims are Bound. Replacing a Pod preserves the data on the volumes.

### Getting help

- [Fredy quick start](https://github.com/orangecoding/fredy/blob/32.1.0/README.md#-quick-start)
- [Providers and scraping guide](https://github.com/orangecoding/fredy/blob/32.1.0/doc/providers.md)
- [Fredy GitHub repository](https://github.com/orangecoding/fredy)
- [Fredy GitHub issues](https://github.com/orangecoding/fredy/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Fredy is licensed under [Apache License 2.0 with the Commons Clause and Attribution/Naming Clause](https://github.com/orangecoding/fredy/blob/32.1.0/LICENSE). The Commons Clause restricts selling the software or paid hosted/managed services derived from it, while internal business and non-commercial use remain available. Derivative distributions must retain clear Fredy attribution and may not present the project under a different name or branding without written permission. Review the full upstream license before redistribution or commercial hosting.
