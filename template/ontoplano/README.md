# Deploy and Host Ontoplano on Sealos

Ontoplano is an open-source personal planning application that keeps calendars, tasks, notebooks, habits, health records, money, inventories, and reviews in one private workspace. This Sealos template runs one Ontoplano 0.186.15 StatefulSet replica with an embedded SQLite database on a 1Gi persistent volume, generated HTTPS hostname, and first-account ownership.

![Ontoplano website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ontoplano/website-screenshot.webp)

## About Hosting Ontoplano

The template creates one StatefulSet, one Service, one TLS Ingress, one Sealos App entry, and one persistent volume claim. Ontoplano listens on port `1493` and serves its web interface, authentication flow, health endpoint, and internal reminder jobs from the same container. The official image includes Node.js, the built Svelte application, SQLite support, and a small companion loop that runs reminders every minute and the weekly review mail every hour.

All durable application data lives under `/data`: the SQLite database at `/data/ontoplano.db`, migration snapshots beside it, and operator settings under `/data/config`. Startup applies database migrations automatically and takes a snapshot before an upgrade changes the schema. A replacement Pod with the same application identity reuses the claim and retains accounts and application data.

The deployment has no preseeded administrator. On a fresh database, the first account created at `/login?register` becomes the instance owner; registration then closes until the owner changes the registration mode in **Settings → Instance**. A generated `BETTER_AUTH_SECRET` signs sessions, and the public HTTPS hostname is supplied to the application as `ORIGIN` so forms pass its origin check.

## Common Use Cases

- **Personal planning**: Combine a weekly calendar, one-off and repeating blocks, undated tasks, goals, reminders, and a weekly review in one account.
- **Project and life notebooks**: Keep notes, tasks, shopping lists, bills, and goals for a trip, renovation, course, or other subject in a shared notebook.
- **Household operations**: Track inventories, shopping, recipes, habits, workouts, ledgers, and bills for a small household.
- **Private data ownership**: Self-host the account, SQLite database, and images on Kubernetes storage under your own control.
- **Computer-assisted organization**: Connect an assistant through Ontoplano's optional scoped MCP keys when a controlled automation workflow is needed.

## Dependencies for Ontoplano Hosting

- A Sealos workspace able to schedule one replica with a `500m` CPU limit, a `256Mi` memory limit, and one `1Gi` persistent claim.
- A StorageClass named `openebs-backup`, which the template uses for the ReadWriteOnce data volume.
- A public HTTPS hostname for browser access and secure session cookies. Sealos generates the Ingress hostname and certificate.
- A modern desktop or mobile browser. Ontoplano can also be installed from its official Android package, while this Sealos template hosts the web service.
- Outbound network access for optional integrations such as mail delivery, a calendar feed, webhooks, or an external AI client. Core account, task, calendar, and notebook functions use local storage.
- The official image includes SQLite and the background job loop. The template requires no external database, Redis cache, message broker, object-storage bucket, or sidecar.

### Deployment Dependencies

- [Ontoplano official website](https://ontoplano.com) - Product overview, hosted instance, demo, and links to documentation.
- [Ontoplano documentation](https://docs.ontoplano.com) - User guides, configuration reference, backup guidance, and integrations.
- [Ontoplano GitHub repository](https://github.com/ontoplano/ontoplano) - Source code, releases, issues, and roadmap.
- [Ontoplano Docker guide](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/DOCKER.md) - Single-container topology, required origin and secret settings, upgrades, jobs, and backups.
- [Ontoplano Dockerfile](https://github.com/ontoplano/ontoplano/blob/v0.186.15/Dockerfile) - Official image build, runtime user, default paths, port, and health check.
- [Ontoplano Compose example](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docker-compose.yml) - Official single-service deployment, volume, environment, and health check.
- [Ontoplano configuration reference](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/reference/configuration.md) - Operator settings, environment variables, and per-account preferences.
- [Ontoplano GitHub issues](https://github.com/ontoplano/ontoplano/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/ontoplano`)**: Defines the localized title, official website and repository, English and Chinese descriptions, README links, icon, screenshot, generated `app_name`, generated `app_host`, and generated `better_auth_secret`.
- **Ontoplano StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1`, a stable `serviceName`, and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting, runs as UID/GID `1000`, applies `RuntimeDefault` seccomp, prevents privilege escalation, and drops all Linux capabilities.
- **Ontoplano container (`${{ defaults.app_name }}`)**: Runs the pinned Ontoplano 0.186.15 image, listens on named port `http` at `1493/tcp`, and serves the web application, authentication endpoints, `/healthz`, and the internal reminder scheduler.
- **Persistent data volume (`vn-data`)**: A 1Gi ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and mounted at `/data`. It stores the SQLite database, WAL files, migration snapshots, and instance configuration.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as `http` and forwards traffic to container port `1493/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes the generated hostname with managed TLS, HTTP-to-HTTPS redirect, a `32m` proxy body size, 64k request and proxy buffers, 300-second read and send timeouts, and 30-day caching for common script, style, and image assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS URL from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered template contains one StatefulSet, one data claim, one Service, one Ingress, and one App entry. It creates no init container, Job, sidecar, external database, Redis instance, object bucket, or application ConfigMap.

**Configuration:**

- **Image and port**: `ontoplano/ontoplano:0.186.15@sha256:bfd9f21fe855d8e6038175c270b9c2550d35dc6666c0b802fdcbe9da57234992`, version `0.186.15`, with `imagePullPolicy: IfNotPresent`. The server listens on `1493/tcp`.
- **Runtime**: `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=1493`, `ONTOPLANO_CONFIG_DIR=/data/config`, `ONTOPLANO_SELF_HOST=true`, and `TZ=Asia/Shanghai`.
- **Public origin**: `ORIGIN` is generated from the Ingress hostname as `https://<app-host>.<Sealos domain>`. Ontoplano compares browser form submissions with this value as part of its CSRF defense, so changing the public hostname requires updating the value.
- **Session secret**: `BETTER_AUTH_SECRET` contains a random 32-byte Base64 value generated by the template. It signs sessions. Replacing it invalidates existing sign-ins; losing it prevents existing session cookies from being trusted.
- **Upload limit**: `BODY_SIZE_LIMIT=12M` matches the upstream Docker deployment and allows image and bulk-import bodies within the application's configured media ceiling. The Ingress permits bodies up to `32m`, leaving room for request overhead.
- **Persistence layout**: SQLite stores application state at `/data/ontoplano.db` in WAL mode. Upgrade snapshots remain under `/data`, and operator configuration is stored under `/data/config`.
- **Database lifecycle**: SQLite is embedded and migrations run automatically during container startup. The entrypoint snapshots the database before applying a schema migration; no separate database service or manual migration command is required.
- **First-account ownership**: The template contains no fixed administrator credentials. The first completed registration on an empty database owns the instance. Further self-registration remains closed unless the owner changes the mode in **Settings → Instance**.
- **Companion jobs**: The container starts a loop that calls its reminder endpoint every minute and its weekly-review endpoint every hour. It uses an internal random health token when no operator token is supplied and needs no CronJob or systemd service.
- **Health probes**: Startup calls `GET /healthz` every 5 seconds with a 3-second timeout and failure threshold `60`. Readiness calls it every 10 seconds with threshold `6`; liveness calls it every 30 seconds with threshold `3`. The endpoint verifies SQLite access and returns HTTP 503 when the database is unavailable.
- **Runtime identity and security**: The Pod runs as non-root UID/GID `1000`, uses `fsGroup: 1000` with `OnRootMismatch`, applies `RuntimeDefault` seccomp, prevents privilege escalation, drops all capabilities, and disables automounted ServiceAccount tokens.
- **Proxy serving**: The container speaks plain HTTP behind the TLS Ingress. The generated public origin reaches the application as HTTPS, and 300-second proxy timeouts accommodate normal browser and import requests.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ontoplano application | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-17 exercised first-account registration, the seven-step welcome flow, task-block creation, notebook creation with a description, Pod replacement, account and data persistence, health checks, and Pod logs. The `500m / 256Mi` baseline recorded a `0.1227`-core CPU peak, a `152.7MiB` memory peak, `1.37%` throttled CFS periods, zero restarts, and zero OOM kills. A `200m` CPU limit caused approximately 10-second registration latency and probe timeouts, while a `128Mi` memory limit produced one `OOMKilled` container after registration. The retained limits therefore remain `500m / 256Mi`. With requests lowered to `50m / 25Mi`, a 60-second sample of a fresh instance recorded a `0.1334`-core CPU peak, `72.9MiB` peak memory, `0.73%` throttled CFS periods, continuous readiness, zero restarts, and zero OOM kills.

## Why Deploy Ontoplano on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, storage, HTTPS, and operations layer for a self-hosted Ontoplano instance:

- **One-click deployment**: Create the StatefulSet, persistent claim, Service, TLS Ingress, and App entry from one template.
- **Managed public HTTPS**: Use a generated certificate and hostname for browser sessions and secure form submissions.
- **Persistent application storage**: Keep SQLite, upgrade snapshots, and configuration on a Kubernetes claim that survives Pod replacement.
- **Kubernetes operations**: Inspect Pod state, logs, events, resource use, rollout status, and PVCs from Canvas.
- **Pay-as-you-go resources**: Start with the validated `500m / 256Mi` limit profile and raise CPU or memory when media, imports, or concurrent account activity grows.
- **Canvas and AI dialog**: Follow deployment health and receive operational guidance in the same Sealos workspace.

## Deployment Guide

1. Open the [Ontoplano template](https://sealos.io/products/app-store/ontoplano) and click **Deploy Now**.
2. Keep the generated application name, public host, and session secret, then submit the deployment. The template configures the persistent volume, Service, TLS Ingress, and App entry automatically.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas to follow the StatefulSet, Pod, PVC, Service, Ingress, and App entry.
4. Wait for the Ontoplano Pod to report `1/1 Running` with zero restarts and for the `1Gi` claim to report `Bound`.
5. Open the App card or the generated HTTPS URL. A fresh instance presents the sign-up flow for the first account.
6. Enter a display name, email address, and password. The first completed account becomes the instance owner.
7. Complete or skip the seven-step welcome guide, then create a task block and a notebook to confirm that the account can read and write application data.
8. Open `/healthz` and confirm that the response contains `"ok":true` and `"database":"ok"`. Review the Pod log for continuing errors.
9. Replace the Pod once and sign back in to confirm that the account and test records survive. Review the PVC before deleting an unused deployment; StatefulSet claims can remain after removing the App or Instance.

## Login and Initial Setup

The entry is `https://<app-host>.<Sealos domain>/`. A fresh database has no accounts, so the sign-in page opens in registration mode and the direct registration path is `/login?register`. The template contains no preseeded administrator account, default email address, or fixed password.

1. Open `/login?register`.
2. Enter a display name, email address, and password, then submit the form.
3. Ontoplano creates the first account as the instance owner. Because this is the first account, it can enter the application without an invitation.
4. The account enters the seven-step `/welcome` guide. Complete the questions or select **Skip — I'll set this up later** to enter the calendar.
5. Create a dated task or repeating block and a notebook, then review the activity entry. Sign out and back in once to verify the chosen credentials.

The owner controls registration at **Settings → Instance**. The initial account owns the instance, and new self-service registration remains closed until that setting changes. Invitations and additional accounts are managed from the application after the owner configures them.

Sign-in uses the registered email address and password. With no SMTP configuration, password-reset links are written to the Pod log instead of sent by email. Choose the password-reset action on the sign-in page, then inspect the current Pod log for the generated link. The link inherits the public origin, so an incorrect `ORIGIN` also breaks recovery links.

Keep the generated `BETTER_AUTH_SECRET` stable. Changing it signs every account out. After a Pod replacement, verify that the StatefulSet still mounts its original `/data` claim before diagnosing a missing account.

## Using Ontoplano

### Planning and daily work

The calendar is the main starting point. Create a dated task block or repeating block, assign its details, and confirm that it appears in the selected day and in the activity record. Tasks can remain undated until assigned to a day, and goals can derive progress from linked tasks.

The validated workflow created a task block named `Sealos smoke task`, confirmed its appearance in the calendar and **Activities**, then created a notebook named `Sealos QA Notebook` with a description. Both records survived replacing the Pod and signing in again.

### Notebooks and personal records

Open **Notebooks** to create a subject-specific notebook for notes, tasks, shopping items, bills, or goals. Folders, cards, tags, diary entries, people, and notebook-specific context use the same account and SQLite database. Images and imported material count toward the account's configured media quota and the available `/data` capacity.

Habits, workouts, inventories, recipes, ledgers, budgets, and statement imports are available from their respective application areas. Their records use the same persistent database, so a volume backup protects them together.

### Health and operational checks

`GET /healthz` requires no session and verifies that SQLite can be queried. A healthy response returns HTTP 200 with `"ok":true` and `"database":"ok"`. If the database is unavailable, the endpoint returns HTTP 503 so Kubernetes readiness can remove the Pod from service. Resource details and build metadata remain hidden unless the caller supplies the internal health token.

The startup log reports database migrations, snapshot activity, service listening state, and job activity. The container's companion loop calls the reminder job every minute and the weekly-review job every hour; these calls are quiet when no work is due. Inspect current and previous container logs after an upgrade or unexpected restart.

## Data Persistence and Backup

The StatefulSet mounts the 1Gi `vn-data` claim at `/data`. The main database is `/data/ontoplano.db`, with SQLite WAL and shared-memory files alongside it. Migration snapshots and `/data/config` also live on the same claim.

Stop the container or use SQLite's online backup API for a consistent backup. Copying only `ontoplano.db` while the container is running can omit transactions still present in the WAL. Ontoplano's Docker guide includes an online backup command and explains Litestream replication for continuous recovery.

A replacement Pod with the same application identity reuses the claim and retains accounts, notebook and calendar data, settings, and migration snapshots. A new application name creates a new claim and an empty database. Deleting an Instance or App can leave a StatefulSet PVC behind, so review and remove unused claims in Canvas when the deployment is intentionally retired.

## Scaling

This template fixes the StatefulSet to one replica through `spec.replicas` and the Launchpad minimum and maximum replica annotations. Ontoplano uses an embedded SQLite database and a ReadWriteOnce `/data` claim, so one active writer is the supported topology for this template.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses requests of `50m` CPU and `25Mi` memory and limits of `500m` CPU and `256Mi` memory. Modify one resource step at a time, create a fresh rollout, and repeat first-account or owner login, task creation, notebook creation, `/healthz`, OOM checks, CFS throttling inspection, and a 60-second stability sample. Keep the `256Mi` memory limit: the tested `128Mi` profile was OOMKilled after registration. Keep at least `500m` CPU for responsive first-account setup; `200m` produced a roughly 10-second registration and probe timeouts.

The `/data` claim starts at `1Gi`. Monitor PVC usage in Canvas and expand it through the StorageClass before the database, images, snapshots, and configuration consume the available capacity. Keep the complete `/data` directory together when moving to a larger volume.

For horizontal web replicas or higher availability, design a topology around shared database access and shared session state. That requires an external architecture beyond this single-replica SQLite template.

## Troubleshooting

### Every form is rejected after changing the hostname

Ontoplano compares form submissions with `ORIGIN`. A hostname or scheme mismatch causes normal-looking form submissions to fail without a useful application error. Confirm that `ORIGIN` equals the exact public browser address, including `https://` and without a trailing slash. Update the generated `app_host` or patch the StatefulSet environment after changing the route, then restart the Pod.

### Sessions disappear or reset links do not arrive

Changing `BETTER_AUTH_SECRET` invalidates existing sessions. Keep the generated value stable for the life of the account data. When no SMTP service is configured, Ontoplano writes password-reset and confirmation links to the Pod log instead of sending mail. Generate a reset from the sign-in page, read the current Pod log, and open the link on the generated HTTPS hostname. A wrong `ORIGIN` can make the link point to the wrong scheme or host.

### Registration is slow, the Pod is throttled, or the container restarts

Inspect live usage and termination reasons, then raise the CPU or memory limit one step at a time:

```bash
kubectl top pod -n <namespace> <ontoplano-pod>
kubectl exec -n <namespace> <ontoplano-pod> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <ontoplano-pod> -- cat /sys/fs/cgroup/memory.events
kubectl describe pod -n <namespace> <ontoplano-pod>
```

The validated limits are `500m` CPU and `256Mi` memory. During Sealos testing, `200m` caused registration latency and readiness timeouts, and `128Mi` caused one OOM kill after registration. Repeat registration, task creation, notebook creation, `/healthz`, and a 60-second stability sample after each rollout.

### `/healthz` returns HTTP 503

The health endpoint queries SQLite and returns HTTP 503 when database access fails. Confirm the Pod is running, the `vn-data` claim is `Bound`, `/data` is writable by UID/GID `1000`, and disk space remains available:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <ontoplano-pod> --previous --tail=300
```

Do not delete the claim to resolve a transient error. Preserve `/data/ontoplano.db` and its WAL files before attempting recovery or restoring a snapshot.

### The account or records disappear after recreation

A new application name creates a new ReadWriteOnce claim and a fresh database. Check that the StatefulSet still uses the claim created for the original deployment:

```bash
kubectl get statefulset,pod,pvc -n <namespace> | grep <app-name>
```

Restore the complete database and configuration into a claim with the original application identity. A database copied from a running container without a checkpoint or online backup can also be incomplete because recent writes remain in the WAL.

### Getting Help

- [Ontoplano Docker and operations guide](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/DOCKER.md)
- [Ontoplano backup guide](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/BACKUP.md)
- [Ontoplano configuration reference](https://github.com/ontoplano/ontoplano/blob/v0.186.15/docs/reference/configuration.md)
- [Ontoplano GitHub issues](https://github.com/ontoplano/ontoplano/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Ontoplano is licensed under the [GNU Affero General Public License v3.0](https://github.com/ontoplano/ontoplano/blob/v0.186.15/LICENSE). This Sealos template is distributed under the templates repository license.
