# Deploy and Host Databasement on Sealos

Databasement is a self-hosted database backup manager with scheduling, retention policies, encrypted storage options, job monitoring, and restore workflows for MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, SQLite, Firebird, and Redis/Valkey. This template runs Databasement `1.11.0` with a `1Gi` persistent data volume and an optional managed PostgreSQL database for the application itself.

![Databasement dashboard showing completed backup and restore jobs](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/databasement/website-screenshot.webp)

## About Hosting Databasement

Databasement provides one web console for registering database servers, defining backup schedules, selecting retention policies, writing snapshots to local or remote storage, and restoring snapshots to the same or another target.

The Sealos template runs the all-in-one Databasement image as one StatefulSet. The container starts the web server, Laravel queue worker, and scheduler, while `/data` persists the embedded SQLite metadata, local backup files, and runtime data across Pod replacement. A migration init container completes database migrations before the application starts.

The default SQLite mode is compact and works well for personal installations. Enabling `enable_postgresql` adds a KubeBlocks PostgreSQL `16.4.0` cluster and an idempotent database initialization Job, keeping application metadata separate from backup files.

## Common Use Cases

- **Central backup console**: Manage backup jobs for several database engines from one dashboard.
- **Scheduled production backups**: Apply daily or weekly schedules with day-based or GFS retention.
- **Cross-environment restores**: Restore production snapshots to staging or QA targets.
- **Private backup storage**: Keep snapshots on the persistent volume or send them to S3, SFTP, FTP, Azure Blob, SMB, or Google Drive.
- **Backup verification**: Review job logs, checksums, snapshot status, and restore history from the web interface.

## Dependencies for Databasement Hosting

The template includes the Databasement StatefulSet, migration init container, `1Gi` persistent volume, Service, HTTPS Ingress, and Sealos App entry. The PostgreSQL option adds KubeBlocks RBAC, a PostgreSQL cluster, and a database creation Job.

### Deployment Dependencies

- [Databasement Website](https://david-crty.github.io/databasement/) - Product documentation
- [Docker Installation Guide](https://david-crty.github.io/databasement/self-hosting/docker) - Official single-container deployment guide
- [Kubernetes Helm Guide](https://david-crty.github.io/databasement/self-hosting/kubernetes-helm) - Official Kubernetes deployment reference
- [Databasement GitHub Repository](https://github.com/David-Crty/databasement) - Source code and issue tracker
- [Docker Hub Image](https://hub.docker.com/r/davidcrty/databasement) - Published container images

## Implementation Details

**Architecture Components:**

- **Databasement Application**: Runs `davidcrty/databasement:1.11.0` on port `2226` with the web server, queue worker, and scheduler in one container.
- **Persistent Data Volume**: A `1Gi` ReadWriteOnce volume mounted at `/data` stores SQLite metadata, local backups, and runtime files.
- **Migration Init Container**: Runs `php artisan db:wait --allow-missing-db` and `php artisan migrate --force` before the application starts.
- **Application Service**: Exposes container port `2226` through Service port `80`.
- **Public Entry**: An HTTPS Ingress and Sealos App entry expose the generated application URL.
- **Optional PostgreSQL**: KubeBlocks PostgreSQL `16.4.0` stores application metadata when `enable_postgresql=true`.
- **PostgreSQL Initialization**: A wait init container and a one-shot Job create the `databasement` database when PostgreSQL mode is enabled.
- **Backup Volumes**: Storage volumes are configured inside Databasement; Local Storage can use the existing `/data` mount.

**Configuration:**

- **Image and Port**: Uses `davidcrty/databasement:1.11.0`; FrankenPHP listens on `2226`, and the Service listens on `80`.
- **Application Key**: `APP_KEY` is generated as `base64:${{ base64(random(32)) }}` and shared by the migration container and application container.
- **Public URL**: `APP_URL` uses the generated `https://<app_host>.<cluster-domain>` address.
- **Database Mode**: `enable_postgresql=false` uses SQLite at `/data/database.sqlite`; `true` uses PostgreSQL database `databasement`.
- **Worker and Scheduler**: `ENABLE_QUEUE_WORKER=true` processes backup and restore jobs; the image scheduler handles recurring jobs by default.
- **Migration Control**: `ENABLE_DATABASE_MIGRATION=false` prevents duplicate migrations; the dedicated init container owns schema updates.
- **Timezone and Proxy**: `APP_DISPLAY_TIMEZONE=Asia/Shanghai` and `TRUSTED_PROXIES=*` align schedules and HTTPS detection with Sealos.
- **File Ownership**: `PUID=1000`, `PGID=1000`, `runAsUser=1000`, `runAsGroup=1000`, and `fsGroup=1000` provide write access to the volume.
- **Health Checks**: Startup, readiness, and liveness probes use `GET /health`; the Ingress accepts request bodies up to `32m`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Persistent Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Databasement | `300m` | `3` | `102Mi` | `1024Mi` | `1Gi` |
| Migration init container | `50m` | `500m` | `51Mi` | `512Mi` | Shared `/data` volume |
| PostgreSQL wait init container | `50m` | `500m` | `12Mi` | `128Mi` | None |
| PostgreSQL initialization Job | `50m` | `500m` | `12Mi` | `128Mi` | None |
| KubeBlocks PostgreSQL | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` |

Live testing showed CFS throttling rates of `31.91%` at `1 CPU`, `14.68%` at `2 CPU`, and `1.89%` at `3 CPU` during cold start. A 60-second authenticated navigation run averaged `312ms` per page, `67m` CPU, and `361Mi` memory, with a peak of `365Mi` and zero restarts.

## Why Deploy Databasement on Sealos?

- **One-Click Deployment**: Create the application, storage, networking, and optional PostgreSQL from one form.
- **Managed PostgreSQL Option**: Use KubeBlocks when a separate application database is preferred.
- **Persistent Backup Volume**: Keep SQLite metadata and local backup files across Pod replacement.
- **Public HTTPS Access**: Receive a managed domain and TLS certificate for the web console.
- **Pay-As-You-Go Resources**: Start with the tested resource tier and adjust it from the StatefulSet card.
- **Canvas Operations**: Inspect the StatefulSet, Service, Ingress, Job, and database from Sealos Canvas.
- **AI-Assisted Operations**: Describe resource changes and diagnostics through the Sealos AI dialog.

## Deployment Guide

1. Open the [Databasement template](https://sealos.io/products/app-store/databasement) and click **Deploy Now**.
2. Choose the database mode:
   - Keep `enable_postgresql` disabled for SQLite on the persistent volume.
   - Enable `enable_postgresql` to create a dedicated KubeBlocks PostgreSQL cluster.
3. Keep the generated application name and host or replace them with values that fit your workspace.
4. Click **Deploy** and wait for the application to become Ready, typically 2-3 minutes in SQLite mode.
5. Open the generated URL from the Sealos App entry.
6. Create the first administrator account on the registration page.
7. Optionally enable the demo backup during registration to add the Databasement database and a local backup volume.

### Deployment Parameters

| Parameter | Default | Description |
| --- | --- | --- |
| `app_name` | Generated | StatefulSet, Service, Ingress, and App resource name |
| `app_host` | Generated | Public hostname prefix |
| `app_key` | Generated | Laravel encryption key used for stored credentials and application encryption |
| `enable_postgresql` | `false` | Creates KubeBlocks PostgreSQL when set to `true`; uses SQLite when `false` |

## First Login and Administrative Setup

1. Open the generated URL and select **Register**.
2. Enter a display name, email address, and strong password.
3. Submit the form. The first account becomes the organization administrator.
4. Open **Database Servers** and add each source database with its host, port, credentials, and database names.
5. Use **Test Connection** before saving the server.
6. Open **Volumes** and create at least one storage destination.
7. Attach a schedule, retention policy, and storage volume to the server backup configuration.
8. Run an on-demand backup and confirm that the snapshot reaches **Completed**.

The registration page can create a demo backup for Databasement's own SQLite or PostgreSQL database. For a clean production setup, create a dedicated server entry and storage volume after registration.

When email delivery is unavailable, reset an administrator password from the Pod:

```bash
php artisan user:reset-password user@example.com
```

Run the command inside the Databasement container. The command prompts for the new password and applies the application's password rules.

## Backup and Restore Workflow

Databasement keeps database dump tools in the application image. Supported backup sources include MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, SQLite, Firebird, and Redis/Valkey. Restore is available for every listed engine except Redis/Valkey, which supports RDB backup only.

Backup and restore jobs run asynchronously through the queue worker. Keep `ENABLE_QUEUE_WORKER=true` in the application container. The scheduler remains enabled so daily and weekly backup configurations run automatically.

Snapshots can be downloaded as gzip files. For PostgreSQL, the downloaded SQL dump can be inspected or restored with standard client tools. For SQLite, the snapshot is a database file that can be opened independently.

When the source database is Databasement's own metadata database, select a separate target database or file path. An in-place restore replaces the current application metadata, including users and sessions, with the state captured in the snapshot. Save a current backup before changing the live application database, and verify the administrator password after the restore completes.

## Storage Options

### Local Persistent Storage

Use `/data` as the Local Storage path to place snapshots on the StatefulSet volume. For a dedicated subdirectory, create `/data/backups` inside the running container and confirm that it is writable by UID `1000`. Local snapshots survive Pod replacement and remain available for download while the PVC exists.

### S3-Compatible and Remote Volumes

Databasement can write backups to AWS S3 or S3-compatible endpoints, SFTP, FTP/FTPS, Azure Blob Storage, Samba/SMB, and Google Drive. Configure these volumes in the Databasement UI. Credentials are encrypted in the application database with `APP_KEY`.

The template does not create a Sealos `ObjectStorageBucket`. For Sealos object storage, enter the compatible endpoint, bucket, region, access key, secret key, and path-style setting in the Databasement volume form.

## Database Modes

### Embedded SQLite

The default mode stores Databasement metadata in `/data/database.sqlite`. This mode keeps deployment compact and uses one persistent volume for both application state and local snapshots.

### Managed PostgreSQL

With `enable_postgresql=true`, the template creates:

- KubeBlocks PostgreSQL `16.4.0` with a `1Gi` data volume.
- A database `databasement`.
- Credentials exposed through the `databasement-<suffix>-pg-conn-credential` Secret.
- A wait init container and PostgreSQL initialization Job.

Application migration runs in the dedicated init container before the main container starts.

## Persistence

| Path or Service | Purpose | Provisioned When |
| --- | --- | --- |
| `/data/database.sqlite` | Databasement metadata | `enable_postgresql=false` |
| `/data` | Local backup snapshots and runtime files | Always |
| PostgreSQL data volume | Users, servers, backup definitions, snapshots, restore records | `enable_postgresql=true` |
| Databasement UI volume | S3, SFTP, FTP, Azure Blob, SMB, or Google Drive destination | When configured in the UI |

## Scaling

This template uses one StatefulSet replica because the application volume is ReadWriteOnce and the scheduler, queue worker, and web process share the same container. Keep one replica in the template and increase CPU or memory through the StatefulSet resource card when concurrent backup jobs, large dumps, or responsive navigation require more headroom.

For larger installations, use managed PostgreSQL and an S3-compatible backup volume, then review the official Helm chart's separate worker deployment option. Increase storage by resizing the PVC when the storage class supports expansion, or move snapshots to object storage to keep the local volume focused on application metadata.

## Troubleshooting

### Backups Stay Pending or Running

Inspect the application container logs for `queue-work` and `schedule-run`. Confirm `ENABLE_QUEUE_WORKER=true` and verify that the Pod is Ready. Restarting the StatefulSet preserves queued jobs in the database and resumes processing when the worker returns.

### PostgreSQL Deployment Is Not Ready

Check the KubeBlocks PostgreSQL cluster, the `<app-name>-pg-init` Job, and the `wait-for-postgres` init container in Sealos Canvas. The application starts after PostgreSQL is reachable and the `databasement` database exists.

### Local Snapshot Download Returns an Error

Confirm that the Local Storage path exists inside the container and is writable by UID `1000`. Use the existing `/data` mount or create a writable subdirectory. Verify that the PVC is Bound and that the application container and worker use the same mounted path.

### Administrator Login Fails After a Restore

An in-place restore of Databasement's own database brings back the account state captured in that snapshot. Reset the password with `php artisan user:reset-password user@example.com`, or restore the application database into a separate database and inspect its user records before switching production traffic.

### Getting Help

- [Databasement Documentation](https://david-crty.github.io/databasement/)
- [Databasement GitHub Issues](https://github.com/David-Crty/databasement/issues)
- [Sealos Discord](https://discord.gg/wdUn538zVP)

## License

This Sealos template follows the repository license. Databasement is licensed under the [MIT License](https://github.com/David-Crty/databasement/blob/v1.11.0/LICENSE).
