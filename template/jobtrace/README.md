# Deploy and Host JobTrace on Sealos

JobTrace is a self-hosted job search tracker that watches company career portals, stores openings in SQLite with FTS5 search, scores matches against a resume with an offline matcher or an LLM, and sends optional Telegram alerts. This Sealos template runs the pinned official `1.1.0` image as one StatefulSet replica with two containers, a shared `1Gi` ReadWriteOnce `/data` volume, and a public HTTPS dashboard.

![JobTrace repository and dashboard preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/jobtrace/website-screenshot.webp)

## About Hosting JobTrace

The template creates one single-replica StatefulSet with a `web` container and a `scheduler` container that share one `1Gi` ReadWriteOnce volume at `/data`, plus one ClusterIP Service, one TLS Ingress, and one Sealos App entry. The `web` container serves the React dashboard, FastAPI routes, resume upload, search, scan progress, and settings on port `8000`; the `scheduler` container runs `python -m jobtrace.main daemon` and waits for onboarding before starting its scheduled passes.

All durable state stays on one volume: `jobtrace.db` and its SQLite WAL files hold openings, match scores, history, and budgets; `config.yaml`, `.env`, and the uploaded `resume.*` file hold settings and secrets; `.onboarding.json` and `.resume_details.json` hold first-run state; and `logs/` holds continuous and daily application logs. The image bundles Python, the compiled web frontend, and all runtime dependencies, so the template needs no external database, Redis, message queue, or ObjectStorageBucket.

Live validation on Sealos completed first-run onboarding, resume upload, offline scoring, a full scan with `494` new roles and `492` scored roles, dashboard review (`492` active and `131` Prime Fit), FTS5 search (`Network Engineer` returned `71` results), job detail with an `80%` match radar and application link, shortlist saving, candidate profile and settings updates, and persistence across Pod replacement. The final pinned deployment reached Ready with both containers at zero restarts, `/health` returning HTTP `200`, and clean logs. External career portals showed normal production behavior during scans: Adobe, NVIDIA, and Fidelity returned HTTP `429`, while Arbeitnow returned HTTP `403`; the remaining configured sources completed successfully.

## Common Use Cases

- **Personal job-search command center**: Watch target company career pages from one private dashboard and review every opening by fit.
- **Resume-aware prioritization**: Upload a PDF, DOCX, TXT, or MD resume and rank roles with a free offline matcher or a configured LLM provider.
- **Low-cost daily monitoring**: Run one lightweight Pod with a built-in scheduler for daily alerts and a Monday weekly digest.
- **Self-hosted privacy control**: Keep the SQLite database, resume, configuration, and scoring history on your own Sealos volume.
- **Telegram-first notifications**: Receive high-scoring roles and digests through a Telegram bot without configuring SMTP or email app passwords.

## Dependencies for JobTrace Hosting

- A Sealos workspace that can schedule one StatefulSet Pod with `2` CPU and `512Mi` memory limits for each of its two containers.
- One `1Gi` ReadWriteOnce volume on the `openebs-backup` StorageClass mounted at `/data` and shared by the `web` and `scheduler` containers.
- A public HTTPS hostname and wildcard certificate supplied by Sealos for TLS termination.
- A modern browser with JavaScript enabled for onboarding, the dashboard, and the FastAPI documentation route.
- Outbound HTTPS access to the configured ATS and job-feed endpoints, including Greenhouse, Lever, Ashby, Workable, Workday, Oracle Recruiting Cloud, Atlassian, Remotive, and Arbeitnow.
- Optional outbound access to a Telegram Bot API endpoint and to the selected OpenAI-compatible LLM provider or Ollama server when cloud scoring or notifications are enabled.
- Optional Kubernetes access to configure an authenticating proxy or network restriction, because JobTrace has no built-in user authentication.

### Deployment Dependencies

- [JobTrace GitHub repository](https://github.com/mr-anjaneyam/JobTrace) - Official project entry point, feature overview, screenshots, quick start, and source code.
- [JobTrace v1.1.0 README](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/README.md) - Versioned feature guide, configuration reference, Telegram setup, and operational notes.
- [Official Docker Compose file](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/docker-compose.yml) - Published `web` and `scheduler` topology, shared `/data` volume, port `8000`, and UTC default timezone.
- [Official Dockerfile](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/Dockerfile) - Python 3.12 runtime, compiled frontend, UID/GID `1000`, port `8000`, and `/health` probe command.
- [Official configuration example](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/config.example.yaml) - Documented `config.yaml` sections for companies, filters, scoring, alerts, digest, retention, and logging.
- [Official environment variable example](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/.env.example) - Telegram and LLM provider secret names.
- [JobTrace architecture overview](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/OVERVIEW.md) - Pipeline, SQLite/FTS5 schema, Telegram delivery, token budget, and scheduler design.
- [JobTrace v1.1.0 release](https://github.com/mr-anjaneyam/JobTrace/releases/tag/v1.1.0) - Release notes and version history.
- [JobTrace GitHub issues](https://github.com/mr-anjaneyam/JobTrace/issues) - Upstream bug reports and support requests.
- [MIT License](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/LICENSE) - Upstream license terms.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/jobtrace`)**: Defines the English and Chinese metadata, GitHub URL, icon, screenshot, category `tool`, generated `app_name` and `app_host`, and README links. The template exposes no deployment inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations set to `1`, a stable StatefulSet identity, the tested resource annotation, and two containers named `${{ defaults.app_name }}` and `${{ defaults.app_name }}-scheduler`.
- **`web` container**: Runs `python -m jobtrace.main web --port 8000` from the pinned image, serves the dashboard and FastAPI API, and mounts the shared `/data` claim.
- **`scheduler` container**: Runs `python -m jobtrace.main daemon` from the same pinned image, shares `/data`, waits for onboarding completion, and performs the 09:30 UTC daily alert pass and Monday 09:00 UTC weekly digest.
- **Persistent volume claim (`vn-data`)**: One `volumeClaimTemplates` entry requests `1Gi` ReadWriteOnce from `openebs-backup` and mounts at `/data` in both containers.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` and forwards traffic to the named `http` port on container port `8000`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with the managed TLS secret, HTTPS redirect, `32m` request body limit, `64k` header and proxy buffers, 300-second read and send timeouts, and 30-day caching for scripts, styles, GIFs, JPEGs, and PNGs.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Links the generated HTTPS dashboard URL and GitHub-hosted `logo.svg` into Launchpad, Sealos Desktop, and the Canvas application card.
- **Runtime inventory**: One StatefulSet with one Pod and two containers, one `1Gi` PVC, one Service, one Ingress, and one App entry. The template creates no init container, Job, Secret, ConfigMap, KubeBlocks cluster, Redis, database workload, or ObjectStorageBucket.

**Configuration:**

- **Image and runtime environment**: Pins `ghcr.io/mr-anjaneyam/jobtrace:1.1.0@sha256:cbdaa0b2b33216ce547dc32f8f73d1ed0a93281c238dd13bc44df63ceba7e423` with `imagePullPolicy: IfNotPresent`. Both containers set `JOBTRACE_HOME=/data` and `TZ=UTC`; the `web` container also sets `JOBTRACE_HOST=0.0.0.0`.
- **Generated addresses and replicas**: `app_name` and `app_host` default to `jobtrace-${{ random(8) }}`. The App URL and Ingress host derive from `app_host` and `SEALOS_CLOUD_DOMAIN`; StatefulSet minimum and maximum replicas are fixed at `1`.
- **Public routes and ports**: The Service maps port `80` to container port `8000`. The root Ingress routes `/` to the dashboard and API. First-run onboarding opens at `/` or `/welcome`; FastAPI documentation is at `/docs`; health checks are available at `/health`, `/healthz`, and `/api/health`; version metadata is at `/api/version`; state, search, scanning, settings, profile, and onboarding status use `/api/state`, `/api/search`, `/api/scan`, `/api/settings`, `/api/profile`, and `/api/onboarding/status`.
- **First-boot behavior**: When `/data/config.yaml` is absent, the application copies the bundled example and clears Telegram placeholder credentials. With no completed onboarding marker, the browser opens the guided flow. The default onboarding matcher is `local`, an offline scorer requiring no API key; OpenAI, OpenRouter, Xkiro, Ollama, and collect-only `none` are also selectable.
- **Resume and candidate profile**: Resume upload accepts PDF, DOCX, TXT, and MD files up to `5MB`, stores the file under `/data`, and parses candidate details into `.resume_details.json`. Without a resume, the first scan still collects and filters openings, while scoring remains off until a resume is uploaded or a provider is configured.
- **Persistence layout**: `/data` holds `jobtrace.db`, `jobtrace.db-wal`, and `jobtrace.db-shm` for SQLite WAL state, FTS5 indexes, opening history, budgets, and matches; `config.yaml` and `.env` for settings and secrets; `resume.*` for the uploaded resume; `.onboarding.json` and `.resume_details.json` for onboarding and parsed profile state; and `logs/jobtrace.log`, `logs/jobtrace.log.1`, and `logs/daily/jobtrace-YYYY-MM-DD.log` for logs.
- **Authentication boundary**: JobTrace has no login page, user accounts, default credentials, roles, API tokens, or password recovery. The upstream Compose file binds the web port to `127.0.0.1` for this reason. This template publishes the dashboard behind TLS Ingress with no credentials, so every route and API endpoint is reachable by anyone with the URL unless an external proxy or network policy restricts access.
- **Scoring and filtering**: The pipeline fetches openings from configured company boards and discovery feeds, normalizes stable job IDs, applies title, seniority, location, and country gates, and stores both matching and filtered roles. The `local` provider scores locally without sending the resume to a third party; cloud providers send the candidate profile and job text required for scoring.
- **Telegram alerts**: Telegram configuration is optional and comes from a BotFather token plus one or more chat IDs entered during onboarding or under Settings. The `scheduler` runs daily alerts at 09:30 UTC and a weekly digest on Mondays at 09:00 UTC; changing container `TZ` changes those local times.
- **Health probes**: Startup, readiness, and liveness probes call `GET /health` on the named `http` port. Startup runs every 5 seconds with failure threshold `60`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`. The `scheduler` container has no probe, matching the upstream Compose configuration.
- **Security context**: The Pod runs as non-root UID/GID/fsGroup `1000` with `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Logging controls**: The bundled configuration writes structured request metadata to `/data/logs`, removes API keys and bot tokens, and can include resume or job-description text in request bodies. Treat the volume and its backups as private data.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| JobTrace `web` container | 200m | 2 | 51Mi | 512Mi | Shared 1Gi ReadWriteOnce at `/data` |
| JobTrace `scheduler` container | 200m | 2 | 51Mi | 512Mi | Shared 1Gi ReadWriteOnce at `/data` |

Live Sealos tuning on 2026-12-18 rejected the `web` profile at `500m / 256Mi` with a `0.5276`-core sampled peak and `35.62%` CFS throttling, and rejected `1 / 256Mi` with a `0.993`-core peak (`99.3%` of limit) and `247.5Mi` memory. The selected `2 / 512Mi` profile with `200m / 51Mi` requests completed cold start, full offline scoring of `492` roles, dashboard and search actions, settings and profile reads, missing-route checks, and a 65-second stability window with a `1.1209`-core sampled peak (`56.0%` of limit), `0%` CFS throttling, a `241.43Mi` memory peak, zero OOM kills, and zero restarts. The `scheduler` at `2 / 512Mi` with `200m / 51Mi` requests completed an independent scan in `61.72` seconds and a 65-second stability window with a `1.0874`-core peak (`54.4%` of limit), `0%` CFS throttling, a `175.76Mi` memory peak, zero OOM kills, and zero restarts.

## Why Deploy JobTrace on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, HTTPS, and operations layer for a stateful personal job tracker:

- **One-click deployment**: Create the two-container StatefulSet, `1Gi` persistent claim, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Use Sealos to manage StatefulSet rollouts, PVC binding, Service endpoints, Ingress TLS, and Pod recovery.
- **Public HTTPS access**: Receive a certificate-backed hostname for onboarding, the dashboard, and the API without maintaining a separate ingress controller.
- **Persistent storage**: Keep SQLite history, resume, settings, logs, and first-run state on a managed volume that survives Pod replacement when the application name stays unchanged.
- **Pay-as-you-go resources**: Start from the measured `200m / 51Mi` requests and `2 / 512Mi` limits, then increase CPU, memory, or storage as your watched companies and job history grow.
- **Canvas and AI dialog**: Inspect StatefulSet status, Pods, events, logs, PVCs, Service endpoints, and Ingress health inside the same workspace and resource cards.

## Deployment Guide

1. Open the [JobTrace template](https://sealos.io/products/app-store/jobtrace) and click **Deploy Now**.
2. Keep the generated application name and public host or choose your own. This template has no required deployment fields or preseeded credentials.
3. Submit the deployment. A typical deployment completes in 2-3 minutes.
4. Open Canvas after deployment to follow the StatefulSet, Pod with its `web` and `scheduler` containers, `1Gi` PVC, Service, Ingress, and App resources while the image is pulled and the claim binds.
5. Wait for the Pod to report `1/1 Running` with zero restarts and the `vn-data` PVC to report `Bound`.
6. Open the App card or generated `https://<app-host>.<Sealos domain>/` address.
7. Complete the guided onboarding: enter your name, optionally upload a resume, choose target roles, seniority, locations, and country filters, select the offline matcher or another scoring provider, and optionally add Telegram alerts. JobTrace then starts its first background scan.
8. Before uploading a real resume or saving API keys, protect the HTTPS endpoint with an authenticating proxy or private network policy because the application has no built-in access control.
9. Confirm that the dashboard loads, search returns results, the Pod log has no repeated errors, and a backup routine exists for `/data`.

## Access and Security

The public entry is `https://<app-host>.<Sealos domain>/`. JobTrace has no account system or sign-in step. A new deployment opens the onboarding flow at `/`; returning to `/welcome` reopens the onboarding flow even after initial setup. There is no default username or password, and there is no application password reset path.

1. Open `https://<app-host>.<Sealos domain>/` and complete onboarding to create `/data/config.yaml`, `/data/.onboarding.json`, and the first SQLite database.
2. Treat the URL as an administrative secret. Anyone who can reach it can view the dashboard, read openings, upload a resume, change settings, trigger scans, and call `/docs` and the `/api/*` endpoints.
3. For real resumes, API keys, or Telegram tokens, place an authenticating reverse proxy or access gateway in front of the Ingress, or restrict the hostname to a VPN or private network. The upstream project recommends this same boundary because its API has no authentication.
4. If the hostname has been exposed publicly, rotate any LLM or Telegram credentials stored in `/data/.env` and `config.yaml`, and review the uploaded resume and scan history.
5. To rerun onboarding intentionally, open `/welcome` and complete the steps again. This changes settings through the API and starts another scan; it does not remove existing jobs or stored credentials.

## Using JobTrace

### First-run onboarding and scan

On a fresh deployment, the browser loads the guided onboarding at `/welcome`. Enter your name, upload a resume if available, choose roles and location rules, pick a scoring provider, and optionally configure Telegram. Selecting **Start scanning** calls `/api/onboarding/complete`, writes the onboarding marker, and starts a background scan whose progress streams through `/api/scan`.

Live validation uploaded a resume, completed the offline matcher flow, and observed the first scan finish with `494` new openings and `492` scored roles. The dashboard reported `492` active roles and `131` Prime Fit roles. Some external portals rate-limited the cluster with HTTP `429` or `403`; the scan still completed and displayed a concise error panel while the other sources succeeded.

The `scheduler` container waits until onboarding is complete. Once active, it runs the daily alert pass at 09:30 and the weekly digest on Mondays at 09:00 in the container timezone, which defaults to `UTC`.

### Dashboard, search, and shortlist

After onboarding, the dashboard opens the opportunity map and match matrix. The top bar provides full-text search, seniority and location filters, score thresholds, a shortlist-only filter, the candidate profile, and settings. The SQLite database uses FTS5 across title, company, location, and description, so search remains fast as the history grows.

Live validation searched for `Network Engineer`, received `71` matching roles, opened a role detail with an `80%` match score, a six-dimension radar, and the original application link, then saved the role to the shortlist. The shortlist and candidate profile changes persisted after a Pod replacement. The dashboard keeps up to 4,000 best-scored open roles in the browser response and loads full descriptions on demand through `/api/jobs/<id>`.

### Resume, scoring providers, and Telegram

Upload PDF, DOCX, TXT, or MD resumes from the candidate profile. The file is stored as `/data/resume.<ext>` and parsed into `.resume_details.json`; the parsed name, headline, skills, seniority, and locations are used for matching. The first scan collects and filters openings even when no resume is present, while scores remain empty until a resume or profile is available.

For private, zero-key scoring, leave the onboarding provider on **Offline matcher** (`local`). For cloud scoring, configure OpenAI, OpenRouter, or Xkiro with the matching API key in Settings; the key is written to `/data/.env`. For a local model server, configure Ollama and point `OLLAMA_BASE_URL` to a reachable endpoint. Settings also expose a **No scoring yet** option (`none`) that collects openings without scores.

Telegram alerts are optional. Create a bot with [@BotFather](https://t.me/BotFather), enter its token in onboarding or Settings, and detect or supply one or more chat IDs. The bot token is stored in `/data/.env` and shown masked by the API after saving. No SMTP setup is required.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/health
curl -fsS https://<app-host>.<Sealos domain>/api/version
curl -fsS https://<app-host>.<Sealos domain>/api/onboarding/status
curl -fsS https://<app-host>.<Sealos domain>/api/state | jq '.stats'
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name>-scheduler --tail=200
```

Healthy deployments return HTTP `200` from `/health` with `{"status":"ok",...}` and a version payload from `/api/version`. The `/api/state` response includes `jobs`, `companies`, `stats`, and `scanning`; unknown API paths return a structured error while the built frontend continues to serve `/`, `/welcome`, `/settings`, and `/userprofile`.

## Data Persistence and Backups

The `1Gi` ReadWriteOnce claim mounted at `/data` contains every durable artifact:

- `jobtrace.db`, `jobtrace.db-wal`, and `jobtrace.db-shm` store openings, FTS5 search indexes, scores, breakdowns, opening history, notification flags, and token budgets. SQLite runs in WAL mode with a 64Mi journal size limit, so cold backups should include all three files.
- `config.yaml` stores watched companies, filters, candidate preferences, scoring provider, alert rules, retention, and logging settings.
- `.env` stores Telegram and LLM credentials saved through onboarding or Settings. The Settings API returns masked tails, while the file itself contains plaintext secrets.
- `resume.*` and `.resume_details.json` store the uploaded resume and parsed profile.
- `.onboarding.json` records whether onboarding completed and the displayed name.
- `logs/jobtrace.log`, rotated `logs/jobtrace.log.1`, and `logs/daily/jobtrace-YYYY-MM-DD.log` store application and request logs. Daily logs are retained for 14 days by default, and request bodies can include private resume or job text.

For a simple archive from a running Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  tar czf - -C /data . > jobtrace-data.tgz
```

For a consistent SQLite cold backup, pause writes or scale the StatefulSet to zero before archiving `/data`, then restore the archive into a fresh matching PVC and scale back to one replica. Keep backups private because they include the resume, configuration, logs, and any stored API or Telegram credentials. Using the same `app_name` reconnects a new Pod to the existing StatefulSet claim; deploying with a new `app_name` creates an empty volume.

Job history grows with the watched company count, discovery feeds, and retention period. The default `storage.retention_days` is `90`; the `prune` command removes long-closed listings and compacts the database. The dashboard loads at most 4,000 best-scored open roles while full-text search continues across stored history.

## Scaling

This template intentionally fixes the StatefulSet at one replica, with `spec.replicas: 1` and Launchpad minimum and maximum replica annotations both set to `1`. The `web` and `scheduler` containers share one ReadWriteOnce SQLite volume, and the application uses SQLite WAL plus in-process scan state. Running additional replicas would contend for the same volume and database. Keep one replica and scale vertically.

Use Sealos resource cards or `kubectl set resources statefulset/<app-name>` to raise CPU or memory along the Sealos resource ladder. The tested baseline is `requests: cpu 200m, memory 51Mi` and `limits: cpu 2, memory 512Mi` for both containers. A `500m` CPU limit throttled `35.62%` of periods during the web scan and a `1`-CPU limit reached `99.3%` utilization with a `247.5Mi` web memory peak. With large company lists, LLM scoring, or concurrent browsing, increase memory to `1Gi` first, rerun a full scan, and confirm zero OOM kills, zero restarts, and low CFS throttling over a 60-second window.

The `1Gi` volume stores the database, resume, config, and logs. Before resizing, export a backup; if the `openebs-backup` StorageClass supports expansion, expand the PVC, or restore into a larger claim. Monitor `/data` usage and the SQLite WAL size, and run `python -m jobtrace.main prune` inside the `web` container when old history accumulates:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m jobtrace.main prune --days 90
```

Tune `storage.retention_days`, `logging.retention_days`, and log-body capture in Settings or `/data/config.yaml` to balance history depth and storage use.

## Troubleshooting

### Settings shows Xkiro or offline scoring stops working

The upstream onboarding offers **Offline matcher** (`provider: local`), while the Settings dialog omits `local` from its provider dropdown. Opening Settings after onboarding can therefore display **Xkiro** even though `/api/settings` still reports `local`. Clicking Save with that displayed value changes the provider to `xkiro`; selecting **Offline Heuristics** saves `provider: none`, which collects roles without scoring.

Verify the stored value:

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/settings | jq '.llm.provider'
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  grep -A2 '^llm:' /data/config.yaml
```

To restore free offline scoring, submit `{"llm":{"provider":"local"}}` through `POST /api/settings`, or edit `/data/config.yaml` so `llm.provider` is `local` and restart the Pod. Confirm that the response shows `local` and that the next scan reports scored roles.

### A scan reports HTTP 429 or 403 for some portals

Live validation observed Workday endpoints for Adobe, NVIDIA, and Fidelity returning HTTP `429 Too Many Requests`, and Arbeitnow returning HTTP `403 Forbidden`. These responses come from external career sites and indicate rate limiting, geo policy, or access restrictions on the cluster's outbound address. The scan continues with the remaining portals.

Check Pod connectivity and logs:

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -c "import urllib.request; print(urllib.request.urlopen('https://boards-api.greenhouse.io/v1/boards/anthropic/jobs', timeout=15).status)"
```

Wait before retrying heavily rate-limited sources, reduce the watched company list, or scan through an approved outbound proxy. Repeated `403` or `429` responses leave previously stored jobs intact and do not prove that a listing closed.

### The public URL opens without a login prompt

JobTrace has no built-in authentication, so this is expected. Every visitor who reaches `https://<app-host>.<Sealos domain>/` can upload files, change settings, trigger scans, and read all API routes. Protect the Ingress with an authenticating proxy such as Authelia, Authentik, Keycloak, or Caddy Basic Auth, or restrict access to a VPN or private network. Because there are no application accounts, credential rotation and password recovery belong to that external access layer.

### Pod is OOMKilled, restarting, or reports CPU throttling

Inspect the Pod, events, and both containers:

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o 'jsonpath={range .status.containerStatuses[*]}{.name}{" restarts="}{.restartCount}{" last="}{.lastState}{"\n"}{end}'
```

The template starts at the measured `200m / 51Mi` requests and `2 / 512Mi` limits for both containers. Lower CPU limits `500m` and `1` failed the scan headroom target in live tuning. For a larger company list, more concurrent users, or larger history, raise memory to `1Gi` and CPU to `3` or `4`, restart the StatefulSet, run a scan, and verify zero OOM kills and low throttling for at least 60 seconds.

### PVC stays Pending or `/data` is not writable

Check the claim and StorageClass:

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc vn-data-<app-name>-0
```

The template requests `1Gi` ReadWriteOnce from `openebs-backup`. Confirm that the StorageClass exists and the claim reaches `Bound`. Both containers run with UID/GID/fsGroup `1000` and `fsGroupChangePolicy: OnRootMismatch`; preserve those permissions if you change the security context. Deleting the PVC destroys the database, resume, config, logs, and saved state.

### Dashboard history is missing after redeployment or the volume is full

StatefulSet PVC names derive from `app_name`. Reusing the same application name and existing claim reconnects the original data; deploying with a new name creates an empty claim. Before deleting anything, check the StatefulSet and PVC:

```bash
kubectl -n <namespace> get statefulset,pod,pvc
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- df -h /data
```

If `/data` is full or the database has grown, archive a backup, lower `storage.retention_days` or `logging.retention_days`, then run `python -m jobtrace.main prune`. Expanding the claim requires a StorageClass that supports volume expansion and a backup taken beforehand.

### Scheduled Telegram alerts do not arrive

Verify that onboarding is complete, the Telegram token and chat IDs are saved, and the `scheduler` container is running:

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/onboarding/status
curl -fsS https://<app-host>.<Sealos domain>/api/settings | jq '.telegram'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name>-scheduler --tail=200
```

Message the bot once before testing and confirm that the Pod can reach `api.telegram.org`. The scheduler runs at 09:30 and Monday 09:00 in the container's timezone, which is `UTC` in this template. Update `TZ` on both containers and restart the StatefulSet if you want another local schedule.

### Getting Help

Review the [JobTrace README](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/README.md), [architecture overview](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/OVERVIEW.md), and [GitHub issues](https://github.com/mr-anjaneyam/JobTrace/issues). When reporting a deployment problem, include the template name, pinned image digest, Pod status, recent redacted logs from each container, scan errors, PVC state, and the exact API or dashboard response.

## License

JobTrace is released under the [MIT License](https://github.com/mr-anjaneyam/JobTrace/blob/v1.1.0/LICENSE). Review the upstream license, the terms of each career portal it accesses, and the policies of any LLM, Telegram, proxy, or backup service connected to the deployment.
