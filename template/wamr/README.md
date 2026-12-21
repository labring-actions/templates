# Deploy and Host WAMR on Sealos

WAMR is a self-hosted WhatsApp media-request bot that turns natural-language movie and TV conversations into requests for Radarr, Sonarr, or Overseerr. This Sealos template runs the digest-pinned `1.8.2` image as one hardened StatefulSet with persistent SQLite storage, an initial-run administrator wizard, encrypted credentials, single-use backup codes, and a generated public HTTPS endpoint.

![WAMR GitHub repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/wamr/website-screenshot.webp)

## About Hosting WAMR

The template deploys `ghcr.io/techieanant/wamr:1.8.2@sha256:3fec89573a326c6acb4c358222473d307f1f67d27e6d22c4974894b1093f718c` as a single-replica StatefulSet. Two init containers prepare the persistent volume: `init-wamr-secrets` creates the directory layout and generates durable 64-character hexadecimal `JWT_SECRET` and `ENCRYPTION_KEY` files, and `migrate-wamr-db` runs the compiled SQLite migrator with up to three passes to absorb the upstream `v1.8.2` migration ordering defect on a fresh database. The main container exports those secrets and `exec`s the official `/docker-entrypoint.sh`. One `1Gi` ReadWriteOnce volume on `openebs-backup` stores `/app/data/wamr.db`, Baileys session files under `/app/.baileys_auth`, temporary runtime files, and the generated secret files under `/opt/wamr-secrets`. A ClusterIP Service, root TLS Ingress, and Sealos App entry publish the generated HTTPS address.

Live validation on 2026-12-22 confirmed first-run administrator setup, login, the Dashboard, WhatsApp, Services, Requests, Contacts, Broadcasts, and Settings pages, contact creation and quota updates, media-service configuration, scheduled broadcast creation and cancellation, settings export, backup-code regeneration, password reset through `/reset-password`, login with the new password, and persistence across three StatefulSet rollouts. The final `3` CPU / `128Mi` profile passed 64 HTTP checks and 87.91 seconds of readiness with a `92.23Mi` memory peak, `0/273` throttled CFS periods, zero OOM kills, zero restarts, and zero readiness flaps.

WAMR connects outward to WhatsApp Web through Baileys and to configured Radarr, Sonarr, or Overseerr servers. The Sealos test namespace could start the WhatsApp client, but outbound WhatsApp WebSocket connectivity returned HTTP `408` / `WebSocket Error ()` before a QR code appeared; the client was then disconnected cleanly and its temporary session files were removed. Real WhatsApp companion pairing and end-to-end media submission require outbound connectivity to WhatsApp Web and valid credentials for a reachable media server. Upstream provides no standalone product website, so the template screenshot uses the official GitHub repository overview in English.

## Common Use Cases

- **Household media requests**: Let family members ask for a movie or TV show in WhatsApp and route the request into an existing media automation stack.
- **Private media automation**: Connect Radarr for movies, Sonarr for television, or a unified Seerr/Overseerr instance with encrypted API credentials.
- **Approval-based sharing**: Review incoming requests, approve or reject pending items, retry failed submissions, and keep a request history.
- **Contact and quota management**: Store named contacts, attach per-contact request quotas, and control who can submit requests.
- **Targeted announcements**: Send one-time or recurring broadcasts to selected contacts with `{name}` personalization and configurable pacing.

## Dependencies for WAMR Hosting

- A Sealos namespace with capacity for one StatefulSet, one application container, two short-lived init containers, and one `1Gi` ReadWriteOnce persistent volume. The validated profile uses requests of `300m` CPU and `12Mi` memory with limits of `3` CPU and `128Mi` memory.
- A modern desktop or mobile browser with JavaScript enabled for the React administration console.
- No required deployment inputs. The template generates `app_name` and `app_host`; both default to `wamr-${{ random(8) }}`.
- Durable template-managed secrets in the `1Gi` volume. On first boot, `init-wamr-secrets` creates `/data/.secrets/jwt_secret` and `/data/.secrets/encryption_key`, exposed to the containers as `/opt/wamr-secrets`. Preserve these files with the database when recreating the deployment.
- No external PostgreSQL, MySQL, MongoDB, Redis, message broker, or object storage bucket is required. SQLite is embedded in `/app/data/wamr.db`.
- Outbound HTTPS and WebSocket connectivity to WhatsApp Web for real QR pairing and message processing, plus network access to every configured Radarr, Sonarr, or Overseerr base URL. Outbound access is also needed for poster and metadata calls made through your configured media services.

### Deployment Dependencies

- [WAMR GitHub repository](https://github.com/techieanant/wamr) — Source code, releases, issue tracker, and security policy.
- [WAMR v1.8.2 README](https://github.com/techieanant/wamr/blob/v1.8.2/README.md) — Product scope, features, supported integrations, and development commands.
- [WAMR deployment guide](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md) — Docker Compose production deployment, environment variables, and first-run setup.
- [WAMR environment reference](https://github.com/techieanant/wamr/blob/v1.8.2/ENVIRONMENT.md) — Configuration variables, defaults, and operational settings.
- [Official Dockerfile](https://github.com/techieanant/wamr/blob/v1.8.2/Dockerfile) — Combined frontend and backend production image build.
- [Production Docker Compose](https://github.com/techieanant/wamr/blob/v1.8.2/docker-compose.prod.yml) — Upstream single-service layout, port `9000`, and persistent `/app/data` and `/app/.baileys_auth` paths.
- [GHCR container package](https://github.com/techieanant/wamr/pkgs/container/wamr) — Published WAMR image tags and digests.
- [Release v1.8.2](https://github.com/techieanant/wamr/releases/tag/v1.8.2) — Pinned upstream release notes.
- [Security policy](https://github.com/techieanant/wamr/blob/v1.8.2/SECURITY.md) — Vulnerability reporting and security expectations.
- [GitHub issues](https://github.com/techieanant/wamr/issues) — Bug reports and upstream community support.
- [Sealos documentation](https://sealos.io/docs) — Workspace, Canvas, App Store, and Kubernetes operations guidance.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/wamr`)**: Declares the WAMR title, GitHub repository URL, author `techieanant`, bilingual descriptions and README links, square icon, screenshot, `tool` category, and generated `app_name` and `app_host` defaults.
- **ConfigMap (`${{ defaults.app_name }}`)**: Provides three shell scripts: `vn-optvn-wamrvn-initvn-secretsvn-sh` for directory and secret bootstrap, `vn-optvn-wamrvn-migratevn-dbvn-sh` for resilient migration retries, and `vn-optvn-wamrvn-startvn-sh` for validated secret export and `exec /docker-entrypoint.sh`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It disables ServiceAccount token mounting, runs as UID/GID `1000:1000` with `fsGroup: 1000` and `OnRootMismatch`, enables `RuntimeDefault` seccomp, and drops all Linux capabilities.
- **Init container `init-wamr-secrets`**: Mounts the volume at `/data`, creates `data`, `baileys`, `tmp`, and `.secrets` (`0700`), generates 64-character lowercase hexadecimal secret files atomically from `/dev/urandom`, validates their length and format, and applies mode `0600`. When `/data/data/wamr.db` already exists without `/data/.secrets/encryption_key`, it exits with an error instead of creating a new key.
- **Init container `migrate-wamr-db`**: Runs in `/app` with `NODE_ENV=production`, `DATABASE_PATH=/app/data/wamr.db`, `HOME=/tmp`, and `TMPDIR=/tmp`. It executes `node dist/database/migrate.js` up to three times, waiting one second between attempts, so the fresh-database ordering issue between migrations `0019_add_reply_jid_columns.sql` and `0020_add_broadcasts.sql` resolves automatically.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned WAMR image through `/bin/sh -c 'exec /bin/sh /opt/wamr/start.sh'`, reads and validates `JWT_SECRET` and `ENCRYPTION_KEY`, exports them, and replaces itself with the official `/docker-entrypoint.sh`. The server listens on port `9000` and serves the React console, REST API, and Socket.IO real-time events.
- **Persistent volume claim (`vn-data`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and `value: "1"`, supplies all persistent state. Its `data` subdirectory mounts at `/app/data`, `baileys` at `/app/.baileys_auth`, `tmp` at `/tmp`, and `.secrets` read-only at `/opt/wamr-secrets`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards it to container port `http` (`9000`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, `32m` request bodies, 64k client and proxy buffers, 64k header buffers with four 128k large header buffers, 300-second proxy read/send timeouts, and 30-day caching for JS, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `WAMR` with `displayType: normal`, the generated HTTPS URL, and the template logo.
- **Runtime inventory**: One StatefulSet, one application container, two init containers, one ConfigMap, one `1Gi` ReadWriteOnce volume claim, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no external database, cache, ObjectStorageBucket, Secret, Job, CronJob, sidecar, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: Both init containers and the main container use `ghcr.io/techieanant/wamr:1.8.2@sha256:3fec89573a326c6acb4c358222473d307f1f67d27e6d22c4974894b1093f718c` with `imagePullPolicy: IfNotPresent`, built from tag `v1.8.2` at commit `e95ad4219a674e413856fd96757692112a415b4e`.
- **Generated names**: `app_name` and `app_host` default to `wamr-${{ random(8) }}`. The Ingress and App publish `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Runtime secrets**: No credentials are required as deployment inputs. `init-wamr-secrets` generates 32 random bytes as 64 lowercase hex characters for `jwt_secret` and `encryption_key`, stores them under `.secrets` on the volume, and exposes them read-only at `/opt/wamr-secrets`. The start wrapper verifies both files, exports `JWT_SECRET` and `ENCRYPTION_KEY`, and `exec`s the official entrypoint.
- **Startup and migration flow**: The official `/docker-entrypoint.sh` performs its idempotent startup sequence after the init containers finish. The `migrate-wamr-db` pre-pass retries the compiled migrator so a fresh database survives upstream `0019_add_reply_jid_columns.sql` referencing `broadcast_recipients` before `0020_add_broadcasts.sql` creates it. On the retry, the migrator recognizes the already-added columns and applies the remaining migrations through `0024_add_webauthn_credentials.sql`.
- **Runtime environment**: `NODE_ENV=production`, `PORT=9000`, `DATABASE_PATH=/app/data/wamr.db`, `WHATSAPP_SESSION_PATH=/app/.baileys_auth`, `CORS_ORIGIN=https://<app_host>.<SEALOS_CLOUD_DOMAIN>`, `HOME=/tmp`, `TMPDIR=/tmp`, `XDG_CACHE_HOME=/tmp/.cache`, `npm_config_cache=/tmp/.npm`, `LOG_LEVEL=info`, `LOG_PRETTY=false`, and `TZ=Asia/Shanghai`.
- **Persistence layout**: The volume stores the SQLite database at `/app/data/wamr.db`, WhatsApp Web session files under `/app/.baileys_auth`, temporary files under `/tmp`, and the secret files at `/opt/wamr-secrets/{jwt_secret,encryption_key}`. Contact phone numbers use an encrypted storage column that is decrypted for the authenticated administration console.
- **First-boot behavior**: A fresh database reports `{"success":true,"data":{"isComplete":false}}` from `GET /api/setup/status`, and the root route redirects to `/setup`. The wizard accepts a username of at least 3 characters and a password of at least 4 characters, creates the administrator, marks setup complete, and generates five single-use backup codes. No `ADMIN_USERNAME`, `ADMIN_PASSWORD`, or public signup flow is enabled by the template.
- **Backup-code behavior**: Both the setup API and `/reset-password` accept a code in `XXXX-XXXX-XX` format and normalize case and hyphens. A successful reset consumes the code and leaves four usable codes; live validation confirmed the count dropped from `5` to `4`. The Settings dialog regenerates a complete set of five codes after confirming the current administrator password and invalidates the old set.
- **Authentication**: Browser login sends `POST /api/auth/login` with `{"username":"...","password":"..."}` and receives an HTTP-only `wamr-auth-token` cookie with `SameSite=Strict`, a 24-hour lifetime, and `Secure` when served over HTTPS. Unauthenticated `GET /api/auth/me` returns HTTP `401`. The username cannot be changed later, and the interface manages one administrator account with no public user registration or emailed password-reset flow. Password changes in Settings require at least 8 characters.
- **Media-service credentials**: Service API keys are encrypted with `ENCRYPTION_KEY` and never returned by `GET /api/services`; the list exposes only `hasApiKey: true`. `GET /api/settings/export` omits API keys, WhatsApp session data, and broadcasts; `GET /api/broadcasts/export` exports the broadcast history separately.
- **Health probes**: Startup, readiness, and liveness call `GET /health` on named port `http`. Startup runs every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 6; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Public routes verified**: `/`, `/setup`, `/login`, `/reset-password`, `/dashboard`, `/whatsapp`, `/services`, `/requests`, `/contacts`, `/broadcasts`, and `/settings` serve the console; `/health` returns HTTP `200`; `/api/setup/status` reports setup state; `/api/auth/me` returns `401` without a session; `/api/services`, `/api/contacts`, `/api/broadcasts`, `/api/requests`, `/api/settings`, and `/api/whatsapp/status` require the session cookie. An unknown API route returned HTTP `404`.
- **Ingress behavior**: The root Prefix route publishes the console and API on HTTPS, permits `32m` request bodies, uses 300-second proxy timeouts for long-lived WebSocket sessions, and caches static JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Security context**: The Pod and all containers run as non-root UID/GID `1000:1000`, use `fsGroup: 1000` with `fsGroupChangePolicy: OnRootMismatch`, set `readOnlyRootFilesystem: true`, disable privilege escalation, drop all Linux capabilities, and enable `RuntimeDefault` seccomp.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| WAMR container (`${{ defaults.app_name }}`) | 300m | 3 | 12Mi | 128Mi | Shared `1Gi` ReadWriteOnce claim on `openebs-backup` mounted at `/app/data`, `/app/.baileys_auth`, `/tmp`, and read-only `/opt/wamr-secrets` |
| `init-wamr-secrets` init container | 50m | 500m | 12Mi | 128Mi | Shared `1Gi` claim at `/data`; creates `data`, `baileys`, `tmp`, and `.secrets` |
| `migrate-wamr-db` init container | 50m | 500m | 12Mi | 128Mi | Shared `1Gi` claim at `/app/data`, `/tmp`, and read-only `/opt/wamr-secrets` |

Live tuning on 2026-12-22 used fresh StatefulSet rollouts, real API actions, and container cgroup sampling. Memory stayed below `93Mi` across every candidate with zero OOM kills, so the lowest ladder tier `128Mi` passed. At `1` CPU / `128Mi`, the first startup sample averaged `1.2619` cores and the sampled peak reached `1.0454` cores against the `1`-CPU limit, failing the 70% headroom rule. At `2` CPU / `128Mi`, the first startup sample averaged `1.5565` cores (`77.8%`), still above 70%. The final `3` CPU / `128Mi` profile averaged `1.7982` cores (`59.9%`) in the first startup sample, peaked at `1.0135` cores (`33.8%`) in sampled steady intervals, used `92.23Mi` memory, recorded `0/273` throttled CFS periods, and passed 64 API checks and 87.91 seconds after Ready with zero OOM kills, zero restarts, and zero readiness flaps. Both init containers completed cold start at `500m` CPU / `128Mi` memory with `50m` / `12Mi` requests and zero restarts. Raise memory to `256Mi` or higher for large request histories, frequent WhatsApp synchronization, or many stored contacts and broadcasts.

## Why Deploy WAMR on Sealos?

- **One-click hardened deployment**: Create the StatefulSet, bootstrap ConfigMap, persistent volume, Service, TLS Ingress, and App entry from one reviewable template.
- **Durable sessions and data**: SQLite, WhatsApp session files, and generated secret files live together on the `1Gi` persistent volume and survive Pod replacements.
- **Recoverable administrator access**: Five single-use backup codes and a reset page provide an offline password-recovery path without email infrastructure.
- **Encrypted integration credentials**: Contact phone numbers and Radarr, Sonarr, or Overseerr API keys remain encrypted at rest with a durable generated key.
- **Automatic public HTTPS**: Receive a generated TLS hostname and App Store card with HTTP-to-HTTPS redirects and WebSocket-friendly timeouts.
- **Measured resource baseline**: Start from validated `300m` / `12Mi` requests and `3` CPU / `128Mi` limits that keep startup and steady-state CPU below 70% with zero CFS throttling.
- **Zero external infrastructure**: Run the complete application with embedded SQLite, with no separate database, cache, queue, or object-storage service to operate.
- **Kubernetes, Canvas, and pay-as-you-go growth**: Inspect workloads, logs, events, and resource cards in Canvas, use `kubectl`, adjust CPU or memory vertically, and grow the persistent volume as history accumulates.
- **Open-source control**: Run the MIT-licensed bot on infrastructure you own and connect only the media services you choose.

## Deployment Guide

1. Open the [WAMR template](https://sealos.io/products/app-store/wamr) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`; the template has no required user inputs. Pulling the pinned image, running both init containers, and passing the probes typically takes 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, both init containers report `Completed`, the `vn-data-<app-name>-0` PVC is `Bound`, and the ConfigMap, Service, Ingress, and App entry exist.
4. Inspect the init and application logs and confirm the secret files, migration result, and database listener start cleanly:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,configmap,svc,ingress | grep <app-name>
kubectl -n <namespace> logs <app-name>-0 -c init-wamr-secrets --tail=80
kubectl -n <namespace> logs <app-name>-0 -c migrate-wamr-db --tail=120
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=120
```

5. Confirm the public endpoint, first-run state, and authentication gate:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -fsS "$BASE/health"
curl -fsS "$BASE/api/setup/status"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/auth/me"
```

The expected results are HTTP `200`, `{"success":true,"data":{"isComplete":false}}` on a fresh database, and HTTP `401` for `/api/auth/me`.

6. Open the App card or `https://<app-host>.<Sealos domain>/setup`. Choose an administrator username of at least 3 characters and a strong password of at least 8 characters, then submit **Complete Setup**.
7. Sign in at `/login`. Open **Settings**, locate **Backup Codes**, enter the current password, and click **Generate New Codes**. Store all five single-use codes securely; live testing showed the setup wizard redirects directly to `/login`, so this step guarantees you receive the current set.
8. Open **Services**, click **Add Service**, and configure Radarr, Sonarr, or Seerr/Overseerr with a reachable base URL and API key. Use **Test Connection** and load quality profiles or root folders for Radarr and Sonarr. Add a contact under **Contacts** and verify it appears in the list.
9. Open **WhatsApp**, click **Connect WhatsApp**, and scan the displayed QR code with the WhatsApp mobile app. Pairing requires outbound HTTPS/WebSocket access from the Pod to WhatsApp Web. When connected, send a small test request and confirm it appears on **Requests**.
10. Create a scheduled broadcast for a future date and confirm its status under **Broadcasts**. Restart the Pod and verify the administrator account, contacts, service settings, and backup-code count remain intact.
11. When finished, delete the Instance and verify that the derived `vn-data-<app-name>-0` PVC is also removed after exporting any data you need.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. On a fresh database, the application redirects to `/setup` and reports `isComplete: false` from `/api/setup/status`.

1. Open `/setup` and enter the first administrator username and password. The username must contain at least 3 characters, and the setup endpoint accepts passwords of at least 4 characters; choose a strong password of at least 8 characters to match the Settings change-password rule.
2. Submit **Complete Setup**. The administrator account is stored in `/app/data/wamr.db`, setup is marked complete, the username becomes permanent, and five single-use backup codes are generated.
3. If the browser arrives on `/login` without displaying the backup codes, sign in normally and open **Settings → Backup Codes**. Confirm the current password and click **Generate New Codes** to display and save a fresh set of five codes.
4. Password recovery uses `/reset-password` (linked as **Forgot password? Use backup code** on the login page). Enter one `XXXX-XXXX-XX` code and a new password, then sign in with the new password. Each code is consumed on use; live validation confirmed the remaining count changed from `5` to `4`.
5. There are no default credentials, environment-injected administrator accounts, public sign-up routes after setup, additional administrator management screens, or email password-reset flows. Protect the administrator password and keep offline copies of the unused backup codes.
6. Settings also lets you change the account password (minimum 8 characters), sign out, and manage passkey registration. Changing the password keeps the existing backup-code set; regenerate codes if you suspect they were exposed.
7. Browser sessions use the HTTP-only `wamr-auth-token` cookie and last 24 hours. Rotating `/opt/wamr-secrets/jwt_secret` invalidates existing sessions, and changing `/opt/wamr-secrets/encryption_key` makes encrypted contact phones and service API keys unreadable.

Live browser validation completed first-run setup, login, every sidebar page, contact create/update/quota/delete, service create/list/update/delete, scheduled broadcast create/cancel/delete, settings update and export, backup-code regeneration, password reset through `/reset-password`, login with the reset password, restoration of the original password, and persistence across three StatefulSet rollouts. External WhatsApp pairing and real Radarr, Sonarr, or Overseerr requests were not completed in the test namespace because WhatsApp WebSocket connectivity timed out and no real media-server credentials were available.

## Using WAMR

### Dashboard and Requests

The Dashboard displays WhatsApp connection status, configured versus active services, and counters for total, approved, failed, and pending requests. The **Requests** page lists requests with filters for status, media type, date range, and free-text search. Once WhatsApp and a media service are connected, the backend exposes approval, rejection, retry, status update, and delete actions for incoming requests, along with request history and audit data.

### WhatsApp Connection

Open **WhatsApp** and click **Connect WhatsApp**. The backend initializes a Baileys session, emits status changes and a QR code over Socket.IO, and remains in the `Connecting` state until the QR code appears or the connection attempt times out. Scan the QR code from the linked-device screen in WhatsApp. Session credentials are stored under `/app/.baileys_auth` and reused on restart. **Disconnect** logs out of WhatsApp and clears the saved session files; **Reset WhatsApp Session** forces a fresh QR scan.

During live testing, clicking the connection flow moved the interface to `Connecting` and logged `No existing session found, will need QR code scan`, followed by `WebSocket Error ()` with status code `408`. The Pod stayed healthy, automatic reconnect attempts were bounded, and **Disconnect** returned the status to `Disconnected` and removed the temporary session files. Complete QR pairing requires an environment where the Pod can reach WhatsApp Web.

### Media Services

Open **Services** and click **Add Service** to configure a media backend:

- **Radarr**: supply name, base URL, API key, priority `1-5`, and maximum results. Click **Test Connection** to load quality profiles and root folders, then select them before saving.
- **Sonarr**: uses the same fields as Radarr and loads Sonarr quality profiles and root folders for selection.
- **Seerr (recommended)**: connect an Overseerr/Jellyseerr-compatible endpoint with base URL and API key. It manages its own Radarr and Sonarr routing, so quality profiles and root folders are not required.

Lower priority numbers are tried first. Use **Allow Insecure Certificates** only for a trusted self-signed endpoint. Service API keys are encrypted with `ENCRYPTION_KEY`; the API returns `hasApiKey: true` and omits the key from list and export responses. In live validation, saving a Seerr configuration returned HTTP `201`, the list exposed `hasApiKey: true`, `POST /api/services/test-connection` returned a clear `{"success":false,"message":"connect ECONNREFUSED 127.0.0.1:9"}` result for an intentionally unreachable local endpoint, and deletion returned HTTP `204`.

### Contacts, Quotas, and Broadcasts

Use **Contacts** to add a phone number and display name. The console shows a masked number (`******2026` in testing), decrypted values remain available to the authenticated administrator, and the API supports renaming, changing the phone number, deleting, setting a per-contact daily/weekly/monthly quota, removing a quota override, and resetting quota usage. A contact created through the browser appeared immediately in the table.

Use **Broadcasts** to compose a one-time or recurring message for selected contacts. Messages support the `{name}` personalization token, an optional label, a `4096`-character limit, scheduling time, throttle milliseconds, jitter milliseconds, and recurring patterns. Live validation created a scheduled one-time broadcast for `2030-01-01`, listed it, cancelled it, and deleted it. Actual delivery depends on a connected WhatsApp session.

### Settings, Recovery, and Export

**Settings** stores global request quotas, theme preference, poster delivery options, ability to send posters as view-once messages, and admin notification options. The page also provides change-password, sign-out, passkey registration, and backup-code regeneration. Live validation changed the global maximum requests from `5` to `6`, confirmed the update, and restored `5`.

`GET /api/settings/export` returns a versioned JSON document containing the WhatsApp connection metadata, service definitions, contacts, requests, and settings. It intentionally excludes service API keys and WhatsApp session credentials. `GET /api/broadcasts/export` separately exports broadcast parents, recurring children, recipients, and delivery counts. Store exported files securely because they can contain contact and request metadata.

## Persistent Storage and Backups

- **Volume**: One `1Gi` ReadWriteOnce claim `vn-data` on `openebs-backup`, with annotation `path: /data`, mounts its subdirectories into the Pod as `/app/data`, `/app/.baileys_auth`, `/tmp`, and read-only `/opt/wamr-secrets`.
- **Database**: `/app/data/wamr.db` stores the administrator account, password hash, backup-code hashes, WhatsApp connection settings, encrypted contacts and phone values, encrypted media-service credentials, request history, quotas, global settings, and migrations.
- **WhatsApp session**: `/app/.baileys_auth` stores the Baileys credentials and connection state. Back it up together with the database so a restored deployment remains paired.
- **Generated secrets**: `/opt/wamr-secrets/jwt_secret` signs browser sessions; `/opt/wamr-secrets/encryption_key` encrypts stored contact phones and API keys. Preserve both files with the database. The init container intentionally refuses to create a replacement key when a database already exists.
- **Restarts and upgrades**: Pod replacements and image updates reuse the same PVC. The init containers recreate missing directory structure, verify existing secrets, and re-run idempotent migrations before the official entrypoint starts the server.
- **Backup procedure**: Pause WhatsApp activity or snapshot the volume, then copy `/app/data/wamr.db`, `/app/.baileys_auth`, and `/opt/wamr-secrets` together. Also save `/api/settings/export` and `/api/broadcasts/export` if you need a portable JSON copy.
- **Deletion**: Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App entry, and ConfigMap. StatefulSet volume claim templates can leave `vn-data-<app-name>-0` behind; confirm and delete that PVC after exporting important data.

## Scaling

The template pins the StatefulSet to one replica through `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. The embedded SQLite database, ReadWriteOnce volume, single administrator account, and one Baileys WhatsApp session bind the application to one Pod; adding replicas would create competing SQLite writers and duplicate WhatsApp connections. No HorizontalPodAutoscaler is included.

Use Canvas resource cards or edit the StatefulSet resources vertically, changing CPU and memory one dimension at a time and waiting for a fresh Pod to become Ready. The validated starting profile is requests `300m` CPU and `12Mi` memory with limits `3` CPU and `128Mi` memory. At `1` CPU, cold start reached `1.0454` sampled cores and averaged `1.2619` cores in the first startup sample; at `2` CPU, the first startup sample still averaged `1.5565` cores (`77.8%`). Keep `3` CPU for cold starts and low-load production. The tested `128Mi` limit peaked at `92.23Mi`; raise memory to `256Mi` or higher for large contact lists, long request histories, frequent syncing, or large broadcast queues.

After every resource change, verify the Pod reaches Ready, complete login and two representative actions, check init and application logs, and observe at least 60 seconds with zero OOM kills, zero restarts, zero readiness flaps, CPU below 70% of the limit, and CFS throttling below 10%.

The initial `1Gi` claim comfortably stores a small personal deployment. If SQLite plus Baileys session files approach capacity, grow the volume through the StorageClass, or back up the data, create a larger claim, restore it, and update the StatefulSet. For independent administrators or separate WhatsApp accounts, deploy separate WAMR instances.

## Troubleshooting

### Setup Completes but Redirects to Login Before Showing Backup Codes

**Symptoms:** After submitting **Complete Setup**, the browser lands on `/login` and the five backup codes never appear on screen.

**Cause and fix:** Upstream `v1.8.2` navigates to `/login` when setup state changes, which interrupts the backup-code panel in live testing. Sign in with the administrator credentials you just created, open **Settings → Backup Codes**, enter the current password, and click **Generate New Codes**. Store the five new codes offline. If you are already locked out and have a saved code, open `/reset-password`, enter one `XXXX-XXXX-XX` code and a new password, then sign in. Each code works once.

### Startup Logs `no such table: broadcast_recipients` During Migration

**Symptoms:** `migrate-wamr-db` logs `SqliteError: no such table: broadcast_recipients` while applying `0019_add_reply_jid_columns.sql`, and a retry message appears before migrations complete.

**Cause and fix:** Upstream `v1.8.2` references the `broadcast_recipients` table in migration `0019` before migration `0020_add_broadcasts.sql` creates it. The template's init container runs the migrator up to three times; the second pass marks the partially applied `0019` migration as complete and applies `0020` through `0024`. A `Retrying WAMR database migration pass.` line with the first failure is expected on a fresh database. Persistent failures after three passes usually indicate volume permissions, a full volume, or a corrupted database; inspect the init log and PVC:

```bash
kubectl -n <namespace> logs <app-name>-0 -c migrate-wamr-db --tail=200
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get pvc vn-data-<app-name>-0
```

### Pod Exits with “Restore the original WAMR encryption key”

**Symptoms:** `init-wamr-secrets` fails before the application starts and logs `Restore the original WAMR encryption key before starting the existing database.`

**Cause and fix:** The volume contains `/app/data/wamr.db` but `/opt/wamr-secrets/encryption_key` is missing. Generating a new key would make stored service API keys and encrypted contact phones unreadable, so the template stops the rollout. Restore the original `.secrets/encryption_key` file alongside the database, or restore the full PVC snapshot. Keep `jwt_secret` and `encryption_key` in the same backup set as `wamr.db`.

### WhatsApp Stays in Connecting, QR Code Never Appears, or WebSocket Times Out

**Symptoms:** The WhatsApp page shows `Connecting` and `Waiting for QR code...`; logs contain `WebSocket Error ()`, status code `408`, and scheduled reconnect attempts.

**Cause and fix:** The Pod cannot establish an outbound HTTPS/WebSocket connection to WhatsApp Web. Confirm DNS and egress from the namespace to WhatsApp endpoints, check the system clock, and inspect logs:

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

Use **Disconnect** or **Reset WhatsApp Session** to clear a stale attempt, then click **Connect WhatsApp** again. In the Sealos validation namespace, outbound WhatsApp connectivity returned `408`, so real QR pairing was not completed there. A healthy deployment still serves the console and API while WhatsApp remains disconnected.

### Media Service Test Connection or Metadata Loading Fails

**Symptoms:** **Test Connection** shows `success:false`, Radarr or Sonarr cannot load quality profiles or root folders, or the application log reports `ECONNREFUSED`, timeout, or an authentication error.

**Cause and fix:** Confirm the base URL is reachable from inside the Pod, the API key is valid and complete, and the service type matches the server. Radarr and Sonarr require quality profile and root folder values loaded through **Test Connection**; Seerr requires only base URL and API key. Enable **Allow Insecure Certificates** only for a trusted self-signed endpoint. If the connection previously worked and now fails with decryption errors, verify that `.secrets/encryption_key` matches the key used when the service was saved. Check logs and test DNS/TLS from the namespace:

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200 | grep -E 'Overseerr|Radarr|Sonarr|connection'
```

For upstream behavior, see the [WAMR deployment guide](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md) and [GitHub issues](https://github.com/techieanant/wamr/issues).

### Pod Is OOMKilled or CPU-Throttled

**Symptoms:** Restart count rises, events show `OOMKilled` with exit code `137`, the UI stalls during startup or login, or cgroup metrics show sustained CFS throttling.

**Cause and fix:** Cold start runs secret generation, Node.js migrations, the official seed step, and server startup. `1` CPU and `2` CPU failed the startup headroom rule in live tests, while `128Mi` memory passed with a `92.23Mi` peak. Keep the validated `3` CPU / `128Mi` profile, and increase memory to `256Mi` or higher for larger databases or heavier concurrent use:

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events'
```

### Deleting an Instance Leaves the PVC Behind

**Symptoms:** The StatefulSet, Pod, Service, Ingress, ConfigMap, and App are removed, while `vn-data-<app-name>-0` remains in the namespace.

**Cause and fix:** Kubernetes does not delete StatefulSet `volumeClaimTemplates` with the workload. Back up `wamr.db`, `/app/.baileys_auth`, and `/opt/wamr-secrets` first, confirm the exact claim name, then delete the retained PVC when the data is no longer needed:

```bash
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
```

For further help, see the [WAMR README](https://github.com/techieanant/wamr/blob/v1.8.2/README.md), [WAMR deployment guide](https://github.com/techieanant/wamr/blob/v1.8.2/DEPLOYMENT.md), [GitHub issues](https://github.com/techieanant/wamr/issues), and [Sealos documentation](https://sealos.io/docs).

## License

WAMR is licensed under the [MIT License](https://github.com/techieanant/wamr/blob/v1.8.2/LICENSE). Copyright (c) 2025 Anant Upadhyay. This Sealos template follows the license of the `labring-actions/templates` repository; third-party libraries and container base images retain their own licenses.
