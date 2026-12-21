# Deploy and Host Harken on Sealos

Harken is a self-hosted social listening dashboard that tracks keywords and brands across public sources, scores sentiment locally, clusters recurring themes, and stores every mention in SQLite. This Sealos template runs the digest-pinned `0.1.0` image as a hardened single-replica StatefulSet, protects the public HTTPS dashboard with HTTP Basic authentication, and persists the database on a `1Gi` ReadWriteOnce volume.

![Harken GitHub repository](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/harken/website-screenshot.webp)

## About Hosting Harken

Harken provides a local-first alternative to hosted brand-monitoring services. It normalizes results from multiple social and developer sources into one mention schema, de-duplicates them by content hash, scores sentiment with a transparent local lexicon analyzer, and groups shared terms into themes without requiring an API key, model download, or external AI service. The dashboard creates projects across related keywords, runs incremental scans or three-page backfills, filters mentions by sentiment and source, and exposes `/health` plus Prometheus-format `/metrics`.

Upstream does not publish a standalone website; the project documentation lives in the GitHub repository, so `spec.url` points to `https://github.com/VladUZH/harken`. The template image is built from the official `Dockerfile` at commit `d0710a427dbbe712594ef3a6c25112e1d14cc027` and pinned as `ghcr.io/yangchuansheng/harken:0.1.0@sha256:5d86bdba33feddeb2bd489523198b8e1e4ef913681f36a67d02ad605a74597c1`. One StatefulSet runs Harken as non-root UID/GID `65532`, one ClusterIP Service forwards port `80` to container port `8042`, one TLS Ingress publishes `/`, one App entry links to the generated HTTPS address, and one `volumeClaimTemplates` volume stores `/data/harken.db`.

Live validation on 2026-12-22 used Sealos in `ns-pt2kqczm` with a fresh final-template deployment. The public `/health` endpoint returned `200` with `{"status":"ok","database":"ok"}`; unauthenticated requests to `/`, `/metrics`, and missing static paths returned `401` with a Basic-authentication challenge; authenticated requests to `/`, `/api/summary`, `/api/mentions`, `/metrics`, and `/static/app.js` returned `200`; and an authenticated request for a nonexistent asset returned `404`. In the browser workflow, creating the `Sealos QA Harken` project, scanning `kubernetes` against Hacker News returned 49 mentions, scanning `sealos` added 22 mentions, and sentiment filters returned `positive` 27, `negative` 7, and `all` 49 for the tested view. Replacing the Pod preserved all 71 mentions in SQLite.

The tested namespace could not reach the Bluesky API: the adapter logged `[Errno 101] Network is unreachable`, retried twice, and allowed the Hacker News scan to complete. This demonstrates the upstream isolation behavior in which one failed source does not cancel other sources. Hacker News results, project creation, sentiment filtering, metrics, logs, credentials, and Pod-replacement persistence all worked in that network environment. Allow outbound HTTPS to Bluesky when complete cross-source coverage is required.

## Common Use Cases

- **Brand and product monitoring**: Track a company, release, or product name across public discussions and review what people praise, question, or criticize.
- **Open-source maintainer feedback**: Follow a repository or project keyword, surface recurring documentation or compatibility themes, and identify negative mentions that need a response.
- **Competitor and launch research**: Group several related keywords into a project and compare mention volume, source mix, and net sentiment during a launch window.
- **Issue and bug-report discovery**: Use incremental scans and backfills to catch public bug reports, migration problems, and unanswered support questions.
- **Local research and reporting**: Keep the full SQLite dataset on infrastructure you control, export mentions for offline analysis, and query Prometheus metrics from your own monitoring stack.

## Dependencies for Harken Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica StatefulSet, one ClusterIP Service, one TLS Ingress, one App entry, and one `1Gi` ReadWriteOnce PVC. The validated profile requests `200m` CPU and `12Mi` memory, with limits of `2` CPU and `128Mi` memory.
- The namespace's default `openebs-backup` StorageClass, or a compatible replacement configured in the template. The StatefulSet volume claim is named `vn-data` and appears as `vn-data-<app-name>-0`.
- Two required deployment inputs: `harken_auth_username` and `harken_auth_password`. Use a unique long password because Basic authentication protects every route except `/health`. No default credential exists, and the template creates no separate Secret resource.
- Outbound HTTPS egress to `hn.algolia.com` for Hacker News and public Bluesky AppView endpoints for Bluesky. If Bluesky egress is blocked, Harken retries that source and continues with Hacker News; other configured sources also run independently.
- Optional outbound access for additional upstream integrations such as Reddit, Mastodon, RSS, Stack Overflow, X, YouTube, webhook alerts, SMTP email, Anthropic, OpenAI, or Ollama. This template leaves those optional integrations unconfigured.
- A modern browser for the dashboard and native HTTP Basic authentication prompt, or `curl` for health, API, and metrics checks.
- Optional Prometheus or a compatible metrics scraper when `/metrics` should feed a cluster monitoring stack. Metrics require the same Basic credentials.

### Deployment Dependencies

- [Harken GitHub repository](https://github.com/VladUZH/harken) — Official source code, documentation, releases, issues, and license.
- [Harken README](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/README.md) — Product overview, source configuration, CLI, authentication modes, alerts, exports, and backup commands.
- [Official Dockerfile](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/Dockerfile) — Python 3.13 slim build, `/data` layout, non-root user, health check, and port `8042`.
- [Official Docker Compose file](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/compose.yml) — Single-service reference with a named `/data` volume and loopback-only port binding.
- [Environment variable examples](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/.env.example) — Source credentials, alert thresholds, SMTP, authentication, logging, and optional LLM settings.
- [Python project metadata](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/pyproject.toml) — Runtime dependencies, Python requirement, entry point, and project version.
- [MIT license](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/LICENSE) — Upstream license for Harken.
- [Harken GitHub issues](https://github.com/VladUZH/harken/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/harken`)**: Declares the Harken title, `https://github.com/VladUZH/harken` project URL and repository, author `VladUZH`, bilingual descriptions and README links, PNG icon, website screenshot, `monitor` category, generated `app_name` and `app_host`, and the two required Basic-authentication inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and a 30-second termination grace period.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Harken image from the official Dockerfile, executes `harken serve --host 0.0.0.0 --port 8042`, listens on named port `http` (`8042`), and serves the FastAPI dashboard, JSON API, `/health`, and `/metrics`.
- **Persistent volume claim template (`vn-data`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, mounts at `/data`, and becomes `vn-data-<app-name>-0`. SQLite stores every query, project, mention, source cursor, alert state, and operational counter in `/data/harken.db`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`8042`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, 300-second proxy read/send timeouts, 64k proxy buffers, and 30-day caching for JavaScript, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Harken` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: One StatefulSet, one application container, one `volumeClaimTemplates` entry, one PVC, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no ConfigMap, Secret, Job, CronJob, sidecar, database cluster, cache, ObjectStorageBucket, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/harken:0.1.0@sha256:5d86bdba33feddeb2bd489523198b8e1e4ef913681f36a67d02ad605a74597c1`, with `imagePullPolicy: IfNotPresent`. The digest is built from the official Dockerfile at `VladUZH/harken` commit `d0710a427dbbe712594ef3a6c25112e1d14cc027` (`0.1.0`) and uses Python 3.13 slim.
- **Generated names**: `app_name` and `app_host` both default to `harken-${{ random(8) }}`. The StatefulSet, Service, Ingress, App, and PVC prefix all track `${{ defaults.app_name }}`; the public host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Deployment inputs**: `harken_auth_username` and `harken_auth_password` are required strings with no defaults. They populate `HARKEN_AUTH_USERNAME` and `HARKEN_AUTH_PASSWORD` and are used by the HTTP Basic middleware on every route except `/health`. Treat these values as administrator credentials and restrict namespace read access.
- **Authentication behavior**: `HARKEN_AUTH_MODE=basic` makes the template a single-credential remote deployment. Unauthenticated requests return HTTP `401` with `WWW-Authenticate: Basic realm="Harken", charset="UTF-8"`. The template does not enable upstream multi-user account mode or a login page, and no signup or default user is created. Basic credentials travel only inside TLS from the browser to the Sealos Ingress.
- **Storage settings**: `HARKEN_DB=/data/harken.db`, `HOME=/data`, and `TMPDIR=/data` keep all mutable state inside the PVC. The container root filesystem is read-only, and the Pod runs as non-root UID/GID `65532:65532` with `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch`. Startup, readiness, and liveness probes call `GET /health` on named port `http`; `/health` opens SQLite and performs a read/write check.
- **Enabled sources**: `HARKEN_SOURCES=hackernews,bluesky` selects both zero-credential sources. Hacker News uses the public Algolia API, and Bluesky uses the public AT Protocol AppView search. The application default limit of `50` items per source per scan is left in place, with two retries and `1.0`-second initial exponential backoff (`HARKEN_RETRIES` and `HARKEN_RETRY_BACKOFF` defaults).
- **Sentiment and themes**: The template leaves `HARKEN_SENTIMENT_ANALYZER=lexicon` and `HARKEN_LLM_PROVIDER=none` at their defaults. Sentiment scoring and TF-based theme clustering run locally with no API key or model download. The README documents the optional upstream LLM and keyed-source integrations, while this template does not configure them.
- **Logging and timezone**: `HARKEN_LOG_FORMAT=console`, `HARKEN_LOG_LEVEL=INFO`, `TZ=Asia/Shanghai`, `PYTHONUNBUFFERED=1`, and `PYTHONDONTWRITEBYTECODE=1`. Application events and source retry warnings stream to Pod stdout; the template configures no persistence for container logs.
- **Public routes and probes**: The root TLS Ingress forwards all paths to Service port `80`. Verified status codes include `GET /health` → `200`, unauthenticated `GET /` → `401`, authenticated `GET /` → `200`, authenticated `GET /api/summary` → `200`, authenticated `GET /api/mentions` → `200`, authenticated `GET /metrics` → `200`, authenticated `GET /static/app.js` → `200`, and an authenticated missing static path → `404`. Startup checks every 2 seconds with a 2-second timeout and failure threshold 30; readiness checks every 10 seconds with a 3-second timeout and threshold 3; liveness checks every 30 seconds with a 3-second timeout and threshold 3.
- **Ingress behavior**: HTTP redirects to HTTPS. The Ingress allows request bodies up to `32m`, applies a 300-second proxy read/send timeout, sets 64k header and proxy buffers with one 64k client body buffer, and caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses for 30 days. Harken adds `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`; authenticated responses also set `Cache-Control: no-store`.
- **Persistence and first boot**: An empty PVC starts with an empty SQLite database; the first scan creates the schema and populates mentions. There is no bundled demo dataset in this deployment. Restarting or replacing the Pod retains projects, keywords, mentions, and source cursors; credentials continue to come from the StatefulSet environment.
- **Security context**: The Pod sets `runAsNonRoot: true`, UID/GID `65532`, `fsGroup: 65532`, `RuntimeDefault` seccomp, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, and drops all Linux capabilities. The single writable mount is `/data`.
- **Optional upstream features**: Harken also supports Reddit, Mastodon, Stack Overflow, RSS, X, YouTube, webhook and SMTP alerts, threshold alerts, multi-user RBAC accounts, JSON/CSV exports, and online SQLite backup. This template intentionally limits the runtime environment to Hacker News, Bluesky, local lexicon analysis, and Basic authentication.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Harken StatefulSet (`${{ defaults.app_name }}`) | 200m | 2 | 12Mi | 128Mi | `1Gi` ReadWriteOnce at `/data` (`vn-data-<app-name>-0`) for `/data/harken.db` |

Live tuning on 2026-12-22 used fresh Pod rollouts, two rounds of representative dashboard and API actions, and container cgroup sampling. The `500m` CPU tier peaked at `0.5222` cores (`104.45%`) with `42/317` sampled throttled CFS periods (`13.25%`) and `57/333` cumulative periods (`17.12%`), so it failed both headroom and throttling limits. The `1` CPU tier peaked at `0.9070` cores (`90.70%`), above the `70%` headroom ceiling. The final `2` CPU / `128Mi` profile with `200m` / `12Mi` requests completed a fresh cold start in `3.11` seconds, served HTTP `200` at `3.22` seconds, peaked at `0.7750` cores (`38.75%`), stayed at or below `0.0462` cores (`2.31%`) after Ready, recorded `0/319` sampled and `0/337` cumulative throttled CFS periods, used `57.97Mi` peak memory, and passed all 16 actions across `64.64` seconds with zero OOM kills, zero restarts, and zero readiness flaps. The `12Mi` memory request follows the Sealos ladder for the `128Mi` minimum tier.

## Why Deploy Harken on Sealos?

- **One-click protected dashboard**: Create the StatefulSet, PVC, Service, TLS Ingress, and App card from one template with required Basic credentials and generated HTTPS naming.
- **Persistent local data**: Keep projects, mentions, source cursors, and metrics in SQLite on a dedicated PVC that survives Pod replacement.
- **Public HTTPS with authentication**: Terminate TLS at the Sealos Ingress and challenge every application route except `/health` with HTTP Basic authentication.
- **Zero-key analysis**: Run Hacker News and Bluesky collection, lexicon sentiment scoring, and theme clustering without a model download or third-party AI account.
- **Kubernetes operations**: Inspect the StatefulSet, Pod, PVC, Ingress, logs, events, and resource usage through Canvas, `kubectl`, and the Sealos AI dialog.
- **Metrics-ready**: Scrape Prometheus-format mention, query, alert, source scan, retry, error, page, and latency counters from `/metrics` with the same Basic credentials.
- **Pay-as-you-go control**: Adjust CPU and memory from validated resource cards as mention volume and scan frequency grow.
- **Open-source control**: Run the MIT-licensed application on infrastructure you own and extend the StatefulSet environment for additional upstream sources, alerts, or LLM providers when needed.

## Deployment Guide

1. Open the [Harken template](https://sealos.io/products/app-store/harken) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. Enter a username and a long unique password for `harken_auth_username` and `harken_auth_password`. Pulling the pinned image, formatting the `1Gi` volume, and passing the startup probe typically completes in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, the PVC `vn-data-<app-name>-0` is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect the deployed resources and public endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

The startup log shows `HTTP Basic authentication is enabled` and `Harken dashboard → http://0.0.0.0:8042`. Confirm the public health endpoint and authentication gate:

```bash
curl -sS "$BASE/health"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/"
```

The expected responses are `{"status":"ok","database":"ok"}` with HTTP `200`, followed by HTTP `401` for the unauthenticated dashboard.
5. Open the App card or `$BASE/` in a browser. Because this template uses HTTP Basic authentication, the browser shows a native authentication dialog. This template does not render an in-app login form. Enter the `harken_auth_username` and `harken_auth_password` values selected during deployment.
6. After authentication, the dashboard opens on **Nothing tracked yet**. In the project panel, create a project such as `Sealos QA Harken`. In the scan panel, enter a keyword such as `sealos`, keep **Hacker News** and **Bluesky** selected, and click **scan latest**. Use **backfill 3 pages** when older history is needed.
7. Wait for the scan status to finish. Hacker News mentions appear in the dashboard with source badges, author, score, relative time, sentiment tags, theme tags, and source links. Use the **all**, **positive**, **neutral**, and **negative** chips or source chips to filter the feed.
8. Verify metrics and API access with the same credentials:

```bash
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" "$BASE/metrics" | head -40
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" "$BASE/api/summary" | head -c 400
printf '\n'
curl -sS -u "$HARKEN_USER:$HARKEN_PASS" -o /dev/null -w '%{http_code}\n' \
  "$BASE/static/unique-missing-harken-asset.css"
```

The metrics endpoint returns Prometheus text, the summary endpoint returns JSON, and the missing-asset check returns HTTP `404` while remaining authenticated.
9. Verify persistence by replacing the Pod and checking that the project and mentions remain:

```bash
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

After the replacement Pod becomes Ready, reload the dashboard and confirm the same project, keyword, and mention count remain in `/data/harken.db` on the bound PVC.
10. When finished, delete the Sealos Instance and then explicitly delete any retained PVC:

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

The StatefulSet, Pod, Service, Ingress, and App entry are removed with the Instance. The volume claim requires explicit deletion when the stored SQLite data is no longer needed.

## Accessing Harken and First Login

The public entry is `https://<app-host>.<Sealos domain>/`. Harken requires HTTP Basic authentication on every route except `/health`. The username and password come directly from the two required deployment inputs, `harken_auth_username` and `harken_auth_password`. The template creates no default account, signup page, or generated password.

1. Open the App card or public URL over HTTPS. The browser prompts for a username and password before rendering the dashboard.
2. Enter the exact username and password supplied at deployment time. An authenticated request receives HTTP `200`; wrong or missing credentials receive HTTP `401` with a `Basic realm="Harken"` challenge.
3. Create a project in the **projects** panel, then enter a keyword and choose the enabled source checkboxes. Click **scan latest** for incremental catch-up or **backfill 3 pages** to walk older pages into the same SQLite database.
4. Review the hero metrics for total mentions, net sentiment, positive/neutral/negative segments, source counts, active days, and volume history. Inspect theme bars under **what people keep raising**.
5. Use sentiment and source chips above the **mentions** feed to narrow results, then open **view source ↗** on a mention to inspect the original post.
6. For scripted checks, pass the same credentials with `curl -u`; for monitoring, scrape `/metrics` with Basic authentication and parse the `harken_*` series.

Harken provides no in-app password-recovery flow in Basic mode. To rotate credentials, redeploy the template with new inputs or update `HARKEN_AUTH_USERNAME` and `HARKEN_AUTH_PASSWORD` on the StatefulSet, then roll the Pod and verify the new credentials. Restricting access to the StatefulSet object and Pod environment is important because the substituted credentials are stored there.

Live validation confirmed Basic authentication, the browser dashboard, project creation, keyword scanning, sentiment filters, API pages, metrics, and persistence after Pod replacement. In the tested namespace, Bluesky returned `[Errno 101] Network is unreachable`; Harken retried twice, logged the warning, and continued with Hacker News. If no Bluesky mentions appear, check Pod logs for outbound network restrictions at `api.bsky.app` and related Bluesky endpoints before changing the template.

## Data, Backup, and Recovery

Harken stores all mutable state in `/data/harken.db` on PVC `vn-data-<app-name>-0`. The database contains tracked keywords, projects, normalized mentions, duplicate-prevention hashes, per-source cursors, alert-delivery state, and persisted operational counters. Container logs are disposable and remain available only according to the cluster log stack.

The upstream CLI provides online SQLite backup and portable exports. Run commands inside the running Pod while `/data` is mounted:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -c \
  'harken backup /data/harken-backup-$(date +%Y%m%d%H%M%S).db'
kubectl -n <namespace> exec statefulset/<app-name> -- \
  harken export --format csv --output /data/all-mentions.csv
```

For a file-level copy, scale the StatefulSet to zero or pause application writes first, copy the verified SQLite file from the volume, then restore it to `/data/harken.db` in a replacement Pod with matching ownership. The Pod runs as UID/GID `65532`, so keep `/data` writable for that identity. Never restore over a live database while Harken is serving requests.

Deleting the Instance removes the StatefulSet and Pod, while the generated PVC is retained until you delete it. Treat PVC deletion as permanent data loss. Before an image upgrade, take an online backup; after rollout, confirm `/health` reports `database: ok`, check Pod logs for migration errors, and verify the existing projects and mention counts remain visible.

## Scaling

This template runs exactly one StatefulSet replica. The annotations `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"` reflect the data model: SQLite is a local single-writer database on a `ReadWriteOnce` volume, and running multiple Harken Pods against separate volumes would create divergent datasets. Horizontal Pod Autoscaling and multi-replica fan-out are outside this template's model. Use one stable instance and schedule scans with the desired cadence.

Resource tuning happens vertically. Open Canvas, select the Harken StatefulSet resource card, and raise CPU or memory when larger mention histories, frequent scans, or additional upstream sources increase load. Keep requests aligned with the Sealos resource ladder. The validated floor is `2` CPU / `128Mi` limits with `200m` / `12Mi` requests; the `500m` and `1` CPU tiers failed measured cold-start headroom. Lower limits only after repeating a fresh-rollout cgroup test that records CPU below `70%`, CFS throttling below `10%`, zero OOM kills, and at least 60 seconds of stability.

For storage growth, monitor SQLite file size and free space on the `1Gi` PVC. If the dataset needs more capacity, provision a larger volume, place Harken on it, restore the latest verified backup, and verify row counts before deleting the old claim. Because the volume is `ReadWriteOnce`, schedule the Pod on a node that can attach the volume within the namespace's storage topology. Back up the database before changing image tags, resource limits, or storage classes.

## Troubleshooting

### Browser Keeps Prompting for a Username and Password or Returns 401

**Symptoms:** The browser repeatedly opens the native Basic-authentication dialog, `curl` returns `401` with `WWW-Authenticate: Basic realm="Harken"`, or the dashboard never loads.

**Cause and fix:** The request is missing credentials or uses values that differ from `harken_auth_username` and `harken_auth_password`. Confirm the exact case and password, pass `-u` with `curl`, and always use the HTTPS URL. If credentials were changed in the StatefulSet, wait for the replacement Pod to become Ready. There is no in-app reset in Basic mode; rotate by redeploying with new inputs or updating the StatefulSet environment and rolling the Pod.

### Pod Stays Pending or the PVC Does Not Bind

**Symptoms:** The Pod remains `Pending`, events mention an unbound PersistentVolumeClaim, or `vn-data-<app-name>-0` stays `Pending`.

**Cause and fix:** Check namespace storage quota, node capacity, and the `StorageClass` named by the template. Inspect `kubectl -n <namespace> describe pvc vn-data-<app-name>-0` and `kubectl -n <namespace> get events --sort-by=.lastTimestamp`. Each instance requires a `1Gi` bound volume before the StatefulSet can start. Delete stale test PVCs only after confirming they belong to an abandoned deployment, then redeploy.

### Public URL Returns 502, 503, or 504

**Symptoms:** The Ingress host resolves, but the browser or `curl` returns a gateway error or timeout.

**Cause and fix:** Confirm the Pod is `1/1 Running`, the Service has endpoints, and the Ingress targets Service port `80`. Run `kubectl -n <namespace> get pod,endpoints,service,ingress | grep <app-name>` and `kubectl -n <namespace> logs statefulset/<app-name> --tail=200`. Check that the container is listening on `8042` and that probes pass. If memory was lowered below the validated profile, restore `128Mi` and look for `OOMKilled` in `kubectl describe pod`.

### Bluesky Mentions Are Missing or Logs Show Network Unreachable

**Symptoms:** Hacker News returns results, while Bluesky shows zero results and Pod logs contain `[Errno 101] Network is unreachable` or retry warnings for Bluesky.

**Cause and fix:** The cluster namespace cannot reach Bluesky API endpoints. Harken retries network failures twice by default, logs the failure, and continues collecting other sources. Allow outbound HTTPS egress to the public Bluesky AppView API from the namespace and rerun the scan. If policy prohibits that egress, operate Hacker News only and treat Bluesky absence as an environment restriction.

### Scans Are Slow, CPU Throttling Rises, or Memory Approaches the Limit

**Symptoms:** Scan requests take longer, `kubectl top pod` approaches `128Mi`, container `cpu.stat` shows repeated throttling, or the Pod restarts with `OOMKilled`.

**Cause and fix:** The validated `2` CPU / `128Mi` profile covered two-round scans and HTTP actions at the measured mention volume. Larger SQLite datasets or frequent concurrent scans can require more memory or CPU. Raise limits through the Canvas resource card using the Sealos ladder, then retest with a fresh Pod. Restore the `200m` / `12Mi` requests when the limits change so scheduling and quota estimates stay aligned.

### Mentions or Projects Disappear After Deleting the Deployment

**Symptoms:** The public URL changes or resets, or a new deployment shows **Nothing tracked yet** after the previous instance was removed.

**Cause and fix:** Deleting the Instance removes the StatefulSet and Pod; the SQLite file remains on that instance's PVC only while the claim exists. A new generated `app_name` uses a new PVC and an empty database. Restore access by remounting the original `vn-data-<old-app-name>-0` claim with a compatible StatefulSet, or restore the latest `harken backup` file to `/data/harken.db`. Do not assume deleting and recreating an Instance reuses old storage.

### Metrics or Logs Do Not Show Expected Activity

**Symptoms:** `/metrics` returns `401`, or Pod logs contain only startup lines after scans.

**Cause and fix:** `/metrics` requires the same Basic credentials as the dashboard. Use `curl -u` or configure Prometheus with Basic authentication. Harken's default console logger emits startup and warning events; HTTP access lines may be absent, so verify scans through the dashboard, `/api/summary`, `/api/mentions`, and the persisted `harken_source_scans_total` metric. Raise `HARKEN_LOG_LEVEL` to `DEBUG` only for temporary diagnostics and revert after troubleshooting.

For upstream help, see the [Harken README](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/README.md), [Harken issues](https://github.com/VladUZH/harken/issues), and [Sealos documentation](https://sealos.io/docs).

## License

Harken is licensed under the [MIT License](https://github.com/VladUZH/harken/blob/d0710a427dbbe712594ef3a6c25112e1d14cc027/LICENSE). The container image includes Python 3.13, FastAPI, Uvicorn, HTTPX, Feedparser, Jinja2, Typer, Rich, Pydantic, and other Python packages under their own licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
