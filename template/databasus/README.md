# Deploy and Host Databasus on Sealos

Databasus is a self-hosted PostgreSQL backup platform with scheduled backups, point-in-time recovery, restore verification, retention policies, and multi-cloud storage. This Sealos template runs Databasus `v3.74.0` in one StatefulSet with a persistent data volume, public HTTPS address, and App entry.

![Databasus PostgreSQL backup homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/databasus/website-screenshot.webp)

## About Hosting Databasus

Databasus combines a web dashboard, backup scheduler, restore verification, and an embedded PostgreSQL database in one container on port `4005`. Backups can target PostgreSQL, MySQL, MariaDB, MongoDB, and SQLite sources, then flow to local storage, S3-compatible object storage, Azure Blob Storage, FTP, SFTP, or other supported destinations.

This template runs one StatefulSet replica with a 1Gi ReadWriteOnce volume at `/databasus-data`. The volume holds the embedded PostgreSQL data, the instance master key at `/databasus-data/secret.key`, and local backup files. Sealos adds a ClusterIP Service, managed HTTPS Ingress, and App entry.

The first account created in the browser becomes the instance administrator. Complete the four-step onboarding, download the master key, create a workspace, and connect a database to start scheduling backups.

## Common Use Cases

- **PostgreSQL backup automation**: Schedule full, incremental, logical, and WAL-streaming backups with retention policies.
- **Restore confidence**: Run restore verification after each backup or on a separate schedule and inspect table-level reports.
- **Multi-cloud protection**: Copy each backup to several storage destinations across providers and regions.
- **Small-team database operations**: Group databases, storages, notifiers, and access rules inside workspaces.
- **Compliance and audit**: Keep backup history, audit logs, encryption keys, and notification records under your control.

## Dependencies for Databasus Hosting

- A Sealos workspace with capacity for one Databasus replica and one 1Gi persistent volume.
- A modern browser for first-account signup, onboarding, workspace setup, and backup management.
- Network access to Docker Hub for the `databasus/databasus:v3.74.0` image.
- Network reachability from the Databasus Pod to every database and storage destination you configure.
- An SMTP relay, webhook, or chat integration when you enable email or team notifications.

### Deployment Dependencies

- [Databasus website](https://databasus.com) - Product overview and feature documentation
- [Databasus installation guide](https://databasus.com/installation) - Docker, Compose, automated script, and Helm options
- [Databasus Helm chart](https://github.com/databasus/databasus/blob/v3.74.0/deploy/helm/README.md) - Official Kubernetes values and storage model
- [Databasus GitHub repository](https://github.com/databasus/databasus) - Source code, releases, and issue tracker
- [Databasus Docker image](https://hub.docker.com/r/databasus/databasus) - Published container tags
- [Databasus v3.74.0 release](https://github.com/databasus/databasus/releases/tag/v3.74.0) - Release notes for the deployed version
- [Databasus account and password guide](https://github.com/databasus/databasus/blob/v3.74.0/README.md#-resetting-password) - First account, password reset, and user creation commands
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Databasus StatefulSet**: One replica running `databasus/databasus:v3.74.0` on container port `4005`, serving the dashboard, API, scheduler, and backup workers.
- **Persistent data volume**: One 1Gi ReadWriteOnce claim named `vn-databasusvn-data`, mounted at `/databasus-data`, holding the embedded PostgreSQL data, master key, logs when enabled, and local backup files.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, 64k client and proxy buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens the Databasus dashboard at `/`; a fresh instance shows the first-account signup form.
- **Health probes**: Startup, readiness, and liveness call `GET /api/v1/system/version`, which stays independent of database health.
- **Runtime user**: The image entrypoint starts as root, prepares `/databasus-data`, then runs Databasus and its embedded PostgreSQL as the non-root `databasus` account through `gosu`.

**Configuration:**

- **Image**: `databasus/databasus:v3.74.0`
- **Container port**: `4005`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Application URL variable**: `DATABASUS_URL` receives the generated HTTPS address for links and email messages.
- **Production mode**: `ENV_MODE=production` enables the production runtime defaults from the image.
- **Application logs**: `LOG_FILE_IS_ENABLED=false` sends logs to the Pod output; enable it to add `/databasus-data/databasus.log`.
- **Telemetry**: `IS_DISABLE_ANONYMOUS_TELEMETRY=true` disables the anonymous usage report.
- **Timezone**: `TZ=Asia/Shanghai` sets the container timezone for schedules and log timestamps.
- **Persistence**: The embedded database, master key, and local backup files share the 1Gi `/databasus-data` volume.
- **Health checks**: The startup probe allows 600 seconds for migrations and cleanup, readiness runs every 5 seconds, and liveness runs every 10 seconds.
- **First-boot behavior**: Databasus initializes its embedded PostgreSQL database, serves the signup form, and promotes the first account to instance administrator.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Databasus | 100m | 1 | 102Mi | 1024Mi | 1Gi |

A live deployment reached `1/1 Ready` with zero restarts. First-account signup, the four-step onboarding, master-key download, workspace creation, and a local-storage connection test all succeeded. Memory ranged from about 89Mi after a Pod replacement to 124Mi during dashboard use. Deleting the Pod preserved the administrator session, `Sealos QA Workspace`, and `Sealos Local Storage`; the replacement Pod returned to Ready with zero restarts.

## Why Deploy Databasus on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines the application, storage, HTTPS entry, and operations surface in one deployment flow:

- **One-click deployment**: Create the Databasus StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Persistent backup control plane**: Keep the embedded database, master key, and local backup files across Pod restarts and upgrades.
- **Public HTTPS**: Publish the dashboard on a generated Sealos hostname with managed certificates.
- **Resource control**: Inspect and adjust CPU, memory, and storage from Canvas or the Sealos AI dialog.
- **Kubernetes foundation**: Run the platform with health probes, declarative resources, and persistent storage.
- **Pay-as-you-go capacity**: Start with the tested 1Gi profile and expand storage as backup destinations and retention grow.

## Deployment Guide

1. Open the [Databasus template](https://sealos.io/products/app-store/databasus) and click **Deploy Now**.
2. Keep the generated application name and hostname, and deploy with the default 1Gi volume.
3. Wait 2-3 minutes for the StatefulSet, PersistentVolumeClaim, Service, Ingress, and HTTPS certificate to become ready.
4. Open the generated Databasus URL. The first visit shows the signup form with the message that this account will become the instance administrator.
5. Enter your name, email, and password, then complete the four onboarding steps. Download the master key and store it away from the Databasus server.
6. Create a workspace, add a local or S3-compatible storage destination, and test the connection.
7. Add a database, enter its connection details and credentials, choose a schedule and retention policy, then run the first backup.
8. Enable restore verification to confirm that each completed backup restores successfully.

### Login and Access

The dashboard is available at `/`. A fresh instance opens the signup form; the first account created there becomes the instance administrator. Later visits show the sign-in form, and the administrator can manage users from **Users**.

The master key encrypts backups and the Databasus self-backup. Download it during onboarding and keep it in a separate secure location. The same key is stored at `/databasus-data/secret.key`; losing it makes the backups unrecoverable.

Password recovery uses the bundled CLI. List administrators with:

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --list-admins
```

Set a new password with:

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --new-password="NewSecurePassword123" --email="owner@example.com"
```

You can also create an account without browser signup:

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --create-user --email="ops@example.com" --password="YourSecurePassword123" --role=admin
```

The first account on an empty instance uses `--role=admin` and becomes the instance administrator. Repeating the command for the same email leaves the account unchanged.

## Scaling

This template runs one Databasus replica because the embedded PostgreSQL database, transient cache, publish-subscribe state, and rate-limit state are process-local. The official Helm chart also renders one application replica for the same reason.

Scale vertically from the Databasus StatefulSet resource card. Increase memory when backup jobs, restore verification, or many concurrent database connections raise the working set. Increase CPU when compression, encryption, or parallel backup jobs sustain throttling. The official chart starts at 500m CPU and 1Gi memory; this template uses 1 CPU and 1Gi memory.

Expand the 1Gi data volume as the embedded database, master key backups, and local storage files grow. For production backup volume, connect S3-compatible object storage, Azure Blob Storage, SFTP, or another remote destination and keep local storage for temporary files. Adjust retention policies and per-backup or total storage limits to control growth.

## Troubleshooting

### The first signup form does not appear

Databasus promotes the first account only on an instance with no users. When accounts already exist, the root page shows the sign-in form and the signup flow follows the instance registration policy. Use the original administrator credentials or manage accounts from **Users**. For a fresh instance, deploy with an empty data volume.

### The administrator password is lost

List the administrator accounts with `/app/main --list-admins`, then set a new password with `/app/main --new-password`. Run both commands inside the Databasus Pod. The CLI writes to the embedded database on `/databasus-data`, so the change persists across Pod replacements.

### The Pod stays in startup for several minutes

Databasus runs database migrations and startup cleanup before opening port `4005`. The startup probe allows 600 seconds. Check the Pod log for migration errors, volume permission problems, or a full `/databasus-data` volume. The entrypoint prepares the volume as root and then runs the application as the `databasus` user.

### A storage connection test fails

For local storage, confirm that `/databasus-data` has free space. For S3, Azure Blob Storage, FTP, or SFTP, confirm the endpoint, bucket or path, region, access key, secret, TLS settings, and network reachability from the Pod. Databasus encrypts stored secrets and tests the destination before saving the storage.

### A database backup cannot connect

Confirm that the target host and port are reachable from the Databasus Pod, that the database accepts the configured SSL mode, and that the backup user has the required read permissions. For PostgreSQL physical or WAL backups, verify replication permissions, WAL settings, and the required PostgreSQL version range.

### The data volume fills during backups

Local backups consume the same 1Gi volume as the Databasus database and master key. Expand the volume from the persistent-volume card, reduce retention, or move backup output to S3-compatible object storage. Keep the master key backed up separately from the volume.

### Getting Help

- [Databasus installation guide](https://databasus.com/installation)
- [Databasus Helm chart](https://github.com/databasus/databasus/blob/v3.74.0/deploy/helm/README.md)
- [Databasus GitHub issues](https://github.com/databasus/databasus/issues)
- [Databasus Docker image](https://hub.docker.com/r/databasus/databasus)
- [Sealos documentation](https://sealos.io/docs)

## License

Databasus is released under the [Apache License 2.0](https://github.com/databasus/databasus/blob/v3.74.0/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Databasus project. This Sealos template is distributed under the templates repository license.
