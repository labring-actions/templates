# Deploy and Host Pad on Sealos

Pad is a self-hosted project and document workspace with issues, flexible collections, rich-text editing, real-time collaboration, local attachments, and agent-friendly CLI and API workflows. This Sealos template runs the digest-pinned official Pad v0.25.0 image in a single-replica StatefulSet with public HTTPS, persistent storage, and an optional KubeBlocks PostgreSQL 16.4 database.

![Pad website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pad/website-screenshot.webp)

## About Hosting Pad

Pad combines a single Go server with an embedded SvelteKit web interface on port `7777`. Teams use it for tasks, ideas, plans, docs, conventions, playbooks, custom collections, wiki-links, search, version history, and real-time co-editing. The same binary powers the web UI, REST API, CLI, and agent workflows, with role-based workspace access and API tokens available from the interface.

This Sealos template deploys one StatefulSet with a 1Gi ReadWriteOnce `/data` volume, a ClusterIP Service, a root TLS Ingress, a dedicated WebSocket and SSE Ingress, and a Sealos App entry. SQLite is the default database. Setting the boolean input `enable_postgresql` to `true` adds a KubeBlocks PostgreSQL 16.4.0 Cluster, its RBAC resources, a `pg-init` Job, and a `wait-for-postgresql` init container while keeping attachments on `/data`.

Pad runs as a single-replica application because collaborative editing rooms are maintained inside the Pad process. The template fixes the workload at one replica and stores attachments under `/data/attachments` in both database modes. The template includes no Redis, object storage bucket, or email provider.

## Common Use Cases

- **Personal and team project tracking**: manage tasks, priorities, plans, ideas, due dates, custom fields, and cross-collection relationships in one private workspace.
- **Technical documentation and decision logs**: write rich-text docs and specs with Markdown support, wiki-links, version history, comments, and full-text search.
- **AI-assisted engineering workflows**: run Pad's CLI and documented agent workflows against a self-hosted server, with named agent attribution and workspace conventions and playbooks.
- **Real-time team planning**: co-edit item documents over WebSockets while board, list, table, dashboard, and activity views stay synchronized.
- **Self-hosted attachment and knowledge management**: keep uploaded images and files on Kubernetes persistent storage alongside searchable project records.

## Dependencies for Pad Hosting

The default SQLite mode creates one StatefulSet, one ClusterIP Service, two TLS Ingresses, one Sealos App entry, and one 1Gi ReadWriteOnce volume at `/data`. The optional PostgreSQL mode adds KubeBlocks RBAC resources, a single-replica PostgreSQL `16.4.0` Cluster with a 1Gi `openebs-backup` data claim, a `pg-init` Job, and a `wait-for-postgresql` init container. Both database modes use the same PostgreSQL client image for database readiness and creation tasks.

Pad serves the web UI, API, collaborative WebSocket endpoint, and SSE event stream through the generated HTTPS hostname. The application needs outbound HTTPS access when you configure optional upstream integrations such as webhooks or external services. This template runs without a managed cache, object storage bucket, or SMTP service.

### Deployment Dependencies

- [Pad official website](https://getpad.dev) - Product overview, documentation entry, mobile apps, and release information
- [Pad documentation](https://getpad.dev/docs) - User, deployment, CLI, API, and agent documentation
- [Pad deployment guide](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/deployment.md) - Environment variables, PostgreSQL and Redis topology, Kubernetes manifest guidance, and single-replica collaboration requirements
- [Pad backup and restore guide](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/backup.md) - SQLite and PostgreSQL backup, restore, encryption-key, and attachment backup requirements
- [Pad Docker Compose configuration](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docker-compose.yml) - Official container runtime, environment wiring, and database deployment pattern
- [Pad official container image](https://github.com/PerpetualSoftware/pad/pkgs/container/pad) - Published multi-architecture `ghcr.io/perpetualsoftware/pad` images
- [Pad GitHub repository](https://github.com/PerpetualSoftware/pad) - Source code, releases, issues, and project documentation
- [Pad v0.25.0 README](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/README.md) - Feature overview, installation paths, first-admin setup, CLI reference, and compatibility notes
- [Pad GitHub Issues](https://github.com/PerpetualSoftware/pad/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, public networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **Pad StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp, drops all Linux capabilities, and mounts the `vn-data` persistent volume at `/data`.
- **Pad main container (`${{ defaults.app_name }}`)**: runs the digest-pinned official v0.25.0 image and exposes port `7777/tcp`. The same Go binary serves the embedded SvelteKit UI, REST API, `/api/v1/health*` probes, `/api/v1/collab/{itemID}` collaborative WebSockets, and `/api/v1/events` SSE updates. SQLite mode stores the database in `/data`; PostgreSQL mode stores relational records in KubeBlocks. Attachment bytes remain in `/data/attachments` in both modes.
- **`wait-for-postgresql` init container**: created only when `enable_postgresql` is `true`. It uses `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`, reads `host`, `port`, `username`, and `password` from `${{ defaults.app_name }}-pg-conn-credential`, polls `SELECT 1` against the `pad` database for up to 300 seconds, and then exits so the main container can start.
- **`pg-init` Job (`${{ defaults.app_name }}-pg-init`)**: created only when `enable_postgresql` is `true`. It uses the same PostgreSQL client image and KubeBlocks credential Secret, waits up to 180 seconds for PostgreSQL readiness, checks for the `pad` database, and creates it idempotently with `createdb` when absent. The Job runs with `backoffLimit: 5`, `activeDeadlineSeconds: 600`, `ttlSecondsAfterFinished: 300`, a disabled ServiceAccount token, and UID/GID `70:70`.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: created only when `enable_postgresql` is `true`, using API `apps.kubeblocks.io/v1alpha1`, cluster definition `postgresql`, version `postgresql-16.4.0`, one component named `postgresql`, one replica, `switchPolicy.type: Noop`, disabled exporter, running logs enabled, and preferred pod anti-affinity. Its `data` claim requests 1Gi ReadWriteOnce on `openebs-backup`.
- **KubeBlocks RBAC resources (`${{ defaults.app_name }}-pg`)**: conditional ServiceAccount, Role, and RoleBinding used by the Database Provider resources. They carry the `sealos-db-provider-cr` and `app.kubernetes.io/instance` labels required by Sealos database discovery.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` to the main container's `http` port on `7777/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and HTTP-to-HTTPS redirect, routes `/` to the application Service on port `80`, permits `32m` request bodies, sets 64k client and proxy buffers with enlarged header buffers, disables response buffering, configures 300-second read and send timeouts with HTTP/1.1 proxying, and caches common script, style, and image assets for 30 days.
- **WebSocket and SSE Ingress (`${{ defaults.app_name }}-ws`)**: uses the same TLS hostname, routes `/api/v1/collab` and `/api/v1/events` to the application Service, sets `backend-protocol: WS`, applies WebSocket upgrade headers, disables buffering, and extends read and send timeouts to 3600 seconds for persistent collaborative editing and live event streams.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop, with the Pad name and icon.
- **Persistent application volume (`vn-data`)**: one 1Gi ReadWriteOnce volume claim on `openebs-backup`, mounted at `/data` in the Pad container. It persists `/data/pad.db` in SQLite mode, `/data/attachments` in both modes, and the one-time `/data/.bootstrap-token` file while first-admin setup is pending.

**Configuration:**

- **Images**: `ghcr.io/perpetualsoftware/pad:0.25.0@sha256:545db00d3557eeecf5c8657260179fd24c9635dcb8a8b855337324f6406abc01` for Pad and `public.ecr.aws/docker/library/postgres:16.4-alpine` for the conditional PostgreSQL init container and Job. The KubeBlocks database component uses version `postgresql-16.4.0`.
- **Generated defaults**: `app_name` and `app_host` follow the `pad-<random>` pattern with eight generated characters. `pad_encryption_key` is generated as a 64-character lowercase hexadecimal string and passed as `PAD_ENCRYPTION_KEY`, keeping server identity stable across Pod restarts. Preserve this value when restoring or moving an instance.
- **Template input**: `enable_postgresql` is a boolean defaulting to `false`. With `false`, the StatefulSet sets `PAD_DB_DRIVER=sqlite` and stores relation data in `/data`. With `true`, it sets `PAD_DB_DRIVER=postgres`, maps `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` from `${{ defaults.app_name }}-pg-conn-credential`, sets `PGPASSWORD`, and composes `PAD_DATABASE_URL=host=$(PG_HOST) port=$(PG_PORT) user=$(PG_USER) dbname=pad sslmode=disable`.
- **Public and internal URLs**: `PAD_URL` and `PAD_CORS_ORIGINS` use `https://<app_host>.<Sealos domain>`, `PAD_SECURE_COOKIES=true`, `PAD_HOST=0.0.0.0`, and `PAD_PORT=7777`. The ClusterIP Service exposes port `80`, and both Ingress resources terminate TLS at the same generated hostname.
- **Runtime settings**: `PAD_DATA_DIR=/data`, `PAD_LOG_LEVEL=info`, `TZ=Asia/Shanghai`, `PAD_SSE_MAX_CONNECTIONS=1000`, `PAD_SSE_MAX_PER_WORKSPACE=100`, `PAD_SSE_MAX_PER_USER=50`, and `PAD_COLLAB_MAX_PER_USER=50`. Pad exposes SSE and collaborative connection limits per running instance.
- **Health probes**: startup and readiness probes call `GET /api/v1/health/ready` on port `7777` with 5-second and 10-second periods, 5-second timeouts, and failure thresholds of `60` and `6`. The liveness probe calls `GET /api/v1/health/live` with a 30-second period, 5-second timeout, and failure threshold of `3`. `GET /api/v1/health` provides the general health endpoint.
- **Security context**: the main container runs as UID/GID `1000:1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all Linux capabilities dropped, and ServiceAccount token mounting disabled. The PostgreSQL init container and Job use the same restricted pattern as UID/GID `70:70`.
- **First-boot authentication**: the template leaves `PAD_BYPASS_SETUP_TOKEN` unset, so a fresh instance generates a one-time bootstrap token, writes `/data/.bootstrap-token`, and prints a `Pad first-run setup` link containing `/setup#token=<token>` in container logs. The first admin created through that link consumes the token. Pad provides no default administrator email or password, and `/setup` closes after the first admin exists.
- **Attachments and persistence**: attachment files live at `/data/attachments` in both SQLite and PostgreSQL deployments, while the database stores attachment metadata. The 1Gi `vn-data` claim also stores SQLite state in default mode. Live Pod replacements preserved saved data and uploaded files in both database modes, the PostgreSQL branch retained an authenticated session, and the `pad` database contained the expected application tables.
- **Backup contract**: back up the database, `/data/attachments`, and the deployment's `PAD_ENCRYPTION_KEY` together. `pad db backup` uses SQLite `VACUUM INTO` in SQLite mode and `pg_dump` in PostgreSQL mode; the official image includes PostgreSQL 17 clients. Database backup files exclude attachments. `pad db restore` supports both database modes, and `pad workspace export`/`import` provides portable workspace bundles.
- **Single-replica collaboration constraint**: upstream documents that each item's collaborative edit room and op-log serialization live inside one Pad process. The template keeps the StatefulSet, Service, Ingress, and Launchpad manager identity aligned at one replica. PostgreSQL stores relational data, while `/data/attachments` remains on a ReadWriteOnce volume and Redis is not deployed.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pad main container | 50m | 500m | 12Mi | 128Mi | 1Gi at `/data` |
| `wait-for-postgresql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL 16.4.0 component | 50m | 500m | 51Mi | 512Mi | 1Gi data claim |

Live Sealos validation on 2026-12-16 exercised the SQLite and KubeBlocks PostgreSQL branches with the final Pad limits of `500m` CPU and `128Mi` memory. The SQLite instance reached Ready in about 3 seconds; the PostgreSQL instance reached Ready in about 2 seconds after `pg-init` completed and `wait-for-postgresql` succeeded. Over cold startup, authenticated browser actions, API checks, uploads, and a 60-second stability observation, SQLite peaked at `0.123` CPU cores and `40.7Mi` memory with `6/133` (`4.51%`) throttled CFS periods. PostgreSQL peaked at `0.187` CPU cores and `30.8Mi` memory with `6/171` (`3.51%`) throttled CFS periods. Both runs recorded zero OOM kills, zero restarts, and zero readiness flaps. The earlier SQLite `500m / 256Mi` tier recorded `0.120` CPU cores, `38.9Mi` memory, and `8/149` (`5.37%`) throttled periods; stepping the memory limit down to `128Mi` remained stable within the validation window.

## Why Deploy Pad on Sealos?

- **One-click complete workspace**: create the StatefulSet, persistent volume, Service, root HTTPS Ingress, WebSocket and SSE Ingress, App entry, and optional KubeBlocks PostgreSQL Cluster from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate for the web UI, API, collaborative WebSocket connections, and event streams, with secure-cookie settings applied automatically.
- **Persistent self-hosted data**: keep SQLite records in default mode or PostgreSQL records in a managed cluster, with attachment bytes stored under `/data/attachments` on Kubernetes persistent storage.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVC, Service, both Ingresses, the `pg-init` Job, and the optional KubeBlocks Cluster in Sealos Canvas, and review probe status and logs in one place.
- **Pay-as-you-go resources**: start from the validated `50m / 12Mi` requests and `500m / 128Mi` limits for the application, then adjust CPU, memory, and storage through resource cards as usage grows.
- **Canvas and AI dialog**: review workload health, logs, resource consumption, and storage usage from the Sealos workspace and use the AI dialog for operations guidance.
- **Security-focused defaults**: run as non-root with dropped capabilities, seccomp, disabled ServiceAccount tokens, digest-pinned application images, one-time bootstrap-token setup, TLS termination, and secure cookies.
- **Optional managed PostgreSQL**: enable `enable_postgresql` to provision KubeBlocks PostgreSQL 16.4 with Secret-backed credentials and automated database creation while preserving the persistent attachment directory.
- **Agent-ready workflow**: Pad's embedded CLI, REST API, workspace roles, version history, conventions, and playbooks support human and AI-agent collaboration from a single self-hosted endpoint.

## Deployment Guide

1. Open the [Pad template](https://sealos.io/products/app-store/pad) and click **Deploy Now**.
2. Keep `enable_postgresql` disabled to deploy SQLite on the persistent application volume, or enable it to provision a KubeBlocks PostgreSQL 16.4 Cluster with its own 1Gi data claim. Confirm the generated `app_name` and `app_host` values, then submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Services, Ingresses, logs, and optional database resources.
4. Wait for the Pad Pod to report `1/1 Running`, the `vn-data` PVC to report `Bound`, and restarts to remain at zero. When PostgreSQL is enabled, also confirm the `<app-name>-pg` KubeBlocks Cluster reports `Running`, the `<app-name>-pg-init` Job reports `Complete`, and the `wait-for-postgresql` init container completed successfully.
5. Open Canvas and inspect the Pad container logs for the `Pad first-run setup` banner, or retrieve the setup link from a terminal:

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -A6 'Pad first-run setup'
   ```

6. Open the printed `https://<app-host>.<Sealos domain>/setup#token=<one-time-token>` link and create the first administrator with an email address, display name, and password of at least 8 characters and at most 72 bytes. If the banner has rotated out of the log tail, read the token from `/data/.bootstrap-token` and construct the same `/setup#token=<token>` URL.
7. After the administrator is created, confirm the setup URL is consumed and sign in at `https://<app-host>.<Sealos domain>/login`. Create a workspace, add a custom collection and item, edit a document body, and upload a test attachment to exercise the database and `/data` storage paths.
8. Open the same item in two browser tabs and edit it to confirm real-time collaboration, or inspect the `/api/v1/collab/{itemID}` WebSocket connection and `/api/v1/events` SSE stream through browser developer tools.
9. When PostgreSQL is enabled, confirm Pad logs show `Database using PostgreSQL`, verify the `pad` database contains the application tables, and check that uploaded attachments appear under `/data/attachments`.
10. Sign out and sign back in, then review container logs, resource cards, PVC usage, and database status in Canvas before relying on the instance for production work.

## Login and First Access

The public login entry is `https://<app-host>.<Sealos domain>/login`. On a fresh instance with no users, the root URL directs visitors to `/setup`. Pad generates a one-time bootstrap token, writes it to `/data/.bootstrap-token`, and logs a `Pad first-run setup` banner with the full URL `https://<app-host>.<Sealos domain>/setup#token=<one-time-token>`. This template keeps the bootstrap token gate enabled and provides no preseeded administrator account or default password.

First-login steps:

1. Retrieve the setup URL from the Pad container logs:

   ```bash
   kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -A6 'Pad first-run setup'
   ```

   Alternatively, copy the token from `/data/.bootstrap-token` inside the Pod and append it to `/setup#token=<token>` on the public hostname.

2. Open the link in a browser. The setup page accepts an administrator email, display name, and password. Passwords must contain at least 8 characters and use at most 72 bytes.
3. Submit the form. Pad creates the first administrator, consumes the bootstrap token, and removes the setup banner on subsequent checks.
4. Sign in at `https://<app-host>.<Sealos domain>/login` with the new email and password.
5. Confirm the workspace dashboard loads, then use workspace settings to invite additional members with `owner`, `editor`, or `viewer` roles. Existing administrators can manage accounts under **Admin → Users** and create scoped API tokens under **Settings → API tokens**.
6. Sign out and sign back in to confirm the saved credentials and session flow.

Password recovery:

- This template configures no email provider, so the `/forgot-password` email flow cannot deliver messages.
- An authenticated administrator can reset another user's password under **Admin → Users**.
- For a locked-out administrator, run Pad's server-side recovery command inside the Pod:

  ```bash
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email>
  ```

  The command uses the loopback-only `POST /api/v1/auth/local-reset` endpoint and prints a single-use reset link. Add `--temp-password` to generate a temporary password and sign out all existing sessions; replace the temporary password immediately after signing in.
- The local reset endpoint accepts loopback requests from inside the Pod and rejects remote or proxied requests. Keep a backup of `/data`, the database, and the encryption key so credentials and server identity can be restored together.

## Using Pad

- **Workspace dashboard and collections**: create workspaces, built-in or custom collections, typed fields, items, priorities, statuses, relations, plans, and progress views. Pad includes Tasks, Ideas, Plans, Docs, Conventions, and Playbooks collections plus a customizable dashboard and full-text search.
- **Rich-text editing and history**: edit item documents in the Tiptap-based editor with Markdown support, auto-save, wiki-links, comments, checklists, and version history. Live validation created a custom collection, an item, body content, and a searchable record in both database modes.
- **Real-time collaboration**: collaborative editing uses one WebSocket per open item at `/api/v1/collab/{itemID}`. The dedicated `<app-name>-ws` Ingress upgrades this route and disables proxy buffering with 3600-second timeouts. Live validation opened authenticated WebSocket collaboration connections successfully.
- **Live events**: workspace activity and watch streams use `/api/v1/events` and `/api/v1/events/stream`. Live validation confirmed `text/event-stream` delivery and a `connected` event through the public Ingress.
- **Attachments**: attach images and files to items through the editor or API. Files are stored at `/data/attachments`, while the database keeps metadata, orphan-GC settings, and per-workspace limits. Live validation uploaded a PNG attachment in both SQLite and PostgreSQL modes, confirmed storage under `/data/attachments`, and verified persistence across Pod replacement.
- **CLI and API**: the official image includes the `pad` CLI. Run `kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad --help` inside the Pod to inspect server, backup, auth, workspace, item, and portability commands. API tokens created in the UI can authenticate scripts and agents through the public HTTPS endpoint.
- **Health and API behavior**: `GET /api/v1/health`, `/api/v1/health/ready`, and `/api/v1/health/live` return health status. Live validation confirmed `/api/v1/health/ready` returns HTTP `200` when ready, a missing API route returns HTTP `404`, and SPA routes refresh correctly.
- **Data portability and backups**: `pad db backup` creates an online-safe SQLite file with `VACUUM INTO` or a PostgreSQL SQL dump with `pg_dump`. Run it inside the container and copy the output off the volume:

  ```bash
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad db backup -o /data/pad-backup.db
  kubectl cp <namespace>/<app-pod>:/data/pad-backup.db ./pad-backup.db -c <app-name>
  kubectl exec -n <namespace> <app-pod> -c <app-name> -- tar -C /data -cf - attachments > pad-attachments.tar
  ```

  In PostgreSQL mode, use a `.sql` output path and include the same `/data/attachments` archive. Preserve the deployment's `PAD_ENCRYPTION_KEY` alongside both artifacts. Use `pad workspace export` and `pad workspace import` for portable workspace bundles.
- **Upgrades**: Pad automatically applies pending database migrations at startup. In SQLite mode, Pad writes a `pad.db.pre-<version>-m<migration>` snapshot before applying pending migrations. In PostgreSQL mode, take a database backup and snapshot the KubeBlocks claim before changing the image tag. A newer database schema causes older binaries to refuse startup until you upgrade or restore a compatible backup.
- **Single-replica operation**: keep one Pad replica for collaborative editing consistency. PostgreSQL stores relational data in KubeBlocks, while local attachment storage and in-process collaboration rooms remain tied to the single Pad Pod.

## Scaling

Keep the Pad StatefulSet at exactly one replica. Pad maintains collaborative editing rooms and serializes item op-log writes inside the running process; upstream documentation explicitly requires one replica because a second Pod creates a separate room for the same item and misses concurrent edits. The template sets Launchpad minimum and maximum replica annotations to `1` and mounts a ReadWriteOnce `/data` volume. Enabling `enable_postgresql` moves relational data to KubeBlocks, while attachments continue to use the ReadWriteOnce `/data` claim and this template includes no Redis component, so horizontal scaling remains unsupported.

Scale the single-replica Pod vertically through the StatefulSet resource card. The validated starting profile is `50m` CPU and `12Mi` memory requests with `500m` CPU and `128Mi` memory limits. In live validation, SQLite peaked at `0.123` CPU cores and `40.7Mi` memory with `4.51%` CFS throttling, and PostgreSQL peaked at `0.187` CPU cores and `30.8Mi` memory with `3.51%` CFS throttling, with zero restarts or OOM kills. Increase CPU and memory when adding heavier collaborative edits, larger searches, or more concurrent users, keeping values on the Sealos resource ladder. After any resource change, perform a fresh rollout and verify cold startup, first-admin or login access, item and attachment writes, WebSocket collaboration, SSE events, logs, OOM events, and at least 60 seconds of stability.

Expand the 1Gi `vn-data` claim as project history, search indexes, and attachments grow. Use a storage class that supports volume expansion, or stop the StatefulSet, provision a larger replacement claim, restore the database and `/data/attachments` data, and start one replica again. When `enable_postgresql` is enabled, adjust the separate 1Gi KubeBlocks `data` claim for relational growth through the database resource card. Back up the database, attachments, and encryption key before resizing storage or switching database modes.

## Troubleshooting

### The setup page asks for an unknown token, or `/setup` stops working

Pad prints the first-run setup link only while no users exist. Inspect the current Pod and logs for the setup banner:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -A6 'Pad first-run setup'
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data/.bootstrap-token
```

If `/data/.bootstrap-token` exists, copy its contents and open `https://<app-host>.<Sealos domain>/setup#token=<token>`. After the first administrator is created, Pad consumes the token and returns the normal login page, so subsequent visits belong at `/login`. When the first administrator's password is lost, use the recovery command below. The template leaves `PAD_BYPASS_SETUP_TOKEN` unset and requires the one-time token for first-admin creation.

### Password recovery or forgot-password email fails

This template runs without an email provider, so `/forgot-password` cannot send a reset email. An existing administrator can reset other users under **Admin → Users**. For an administrator who cannot sign in, execute the recovery command in the Pad container:

```bash
kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- pad auth reset-password <email> --temp-password
```

The first command prints a single-use reset link. The second sets a random temporary password and signs out existing sessions. The underlying `POST /api/v1/auth/local-reset` endpoint accepts loopback traffic only, so run `pad auth reset-password` inside the Pod. If the command fails, verify that the main container is Ready, `PAD_PORT=7777` is active, and the email matches an existing user.

### Pod stays `Pending`, `0/1`, or never becomes Ready

Inspect the Pod events, PVC binding, init status, and container logs:

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
curl -i 'https://<app-host>.<Sealos domain>/api/v1/health/ready'
```

Confirm `vn-data` is `Bound` and writable by UID `1000`. In SQLite mode, verify the StatefulSet has no `wait-for-postgresql` init container and sets `PAD_DB_DRIVER=sqlite`. In PostgreSQL mode, check the KubeBlocks Cluster, Job, Secret, and init container:

```bash
kubectl get cluster.apps.kubeblocks.io,secret,job,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-postgresql --tail=200
kubectl logs -n <namespace> <app-pad-pg-init-pod> --tail=200
```

The Cluster `<app-name>-pg` must reach `Running`, the `<app-name>-pg-conn-credential` Secret must contain `host`, `port`, `username`, and `password`, and `pg-init` must create the `pad` database. When the main log shows `Database using PostgreSQL`, the database branch is active. Changing `enable_postgresql` on an existing deployment does not copy existing SQLite rows into PostgreSQL; export or migrate the data explicitly before switching modes.

### Real-time editing or live events disconnect, or WebSocket routes return errors

Verify both Ingress resources, the Service, the single replica count, and application logs:

```bash
kubectl get statefulset,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300 | grep -i -E 'collab|websocket|event|error|warn'
curl -i -H 'Accept: text/event-stream' 'https://<app-host>.<Sealos domain>/api/v1/events'
```

The root Ingress handles `/` with 300-second timeouts, while `<app-name>-ws` routes `/api/v1/collab` and `/api/v1/events` with `backend-protocol: WS`, proxy buffering disabled, upgrade headers, and 3600-second timeouts. Confirm the StatefulSet replica count stays at `1`. Exceeding `PAD_COLLAB_MAX_PER_USER=50` returns `429 collab_limit_exceeded`, and exceeding the SSE limits returns `429 sse_limit_exceeded`; these limits apply per running instance. A browser refresh reconnects streams, and Pad replays persisted collaborative updates from the op-log.

### CPU throttling, OOMKilled, or slow cold startup

The validated baseline is `50m / 12Mi` requests and `500m / 128Mi` limits for Pad. Inspect live usage, termination reasons, and cgroup counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

The final validation tier stayed below `5%` CFS throttling on both SQLite and PostgreSQL with zero OOM kills or restarts. For larger workspaces, higher concurrent editing, or heavy attachment activity, raise CPU and memory one Sealos ladder step at a time, then run a fresh rollout and repeat login, write actions, WebSocket and SSE checks, log review, and a 60-second stability window. Keep requests aligned with the ladder mapping for the chosen limit.

### Attachments return `404 blob_missing`, or a restore loses files

Confirm the PVC is mounted and inspect the attachment directory:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /data /data/attachments
```

Pad stores attachment files under `/data/attachments` in every database mode, and `pad db backup` or `pg_dump` excludes that directory. Treat the database, `/data/attachments`, and the deployment's `PAD_ENCRYPTION_KEY` as one backup unit. Restore all three from the same point in time. A file missing from `/data/attachments` returns `404 blob_missing` even when its database metadata remains. Orphan GC uses `PAD_ORPHAN_GC_GRACE` (default `720h`, 30 days) and `PAD_ORPHAN_GC_INTERVAL` (default `24h`); deleted attachment files remain restorable for the grace period minus 15 minutes.

To restore a SQLite database, stop the StatefulSet first, mount the same `vn-data` volume in a maintenance Pod with the Pad image and environment, run `pad db restore <backup-file>`, copy `/data/attachments` back from the matched archive, and restart the StatefulSet with one replica. For PostgreSQL, restore with `pad db restore <dump-file>` against the KubeBlocks connection and restore the matched `/data/attachments` directory. Keep the original `PAD_ENCRYPTION_KEY`; changing it changes server identity and invalidates pinned mobile connections.

### Database schema errors appear after an image change

Pad applies pending migrations automatically at startup and writes a SQLite pre-migration snapshot named `pad.db.pre-<version>-m<migration>`. If a Pod fails with a message such as `database schema is newer than this pad binary`, the deployed image is older than the existing schema. Deploy the newer Pad image again, or restore a pre-upgrade backup while the workload is stopped. For PostgreSQL upgrades, take a `pad db backup` or snapshot the KubeBlocks data claim before changing the image tag. Verify `GET /api/v1/health` and `/api/v1/health/ready` after the rollout.

### Getting Help

- [Pad deployment guide](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/deployment.md)
- [Pad backup and restore guide](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/docs/backup.md)
- [Pad official documentation](https://getpad.dev/docs)
- [Pad GitHub Issues](https://github.com/PerpetualSoftware/pad/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Pad is released under the [Apache License 2.0](https://github.com/PerpetualSoftware/pad/blob/v0.25.0/LICENSE). Review the upstream license and third-party notices before copying, modifying, or redistributing the application.
