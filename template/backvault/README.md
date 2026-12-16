# Deploy and Host Backvault on Sealos

Backvault is an open-source, self-hosted backup manager delivered as one Go binary with an embedded React admin panel. This Sealos template runs Backvault `0.3.0` as a single StatefulSet replica with SQLite, one 1Gi persistent claim, and generated HTTPS access.

![Backvault website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/backvault/website-screenshot.webp)

## About Hosting Backvault

The template creates one Backvault StatefulSet, one 1Gi ReadWriteOnce claim mounted at `/data`, a ClusterIP Service, a TLS Ingress, and a Sealos App entry. Backvault serves the dashboard, REST API, live run logs, Prometheus metrics, scheduled jobs, backup drivers, verification, retention, and restore workflows from the same process. SQLite stores accounts, jobs, destinations, sources, run history, and artifact metadata inside the volume; `/data/work` is the spool directory for backups in progress.

Authentication uses email and password with secure session cookies. A fresh deployment has no preseeded account or fixed password: the first visitor to `/setup` creates the first administrator, and later setup attempts are refused. The template generates `BACKVAULT_BASE_URL`, a random `BACKVAULT_METRICS_TOKEN`, and a random application hostname. Backvault generates `/data/master.key` on first start and uses it to encrypt stored credentials, SSH keys, webhook URLs, and job encryption passphrases.

Backvault can back up PostgreSQL, MySQL and MariaDB, MongoDB, Redis, SQLite, files, commands over SSH, and push jobs that receive artifacts from remote scripts. Destinations include local directories, S3-compatible buckets, SFTP, and WebDAV. The container image includes the database and archive command-line tools needed by the supported source drivers. Docker-volume backup requires access to a Docker socket, which this Sealos template does not mount; local files, local databases reachable over the network, push jobs, and ordinary S3, SFTP, or WebDAV destinations remain available.

## Common Use Cases

- **Scheduled application backups**: Keep database dumps and directory archives on a predictable schedule with retention, verification, and run history in one panel.
- **Private backup control plane**: Store backup metadata, connection credentials, and the encryption master key in a self-hosted deployment backed by a persistent volume.
- **Multi-destination disaster recovery**: Write the same artifact to a local directory and to S3-compatible, SFTP, WebDAV, or other supported storage.
- **Restore rehearsal and recovery**: Verify artifact presence and checksums, restore to a chosen host path, and confirm the restored files from the panel or container shell.
- **Remote script ingestion**: Use push jobs and ingest tokens when a source host can only run a shell script and upload a finished archive.

## Dependencies for Backvault Hosting

- A Sealos workspace able to schedule one Backvault replica at `500m / 256Mi`.
- One `1Gi` ReadWriteOnce claim on the `openebs-backup` StorageClass for `/data`.
- A public HTTPS hostname for secure login cookies, the admin panel, and remote access. Sealos supplies the Ingress hostname and wildcard certificate.
- A modern browser for setup, job creation, and restore operations.
- Outbound network access to configured S3-compatible, SFTP, WebDAV, or remote backup endpoints. Local destinations and in-container files require no outbound connection.
- Optional database clients or SSH targets reachable from the Backvault Pod; the image already includes `pg_dump`, `mysqldump`, `mongodump`, `redis-cli`, `sqlite3`, `ssh`, `age`, `zstd`, `gzip`, and `tar`.

### Deployment Dependencies

- [Backvault GitHub repository](https://github.com/arthurr0/backvault) - Source code, releases, issues, and release notes.
- [Backvault README](https://github.com/arthurr0/backvault/blob/v0.3.0/README.md) - Feature overview, quick start, and supported workflows.
- [Backvault installation guide](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/install.md) - Docker, Compose, binary, systemd, reverse-proxy, and upgrade guidance.
- [Backvault configuration reference](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/configuration.md) - Environment variables, paths, master key, admin bootstrap, and metrics token behavior.
- [Backvault Docker Compose example](https://github.com/arthurr0/backvault/blob/v0.3.0/deploy/docker-compose.yml) - Official container deployment example.
- [Backvault push-ingest guide](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/push-and-ingest.md) - Remote upload flow, tokens, and headers.
- [Backvault GitHub issues](https://github.com/arthurr0/backvault/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/backvault`)**: Defines the title, official repository, localized descriptions, README links, icon, screenshot, generated `app_name`, generated `app_host`, and generated `metrics_token`.
- **Backvault StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica of `ghcr.io/arthurr0/backvault:0.3.0`, with a startup probe, readiness probe, liveness probe, one container, and a fixed single-replica topology.
- **Backvault container (`${{ defaults.app_name }}`)**: Runs as non-root UID/GID `1000`, listens on `8080/tcp`, and serves the embedded admin panel, API, Scheduled jobs, backup drivers, verification, restore, and metrics.
- **Persistent claim (`vn-data`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, annotated with `path: /data` and mounted at `/data`; it stores `/data/backvault.db`, `/data/master.key`, `/data/work`, and any local backup destination directory.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service publishes port `80/tcp` and forwards traffic to the Backvault container port named `http`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app-host>.<Sealos domain>` with managed TLS, HTTPS redirect, a `32m` request-body limit, 64k request and proxy buffers, disabled proxy buffering, 300-second read and send timeouts, and 30-day caching for common scripts, styles, and images.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS address from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered resources include one StatefulSet, one Pod, one persistent claim, one Service, one Ingress, one App entry, and provider-created Secret and ConfigMap resources. The template uses SQLite and creates no external database, cache, message queue, or object bucket.

**Configuration:**

- **Image and port**: `ghcr.io/arthurr0/backvault:0.3.0@sha256:bdb91e65fb311462e49a19e566099749ae9fd7aab1c5bc2b65d4c62982aa2432`, version `0.3.0`, with `imagePullPolicy: IfNotPresent`. Backvault listens on `0.0.0.0:8080`.
- **Public origin**: `BACKVAULT_BASE_URL` uses `https://<app-host>.<Sealos domain>` without a trailing slash. Backvault uses it for notification links and to mark session cookies `Secure` when served over HTTPS.
- **Runtime paths**: `BACKVAULT_DATA_DIR=/data`, `BACKVAULT_LISTEN=:8080`, `BACKVAULT_LOG_LEVEL=info`, `BACKVAULT_LOG_FORMAT=json`, and `TZ=Asia/Shanghai`.
- **Persistent layout**: `/data/backvault.db` stores SQLite state (with WAL and SHM sidecars), `/data/master.key` stores the generated AES-256-GCM master key, and `/data/work` is the spool directory for in-flight backups. The persistent claim starts at `1Gi` and uses `ReadWriteOnce`.
- **Master key**: The image generates `master.key` with mode `0600` on first start. Keep a secure backup of this file outside the volume. Without it, stored passwords, SSH keys, webhook URLs, and job passphrases cannot be decrypted, while jobs and run history remain visible.
- **Metrics token**: The template generates a random `BACKVAULT_METRICS_TOKEN`. `/metrics` is at the root path and returns HTTP `401` without the bearer token; with the token it returns Prometheus text. Validate requests with `Authorization: Bearer <token>` or the `?token=<token>` query parameter.
- **Health probes**: Startup and liveness call `GET /healthz`; readiness calls `GET /readyz`. Startup runs every 5 seconds with failure threshold `24`, readiness every 10 seconds with threshold `6`, and liveness every 30 seconds with threshold `3`.
- **Runtime identity**: The Pod uses UID/GID `1000`, `runAsNonRoot: true`, `fsGroup: 1000`, `OnRootMismatch`, `RuntimeDefault` seccomp, no automounted ServiceAccount token, no privilege escalation, and all Linux capabilities dropped.
- **Ingress request handling**: The Ingress accepts request bodies up to `32m` and uses 300-second proxy timeouts. Upstream push ingest itself does not impose an application request-body cap, so uploads larger than `32m` fail at the Sealos Ingress; use a bounded chunking strategy or a direct local/S3 destination for larger artifacts.
- **First-boot behavior**: A fresh database redirects `/` to `/setup`. The first account created there becomes the administrator; `/setup` refuses subsequent attempts. Setting both `BACKVAULT_ADMIN_EMAIL` and `BACKVAULT_ADMIN_PASSWORD` before first start creates an unattended administrator, and setting only one causes startup to fail. No default administrator password is shipped.
- **Docker-volume scope**: The official image contains Docker CLI tooling, while this template omits a Docker socket mount for cluster isolation. Backup drivers that operate inside the Pod or over the network remain available; a Docker socket is required for Docker-volume sources.
- **Initialization behavior**: On first start, Backvault creates `/data/backvault.db`, `/data/master.key`, and `/data/work`; the startup probe allows up to two minutes for initial schema creation before readiness is evaluated.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backvault application | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce |

Live Sealos validation on 2026-12-17 completed first-admin setup, source and destination creation, a `100 B` zstd backup, artifact verification, restore to `/data/final-restore`, Pod replacement with preserved data, logout and login after replacement, `/healthz`, `/readyz`, authenticated `/metrics`, and negative checks for unauthenticated `/metrics` and API access. A `500m / 128Mi` candidate was OOMKilled with exit code `137` during login; the final `50m / 25Mi` requests and `500m / 256Mi` limits completed a 96.4-second, 60-sample stability window with a `0.022`-core CPU peak, `75.1Mi` memory peak, `0/141` throttled CFS periods, zero OOM kills, zero restarts, and continuous readiness.

## Why Deploy Backvault on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It supplies the compute, persistent storage, public HTTPS, and operations layer for a self-hosted Backvault instance:

- **One-click deployment**: Create Backvault, its TLS Ingress, persistent claim, Service, and App entry from one template.
- **Managed Kubernetes foundation**: Let Sealos handle scheduling, health probes, storage claims, rollouts, and pod recovery.
- **Public HTTPS by default**: Use the generated hostname and certificate for secure session cookies and browser access.
- **Persistent storage**: Keep SQLite state, the master key, and local backup destinations on a claim that survives Pod replacement.
- **Pay-as-you-go resources**: Start with the validated `50m / 25Mi` request and `500m / 256Mi` limit profile, then raise CPU, memory, or storage as runs and retention grow.
- **Canvas and AI dialog**: Inspect Pods, logs, events, Claims, and readiness inside the same Sealos workspace.

## Deployment Guide

1. Open the [Backvault template](https://sealos.io/products/app-store/backvault) and click **Deploy Now**.
2. Keep the generated application name, public host, and random metrics token, then submit the deployment. The template creates the StatefulSet, claim, Service, TLS Ingress, and App entry.
3. A typical deployment completes in 2-3 minutes. Follow the StatefulSet, Pod, Service, Ingress, and claim in Canvas.
4. Wait for the Backvault Pod to report `1/1 Running` with zero restarts and the claim to report `Bound`.
5. Open the App card or the generated HTTPS address. A fresh deployment redirects to `/setup`.
6. Create the first administrator with an email address and password; this account receives the administrator role and no further setup account can be created.
7. Add a destination under **Destinations**, test its connection, add a source under **Sources**, and create a job under **Jobs**. Run the job once and confirm a successful run and an artifact under **Artifacts**.
8. Open the artifact's **Restore** action, choose a path such as `/data/final-restore`, enable **Extract the archive**, and confirm the restore run finishes with `Success`.
9. Check `/healthz` and `/readyz` on the public hostname, inspect the Pod log, and keep a secure copy of `/data/master.key` before relying on real credentials.
10. Before retiring a deployment, review the persistent claim and any backup or restore requirements. Removing an app can leave storage claims behind for inspection.

## Login and Initial Setup

The public entry is `https://<app-host>.<Sealos domain>/`, which redirects to `/setup` on a fresh database and to `/login` after the first administrator exists. This template has no preselected administrator email, default username, or fixed password. The credential source is the account created at `/setup`, an optional unattended bootstrap through `BACKVAULT_ADMIN_EMAIL` and `BACKVAULT_ADMIN_PASSWORD`, or an existing SQLite database restored from a previous deployment.

1. Open the public URL and wait for the redirect to `/setup`.
2. Enter the administrator's name, email address, and a strong password, then submit the form. The first account becomes the administrator and `/setup` is closed afterward.
3. On the **Sign in** page, enter the same email and password. The dashboard shows jobs, runs, artifacts, storage usage, and upcoming schedules.
4. Use **Account menu → Sign out** and sign in again to verify the saved credentials and session behavior.
5. To recover a lost password, restore the SQLite volume from backup or use the container's `backvault user password --email <email>` command with an interactive password prompt; no email-delivery service is built into Backvault. Plan administrator recovery before creating production data.

For unattended first boot, set both `BACKVAULT_ADMIN_EMAIL` and `BACKVAULT_ADMIN_PASSWORD` in the StatefulSet environment before the database has any users. Backvault creates the administrator on first start and never exposes `/setup`; keep the password out of persistent configuration after the first successful boot.

## Using Backvault

### Create and run a backup

In **Destinations**, add a destination such as **Local** with a writable path under `/data` (for example `/data/backups`) or an S3-compatible, SFTP, or WebDAV endpoint, then use **Test connection**. In **Sources**, add a files or database source, test it, and open **Jobs → New**. Select the source, one or more destinations, a cron schedule, timezone, compression, and whether verification runs after upload. **Run now** queues a manual run and opens a live run page with stage statuses and logs.

### Verify and restore an artifact

**Artifacts** lists filename, job, destination, status, SHA-256 digest, size, and creation time. Select **Restore** on an artifact, choose **Restore to a path** or **Restore into the source**, enter an absolute target path such as `/data/final-restore`, and enable **Extract the archive** for a tar artifact. The restore run appears under **Runs** with kind `restore`; the artifact itself remains unchanged.

### Health and operational checks

```bash
curl -fsS https://<app-host>.<Sealos domain>/healthz
curl -fsS https://<app-host>.<Sealos domain>/readyz
curl -fsS -H "Authorization: Bearer <metrics-token>" https://<app-host>.<Sealos domain>/metrics | head
```

The metrics token is generated by the template as `defaults.metrics_token` and is available in the StatefulSet environment. `/metrics` is the root Prometheus endpoint; unauthenticated or wrong-token requests return HTTP `401`. When a static file is missing, the embedded single-page app returns the HTML shell so the client-side route can render; unauthenticated API requests return HTTP `401`.

## Data Persistence and Backup

The one `1Gi` ReadWriteOnce claim mounted at `/data` holds durable state. `/data/backvault.db` stores users, jobs, sources, destinations, run history, settings, and artifact metadata. `/data/master.key` stores the generated master key used by AES-256-GCM for stored credentials and passphrases. `/data/work` holds transient spool files for active runs. Local backup destinations also live under `/data` when configured that way.

Back up the SQLite database, `/data/master.key`, and any local destination directory together. Pod replacement with the same application name reuses the claim and preserves accounts, jobs, artifacts, settings, and the master key. A new application name creates new claims and an empty deployment. A lost `/data/master.key` leaves jobs and run history visible but makes stored credentials and encrypted passphrases unreadable; restore the key or re-enter credentials after recovery.

## Scaling

Backvault runs as one replica because it embeds SQLite and a single process owns its background run loop. The template fixes `spec.replicas: 1` and keeps Launchpad minimum and maximum replicas aligned; horizontal scaling requires an external database and a separate shared-work architecture, which this template does not provide.

Scale vertically through the StatefulSet resource card. The validated low-load profile uses requests of `50m` CPU and `25Mi` memory and limits of `500m` CPU and `256Mi` memory. Change one resource tier at a time and repeat login, a real backup, restore, `/healthz`, `/readyz`, OOM checks, CFS throttling inspection, and a 60-second stability sample. Raise memory first for larger artifacts, concurrent runs, or more local history, and raise CPU for sustained compression, encryption, or uploads.

The claim starts at `1Gi`. Monitor SQLite database growth, `/data/work` spool usage, and local destination usage in Canvas, then expand the claim through its StorageClass before the volume fills. A run spools a complete artifact under `/data/work` before upload, so size the claim above the largest expected backup plus local destination and database growth.

## Troubleshooting

### The first visit does not show the setup page

A database with an existing user redirects to `/login`, and `/setup` refuses to create another administrator. Confirm that the volume belongs to the intended deployment and check the StatefulSet logs. If the database is empty, clear the browser path to the public root and confirm `BACKVAULT_BASE_URL` matches the generated HTTPS hostname. If both `BACKVAULT_ADMIN_EMAIL` and `BACKVAULT_ADMIN_PASSWORD` were set, Backvault created that administrator on first start and intentionally does not expose `/setup`.

### A backup run fails or never reaches success

Open the run page and inspect the failed stage and its log. For remote sources, confirm outbound DNS and network access to the database or SSH host, verify the source credentials after accounting for `/data/master.key`, and test the destination connection. For large artifacts, verify free space in `/data/work` and the local volume, then inspect the Ingress `32m` request-body limit for push ingest. Check the Pod log with:

```bash
kubectl logs -n <namespace> <backvault-pod> --tail=200
kubectl describe pod -n <namespace> <backvault-pod>
```

### The Pod restarts or a login request fails with an out-of-memory error

Inspect restart count, termination reason, memory events, and CPU throttling before raising one resource tier:

```bash
kubectl get pod -n <namespace> -l app=<app-name>
kubectl exec -n <namespace> <backvault-pod> -- cat /sys/fs/cgroup/memory.events
kubectl exec -n <namespace> <backvault-pod> -- cat /sys/fs/cgroup/cpu.stat
```

The `128Mi` memory limit was OOMKilled during login with exit code `137`; use at least the validated `256Mi` limit. The final profile had zero OOM kills, zero restarts, and continuous readiness during validation. Raise memory for large concurrent backups, larger SQLite history, or many simultaneous jobs.

### Stored credentials stop working after a restore or key change

Backvault encrypts stored passwords, SSH keys, webhook URLs, and job passphrases with `/data/master.key`. If the key is missing or replaced, restore the original key alongside `/data/backvault.db`, then restart the Pod and retry the connection test. Artifacts encrypted with an age passphrase can still be recovered with that passphrase independent of the master key.

### Getting Help

- [Backvault installation guide](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/install.md)
- [Backvault configuration reference](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/configuration.md)
- [Backvault monitoring guide](https://github.com/arthurr0/backvault/blob/v0.3.0/docs/monitoring.md)
- [Backvault GitHub issues](https://github.com/arthurr0/backvault/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Backvault is licensed under the [MIT License](https://github.com/arthurr0/backvault/blob/v0.3.0/LICENSE). This Sealos template is distributed under the templates repository license.
