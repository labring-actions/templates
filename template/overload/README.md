# Deploy and Host Overload on Sealos

Overload is a self-hosted workout builder, live training logger, body and nutrition tracker, and training-analytics application with a bundled 881-exercise catalog and a user-scoped MCP server. This Sealos template runs the digest-pinned `0.7.0` image as one hardened StatefulSet with persistent SQLite storage, a generated HTTPS endpoint, and a first-user administrator flow.

![Overload GitHub repository overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/overload/website-screenshot.webp)

## About Hosting Overload

The template deploys `docker.io/exbarboss/overload:0.7.0@sha256:8daf919fe962276c4f367fcb4343da96919b786f3cc841f360a09529c2e05b81` as a single-replica StatefulSet. A ConfigMap-provided entrypoint runs Prisma migrations and the idempotent exercise-catalog seed before `exec`-ing the Node.js server. One `1Gi` ReadWriteOnce volume on `openebs-backup` is mounted at `/data` and stores `/data/overload.db`, sessions, workouts, plans, body measurements, nutrition entries, API keys, and runtime caches. A ClusterIP Service, root TLS Ingress, and Sealos App entry publish the generated HTTPS address.

Live validation on 2026-12-22 confirmed first-user administrator registration, automatic closure of public registration, dashboard and analytics rendering, workout creation and completion data, exercise catalog queries, API-key Bearer authentication, and MCP initialization. A Pod replacement preserved the administrator account, workout history, analytics totals, and API key. The final validated resource profile completed cold start, 49 HTTP checks, login, workout creation, analytics, MCP initialization, a missing-API `404`, and 85 seconds of stability with zero OOM kills, zero restarts, and zero readiness flaps.

Upstream exposes no standalone product homepage, so the template screenshot uses the project's GitHub repository overview in English. Overload uses deterministic training rules in the server and stores all user data in the local SQLite database. An optional outbound network connection is needed only when configuring external AI/MCP clients.

## Common Use Cases

- **Personal training journal**: Plan a mesocycle, generate sessions, log every set at the gym, and review estimated one-rep-max and weekly volume trends.
- **Strength and hypertrophy programming**: Use built-in progression, stall detection, deload rules, warm-up ramps, and RPE-adjusted load recommendations.
- **Body and nutrition tracking**: Record weigh-ins, waist or arm measurements, calories, and macronutrients alongside training history.
- **AI-assisted coaching**: Mint a user-scoped API key and let Claude or another streamable-HTTP MCP client read training history and write plans or workouts.
- **Household or coaching workloads**: Create separate users under one instance, reset passwords, review per-user workout counts, and keep each account's data isolated.

## Dependencies for Hosting Overload

- A Sealos namespace with capacity for one StatefulSet, one application container, and one `1Gi` ReadWriteOnce persistent volume. The validated profile uses requests of `300m` CPU and `12Mi` memory with limits of `3` CPU and `128Mi` memory.
- A modern desktop or mobile browser. The Vue client supports responsive gym-side logging.
- No external PostgreSQL, MySQL, MongoDB, Redis, message queue, or object storage bucket is required. SQLite is embedded in `/data/overload.db`.
- No mandatory user inputs. The template generates `app_name`, `app_host`, and a 32-byte Base64 `session_secret` used for signed sessions.
- Optional outbound HTTPS access for remote AI/MCP clients or webhook consumers that connect to the public API. Inbound access is published through the Sealos Ingress.

### Deployment Dependencies

- [Overload GitHub repository](https://github.com/eng1n88r/overload) — Source code, releases, issue tracker, and product documentation.
- [Overload v0.7.0 README](https://github.com/eng1n88r/overload/blob/v0.7.0/README.md) — Installation, training rules, MCP tools, and changelog.
- [Official Dockerfile](https://github.com/eng1n88r/overload/blob/v0.7.0/Dockerfile) — Multi-stage Node.js 22 Alpine build and migrate/seed/start command.
- [Docker Compose reference](https://github.com/eng1n88r/overload/blob/v0.7.0/docker-compose.yml) — Upstream single-service deployment with `/data` SQLite storage.
- [Docker Hub image](https://hub.docker.com/r/exbarboss/overload) — Published `amd64` and `arm64` images and release tags.
- [Release v0.7.0](https://github.com/eng1n88r/overload/releases/tag/v0.7.0) — Version notes, assets, and published container digest.
- [Overload Coach skill](https://github.com/eng1n88r/overload/blob/v0.7.0/.claude/skills/overload-coach/SKILL.md) — Upstream MCP coaching playbooks for plans, workouts, and recovery.
- [GitHub issues](https://github.com/eng1n88r/overload/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — Workspace, Canvas, App Store, and Kubernetes operations guidance.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/overload`)**: Declares the Overload title, GitHub repository URL, author `eng1n88r`, bilingual descriptions and README links, icon, screenshot, `tool` category, and generated `app_name`, `app_host`, and `session_secret` defaults.
- **ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/overload/entrypoint.sh` with `vn-optvn-overloadvn-entrypointvn-sh` as the mounted key. The script sets `DATABASE_URL=file:/data/overload.db`, changes to `/app/apps/server`, runs `npx prisma migrate deploy`, runs `node dist/seed.js`, and starts the server with `exec node dist/index.js`.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It disables ServiceAccount token mounting, uses UID/GID `1000:1000` with `fsGroup: 1000`, and enables `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Overload `0.7.0` image through `/bin/sh -c 'exec /bin/sh /opt/overload/entrypoint.sh'`, listens on port `3001`, serves the compiled Vue frontend, REST API, and `/mcp`, and uses a read-only root filesystem with all Linux capabilities dropped.
- **Persistent volume claim (`vn-data`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data`, is mounted at `/data`. It stores `/data/overload.db` and writable runtime paths including `/data/.npm`, `/data/.cache`, and `TMPDIR=/data`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards it to the named container port `http` (`3001`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`, redirects HTTP to HTTPS, permits `32m` request bodies, sets 64k client/proxy buffers, a 64k header buffer with four 128k large header buffers, 300-second proxy read/send timeouts, and 30-day static caching for JS, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Overload` with `displayType: normal` and the generated HTTPS URL.
- **Runtime inventory**: One StatefulSet, one application container, one ConfigMap, one `1Gi` ReadWriteOnce volume claim, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no external database, cache, ObjectStorageBucket, Secret, Job, CronJob, sidecar, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: `docker.io/exbarboss/overload:0.7.0@sha256:8daf919fe962276c4f367fcb4343da96919b786f3cc841f360a09529c2e05b81` with `imagePullPolicy: IfNotPresent`, built from upstream tag `v0.7.0`.
- **Generated values**: `app_name` and `app_host` default to `overload-${{ random(8) }}`. `session_secret` defaults to `${{ base64(random(32)) }}` and maps to `SESSION_SECRET`; preserve this value when recreating the deployment so active sessions remain consistent.
- **Startup command**: The ConfigMap entrypoint applies Prisma migrations idempotently, seeds the bundled exercise catalog while skipping an already-filled catalog, and `exec`s the Node.js server so Kubernetes signals reach the application process.
- **Runtime environment**: `DATABASE_URL=file:/data/overload.db`, `SESSION_SECRET=${{ defaults.session_secret }}`, `PORT=3001`, `HOST=0.0.0.0`, `NODE_ENV=production`, `HOME=/data`, `npm_config_cache=/data/.npm`, `XDG_CACHE_HOME=/data/.cache`, `TMPDIR=/data`, and `TZ=Asia/Shanghai`.
- **Persistence**: The `1Gi` claim at `/data` stores the SQLite database `/data/overload.db`. The database contains users, sessions, API keys, exercises and aliases, plans, workouts, exercise sets, body metrics, nutrition entries, and app settings.
- **First-boot behavior**: The first account submitted through the sign-up flow receives the `admin` role. The application then stores `registrationOpen=false`; live validation confirmed `/api/v1/auth/registration-open` returned `{"open":false,"firstUser":false}` after the first registration. An administrator can add users or temporarily reopen registration from Settings.
- **Authentication**: Browser sessions use the `ovl_session` cookie signed with `SESSION_SECRET`. API clients and MCP use user-scoped `ovl_...` Bearer tokens created under Settings. Unauthenticated `/api/v1/auth/me` and `/mcp` requests return HTTP `401`.
- **Health probes**: Startup, readiness, and liveness all call `GET /api/v1/health` on named port `http`. Startup runs every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 6; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Public routes verified**: `/` returns the single-page application; `/api/v1/health` returns `{"status":"ok","version":"0.7.0"}`; `/api/v1/auth/register`, `/api/v1/auth/login`, `/api/v1/auth/me`, `/api/v1/exercises`, `/api/v1/workouts`, `/api/v1/analytics/dashboard`, `/api/v1/api-keys`, and `/mcp` serve the application. A missing API path returned HTTP `404`.
- **Ingress behavior**: The template allows `32m` request bodies, sets 300-second read/send timeouts, and caches static JS/CSS/image assets for 30 days. API responses retain their application headers.
- **Security context**: The Pod and container run as non-root UID/GID `1000:1000`, use `fsGroup: 1000` with `fsGroupChangePolicy: OnRootMismatch`, set `readOnlyRootFilesystem: true`, disable privilege escalation, drop all capabilities, and enable `RuntimeDefault` seccomp.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Overload container (`${{ defaults.app_name }}`) | 300m | 3 | 12Mi | 128Mi | 1Gi ReadWriteOnce claim on `openebs-backup` mounted at `/data` |

Live tuning on 2026-12-22 used fresh StatefulSet rollouts, real API actions, and container cgroup sampling. At `500m` CPU, cold start peaked at `0.539` cores (`107.8%` of the limit) with `38/307` throttled CFS periods (`12.38%`). At `1` CPU, the cold-start peak reached `0.949` cores (`94.9%`), above the 70% acceptance ceiling. At `2` CPU, one rollout peaked at `1.330` cores (`66.5%`) and a fresh repeat reached `0.972` cores per sample while the first-second average reached `1.537` cores (`76.9%`), so the repeat failed the cold-start headroom rule. The final `3` CPU / `128Mi` profile recorded a `1.1387`-core peak (`37.96%` of the limit), a first startup average of `1.284` cores (`42.8%`), `0/230` throttled CFS periods, and `51.67Mi` peak memory. It passed 49 HTTP checks including login, workout creation, analytics, exercises, and MCP initialization, recorded zero OOM kills, zero restarts, and zero readiness flaps, and held stable for 85 seconds. Raise memory to `256Mi` or higher for large imports or many concurrent browser sessions.

## Why Deploy Overload on Sealos?

- **One-click deployment**: Create the StatefulSet, entrypoint ConfigMap, persistent volume, Service, TLS Ingress, and App entry from one reviewable template.
- **Persistent training history**: SQLite data, API keys, and runtime caches live on the `1Gi` volume and survive Pod replacements.
- **Zero external infrastructure**: The application runs with its embedded SQLite database and bundled exercise catalog.
- **Automatic public HTTPS**: Receive a generated TLS hostname and App Store card with HTTP-to-HTTPS redirects.
- **Measured resource baseline**: Start from the validated `300m / 12Mi` requests and `3` CPU / `128Mi` limits that pass cold-start headroom and sustained low-load checks.
- **Kubernetes and Canvas operations**: Inspect the StatefulSet, Pod, PVC, Service, Ingress, and logs with Canvas, `kubectl`, and the Sealos AI dialog.
- **Pay-as-you-go growth**: Adjust CPU, memory, and storage through Canvas resource cards as workout history, imports, or concurrent users grow.
- **Open-source control**: Run the MIT-licensed application on infrastructure you own and connect your own MCP-compatible AI client.

## Deployment Guide

1. Open the [Overload template](https://sealos.io/products/app-store/overload) and click **Deploy Now**.
2. Keep the generated `app_name`, `app_host`, and `session_secret`, or customize the names. The template needs no user inputs. A typical deployment completes in 2-3 minutes after the image is available.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, the `vn-data-<app-name>-0` PVC is `Bound`, and the Service, Ingress, and App entry exist.
4. Inspect the startup log and confirm migrations, catalog seeding, and the HTTP listener start cleanly:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=150
```

5. Confirm the public endpoint and unauthenticated API gate:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -fsS "$BASE/api/v1/health"
curl -fsS "$BASE/api/v1/auth/registration-open"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/v1/auth/me"
```

The expected results are HTTP `200`, `{"open":true,"firstUser":true}` on a fresh database, and HTTP `401` for the protected profile route.

6. Open the App card or `https://<app-host>.<Sealos domain>/` and choose **Sign up**. Register the first account; it becomes the administrator and registration closes automatically.
7. Complete Settings with preferred units, training mode, and available equipment. Create a small workout, log sets, and confirm Dashboard and Analytics show the resulting volume and estimated one-rep-max.
8. Under **Settings → API Keys**, create an `ovl_...` key and test `/api/v1/auth/me` with `Authorization: Bearer <key>` and a JSON-RPC `initialize` request to `/mcp`.
9. Delete the Pod and confirm the account, workouts, analytics, and API key remain after the replacement Pod becomes Ready.
10. When finished, delete the Instance and verify that the derived `vn-data` PVC is also removed.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. On an empty database, open the sign-in page and choose **Sign up** (or open `/register`).

1. Enter an email, display name, and password for the first account. The first registered user becomes the `admin` automatically, and public registration is closed immediately afterward. There are no default credentials, environment-injected accounts, or public invites before this first user exists.
2. After registering, sign in at `/login` with the same email and password. The browser stores the signed `ovl_session` cookie.
3. Open **Settings → Users (Admin)** to add household members, reset a user's password, delete a user and their data, or temporarily reopen sign-up.
4. Password changes performed by an administrator invalidate the affected user's existing sessions. Overload exposes no email-based password-reset flow; store the administrator password safely. If a non-admin loses access, an administrator can set a new password from Settings.
5. Open **Settings → API Keys** to mint a user-scoped `ovl_...` token. The token works as `Authorization: Bearer ovl_...` on `/api/v1/*` and `/mcp`. Treat it as a password; revoke or replace it if exposed.
6. For streamable-HTTP MCP clients, use `https://<app-host>.<Sealos domain>/mcp` with that Bearer header. The MCP endpoint accepts API-key authentication; browser cookie authentication returns HTTP `401`.

Live verification registered the first administrator, confirmed registration closed, logged in through the browser, created a workout and logged sets, confirmed Analytics totals, created a scoped API key, authenticated `/api/v1/auth/me`, initialized MCP over HTTP, and confirmed the data persisted after deleting the Pod.

## Using Overload

### Dashboard and Analytics

The Dashboard summarizes this week's training volume, working sets, workouts, muscle recovery, recent sessions, and upcoming sessions. Analytics charts sessions against plan targets, weekly volume, estimated one-rep-max trends, sets per muscle group, and personal records. Strength estimates use the Epley formula with rep caps and optional RPE adjustments; recovery decays per-muscle fatigue over time.

### Plans and Workout Logging

Create a plan under **Plan** with training days, target muscles, exercise templates, rep ranges, notes, and deload weeks, or start from a generated plan. Generate a session and press **Start** to begin the clock. Log each set to trigger the rest timer; rate effort after a set to refine the next prescription. Finish the session to update volume, muscle sets, recovery, and personal records. Warm-up sets are excluded from volume and records.

### Exercise Catalog

The bundled catalog contains 881 exercises with photos, instructions, primary and secondary muscles, equipment, and categories. Search and filter in **Exercises**, or query `/api/v1/exercises?search=bench&limit=60` with a session cookie or Bearer key. The seed runs idempotently at every start and skips a catalog that already has rows.

### Body and Nutrition

Use **Body** to record daily weight, waist, arms, or custom measurements and view trends. Use **Nutrition** to log daily calories, protein, carbohydrates, and fat. Both datasets feed the dashboard and remain in SQLite across restarts.

### API and MCP

Create a key in **Settings → API Keys** and call the REST API:

```bash
BASE="https://<app-host>.<Sealos domain>"
KEY="ovl_your_generated_key"

curl -fsS "$BASE/api/v1/auth/me" \
  -H "Authorization: Bearer $KEY"

curl -fsS -X POST "$BASE/mcp" \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"sealos","version":"1.0"}}}'
```

For Claude Code:

```bash
claude mcp add --transport http overload \
  "https://<app-host>.<Sealos domain>/mcp" \
  --header "Authorization: Bearer $KEY"
```

The MCP server exposes user-scoped tools for reading workouts, plans, exercise statistics, personal records, weekly volume, muscle recovery, body metrics, and nutrition, plus tools for creating and updating workouts, logging sets, metrics, and nutrition, and managing plans. Copy the upstream `overload-coach` skill into your client for ready-made coaching playbooks.

## Persistent Storage and Backups

- **Volume**: One `1Gi` ReadWriteOnce claim `vn-data` on `openebs-backup` is mounted at `/data`.
- **Database**: `/data/overload.db` stores every user record, workout, set, plan, body metric, nutrition entry, API key, and setting.
- **Runtime caches**: `HOME`, npm cache, XDG cache, and `TMPDIR` are directed under `/data` so the read-only root filesystem still supports Node.js and Prisma runtime writes.
- **Restarts and upgrades**: Replacing the Pod or changing the pinned image keeps the same PVC. Prisma `migrate deploy` applies pending migrations without resetting the database, and `seed.js` skips an existing catalog.
- **Backups**: Stop writes briefly or snapshot the PVC, then back up `/data/overload.db` together with the IP/volume metadata required by `openebs-backup`. Preserve `session_secret` when recreating the deployment.
- **Deletion**: Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App entry, and ConfigMap. StatefulSet volume claim templates can leave `vn-data-<app-name>-0` behind; confirm and delete that PVC after exporting important data.

## Scaling

The template runs exactly one replica because Overload uses a single embedded SQLite database and one ReadWriteOnce `/data` volume. `deploy.cloud.sealos.io/minReplicas` and `maxReplicas` are both fixed to `1`; adding replicas would create multiple writers against separate volumes and split user data.

Scale vertically through Canvas resource cards or the StatefulSet resource fields. The validated starting point is requests `300m` CPU and `12Mi` memory with limits `3` CPU and `128Mi` memory. Cold start performs Prisma migration and catalog seeding, so lower CPU tiers showed insufficient headroom: `500m` peaked at `0.539` cores and throttled, `1` CPU peaked at `0.949` cores, and `2` CPU reached `1.537` cores in the first startup average on a repeat run. Keep `3` CPU for cold starts and normal personal use. Raise memory to `256Mi` or higher for large history imports, many users, or long-running browser sessions.

After a resource change, wait for the replacement Pod to become Ready, sign in, create and finish a test workout, verify Analytics, check logs for errors, and observe a 60-second stability window with CPU below 70% of the limit, CFS throttling below 10%, and zero OOM kills or restarts.

The `1Gi` volume normally holds personal workout history comfortably. Grow it through the StorageClass if SQLite grows close to capacity. If in-place expansion is unavailable, stop the workload, create a larger claim, copy `/data`, and attach it to the StatefulSet. For independent teams or isolated environments, deploy separate Overload instances.

## Troubleshooting

### Pod Stays Pending, CrashLoopBackOff, or Reports `/data` Permission Errors

**Symptoms:** The Pod does not become Ready, restarts, cannot open `/data/overload.db`, or logs `SQLITE_CANTOPEN` or `EACCES`.

**Cause and fix:** The container runs as UID/GID `1000` with a read-only root filesystem and writes SQLite and caches under `/data`. Confirm the `vn-data` PVC is `Bound`, the StatefulSet uses `fsGroup: 1000` and `OnRootMismatch`, and the ConfigMap mounted at `/opt/overload/entrypoint.sh` exists:

```bash
kubectl -n <namespace> get pvc,configmap,pod | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

If the volume has wrong ownership, delete the Pod so Kubernetes reapplies `fsGroup`, or restore a clean claim. Do not change `DATABASE_URL` to a relative path; the template uses `/data/overload.db`.

### First-User Registration Is Closed or Administrator Login Is Unavailable

**Symptoms:** `/register` returns HTTP `403 Registration is closed`, `/api/v1/auth/registration-open` reports `open:false`, or the sole administrator password is lost.

**Cause and fix:** Overload makes the first registered account the administrator and closes public registration immediately. Sign in with that account, then open **Settings → Users (Admin)** to create users or temporarily reopen sign-up. There are no default credentials, no environment-injected administrator password, and no email reset route. An administrator can reset any other user's password; changing a password invalidates that user's sessions. Protect the administrator password and keep a database backup. If the sole administrator is locked out, restore the database from backup or redeploy against a copy before resetting the account.

### Pod Is OOMKilled or Startup and Actions Are CPU-Throttled

**Symptoms:** Restart count rises, events show `OOMKilled` or exit code `137`, API actions time out, or cgroup counters show heavy CFS throttling.

**Cause and fix:** Cold start runs Prisma migrations and seeds 881 exercises, and the API performs password hashing with Argon2. `500m` and `1` CPU failed the cold-start CPU headroom rule; `2` CPU reached `1.537` cores in the first startup average on a repeat run. Use the validated `3` CPU / `128Mi` profile, and raise memory to `256Mi` or `512Mi` for large imports or many concurrent sessions:

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events'
```

### API or MCP Returns HTTP 401

**Symptoms:** `/api/v1/auth/me` or `/mcp` returns HTTP `401`, or Claude reports an unauthorized MCP server.

**Cause and fix:** API and MCP access require a user-scoped key created under **Settings → API Keys**, sent as `Authorization: Bearer ovl_...`. Browser cookies authenticate the web UI while `/mcp` requires API-key authentication. Confirm the header, key value, and client configuration. The MCP endpoint also requires `Accept: application/json, text/event-stream`; a missing Accept header returns HTTP `406`. Existing sessions are invalidated when an administrator changes a user's password or when `SESSION_SECRET` is rotated.

### Public URL Briefly Returns HTTP 503 After a Rollout

**Symptoms:** A request immediately after a StatefulSet restart returns HTTP `503`, then later requests return `200`.

**Cause and fix:** Kubernetes Service endpoints and Ingress upstreams can take a moment to converge after a Pod replacement. Confirm the Pod is Ready and the Service has an endpoint, then retry:

```bash
kubectl -n <namespace> get pod,svc,endpoints | grep <app-name>
curl -i "https://<app-host>.<Sealos domain>/api/v1/health"
```

A persistent `503` indicates a failed Pod, mismatched Service selector, or broken Ingress backend rather than normal convergence.

### Deleting an Instance Leaves a PVC Behind

**Symptoms:** The StatefulSet, Pod, Service, Ingress, and App are removed, while `vn-data-<app-name>-0` remains in the namespace.

**Cause and fix:** StatefulSet `volumeClaimTemplates` are not removed automatically with the workload. Back up `/data/overload.db` first, confirm the exact PVC name and application, then delete the retained claim when its data is no longer needed.

### Expected Startup Warnings Appear in Logs

**Symptoms:** Logs include Prisma's notice about the `package.json#prisma` configuration field or other routine migration/seed notices.

**Cause and fix:** The image prints a Prisma configuration deprecation warning during `migrate deploy`, while migrations and seeding succeed. Treat repeated uncaught exceptions, `SQLITE_CANTOPEN`, `EACCES`, `OOMKilled`, failing probes, and HTTP `5xx` responses as actionable failures.

For further help, see the [Overload README](https://github.com/eng1n88r/overload/blob/v0.7.0/README.md), [GitHub issues](https://github.com/eng1n88r/overload/issues), and [Sealos documentation](https://sealos.io/docs).

## License

Overload is licensed under the [MIT License](https://github.com/eng1n88r/overload/blob/v0.7.0/LICENSE). Copyright (c) 2026 Viktar Hushchynski. This Sealos template follows the license of the `labring-actions/templates` repository; third-party libraries and container base images retain their own licenses.
