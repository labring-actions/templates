# Deploy and Host Hoppscotch on Sealos

Hoppscotch is an open-source API development platform for REST, GraphQL, WebSocket, Socket.IO, SSE, and MQTT workflows. This Sealos template runs the official all-in-one Hoppscotch `2026.11.1` image with KubeBlocks PostgreSQL, email authentication, a public HTTPS interface, and the administration dashboard.

![Hoppscotch API workspace](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hoppscotch/website-screenshot.webp)

## About Hosting Hoppscotch

Hoppscotch gives developers a browser-based workspace for building and executing API requests, organizing collections, managing environments, reviewing request history, and collaborating in personal or team workspaces. The administration dashboard adds user management, invitations, workspace controls, and server settings.

This template runs one Deployment with the official `hoppscotch/hoppscotch:2026.11.1` image. The image bundles the web client, Caddy routes, the NestJS backend, the administration dashboard, and the static web server. A KubeBlocks PostgreSQL `16.4.0` Cluster stores users, sessions, teams, collections, environments, request history, and server configuration. A database initialization Job creates the `hoppscotch` database before the application migrations run.

One ClusterIP Service and HTTPS Ingress publish the frontend, `/admin`, and `/backend` under the generated Sealos hostname. Email authentication is enabled; configure an SMTP server in the administration dashboard so users can receive magic-link sign-in and invitation messages. The PostgreSQL volume preserves application data across Pod replacements and redeployments.

## Common Use Cases

- **API Development**: Build and execute REST, GraphQL, WebSocket, Socket.IO, SSE, and MQTT requests from one workspace.
- **Shared Team Workspaces**: Organize collections, environments, and request history for a team.
- **Private API Testing**: Keep API definitions and request history inside your own Sealos workspace.
- **User and Workspace Administration**: Manage accounts, invitations, and team workspaces from the admin dashboard.
- **Development and QA Utilities**: Generate code snippets, share requests, inspect responses, and repeat API checks.

## Dependencies for Hoppscotch Hosting

The template includes the Hoppscotch Deployment, migration and database initialization Jobs, PostgreSQL Cluster, Service, HTTPS Ingress, App entry, and a 1Gi database volume. A browser is sufficient for the web client and administration dashboard.

First use requires access to an SMTP server so the administrator and invited users can receive sign-in links. The Pod needs outbound access to Docker Hub for the application image. The generated HTTPS hostname and the PostgreSQL connection Secret are managed by the template.

### Deployment Dependencies

- [Hoppscotch official site](https://hoppscotch.io) - Hosted web client and product entry point
- [Hoppscotch GitHub repository](https://github.com/hoppscotch/hoppscotch) - Source code and release history
- [Community Edition self-hosting guide](https://docs.hoppscotch.io/documentation/self-host/community-edition/getting-started) - Installation overview
- [Community Edition prerequisites](https://docs.hoppscotch.io/documentation/self-host/community-edition/prerequisites) - SMTP, PostgreSQL, and authentication requirements
- [Admin dashboard guide](https://docs.hoppscotch.io/documentation/self-host/community-edition/admin-dashboard) - User, workspace, and SMTP management
- [Deploy and upgrade guide](https://docs.hoppscotch.io/documentation/self-host/community-edition/deploy-and-upgrade) - Upgrade and environment behavior
- [Hoppscotch container image](https://hub.docker.com/r/hoppscotch/hoppscotch) - Docker image used by this template
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations

## Implementation Details

**Architecture Components:**

- **Hoppscotch Deployment**: One replica running `hoppscotch/hoppscotch:2026.11.1` with Caddy, the web client, the backend, and the administration dashboard on port `8000`.
- **`wait-for-postgres` init container**: Uses the PostgreSQL client to wait until the `hoppscotch` database accepts connections.
- **`migrate` init container**: Runs `pnpm exec prisma migrate deploy` before the application starts.
- **PostgreSQL Cluster**: KubeBlocks PostgreSQL `16.4.0` with one replica, a 1Gi `openebs-backup` volume, and connection credentials in `${{ defaults.app_name }}-pg-conn-credential`.
- **`pg-init` Job**: Waits for PostgreSQL, then creates the `hoppscotch` database when it is absent.
- **Service and Ingress**: ClusterIP port `80` forwards to the application port; the Ingress publishes the root client, `/admin`, and `/backend` with managed TLS.
- **App entry**: Opens the generated public Hoppscotch URL from the Sealos desktop.
- **Health probes**: Startup, readiness, and liveness probes request `/backend/health` and require a live PostgreSQL connection.

**Configuration:**

- **Image**: `hoppscotch/hoppscotch:2026.11.1`
- **Container port**: `8000`; Service port `80`
- **Public route**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **Administration route**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/admin`
- **Database**: PostgreSQL `16.4.0`, database `hoppscotch`, credentials from the generated connection Secret
- **Encryption key**: A generated 32-character `DATA_ENCRYPTION_KEY` protects stored server configuration
- **Authentication providers**: `VITE_ALLOWED_AUTH_PROVIDERS=EMAIL`
- **Subpath routing**: `ENABLE_SUBPATH_BASED_ACCESS=true` serves the frontend, admin dashboard, and backend on one hostname
- **Reverse proxy**: `TRUST_PROXY=true` preserves the public HTTPS origin through the Sealos Ingress
- **SMTP**: Configure the server address, port, credentials, and sender in `/admin` during onboarding or later under Server Settings
- **Persistence**: The PostgreSQL Cluster owns the 1Gi data volume; application state is stored in the database
- **Runtime user**: UID `1000`, non-root, with privilege escalation disabled and all Linux capabilities dropped
- **Ingress limits**: 32Mi request body, 300-second proxy send and read timeouts, and static asset caching
- **First boot**: The database Job and migration init container prepare the schema, then the application starts on port `8000`
- **Configuration restart**: Saving Server Settings in `/admin` restarts the application container automatically

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Hoppscotch application | 200m | 2 | 51Mi | 512Mi | None |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | None |
| `migrate` init | 50m | 500m | 51Mi | 512Mi | None |
| `pg-init` Job | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final profile passed a cold start, administrator setup, an SMTP-backed magic-link login, REST request execution, and 15 authenticated page loads over a 60-second window. The application used about 384Mi of memory, accumulated CFS throttling in 0.76% of CPU periods, and remained Ready with zero restarts after onboarding configuration completed. The onboarding restart is expected and is separate from the stable final Pod.

## Why Deploy Hoppscotch on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Hoppscotch on Sealos gives you:

- **One-Click API Platform**: Create the client, admin dashboard, backend, database, migrations, HTTPS route, and App entry together.
- **Managed PostgreSQL**: Keep users, workspaces, collections, and history in a KubeBlocks database.
- **Email Authentication**: Use your SMTP provider for passwordless sign-in and invitations.
- **Private Workspace**: Keep API definitions and request history inside your own cloud workspace.
- **Operational Visibility**: Inspect Pods, migrations, logs, volumes, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Upsizing**: Increase the tested CPU, memory, or database storage allocation as usage grows.

## Deployment Guide

1. Open the [Hoppscotch template](https://sealos.io/products/app-store/hoppscotch) and click **Deploy Now**.
2. Review the generated application name and public host. The template supplies all application secrets, so submit the deployment without additional credential inputs.
3. Wait for deployment to complete, typically in 2-3 minutes. Use Canvas to follow the PostgreSQL Cluster, `pg-init` Job, `migrate` init container, and application Pod.
4. Open `https://<generated-host>/admin`, click **Start Onboarding**, select **SMTP**, and click **Add Auth Configurations**.
5. Enter the SMTP URL and mailer from address, then click **Save Auth Config**. The application restarts automatically; wait for the Pod to return Ready.
6. Return to `/admin`, enter the administrator email, and open the magic link delivered to that inbox. The first account that signs in becomes the administrator. Review the optional data-sharing and newsletter preferences, then click **Continue to Dashboard**.
7. Open `https://<generated-host>/`. The Personal Workspace opens when the administrator session is already active; otherwise enter your email address and open the magic link delivered to that inbox.
8. Create a REST, GraphQL, or Realtime request, send it, and confirm the response status and body. Collections and history persist in PostgreSQL.

### Login and Access

The application entry is `/`. Email authentication sends a time-bound magic link to the requested address. The link must be opened in the same browser that requested it; Hoppscotch binds the token to that browser's device identifier. Request a new link when the browser profile or local storage changes.

The administration dashboard is available at `/admin`. Complete its first-run setup by configuring an authentication provider and its SMTP or OAuth details. After onboarding restarts the application, sign in at `/admin` with email. The first account on a fresh instance becomes the administrator automatically and receives the data-sharing setup screen. Later sessions use email authentication, and the dashboard manages users, invitations, workspaces, InfraTokens, SMTP, authentication providers, and history settings.

Configure SMTP during onboarding or under **Settings > Server Settings** in `/admin`. Hoppscotch accepts a simple SMTP URL such as `smtps://user:password@smtp.example.com` or the individual host, port, user, and password fields. Saving settings restarts the application automatically. Wait for the Pod to become Ready before requesting another magic link.

## Using Hoppscotch

The REST workspace opens at the application root. Enter an endpoint such as `https://echo.hoppscotch.io`, select a method, and click **Send**. The response panel shows the HTTP status, duration, size, headers, and body. Save a request into a collection to synchronize it with the PostgreSQL-backed workspace.

The left navigation switches between REST, GraphQL, Realtime, and Settings. Personal Workspace contains collections, environments, history, shared requests, and mock servers. Team workspaces support collaboration and member management. The admin dashboard provides instance-wide user, workspace, and server configuration controls.

The validated smoke flow returned `200 OK` from `https://echo.hoppscotch.io` with a JSON echo body. `GET /backend/graphql` returns HTTP 400 without a GraphQL request body, which confirms the backend route is active.

## Storage and Backups

PostgreSQL stores the application state on a 1Gi volume. Back up the database with KubeBlocks snapshots or `pg_dump` before upgrades and after major workspace changes. Keep the generated `DATA_ENCRYPTION_KEY` consistent with the database backup because it decrypts stored server configuration.

The application container reads users, workspaces, collections, and history from PostgreSQL. A Pod replacement keeps the data through the database volume. The administration configuration, including SMTP and authentication providers, is also stored in PostgreSQL.

## Scaling

Run one application replica with the bundled all-in-one image. The image contains the frontend, backend, Caddy, and administration dashboard in one Pod, and the template uses a single replica model for sessions and in-process application state. Team data remains in PostgreSQL.

Use vertical scaling as the supported path. Raise the Hoppscotch memory limit above `512Mi` when large collections, many open workspaces, or sustained API traffic produce memory pressure. Raise the CPU limit when response latency or CFS throttling increases. Increase the PostgreSQL CPU and memory limits independently, and expand the 1Gi database volume from the Sealos resource card when history, collections, or uploaded content grows.

## Troubleshooting

### Sign-in fails with `email/failed` or `ECONNREFUSED`

Hoppscotch attempted to deliver a magic link and could not reach an SMTP server. Open `/admin`, go to Server Settings, save a reachable SMTP URL, and wait for the automatic restart. Confirm that the cluster can reach the SMTP host and port.

### `/backend/v1/auth/signin` returns 404

Email authentication is disabled or missing from the enabled provider list. Confirm that `VITE_ALLOWED_AUTH_PROVIDERS` includes `EMAIL` in the application environment and in the administration configuration, then save the settings and wait for the restart.

### The magic link reports "Device Identifier not found"

Open the link in the same browser that requested it. A different browser, private window, or cleared local storage removes the device binding. Return to the sign-in page, request a new link, and open it in the original browser.

### `/admin` shows the setup wizard after onboarding

Wait for the server restart to finish, then click **Continue to Dashboard**. Sign in at `/admin` with the administrator email; the first account on a fresh instance receives administrator privileges automatically. Later configuration changes live under Settings in the admin dashboard.

### The application returns 502 after saving settings

Saving Server Settings restarts the application container to apply the new environment. Wait for the Pod to return Ready, typically within a few minutes, then refresh the page. Inspect the application logs and startup probe from Canvas if the Pod remains unavailable.

### The Pod waits for the database or migrations

Inspect the KubeBlocks PostgreSQL Cluster, its connection Secret, and the `pg-init` Job. The database `hoppscotch` must exist before `prisma migrate deploy` runs. Confirm that the PostgreSQL Pod is Ready and the generated Secret exists in the namespace.

### A large request returns HTTP 413

The Ingress accepts request bodies up to 32Mi. Reduce the uploaded payload or raise `nginx.ingress.kubernetes.io/proxy-body-size` in the template and redeploy.

### Getting Help

- [Community Edition self-hosting guide](https://docs.hoppscotch.io/documentation/self-host/community-edition/getting-started)
- [Admin dashboard guide](https://docs.hoppscotch.io/documentation/self-host/community-edition/admin-dashboard)
- [Hoppscotch GitHub Issues](https://github.com/hoppscotch/hoppscotch/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Hoppscotch is released under the [MIT License](https://github.com/hoppscotch/hoppscotch/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
