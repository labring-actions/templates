# Deploy and Host LifeOS on Sealos

LifeOS is an open-source, self-hosted personal operating system that unifies habits, SMART goals, Kanban projects, finance tracking, focus sessions, growth reviews, Markdown notes, sticky-note canvases, and private multi-account workspaces. This Sealos template runs the pinned `v2.0.0` image as a single-replica StatefulSet with KubeBlocks MySQL `8.0.30`, persistent database and attachment volumes, a public HTTPS Ingress, and required first-boot administrator inputs.

![LifeOS official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/lifeos/website-screenshot.webp)

## About Hosting LifeOS

The template provisions one hardened LifeOS StatefulSet, one `wait-for-mysql` init container, one KubeBlocks MySQL `ac-mysql-8.0.30-1` Cluster, one `mysql-init` Job, one ServiceAccount/Role/RoleBinding set, one ClusterIP Service, one TLS Ingress, one Sealos App entry, and two `1Gi` ReadWriteOnce volumes on `openebs-backup`. The application runs Apache with PHP 8.3 and Laravel 13 on port `80`, serves the browser workspace and REST API, connects to MySQL with KubeBlocks-generated credentials, and stores user uploads at `/data/attachments`.

The required `admin_username` and `admin_password` inputs seed the first administrator only while the database has no `app_credentials` row. The initial account owns the first private workspace, and additional administrators can be created under **Settings → Accounts**. Each account receives isolated goals, habits, tasks, Kanban boards, finance records, notes, preferences, and attachments. The template generates a stable 64-character `LIFEOS_SECRET_KEY` for encrypting optional mailbox app passwords and AI provider keys at rest.

Live Sealos validation on 2026-12-19 completed first login, created a SMART goal with a measure and checklist task, created a sticky note, created a Kanban card, uploaded and re-downloaded `logo.svg` with matching SHA-256, logged out and back in, and replaced the Pod. All records and the attachment survived Pod replacement; the ephemeral session required a new sign-in. Both MySQL and attachment PVCs reported `Bound`, the MySQL Cluster reported `Running`, the `mysql-init` Job completed `1/1`, and the StatefulSet reported `1/1 Running` with zero restarts and zero OOM events. The validated final resource profile is `100m / 12Mi` requests and `1 / 128Mi` limits for LifeOS.

## Common Use Cases

- **Personal operating system**: Track daily habits, SMART goals, focus sessions, tasks, projects, money, and reflective reviews in one private workspace.
- **Private multi-account planning**: Give trusted administrators separate workspaces with isolated records, personal settings, and attachments on a single self-hosted instance.
- **Kanban and project delivery**: Organize boards with draggable cards, priorities, labels, dates, checklists, comments, cross-project moves, and file attachments.
- **Habits connected to outcomes**: Link habits and Kanban checklist items to goals, monitor streaks, and review weekly, monthly, or quarterly progress.
- **Finance and commitment tracking**: Record expenses, income, budgets, debts, receivables, and recurring commitments without a separate spreadsheet.
- **Markdown notes and visual thinking**: Keep full-width Notepad documents and colored sticky-note boards with connections and local revision history.
- **AI-ready personal data**: Add mailbox and model credentials for optional email summaries, or run the upstream stdio MCP server against the private `/api/v1` API in a customized deployment.

## Dependencies for LifeOS Hosting

- A Sealos workspace able to schedule the validated LifeOS requests of `100m` CPU and `12Mi` memory with limits of `1` CPU and `128Mi` memory, plus the KubeBlocks MySQL component at `50m / 51Mi` requests and `500m / 512Mi` limits.
- One KubeBlocks MySQL `8.0.30` Cluster (`ac-mysql-8.0.30-1`) with one `1Gi` ReadWriteOnce data volume on `openebs-backup`.
- One `1Gi` ReadWriteOnce attachment volume on `openebs-backup` mounted at `/data/attachments`.
- Required bootstrap inputs `admin_username` (1–190 characters, no whitespace) and `admin_password` (12–72 bytes). After first initialization, these inputs no longer override the credentials stored in MySQL.
- A public HTTPS hostname with managed TLS. The packaged Ingress accepts request bodies up to `32m`, enables HTTP/1.1 proxying with buffering disabled, and sets 300-second read and send timeouts.
- A modern browser with JavaScript support. Real-time multi-tab synchronization uses browser requests and storage events; there is no external Redis, queue, search engine, or object storage service.
- Optional outbound HTTPS from the Pod to `api.open-meteo.com` for the weather card and to operator-configured AI or IMAP services.
- Operator-managed backups of the MySQL volume, attachment volume, and `LIFEOS_SECRET_KEY`. Loss of the generated secret key prevents decryption of saved mailbox passwords and AI provider keys.

### Deployment Dependencies

- [LifeOS official website](https://edrisranjbar.github.io/lifeos/) - Product tour, feature overview, and public project page.
- [LifeOS GitHub repository](https://github.com/edrisranjbar/lifeos) - Source code, issue tracker, release history, and contribution guide.
- [LifeOS v2.0.0 release](https://github.com/edrisranjbar/lifeos/releases/tag/v2.0.0) - Release matching the pinned application image.
- [Official deployment guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/deployment.md) - Docker, shared hosting, reverse proxy, upgrades, configuration, and backups for `v2.0.0`.
- [Official troubleshooting guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/troubleshooting.md) - Login throttling, proxy IP behavior, database connection, healthcheck, and Secure-cookie guidance.
- [Official Docker Compose file](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docker-compose.image.yml) - Published image, environment variables, MySQL dependency, and volume layout.
- [Official Dockerfile](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/Dockerfile) - Multi-stage PHP 8.3 and Apache image build definition.
- [LifeOS container package](https://github.com/edrisranjbar/lifeos/pkgs/container/lifeos) - Published GHCR image referenced by this template.
- [Account and workspace guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/accounts.md) - Multi-account isolation, password rules, credential updates, and migration behavior.
- [HTTP API reference](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/api.md) - Bearer-token API routes, payloads, concurrency rules, and error contracts.
- [MCP server guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/mcp/README.md) - Optional stdio AI integration using `LIFEOS_BASE_URL` and `LIFEOS_API_TOKEN`.
- [GitHub issues](https://github.com/edrisranjbar/lifeos/issues) and [GitHub discussions](https://github.com/edrisranjbar/lifeos/discussions) - Upstream support and community questions.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/lifeos`)**: Declares the `LifeOS` title, official website, GitHub repository, English and Chinese descriptions, SVG icon, website screenshot, README links, `tool` category, generated `app_name`, `app_host`, and 64-character `lifeos_secret_key`, and required `admin_username` and `admin_password` inputs.
- **MySQL RBAC (`<app>-mysql`)**: Creates a ServiceAccount, Role, and RoleBinding for the KubeBlocks database controller, labelled for the `<app>-mysql` database provider.
- **KubeBlocks MySQL Cluster (`<app>-mysql`)**: Runs one `ac-mysql-8.0.30-1` component named `mysql` with preferred pod anti-affinity, one replica, `SharedNode` tenancy, monitoring enabled, `terminationPolicy: Delete`, and a `1Gi` ReadWriteOnce `data` volume on `openebs-backup`. The component uses `50m / 51Mi` requests and `500m / 512Mi` limits. KubeBlocks exposes MySQL DNS and generated connection credentials to the Job and StatefulSet.
- **Database initialization Job (`<app>-mysql-init`)**: Uses the pinned `mysql:8.0.30` client image to wait for `mysqladmin ping`, create the `lifeos` database with `utf8mb4` and `utf8mb4_unicode_ci`, and verify that its schema exists. It retries up to `8` times with a `900`-second deadline and keeps completed Job metadata for `300` seconds. It runs as UID/GID `999:999`, drops all capabilities, disables ServiceAccount token mounting, and reads database credentials exclusively from `<app>-mysql-conn-credential`.
- **LifeOS StatefulSet (`<app>`)**: Runs one fixed replica with `serviceName` matching the generated name, `revisionHistoryLimit: 1`, Launchpad minimum and maximum replica annotations fixed at `1`, disabled ServiceAccount token mounting, `terminationGracePeriodSeconds: 30`, and a `RuntimeDefault` seccomp profile. The Pod runs as UID/GID `33:33` with `fsGroup: 33`, `fsGroupChangePolicy: OnRootMismatch`, and the unprivileged-port sysctl set to `0` so Apache can bind port `80`.
- **`wait-for-mysql` init container**: Uses the pinned `mysql:8.0.30` client image as UID/GID `999:999`, drops all capabilities, and polls `SELECT 1` against the `lifeos` database up to `150` times at two-second intervals. It uses `50m / 12Mi` requests and `500m / 128Mi` limits.
- **LifeOS main container (`<app>`)**: Runs the pinned `ghcr.io/edrisranjbar/lifeos:2.0.0@sha256:0bbb7b2bceb40b686cf34d6cf8be1cfece44e3ab79733e6c3556c7ea10f4c861` image with `imagePullPolicy: IfNotPresent`, UID/GID `33:33`, no privilege escalation, and all Linux capabilities dropped. Apache and PHP 8.3 serve Laravel 13 and the browser workspaces on named port `http` at `80/tcp`. The container uses `100m / 12Mi` requests and `1 / 128Mi` limits.
- **Attachment volume (`vn-datavn-attachments`)**: A `volumeClaimTemplates` entry requests one `1Gi` ReadWriteOnce volume on `openebs-backup`, mounts it at `/data/attachments`, and creates PVC `vn-datavn-attachments-<app_name>-0` at runtime. Kanban attachments live in this directory while metadata rows live in MySQL table `card_attachments`.
- **Application Service (`<app>`)**: A ClusterIP Service exposes `80/tcp` on named port `http` and forwards traffic to the LifeOS container on port `80`.
- **Root Ingress (`<app>`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, a `32m` request body limit, 64k request and proxy buffers, HTTP/1.1 backend proxying, disabled buffering, 300-second read and send timeouts, and a 30-day cache rule for JavaScript, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`<app>`)**: A `link` App named `LifeOS` opens the generated HTTPS address from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one MySQL ServiceAccount/Role/RoleBinding set, one KubeBlocks MySQL Cluster with a `1Gi` claim, one `mysql-init` Job, one StatefulSet with `wait-for-mysql` and the LifeOS container, one `1Gi` attachment claim, one ClusterIP Service, one TLS Ingress, and one App entry. Optional mail, AI, API, MCP, and browser-notification integrations create no additional Pods.

**Configuration:**

- **Application image and port**: `ghcr.io/edrisranjbar/lifeos:2.0.0@sha256:0bbb7b2bceb40b686cf34d6cf8be1cfece44e3ab79733e6c3556c7ea10f4c861` with `imagePullPolicy: IfNotPresent`. The image contains PHP 8.3, Apache, Laravel 13, and the versioned browser applications; Apache listens on container port `80` named `http`, and the Service maps port `80` to that target.
- **Database connection**: `LIFEOS_DB_HOST`, `LIFEOS_DB_PORT`, `LIFEOS_DB_USER`, and `LIFEOS_DB_PASSWORD` come from `<app_name>-mysql-conn-credential`; `LIFEOS_DB_NAME=lifeos`. The template therefore connects to the generated KubeBlocks MySQL service without embedding static database credentials.
- **Bootstrap credentials**: Required `admin_username` maps to `LIFEOS_USERNAME` and required `admin_password` maps to `LIFEOS_PASSWORD`. On the first database connection, `life_os_initialize_credentials` creates the initial `app_credentials` row and migration 3 copies it into `app_users` as administrator `id=1`. Later changes to these inputs do not reset the existing account; manage credentials under **Settings → My account** or through **Settings → Accounts**.
- **Secret encryption key**: `LIFEOS_SECRET_KEY` receives the generated 64-character `defaults.lifeos_secret_key`. The application hashes it for AES-256-GCM encryption of stored mailbox app passwords and AI provider keys. Preserve this exact value with database and attachment backups; changing it makes existing encrypted third-party credentials unreadable.
- **Timezone and weather**: `LIFEOS_TIMEZONE=Asia/Shanghai` and `TZ=Asia/Shanghai` set the default timezone. The weather card uses `Qeshm` at latitude `26.9492` and longitude `56.2691` through Open-Meteo over outbound HTTPS. Operators can change per-account timezone and calendar presentation in **Settings → Preferences**.
- **Reverse-proxy trust**: `LIFEOS_TRUST_PROXY=true` makes the application trust Sealos ingress forwarding headers, mark the session cookie `Secure` when HTTPS is detected, and use the last `X-Forwarded-For` address for per-client login throttling. Keep this value true only behind the managed Sealos Ingress.
- **API and secret-note defaults**: `LIFEOS_API_USER_ID=1` selects the original administrator for any configured operator token, and `LIFEOS_API_ALLOW_SECRET_NOTES=false` excludes secret sticky notes from default API access. The template does not set `LIFEOS_API_TOKEN`, so the bearer API and optional MCP server remain disabled until an operator configures a token of at least 32 characters in a customized deployment.
- **Persistent attachment path**: The StatefulSet mounts `vn-datavn-attachments` at `/data/attachments`. The `www-data` UID/GID `33` writes uploaded files there with `fsGroup: 33`; attachment downloads and deletions are ownership-checked in MySQL and served through authenticated `/attachments.php?id=<32-hex-id>` requests.
- **Health probes**: Startup calls `GET /login.php` every `5` seconds with a `3`-second timeout and failure threshold `60`; readiness calls the same path every `10` seconds with a `3`-second timeout and threshold `3`; liveness calls it every `20` seconds with a `5`-second timeout and threshold `3`.
- **First-boot sequence**: The `mysql-init` Job creates the database, `wait-for-mysql` confirms it is queryable, and the LifeOS container applies schema migrations up to version `5` on first request. The initial administrator row is then available at `/login.php`; no public sign-up route is provided.
- **Multi-account model**: Every account is an administrator with its own private records and preferences. **Settings → Accounts** supports creating administrators, changing usernames, resetting another account's password, deactivating, and reactivating accounts after confirming the acting administrator's current password. New passwords must be 12–72 bytes, and duplicate usernames are rejected.
- **Session and CSRF behavior**: Browser sign-in creates the `edi_life_os` session cookie with `HttpOnly`, `SameSite=Lax`, and `Secure` behind HTTPS. Session state and CSRF tokens are stored in the container filesystem, so Pod replacement requires signing in again while MySQL data and attachments remain intact. Browser writes include the session CSRF token in `X-CSRF-Token`.
- **Login throttling**: Five failed sign-ins from one client IP within 15 minutes trigger HTTP `429` with a `Retry-After` response until the window expires. Correct credentials reset the counter.
- **Optional email and AI**: Operators or account owners can configure IMAP mailbox credentials and AI provider keys in the application. The template does not supply mailbox, SMTP, SMTP password-reset, or AI provider credentials; email summaries and AI-related features require user-supplied services and outbound HTTPS connectivity.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| LifeOS main container | 100m | 1 | 12Mi | 128Mi | `1Gi` ReadWriteOnce at `/data/attachments` on `openebs-backup` |
| `wait-for-mysql` init container | 50m | 500m | 12Mi | 128Mi | None |
| `mysql-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks MySQL `8.0.30` `mysql` component | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce `data` volume on `openebs-backup` |

Live tuning on 2026-12-19 initially tested a `500m` CPU limit and measured `8/64` CFS-throttled periods (`12.5%`), which exceeded the 10% stability target. The final `1` CPU limit / `128Mi` memory limit profile completed login, goals, habits, Kanban, finance, notes, attachment upload/download, logout/re-login, and Pod replacement with `2/154` throttled periods (`1.22%`) in its stability window, zero OOM events, zero restarts, continuous readiness, and a maximum cgroup memory reading of `61,812,736` bytes (about `59Mi`). Requests were reduced to `100m` CPU and `12Mi` memory for the application, and `50m / 12Mi` for both MySQL client init containers.

## Why Deploy LifeOS on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes, combining compute, storage, networking, and operations for a private personal and team workspace:

- **One-click deployment**: Create the StatefulSet, KubeBlocks MySQL Cluster, database initialization Job, attachment and database PVCs, Service, TLS Ingress, and App entry from one template on [Sealos](https://sealos.io).
- **Managed MySQL with persistent storage**: Run the validated KubeBlocks MySQL `8.0.30` topology with generated credentials, a `1Gi` database claim, and initialization guarded by a wait container and Job.
- **Private multi-account workspaces**: Seed the initial administrator through required deployment inputs and invite trusted administrators into isolated data workspaces from Settings.
- **Automatic public HTTPS**: Receive a managed TLS hostname, HTTPS redirect, 32 MB body allowance, HTTP/1.1 proxy streaming behavior, and 300-second proxy timeouts without running your own certificate and ingress stack.
- **Pay-as-you-go sizing**: Start from the measured `100m / 12Mi` request footprint and validated `1 / 128Mi` limit, inspect actual usage, and adjust resources as records, accounts, and attachments grow.
- **Canvas, AI dialog, and resource cards**: Review Pods, PVCs, Jobs, logs, events, and resource pressure in Canvas, and adjust CPU, memory, or storage interactively from resource cards.
- **Open-source foundation**: Deploy the MIT-licensed LifeOS `v2.0.0` image with a stable custom domain and keep the database, attachments, and encryption key under your backup policy.

## Deployment Guide

1. Open the [LifeOS template](https://sealos.io/products/app-store/lifeos) and click **Deploy Now**.
2. Enter `admin_username` using 1–190 characters with no whitespace, and enter `admin_password` using 12–72 bytes. Confirm the generated application name and public host, then submit the deployment.
3. A typical deployment completes in 2-3 minutes after the images are available. Open Canvas and inspect the LifeOS StatefulSet, `<app_name>-mysql` KubeBlocks Cluster, `<app_name>-mysql-init` Job, `<app_name>` Service, Ingress, App entry, and both PVCs.
4. Wait for the LifeOS Pod to report `1/1 Running` with zero restarts, the KubeBlocks Cluster to report `Running`, the MySQL Pod to report `5/5 Running`, and the `mysql-init` Job to report `1/1` complete. Confirm `vn-datavn-attachments-<app_name>-0` and `data-<app_name>-mysql-mysql-0` are `Bound`.
5. Open the generated HTTPS address or click the `LifeOS` App card. Sign in at `/login.php` with the `admin_username` and `admin_password` supplied in step 2.
6. Confirm the **Overview** dashboard loads with all workspace links, weather card, productivity score, and personal growth dimensions. Open **Goals**, create a SMART goal with a measure, checklist task, category, priority, and deadline; create a habit or card, a sticky note, and a finance entry to verify each workspace.
7. Open **Kanban**, create a board card, attach a small file, and download it again from the card. Compare the source and downloaded SHA-256 values. Open **Notes** to create or edit a sticky note, and use **Notepad** for Markdown or HTML documents.
8. Sign out from **Settings → My account**, sign in again at `/login.php`, and confirm the account, goals, notes, card, finance data, and attachment remain available.
9. Delete the LifeOS Pod from Canvas or with `kubectl delete pod <app_name>-0`; wait for the StatefulSet to recreate it as Ready. Sign in again and confirm the same records and attachment remain. Sessions are ephemeral and require a fresh sign-in after Pod replacement.
10. Confirm the Pod logs contain no recurring PHP errors, SQL failures, OOM events, or restart loops. Review **Settings → Preferences** for language, appearance, currency, timezone, calendar, and optional browser notifications, and manage additional administrators under **Settings → Accounts**.
11. Before production use, remove test records, configure backups for both PVCs and `LIFEOS_SECRET_KEY`, and add custom `LIFEOS_API_TOKEN` and model or mailbox credentials only if the optional API, MCP, email, or AI workflows are required.

## Login and First-Boot Setup

The public entry point is `https://<app_host>.<Sealos domain>/`. LifeOS does not ship a fixed demo account or a hardcoded default password. The template creates the first administrator from the required deployment inputs and then keeps that account in MySQL.

1. Open `https://<app_host>.<Sealos domain>/login.php`.
2. Enter the `admin_username` and `admin_password` submitted with the template. The username allows 1–190 characters without whitespace; passwords are stored as bcrypt hashes and must be 12–72 bytes during setup and later changes.
3. The initial account is administrator `id=1` with role `admin` and its own private workspace. Later sign-ins use the same `/login.php` form with the username and password stored in `app_users`.
4. Manage your own username or password under **Settings → My account** after confirming the current password. Manage other administrators under **Settings → Accounts**; all changes require the acting administrator's current password.
5. The template contains no public registration page and no built-in email password-recovery flow. If an administrator forgets a password, another trusted administrator can reset it after authentication, or an operator can restore `app_users` and the full database from a verified backup. Restore `LIFEOS_SECRET_KEY` and attachments alongside the database.
6. Five failed sign-ins from one client IP within 15 minutes return HTTP `429`. Wait for the 15-minute window to expire, verify the stored username/password, and keep `LIFEOS_TRUST_PROXY=true` so Sealos forwards the real client address.
7. Browser sessions are kept in container-local session storage. Deleting or replacing the Pod invalidates the current browser session and requires a fresh sign-in; the password hash, workspaces, records, and attachments remain in MySQL and the attachment PVC.

## Using LifeOS

### Overview and workspaces

After sign-in, the left navigation opens **Overview**, **Growth**, **Goals**, **Habittify**, **Focus**, **Finance**, **Todo**, **Kanban**, **Calendar**, **Notepad**, **Notes**, and **Settings**. Overview combines the daily productivity score, focus minutes, habit completion, active goals, Kanban load, spend watch, weather, growth dimensions, trends, and account settings into one operational dashboard.

### Goals, habits, tasks, and Kanban

Create SMART goals in **Goals** through the five-step Specific, Measurable, Achievable, Relevant, and Time-bound dialog. A goal can contain success measures, a deadline, category, priority, rationale, and one or more checklist tasks. Mark checklist tasks complete in the goal detail view or move a Kanban card into a goal; its checklist becomes the goal's tasks. In **Habittify**, define daily habits, categories, colors, and icons, then mark completions by date and track streaks and recent completion rates. **Todo** provides lists, subtasks, due dates, priorities, Today/Upcoming/Completed views, search, undo, and recurring or one-time tasks.

In **Kanban**, use the default board or create additional boards. Cards support lists, labels, priorities, due dates, checklists, comments, custom fields, cross-project moves, and attachments. Opening a card and choosing **Attachment** uploads a file into `/data/attachments`; the card shows the filename, size, and download link. The validated upload used `logo.svg` and verified a matching SHA-256 after download.

### Finance, Focus, and Calendar

**Finance** stores expenses, income, budgets, debts, receivables, and recurring or one-time commitments in the account's selected display currency. Currency changes update labels without converting stored amounts. **Focus** runs Pomodoro-style timed sessions with short and long breaks, a focus soundtrack, session history, and landscape themes. **Calendar** combines Kanban card deadlines and financial obligations in Month or Schedule views, while account preferences control timezone, Gregorian or Jalali calendar presentation, and due-date browser notifications.

### Notes, Notepad, Growth, and reviews

**Notes** is an infinite sticky-note canvas with colors, fonts, connections, zoom, pan, fit-to-view, and Markdown editing. **Notepad** stores long-form Markdown or HTML documents with previews, `.md`/`.html` export, full-screen mode, and revision history. **Growth** organizes six life dimensions and connects them to goals, habits, tasks, and weekly, monthly, or quarterly reviews. The application's optional **Email** settings connect an IMAP mailbox per account for read-only inbox summaries; the template does not preconfigure mailbox credentials.

### API, MCP, and health checks

The browser uses authenticated PHP endpoints and session cookies. A separate operator API under `/api/v1/*` requires a bearer token stored in `LIFEOS_API_TOKEN` or `api_token`; tokens shorter than 32 characters and unset values fail closed. The stdio MCP server is not deployed as a Pod. Run it on an operator workstation with `LIFEOS_BASE_URL=https://<app_host>.<Sealos domain>` and `LIFEOS_API_TOKEN=<at-least-32-characters>` in a customized deployment.

The application exposes `/login.php` for browser access and `/attachments.php` for authenticated attachment downloads. Unauthenticated browser requests redirect to `/login.php?redirect=<encoded-path>`, while JSON/API requests receive HTTP `401` with `{"error":"Authentication required."}`. Unknown or malformed attachment IDs return HTTP `404`, invalid upload methods return HTTP `405`, and CSRF-protected writes require the current session token.

## Storage and Persistence

LifeOS stores users, password hashes, login throttle keys, document state, habits, habit logs, categories, Notepad revisions, mail tables, and attachment metadata in the KubeBlocks MySQL `lifeos` database on a `1Gi` ReadWriteOnce volume. Uploaded Kanban attachment bytes live separately in `/data/attachments` on the StatefulSet's `1Gi` ReadWriteOnce claim. Both volumes use `openebs-backup`.

The `mysql-init` Job is safe to rerun when the database already exists: it uses `CREATE DATABASE IF NOT EXISTS` and verifies the schema name. The application runs idempotent migrations up to schema version `5` on the first database connection and stores a schema migration row after each version. State documents use per-account keys and revision checks to avoid silent overwrites from stale browser tabs.

Back up the MySQL database, `/data/attachments`, and the generated `LIFEOS_SECRET_KEY` as one recovery set. A database-only restore can lose file bytes; an attachment-only restore can orphan metadata; a missing or changed secret key prevents decryption of stored mailbox passwords and AI provider keys. Do not delete either PVC while data is still needed. When resizing, back up first, confirm the StorageClass supports volume expansion, or stop writes and migrate to a larger volume.

## Scaling

The template fixes the LifeOS StatefulSet and the KubeBlocks MySQL Cluster at one replica. The LifeOS StatefulSet sets `replicas: 1`, Launchpad minimum and maximum replicas to `1`, and matching `serviceName`; this matches the validated topology because SQLite-free MySQL state, container-local sessions, and a single ReadWriteOnce attachment volume would need coordinated shared storage for multi-replica operation. Do not change `replicas` to a higher value without redesigning session storage, shared attachment storage, and database failover.

Scale vertically in Canvas or with `kubectl set resources`. The verified starting profile is LifeOS requests `100m` CPU / `12Mi` memory with limits `1` CPU / `128Mi` memory, `wait-for-mysql` and `mysql-init` at `50m / 12Mi` requests and `500m / 128Mi` limits, and KubeBlocks MySQL at `50m / 51Mi` requests and `500m / 512Mi` limits. Change one resource ladder step at a time, then re-run login, goal, habit, Kanban, note, finance, attachment, and Pod-replacement checks while watching throttling, memory working set, OOM events, restart counts, and logs. Raise MySQL memory and CPU alongside the application when concurrent users, mail summaries, or history grow.

Storage starts at `1Gi` for MySQL and `1Gi` for attachments. Clean old attachments or archive records when appropriate; if the StorageClass supports expansion, grow each PVC separately and verify `Bound` capacity. For additional independent workspaces or capacity, deploy another instance with unique `app_name` and `app_host` values and its own volumes and secret key. The template does not include a HorizontalPodAutoscaler.

## Troubleshooting

### Pod remains in `Init:0/1` or the MySQL Cluster is not Ready

`wait-for-mysql` waits for the `lifeos` database, while `mysql-init` creates it after MySQL responds. Inspect the Cluster, Job, PVC, and init-container logs first.

```bash
kubectl -n <namespace> get cluster,pod,pvc,job,secret | grep <app_name>
kubectl -n <namespace> logs <app_name>-0 -c wait-for-mysql --tail=100
kubectl -n <namespace> logs job/<app_name>-mysql-init --tail=100
```

Confirm `<app_name>-mysql` reports `Running`, its MySQL Pod reports `5/5 Running`, the `mysql-init` Job reports `1/1`, and `data-<app_name>-mysql-mysql-0` is `Bound`. Check that `<app_name>-mysql-conn-credential` exists and contains host, port, username, and password keys. If the PVC or database volume is unhealthy, restore a verified backup rather than deleting the claim.

### Login form returns HTTP `429` or all users appear locked out

LifeOS allows five failed attempts per client IP in a 15-minute window. A `429` response includes `Retry-After`; wait for the window to expire and verify the account password. Confirm `LIFEOS_TRUST_PROXY=true` so the application reads the last `X-Forwarded-For` entry added by the Sealos Ingress. If the proxy header is missing, all visitors may appear to share one IP and throttle together.

```bash
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200 | grep -i -E 'auth|login|throttle|429|error'
```

The bootstrap inputs only initialize the first account. Editing `admin_username` or `admin_password` after the database exists does not change the account. Use **Settings → My account** while signed in, have another administrator reset it under **Settings → Accounts**, or restore `app_users` from a database backup.

### Page reports database setup or connection failure

This usually means the LifeOS Pod started before MySQL credentials or tables were ready, or the generated connection Secret changed. Check the `mysql-init` Job completion, Cluster status, Secret keys, and Pod startup logs.

```bash
kubectl -n <namespace> get cluster <app_name>-mysql -o yaml
kubectl -n <namespace> get secret <app_name>-mysql-conn-credential
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200
```

Do not edit the database Secret manually while KubeBlocks owns it. Confirm the `<app_name>-mysql` Cluster is `Running`, the database `lifeos` exists, and the `wait-for-mysql` init container exited successfully. Deleting the MySQL PVC destroys all account and application data.

### Attachment uploads fail, return 302, or disappear after restart

Attachment routes require authentication. An unauthenticated browser download or upload returns HTTP `302` to `/login.php?redirect=...`, so refresh the sign-in session first. Confirm the attachment PVC is `Bound` and mounted at `/data/attachments`, the Pod uses UID/GID `33` with `fsGroup: 33`, and the file size stays within the application's upload limit and Ingress `32m` proxy allowance.

```bash
kubectl -n <namespace> get pvc | grep <app_name>
kubectl -n <namespace> exec <app_name>-0 -- sh -lc 'ls -ld /data/attachments && find /data/attachments -maxdepth 1 -type f | head'
kubectl -n <namespace> logs <app_name>-0 -c <app_name> --tail=200 | grep -i -E 'attachment|upload|error'
```

If the attachment uploaded before a Pod replacement is missing, verify the StatefulSet retains its `volumeClaimTemplates` claim and that you did not recreate the StatefulSet with a different `app_name`. Preserve the attachment PVC and MySQL together for a consistent restore.

### Pod replacement signs everyone out

PHP sessions are stored in the container filesystem rather than a shared session store. A Pod replacement or image restart invalidates browser sessions by design, but repository data remains in MySQL and `/data/attachments`. Sign in again with the account password; if users still cannot sign in, check the MySQL Cluster, `app_users`, and `LIFEOS_SECRET_KEY` stability.

### API or MCP requests return 401

The template does not set `LIFEOS_API_TOKEN`, so `/api/v1/*` and the optional MCP server return HTTP `401` with a `WWW-Authenticate: Bearer` challenge. Add a random token of at least 32 characters through a customized deployment or `config.php`, keep `LIFEOS_API_ALLOW_SECRET_NOTES=false` unless secret notes are intentionally exposed, and supply the same token to the MCP client. For browser authentication, use a valid `edi_life_os` session cookie and the current `X-CSRF-Token` value for writes.

### Getting help

- [LifeOS deployment guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/deployment.md)
- [LifeOS troubleshooting guide](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/troubleshooting.md)
- [LifeOS API reference](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/docs/api.md)
- [LifeOS GitHub issues](https://github.com/edrisranjbar/lifeos/issues)
- [LifeOS GitHub discussions](https://github.com/edrisranjbar/lifeos/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

LifeOS is released under the [MIT License](https://github.com/edrisranjbar/lifeos/blob/v2.0.0/LICENSE), copyright Edris Ranjbar. The upstream repository and GitHub metadata declare `MIT`. This Sealos template follows the license of the `labring-actions/templates` repository.
