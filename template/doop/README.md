# Deploy and Host Doop on Sealos

Doop is a self-hosted multiplayer design canvas where humans and AI agents edit real HTML frames together in real time. This Sealos template runs the digest-pinned production image as a hardened single-replica StatefulSet, publishes HTTPS and WebSocket routes through two TLS Ingresses, stores data on a `1Gi` ReadWriteOnce volume with PGlite and local uploads by default, and offers optional KubeBlocks PostgreSQL 16.4 and private Sealos ObjectStorageBucket boolean inputs.

![Doop official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/doop/website-screenshot.webp)

## About Hosting Doop

Doop is an open-source design workspace built around shareable canvases and HTML frames. Frames render real markup inside sandboxed iframes, while the browser editor provides frames, shapes, vector paths, rich text, layers, pages, rulers, guides, zoom, clickable prototypes, comments, exports, and version history. Canvas rooms synchronize presence, cursors, edits, comments, and agent activity over a WebSocket endpoint, and the built-in MCP server lets Claude Code, Codex, Cursor, ChatGPT, or any other MCP client design under the account that authorized it. The built-in Doop Agent can run queued tasks on a model account that each user connects in Settings, and self-hosted deployments keep all canvas data on infrastructure you control.

Upstream publishes the product overview at `https://doop.design` and the source repository at `https://github.com/doop-design/doop`. The template image is built from upstream commit `2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b`, adds the `S3_FORCE_PATH_STYLE` environment toggle for Sealos object storage compatibility, and is pinned as `ghcr.io/yangchuansheng/doop:2f34f91-pathstyle@sha256:2fde1e2a7fbe909b8568a1c189b23066f3929b2b2806738d3e1ee43ab287d3dd`. The image runs the Node server on port `4400` as non-root UID/GID `1000` and includes Chromium for frame rendering. The default branch uses PGlite at `/app/data/pg` and local assets at `/app/data/assets`; enabling the optional inputs swaps those dependencies to KubeBlocks PostgreSQL 16.4 and a private Sealos ObjectStorageBucket.

Live validation on 2026-12-22 in Sealos namespace `ns-pt2kqczm` covered both branches with the final template. On the default PGlite and local-storage branch, email/password registration worked through `/api/auth/sign-up/email`, browser sign-in succeeded at `/auth`, the two-step onboarding questionnaire appeared on first login, and the canvas editor auto-saved a text layer over WebSocket that remained after page reload and after Pod replacement. Uploaded assets downloaded with a matching SHA-256 digest from `/app/data/assets`, the frame rendered as PNG through `/i/<frame-id>.png`, and the Pod retained PGlite and uploads across a fresh Pod. On the PostgreSQL and S3 branch, the KubeBlocks cluster and `pg-init` Job reached Ready, the private bucket rejected anonymous requests with HTTP `403`, uploads and frame renders passed, and the canvas persisted across a Pod replacement. With no SMTP configured, requesting a password reset returned HTTP `200` and printed a one-hour reset link to the Pod log. Pod logs contained only startup messages and the expected `ANTHROPIC_API_KEY` notice, with zero restarts and zero OOM kills at the final resource profile.

## Common Use Cases

- **Human and AI collaborative design**: Invite teammates and connect coding agents over MCP so everyone edits the same live canvas and sees cursors, presence, frame changes, and agent activity in real time.
- **Product UI and landing-page iteration**: Draft screens with real HTML frames, organize them into pages, wire clickable prototypes, and compare variants with comments and version history.
- **Self-hosted privacy-conscious design workspace**: Keep canvases, uploads, accounts, and design memory in your own namespace with PGlite on a persistent volume, or attach an independent PostgreSQL database and private object storage.
- **Design-system and component reference**: Use layers, components, tokens, and design memory to keep reusable patterns and style decisions available to both human designers and connected agents.
- **Team review and handoff**: Share canvases with invite-only access or view, comment, and edit links, publish selected canvases to the Community gallery, and export frames or assets for implementation.
- **Agent evaluation and prototyping**: Connect Claude Code, Codex, Cursor, or other MCP clients to a private canvas to evaluate layouts, prototypes, and streaming design workflows without exposing cloud workspaces.

## Dependencies for Doop Hosting

- A Sealos namespace on `linux/amd64` nodes with capacity for one single-replica StatefulSet, one ClusterIP Service, two TLS Ingresses, one App entry, one ConfigMap, and one `1Gi` ReadWriteOnce PVC. The validated default profile requests `300m` CPU and `102Mi` memory, with limits of `3` CPU and `1024Mi` memory.
- The namespace's `openebs-backup` StorageClass or a compatible replacement. The StatefulSet volume claim is named `vn-appvn-data` and creates PVC `vn-appvn-data-<app-name>-0`, mounted at `/app/data`.
- Outbound HTTPS egress from the namespace for optional external model accounts, MCP clients, OAuth sign-in providers, webhooks, or SMTP. Core editing, local PGlite, local uploads, and frame rendering run without any external API keys.
- The KubeBlocks `postgresql-16.4.0` cluster definition when `enable_postgresql=true`. That branch adds a single-replica PostgreSQL cluster with a `1Gi` volume, a `pg-init` Job, a `wait-for-postgresql` init container, and ServiceAccount/Role/RoleBinding resources.
- The Sealos ObjectStorageBucket API and a private bucket when `enable_s3_storage=true`. The bucket is created with policy `private`, wired through generated object-storage Secrets, and accessed with path-style requests.
- A modern browser with WebSocket and iframe support for the canvas editor and collaborative sessions. Public HTTPS access is provided through two Sealos Ingresses: the root Ingress for web and API traffic, and the `/ws` Ingress for WebSocket upgrades.
- Optional SMTP credentials if you want real email verification and self-service password-reset emails. Without SMTP, signup is immediate and password-reset links are written to Pod logs.
- Optional model provider keys such as `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or a user-connected account for the built-in Doop Agent. External MCP agents and the editor work without a server-side model key.

### Deployment Dependencies

- [Doop official website](https://doop.design) — Product overview, hosted cloud service, and screenshots.
- [Doop GitHub repository](https://github.com/doop-design/doop) — Official source code, releases, issues, and documentation.
- [Doop README](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/README.md) — Feature overview, editor controls, agent setup, accounts, environment variables, deployment, and backups.
- [Official Dockerfile](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/Dockerfile) — Bun client build, Node 26 runtime, Chromium installation, health check, and port `4400`.
- [Official Docker Compose file](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/docker-compose.yml) — Reference deployment with the application, PostgreSQL, and persistent database volume.
- [Environment variable example](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/.env.example) — Auth, SMTP, database, object storage, agent, and integration settings.
- [AGPL-3.0 license](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/LICENSE) — Upstream license for Doop.
- [Doop GitHub issues](https://github.com/doop-design/doop/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, storage, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/doop`)**: Declares the Doop title, official website, Git repository, author `doop-design`, bilingual descriptions and README links, PNG icon, website screenshot, `ai` and `tool` categories, generated `app_name` and `app_host`, generated `auth_secret` and `secrets_encryption_key`, and the optional boolean inputs `enable_postgresql` and `enable_s3_storage`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, a 30-second termination grace period, and `automountServiceAccountToken: false`.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Doop image with `node server/index.ts`, listens on named port `http` (`4400`), serves the web editor, JSON APIs, `/mcp`, `/i/` frame renders, `/a/` assets, and `/ws` WebSocket traffic, and uses the bundled Chromium at `/usr/bin/chromium` for frame screenshots.
- **Persistent volume claim template (`vn-appvn-data`)**: Requests `1Gi` with `ReadWriteOnce` access on `openebs-backup`, mounts at `/app/data`, and creates `vn-appvn-data-<app-name>-0`. The default branch stores PGlite in `/app/data/pg` and uploaded assets in `/app/data/assets`.
- **Optional PostgreSQL resources (`enable_postgresql=true`)**: Creates a KubeBlocks `Cluster` named `${{ defaults.app_name }}-pg` using `postgresql-16.4.0` with one replica, `1Gi` `ReadWriteOnce` storage on `openebs-backup`, disabled exporter, `Noop` switch policy, preferred pod anti-affinity, a dedicated ServiceAccount, Role, and RoleBinding, and the `${{ defaults.app_name }}-pg` and `${{ defaults.app_name }}-pg-postgresql` Services. A `pg-init` Job creates the `doop` database when missing, and a `wait-for-postgresql` init container waits for `SELECT 1` on the `doop` database before starting the application container.
- **Optional object storage (`enable_s3_storage=true`)**: Creates a private `ObjectStorageBucket` named `${{ defaults.app_name }}` and injects `BUCKET`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `ENDPOINT`, `REGION`, and `S3_FORCE_PATH_STYLE=true` from the generated object-storage Secrets.
- **Storage mode ConfigMap (`${{ defaults.app_name }}-storage-mode`)**: Created only when S3 is disabled and records `storageMode: local` as a visible deployment marker; uploaded bytes follow the empty `BUCKET` value and land in `/app/data/assets`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to container port `http` (`4400`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, a `32m` request-body limit, 64k header and proxy buffers, 300-second proxy read/send timeouts, and 30-day caching for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses.
- **WebSocket TLS Ingress (`${{ defaults.app_name }}-ws`)**: Routes `/ws` on the same TLS host to Service port `80` with `nginx.ingress.kubernetes.io/backend-protocol: WS`, buffering disabled, HTTP/1.1, 3600-second proxy read/send timeouts, and explicit `Upgrade`/`Connection` headers.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Doop` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: By default, one StatefulSet, one application container, one `volumeClaimTemplates` entry, one PVC, one ClusterIP Service, two TLS Ingresses, one ConfigMap, and one App entry. The template creates no Secret, Job, sidecar, KubeBlocks cluster, ObjectStorageBucket, or HorizontalPodAutoscaler on the default branch; enabling PostgreSQL and S3 adds the resources listed above.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/doop:2f34f91-pathstyle@sha256:2fde1e2a7fbe909b8568a1c189b23066f3929b2b2806738d3e1ee43ab287d3dd`, with `imagePullPolicy: IfNotPresent`. The image follows upstream commit `2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b` and adds the `S3_FORCE_PATH_STYLE` environment toggle used by Sealos object storage; the template sets it to `true`. The image is based on `node:26.13.1-slim` with Chromium and fonts installed, and the server runs as UID/GID `1000:1000`.
- **Generated names and secrets**: `app_name` and `app_host` both default to `doop-${{ random(8) }}`. `BETTER_AUTH_URL` is set to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `BETTER_AUTH_SECRET` is a generated 64-character secret, and `SECRETS_ENCRYPTION_KEYS` is generated as `k1:${{ base64(random(32)) }}`. Non-root UID/GID `1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, and `automountServiceAccountToken: false` harden the Pod. `HOME=/tmp`, `XDG_CACHE_HOME=/tmp/.cache`, and `XDG_CONFIG_HOME=/tmp/.config` keep runtime caches outside `/app/data`.
- **Deployment inputs**: `enable_postgresql` and `enable_s3_storage` are optional boolean inputs defaulting to `'false'`. When both stay off, the deployment uses PGlite at `/app/data/pg` and local uploads at `/app/data/assets`. Setting `enable_postgresql=true` provisions KubeBlocks PostgreSQL 16.4 and switches `DATABASE_URL` to that cluster. Setting `enable_s3_storage=true` provisions the private bucket and switches `BUCKET` to the bucket name.
- **Database behavior**: Without `DATABASE_URL`, Doop runs embedded PGlite inside `/app/data/pg`; PGlite supports one writer process and suits this single-replica StatefulSet. With `enable_postgresql=true`, the `pg-init` Job creates the `doop` database, the `wait-for-postgresql` init container waits up to 240 seconds for `SELECT 1` on `doop`, and the main container receives `PG_HOST`, `PG_PORT`, `PG_USER`, `PG_PASSWORD`, and `DATABASE_URL=postgresql://$(PG_USER):$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/doop`. The KubeBlocks cluster uses one replica with preferred anti-affinity and a `1Gi` volume.
- **Local storage behavior**: When `enable_s3_storage=false`, the template forces `BUCKET` to an empty string even if a namespace-level `object-storage-key` Secret exists. Upstream `server/storage.ts` selects disk mode from the empty `BUCKET` value and writes uploads under `/app/data/assets`, which is inside the PVC. Verified asset downloads returned `/a/<asset-id>.png` with the original SHA-256 digest before and after Pod replacement.
- **S3 behavior**: When `enable_s3_storage=true`, the template creates a private `ObjectStorageBucket` named `${{ defaults.app_name }}` and mounts `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT`, and `S3_BUCKET` from the generated `object-storage-key` and `object-storage-key-<service-account>-<app-name>` Secrets. `ENDPOINT` is `https://<external endpoint>`, `REGION` is `us-east-1`, and `S3_FORCE_PATH_STYLE=true` makes the AWS SDK use path-style requests required by the Sealos object storage endpoint. Anonymous access to `https://objectstorageapi.hzh.sealos.run/<bucket>/<object>` returned HTTP `403` during validation; authenticated users fetched the same asset through the application.
- **Authentication and accounts**: Doop requires an account and uses Better Auth email/password sessions. Registration is open at `/auth` via **No account yet? Sign up**; the first registered account receives role `user`, and the template creates no default administrator, bootstrap password, or environment-injected credential. Canvases are private by default; owners invite existing accounts by email or create view, comment, or edit links through **Share**. Workspaces and billing remain unlocked and free because no Stripe keys are configured.
- **Email verification and password recovery**: The template does not set `SMTP_HOST`. Upstream enables email verification only when a mailer is configured, so signup signs the new account in immediately and sets `emailVerified: false`. The **Forgot password?** action calls `/api/auth/request-password-reset`; without SMTP, Doop prints `[mail] SMTP not configured — logging instead` and the one-hour reset URL to the Pod log, and the reset page at `/auth/reset` accepts that link. If you add `SMTP_HOST`, send the current host's mail settings to the Pod, and note that verification becomes required by default unless `REQUIRE_EMAIL_VERIFICATION=false` is also set. In our live test, the reset link appeared in the Pod log and API returned HTTP `200` for the request.
- **Administrator role**: `ADMIN_EMAILS` is unset. No user becomes an administrator automatically, and `/admin` is unavailable until an administrator role is assigned. In a deployment with SMTP, set `ADMIN_EMAILS` and verify email ownership so the account is promoted at verification or boot; without SMTP, update the `user.role` column directly in the database as upstream documents.
- **AI agents and integrations**: No `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or other model keys are configured. The startup log states that the free Doop Agent tier is off and that connected accounts and MCP clients still work. Users can connect their own model account under Settings or connect an external MCP client through **Connect AI**; the MCP endpoint is available at `/mcp` over OAuth or an agent key. First-canvas demo behavior is scripted and runs without a model key.
- **Runtime environment and probes**: `PORT=4400`, `NODE_ENV=production`, `CHROME_PATH=/usr/bin/chromium`, and `CHROME_NO_SANDBOX=1`. Startup calls `GET /healthz` on named port `http` every 5 seconds with a 5-second timeout and failure threshold 60 (up to 300 seconds); readiness runs every 10 seconds with a 5-second timeout and threshold 6; liveness runs every 30 seconds with a 5-second timeout and threshold 3. Verified responses include `/healthz` → `200`, anonymous `/api/canvases` → `401`, authenticated `/api/canvases` → `200`, a missing canvas → `404`, and a missing frame image → `404`.
- **Public routes and APIs**: Verified routes include `/auth` for sign-in, sign-up, and reset; `/c/<canvas-id>` for the editor; `/ws` for WebSocket sync; `/api/auth/sign-up/email` and `/api/auth/sign-in/email` for accounts; `/api/canvases`, `/api/canvases/<id>/assets`, `/api/canvases/<id>/frames`, and `/api/frames/<id>` for canvas content; `/a/<asset-id>.<ext>` for uploaded assets; `/i/<frame-id>.png` for rendered frames; and `/mcp` for the MCP server. The root Ingress carries web, API, and asset traffic; the `-ws` Ingress carries `/ws`.
- **Ingress behavior**: Both Ingresses use TLS secret `${{ SEALOS_CERT_SECRET_NAME }}` and redirect HTTP to HTTPS. The root Ingress sets a `32m` body limit, 64k client body and proxy buffers, larger header buffers, 300-second proxy timeouts, and 30-day caching for static image and script assets. The WebSocket Ingress disables buffering, uses HTTP/1.1 and `backend-protocol: WS`, sets 3600-second proxy read/send timeouts, and forwards `Upgrade`, `Connection`, `Host`, and `X-Forwarded-Proto` headers. `BETTER_AUTH_URL` must match the generated HTTPS origin so cookies and OAuth callbacks use the public host.
- **First boot and persistence**: A fresh default PVC starts with PGlite migrations, seeds 126 backgrounds and a demo canvas, and writes the seed logs before `doop server http://localhost:4400`, `mcp endpoint .../mcp`, and `websocket ws://localhost:4400/ws`. On later Pod starts those seed lines are absent. The first account signup auto-creates **Doop's first canvas** and shows a two-step onboarding questionnaire (role and intended project) that can be skipped and edited later under Settings. Canvas edits auto-save through WebSocket, and both PGlite data and local assets survived Pod replacement during validation.
- **Backup requirements**: For PGlite, stop Doop and wait for the process to exit before copying `/app/data/pg`. Upstream notes that PGlite directory upgrades create a `data/pg.pg18-backup` copy and that `pg_resetwal` can discard recent changes. For PostgreSQL, use KubeBlocks backups or `pg_dump`. S3 objects remain in the private bucket independently of the Pod. Deleting the Instance removes the StatefulSet but leaves the PVC until it is explicitly deleted.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doop StatefulSet main container (`${{ defaults.app_name }}`) | 300m | 3 | 102Mi | 1024Mi | `1Gi` ReadWriteOnce at `/app/data` (`vn-appvn-data-<app-name>-0`) |
| `wait-for-postgresql` init container (only `enable_postgresql=true`) | 50m | 500m | 12Mi | 128Mi | none |
| `pg-init` Job (only `enable_postgresql=true`) | 50m | 500m | 12Mi | 128Mi | none |
| KubeBlocks PostgreSQL 16.4 (`${{ defaults.app_name }}-pg`, only `enable_postgresql=true`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/var/lib/postgresql/data` (`data-<app-name>-pg-postgresql-0`) |

Live tuning on 2026-12-22 used fresh Pod rollouts and container cgroup sampling on both branches. On the default PGlite and local-storage branch, a `512Mi` memory limit was OOMKilled during startup with exit code `137` before the HTTP listener became ready; this matched the final measured memory peak of `524.71Mi`. The passing `3` CPU / `1024Mi` profile with `300m` / `102Mi` requests cold-started in `8.04` seconds, served the public route `0.11` seconds after Ready, ran 38 API and canvas actions over `135.85` seconds, peaked at `1.3577` cores (`45.26%` of limit), recorded `2/822` throttled CFS periods (`0.24%`), `524.71Mi` peak memory, zero OOM kills, zero restarts, and zero readiness flaps. A `2` CPU / `1024Mi` run peaked at `1.4103` cores (`70.52%`), above the `70%` headroom ceiling, so `3` CPU is the minimum passing tier. On the PostgreSQL and S3 branch, `3` CPU / `512Mi` also passed with a `1.5774`-core peak (`52.58%`), `410.48Mi` memory peak, `2/961` throttled CFS periods (`0.21%`), and 37 actions over `135.33` seconds; `1` CPU peaked at `1.0203` cores and `2` CPU at `1.4217` cores, both failing the headroom rule. The template keeps `3` CPU / `1024Mi` so both branches share one validated profile. The init container, Job, and KubeBlocks resource values are the conservative baseline exercised in the successful PostgreSQL branch deployment; only the main Doop container required ladder tuning.

## Why Deploy Doop on Sealos?

- **One-click full design stack**: Create the StatefulSet, persistent volume, Service, root and WebSocket Ingresses, and App card from one reviewed template with generated HTTPS naming.
- **Optional database and object storage**: Keep the zero-dependency PGlite and local-upload defaults for a compact single-volume deployment, or enable KubeBlocks PostgreSQL 16.4 and a private Sealos bucket with two boolean inputs.
- **Real-time collaboration ready**: Publish HTTPS and WebSocket routes together so multiplayer presence, live editing, comments, and agent activity work through the public hostname.
- **Persistent local data**: Store PGlite data and uploaded assets on a `1Gi` ReadWriteOnce PVC that survived Pod replacement in live testing.
- **Hardened runtime**: Run as non-root UID/GID `1000`, drop all Linux capabilities, block privilege escalation, disable ServiceAccount tokens, and apply `RuntimeDefault` seccomp while bundling Chromium for frame rendering.
- **Kubernetes operations**: Inspect the StatefulSet, Pod, PVC, Services, Ingresses, optional KubeBlocks resources, bucket, logs, events, and resource usage through Canvas, `kubectl`, and the Sealos AI dialog.
- **Pay-as-you-go control**: Adjust CPU, memory, and storage through resource cards and observe actual usage in graphs; the validated profile is documented with measured headroom.
- **Open-source control**: Run the AGPL-3.0-licensed application on infrastructure you own, connect your preferred AI agents over MCP, and extend the environment for SMTP, SSO, or model providers when needed.

## Deployment Guide

1. Open the [Doop template](https://sealos.io/products/app-store/doop) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. Leave `enable_postgresql` and `enable_s3_storage` disabled for the default PGlite and local-storage branch, or enable either boolean to provision KubeBlocks PostgreSQL 16.4 and/or a private Sealos ObjectStorageBucket. Pulling the pinned image, migrating PGlite, and passing the startup probe typically completes in 2-3 minutes.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, `vn-appvn-data-<app-name>-0` is `Bound`, the Service and both Ingresses exist, and the `${{ defaults.app_name }}-storage-mode` ConfigMap is present when S3 is disabled. With PostgreSQL enabled, confirm the `${{ defaults.app_name }}-pg` KubeBlocks cluster is `Running` and the `${{ defaults.app_name }}-pg-init` Job is `Completed`; with S3 enabled, confirm the private bucket exists.
4. Inspect the deployed resources, public host, and startup logs:

```bash
kubectl -n <namespace> get statefulset,pod,service,ingress,pvc,configmap | grep <app-name>
kubectl -n <namespace> get ingress <app-name> -o jsonpath='{.spec.rules[0].host}'
kubectl -n <namespace> logs statefulset/<app-name> --tail=100
BASE="https://<app-host>.<Sealos domain>"
```

The startup log shows `doop server http://localhost:4400`, `mcp endpoint http://localhost:4400/mcp`, and `websocket ws://localhost:4400/ws`. On the first boot with an empty volume, it also shows `seeded 126 backgrounds` and a seeded demo canvas. Check the public health and authentication gate:

```bash
curl -sS -w '\nHTTP %{http_code}\n' "$BASE/healthz"
curl -sS -o /dev/null -w '%{http_code}\n' "$BASE/api/canvases"
```

The health endpoint should return HTTP `200` and the anonymous canvas API should return `401`.
5. Open the App card or `$BASE/` in a browser. Doop redirects unauthenticated visitors to `/auth`. Click **No account yet? Sign up**, enter a name, email address, and password, and submit. With no SMTP configured, the account is signed in immediately. Existing accounts use the same page to sign in.
6. On first sign-in, Home displays the two-step onboarding questionnaire (**What best describes you?** and **What are you here to make first?**). Choose an answer and click **Continue**/finish, or click **Skip**; answers can be changed later under Settings. Home lists your auto-created **Doop's first canvas** and any other canvases; click **New canvas** or open an existing canvas card.
7. Inside a canvas, use the left toolbar or keyboard shortcuts (`V` select, `H` hand, `F` frame, `R` rectangle, `O` circle, `P` vector path, `T` text) to edit frames. The top bar shows **Auto-saved** after WebSocket saves. Use **Share** to invite existing accounts or create view, comment, or edit links, and **Connect AI** to open MCP connection instructions.
8. Verify persistence by replacing the Pod and reloading the canvas:

```bash
kubectl -n <namespace> delete pod <app-name>-0
kubectl -n <namespace> rollout status statefulset/<app-name> --timeout=120s
```

After the replacement Pod is Ready, reload the canvas and confirm the same frames, text edits, and uploaded assets remain available. On the default branch, inspect the persistent paths inside the Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'ls -la /app/data; ls /app/data/pg | head; find /app/data/assets -maxdepth 1 -type f | head'
```

9. To test password recovery without SMTP, sign out, open `/auth`, click **Forgot password?**, enter the account email, and follow the one-hour reset URL printed in the Pod log:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=100 | grep -A8 'SMTP not configured'
```

10. When finished, delete the Sealos Instance. Delete the retained PVC if the PGlite database and local uploads are no longer needed; delete the KubeBlocks cluster and ObjectStorageBucket only when their data is no longer required:

```bash
kubectl -n <namespace> delete pvc vn-appvn-data-<app-name>-0
```

## Accessing Doop and First Login

The public entry is `https://<app-host>.<Sealos domain>/`. Doop requires a user account; the template provides no default username, password, or environment-injected administrator. The first account is created through open registration at `/auth`, and its credentials are chosen by the user who signs up.

1. Open the App card or generated HTTPS URL. The `/auth` page shows **Welcome back.** with email and password fields, **Forgot password?**, **Sign in**, and **No account yet? Sign up**.
2. Click **No account yet? Sign up**, enter a display name, email address, and password, and submit. With no SMTP configured in this template, the account is signed in immediately with `emailVerified: false`; if an operator adds SMTP, verification becomes required and the confirmation email must be completed before sign-in.
3. On the first sign-in, Home shows the two-step onboarding questionnaire (role and first project type). Choose options and continue, or skip it; the answers are stored on the account and can be edited in Settings later.
4. Home shows an auto-created **Doop's first canvas** card, the prompt box for starting new canvases, and entries for workspaces, agents, Community, and templates. Click **New canvas** or open an existing canvas card.
5. In the canvas editor, create frames and elements, edit text, organize pages, add comments, and use **Share** to invite existing accounts or produce view, comment, or edit links. Canvas access is private by default, and the top bar reports **Auto-saved** after WebSocket persistence.
6. To connect an external AI agent, open **Connect AI** in the top bar or configure an MCP client with `https://<app-host>.<Sealos domain>/mcp`; OAuth approval runs in the browser and the agent acts with the approving user's access. The built-in Doop Agent uses a model account each user connects under Settings because the template configures no server-side model key.
7. To recover a password, use **Forgot password?** at `/auth`. Without SMTP, Doop returns HTTP `200` and writes the one-hour reset link to the Pod log under `[mail] SMTP not configured — logging instead`; open that URL to set a new password at `/auth/reset`. With SMTP configured by the operator, the reset link is emailed instead.
8. Administrator access is optional and opt-in. No account receives the `admin` role by default. Configure SMTP and `ADMIN_EMAILS` in a customized deployment for verified promotion, or update `user.role` directly in the database as documented upstream; administrators then gain `/admin` for instance-wide canvas and account management.

Live validation confirmed browser sign-in, the onboarding modal, the auto-created first canvas, opening a canvas, typing a text layer, WebSocket auto-save, reload persistence, and persistence after Pod replacement. The account used for validation was separate from any operator data and was removed with the test deployment.

## Data, Backup, and Recovery

Default deployments store all mutable application data inside `/app/data` on PVC `vn-appvn-data-<app-name>-0`:

- `/app/data/pg` contains the PGlite database with accounts, canvases, frames, pages, comments, workspaces, and agent state.
- `/app/data/assets` contains uploaded image and file assets served through `/a/<asset-id>.<ext>`.
- Container logs and `/tmp` caches are disposable; PGlite writes are flushed during graceful shutdown, and the Pod allows 30 seconds for termination.

For PGlite backups, stop Doop and wait for the process to exit before copying `/app/data/pg` or snapshotting the PVC. Copying a live PGlite directory can produce an inconsistent database. If PGlite fails to start after an upgrade or power loss, copy `/app/data/pg` to a safe location before attempting recovery; upstream warns that `pg_resetwal` can discard recent canvas edits. A PostgreSQL-mode deployment stores the database in the KubeBlocks cluster's PVC and can use KubeBlocks backups or `pg_dump`; S3-mode deployments store uploaded objects in the private bucket and keep the assets table in the database, so back up the database and bucket together.

To verify the default data layout inside a running Pod:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'du -sh /app/data/pg /app/data/assets; find /app/data/assets -maxdepth 1 -type f | head'
```

Deleting the Instance removes the StatefulSet and Pod but leaves the generated PVC until it is deleted. Deleting the PVC permanently removes the PGlite database and local uploads; deleting a KubeBlocks cluster or ObjectStorageBucket permanently removes its database or object storage. Before deleting anything, verify which generated app name owns the data and take a backup or snapshot.

## Scaling

This template runs exactly one StatefulSet replica, with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, and `spec.replicas: 1`. The default PGlite database supports a single writer process, the application volume is `ReadWriteOnce`, and canvas WebSocket rooms, presence, undo state, and resident agent tasks live in the server process. Running multiple replicas against separate volumes would split canvases and uploads, and sharing one `ReadWriteOnce` volume across replicas requires coordination the application does not use for PGlite. Horizontal scaling and HorizontalPodAutoscaler fan-out therefore fit outside this template; create a separate Doop instance when you need an independent workspace.

Scale vertically when canvases, concurrent editors, or frame rendering grow heavier. Open Canvas, select the Doop StatefulSet resource card, and increase CPU or memory along the Sealos ladder. Keep requests aligned with the ladder: the validated profile is `300m` / `102Mi` requests with `3` CPU / `1024Mi` limits. After any resource change, wait for a fresh Pod rollout, run editor and frame-render actions, and sample for at least 60 seconds: CPU must stay below `70%` of the limit, CFS throttling below `10%`, memory below the limit with zero OOM kills, and zero restarts or readiness flaps. A `512Mi` memory limit failed startup on the default branch because PGlite peaked above `512Mi`. The optional PostgreSQL branch still runs one Doop replica and accepts a `512Mi` limit for the app container in our validation, while the template keeps `1024Mi` so the default branch and PostgreSQL branch share one safe profile. PostgreSQL's own cluster can be resized independently through its KubeBlocks resource card if database load grows.

For storage growth, monitor free space on `vn-appvn-data-<app-name>-0`. PGlite data and local assets share the initial `1Gi` volume, so expand the PVC or provision a larger volume when canvas history or uploads approach capacity, then move the data with a consistent backup and restore. With `enable_s3_storage=true`, uploaded assets grow in the private bucket while the database volume holds only PGlite or PostgreSQL data; bucket capacity scales separately from the PVC. Back up before resizing, changing storage classes, or switching between PGlite and PostgreSQL.

## Troubleshooting

### Pod CrashLoops with OOMKilled During Startup

**Symptoms:** The StatefulSet stays `0/1`, the Pod alternates between `Running` and `CrashLoopBackOff`, startup probes report `connection refused` to port `4400`, and `describe pod` shows `Last State: Terminated`, `Reason: OOMKilled`, exit code `137`, or logs are empty.

**Cause and fix:** The default PGlite branch needs more than a `512Mi` memory limit during startup; live sampling peaked at `524.71Mi`. Restore the validated `1024Mi` memory limit (with `102Mi` request) in the template or Canvas resource card and replace the Pod. Check events and current limits:

```bash
kubectl -n <namespace> describe pod <app-name>-0 | tail -30
kubectl -n <namespace> get pod <app-name>-0 -o jsonpath='{.spec.containers[0].resources}'
kubectl -n <namespace> logs <app-name>-0 --previous --tail=100
```

### Signup Requires Email Verification or Sign-In Fails After Adding SMTP

**Symptoms:** After configuring `SMTP_HOST`, a new signup shows a "check your inbox" message, sign-in returns `EMAIL_NOT_VERIFIED`, or no verification email arrives.

**Cause and fix:** Upstream enables email verification only when SMTP is configured, and `REQUIRE_EMAIL_VERIFICATION` defaults to `true`. Complete the verification link, configure a working SMTP host and port (`587`, `465`, or Resend's `2587` when standard ports are blocked), and check `EMAIL_FROM`. For self-hosted convenience, set `REQUIRE_EMAIL_VERIFICATION=false` to allow sign-in before verification; email ownership is still required for `ADMIN_EMAILS` promotion. Without SMTP, keep signup open and retrieve verification or reset links from the Pod log instead.

### Password Reset Link Does Not Arrive by Email

**Symptoms:** **Forgot password?** reports success, but no email arrives.

**Cause and fix:** This template does not configure SMTP. Upstream logs the reset email content, including the one-hour link, under `[mail] SMTP not configured — logging instead`. Read the Pod log and open the link at `/auth/reset`:

```bash
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -A8 'SMTP not configured'
```

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in a customized deployment if users should receive real email. Reset links expire after one hour, and each request generates a fresh link.

### Live Canvas Edits Stop Updating or WebSocket Disconnects

**Symptoms:** Presence indicators disappear, edits show as saved in one browser but not another, the browser console reports WebSocket errors on `/ws`, or the canvas reconnects repeatedly.

**Cause and fix:** Confirm both Ingresses exist for the same host and that the `-ws` Ingress still carries `nginx.ingress.kubernetes.io/backend-protocol: WS`, a 3600-second read/send timeout, and HTTP/1.1 upgrade headers. Check the Pod is Ready and the Service endpoints are healthy:

```bash
kubectl -n <namespace> get ingress,svc,endpoints,pod | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> --tail=200
```

Confirm the browser is using the generated HTTPS host matching `BETTER_AUTH_URL`; a hostname mismatch breaks authenticated WebSocket joins. Do not scale the StatefulSet to multiple replicas because each Pod would hold separate in-memory rooms and a separate PGlite writer.

### Asset Uploads Fail or `/a/` Returns 403/404

**Symptoms:** Uploading an image or opening `/a/<asset-id>.png` fails, the frame shows a broken image, or direct object-storage URLs return `403`.

**Cause and fix:** With `enable_s3_storage=true`, direct anonymous requests to the private bucket are expected to return HTTP `403`; check that the deployment has `BUCKET` set, that `object-storage-key` and `object-storage-key-<service-account>-<app-name>` Secrets exist, and that `S3_FORCE_PATH_STYLE=true` remains set for Sealos path-style endpoints. With `enable_s3_storage=false`, confirm the Pod has writable `/app/data/assets` and free PVC space:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'df -h /app/data; ls -la /app/data/assets | head'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'storage|asset|s3|error'
```

If S3 was enabled after local uploads existed, old objects remain in the local PVC; re-upload them or copy them into the bucket. Uploads are capped by the Ingress `proxy-body-size: 32m`; increase the annotation and the application's request limit for larger files.

### Frame Screenshot `/i/<frame-id>.png` Fails or Is Blank

**Symptoms:** The canvas frame renders in the browser, but `/i/<frame-id>.png` returns an error, a blank image, or HTTP `500`.

**Cause and fix:** Frame rendering uses Chromium inside the container. Confirm the Pod still runs the pinned image with `CHROME_PATH=/usr/bin/chromium` and `CHROME_NO_SANDBOX=1`, and check memory and logs:

```bash
kubectl -n <namespace> exec statefulset/<app-name> -- sh -lc \
  'echo "$CHROME_PATH"; echo "$CHROME_NO_SANDBOX"; ls -l "$CHROME_PATH"'
kubectl -n <namespace> logs statefulset/<app-name> --tail=200 | grep -i -E 'chrom|render|frame|screenshot'
```

Large frames or many concurrent renders can exhaust the container memory limit; restore `1024Mi` or raise it through Canvas. If a frame loads external resources that are unreachable from the namespace, embed images as uploaded assets or inline data so the snapshot does not depend on blocked egress.

### PGlite Fails to Start or Data Looks Corrupted After an Upgrade

**Symptoms:** The Pod stays unready, logs mention PGlite initialization or an incompatible PostgreSQL version, or canvases are missing after changing images.

**Cause and fix:** Stop the Pod or scale it to zero, copy `/app/data/pg` to a safe backup location, and inspect logs for `upgrade` or `PG_VERSION` messages. Upstream automatically upgrades older PGlite directories and keeps a `data/pg.pg18-backup` copy; keep enough free space on the `1Gi` volume for the copy. Do not run `pg_resetwal` without a backup because it can discard recent canvas edits. Restore a known-good PGlite directory or switch to `enable_postgresql=true` and re-import data.

### Doop Agent Shows No Free Tier or Tasks Stay Queued

**Symptoms:** The Agents panel says to connect a plan in Settings, `@mention` cards stay queued, or the startup log reports `ANTHROPIC_API_KEY not set`.

**Cause and fix:** This is expected when no server-side model key is configured. Users can connect their own ChatGPT or model account under Settings, or connect an external MCP client such as Claude Code or Codex. To enable a server-funded free tier, customize the deployment with `ANTHROPIC_API_KEY` and a positive `RESIDENT_TASK_LIMIT` (default `0`), then restart the Pod. MCP agents connected by users work without a server key and inherit the approving user's canvas access.

### Public URL Returns 502/503/504 or the Pod Stays Pending

**Symptoms:** The host resolves but returns a gateway error, the Pod stays `Pending`, or the PVC is unbound.

**Cause and fix:** Check PriorityClass-free namespace quota, node capacity, `openebs-backup`, Service endpoints, both Ingresses, and TLS secret:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> get events --sort-by=.lastTimestamp | tail -30
kubectl -n <namespace> get svc,endpoints,ingress,pvc | grep <app-name>
```

Each instance requires a `1Gi` PVC plus, when enabled, the KubeBlocks PostgreSQL volume and bucket. Delete abandoned test claims only after confirming ownership, then redeploy. After a Pod replacement, allow the readiness probe and Service endpoints a few seconds to converge before retrying.

For upstream help, see the [Doop README](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/README.md), [Doop issues](https://github.com/doop-design/doop/issues), and [Sealos documentation](https://sealos.io/docs).

## License

Doop is licensed under the [GNU Affero General Public License v3.0](https://github.com/doop-design/doop/blob/2f34f91c81dbf63f0a1ba8ce8e4c0ceeb34ac89b/LICENSE). The container image includes Node.js, Chromium, fonts, and npm packages under their own licenses. This Sealos template follows the license of the `labring-actions/templates` repository.
