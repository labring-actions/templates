# Deploy and Host Oxynote on Sealos

Oxynote is a self-hosted technical wiki that puts live Prometheus, Loki, and SQL charts inside the pages that explain the systems they describe. This Sealos template runs the official Oxynote container with embedded PostgreSQL 18, a persistent data volume, managed HTTPS, and a desktop App entry.

![Oxynote website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/oxynote/website-screenshot.webp)

## About Hosting Oxynote

Oxynote combines an engineering wiki, live metric charts, log views, variables, search, and a draft-and-review workflow in one application. Pages can hold architecture notes, API references, on-call steps, release checklists, and the queries that show whether the described system is healthy.

This template runs one StatefulSet with the official `ghcr.io/oxynote/oxynote` image on port `8080`. The image bundles PostgreSQL 18, the web frontend, the core API, authentication, and the long-running launcher inside one container. A 1Gi volume at `/oxynote/data` stores the embedded database, generated secrets, uploaded images, and the search index; a `tmp` subdirectory of the same volume mounts at `/tmp`, and the container runs with a read-only root filesystem.

The first boot creates a single workspace and an administrator account. The public HTTPS Ingress publishes the generated Sealos hostname, and `OXYNOTE_PUBLIC_URL` is set to the same origin so cookies, CORS rules, and generated links point at the correct address.

## Common Use Cases

- **Engineering wiki**: keep architecture notes, API references, deployment procedures, and incident runbooks in one page tree.
- **Operational dashboards**: place PromQL or SQL charts next to the explanation of the service they monitor.
- **Log investigation**: embed Loki queries and filter by service, level, or request identifier without opening a separate dashboard.
- **Change review**: use the Main and Draft workflow to review page changes before they become the published version.
- **On-call documentation**: combine checklists, commands, ownership, and live health signals in one page.
- **Private knowledge base**: keep internal documentation and data-source credentials inside your own Kubernetes namespace.

## Dependencies for Oxynote Hosting

The template creates an Oxynote StatefulSet, a 1Gi data volume, a `/tmp` subPath mount from that volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The container includes its own PostgreSQL 18 instance, so the default deployment needs no separate database workload. An external PostgreSQL can be supplied later through `OXYNOTE_DB_DSN` if the embedded database is not the right fit.

### Deployment Dependencies

- [Oxynote official website](https://oxynote.io/) - Product overview, feature tour, and hosted waitlist
- [Self-hosting guide](https://oxynote.io/blog/self-host-oxynote) - Docker, Compose, domain, backup, and upgrade guidance
- [Oxynote GitHub repository](https://github.com/oxynote/oxynote) - Source code, releases, and issue tracker
- [Production image documentation](https://github.com/oxynote/oxynote/blob/main/docker/prod/README.md) - Environment variables, embedded PostgreSQL, email behavior, and operational commands
- [Official Helm values](https://github.com/oxynote/oxynote/blob/main/helm/values.yaml) - Container port, probes, persistence, security context, and external database options
- [Oxynote releases](https://github.com/oxynote/oxynote/releases) - Release notes and published image tags
- [Oxynote Discord](https://discord.gg/mNJd5zJkvC) - Community support and deployment discussions

## Implementation Details

**Architecture Components:**

- **Oxynote StatefulSet**: one replica running the digest-pinned official image on container port `8080`.
- **Embedded PostgreSQL 18**: started by the image launcher when `OXYNOTE_DB_DSN` is unset; data lives under `/oxynote/data/postgres`.
- **Application volume**: a 1Gi `volumeClaimTemplates` claim mounted at `/oxynote/data` for PostgreSQL, generated secrets, uploaded images, and the search index.
- **Temporary path**: the `tmp` subdirectory of the data volume mounts at `/tmp`; the application root filesystem stays read-only.
- **Service and Ingress**: a ClusterIP Service exposes port `80` to the named `http` port; the HTTPS Ingress publishes the generated hostname with TLS redirect, 32MiB request bodies, 64KiB buffers, and 300-second proxy timeouts.
- **Sealos App entry**: a desktop shortcut that opens the generated public HTTPS URL.

**Configuration:**

- **Image**: `ghcr.io/oxynote/oxynote:0.13.1@sha256:c0c79f46ca5bc0a15c9951cc4086f13ea902434ab1bd3f14bc698e8ad48db2b7`
- **Container port**: `8080`; the Service listens on `80` and targets the named `http` port
- **Public URL**: `OXYNOTE_PUBLIC_URL` uses `https://<app_host>.<Sealos domain>`, matching the Ingress host and App entry
- **Timezone**: `TZ=Asia/Shanghai`
- **Default workspace**: `OXYNOTE_MAX_ORGANIZATIONS` stays at the upstream default of `1`, so the image runs as a single workspace with invitation-only membership
- **Database**: embedded PostgreSQL 18 at `/oxynote/data/postgres`; set `OXYNOTE_DB_DSN` manually to use an external PostgreSQL instead
- **File storage**: uploaded images and the search index stay on the data volume; `OXYNOTE_OBJECT_STORAGE_DSN` can move uploads to S3-compatible storage
- **Email**: no `OXYNOTE_SMTP_DSN` is configured, so email verification and password-reset messages are unavailable
- **Persistence path**: `/oxynote/data`, 1Gi ReadWriteOnce; `/tmp` uses the `tmp` subPath of the same volume
- **Health checks**: startup and readiness run `/usr/bin/node /oxynote/prod/healthcheck.mjs`; liveness calls `/auth-realtime/api/auth-config` on the named `http` port
- **Startup timing**: the startup probe allows 60 attempts at ten-second intervals while the first boot runs `initdb` and database migrations
- **Runtime security**: UID and GID `65532`, non-root execution, `fsGroup` with `OnRootMismatch`, `RuntimeDefault` seccomp, read-only root filesystem, no privilege escalation, and all Linux capabilities dropped
- **Service links**: `enableServiceLinks: false` prevents Kubernetes from injecting unknown `OXYNOTE_*` variables that the launcher would reject
- **Shutdown**: `terminationGracePeriodSeconds: 60` gives the launcher time to flush open documents and stop PostgreSQL in order
- **First boot**: the image creates the embedded database, generates secrets, runs migrations, and creates the default workspace and administrator

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Oxynote StatefulSet | 100m | 1 | 51Mi | 512Mi | 1Gi |

Live validation covered a fresh deployment at the 512Mi limit and a second instance used for Pod-replacement persistence. The administrator signed in, created and edited a page title and body, reloaded the page, and confirmed autosave. The bundled welcome page rendered two live metric charts from the built-in simulated data source. Runtime usage ranged from `246Mi` to `325Mi` memory, settled near `54m` CPU at idle, reached `773m` during page creation and editing, and stayed at zero restarts. A Pod replacement preserved the session, page title, body, and workspace data.

## Why Deploy Oxynote on Sealos?

- **One-click application stack**: create the wiki, embedded PostgreSQL, volume, Service, HTTPS Ingress, and desktop entry from one template.
- **Managed HTTPS**: publish the workspace at a public TLS hostname without running a certificate workflow.
- **Persistent knowledge base**: keep pages, review history, users, secrets, and uploaded images across Pod replacements.
- **Operational context**: place live metric charts and logs next to the documentation that explains them.
- **Kubernetes operations**: inspect Pods, logs, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Namespace isolation**: keep the wiki and its embedded database inside a dedicated Kubernetes namespace.
- **Pay-as-you-go capacity**: start with the tested resource profile and raise CPU, memory, or storage as the knowledge base grows.

## Deployment Guide

1. Open the [Oxynote template](https://sealos.io/products/app-store/oxynote) and click **Deploy Now**.
2. Keep the generated application name and host. The template has no additional deployment inputs.
3. Submit the deployment. A typical first deployment completes in 2-3 minutes; the first `initdb`, migrations, and image pull can take a few minutes longer.
4. Open the public HTTPS URL after the StatefulSet becomes Ready.
5. Sign in with `admin@example.com` and `oxynote-admin-1234`. The login page shows these defaults until the password changes.
6. Change the administrator email, password, and workspace name in the settings before sharing the instance.
7. Create a page, enter a title and body, and use `/` to insert blocks. Use `%%` for a live metrics block or `||` for a split documentation block.
8. Invite team members from the workspace settings. Without SMTP, copy each invitation link and send it through another channel.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. A fresh instance creates one workspace and one administrator account with the default credentials `admin@example.com` / `oxynote-admin-1234`. The login page displays both until the administrator changes the password.

Change the email address, password, and workspace name immediately after the first login. Anyone who can reach the instance can use the default credentials while they remain active. The workspace limit defaults to one, so additional users join through invitations rather than open signup.

The template does not configure SMTP. Invitations are still created, but their links must be delivered by hand; workspace settings expose **Copy invitation link** for each pending invitation. Email verification and password reset are unavailable. Upstream states that there is no other password-recovery path without SMTP, so store the administrator credentials securely and take a backup before changing them.

To reset a forgotten password, restore the data volume from a backup that contains the known administrator credentials, or redeploy with a fresh volume and reconfigure the workspace. Both operations are destructive to the current workspace state.

## Using Oxynote

The left sidebar holds search, the inbox, variables, the page tree, and tags. Create pages with the plus button next to **Workspace**, then edit the title and body directly in the page. Pages autosave and keep a history that can be reviewed through the Main and Draft workflow.

Type `/` in the editor to open the block menu. Useful blocks include headings, checklists, code, diagrams, split documentation layouts, and live metrics. The welcome page contains working examples of live metric charts with simulated data; connect a Prometheus, Loki, PostgreSQL, MySQL, or MariaDB source in the workspace settings to replace the simulated series with real data.

Variables store reusable values such as environment, region, or release. The built-in metric time range and refresh interval apply to charts, and custom variables can be inserted into queries with their key names. Search covers page content, and the inbox collects review invitations and hook notifications.

## Scaling

This template runs one Oxynote replica because the container embeds PostgreSQL on a single ReadWriteOnce volume. A second Pod would open the same database files and corrupt them. Scale CPU and memory through the StatefulSet resource settings, and expand the 1Gi data volume when pages, images, history, or the search index consume the available space.

For a larger or highly available deployment, set `OXYNOTE_DB_DSN` to an external PostgreSQL service and move uploads to S3-compatible object storage. Those changes externalize the stateful dependencies, but the template still pins one replica. Horizontal scaling requires a separate architecture review that covers the search index, realtime collaboration, session storage, and the launcher's single-node assumptions.

## Troubleshooting

### The Pod restarts with an out-of-memory error

The container runs PostgreSQL, the API, the frontend, and the launcher in one memory budget. The tested profile uses a `512Mi` limit and settled around `325Mi`; large pages, many simultaneous editors, or heavy queries can raise usage. Raise the memory limit to `768Mi` or `1Gi` when the workload grows.

### The container exits while starting

The launcher rejects unknown `OXYNOTE_*` environment variables. The template sets `enableServiceLinks: false` so Kubernetes does not inject service-related names, and it keeps `OXYNOTE_PUBLIC_URL` as the only required runtime variable. Do not add an `OXYNOTE_`-prefixed variable unless the official production image documentation lists it.

### The login page rejects the default credentials

The default administrator exists only on a fresh workspace. If the password was changed, use the new password. Without SMTP, password reset is disabled and upstream provides no self-service recovery. Restore the data volume from a backup with known credentials, or redeploy with a fresh volume and reconfigure the workspace.

### The public page redirects to the wrong host or login fails

`OXYNOTE_PUBLIC_URL` must match the exact public origin, including the HTTPS scheme and hostname. The template derives it from `defaults.app_host` and the Sealos domain, and the Ingress uses the same host. Change both together if a custom domain is added.

### The first boot takes several minutes

The image runs `initdb` and database migrations on first start. The startup probe allows ten minutes before failing. Check the Pod logs for database initialization progress, and confirm the data volume is bound.

### Pages fail to save or uploaded images fail

Confirm that the 1Gi data volume is bound and has free space. Expand the PVC when pages, history, images, or the search index approach the limit. The search index is rebuilt from the database on the next start, while uploaded images and PostgreSQL data must be preserved.

### Getting Help

- [Oxynote self-hosting guide](https://oxynote.io/blog/self-host-oxynote) - Docker, Compose, domain, backups, and upgrades
- [Production image README](https://github.com/oxynote/oxynote/blob/main/docker/prod/README.md) - Full environment variable and recovery reference
- [Oxynote GitHub issues](https://github.com/oxynote/oxynote/issues) - Bug reports and release-specific discussions
- [Oxynote Discord](https://discord.gg/mNJd5zJkvC) - Community support

## License

Oxynote is distributed under the Apache License 2.0. See the [Oxynote license](https://github.com/oxynote/oxynote/blob/main/LICENSE) for the complete terms.
