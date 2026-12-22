# Deploy and Host PeakCut on Sealos

PeakCut is a self-hosted AI clip maker that turns long videos and live streams into captioned 9:16 clips. This Sealos template runs the digest-pinned PeakCut image as a hardened single-replica StatefulSet, stores application data and speech models on two `1Gi` ReadWriteOnce volumes, enables account sign-in, publishes HTTPS through a TLS Ingress, and uses embedded SQLite by default with optional KubeBlocks PostgreSQL 16.4.

![PeakCut official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/peakcut/website-screenshot.webp)

## About Hosting PeakCut

PeakCut transcribes speech locally inside the container, sends transcript selections to the AI provider you configure to pick clip-worthy moments and write hooks and captions, and renders vertical clips with FFmpeg. It also provides per-creator workspaces, caption styles, campaigns, a clip studio, scheduling controls, optional posting integrations for YouTube, Instagram, TikTok, X, LinkedIn, and Threads when you register your own OAuth apps, and an admin dashboard. The template includes no AI credits or OAuth applications: you connect your own provider key and developer apps. The official hosted service is available at [peakcut.live](https://peakcut.live/), and this template deploys the open-source application from [haziqahmedqasmi/PeakCut](https://github.com/haziqahmedqasmi/PeakCut).

This template runs one StatefulSet replica as non-root UID/GID `1000:1000` with two `1Gi` ReadWriteOnce volumes on `openebs-backup`: `/data` holds the SQLite database, user media, fonts, and temporary model archives, while `/models` holds downloaded speech models. A ClusterIP Service forwards port `80` to the application on `8765`, a TLS Ingress publishes the generated hostname, and an App card links to the same URL. `PEAKCUT_ACCOUNTS=1` enables email-and-password signup and sign-in. The default branch keeps accounts and AI usage in SQLite at `/data/peakcut.db`; `enable_postgresql=true` adds a single-node KubeBlocks PostgreSQL 16.4 cluster, a Job that creates the `peakcut` database, and a wait init container.

The digest-pinned image is `ghcr.io/yangchuansheng/peakcut:e1813d8-1gi@sha256:bd618801f6412c4f95a178f5c2fb71ae37cb840ee93e75d5d1805f66ef46ca16`, built from upstream commit `e1813d8f3bacd238dabcbabd6851e52ec6ed4c59` with a `studio/fetch_model.py` adjustment that stages the model archive in `/data/tmp` and installs the extracted model in `/models`. Live validation on 2026-12-22 confirmed SQLite signup, administrator promotion, core dashboard pages, English speech-model installation at about `631MiB`, a `5.22`-second English WAV transcribed in `3.94` seconds with `16` words, zero OOM kills, and zero restarts on the final `3` CPU / `2048Mi` profile. The PostgreSQL branch reached `Running`, completed its initialization Job, created eight tables, and persisted a browser signup in the `peakcut` database. Real AI clip generation was not exercised because the validation deployment supplied no third-party AI key.

## Common Use Cases

- **Video-to-shorts production**: Paste a supported video link or upload a recording, transcribe it locally, select clip moments with your AI provider, and render captioned 9:16 clips.
- **Live stream highlight recording**: Record a creator's live stream into a rolling buffer and clip highlights while the stream is running, within the template's single-replica concurrency limits.
- **Creator and clipping team workspace**: Serve multiple users with individual creators, caption styles, campaigns, a clip studio, schedule controls, and optional social posting through your own OAuth apps.
- **Lightweight self-hosted deployment**: Start with SQLite and two persistent volumes for a small team, then enable KubeBlocks PostgreSQL when you want the database separated from the application volume.
- **Bring-your-own AI deployment**: Run the dashboard and local speech recognition inside your own namespace while selecting Gemini, OpenAI, xAI, Groq, OpenRouter, Anthropic, DeepSeek, Mistral, or a custom OpenAI-compatible endpoint.

## Dependencies for PeakCut Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica StatefulSet, two `1Gi` ReadWriteOnce PVCs, one ClusterIP Service, one TLS Ingress, and one App entry. The validated main container requests `300m` CPU and `204Mi` memory and limits to `3` CPU and `2048Mi` memory.
- The namespace's `openebs-backup` StorageClass or a compatible replacement. The StatefulSet creates `vn-data-<app-name>-0` at `/data` and `vn-models-<app-name>-0` at `/models`, each requesting `1Gi`.
- When `enable_postgresql=true`, capacity for a KubeBlocks PostgreSQL 16.4 cluster (`50m` CPU / `51Mi` memory requests, `500m` CPU / `512Mi` memory limits), its `1Gi` database volume, the `<app-name>-pg-init` Job, the `wait-for-postgresql` init container, and namespace-scoped ServiceAccount, Role, and RoleBinding resources.
- Outbound HTTPS egress to `github.com` for the English speech-model download, Hugging Face when adding Arabic, the configured AI provider endpoint, and supported video sites when clipping links. Optional posting, Google sign-in, or SMTP features require egress to the corresponding providers.
- A modern JavaScript-capable browser for signup, the `/app` workspace, and the `/admin` dashboard. The unauthenticated health endpoint `GET /healthz` returns `{"ok":true}`.
- An AI provider key and model ID for real clip generation and live recording. The template deploys and serves the interface without a key, and the AI page can save credentials after deployment. A `custom` provider also requires an OpenAI-compatible base URL.
- Kubernetes access to grant administrator roles with `python -m studio.admin grant`, read Pod logs, inspect PVC usage, and manage optional KubeBlocks resources.

### Deployment Dependencies

- [PeakCut official website](https://peakcut.live/) — Hosted product overview and official PeakCut service.
- [PeakCut GitHub repository](https://github.com/haziqahmedqasmi/PeakCut) — Source code, releases, issues, and deployment documentation.
- [PeakCut README](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/README.md) — Feature overview, AI providers, environment variables, posting integrations, and architecture.
- [Official Dockerfile](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/Dockerfile) — Python 3.11 image with FFmpeg, Deno, fonts, port `8765`, and `/healthz` check.
- [Official docker-compose.yml](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/docker-compose.yml) — Upstream app, PostgreSQL, and Caddy topology.
- [Single-server deployment guide](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/DEPLOY.md) — Server sizing, database and volume backups, OAuth setup, SMTP, and operational notes.
- [Environment variable reference](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/.env.example) — AI, database, account, SMTP, OAuth, concurrency, and speech-model settings.
- [MIT license](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/LICENSE) — Upstream open-source license.
- [PeakCut issues](https://github.com/haziqahmedqasmi/PeakCut/issues) — Upstream bug reports, feature requests, and community support.
- [PeakCut security advisories](https://github.com/haziqahmedqasmi/PeakCut/security/advisories/new) — Private vulnerability reporting.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/peakcut`)**: Declares the PeakCut title, official website, Git repository, author `Haziq Qasmi`, bilingual descriptions and README links, logo, website screenshot, `ai` and `tool` categories, generated `app_name` and `app_host`, and the PostgreSQL and AI inputs.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, a 30-second termination grace period, `automountServiceAccountToken: false`, non-root UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the pinned PeakCut image, exposes named port `http` on `8765`, serves the landing page, `/signup`, `/login`, `/app`, `/admin`, API endpoints, and `/healthz`, and mounts `/data` and `/models`.
- **Data volume claim template (`vn-data`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, creates `vn-data-<app-name>-0`, and mounts it at `/data` for `/data/peakcut.db`, user media under `/data/users`, fonts, and `/data/tmp`.
- **Speech-model volume claim template (`vn-models`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, creates `vn-models-<app-name>-0`, and mounts it at `/models` for `sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8` and other downloadable speech models.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`8765`).
- **TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, a `32m` request-body limit, `64k` client-body and proxy buffers, `64k` header buffers with four `128k` large headers, 300-second proxy read/send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `PeakCut` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Optional PostgreSQL RBAC (`<app-name>-pg`)**: The PostgreSQL branch creates a ServiceAccount, namespace-scoped Role, and RoleBinding named `${{ defaults.app_name }}-pg` for the KubeBlocks Cluster.
- **Optional KubeBlocks Cluster (`<app-name>-pg`)**: Uses `postgresql-16.4.0`, one PostgreSQL replica, preferred pod anti-affinity, `terminationPolicy: Delete`, `disableExporter: true`, a `1Gi` ReadWriteOnce `data` volume on `openebs-backup`, `50m` CPU / `51Mi` memory requests, and `500m` CPU / `512Mi` memory limits.
- **Optional database initialization Job (`<app-name>-pg-init`)**: Runs `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70`, waits for `pg_isready`, creates the `peakcut` database when absent, uses `backoffLimit: 8`, `activeDeadlineSeconds: 900`, and `ttlSecondsAfterFinished: 300`, and requests `50m` CPU / `12Mi` memory with `500m` / `128Mi` limits.
- **Optional wait init container (`wait-for-postgresql`)**: Runs in the StatefulSet when PostgreSQL is enabled, waits until `SELECT 1` succeeds against the `peakcut` database, uses the same `postgres:16.4-alpine` image and UID/GID `70`, and shares the Job's `50m` / `12Mi` to `500m` / `128Mi` resource profile.
- **Runtime inventory**: The default branch creates one StatefulSet, one main container, two PVCs, one ClusterIP Service, one TLS Ingress, and one App entry. PostgreSQL adds one ServiceAccount, Role, RoleBinding, Cluster, Job, and wait init container. The template creates no Redis, ObjectStorageBucket, ConfigMap, HorizontalPodAutoscaler, or static Secret; KubeBlocks creates its own connection Secret when PostgreSQL is enabled.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/peakcut:e1813d8-1gi@sha256:bd618801f6412c4f95a178f5c2fb71ae37cb840ee93e75d5d1805f66ef46ca16` with `imagePullPolicy: IfNotPresent`. The image follows the upstream `Dockerfile` (`python:3.11-slim`, FFmpeg, Deno, Noto fonts, port `8765`) and patches `studio/fetch_model.py` to stage the compressed speech-model archive under `TMPDIR=/data/tmp` while extracting into `/models`.
- **Generated names and inputs**: `app_name` and `app_host` both default to `peakcut-${{ random(8) }}`. `enable_postgresql` defaults to `'false'`; `ai_provider` defaults to `gemini`; `ai_models` defaults to `gemini-2.5-flash`; `ai_key` and `ai_base_url` default to empty strings. `ai_base_url` applies to `custom` OpenAI-compatible providers.
- **Database branch**: With `enable_postgresql=false`, the app uses `sqlite:////data/peakcut.db` in WAL mode. With `enable_postgresql=true`, the Pod reads `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` from `<app-name>-pg-conn-credential` and sets `DATABASE_URL=postgresql+psycopg://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/peakcut`. The template does not migrate an existing SQLite database into PostgreSQL.
- **Persistence paths and sizes**: `/data` stores `/data/peakcut.db` (plus `-wal` and `-shm`), `/data/users/<user-id>`, `/data/fonts`, `/data/tmp`, and `/data/ai.json` when an AI key is saved from the dashboard. `/models` stores `sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8` and other downloaded speech models. Because `PEAKCUT_DATA=/data` is fixed in the template, Settings → Storage reports the folder as environment-controlled and disables moving it through the UI.
- **Speech-model lifecycle**: `PEAKCUT_FETCH_MODEL=0` prevents an automatic model download during startup. An operator downloads English once from Settings → Speech models → **Download**. The UI reports about `480 MB`; the installed model measured `631MiB` in `/models`, while the temporary archive occupied about `460MiB` in `/data/tmp` during installation and was removed afterward. Arabic appears as an optional `107 MB` model; validation downloaded and tested English only. The first English installation therefore needs roughly `500MiB` of temporary free space on `/data` in addition to `/models`.
- **Accounts and administrator bootstrap**: `PEAKCUT_ACCOUNTS=1` requires sign-in on the public URL. `/signup` and `/login` are public, no default account or password is shipped, and every new account starts as a standard user. A server-side command grants administrator access; `/admin` returns HTTP `404` to standard users.
- **AI provider configuration**: `PEAKCUT_AI_PROVIDER`, `PEAKCUT_AI_MODELS`, `PEAKCUT_AI_KEY`, and `PEAKCUT_AI_BASE_URL` configure the deployment's shared AI service. Settings saved on the AI page are written to `/data/ai.json` with mode `0600` and override the environment values. Without a working key and model, the dashboard remains usable while clip generation and live recording stay disabled. The validation deployment supplied no third-party key, so real AI clip generation was not exercised.
- **Runtime and concurrency environment**: The Pod sets `HOME=/tmp`, `XDG_CACHE_HOME=/tmp/.cache`, `MALLOC_ARENA_MAX=2`, `TMPDIR=/data/tmp`, `PEAKCUT_DATA=/data`, `PEAKCUT_MODELS=/models`, `PEAKCUT_FETCH_MODEL=0`, `PEAKCUT_MIN_FREE_DISK_GB=0.2`, `PEAKCUT_HOST=0.0.0.0`, `PEAKCUT_PORT=8765`, `PEAKCUT_TRUST_PROXY=1`, `PEAKCUT_PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `PEAKCUT_ACCOUNTS=1`, and `PEAKCUT_UPDATE_CHECK=0`. The update-check setting produces the expected **Update checks are switched off on this copy** status in Settings → Updates.
- **Transfer and processing limits**: `PEAKCUT_UPLOAD_PART_MB=24` keeps chunked uploads under the Ingress `32m` body limit; `PEAKCUT_JOB_WORKERS=2` caps video jobs; `PEAKCUT_LIVE_RENDER_WORKERS=1` caps simultaneous live clip renders; `PEAKCUT_MAX_LIVE=2` caps live recordings; `PEAKCUT_REQUEST_THREADS=12` caps request worker threads; `PEAKCUT_RENDER_PIECES=1` renders each clip in one pass; `PEAKCUT_ASR_THREADS=2` and `PEAKCUT_ASR_COPIES=1` limit local speech recognition to one model copy on two threads. `PEAKCUT_MIN_FREE_DISK_GB=0.2` pauses new work before a `1Gi` volume runs out; it replaces the upstream `3 GB` default that would block work on this volume size.
- **Ports, public URL, and health checks**: The Service maps port `80` to named port `http` (`8765`), and the Ingress terminates TLS at `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. Startup probes call `GET /healthz` every 5 seconds with a 5-second timeout and failure threshold 60; readiness runs every 10 seconds with threshold 6; liveness runs every 30 seconds with threshold 3. Live `/healthz` returned HTTP `200` with `{"ok":true}`.
- **Runtime security and timezone**: The Pod disables ServiceAccount token mounting, drops all Linux capabilities, blocks privilege escalation, runs UID/GID `1000:1000` with `fsGroup: 1000`, and applies `RuntimeDefault` seccomp. No `TZ` variable is set, so container system time remains UTC while the browser formats dates in the viewer's locale.
- **First boot and initialization**: PeakCut creates its database tables on startup, provisions SQLite at `/data/peakcut.db` or connects to the prepared PostgreSQL database, and leaves speech-model installation to explicit user action because `PEAKCUT_FETCH_MODEL=0`. The PostgreSQL branch waits for the cluster and then runs the database-creation Job before the application Pod starts.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| PeakCut main container (`${{ defaults.app_name }}`) | 300m | 3 | 204Mi | 2048Mi | `1Gi` ReadWriteOnce at `/data` plus `1Gi` ReadWriteOnce at `/models` |
| Optional init container `wait-for-postgresql` | 50m | 500m | 12Mi | 128Mi | No volume |
| Optional KubeBlocks PostgreSQL component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce database volume on `openebs-backup` |
| Optional Job `${{ defaults.app_name }}-pg-init` | 50m | 500m | 12Mi | 128Mi | No volume |

Live tuning on 2026-12-22 showed that `2` CPU / `2048Mi` peaked at `2.1750` cores during cold-start warmup and recorded `45/347` throttled CFS periods (`12.97%`), exceeding the `70%` CPU headroom and `10%` throttling targets; its English transcription peaked at `1728.8MiB` memory and completed a `5.22`-second WAV in `3.77` seconds with `16` words (`10/169` throttled CFS periods, or `5.92%`). The final `3` CPU / `2048Mi` run collected `439` samples over `441` seconds, averaged `0.2832` cores, peaked at `1629.4MiB` memory, recorded `40/2917` throttled CFS periods (`1.37%`, with `2/2025` or `0.10%` after the first `180` seconds), completed the same English transcription in `3.94` seconds, and finished with zero OOM kills and zero restarts.

## Why Deploy PeakCut on Sealos?

- **One-click self-hosted deployment**: Create the StatefulSet, two persistent volumes, Service, TLS Ingress, App card, and optional KubeBlocks PostgreSQL stack from one reviewed template.
- **Kubernetes foundation**: Inspect workloads, Pods, PVCs, Ingresses, Jobs, events, and logs with `kubectl` or Canvas under your own namespace.
- **Pay-as-you-go resources**: Allocate CPU, memory, and storage for your actual clipping workload and review usage graphs before raising limits.
- **Persistent storage**: Keep accounts, creator workspaces, uploads, rendered clips, AI settings, and speech models across Pod replacements on two `1Gi` volumes.
- **Public HTTPS access**: Get a generated Sealos hostname, managed TLS certificate, HTTP-to-HTTPS redirect, upload-friendly body limits, and long proxy timeouts for video workflows.
- **Canvas operations**: View and adjust the StatefulSet, Pod, PVCs, Service, Ingress, and optional KubeBlocks Cluster from one visual workspace.
- **Sealos AI dialog**: Ask the built-in assistant to inspect resource state, events, logs, and storage utilization while troubleshooting.
- **Resource cards**: Resize the application, PostgreSQL cluster, or volumes and monitor CPU, memory, and disk trends from the Sealos console.
- **Optional managed PostgreSQL**: Keep the default SQLite branch for a lightweight single instance or enable KubeBlocks PostgreSQL 16.4 with one boolean input.

## Deployment Guide

1. Open the [PeakCut template](https://sealos.io/products/app-store/peakcut) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. Leave `enable_postgresql` disabled for SQLite or enable it for KubeBlocks PostgreSQL 16.4, and optionally fill `ai_provider`, `ai_models`, `ai_key`, and `ai_base_url`. Pulling the pinned image and passing the startup probe typically completes in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, `vn-data-<app-name>-0` and `vn-models-<app-name>-0` are `Bound`, and the Service, Ingress, and App entry exist. With PostgreSQL enabled, confirm the `<app-name>-pg` KubeBlocks Cluster is `Running` and the `<app-name>-pg-init` Job is `Completed`.
4. Inspect the public host, startup logs, and health endpoint:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
curl -sS "$BASE/healthz"
```

The health endpoint returns `{"ok":true}`. On the PostgreSQL branch, also check the Cluster and Job:

```bash
kubectl -n <namespace> get cluster <app-name>-pg
kubectl -n <namespace> get job <app-name>-pg-init
```

5. Open the App card or `$BASE/`. On the first visit, open `/signup` or follow the sign-up link from the landing page, enter a name, email address, and password of at least 8 characters, and submit **Create account**. The new account signs in automatically and opens `/app`.
6. Click **New streamer** in the sidebar, enter a YouTube, Twitch, or Kick channel link and a name, and click **Create workspace**. Use the sidebar to open Home, All videos, Streamers, Campaigns, Studio, Schedule, Styles, Settings, and the AI page.
7. To promote the account to administrator, run the server-side command from the Pod, then open `$BASE/admin`:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

Use `list` to review accounts and `revoke` to remove administrator access. `/admin` returns HTTP `404` for standard users.
8. Download the English speech model from Settings → Speech models → English → **Download**. Wait for the status to change to **Ready**, then verify both volumes:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  sh -lc 'df -h /data /models; du -sh /data /models'
```

The installed English model uses about `631MiB` in `/models`, and `/data` returns to a few megabytes after the temporary archive is removed. Keep at least roughly `500MiB` free on `/data` before starting the first download.
9. Open the AI page from the sidebar. Select the provider, enter the model ID and API key, and save the configuration. With `ai_provider=custom`, also enter `ai_base_url`. The page reports **Not set up** and blocks clip creation until a working provider and key are configured. The validation deployment verified the AI configuration page without submitting a live provider key.
10. When finished, delete the Sealos Instance and any retained PVCs you no longer need. On the PostgreSQL branch, also remove the KubeBlocks Cluster, initialization Job, and RBAC resources:

```bash
kubectl -n <namespace> delete pvc vn-data-<app-name>-0 vn-models-<app-name>-0
kubectl -n <namespace> delete cluster <app-name>-pg
kubectl -n <namespace> delete job <app-name>-pg-init
kubectl -n <namespace> delete serviceaccount,role,rolebinding <app-name>-pg
```

Deleting a PVC permanently removes its data. The KubeBlocks Cluster uses `terminationPolicy: Delete`, so deleting it also removes its PostgreSQL storage.

## Accessing PeakCut and First Login

The public entry is `https://<app-host>.<Sealos domain>/`. PeakCut serves its landing page at `/`, signup at `/signup`, sign-in at `/login`, the main workspace at `/app`, the admin dashboard at `/admin`, and a health check at `/healthz`.

The template ships no default username, password, or pre-created account. `PEAKCUT_ACCOUNTS=1` enables open registration, and every new account starts as a standard user. The first email address registered does not become an administrator automatically.

1. Open the App card or `$BASE/signup`.
2. Enter a display name, a valid email address, and a password between 8 and 200 characters, then click **Create account**.
3. With the default template settings, `PEAKCUT_VERIFY_EMAIL` is unset and the account signs in immediately. The Name, Email, account type, and member-since values appear under Settings → Profile.
4. To grant administrator access, run the server-side command against the running Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

5. Reload the page and open `$BASE/admin`. Administrators see Overview, Users, Feedback, and Activity. Standard accounts receive HTTP `404` at `/admin`, and no web request can change an account role.
6. Existing accounts sign in at `/login` with their email address and password.

Password recovery requires SMTP, and this template exposes no SMTP inputs. Upstream suppresses reset links from Pod logs when `PEAKCUT_PUBLIC_URL` uses HTTPS, logging only that email is not configured. To enable self-service reset emails, customize the deployment with `PEAKCUT_SMTP_HOST`, `PEAKCUT_SMTP_PORT`, `PEAKCUT_SMTP_USER`, `PEAKCUT_SMTP_PASSWORD`, and `PEAKCUT_MAIL_FROM`, then restart the Pod. Without SMTP, create a new account when registration is open.

## Using PeakCut

- **Home**: Paste a supported video link or upload a file, choose a streamer and caption style, and click **Make clips**. PeakCut requires a configured AI provider before jobs or live recordings start.
- **Streamers**: Click **New streamer**, enter a channel link and name, and create a workspace. The validated workspace showed the Clips, Setup, and Campaign tabs and an **Offline** status for the test channel.
- **Styles**: Browse built-in caption styles such as Bounce, Hype, Clean, Box, Fill, One word, Minimal, Full screen, Podcast split, Streamer cam, Cam on top, Breaking, Sticker, Gamer, Cinematic, Talk show, Marker, Red box, Karaoke, Documentary, Money, Neon, and Viral, with **Copy** and **Make default** controls.
- **Campaigns**: Browse available clipping campaigns and use **Add to my campaigns** to track work.
- **Studio**: Open the clip editing area. A fresh deployment shows **No clips yet** until you configure AI and create clips or connect uploaded media.
- **Settings**: Profile, Security, Connected apps, Speech models, Storage, and Updates are available. Settings → Storage displays `/data`, free space, and the environment-controlled message because `PEAKCUT_DATA=/data`. Settings → Updates displays **Update checks are switched off on this copy** because `PEAKCUT_UPDATE_CHECK=0`.
- **AI**: Configure the provider, model ID, and API key for all accounts on the deployment. The template defaults to Gemini with `gemini-2.5-flash`. The page displays AI calls, tokens, per-day charts, and recent activity; the **Not set up** state keeps clip creation blocked.
- **Admin dashboard**: After promotion, `/admin` reports accounts, email status, disk and memory availability, processor usage, AI calls, signups, and recent administrator actions. Administrators can inspect user account state but do not gain access to other users' videos or clips.
- **Posting integrations**: YouTube, Instagram, TikTok, X, LinkedIn, and Threads require your own developer applications and OAuth credentials. The template does not preconfigure these integrations.

Live validation verified the dashboard pages, creator creation, administrator access, the English speech-model download, and local transcription. The downloaded English model was tested with a `5.22`-second WAV and returned `16` words in `3.94` seconds on the final `3` CPU profile. The template's AI configuration page was verified with no key configured, and real AI clip generation remains dependent on your own provider credentials.

## Data, Backup, and Recovery

The default SQLite deployment stores all mutable application data in `/data` on `vn-data-<app-name>-0`:

- `/data/peakcut.db`, `/data/peakcut.db-wal`, and `/data/peakcut.db-shm` hold accounts, sessions, AI usage, feedback, notices, and administrator audit entries.
- `/data/users/<user-id>` holds each user's videos, clips, live recordings, creators, and connected-account data.
- `/data/fonts` holds caption fonts copied at startup, and `/data/tmp` holds temporary files such as the first speech-model archive.
- `/data/ai.json` stores the AI provider, model IDs, base URL, and API key when saved from the AI page.
- `/models` on `vn-models-<app-name>-0` stores the installed English speech model (`631MiB` in validation) and any additional language models.

PostgreSQL deployments keep accounts, sessions, usage, feedback, notices, and admin logs in the KubeBlocks `peakcut` database while `/data` continues to store user media, fonts, temporary files, and AI settings.

For a consistent live SQLite backup, use SQLite's online backup API inside the running Pod, copy the snapshot out, and remove the temporary copy:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -c 'import sqlite3; s=sqlite3.connect("/data/peakcut.db"); d=sqlite3.connect("/data/peakcut-backup.db"); s.backup(d); d.close(); s.close()'
kubectl -n <namespace> cp <app-name>-0:/data/peakcut-backup.db ./peakcut-backup.db
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- rm -f /data/peakcut-backup.db
```

Also snapshot or back up the `/data` volume for user media and `/models` if you want to avoid downloading the speech model again. For PostgreSQL branches, use KubeBlocks backups or connect to the database using values from `<app-name>-pg-conn-credential` and run `pg_dump` against the `peakcut` database. Back up the database and `/data` together so account records and user media stay aligned.

To restore, redeploy with the same app name or create matching PVCs and PostgreSQL resources, stop the workload, restore the database and volumes, and start the Pod again. Validate ownership and file permissions after restoring because the application runs as UID/GID `1000:1000`.

Deleting the Sealos Instance removes the StatefulSet and Pod, while generated PVCs remain until deleted. Deleting `vn-data-<app-name>-0` permanently removes accounts, uploads, and clips; deleting `vn-models-<app-name>-0` removes installed speech models. Deleting the KubeBlocks Cluster permanently removes the PostgreSQL volume under `terminationPolicy: Delete`.

## Scaling

This template runs exactly one StatefulSet replica, with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, and `spec.replicas: 1`. The application keeps video job queues, live recordings, and in-process schedulers inside one Pod; upstream explicitly warns against starting a second PeakCut process against the same data. The default SQLite database supports one writer, both application volumes are ReadWriteOnce, and the PostgreSQL branch still uses a single application replica in this template. Keep one replica and scale vertically.

Adjust CPU and memory through the StatefulSet resource card in Canvas or by editing the StatefulSet resources. The validated profile starts at `300m` CPU / `204Mi` memory requests with `3` CPU / `2048Mi` memory limits. After any resource change, replace the Pod and sample for at least 60 seconds while installing a model or transcribing a sample clip: target CPU usage below `70%` of the limit, CFS throttling below `10%`, zero OOM kills, and zero restarts. A `2` CPU limit failed the cold-start headroom check in validation, and `2048Mi` covers the measured `1728.8MiB` transcription peak. Upstream advises `8+` CPU cores, `16 GB` RAM, and `200+ GB` disk for a server shared by several active users; raise the concurrency variables such as `PEAKCUT_JOB_WORKERS`, `PEAKCUT_LIVE_RENDER_WORKERS`, `PEAKCUT_MAX_LIVE`, and `PEAKCUT_ASR_COPIES` only after measuring the larger resources.

The PostgreSQL branch uses one PostgreSQL replica with `500m` CPU / `512Mi` memory limits. Resize the KubeBlocks Cluster resource card independently when database load grows. The template does not deploy a database HA topology or horizontal application scaling.

Both application volumes start at `1Gi`. Expand `vn-data-<app-name>-0` through Canvas or customize the `volumeClaimTemplates` storage request when videos, clips, recordings, or temporary archives grow. Expand `vn-models-<app-name>-0` before adding additional speech languages; English alone measured `631MiB`. Because `PEAKCUT_DATA=/data` and `PEAKCUT_MODELS=/models` are fixed by the template, changing storage in Settings cannot relocate these paths. Back up data before resizing or replacing a volume.

## Troubleshooting

### Pod Is OOMKilled or Throttled During Model Installation and Transcription

**Symptoms:** The StatefulSet stays `0/1`, restarts increase, `kubectl describe pod` reports `Reason: OOMKilled` with exit code `137`, transcriptions slow down sharply, or cgroup sampling shows repeated throttling.

**Cause and fix:** Model installation and speech recognition are the heaviest CPU and memory paths. Validation measured a `2.1750`-core cold-start burst with `12.97%` CFS throttling under `2` CPU, and a `1728.8MiB` memory peak during English transcription. Restore the validated `3` CPU / `2048Mi` limits and `300m` / `204Mi` requests, then replace the Pod:

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -40
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> exec <app-name>-0 -- cat /sys/fs/cgroup/memory.events
```

### English Speech Model Download Fails with No Space Left on Device

**Symptoms:** Settings → Speech models stays at `Downloading 99%`, shows an `ENOSPC` or `No space left on device` error, or `/models` and `/data` approach capacity at the same time.

**Cause and fix:** The first English install downloads roughly `460MiB` into `/data/tmp`, extracts `631MiB` into `/models`, and then removes the archive. Keep both `1Gi` PVCs bound and preserve the template's `TMPDIR=/data/tmp` and `PEAKCUT_MODELS=/models` paths. Check usage and retry:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  sh -lc 'df -h /data /models; du -sh /data /models /data/tmp'
```

Remove stale `/data/tmp/speech-model-en*` files only while no download is active, then start **Download** again. Increasing both PVCs is required when you need more speech languages or large video libraries.

### PostgreSQL Branch Stays in Init:0/1 or pg-init Job Fails

**Symptoms:** The application Pod remains in `PodInitializing` or `Init:0/1`, `wait-for-postgresql` keeps retrying, the KubeBlocks Cluster does not reach `Running`, or `<app-name>-pg-init` reports failed attempts.

**Cause and fix:** Confirm cluster capacity, operator status, the generated connection Secret, and Job logs. The PostgreSQL branch adds a `1Gi` database volume and a `500m` / `512Mi` cluster limit:

```bash
kubectl -n <namespace> get cluster <app-name>-pg
kubectl -n <namespace> get job <app-name>-pg-init
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=100
kubectl -n <namespace> get secret <app-name>-pg-conn-credential
```

Wait up to five minutes for KubeBlocks to create the PostgreSQL primary and its Secret. If the Cluster stays `Creating` or `Stopped`, check KubeBlocks operator health and namespace quota, then recreate the optional branch after freeing `1Gi` of storage and `0.5` CPU.

### Admin Dashboard Returns 404 or an Account Cannot Become Admin

**Symptoms:** `$BASE/admin` returns HTTP `404`, the sidebar hides **Admin dashboard**, or there is no role selector in Settings.

**Cause and fix:** Every signup is a standard user, and only the server-side command changes `is_admin`. The account must exist before promotion:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin list
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- \
  python -m studio.admin grant you@example.com
```

Reload the dashboard after promotion. Use `revoke you@example.com` to remove the role.

### Password Reset Reports Success but No Email Arrives

**Symptoms:** **Forgot password** accepts the address, the UI reports a generic success message, and the inbox and Pod logs contain no reset link.

**Cause and fix:** The template configures no SMTP service. For HTTPS deployments, upstream logs only `Email not set up, so nothing was sent` and keeps reset links out of the Pod log. Configure `PEAKCUT_SMTP_HOST`, `PEAKCUT_SMTP_PORT`, `PEAKCUT_SMTP_USER`, `PEAKCUT_SMTP_PASSWORD`, and `PEAKCUT_MAIL_FROM` in a customized deployment, restart the Pod, and request a new one-hour reset link. While signup remains open, creating a fresh account is the fallback when SMTP is unavailable.

### AI Page Shows Not Set Up and Clip Actions Stay Disabled

**Symptoms:** The sidebar shows **AI Not set up**, Home displays **No AI key is set**, **Make clips** remains disabled, or live recording does not start.

**Cause and fix:** PeakCut requires a provider, model ID, and valid key before clip generation. Fill `ai_provider`, `ai_models`, and `ai_key` in the template, or save them on the AI page. Use `ai_base_url` only with a `custom` OpenAI-compatible endpoint. Settings saved from the dashboard override the template environment through `/data/ai.json`. Check that the AI page leaves the **Not set up** state, then test with a small video.

### YouTube Links Fail from a Data-Center IP Address

**Symptoms:** A YouTube link fails while direct uploads and Twitch or Kick links work, and logs mention YouTube asking the server to confirm it is not a bot.

**Cause and fix:** YouTube can block data-center addresses. Download the video from a permitted location and upload it to PeakCut, use another supported link source, or configure upstream `PEAKCUT_YT_PROXIES` in a custom deployment. Confirm you have rights to download, clip, and post the video.

### Public URL Returns 502/503/504 or Uploads Stop on the 1Gi Volume

**Symptoms:** The App URL returns gateway errors, the Pod stays Pending, a PVC remains unbound, or PeakCut stops accepting uploads because free disk is below the threshold.

**Cause and fix:** Check Pod readiness, PVC binding, Service endpoints, Ingress TLS, and namespace quota. `PEAKCUT_MIN_FREE_DISK_GB=0.2` pauses new work when `/data` approaches full, so inspect volume usage and expand or clean up `/data`:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get svc,endpoints,ingress,pvc | grep <app-name>
kubectl -n <namespace> exec statefulset/<app-name> -c <app-name> -- df -h /data /models
```

For upstream product behavior, see the [PeakCut README](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/README.md) and [PeakCut issues](https://github.com/haziqahmedqasmi/PeakCut/issues). For platform help, see [Sealos documentation](https://sealos.io/docs).

## License

PeakCut is licensed under the [MIT License](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/LICENSE). The PeakCut name and logo are covered by the upstream [TRADEMARKS.md](https://github.com/haziqahmedqasmi/PeakCut/blob/e1813d8f3bacd238dabcbabd6851e52ec6ed4c59/TRADEMARKS.md). Bundled caption fonts carry SIL Open Font License notices in `studio/fonts`, emoji assets carry their own license, and NVIDIA speech models are distributed under CC-BY-4.0. Python, FFmpeg, Deno, PostgreSQL, and other container components remain subject to their own licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
