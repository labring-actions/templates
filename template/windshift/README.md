# Deploy and Host Windshift on Sealos

Windshift is an open-source, self-hosted work management platform for projects, boards, backlogs, roadmaps, service management, testing, time tracking, knowledge bases, and assets. This template deploys Windshift v1.0.0-rc1 as a single StatefulSet on Sealos Cloud with optional KubeBlocks PostgreSQL and private Sealos object storage.

![Windshift project board](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/windshift/website-screenshot.webp)

## About Hosting Windshift

Windshift combines a Go backend and an embedded Svelte frontend in one container. The template stores data in SQLite at `/data/windshift.db` by default and keeps attachments, plugins, prompts, and temporary files on the same persistent volume. The PostgreSQL and object storage options move the database and attachment data to managed services while the application continues to use one public HTTPS endpoint.

The first visit opens a three-step setup wizard for language, the initial administrator account, and optional modules. The first account receives the `system.admin` permission. The template generates no default administrator password, so the installation remains unclaimed until that setup is completed.

Windshift supports boards, backlogs, iterations, roadmaps, dashboards, custom workflows, custom fields, saved queries, service management, a customer portal, test management, time tracking, a knowledge base, asset registers, automation, source control integrations, REST API v2, and MCP access. The interface includes Simplified Chinese and twelve other languages.

## Common Use Cases

- **Agile software teams**: plan work in boards and backlogs, schedule iterations, and connect pull requests from GitHub, GitLab, Gitea, or Forgejo.
- **Jira migration**: import an existing Jira workflow into configurable workspaces, work item types, screens, fields, and statuses.
- **Customer support delivery**: combine service queues, SLAs, approvals, and a public request portal with engineering work.
- **QA and release management**: organize test cases, test sets, runs, results, and release reports next to delivery items.
- **Knowledge and operations**: keep project documentation, team knowledge, time tracking, and an asset or CMDB register in one workspace.
- **Private team collaboration**: host team data and attachments on infrastructure controlled by the organization.

## Dependencies for Hosting Windshift

The template creates a Windshift StatefulSet, a `prepare-data` init container, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The default deployment needs no external database, cache, or object storage bucket.

The `enable_postgresql` option creates a KubeBlocks PostgreSQL 16.4 cluster, a database initialization Job, and a `wait-for-postgres` init container (KubeBlocks automatically manages least-privilege pod RBAC and cleans it up with the cluster). The `enable_s3_storage` option creates a private Sealos `ObjectStorageBucket` and supplies the application with its endpoint and credentials. Both options are independent.

### Deployment Dependencies

- [Windshift official website](https://windshift.sh) - product overview, downloads, and documentation
- [Windshift documentation](https://windshift.sh/docs) - product and administration guides
- [Windshift self-hosting guide](https://windshift.sh/self-hosting) - installation, deployment, CLI, maintenance, and release notes
- [Docker deployment guide](https://windshift.sh/self-hosting/02-deployment/01-docker) - official image, volumes, environment variables, and health checks
- [Production readiness checklist](https://windshift.sh/self-hosting/02-deployment/06-production-ready-self-hosting) - trust profiles and production configuration
- [System requirements](https://windshift.sh/self-hosting/01-getting-started/03-system-requirements) - evaluation and production sizing guidance
- [GitHub repository](https://github.com/Windshiftapp/core) - source code, releases, issues, and discussions
- [v1.0.0-rc1 release](https://github.com/Windshiftapp/core/releases/tag/v1.0.0-rc1) - release notes and published artifacts
- [Kubernetes deployment reference](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/kubernetes.md) - upstream manifests, PostgreSQL settings, and probes
- [Backup and restore guide](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/backup-restore.md) - data paths, database dumps, and recovery workflow
- [Proxy trust reference](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/proxy-trust.md) - forwarded headers, trusted hop rules, and ingress configuration
- [Sealos documentation](https://sealos.io/docs) - platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Windshift StatefulSet**: one replica running `ghcr.io/windshiftapp/windshift:v1.0.0-rc1` on named HTTP port `8080`.
- **Persistent data volume**: a 1Gi ReadWriteOnce volume mounted at `/data` for the SQLite database, attachments, plugins, prompts, and temporary files.
- **Data preparation init container**: `prepare-data` creates `/data/tmp`, `/data/attachments`, `/data/plugins`, and `/data/prompts` with the application's UID and GID before the main container starts.
- **PostgreSQL path**: when enabled, a single-replica KubeBlocks `postgresql-16.4.0` Cluster provides the database, a Job creates the `windshift` database, and `wait-for-postgres` blocks application startup until the database accepts connections.
- **Object storage path**: when enabled, a private `ObjectStorageBucket` stores attachments; the application receives the external endpoint, bucket name, region, and access credentials from Sealos-generated Secrets.
- **Service and Ingress**: a ClusterIP Service exposes port `8080`, and a Sealos-managed HTTPS Ingress publishes the generated hostname with upload, buffer, timeout, and static-asset settings.
- **Sealos App entry**: a desktop shortcut opens the generated Windshift URL.

**Configuration:**

- **Image and port**: `ghcr.io/windshiftapp/windshift:v1.0.0-rc1`, container port `8080`, Service port `8080`.
- **Public origin**: `BASE_URL=https://<generated-host>`, `USE_PROXY=true`, and `PROXY_TRUST_MODE=legacy`.
- **Proxy trust**: Sealos Ingress source addresses can change during rollouts, so the template uses the upstream `legacy` trust mode. For `strict`, add every current ingress source address to `ADDITIONAL_PROXIES` before changing the mode.
- **Session secret**: `SSO_SECRET` receives a random 64-character value and signs sessions while encrypting stored integration credentials. Keep it stable across upgrades.
- **Default database**: `DB_TYPE=sqlite` and `DB_PATH=/data/windshift.db`; the PostgreSQL toggle switches the application to `POSTGRES_*` connection variables and database `windshift`.
- **Default attachments**: `STORAGE_BACKEND=local` and `ATTACHMENT_PATH=/data/attachments`; the S3 toggle uses path-style requests with region `us-east-1`.
- **Runtime directories**: `PLUGIN_DIR=/data/plugins`, `AI_PROMPTS_DIR=/data/prompts`, `TMPDIR=/data/tmp`, and `SQLITE_TMPDIR=/data/tmp`.
- **Memory budget**: `WINDSHIFT_MEMORY_LIMIT_MB=512`, the lowest process budget accepted by this Windshift release.
- **Logging**: `LOG_LEVEL=info` and `LOG_FORMAT=json`, which makes container logs readable through `kubectl` and the Sealos Canvas.
- **Health checks**: startup and readiness probes call `/readyz`; the liveness probe calls `/healthz`.
- **Ingress limits**: request bodies up to `32m`, 64k client-body and proxy buffers, 128k large header buffers, proxy buffering disabled, and 300-second read and send timeouts.
- **Runtime security**: UID/GID `65534`, non-root execution, `RuntimeDefault` seccomp, all Linux capabilities dropped, privilege escalation disabled, and a read-only root filesystem for the main container.
- **First boot**: the setup wizard creates the administrator and grants `system.admin`; time tracking starts enabled, and test management can be enabled during setup.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Windshift | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| `prepare-data` init | 50m | 500m | 12Mi | 128Mi | Shared with Windshift |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | Shared with Windshift |
| PostgreSQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| PostgreSQL init Job | 50m | 500m | 12Mi | 128Mi | Database only |

Live validation covered all three storage profiles on fresh Sealos instances. The default profile completed setup, created workspace `Sealos QA` and item `SEALOSQA-1`, uploaded and downloaded an attachment with matching SHA-256, preserved the data across a Pod replacement, and signed out and back in. The PostgreSQL profile initialized database `windshift`, stored `PGQA-1`, and read it back after the Pod was replaced. The object storage profile wrote `items/1/cd8ad03434c4787cc9ed17cfb28ad999.txt`, verified the object through the S3 API, returned HTTP 403 for anonymous access, and preserved the attachment across a Pod replacement. During 60-second sampling, the three application Pods used approximately 4-5m CPU and 37-47Mi memory with zero restarts. The 512Mi limit is the compact tested profile; upstream recommends 2GB of memory for production, so raise memory and CPU together as usage grows.

## Why Deploy Windshift on Sealos?

- **One-click deployment**: create the application, persistent volume, Service, Ingress, and App entry from one App Store template.
- **Managed HTTPS**: publish Windshift through a generated public hostname and TLS certificate.
- **Persistent team data**: keep the SQLite database, attachments, plugins, prompts, and temporary data across Pod replacements.
- **Flexible data services**: enable KubeBlocks PostgreSQL and private Sealos object storage from the deployment form.
- **Kubernetes operations**: inspect Pods, logs, events, storage, and resource cards in Canvas or through the Sealos AI dialog.
- **Workspace security**: run the application as a non-root user with a read-only root filesystem and dropped capabilities.
- **Pay-as-you-go capacity**: start with a compact profile and increase CPU, memory, or storage as the team grows.

## Deployment Guide

1. Open the [Windshift template](https://sealos.io/products/app-store/windshift) and click **Deploy Now**.
2. Review the generated application name and host. Enable PostgreSQL or object storage when those managed services belong in the deployment plan.
3. Submit the deployment and wait for the resources to become ready, typically in 2-3 minutes. The first image pull can take longer.
4. Open the public URL. On a fresh instance, choose the setup language.
5. Create the administrator account with first name, last name, email address, username, and password. This account receives full system administration access.
6. Review the module choices, keep test management enabled when release QA belongs in the workspace, and complete setup.
7. Create a workspace and work item, then open the item detail to confirm that the board, backlog, and workspace navigation are available.
8. Upload an attachment and download it again to verify access to the configured storage backend.

## Login and Access

The setup wizard creates the first administrator, signs that account in, and grants the `system.admin` permission. Later visits open the login page at the public hostname. Sign in with the administrator email or username and the password chosen during setup. The template creates no default account or password.

Administrators can open **Admin > Users** to add or invite users, assign roles and permissions, deactivate accounts, and review sessions. At least one system administrator must remain active. Windshift prevents revoking `system.admin` from the last administrator.

To recover an administrator account, sign in as another system administrator, open **Admin > Users**, open the user's row menu, and choose **Reset Password**. The dialog can generate a random temporary password or accept a custom password. The user can change that password later from the account profile.

Windshift supports passkeys, OIDC single sign-on, LDAP, and email-based account flows. Configure external identity providers in the administration panel after the base instance is reachable through its final public URL.

## Data Storage, Backups, and Optional Services

The default deployment keeps all application state on the 1Gi volume at `/data`. The SQLite database is `/data/windshift.db`; attachments live under `/data/attachments`; plugins and prompts use `/data/plugins` and `/data/prompts`. Back up the complete volume so the database, files, and generated application state remain consistent.

With PostgreSQL enabled, relational data moves to the KubeBlocks cluster and the `/data` volume continues to hold attachments and other files. With private object storage enabled, attachments move to the bucket and the `/data` volume continues to hold the SQLite database when PostgreSQL is off. A complete backup includes the application volume, the selected database, and the selected attachment store.

Switching attachment backends changes the active storage location. Copy existing attachment objects into the new backend before changing the toggle. Preserve `SSO_SECRET` when restoring an instance because it signs sessions and protects stored integration credentials.

To inspect the default volume:

```bash
kubectl exec -n <namespace> <windshift-pod> -- ls -lah /data
kubectl cp <namespace>/<windshift-pod>:/data/windshift.db ./windshift.db
```

Stop the workload before copying the SQLite database for a consistent backup, or use the upstream backup workflow that coordinates the database and file paths.

## Scaling

This template runs one Windshift StatefulSet replica. SQLite and local attachments use a ReadWriteOnce volume, and the PostgreSQL path still runs the application as a single tested writer. Multiple users and concurrent browser sessions can share that replica.

Use vertical scaling first. Increase CPU and memory from the StatefulSet resource card when large imports, automation, source control synchronization, or active boards raise demand. Keep `WINDSHIFT_MEMORY_LIMIT_MB` at or below the container memory limit, and preserve at least the 512Mi tested baseline. Upstream recommends 2GB for production; raise the container limit and the application budget together toward that target.

Expand the 1Gi application volume through the Sealos storage interface when attachments, plugins, prompts, or temporary files approach capacity. Expand the PostgreSQL volume when database usage grows, and monitor bucket usage independently when object storage is enabled.

Horizontal scaling needs a dedicated deployment review. Shared PostgreSQL and object storage externalize two stateful dependencies, while session routing, background jobs, and real-time connections still need a coordinated multi-replica design. This template stays at one replica and uses vertical scaling as its supported path.

## Troubleshooting

### The Pod exits with a memory budget error

`WINDSHIFT_MEMORY_LIMIT_MB` must be at least `512` for v1.0.0-rc1 and must stay at or below the container memory limit. Restore the template values first, start the Pod, and then raise the application budget and container limit together. Large Jira imports, attachment processing, and automation can exceed the idle working set.

### Login redirects to the wrong host or sessions fail after changing the URL

`BASE_URL` must exactly match the public URL users open, including `https`. Update `BASE_URL`, the Ingress host, and the TLS host together when changing `app_host`. A mismatched origin affects cookies, secure links, WebAuthn, and integration callbacks even when the Pod is healthy.

### Client IPs or forwarded headers look wrong behind Sealos Ingress

The template uses `PROXY_TRUST_MODE=legacy` because Sealos ingress source addresses can change between rollouts. To use `strict`, first add the current ingress source addresses to `ADDITIONAL_PROXIES`, then change the mode and test login and session binding. The upstream proxy trust guide documents the hop rules and validation steps.

### PostgreSQL is enabled but Windshift remains in its init phase

Confirm that the KubeBlocks Cluster reports `Running`, the `pg-init` Job completed, and the `<app-name>-pg-conn-credential` Secret exists. Windshift waits for the `windshift` database before starting. Inspect the Job and `wait-for-postgres` logs when the database service is healthy but initialization does not finish.

### Object storage uploads return AccessDenied

Confirm that the private `ObjectStorageBucket` exists and that the application Pod started with the generated `object-storage-key` and bucket Secrets. The endpoint must include `https://`, requests use path-style addressing, and region `us-east-1` matches the Sealos S3-compatible service. Anonymous object requests correctly return HTTP 403; test uploads through the authenticated Windshift interface.

### Attachments are missing after enabling or disabling object storage

Each backend keeps attachments in its own location. Copy the existing objects between `/data/attachments` and the bucket before changing `STORAGE_BACKEND`, then verify the object keys and permissions. Database records continue to reference the stored attachment metadata.

### A large attachment receives HTTP 413

The Ingress accepts request bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` for larger files and confirm that the selected local volume or object storage bucket has enough capacity. Restart or roll the application after changing the ingress annotation only when the ingress controller requires it.

### The setup page no longer appears

Setup is a one-time transition. After the first administrator exists, the public URL opens the login page. Use **Admin > Users > Reset Password** to recover an administrator account; creating a new instance preserves access to the existing `/data` volume only when the volume is carried over intentionally.

### Getting Help

- [Windshift self-hosting documentation](https://windshift.sh/self-hosting)
- [Windshift Docker guide](https://windshift.sh/self-hosting/02-deployment/01-docker)
- [Windshift proxy trust reference](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/deploy/proxy-trust.md)
- [Windshift GitHub issues](https://github.com/Windshiftapp/core/issues)
- [Windshift GitHub discussions](https://github.com/Windshiftapp/core/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

Windshift is licensed under the [GNU Affero General Public License v3.0](https://github.com/Windshiftapp/core/blob/v1.0.0-rc1/LICENSE). This Sealos template is distributed under the templates repository license.
