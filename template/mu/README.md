# Deploy and Host Micro on Sealos

Micro is a self-hosted personal AI workspace for notes, tasks, files, apps, agents, workflows, and an assistant with web, HTTP API, and MCP access. This Sealos template runs the digest-pinned `v3.4.1` image as one hardened StatefulSet with a `1Gi` persistent volume at `/data`, an optional private Sealos ObjectStorageBucket, and a generated HTTPS endpoint.

![Micro official homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mu/website-screenshot.webp)

## About Hosting Micro

The template packages the official `micro/mu` `v3.4.1` Linux release binaries in a minimal distroless image and starts them with `mu --serve`. The container sets `HOME=/data` and `TMPDIR=/data`, so accounts, settings, notes, tasks, events, app records, tokens, keys, logs, and local files live under `/data/.mu` on the attached volume. The boolean input `enable_s3_storage` keeps the default local-disk storage when false and switches uploaded files and archived images to a private Sealos ObjectStorageBucket when true. A `<app-name>-storage-mode` ConfigMap records local mode, while the S3 branch injects the bucket name, endpoint, region, and credentials into the StatefulSet.

A single-replica StatefulSet runs as non-root UID/GID `65532` with a read-only root filesystem and all Linux capabilities dropped. A ClusterIP Service forwards port `80` to the container's `8080` listener, and a TLS Ingress publishes `https://<app-host>.<Sealos domain>` with `32m` request bodies, WebSocket support, `3600`-second proxy timeouts, and buffering disabled. The template disables the mail, IMAP, submission, XMPP, XMPP S2S, and WhatsApp listeners, leaving only the HTTP workspace and APIs exposed. A Sealos App entry provides the generated URL and icon.

Live validation on 2026-12-22 covered both storage branches on Sealos. Fresh deployments completed first-administrator setup at `/setup`, signed in, created notes, apps, and events, uploaded and downloaded files through `/files`, and kept sessions and content after Pod deletion and recreation. A 12,257-byte file in local mode and a 13,974-byte file in S3 mode retained identical SHA-256 checksums after Pod replacement. In S3 mode, the authenticated bucket reader matched the uploaded object byte for byte, while anonymous object reads and bucket listing returned HTTP `403 AccessDenied`. Both branches reached Ready with zero restarts, `/status` returned HTTP `200`, and final Pod logs reported zero panic, fatal, OOM, or traceback entries. Background news, market, and places fetches logged external egress timeouts in the test namespace without affecting the core workspace.

## Common Use Cases

- **Personal workspace**: Keep notes, tasks, calendar events, files, apps, and feeds together in one self-hosted account.
- **Private AI workspace**: Connect your own Anthropic, Atlas Cloud, Gemini, OpenRouter, AI/ML API, or OpenAI-compatible provider key, then create agents and workflows around your data.
- **Internal app portal**: Build apps in Studio or install packages from the Micro XYZ catalogue and use them through a permissioned workspace.
- **Automation and external clients**: Issue service-scoped tokens and connect local tools, scripts, or MCP clients to `/api`, `/tools`, and `/mcp`.
- **Household or small-team hub**: Give each person a named account while a human administrator manages roles, approvals, bans, deletion, and invitations from the web console.

## Dependencies for Micro Hosting

- A Sealos namespace with capacity for one single-replica StatefulSet and one `1Gi` ReadWriteOnce persistent volume. The starting profile requests `50m` CPU and `12Mi` memory with limits of `500m` CPU and `128Mi` memory.
- When `enable_s3_storage` is true, capacity for one private `ObjectStorageBucket` and its generated bucket-scoped Secret. When false, the deployment uses only the `1Gi` volume at `/data`.
- A modern desktop or mobile browser. No external PostgreSQL, MySQL, MongoDB, Redis, or message queue is required.
- No mandatory user input. `app_name` and `app_host` are generated automatically, and `enable_s3_storage` defaults to `false`.
- An optional model provider key or reachable OpenAI-compatible endpoint for the assistant, agents, and AI summaries. Notes, tasks, events, files, apps, services, and administration work without a model.
- Optional outbound HTTPS access for model providers, news, markets, places, and web search. The template disables inbound mail, IMAP, SMTP submission, XMPP, and WhatsApp listeners and publishes HTTP port `8080` through the generated Ingress.

### Deployment Dependencies

- [Micro official website](https://micro.mu/) — Hosted product overview, service pages, and documentation entry points.
- [Micro GitHub repository](https://github.com/micro/mu) — Source code, releases, issue tracker, and contribution guidance.
- [Micro v3.4.1 README](https://github.com/micro/mu/blob/v3.4.1/README.md) — Feature overview, installation, service model, AI provider choices, and developer links.
- [Official Dockerfile](https://github.com/micro/mu/blob/v3.4.1/Dockerfile) — Go build and `mu --serve` container entrypoint.
- [Official Docker Compose file](https://github.com/micro/mu/blob/v3.4.1/docker-compose.yml) — Upstream single-service deployment with `/data` persistence.
- [Hosting and maintenance guide](https://github.com/micro/mu/blob/v3.4.1/docs/HOSTING.md) — Reverse proxy, TLS, storage layout, backups, and update guidance.
- [Configuration reference](https://github.com/micro/mu/blob/v3.4.1/docs/CONFIGURATION.md) — Environment variables, AI providers, object storage, mail ports, and security controls.
- [Architecture guide](https://github.com/micro/mu/blob/v3.4.1/docs/ARCHITECTURE.md) — Client, service, agent, storage, and protocol design.
- [Micro XYZ catalogue](https://github.com/micro/xyz) — Installable apps and packages for Studio.
- [v3.4.1 release](https://github.com/micro/mu/releases/tag/v3.4.1) — Release assets and version notes.
- [GitHub issues](https://github.com/micro/mu/issues) — Upstream bug reports and community support.
- [Sealos documentation](https://sealos.io/docs) — Workspace, Canvas, App Store, and Kubernetes operations guidance.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/mu`)**: Declares the Micro title, `https://micro.mu` website, `micro/mu` repository, author `micro`, bilingual descriptions, README links, icon, screenshot, `tool` category, generated `app_name` and `app_host`, and the optional `enable_s3_storage` boolean input.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. It disables ServiceAccount token mounting, runs as UID/GID `65532:65532` with `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch`, and enables `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Micro image with its `mu --serve` entrypoint, listens on container port `8080` named `http`, and uses a read-only root filesystem, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.
- **Persistent volume claim (`vn-data`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and `value: "1"`, is mounted at `/data`. It stores `HOME=/data` and the complete `/data/.mu` state tree.
- **Conditional ObjectStorageBucket (`${{ defaults.app_name }}`)**: Created when `enable_s3_storage` is `true` with `policy: private`. Sealos assigns the physical bucket name `<namespace>-<app-name>`. The StatefulSet reads credentials from `Secret/object-storage-key` and the generated bucket-scoped Secret `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}`, and writes file objects under the `files/` prefix.
- **Conditional ConfigMap (`${{ defaults.app_name }}-storage-mode`)**: Created when `enable_s3_storage` is `false`, with `storageMode: local`. The container leaves S3 settings unset and sets `BACKUP_S3=off`, storing uploaded files under the `/data` volume.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards to the named container port `http` (`8080`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`, redirects HTTP to HTTPS, allows `32m` request bodies, sets `3600`-second read and send timeouts, enables WebSocket backend protocol, and disables proxy buffering for streaming responses.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Micro` with `displayType: normal`, the template icon, and the generated HTTPS URL.
- **Runtime inventory**: One StatefulSet, one application container, one ConfigMap or one private ObjectStorageBucket plus its bucket-scoped Secret, one `1Gi` ReadWriteOnce claim, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no external database, cache, queue, Job, CronJob, sidecar, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and entrypoint**: `ghcr.io/yangchuansheng/mu:v3.4.1@sha256:455643003c753206f027a40f08bc821e9e2f7d53e669f3193e22b00734bc2736`, with `imagePullPolicy: IfNotPresent`. The image packages the official `micro/mu` `v3.4.1` Linux release binaries in `gcr.io/distroless/static-debian12:nonroot` and runs `mu --serve` as UID/GID `65532:65532`.
- **Generated values**: `app_name` and `app_host` default to `mu-${{ random(8) }}`. `MU_DOMAIN` is set to `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` so OAuth issuers, generated links, and the Ingress hostname align.
- **Storage input**: `enable_s3_storage` is an optional boolean with default `'false'`. When false, the template renders the local storage-mode ConfigMap and sets `BACKUP_S3=off`. When true, it creates the private bucket and injects `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`, `S3_ENDPOINT`, and `S3_REGION=us-east-1`; `S3_ENDPOINT` uses `https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)` from the shared storage Secret.
- **Runtime environment**: `HOME=/data`, `TMPDIR=/data`, `MU_LOG_STDOUT=true`, `TZ=Asia/Shanghai`, `ALERTS=off`, `OPINIONS=off`, `BLOG_DIGESTS=off`, `DAILY_IMAGES=off`, `WHATSAPP_ENABLED=false`, and `MAIL_PORT`, `IMAP_PORT`, `SUBMISSION_PORT`, `XMPP_PORT`, and `XMPP_S2S_PORT` set to `off`.
- **Persistence**: The `1Gi` claim at `/data` stores `/data/.mu/data`, `/data/.mu/store`, `/data/.mu/keys`, and logs, plus local file bytes when S3 storage is disabled. With S3 storage enabled, file bytes live in the private bucket under `files/`, while accounts, settings, keys, metadata, and the search index remain on the PVC.
- **First-boot behavior**: `/setup` is open only while no human administrator exists. The first username and password created there receives administrator rights, and `/setup` then redirects to `/login`. There are no default credentials and no environment-injected password. A built-in system identity named `admin` handles operator mail and cannot sign in.
- **Authentication and sessions**: Browser login sets a 30-day `session` cookie with `HttpOnly`, `SameSite=Lax`, and `Secure` when `X-Forwarded-Proto` is `https`. Additional accounts can register at `/signup` under the upstream default policy, and administrators can create single-use invitations from `/admin/invite`. Signed-in users change their password under `/account`; `/account/tokens` issues API tokens.
- **Health probes**: Startup, readiness, and liveness use `GET /status` on named port `http`. Startup runs every 5 seconds with timeout 3 and failure threshold 60; readiness runs every 10 seconds with timeout 3 and threshold 6; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Verified routes**: `/` serves the landing page and workspace entry; `/setup` performs first-run administration; `/login` and `/signup` handle accounts; `/status` returns health; `/home`, `/notes`, `/tasks`, `/events`, `/apps`, `/apps/new`, `/studio`, `/agents`, `/services`, `/files`, `/inbox` when configured, `/account`, `/account/tokens`, `/admin`, `/admin/config`, `/admin/users`, `/admin/backup`, `/tools`, and `/api` serve the workspace, administration, and developer surfaces.
- **Ingress and session behavior**: Requests up to `32m` are accepted at the Ingress, WebSocket connections are preserved, read and send timeouts are `3600` seconds, and TLS redirects HTTP traffic. The application enforces account, token-scope, and administrator checks behind the Ingress.
- **Security context**: The Pod and container run as non-root UID/GID `65532:65532`, use `fsGroup: 65532` with `fsGroupChangePolicy: OnRootMismatch`, set `readOnlyRootFilesystem: true`, disallow privilege escalation, drop all capabilities, and enable `RuntimeDefault` seccomp. ServiceAccount token mounting is disabled.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Micro container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce claim `vn-data` on `openebs-backup` mounted at `/data`, plus an optional private ObjectStorageBucket |

Live tuning on 2026-12-22 with the final `500m` CPU / `128Mi` memory profile collected 68 cgroup samples over 68.94 seconds during browser and HTTP actions. The Pod peaked at `0.0136` CPU cores (`2.72%` of the limit) and `28,389,376` bytes of memory (`27.1Mi`), recorded `6/465` throttled CFS periods (`1.29%`), and had zero OOM kills. Both local and S3 deployments reached Ready with zero restarts. The requests use the lowest ladder entries `50m` CPU and `12Mi` memory. Raise memory to `256Mi` or higher for large file libraries, app generation, indexing, or many concurrent users.

## Why Deploy Micro on Sealos?

- **One-click deployment**: Create the StatefulSet, persistent volume, storage mode configuration, Service, TLS Ingress, and App entry from a single reviewable template.
- **Kubernetes foundation**: Run the application as a standard pod with probes, security contexts, resource controls, and declarative configuration.
- **Canvas operations**: Inspect and adjust the StatefulSet, Pod, PVC, Service, Ingress, logs, and resource cards from the Sealos console or `kubectl`.
- **Public HTTPS on arrival**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirects, and an App Store card.
- **Persistent and scalable storage**: Keep state on a `1Gi` volume and offload uploads and archived images to a private Sealos ObjectStorageBucket with one boolean input.
- **Pay-as-you-go resources**: Start from the validated `50m` / `12Mi` requests and `500m` / `128Mi` limits, then grow vertically through Canvas.
- **Built-in AI dialog**: Use Sealos AI dialog alongside Canvas and logs to inspect deployment state and troubleshoot faster.
- **Open-source control**: Run the AGPL-licensed workspace on infrastructure you own and connect only the AI providers, clients, and integrations you choose.

## Deployment Guide

1. Open the [Micro template](https://sealos.io/products/app-store/mu) and click **Deploy Now**.
2. Choose whether to enable `enable_s3_storage`. Leave it cleared for local `1Gi` storage, or enable it to create a private ObjectStorageBucket and store uploaded files there. A typical deployment completes in 2-3 minutes after the image is available.
3. Open Canvas and confirm the StatefulSet is `1/1 Ready`, the Pod is `Running` with zero restarts, the `vn-data-<app-name>-0` PVC is `Bound`, and the Service, Ingress, and App entry exist. For S3 storage, also confirm the private ObjectStorageBucket and its bucket-scoped Secret exist.
4. Inspect the startup and application logs:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=150
kubectl -n <namespace> get objectstoragebucket,secret | grep <app-name>
```

5. Confirm the public endpoint and health route return HTTP `200`:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -fsS "$BASE/status"
```

6. Open the App card or `https://<app-host>.<Sealos domain>/setup`. Create the first administrator account, choose an AI provider or select **Not yet — start without an agent**, and submit **Start Mu**.
7. Open Home, Notes, Apps, and Events. Create a note, create a small app in Studio, schedule an event, and upload a file under Files. Download the file and confirm the content matches.
8. For the S3 branch, verify the uploaded file appears in the private bucket under `files/`, confirm anonymous bucket access returns `403`, and download it through Mu while signed in. Keep bucket credentials private and serve files through the application.
9. Optionally restart the StatefulSet and repeat a login, note lookup, and file download to confirm persistence across Pod replacement:

```bash
kubectl -n <namespace> rollout restart statefulset/<app-name>
kubectl -n <namespace> rollout status statefulset/<app-name>
```

10. When finished, delete the Instance. Confirm that the derived `vn-data-<app-name>-0` PVC, any `ObjectStorageBucket`, and its bucket-scoped Secret are also removed after exporting or backing up important data.

## Login and Access

The public entry is `https://<app-host>.<Sealos domain>/`. On a fresh database, `/setup` is available until a human administrator is created.

1. Open `/setup` and choose an administrator username. The username must be 4-24 characters, start with a lowercase letter, and contain only lowercase letters, numbers, or underscores. Reserved names such as `admin` are refused.
2. Choose a password of at least 6 characters; use a longer unique password for production. Select an AI provider if you have a key, or keep **Not yet — start without an agent** and add one later at `/admin/config`.
3. Submit **Start Mu**. Micro creates the first administrator, enables administrator access, and sets a 30-day `session` cookie with `HttpOnly` and `SameSite=Lax`; behind TLS it also sets `Secure`. Live validation reached `/home` immediately after setup.
4. Sign in later at `/login` with the same username and password. Once an administrator exists, `/setup` redirects to `/login` and cannot mint another administrator.
5. Additional users can sign up at `/signup` under the upstream default policy, or receive a single-use invitation link from an administrator at `/admin/invite`. `/admin/users` lets an administrator toggle Admin and Agent flags, approve accounts, ban or unban users, delete accounts, and grant credits. The built-in `admin` system identity cannot sign in.
6. To change a password while signed in, open **Account → Security**, enter the new password twice, and save it. The current session remains valid. There is no self-service email password-reset route in `v3.4.1`; an administrator cannot set another user's password from `/admin/users`.
7. Password recovery relies on a retained `/data/.mu` server backup or PVC snapshot containing the accounts, encryption keys, and settings. The **Account → Your data** ZIP export contains workspace content and excludes password hashes, sessions, API credentials, and keys. Protect the administrator password and keep an offline recovery copy of the volume.
8. Generate API credentials under `/account/tokens`. Tokens act as passwords for apps, mail clients, and external programs; scope each token to the required services and revoke tokens you no longer need. Connection guidance is available at `/account/clients`, `/tools`, `/api`, and `/mcp`.

Live browser validation created the first administrator through `/setup`, confirmed access to Home and the authenticated workspace, created notes, apps, and events, uploaded and downloaded files, exercised admin pages, and confirmed that the session, content, and files survived Pod replacement.

## Using Micro

### Home, Notes, Tasks, and Events

**Home** composes the personal workspace, feeds, apps, and assistant entry points. **Notes** stores structured notes with titles and text; live testing created multiple notes and confirmed they remained listed and readable after a Pod replacement. **Tasks** and **Events** provide lightweight planning and scheduling; live testing created an event dated for December 23, 2026 and confirmed it appeared in the Events list. These core records work without an AI model.

### Apps, Agents, and Workflows

**Studio** lets you create and publish small HTML apps, with shared services and workspace permissions. `/apps/new` creates an app with a name, description, tags, and HTML; live testing created an app, opened its generated route, and confirmed its rendered content persisted across Pod replacement. **Apps** can also install packages from the [Micro XYZ catalogue](https://github.com/micro/xyz). **Agents** stores named agent instructions and permitted service access, and **Workflows** stores reusable steps that agents can run on demand or on a schedule. The assistant, agents, and model-backed summaries require a configured AI provider; configure one during `/setup`, under `/admin/config`, or through environment variables.

### Files and Storage

**Files** uploads and serves account files through `/files`. In local mode, bytes live under `/data/.mu/files` on the `1Gi` volume. With `enable_s3_storage=true`, the template creates a private ObjectStorageBucket and writes new objects under `files/`; Mu checks the signed-in account before serving them, and anonymous S3 access returns `403`. Existing local files remain readable after switching to S3 while new writes go to the bucket.

Live validation uploaded a file in each branch, downloaded it through the authenticated application, and verified identical SHA-256 checksums for the source, application download, and direct S3 read. After deleting and recreating the Pod, the browser download still matched the original checksum and the replacement Pod had a new UID.

### Administration, Logs, and Backups

`/admin` is the administrator dashboard. `/admin/config` edits provider keys and runtime settings, `/admin/users` manages users and invitations, `/admin/backup` lists automatic local snapshots and creates a new snapshot, and `/admin/logs` exposes application logs. With `MU_LOG_STDOUT=true`, `kubectl logs` also receives the startup and request log stream. The template keeps `ALERTS`, `OPINIONS`, `BLOG_DIGESTS`, and `DAILY_IMAGES` off; news, markets, and places tiles still fetch public sources and can log timeouts when namespace egress blocks them.

### APIs, Tokens, and MCP

Micro exposes service HTTP APIs under `/api/v1/` and `/api`, service tool discovery at `/tools`, and MCP access at `/mcp`. Create scoped tokens at `/account/tokens`, then use them from the CLI, SDKs, or compatible external assistants. `/developers` documents the client and API entry points, and `/account/clients` shows connection details for the current instance. Live validation confirmed the authenticated account surface and token-creation page rendered, while files and notes were served by the workspace APIs behind the session.

## Persistent Storage and Backups

- **Volume**: One `1Gi` ReadWriteOnce claim `vn-data` on `openebs-backup` is mounted at `/data`. Everything under `/data/.mu` belongs to the instance state: `data/` for accounts and settings, `files/` for local file bytes, `store/` for internal state, `keys/` for encryption and signing keys, and `logs/` for the log file.
- **S3 branch**: The private ObjectStorageBucket stores uploaded file bytes under `files/` and any off-box backup objects under `backups/` when `BACKUP_S3` is enabled upstream. Accounts, settings, keys, metadata, and the search index remain on the PVC, so back up both the volume and the bucket for a complete recovery.
- **Account export**: Signed-in users can download a workspace ZIP from **Account → Your data**. The ZIP excludes password hashes, sessions, provider credentials, wallet keys, and other secrets; use it for content portability and use volume or bucket backups for full disaster recovery.
- **Server backup**: `/admin/backup` gives administrators local snapshots and immediate snapshot creation. For portable recovery, the upstream `mu backup create`, `mu backup verify`, and `mu backup restore` commands produce and verify a SHA-256 manifest archive; keep the archive private because it contains credentials and keys.
- **Restarts and upgrades**: Pod replacements and image updates reuse the same PVC and S3 bucket. Preserve `HOME=/data`, the claim name, bucket name, and credentials when updating. After an upgrade, confirm `/status`, sign in, open a note, and download a file.
- **Deletion**: Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App entry, and storage-mode ConfigMap. StatefulSet volume claims and the optional ObjectStorageBucket can require explicit cleanup; export or snapshot important data first, then verify and remove `vn-data-<app-name>-0`, `<app-name>` ObjectStorageBucket, and the bucket-scoped Secret.

## Scaling

The template pins the StatefulSet to one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`. Micro runs accounts, sessions, the search index, keys, and local files as one personal workspace with an in-process service transport and a ReadWriteOnce volume. Adding replicas would create competing copies of the workspace state and diverge local files, so the supported model is vertical scaling of the single Pod. Deploy separate instances for independent administrators or isolated workspaces.

Use Canvas resource cards or edit the StatefulSet resources to raise CPU and memory. The validated starting profile is requests `50m` CPU and `12Mi` memory with limits `500m` CPU and `128Mi` memory; it passed cold start, setup, login, notes, apps, events, file upload/download, and 68 seconds of observation with zero OOM kills, zero restarts, and `1.29%` CFS throttling. Increase memory to `256Mi` or higher for large file collections, heavy app generation, indexing, or many concurrent users, and raise CPU when long requests or asset generation show throttling. After every change, wait for the replacement Pod to become Ready, complete login and two representative actions, inspect logs, and observe at least 60 seconds with CPU below 70% of the limit, CFS throttling below 10%, zero OOM kills, and zero restarts.

The `1Gi` volume holds small personal installations. When local storage approaches capacity, enable `enable_s3_storage` so new uploads and archived images move to a private bucket, or back up `/data`, create a larger claim, restore the data, and update the StatefulSet. Review bucket growth separately and remove unused large files through the application.

## Troubleshooting

### `/setup` Redirects to `/login` or No Administrator Password Is Known

**Symptoms:** Opening `/setup` redirects to `/login`, the “Welcome to Mu” form is unavailable, or no known password works for the first account.

**Cause and fix:** Micro closes `/setup` as soon as one human administrator exists. There are no default credentials, no environment-injected password, and the built-in `admin` operator identity cannot sign in. Use the username and password created during first-run setup. If the password was lost, restore the previous `/data/.mu` volume data from a backup or PVC snapshot, then restart the Pod and sign in again. For a genuinely fresh deployment, confirm the new instance uses a new `app_name` and a new empty PVC so old account data cannot block setup:

```bash
kubectl -n <namespace> get pvc,pod | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
```

Once signed in, change the password under **Account → Security** and keep an offline recovery copy of the volume.

### S3 Uploads Fail or Files Stay on the Local Volume

**Symptoms:** `enable_s3_storage` is enabled, yet new files do not appear in the bucket, uploads fail, or logs mention missing S3 configuration.

**Cause and fix:** Upstream requires `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` together, and logs a misconfiguration before falling back to disk when any value is missing. Confirm the input was enabled during deployment, the private ObjectStorageBucket `${{ defaults.app_name }}` exists, and both the shared `object-storage-key` Secret and the generated bucket-scoped Secret are present. Check the StatefulSet environment and bucket status:

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get secret | grep <app-name>
kubectl -n <namespace> get statefulset <app-name> -o yaml | grep -E 'S3_|BACKUP_S3'
```

Anonymous requests to the bucket or object URL return `403 AccessDenied` by design. Open files through `https://<app-host>.<Sealos domain>/files` while signed in. If switching from local storage, old files remain readable from disk while new writes go to the bucket.

### Pod Cannot Write to `/data` or Restarts During Startup

**Symptoms:** The Pod stays in `CrashLoopBackOff`, logs `EACCES` or `no space left on device`, or the application cannot open its state directory.

**Cause and fix:** The image runs as non-root UID/GID `65532` with a read-only root filesystem and writes state only under `/data`. Confirm `vn-data-<app-name>-0` is `Bound` and the StatefulSet keeps `fsGroup: 65532`, `fsGroupChangePolicy: OnRootMismatch`, and the `/data` mount. Inspect the Pod and logs; the distroless image has no shell, so use `kubectl logs`, `kubectl describe`, and `/status` for diagnosis:

```bash
kubectl -n <namespace> get pvc,pod,statefulset | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200
curl -fsS "https://<app-host>.<Sealos domain>/status"
```

If the claim is full, grow or replace it after backing up `/data/.mu`; if ownership is wrong, recreate the claim from a clean volume and restore the backup.

### Assistant Reports No Model or Provider Requests Fail

**Symptoms:** Notes, files, and apps work, while Chat or Agents reports that no model is configured or returns a provider timeout.

**Cause and fix:** Micro starts without an AI provider when **Not yet — start without an agent** is selected. Sign in as administrator, open `/admin/config`, and add a supported provider key such as Anthropic, Atlas Cloud, Gemini, OpenRouter, AI/ML API, or an OpenAI-compatible `OPENAI_BASE_URL` plus `OPENAI_MODEL`. Verify outbound HTTPS and DNS from the namespace to the provider, then create or open an agent and send a short test prompt. Core workspace features continue working while the model remains unconfigured.

### News, Markets, or Places Tiles Show Missing Data

**Symptoms:** The workspace stays healthy, while Pod logs contain `overpass returned status 502`, `i/o timeout` for news or crypto feeds, or a missing video client message.

**Cause and fix:** Those tiles fetch public third-party endpoints. In the Sealos validation namespace, outbound requests to several feeds timed out and Overpass returned `502`, while `/status` stayed `200`, files and notes worked, and logs contained zero panic, fatal, OOM, or traceback entries. Allow outbound HTTPS access to the required domains if you want live feeds, or leave those background integrations idle. Inspect recent logs for the exact source:

```bash
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=200 | grep -E 'places|markets|news|timeout|502'
```

### Deleting an Instance Leaves a PVC, Bucket, or Secret

**Symptoms:** The Instance, StatefulSet, Pod, Service, Ingress, and App disappear, while `vn-data-<app-name>-0`, the ObjectStorageBucket, or its bucket-scoped Secret remains.

**Cause and fix:** Kubernetes does not delete StatefulSet `volumeClaimTemplates` automatically, and cloud object-storage resources can require explicit cleanup. Back up `/data/.mu` and export or copy important bucket objects first, confirm the exact resource names, then remove the leftovers:

```bash
kubectl -n <namespace> get pvc,objectstoragebucket,secret | grep <app-name>
kubectl -n <namespace> delete pvc vn-data-<app-name>-0
kubectl -n <namespace> delete objectstoragebucket <app-name>
```

For upstream help, see the [Micro README](https://github.com/micro/mu/blob/v3.4.1/README.md), [hosting guide](https://github.com/micro/mu/blob/v3.4.1/docs/HOSTING.md), [configuration reference](https://github.com/micro/mu/blob/v3.4.1/docs/CONFIGURATION.md), [GitHub issues](https://github.com/micro/mu/issues), and [Sealos documentation](https://sealos.io/docs).

## License

Micro is licensed under the [GNU Affero General Public License v3.0](https://github.com/micro/mu/blob/v3.4.1/LICENSE), including commercial use under its terms. See [commercial licensing and support](https://github.com/micro/mu/blob/v3.4.1/COMMERCIAL.md) for alternative options or [sponsor the project](https://github.com/sponsors/asim). This Sealos template follows the license of the `labring-actions/templates` repository; third-party libraries and container base images retain their own licenses.
