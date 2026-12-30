# Deploy and Host OpenPencil on Sealos

OpenPencil is an open-source, self-hosted collaborative vector design workspace with a full browser editor, cloud document history, sharing, invitations, workspaces, and live multi-user editing backed by PostgreSQL and private S3-compatible object storage.

![OpenPencil website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/open-pencil/website-screenshot.webp)

## About Hosting OpenPencil

This Sealos template runs the pinned OpenPencil Cloud `0.18.0` image as one single-replica Deployment alongside a KubeBlocks PostgreSQL `16.4` Cluster, a private Sealos `ObjectStorageBucket`, a one-shot PostgreSQL database initialization Job, a generated configuration bundle, a ClusterIP Service, a public HTTPS Ingress, a dedicated WebSocket Ingress for live collaboration, and a Sealos App entry. The application container stores no document data on a local Pod volume; PostgreSQL keeps accounts and document metadata while the private bucket keeps `.fig` files, images, revisions, and collaboration snapshots.

Email and password registration uses open enrollment inside the self-hosted server. The template requires SMTP inputs because account verification, invitations, and password-reset links depend on working mail delivery. The first verified registrant receives a personal workspace and becomes that workspace's owner and administrator, while the server-wide deployment administrator role remains separate and requires operator-side administration. The template ships no preset account, default password, or global administrator.

Live validation on 2026-12-19 exercised first-user registration, Mailpit email verification, sign-in, new design creation, rectangle and text editing, save, page reload with layers preserved, S3 object updates, anonymous bucket denial (`403`), and unauthenticated API denial (`401`). A 150-second final resource sample recorded a `23.13m` CPU peak, a `140.19MiB` memory peak, `2/199` throttled CFS periods (`1.01%`), zero OOM kills, zero restarts, and continuous readiness across all 24 samples. A parallel 131-second PostgreSQL sample recorded peaks of `7m` CPU and `120MiB` memory.

## Common Use Cases

- **Private collaborative design rooms**: Host a team's vector editor, cursors, comments, and presence on your own domain while keeping files in your deployment's bucket and database.
- **OpenPencil document repositories**: Keep `.fig`, `.pen`, and `.sketch` project files in versioned cloud workspaces that open in the browser on any signed-in device.
- **Client and stakeholder reviews**: Share a document by email or link with controlled view and edit permissions, invite feedback, and manage access from workspace membership.
- **Design systems and component libraries**: organize reusable components, variants, auto-layout frames, variables, tokens, and visual assets in shared workspaces.
- **Self-hosted design operations**: Run a branded internal design workspace with operator-controlled data residency, retention, backups, and SMTP delivery.

## Dependencies for OpenPencil Hosting

- A Sealos workspace able to schedule one single-replica OpenPencil Deployment, one single-replica KubeBlocks PostgreSQL `16.4` Cluster, and two short-lived PostgreSQL client Jobs/init containers. The validated app profile uses requests of `50m` CPU / `25Mi` memory with limits of `500m` CPU / `256Mi` memory.
- One `1Gi` ReadWriteOnce PostgreSQL volume on `openebs-backup`, mounted at `/var/lib/postgresql/data` through the KubeBlocks Cluster. The application uses no local PVC.
- A private S3-compatible `ObjectStorageBucket` with an external endpoint and path-style access, region `us-east-1`, metadata checksum verification, and presigned upload/read support. The bucket must permit browser `PUT`, `GET`, and `Range` requests from the generated public HTTPS origin and must accept uploads up to the configured per-file limit.
- Required deployment inputs `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, and `smtp_from`, plus `smtp_secure` (`true` for implicit TLS such as port `465`, `false` for STARTTLS on `587` or a local relay such as `1025`). Account verification, invitations, and password resets require a working SMTP relay.
- A public HTTPS hostname with TLS termination and WebSocket upgrade forwarding. The Sealos template supplies both Ingress resources: the root HTTP/HTTPS Ingress serves the SPA, API, and editor, and the second Ingress routes `/api/collaboration/relay` with WebSocket proxying and 3600-second read/send timeouts.
- A modern desktop browser with JavaScript, WebAssembly, WebSocket, and Web Crypto support. The validated workflow used Chromium through `ego-browser`; the editor runs without installing the desktop app.
- Operator backups that capture PostgreSQL and the object storage bucket as one consistent recovery set. The database stores metadata, account records, invitations, and revision indexes; the bucket stores the file payloads those records reference.
- Optional operator access to the deployment database and OpenPencil's documented administration workflow when server-wide deployment administrators are required. Self-service registration grants workspace ownership by default.

### Deployment Dependencies

- [OpenPencil official website](https://openpencil.dev) — Product overview, editor, guides, and downloads.
- [OpenPencil Cloud self-hosting guide](https://openpencil.dev/cloud/self-hosting/) — Official architecture, pinned container image, TOML configuration, reverse proxy, and first-administrator guidance.
- [OpenPencil Cloud storage and email documentation](https://openpencil.dev/cloud/self-hosting/storage-and-email) — S3 compatibility, checksum verification, cleanup retention, SMTP transport, and outbox behavior.
- [OpenPencil Operations documentation](https://openpencil.dev/cloud/self-hosting/operations) — Migration, cleanup, entitlement, backup, upgrade, and operator admin commands.
- [OpenPencil v0.18.0 release](https://github.com/open-pencil/open-pencil/releases/tag/v0.18.0) — Release matching the pinned container image and Compose deployment reference.
- [Official self-hosted Compose file](https://github.com/open-pencil/open-pencil/blob/v0.18.0/packages/cloud/deploy/compose.self-hosted.yml) — Upstream PostgreSQL, SeaweedFS S3, and Mailpit development topology used as the runtime source.
- [OpenPencil GitHub repository](https://github.com/open-pencil/open-pencil) — Source code, issue tracker, architecture, and desktop/CLI/SDK documentation.
- [OpenPencil account documentation](https://openpencil.dev/cloud/account) — Profile, email changes, two-step sign-in, passkeys, access tokens, sessions, terms, and account deletion flows.
- [OpenPencil documents documentation](https://openpencil.dev/cloud/documents) — Cloud documents, version history, conflict handling, sharing, Trash, and restore behavior.
- [OpenPencil sharing and teams documentation](https://openpencil.dev/cloud/sharing) — Document invitations, share links, embeds, workspace roles, and collaboration permissions.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/open-pencil`)**: Declares the `OpenPencil` title, official website and GitHub repository, SVG icon, website screenshot, bilingual README links, `tool` and `frontend` categories, generated `app_name` and `app_host` defaults, a generated 64-character `better_auth_secret`, and required SMTP inputs. The CR deploys in the Sealos application namespace and owns all generated runtime resources.
- **Private ObjectStorageBucket (`${{ defaults.app_name }}`)**: A `objectstorage.sealos.io/v1` bucket with `spec.policy: private`, labelled with the application name. It holds document uploads, revision `.fig` payloads, images, and collaboration snapshots. The bucket is mandatory because this template configures OpenPencil's object-storage backend and mounts no application PVC.
- **PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: A KubeBlocks `Cluster` using `clusterDefinitionRef: postgresql` and `clusterVersionRef: postgresql-16.4.0` with one `postgresql` component replica, `terminationPolicy: Delete`, `disableExporter: true`, `running` logging, `switchPolicy.type: Noop`, and preferred Pod anti-affinity. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`) and cleans it up with the cluster.
- **PostgreSQL data volume (`data`)**: The Cluster's `volumeClaimTemplates` requests `1Gi` ReadWriteOnce from `openebs-backup` and produces PVC `data-<app_name>-pg-postgresql-0`. It stores OpenPencil accounts, sessions, workspaces, memberships, invitations, document metadata, revision history, access tokens, and the transactional email outbox.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: A hardened `batch/v1` Job running the pinned PostgreSQL `16.4` Alpine image. It waits for the KubeBlocks connection Secret, polls `pg_isready` for up to 600 seconds, creates the `openpencil` database when absent, and verifies its existence. It runs as UID/GID `70`, drops all capabilities, disables token automounting, and allows up to eight retries.
- **Configuration ConfigMap (`${{ defaults.app_name }}`)**: Stores two read-only keys: `render-config.mjs`, which validates SMTP and endpoint inputs and writes `/tmp/openpencil-cloud.toml` with mode `0600`, and `start.sh`, which runs the renderer and then starts `node server.mjs`. Both files mount as individual read-only subPaths under `/opt/openpencil/`.
- **OpenPencil Deployment (`${{ defaults.app_name }}`)**: Runs one hardened replica with `strategy.type: Recreate`, `revisionHistoryLimit: 1`, `serviceAccount` token automounting disabled, a 30-second termination grace period, UID/GID `1000:1000`, `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, no privilege escalation, and all capabilities dropped. Launchpad minimum and maximum replica annotations both stay at `1`.
- **`wait-for-postgres` init container**: Uses the same pinned PostgreSQL `16.4` Alpine image to wait up to 300 seconds until the generated connection Secret reaches a server that accepts authenticated queries against the `openpencil` database. It exits before the main server starts so database migrations run against an initialized database.
- **OpenPencil main container (`${{ defaults.app_name }}`)**: Runs `ghcr.io/open-pencil/cloud:0.18.0@sha256:6f594e1741b0dacc19e865dfeed71ca1973cd1d399ac21833f48add5e8e0f28e` from `/app`, exposes HTTP on named port `8787`, generates the TOML configuration from environment variables, applies database migrations, serves the browser editor and API, and carries the in-process collaboration relay.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposing named port `http` at port `80` and forwarding it to container port `8787`. Both Ingress resources send traffic to this Service with matching `app` selectors.
- **Root HTTP/HTTPS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` using the platform certificate Secret, forces TLS redirect, uses HTTP backend protocol, accepts API request bodies up to `32m`, sets 64k client header and proxy buffers, uses 300-second proxy timeouts, and caches common static asset types for 30 days.
- **Collaboration WebSocket Ingress (`${{ defaults.app_name }}-ws`)**: Publishes the same hostname for the `Prefix` path `/api/collaboration/relay` with WebSocket backend protocol, buffering disabled, HTTP/1.1 upgrade headers, and 3600-second read/send timeouts. It carries live cursors, presence, document synchronization, and collaboration room traffic.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `OpenPencil` with `displayType: normal` and the generated HTTPS address, providing Launchpad, Desktop, and Canvas entry points to the self-hosted server.
- **Runtime inventory**: One Template CR plus 9 runtime resources: one private `ObjectStorageBucket`, one KubeBlocks `Cluster`, one `pg-init` Job, one ConfigMap, one deployment with one init container and one main container, one Service, two Ingress resources, and one App entry. No application PVC, Redis, message queue, or duplicate database is created.

**Configuration:**

- **Pinned image and listener**: `ghcr.io/open-pencil/cloud:0.18.0@sha256:6f594e1741b0dacc19e865dfeed71ca1973cd1d399ac21833f48add5e8e0f28e`, `imagePullPolicy: IfNotPresent`, listening on `0.0.0.0:8787` via the container's default host/port behavior. The Service maps port `80` to named port `http` (`8787`).
- **Generated names and public URL**: Defaults create `open-pencil-${{ random(8) }}` for both `app_name` and `app_host`, and `PUBLIC_URL` receives `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. The App entry and both Ingress hosts use the same generated hostname. The startup script renders this value into the TOML `deployment.public_url` field.
- **Generated authentication secret**: `better_auth_secret` uses `${{ random(64) }}` and maps to `BETTER_AUTH_SECRET`, which signs authentication state and collaboration access. Keep the value stable for the life of the deployment; changing it invalidates active authentication sessions and relay tickets.
- **Database connection**: The `pg-init` Job and `wait-for-postgres` init container read `host`, `port`, `username`, and `password` from `<app_name>-pg-conn-credential`. The main container assembles `DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/openpencil?sslmode=disable` and runs OpenPencil migrations on startup.
- **Required SMTP inputs**: `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, and `smtp_from` are required strings/password inputs mapped to `OPENPENCIL_CLOUD_SMTP_*` environment variables. `smtp_secure` defaults to `true` for implicit TLS; set it to `false` for port `587` STARTTLS or port `1025` local relays. The TOML enables `email_password` with `sign_up = true` and sends verification, invitation, and reset messages through this SMTP transport.
- **Enrollment and password policy**: Enrollment uses `mode = "open"` with an empty admin notification list. Email/password sign-up is enabled with minimum password length `8` and maximum length `128`; compromised-password checks are off. Verification links and password-reset links expire after `60` minutes.
- **Second-factor and passkey settings**: TOTP and recovery codes are both enabled, `required_for_admins = false`, and trusted-device lifetime is `14` days. Passkeys are enabled with relying-party name `OpenPencil Cloud`. Users manage these methods through the account pages linked from the server UI.
- **S3 object storage**: `BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT` comes from `object-storage-key.external`; `S3_BUCKET` comes from `object-storage-key-<namespace>-<app_name>.bucket`; access and secret keys come from `object-storage-key`. The renderer writes `object_storage.endpoint`, `region = "us-east-1"`, `force_path_style = true`, `checksum_verification = "metadata"`, and `maximum_upload_bytes = 1073741824` (`1GiB`).
- **Document limits and retention**: Static entitlements configure `documents.maximum_file_bytes = 1073741824`, `revision_history = true`, and `storage.maximum_bytes = 1099511627776` (`1TiB`). The cleanup worker removes files no document holds after `documents.retention_days = 30` in Trash and `documents.purge_grace_days = 7` after permanent deletion. Cleanup runs every `60000` ms in batches of `100`.
- **Sharing and collaboration**: Sharing enables links, guest viewing, guest presence, and disables guest editing; collaboration permits `100` participants per room while the technical relay limit is `1000` connections per room and `1MiB` per message. The email worker batches `50` messages every `5000` ms, leases for `300000` ms, and retries up to `5` times.
- **Trusted proxy headers**: The generated TOML sets `[authentication.trusted_proxies] headers = ["x-real-ip", "x-forwarded-for"]`. Sealos Ingress overwrites `X-Real-IP` with the real client address and appends that address to `X-Forwarded-For`. This removes Better Auth client-IP warnings and keeps authentication rate limits keyed to the actual visitor.
- **Health probes**: All three probes call `GET /ready` over named port `http`. The startup probe runs every `5` seconds with a `5`-second timeout and failure threshold `120` (up to 10 minutes); readiness runs every `10` seconds with a `3`-second timeout and threshold `3`; liveness runs every `30` seconds with a `5`-second timeout and threshold `3`. Readiness returns HTTP `200` with `status: "ready"` and object-storage capabilities once migrations and storage checks succeed.
- **Runtime timezone and configuration handling**: `TZ=Asia/Shanghai` sets the application timezone. The container writes `/tmp/openpencil-cloud.toml` mode `0600` on each start, so changing environment variables or redeploying regenerates configuration while PostgreSQL and the private bucket retain persistent state. The app container filesystem stores no document payloads.
- **Ingress behavior**: The root Ingress allows `32m` API request bodies, configures `64k` client header/proxy buffers and `4 128k` large header buffers, sets 300-second proxy timeouts, and adds 30-day public caching for JavaScript, CSS, GIF, JPEG, and PNG responses. The WebSocket Ingress disables proxy buffering for `/api/collaboration/relay` and extends read/send timeouts to 3600 seconds. Browser object uploads use presigned S3 requests directly to the bucket endpoint, subject to bucket CORS and the `1GiB` per-file application limit.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenPencil main container | 50m | 500m | 25Mi | 256Mi | No PVC; two read-only ConfigMap subPaths |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| `wait-for-postgres` and `pg-init` PostgreSQL client images | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4` `postgresql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce on `openebs-backup` (`data`) |
| Private `ObjectStorageBucket` | — | — | — | — | Private S3 bucket for documents, revisions, images, and collaboration snapshots |

On 2026-12-19 the final profile used requests of `50m / 25Mi` and limits of `500m / 256Mi` for the main container, `50m / 51Mi` requests and `500m / 512Mi` limits for PostgreSQL, and `50m / 12Mi` requests with `500m / 128Mi` limits for both PostgreSQL client helpers. After sign-up, verification, sign-in, rectangle and text editing, save, and reload, a 150-second sampling window collected 24 cgroup and readiness observations. The main container peaked at `23.13m` CPU and `140.19MiB` memory, recorded `2` throttled CFS periods across `199` periods (`1.01%`), and logged zero OOM kills, zero restarts, and continuous readiness. A parallel 131-second `kubectl top pod --containers` sample of the PostgreSQL container recorded peaks of `7m` CPU and `120MiB` memory. An earlier `128Mi` application memory limit produced one restart and was rejected; `256Mi` is the validated application memory limit, while the PostgreSQL limit and `1Gi` claim completed all database initialization and editor operations with zero restarts.

## Why Deploy OpenPencil on Sealos?

Sealos combines Kubernetes compute, storage, networking, and operations into one application platform for a private, browser-based design workspace:

- **One-click deployment**: Provision the Deployment, KubeBlocks PostgreSQL Cluster, database initialization Job, private object storage bucket, Service, two Ingress resources, and App entry from one template on [Sealos](https://sealos.io).
- **Managed Kubernetes operations**: Inspect Pods, logs, events, PVCs, Jobs, Services, and Ingresses in Canvas while the application runs inside a non-root, capability-dropped Pod.
- **Managed PostgreSQL with persistent storage**: Run the validated KubeBlocks PostgreSQL `16.4` topology with generated credentials, automated database creation, and a `1Gi` volume on `openebs-backup`.
- **Private S3-compatible object storage**: Keep design payloads, revision files, images, and collaboration snapshots in a private Sealos bucket with credentials injected from platform Secrets.
- **Automatic public HTTPS and WebSockets**: Receive a managed TLS hostname plus dedicated HTTP and WebSocket Ingress routing for the editor and `/api/collaboration/relay`.
- **Pay-as-you-go sizing**: Start from the measured `50m / 25Mi` application request and validated `500m / 256Mi` limit, inspect live usage, and adjust CPU, memory, or PostgreSQL storage as teams and document history grow.
- **Canvas, AI dialog, and resource cards**: Use the Sealos desktop to inspect topology, view logs, and tune resources interactively.
- **Open-source foundation**: Run the MIT-licensed OpenPencil Cloud `0.18.0` server and keep database, object storage, SMTP, and customer documents under your own backup and access policies.

## Deployment Guide

1. Open the [OpenPencil template](https://sealos.io/products/app-store/open-pencil) and click **Deploy Now**.
2. Fill the required `smtp_host`, `smtp_port`, `smtp_username`, `smtp_password`, `smtp_from`, and `smtp_secure` inputs. Use `true` for implicit TLS on port `465`; use `false` for STARTTLS on `587` or a local relay such as `1025`. Confirm the generated application name and public host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the images and PostgreSQL scheduling complete. Open Canvas to inspect the OpenPencil Deployment, `<app_name>-pg` KubeBlocks Cluster, `<app_name>-pg-init` Job, private ObjectStorageBucket, ConfigMap, Service, both Ingresses, and App entry.
4. Wait for the OpenPencil Pod to report `1/1 Running` with zero restarts, the PostgreSQL Pod to report `4/4 Running`, the KubeBlocks Cluster to report `Running`, the `pg-init` Job to report `1/1`, and `data-<app_name>-pg-postgresql-0` to report `Bound`. Confirm readiness returns HTTP `200`:

```bash
curl -fsS https://<app-host>.<Sealos domain>/ready
```

Expected response:

```json
{"status":"ready","objectStorage":{"checksumVerification":"metadata","multipartUpload":true}}
```

5. Open `https://<app-host>.<Sealos domain>/` in a browser. On the welcome page choose sign-up, enter a display name, email address, and a password between `8` and `128` characters, and submit.
6. Open the verification link delivered by the configured SMTP server within `60` minutes. Sign in after verification. The first registered user becomes owner and administrator of a personal workspace; the API reports `deploymentRole: user` for that account.
7. Click **New design** to create a cloud document. Confirm the editor canvas, layers panel, toolbar, and design inspector render. Draw a rectangle, add a text layer, save, then reload the document and confirm both layers remain.
8. Open **Share** to verify invitation controls, link permissions, and live collaboration. Confirm another browser can open an invited document while the WebSocket Ingress carries presence and document updates.
9. For server-wide deployment administration, follow the official operator workflow to grant the deployment administrator role. Self-service registration provides workspace administration only. Before production use, remove QA documents, configure backups for PostgreSQL and the bucket as one recovery set, and retain working SMTP credentials in a secret manager.

## Login and First-Boot Setup

The public entry point is `https://<app-host>.<Sealos domain>/`. The template creates no fixed username, default password, or preset deployment administrator.

1. Open `https://<app-host>.<Sealos domain>/`. A signed-out visitor sees OpenPencil's welcome page with sign-in and registration options and may try the local editor interface.
2. Choose email registration, enter a display name, email address, and a password of `8–128` characters, and submit. Enrollment is configured as `mode = "open"`, so anyone who can reach the public URL may register.
3. OpenPencil queues a verification email through the generated PostgreSQL outbox and SMTP worker. The verification link remains valid for `60` minutes. Complete verification before expecting password sign-in to succeed.
4. Sign in with the verified email address and password. The first verified user creates a personal workspace and receives workspace `role: admin`, `owner: true`, and `deploymentRole: user`.
5. Use **Account and security** from the server UI to change the display name or avatar, change the email after verifying the new address, configure a password, add passkeys, enable an authenticator app with recovery codes, review active sessions, or create scoped access tokens.
6. Workspace administrators manage workspace members, invitations, roles (`Admin`, `Editor`, `Viewer`), and workspace deletion. Deployment administrators operate the whole server, including global account administration, approval policy, and server-wide documents. Grant a deployment administrator through OpenPencil's operator workflow documented in the [Operations guide](https://openpencil.dev/cloud/self-hosting/operations); self-service signup does not elevate an account to that role.
7. A forgotten password can be reset from the sign-in screen through an SMTP link valid for `60` minutes. When SMTP delivery is unavailable, workspace owners and operators must restore access by repairing SMTP and using the documented operator recovery path against PostgreSQL.
8. Keep `smtp_secure` aligned with the SMTP port and server. Port `465` normally uses implicit TLS (`true`); STARTTLS on `587` and plain local relays such as Mailpit on `1025` use `false`. The template's live validation used Mailpit SMTP on `1025`, verified the emailed link, and then signed in with the verified account.

## Using OpenPencil

### Design editor and documents

After sign-in, the Home view lists recent documents, personal and shared workspaces, documents shared with you, Trash, and your storage area. **New design** creates a cloud document with its own `/documents/<document-id>` address. The editor provides a layer tree, toolbar with Move, Frame, Rectangle, Pen, Text, Spec, Hand, Comment, and icon insertion tools, plus design, motion, code, AI, and inspect panels.

The editor performs automatic cloud saves as you work. The document tab reports pending uploads and displays recovery options when the local copy and server revision diverge: keep both versions, use the cloud version, replace the cloud version, or decide later. **File → Save to version history** creates a named version with a title and change description, and version history supports viewing, restoring, duplicating, copying a version link, and deleting versions. The product opens `.fig`, `.pen`, and `.sketch` design files; `.fig` files retain pages, components, instances, variables, and auto layout as editable layers.

In live validation, creating a new design produced document `b23a8a0b-4aaf-470a-95a6-dbd3cc4dd88b`, drawing a rectangle produced layer `Rectangle 1`, and adding text produced `Sealos QA OpenPencil`. Saving updated `.fig` objects in the private bucket, and reloading the page restored both layers and the editor UI. Authenticated requests to `/api/account/status`, `/api/workspaces`, and `/api/documents/<id>` returned HTTP `200`; the same protected API routes returned HTTP `401` without a session.

### Collaboration, sharing, and workspaces

Opening a cloud document joins its live collaboration room immediately. Signed-in participants see cursors, selections, and edits in real time, and one participant's save persists the shared state for everyone. The template routes `/api/collaboration/relay` through a dedicated WebSocket Ingress with buffering disabled and 3600-second timeouts so long editing sessions stay connected.

The **Share** dialog supports inviting people by email as **Can edit** or **Can view**, managing existing grants, creating share links, and switching general access between **Only people with access** and **Anyone with the link**. Invitations expire after seven days. This template enables guest viewing and guest presence, keeps guest editing disabled, and requires sign-in before a guest can modify content. Where enabled by the server, shared documents can also be embedded read-only in other sites.

Every account gets a personal workspace, and users can create additional team workspaces. Workspace roles are `Admin`, `Editor`, and `Viewer`; admins manage members, pending invitations, workspace settings, renaming, leaving, and deletion, while editors modify documents and viewers read documents. A workspace must contain no documents before an admin can delete it, and Trash contents count until cleanup or permanent deletion completes.

### Account security and administration

The account pages cover profile name and avatar, email changes, password changes, passkeys, authenticator-app TOTP, single-use recovery codes, trusted-device lifetime, session review, and access tokens. Passkeys use relying-party name `OpenPencil Cloud`. TOTP and recovery codes are available to users, and MFA is optional for administrators.

Access tokens are created from **Account → Access tokens** with either **Read only** or **Read and write** scope and a 30-day, 90-day, or one-year expiry. Clients send `Authorization: Bearer <token>`. Read-only tokens receive HTTP `403 insufficient_scope` on mutations; tokens cannot manage sign-in methods, create other tokens, or reach server administration. Tokens can be revoked immediately.

Deployment administrators are separate from workspace administrators. The validated first user reported `deploymentRole: user` alongside `role: admin` and `owner: true` for its personal workspace. Server-wide administration and any approval-mode account provisioning use OpenPencil's operator administration workflow with database access.

## Storage and Persistence

OpenPencil persists state in two coordinated stores. KubeBlocks PostgreSQL `16.4` stores accounts, password hashes, sessions, passkeys, MFA records, workspaces, memberships, invitations, document records, revision indexes, access tokens, sharing grants, and the transactional email outbox on PVC `data-<app_name>-pg-postgresql-0` (`1Gi` ReadWriteOnce on `openebs-backup`). The private Sealos `ObjectStorageBucket` stores document binary payloads, `.fig` uploads, images, revision snapshots, and collaboration snapshots under object keys such as `documents/` and `collaboration/`.

The OpenPencil container has no application PVC. It mounts the ConfigMap scripts read-only at `/opt/openpencil/render-config.mjs` and `/opt/openpencil/start.sh`, and writes the generated configuration to ephemeral `/tmp/openpencil-cloud.toml` with permissions `0600`. Pod replacement regenerates that configuration from Deployment environment variables, runs database migrations, and reconnects to the same PostgreSQL database and S3 bucket.

Back up the PostgreSQL PVC and object storage bucket together. A database snapshot that references objects missing from the bucket loses file content, and a bucket restored without database metadata leaves unreferenced objects. Enable bucket versioning or replication where available for extra recovery points, and validate restore consistency by opening a saved document and loading its history after restoration.

The cleanup worker removes objects no document references after `30` days in Trash and `7` days after permanent deletion. Adjust `documents.retention_days` and `documents.purge_grace_days` only through a customized deployment, and keep backup retention longer than the cleanup windows. The `1Gi` PostgreSQL claim holds metadata and can fill even when document payloads live in object storage, so monitor database size alongside bucket usage.

## Scaling

The template fixes the OpenPencil Deployment at `replicas: 1`, Launchpad minimum and maximum replicas at `1`, `strategy.type: Recreate`, and the KubeBlocks PostgreSQL Cluster at one replica. The collaboration relay keeps live room state in the server process, and the validated topology publishes one Service and one application process. Increase application replicas only after adding a shared relay/state design, sticky routing compatible with WebSocket sessions, and a tested PostgreSQL failover topology. The template includes no HorizontalPodAutoscaler.

Scale vertically within the single-replica topology through Canvas or `kubectl set resources`. The verified starting point is OpenPencil requests `50m` CPU / `25Mi` memory with limits `500m` CPU / `256Mi` memory, PostgreSQL requests `50m / 51Mi` with limits `500m / 512Mi`, and both PostgreSQL client helpers at `50m / 12Mi` requests and `500m / 128Mi` limits. Change one component and resource tier at a time, then repeat sign-up, sign-in, design creation, shape/text editing, save, reload, sharing, and live collaboration checks while watching CFS throttling, memory working set, OOM events, restarts, and logs. Raise PostgreSQL memory and CPU alongside the application as concurrent editors, revisions, and workspaces grow.

Storage starts with `1Gi` for PostgreSQL and a private S3 bucket for document objects. Empty Trash and delete unneeded revisions to release both database metadata and bucket objects. If the `openebs-backup` StorageClass supports volume expansion, enlarge `data-<app_name>-pg-postgresql-0` and confirm the new capacity; otherwise stop writes, take a verified backup, and migrate to a larger claim. For another independent deployment, create a new instance with unique generated `app_name`, `app_host`, PostgreSQL Cluster, and ObjectStorageBucket values.

## Troubleshooting

### Pod stays in Init or `/ready` never succeeds

The OpenPencil main container starts only after KubeBlocks PostgreSQL is reachable and the `openpencil` database exists. Inspect the Cluster, Job, PVC, connection Secret, and init-container logs first.

```bash
kubectl -n <namespace> get cluster,pod,pvc,job,secret | grep <app_name>
kubectl -n <namespace> logs job/<app_name>-pg-init --tail=100
kubectl -n <namespace> logs deploy/<app_name> -c wait-for-postgres --tail=100
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=200
```

Confirm Cluster `<app_name>-pg` reports `Running`, its PostgreSQL Pod reports `4/4 Running`, `data-<app_name>-pg-postgresql-0` is `Bound`, and the `pg-init` Job reports `1/1`. Inspect `<app_name>-pg-conn-credential` for `host`, `port`, `username`, and `password`. Do not edit KubeBlocks-managed Secrets by hand. The startup probe allows up to 600 seconds for migrations and storage validation; a Pod remaining unready beyond that usually indicates database connectivity, Secret, or S3 configuration failure.

### Verification or password-reset email does not arrive

OpenPencil Cloud requires working SMTP because registration depends on email verification and password resets depend on emailed links. Check the SMTP host reachability, credentials, sender address, and TLS mode. Use `smtp_secure=true` for implicit TLS on port `465`; use `smtp_secure=false` for STARTTLS on `587` or a plain local relay such as Mailpit on `1025`.

```bash
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300 | grep -i -E 'email|smtp|mail|verification|worker|error'
kubectl -n <namespace> exec deploy/<app_name> -c <app_name> -- sed -E 's/^(password|secret|token).*/\1 = "<redacted>"/I' /tmp/openpencil-cloud.toml
```

Review the generated `[email.smtp]` host, port, and secure values plus `email.from`. After correcting Deployment environment variables in a customized deployment, restart the Pod so `render-config.mjs` regenerates `/tmp/openpencil-cloud.toml`. A verification or reset link remains valid for `60` minutes; request a fresh email after fixing SMTP. The PostgreSQL outbox records attempts and retries up to five times.

### Document saves fail or object uploads return access errors

OpenPencil writes document data through the private bucket endpoint with `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`. Start with the readiness payload and confirm the object-storage section reports ready.

```bash
curl -fsS https://<app-host>.<Sealos domain>/ready
kubectl -n <namespace> get objectstoragebucket <app_name> -o yaml
kubectl -n <namespace> get secret object-storage-key object-storage-key-<namespace>-<app_name>
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300
```

Verify the `ObjectStorageBucket` status is healthy, the bucket Secret contains the generated `bucket` value, and `object-storage-key` contains `external`, `accessKey`, and `secretKey`. Confirm `object_storage.endpoint` uses the external object-storage endpoint with `force_path_style = true`, region `us-east-1`, and metadata checksum verification. Private bucket access is expected: an anonymous `GET` for a document object returns HTTP `403 AccessDenied`. Check bucket CORS for `PUT`, `GET`, and `Range` from the public HTTPS origin if browser uploads fail while server requests succeed. Files above `1GiB` are rejected by application limits; API requests through the root Ingress are additionally bounded at `32m`, while presigned browser uploads go directly to the bucket endpoint.

### Live collaboration cannot connect

The live collaboration relay uses the same public hostname on `Prefix` path `/api/collaboration/relay` through the separate `<app_name>-ws` Ingress. Confirm both Ingress resources exist and that the WebSocket one still has `nginx.ingress.kubernetes.io/backend-protocol: WS`, `proxy-buffering: 'off'`, HTTP/1.1 upgrade headers, and 3600-second read/send timeouts.

```bash
kubectl -n <namespace> get ingress <app_name> <app_name>-ws -o yaml
kubectl -n <namespace> logs deploy/<app_name> -c <app_name> --tail=300 | grep -i -E 'collab|relay|websocket|upgrade|error'
```

Confirm TLS is valid for the generated host, `PUBLIC_URL` matches `https://<app-host>.<Sealos domain>`, and any upstream proxy forwards WebSocket upgrades and preserves long idle connections. Confirm `deployment.public_url` and `PUBLIC_URL` use the same scheme and host so collaboration tickets target the reachable relay.

### Client IP warnings or proxy-driven sign-in throttling

OpenPencil relies on proxy headers to identify the real client address for authentication logs and rate limiting. The generated configuration declares `[authentication.trusted_proxies] headers = ["x-real-ip", "x-forwarded-for"]`. Sealos Ingress overwrites `X-Real-IP` with the actual client address and appends the client address to `X-Forwarded-For`.

If logs report a missing client IP or every visitor appears under one address, inspect the active Ingress annotations and the generated `/tmp/openpencil-cloud.toml`. Preserve the two trusted-proxy headers when customizing routing, and ensure the edge proxy overwrites client-supplied values.

### First account cannot open deployment administration

Self-service registration creates a workspace administrator and personal workspace owner. The deployment administrator role controls the entire server and stays separate. The validated first account returned `deploymentRole: user` even though its workspace list showed `role: admin` and `owner: true`.

Use the official [Operations guide](https://openpencil.dev/cloud/self-hosting/operations) to grant the server-wide administrator role with database access. Back up PostgreSQL before running operator commands. Workspace membership changes remain in the workspace **Members** dialog and do not grant deployment administration.

### Getting help

- [OpenPencil Cloud self-hosting guide](https://openpencil.dev/cloud/self-hosting/)
- [OpenPencil storage and email guide](https://openpencil.dev/cloud/self-hosting/storage-and-email)
- [OpenPencil operations guide](https://openpencil.dev/cloud/self-hosting/operations)
- [OpenPencil GitHub issues](https://github.com/open-pencil/open-pencil/issues)
- [OpenPencil GitHub discussions](https://github.com/open-pencil/open-pencil/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

OpenPencil is released under the [MIT License](https://github.com/open-pencil/open-pencil/blob/v0.18.0/LICENSE). The upstream GitHub repository declares `MIT` license metadata. This Sealos template follows the license of the `labring-actions/templates` repository.
