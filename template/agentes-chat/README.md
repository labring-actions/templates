# Deploy and Host agentes.chat on Sealos

agentes.chat is an open-source, self-hosted Slack alternative where teams and AI agents collaborate in shared channels, threads, direct messages, tasks, Drive, Wiki, routines, and approval flows. This Sealos template runs the pinned `0.1.31` server as a single-replica StatefulSet with KubeBlocks PostgreSQL 16.4 and pgvector, a private Sealos object storage bucket or a `1Gi` local files volume, a public HTTPS Ingress, and first-account owner setup.

![agentes.chat official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/agentes-chat/website-screenshot.webp)

## About Hosting agentes.chat

The template deploys one hardened application StatefulSet, one KubeBlocks PostgreSQL 16.4 Cluster with pgvector, a database initialization Job, a `wait-for-postgres` init container, a ClusterIP Service, a TLS Ingress, and a Sealos App entry. PostgreSQL stores users, workspaces, messages, agents, tasks, routines, Wiki pages, and Drive metadata in a `1Gi` ReadWriteOnce volume on `openebs-backup`. Uploaded Drive bytes use a `1Gi` ReadWriteOnce volume at `/data/files` when `enable_s3_storage=false`, or a dedicated private Sealos `ObjectStorageBucket` when `enable_s3_storage=true`.

The application image bundles the Hono API, React web interface, WebSocket/SSE realtime server, PostgreSQL migrations, and the `AGENTES_SECRET` key used for sessions and encrypted provider credentials. The template sets `DATABASE_POOL_MAX=3`, `OUTBOX_MAX_IN_FLIGHT_CEILING=12`, `OUTBOX_MAX_IN_FLIGHT=12`, `OUTBOX_QUICK_SLOTS=4`, and `MACHINE_HELLOS_AT_ONCE=2` to fit the verified `500m / 512Mi` profile. PostgreSQL uses tuned startup settings (`shared_buffers=16MB`, `max_connections=32`, `work_mem=1MB`, `temp_buffers=1MB`, `maintenance_work_mem=8MB`, `effective_cache_size=64MB`, and `jit=off`).

Live Sealos validation on 2026-12-19 exercised both storage branches. The first registered user became owner, completed the four-step onboarding, skipped the optional Jev setup, posted in `#general`, created a channel, created an agent, uploaded and downloaded Drive files, logged out, and logged back in with all data retained. The S3 branch stored a `55`-byte upload in the private bucket; the downloaded file and bucket object both matched the source SHA-256 `103c7b9ae6f377324745f76b508a5af0b87efd5f86ab9db6b9c57cda817ad962`, while anonymous object access returned HTTP `403`. Both branches reached Ready with zero restarts and zero OOM events.

## Common Use Cases

- **Team chat with AI agents**: Run shared channels, threads, direct messages, notifications, approvals, and agent budgets in one self-hosted workspace.
- **AI-assisted development and operations**: Give agents models, MCP connectors, skills, routines, tasks, memory, Wiki access, and connected computers or browsers for controlled work.
- **Knowledge and file collaboration**: Keep conversations, project tasks, Wiki pages, document versions, and uploaded files with access control in one workspace.
- **Private team deployment**: Operate the workspace on Sealos with managed PostgreSQL, persistent storage, a TLS hostname, and a private object storage option.
- **Automation and approvals**: Schedule recurring routines or event-driven work, route messages to agents, and require human approval for sensitive operations.
- **Multi-client access**: Use the web app, desktop app, phone app, or API clients against the same self-hosted server address.

## Dependencies for agentes.chat Hosting

- A Sealos workspace able to schedule the validated requests of `50m` CPU and `51Mi` memory with limits of `500m` CPU and `512Mi` memory for the application and PostgreSQL containers.
- One KubeBlocks PostgreSQL `16.4.0` Cluster with pgvector enabled and a `1Gi` ReadWriteOnce volume on `openebs-backup`.
- A storage decision for `enable_s3_storage`: `false` provisions one `1Gi` ReadWriteOnce volume for `/data/files`; `true` provisions one private Sealos `ObjectStorageBucket` for uploaded Drive files.
- A public HTTPS hostname with upgrade support for WebSocket and SSE traffic. The Ingress supplies managed TLS, HTTP-to-HTTPS redirect, HTTP/1.1 proxy handling, buffering disabled for streams, and 300-second read and send timeouts.
- A unique `app_name` and `app_host` for each deployment. `PUBLIC_URL` is generated from the public hostname, and browser sessions require the matching HTTPS origin.
- Outbound HTTPS access from the server to the AI providers, MCP connectors, and other external services configured by the operator. The application also supports optional local or private model endpoints through an operator-managed configuration.
- A modern browser with JavaScript, WebSocket, and file upload support. The server needs no external Redis, message broker, or speech service for the validated core workspace.
- Operator-managed backups for the PostgreSQL volume, uploaded files, and the generated `AGENTES_SECRET`. SMTP and commercial email keys are omitted from the template, so email-based password reset stays off by default.

### Deployment Dependencies

- [agentes.chat official website](https://agentes.chat) - Product overview, hosted option, and self-hosting entry point.
- [agentes.chat documentation](https://agentes.chat/docs) - Product guides, feature descriptions, and deployment documentation.
- [agentes.chat GitHub repository](https://github.com/agentes-chat/agentes-chat) - Application source code, issue tracker, discussions, and release history.
- [Official self-hosting guide](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/SELF_HOSTING.md) - Requirements, domains, reverse proxy behavior, signup rules, S3 settings, backups, and operational guidance for `v0.1.31`.
- [Official Docker Compose file](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/docker-compose.yml) - Upstream PostgreSQL 18 with pgvector, application, speech, embeddings, and optional proxy/Tailscale definitions.
- [Official Dockerfile](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/Dockerfile) - Image build, runtime entrypoint, bundled web assets, and server process.
- [agentes.chat container package](https://github.com/agentes-chat/agentes-chat/pkgs/container/agentes) - Published GHCR image referenced by this template.
- [agentes.chat v0.1.31 release](https://github.com/agentes-chat/agentes-chat/releases/tag/v0.1.31) - Release corresponding to the pinned image digest.
- [agentes.chat GitHub issues](https://github.com/agentes-chat/agentes-chat/issues) - Bug reports, feature requests, and troubleshooting support.
- [agentes.chat discussions](https://github.com/agentes-chat/agentes-chat/discussions) - Community questions, deployment notes, and roadmap discussions.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/agentes-chat`)**: Defines the `agentes.chat` title, official website, GitHub repository, bilingual descriptions, icon, website screenshot, README links, `tool` and `ai` categories, generated `app_name`, `app_host`, and `agentes_secret`, and the boolean `enable_s3_storage` input.
- **Conditional storage resources**: With `enable_s3_storage=true`, the template creates a private `ObjectStorageBucket` named after the generated application. With `enable_s3_storage=false`, it creates a ConfigMap named `<app>-local-storage` with `storage-mode=local-filesystem` and `files-dir=/data/files`.
- **PostgreSQL RBAC**: Creates a ServiceAccount, Role, and RoleBinding named `<app>-pg` for the KubeBlocks database controller.
- **KubeBlocks `Configuration` (`<app>-pg-postgresql`)**: References the `<app>-pg` Cluster and sets PostgreSQL configuration before the Cluster starts. It tunes `effective_cache_size=64MB`, `jit=false`, `maintenance_work_mem=8MB`, `max_connections=32`, `shared_buffers=16MB`, `temp_buffers=1MB`, and `work_mem=1MB`.
- **KubeBlocks `Cluster` (`<app>-pg`)**: Runs PostgreSQL `16.4.0` with one replica, preferred pod anti-affinity, embedded pgvector (`KB_EMBEDDED_PGVECTOR=on`), a `1Gi` ReadWriteOnce `data` volume on `openebs-backup`, and termination policy `Delete`. The operator creates the PostgreSQL Pod with database and management sidecars.
- **Database initialization Job (`<app>-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL, create the `agentes` database when missing, enable the `vector` extension, and verify the extension exists. The Job allows `1800` seconds, retries up to `10`, and keeps completed metadata for `300` seconds.
- **Application StatefulSet (`<app>`)**: Runs one fixed replica with `serviceName` matching the generated name, `revisionHistoryLimit: 1`, disabled ServiceAccount token mounting, a `40`-second termination grace period, and a non-root security context at UID/GID `1000:1000` with `fsGroup: 1000` and `RuntimeDefault` seccomp.
- **`wait-for-postgres` init container**: Uses `postgres:16.4-alpine` as UID/GID `70:70` and polls PostgreSQL until the `agentes` database contains the `vector` extension, with a maximum wait of about `600` seconds.
- **agentes.chat main container**: Runs the pinned `ghcr.io/agentes-chat/agentes:0.1.31@sha256:3c61292081484cbce5900579c1b749f4c0c3511fcfc6c865d629ae122b94fde2` image with `imagePullPolicy: IfNotPresent`, all Linux capabilities dropped, and named port `http` at `3000/tcp`. It serves the web app, REST API, realtime streams, and migrations.
- **Conditional local files volume**: When `enable_s3_storage=false`, the StatefulSet claim `vn-datavn-files` provides a `1Gi` ReadWriteOnce volume on `openebs-backup`, mounted at `/data/files` and exposed through `FILES_DIR`. When `enable_s3_storage=true`, the StatefulSet mounts no application volume and `ObjectStorageBucket` holds uploaded files.
- **Application Service (`<app>`)**: A ClusterIP Service exposes `80/tcp` as named port `http` and forwards to container port `3000/tcp`.
- **Root Ingress (`<app>`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard certificate, HTTP-to-HTTPS redirect, a `32m` body limit, 64k request and proxy buffers, HTTP/1.1 backend proxying, buffering disabled for realtime streams, 300-second read and send timeouts, and a 30-day cache rule for JS, CSS, GIF, JPEG, and PNG responses.
- **Sealos App entry (`<app>`)**: A `link` App named `agentes.chat` opens the generated HTTPS address from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one conditional ObjectStorageBucket or ConfigMap, one database ServiceAccount/Role/RoleBinding set, one KubeBlocks Configuration, one PostgreSQL Cluster with a `1Gi` claim, one pg-init Job, one StatefulSet with an init container and main container, an optional `1Gi` local files claim, one ClusterIP Service, one TLS Ingress, and one App entry.

**Configuration:**

- **Image and runtime port**: `ghcr.io/agentes-chat/agentes:0.1.31@sha256:3c61292081484cbce5900579c1b749f4c0c3511fcfc6c865d629ae122b94fde2` with `imagePullPolicy: IfNotPresent`. `NODE_ENV=production`, `HOST=0.0.0.0`, and `PORT=3000` bind the server; the Service maps public port `80` to `http`.
- **Public URL and TLS**: `PUBLIC_URL=https://<app_host>.<Sealos domain>` matches the Ingress host and App link. The Ingress uses `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`. `PUBLIC_URL` must match the address opened by users for sign-in, links, WebSocket, and API origin checks.
- **Generated application secret**: `AGENTES_SECRET` receives a generated 64-character value from `defaults.agentes_secret`. It signs sessions and encrypts provider, connector, mailbox, and database credentials stored by organizations. Preserve this value with the database backup; changing it invalidates sessions and makes previously stored encrypted credentials unreadable.
- **PostgreSQL connection and pool limits**: The main container reads `PG_HOST`, `PG_PORT`, `PG_USER`, and `PG_PASSWORD` from `<app>-pg-conn-credential`, builds `DATABASE_URL` for database `agentes` with `sslmode=disable`, and caps the pool at `DATABASE_POOL_MAX=3`.
- **Workload concurrency limits**: `OUTBOX_MAX_IN_FLIGHT=12`, `OUTBOX_MAX_IN_FLIGHT_CEILING=12`, `OUTBOX_QUICK_SLOTS=4`, and `MACHINE_HELLOS_AT_ONCE=2` keep background jobs and reconnecting computer hellos within the validated database and memory envelope.
- **Startup migrations**: `RUN_MIGRATIONS_ON_BOOT=true` applies database migrations before the server begins listening. The pg-init Job and `wait-for-postgres` init container ensure PostgreSQL and pgvector are ready first.
- **S3 storage mode**: `enable_s3_storage=true` creates a private object storage bucket, reads credentials and endpoint values from `object-storage-key`, reads the generated bucket name from `object-storage-key-<namespace>-<app>`, and sets `S3_REGION=us-east-1`, `S3_PATH_STYLE=true`, `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, and `S3_PRESIGNED_URLS=false`. File traffic is proxied by the application over the public HTTPS origin.
- **Local storage mode**: `enable_s3_storage=false` sets `FILES_DIR=/data/files` from the generated ConfigMap, mounts the `1Gi` `vn-datavn-files` claim at `/data/files`, and keeps uploaded bytes on the `openebs-backup` storage class.
- **PostgreSQL tuning**: The `Configuration` resource sets `max_connections=32`, `shared_buffers=16MB`, `work_mem=1MB`, `temp_buffers=1MB`, `maintenance_work_mem=8MB`, `effective_cache_size=64MB`, and `jit=false`. The Configuration precedes the Cluster so a cold PostgreSQL start uses these values immediately.
- **Health probes**: Startup calls `GET /api/health` every `5` seconds with a `3`-second timeout and failure threshold `120`. Readiness calls `GET /api/health` every `10` seconds with a `3`-second timeout and failure threshold `3`. Liveness calls `GET /api/health/live` every `20` seconds with a `5`-second timeout and failure threshold `3`.
- **Security context**: The Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, no privilege escalation, and all capabilities dropped. ServiceAccount token mounting is disabled. The init containers run as UID/GID `70:70`.
- **Account model and first boot**: A fresh instance starts with signup open and no preset account. The first account created at `/signup` becomes the owner. After that account exists, `/api/instance` reports `signup: invite` and `ownerClaim: false`, and later access uses `/login` with invited accounts.
- **Email behavior**: The template configures neither `SMTP_URL` nor a commercial email API key. Outgoing mail is written to container logs as unsent mail, and email verification and password reset remain off. Invitation links and invitation approval therefore require copying links from logs or adding email settings in a customized deployment.
- **Ingress behavior**: The Ingress limits request bodies to `32m`, proxies HTTP/1.1 with buffering disabled, sets 300-second send and read timeouts, and adds a 30-day public cache policy for static JS, CSS, GIF, JPEG, and PNG paths.
- **Telemetry**: The image defaults to an anonymous daily usage report; operators can disable telemetry in **Settings → General** or by setting `TELEMETRY=off` in a customized deployment.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| agentes.chat main container | 50m | 500m | 51Mi | 512Mi | `1Gi` at `/data/files` when `enable_s3_storage=false`; private ObjectStorageBucket when `true` |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL 16.4 `postgresql` container | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce `data` volume on `openebs-backup` |

Live Sealos validation on 2026-12-19 deployed both storage branches and exercised onboarding, login persistence, channel and agent creation, Drive upload/download, health endpoints, unauthenticated API rejection, S3 object verification, and a long cold-start stability window. The final local-storage instance remained Ready with zero restarts and zero OOM events; application cgroup current memory stayed around `329-345 MB`, and the PostgreSQL Pod cgroup stayed around `500-520 MB` including shared buffers and reclaimable file cache. Measured baseline windows recorded CPU peaks up to `0.1384` cores for the application and `0.1353` cores for PostgreSQL, within the validated `500m` limits. Requests use Sealos ladder values `50m / 51Mi` for the main and PostgreSQL containers and `50m / 12Mi` for init and initialization workloads.

## Why Deploy agentes.chat on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, combining the compute, storage, networking, and operations layer needed for a private team workspace:

- **One-click deployment**: Create the application StatefulSet, KubeBlocks PostgreSQL Cluster, pgvector initialization, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes foundation**: Inspect the StatefulSet, PostgreSQL Cluster, Job, Pods, Services, Ingress, events, and logs from Canvas while Kubernetes manages reconciliation and restarts.
- **Managed PostgreSQL with pgvector**: Run a tuned KubeBlocks database with persistent storage and the vector extension ready for search and agent memory.
- **Flexible Drive storage**: Start with a `1Gi` local persistent volume or enable a private Sealos object storage bucket through one boolean input.
- **Automatic public HTTPS and realtime support**: Obtain a managed TLS hostname with HTTP/1.1 streaming, disabled proxy buffering, and 300-second timeouts for WebSocket and SSE connections.
- **Pay-as-you-go resources**: Start from the validated requests and limits, monitor resource use, and scale vertically from the resource card as team activity grows.
- **Canvas, AI dialog, and resource cards**: Operate the workspace, review resource pressure and logs, and adjust CPU, memory, or storage interactively in one console.

## Deployment Guide

1. Open the [agentes.chat template](https://sealos.io/products/app-store/agentes-chat) and click **Deploy Now**.
2. Choose `enable_s3_storage`: keep `false` for a `1Gi` local `/data/files` volume, or set `true` for a private Sealos object storage bucket. Confirm the generated application name and public host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the images are available. Inspect Canvas for the StatefulSet, KubeBlocks PostgreSQL Cluster, `pg-init` Job, Service, Ingress, App, and the local PVC or ObjectStorageBucket selected by the input.
4. Wait for the application Pod to report `1/1 Running` with zero restarts, the PostgreSQL Pod to report `4/4 Running`, the KubeBlocks Cluster to report `Running`, and the `pg-init` Job to report `1/1` complete. Confirm the `1Gi` PostgreSQL PVC is `Bound`, and confirm the local files PVC is also `Bound` when `enable_s3_storage=false`.
5. Open the generated HTTPS address or click the `agentes.chat` App card. On a fresh instance, complete **Create account** at `/signup` using the first owner email, display name, and a password of at least 8 characters; there are no default credentials.
6. Complete the four-step onboarding: choose **For my team**, name the workspace, choose a first agent, and continue. The optional hosting-for-your-agents and Jev steps can be skipped with **Continue without AI** and **Do it later**.
7. Explore the workspace, open `#general`, send a message, create a channel or agent, and open **Drive** to upload a file. Download the uploaded file and compare its SHA-256 with the source file. Log out and log back in at `/login` to confirm the owner account, messages, channels, and files persist.
8. When `enable_s3_storage=true`, confirm the `ObjectStorageBucket` reports a generated bucket name with `policy: private`, confirm the container log line `platform file storage` reports `kind: s3`, and verify an anonymous request to the direct bucket object returns HTTP `403`.
9. Verify service health with `GET /api/health`, `GET /api/health/live`, and `GET /api/instance`. Confirm unauthenticated `GET /api/app/me` returns HTTP `401` and an unknown `/api/...` route returns HTTP `404`, then inspect Pod logs for sustained errors, OOM events, or restarts.
10. Configure organization model keys or connectors in **Settings → AI and usage**, back up the PostgreSQL volume and `AGENTES_SECRET` separately, and remove temporary test channels, agents, messages, and Drive files before production use.

## Login and First Owner Setup

The public entry is `https://<app_host>.<Sealos domain>/`. agentes.chat has no preset administrator, demo account, default password, or deployment-time credential input. The first registered visitor creates the owner account; later people sign in with invited accounts.

1. Open `https://<app_host>.<Sealos domain>/signup`. Before the first account exists, `GET /api/instance` reports `"signup":"open"`.
2. Enter the owner email address and click **Continue**, enter the display name and click **Continue**, then create a password of at least 8 characters and click **Create account**.
3. The first account becomes the workspace owner. After creation, `GET /api/instance` returns `"signup":"invite"` and `"ownerClaim":false`; subsequent sign-ins use `/login`.
4. Complete the four-step onboarding: choose **For my team**, enter the workspace name, choose the first agent role, and continue. On the AI connection screen, use **Connect later** and **Continue without AI** to skip the optional Jev step. Use **Do it later** on the Jev screen, then open the workspace.
5. If you connect an AI provider, open **Settings → AI and usage** and add the organization's model keys. The template starts without model API keys or OAuth provider credentials.
6. To verify account persistence, sign out and sign back in at `/login`. Live validation confirmed that the owner account, workspace, messages, channel, agent, and Drive file remained after logout and re-login.
7. Preserve the generated `AGENTES_SECRET` with the PostgreSQL backup. This secret signs sessions and encrypts stored provider, connector, mailbox, and database credentials. Changing it forces new sessions and makes previously encrypted credentials unreadable.
8. The template leaves email delivery unconfigured, so the **Forgot my password** flow stays hidden and outgoing invitations are written to container logs as unsent mail. Recover access through operator-managed database restoration or create an invited account after restoring database access. Add `SMTP_URL` or an email API key in a customized deployment to enable reset links and real email delivery.

## Using agentes.chat

### Channels, direct messages, tasks, and agents

Use the left navigation for **Home**, **Threads**, **Tasks**, **Drive**, **Team**, and **Settings**. Create channels from **Channels → New channel**, send messages with `@` mentions to call agents, open threads, assign tasks, and review approvals and notifications in the Inbox.

Each agent has a role, instructions, owner, model selection, audience, budget, and safety settings. Configure organization models in **Settings → AI and usage**, or connect an external agent computer for local browser and command execution. Routines can run on schedules or events, and Wiki pages, memory, skills, and MCP connectors extend agent work.

### Drive and file storage

Open **Drive** to upload files, create documents, search files, and view versions. Validation uploaded a text file through the browser UI, retrieved its metadata and version, downloaded the bytes, and confirmed the exact source SHA-256. With `enable_s3_storage=false`, bytes reside under `/data/files` on the application PVC. With `enable_s3_storage=true`, bytes reside in the private Sealos bucket; the application streams authenticated downloads through the public HTTPS endpoint because `S3_PRESIGNED_URLS=false`.

### AI providers, Jev, and integrations

The server starts without an organization model key. Add one or more supported provider keys in **Settings → AI and usage**, or configure a custom OpenAI-compatible/Anthropic-compatible endpoint. The router and small-decision Jev features are optional; without Jev, call agents explicitly with `@mentions`.

Connectors, Composio toolkits, mailboxes, speech providers, external agent computers, and desktop or phone clients require their corresponding credentials or companion services. Core channels, Drive, local storage, PostgreSQL persistence, and authentication operate with the template resources alone.

### Health and API checks

The public service exposes health and instance metadata for operational checks:

```bash
BASE=https://<app-host>.<Sealos domain>
curl -fsS "$BASE/api/health"
curl -fsS "$BASE/api/health/live"
curl -fsS "$BASE/api/instance"
curl -i "$BASE/api/app/me"
```

`/api/health` returns `status: ok`, version `0.1.31`, edition `selfhost`, and database state `ok`. `/api/health/live` checks process liveness. `/api/instance` returns the public URL, source URL, sign-in options, signup mode, and owner-claim state. Protected `/api/app/...` routes return HTTP `401` without a valid session; unknown API routes return HTTP `404`.

## Storage and Persistence

PostgreSQL persists users, sessions metadata, organizations, roles, channels, messages, agents, tasks, routines, Wiki pages, Drive metadata, budgets, and audit events in the `1Gi` KubeBlocks `data` volume. The KubeBlocks Cluster uses `terminationPolicy: Delete`; snapshot or back up the database before deleting the Cluster or Instance.

Uploaded Drive bytes use one of two persistent backends:

- **Local volume (`enable_s3_storage=false`)**: one `1Gi` ReadWriteOnce volume on `openebs-backup` mounted at `/data/files`. The Pod runs with `fsGroup: 1000`, and the application writes files as UID/GID `1000:1000`.
- **Private object storage (`enable_s3_storage=true`)**: one private Sealos `ObjectStorageBucket`. The template creates no application PVC; uploaded files remain accessible only through authenticated application routes, with anonymous direct bucket access returning HTTP `403`.

No scheduled backup Job is included. Back up the PostgreSQL volume, the local files volume when used, the S3 bucket objects when used, and the generated `AGENTES_SECRET` as one recovery set. Restoring the database without its matching `AGENTES_SECRET` leaves encrypted credentials unreadable.

## Scaling

The template fixes the application StatefulSet and the KubeBlocks PostgreSQL Cluster at one replica each. This single-replica topology is the live-validated configuration and includes no PostgreSQL HA standby, read replica, replica autoscaler, or horizontal Pod autoscaler.

Adjust capacity vertically from the Canvas resource card or with Kubernetes resource commands. The tested profile uses `50m` CPU and `51Mi` memory requests with `500m` CPU and `512Mi` memory limits for the application and PostgreSQL, and `50m / 12Mi` requests with `500m / 128Mi` limits for init workloads. Increase one Sealos ladder step at a time and observe CPU throttling, memory working set, OOM events, restarts, health endpoints, database latency, and logs over a fresh 60-second window. For larger concurrency, raise PostgreSQL memory and CPU together with application limits while keeping `DATABASE_POOL_MAX` and outbox concurrency aligned to the pool.

PostgreSQL storage begins at `1Gi`, and local Drive storage begins at `1Gi`. Expand the PVCs when the storage class supports online expansion, or migrate to a larger volume during maintenance. When local file storage approaches capacity, clean old Drive files or enable `enable_s3_storage=true` for external bucket capacity. S3 mode removes the application files PVC and lets bucket storage grow independently of the Pod.

For additional horizontal capacity, deploy independent instances with unique `app_name` and `app_host` values. The application supports multiple users and concurrent realtime connections within the validated single-replica profile; validate any custom multi-replica topology separately before production.

## Troubleshooting

### Pod stays in `PodInitializing` or never becomes Ready

The `wait-for-postgres` init container waits for PostgreSQL and the `vector` extension, and the `pg-init` Job creates the `agentes` database and extension. Check the Job, KubeBlocks Cluster, PVC, and connection secret first.

```bash
kubectl get pod,job,cluster,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 -c wait-for-postgres --tail=100
kubectl logs -n <namespace> job/<app-name>-pg-init
```

Confirm `<app-name>-pg` reports `Running`, `<app-name>-pg-postgresql-0` reports `4/4 Running`, and the `data` PVC is `Bound` on `openebs-backup`. If the Configuration was edited, keep it before the Cluster and use `max_connections: '32'` and `jit: 'false'`; invalid Patroni or KubeBlocks values are rejected or fall back to defaults.

### Application health fails or realtime requests disconnect

Check the public health endpoints, container logs, database state, and Ingress behavior:

```bash
curl -i https://<app-host>.<Sealos domain>/api/health
curl -i https://<app-host>.<Sealos domain>/api/health/live
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
kubectl describe pod -n <namespace> <app-name>-0
```

`/api/health` reports `"database":"ok"` when the database connection is healthy. Look for migration failures, database pool exhaustion, memory pressure, or restarts. Keep `DATABASE_POOL_MAX=3` aligned with PostgreSQL `max_connections=32`, and keep Ingress buffering disabled with 300-second read and send timeouts for WebSocket and SSE streams.

### First account cannot sign up or origin errors appear

`PUBLIC_URL` must exactly match the public HTTPS origin opened in the browser. After the first owner account exists, `/api/instance` reports `signup: invite`; `/signup` remains open only before that first account. Use `/login` for the owner and invite later members from the workspace.

```bash
curl -fsS https://<app-host>.<Sealos domain>/api/instance
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=100
```

For a new hostname, deploy a fresh instance or update `PUBLIC_URL`, the Ingress host, and the App URL consistently. Changing `AGENTES_SECRET` invalidates existing sessions and breaks decryption of stored provider credentials, so keep the generated value stable with the database backup.

### Drive upload or download fails

For local storage mode, confirm `enable_s3_storage=false`, the `vn-datavn-files` PVC is `Bound`, it is mounted at `/data/files`, and the Pod runs with `fsGroup: 1000` and UID/GID `1000:1000`.

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-name>-0 -- sh -lc 'df -h /data/files && touch /data/files/healthcheck && rm /data/files/healthcheck'
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

For S3 mode, confirm the `ObjectStorageBucket` has status ready and `policy: private`, both `object-storage-key` and `object-storage-key-<namespace>-<app-name>` Secrets exist, the application log reports `platform file storage` with `kind: s3`, and the Pod has the S3 environment variables. Direct anonymous bucket access returns HTTP `403`; downloads through the authenticated application endpoint return HTTP `200`.

### Password reset is unavailable or invitations arrive only in logs

The template does not configure SMTP or an email API key. Outgoing messages are written to logs with an unsent-mail marker, so email verification and the **Forgot my password** flow remain hidden. Copy invitation links from logs or customize the deployment with `SMTP_URL` or a compatible email provider to send real mail and enable reset links.

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -i 'email'
```

Recover an owner account through a database backup or an operator-approved account change, and preserve `AGENTES_SECRET` alongside the database.

### Agents do not answer or AI calls fail

A new deployment starts without model provider keys, so agents need organization credentials before they can answer. Open **Settings → AI and usage**, add a supported provider key or a custom compatible endpoint, and test the model from the settings screen. Optional Jev routing and embedding features require their own keys and endpoints. Confirm outbound HTTPS access from the Pod to the configured provider.

### Getting help

- [agentes.chat documentation](https://agentes.chat/docs)
- [Self-hosting guide](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/SELF_HOSTING.md)
- [agentes.chat GitHub issues](https://github.com/agentes-chat/agentes-chat/issues)
- [agentes.chat discussions](https://github.com/agentes-chat/agentes-chat/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

agentes.chat is licensed under the [GNU Affero General Public License v3.0 only](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/LICENSE) (`AGPL-3.0-only`). The [NOTICE](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/NOTICE) file includes app-store distribution permissions and an attribution requirement to keep **Based on agentes.chat by AGENTESCHAT, LLC** in the About screen. The setup CLI under `packages/setup` is MIT. The agentes.chat name, logo, and icons are trademarks outside the AGPL license. AGENTESCHAT, LLC also offers commercial licensing under the [commercial license guide](https://github.com/agentes-chat/agentes-chat/blob/v0.1.31/COMMERCIAL.md). This Sealos template follows the templates repository license.
