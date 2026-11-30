# Deploy and Host Leantime on Sealos

Leantime is an open-source project management system designed for neurodivergent teams and anyone who wants a focused workspace for projects, tasks, goals, ideas, timesheets, and collaboration. This Sealos template runs Leantime 3.17.0 with a managed MySQL database, four persistent application volumes, and a public HTTPS address.

![Leantime dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/leantime/website-screenshot.webp)

## About Hosting Leantime

Leantime runs as a single StatefulSet replica on container port `8080`. The container starts nginx, PHP-FPM, and the Leantime scheduler through Supervisor. A KubeBlocks ApeCloud MySQL 8.0.30 cluster stores users, projects, tasks, milestones, goals, timesheets, and application settings.

The template creates the `leantime` database with a MySQL init Job, injects the generated database credentials from the KubeBlocks Secret, and persists uploads, installed plugins, and log storage on four 1Gi volumes. Sealos provides a public HTTPS hostname through Ingress and an App entry for the workspace.

The first visit creates the administrator account through Leantime's `/install` page. Leantime 3.17.0 immediately continues into a one-time account setup flow where you choose the administrator password and complete the initial preferences. The application then opens the My Work dashboard.

## Common Use Cases

- **Project planning**: Organize projects, milestones, task boards, goals, and dependencies in one workspace.
- **Small-team delivery**: Give each teammate a focused view of assigned work, due dates, priorities, and progress.
- **Personal task management**: Run a private board for daily tasks, routines, ideas, and time tracking.
- **Client or product workspaces**: Separate internal projects, client work, and product initiatives with controlled project access.
- **Idea and goal tracking**: Capture ideas, define goals, and connect them with the tasks that move work forward.

## Dependencies for Leantime Hosting

- A Sealos workspace with capacity for one Leantime replica, one MySQL cluster, and four application volumes.
- A modern browser for installation, onboarding, project management, and file uploads.
- Network access to Docker Hub for the `leantime/leantime:3.17.0` and `mysql:8.0.30` images.
- Outbound SMTP access when you enable email invitations, notifications, or password reset messages.

### Deployment Dependencies

- [Leantime website](https://leantime.io) - Product overview, feature tour, and pricing
- [Leantime documentation](https://docs.leantime.io) - Installation, administration, user, and developer guides
- [Leantime GitHub repository](https://github.com/Leantime/leantime) - Source code, releases, and issue tracker
- [Leantime Docker image](https://hub.docker.com/r/leantime/leantime) - Container tags and image documentation
- [Leantime environment variables](https://github.com/Leantime/leantime/blob/v3.17.0/config/sample.env) - Supported runtime configuration names
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Leantime StatefulSet**: One replica running nginx, PHP-FPM, and `php bin/leantime schedule:work` on container port `8080`.
- **MySQL Cluster**: KubeBlocks ApeCloud MySQL `ac-mysql-8.0.30-1` with one replica, a 1Gi data volume, and generated connection credentials.
- **MySQL init Job**: Waits for MySQL, then creates the `leantime` database with `utf8mb4` and `utf8mb4_unicode_ci`.
- **Application volumes**: Four 1Gi ReadWriteOnce claims mounted at `/var/www/html/public/userfiles`, `/var/www/html/userfiles`, `/var/www/html/app/Plugins`, and `/var/www/html/storage/logs`.
- **Service**: ClusterIP port `80` forwarding to the named `http` container port.
- **Ingress**: Sealos-managed HTTPS hostname with a 32Mi request-body limit, enlarged header buffers, 300-second proxy timeouts, and static-asset caching.
- **App entry**: Opens Leantime at `/`; a fresh instance without users leads to `/install`.
- **Health endpoint**: `GET /health` returns `200 application/json` and drives startup and readiness; the liveness probe uses the TCP port.

**Configuration:**

- **Image**: `leantime/leantime:3.17.0`
- **Container port**: `8080`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Application URL variable**: `LEAN_APP_URL` receives the generated HTTPS address for links, cookies, and redirects.
- **Database connection**: `LEAN_DB_HOST`, `LEAN_DB_PORT`, `LEAN_DB_USER`, `LEAN_DB_PASSWORD`, and `LEAN_DB_DATABASE` read the KubeBlocks connection Secret and use the `leantime` database.
- **Session secret**: `LEAN_SESSION_PASSWORD` receives a generated 64-character value and remains stable for the life of the deployment.
- **Session policy**: `LEAN_SESSION_SECURE=true` requires HTTPS, and `LEAN_SESSION_EXPIRATION=480` keeps a session for 480 minutes.
- **Locale and timezone**: `LEAN_SITENAME=Leantime`, `LEAN_LANGUAGE=en-US`, `LEAN_DEFAULT_TIMEZONE=Asia/Shanghai`, and `TZ=Asia/Shanghai`.
- **Telemetry and logs**: `LEAN_ALLOW_TELEMETRY=false` disables usage telemetry; `LEAN_LOG_CHANNELS=stderr` sends application logs to the Pod log.
- **Runtime user**: The Pod runs as UID/GID `1000` with `fsGroup: 1000`, `runAsNonRoot: true`, the `RuntimeDefault` seccomp profile, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.
- **Health checks**: Startup and readiness call `GET /health`; the startup probe allows 300 seconds, readiness runs every 10 seconds, and liveness checks TCP every 30 seconds.
- **First-boot behavior**: `/install` creates the database schema and the first user, then redirects into account setup and onboarding.
- **Email delivery**: The template ships without SMTP credentials. Leantime uses PHP `mail()` until SMTP environment values are added, so invitations and password reset messages require SMTP configuration.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Leantime | 50m | 500m | 51Mi | 512Mi | 4 x 1Gi |
| mysql-init (Job) | 50m | 500m | 12Mi | 128Mi | - |
| MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi |

A fresh deployment completed installation, onboarding, email and password login, project creation, task creation, avatar upload, logout and login, and Pod rebuild checks with zero application restarts. A 60-second authenticated navigation window across the dashboard, Project Hub, Kanban, project settings, and company settings peaked at `235MiB` of container memory. The `512Mi` limit provides the next stable tier for PHP-FPM workers and 32MiB uploads; `256Mi` leaves insufficient burst headroom.

## Why Deploy Leantime on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It packages the application, database, storage, HTTPS entry, and operations surface into one deployment flow:

- **One-click deployment**: Create Leantime, MySQL, four persistent volumes, Service, Ingress, and the App entry from one template.
- **Managed database**: Use a KubeBlocks MySQL cluster with generated credentials and a database initialization Job.
- **Persistent work data**: Keep uploads, plugins, logs, projects, and tasks across Pod restarts.
- **Public HTTPS**: Publish the workspace on a generated Sealos hostname with automatic certificate management.
- **Resource control**: Inspect and adjust CPU, memory, and storage from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: Start with the tested profile and increase resources as the team and stored files grow.

## Deployment Guide

1. Open the [Leantime template](https://sealos.io/products/app-store/leantime) and click **Deploy Now**.
2. Keep the generated application name and hostname, and deploy with the default 1Gi volumes.
3. Wait 2-3 minutes for the MySQL cluster, database initialization Job, Leantime Pod, and HTTPS certificate to become ready.
4. Open the generated Leantime URL. A fresh deployment opens the **Installation** page.
5. Enter the administrator email, first name, last name, and company name, then click **Install**.
6. Continue into **Setting Account Details**, enter the display name, role or title, and a password of at least eight characters with uppercase, lowercase, numeric, and special characters.
7. Complete the Theme, Personalization, and Routine steps, then click **Complete Sign up**. Leantime opens the My Work dashboard.
8. Create a project from **Project Hub** and add tasks from the project Kanban board.

### Access and First Login

The first administrator signs in with the email address entered on the Installation page and the password chosen during account setup. The one-time setup flow runs immediately after `/install`; complete it before closing the browser. The setup URL is tied to the installation session, and this template has no SMTP credentials for re-sending the invitation.

Later sign-ins use `/auth/login`. Sessions last 480 minutes and are stored inside the application container, so a Pod restart requires signing in again while all projects, tasks, and uploaded files remain available.

Create additional teammates from the Company or Project Team views. Email invitations require SMTP configuration. Add the official `LEAN_EMAIL_USE_SMTP`, `LEAN_EMAIL_SMTP_HOSTS`, `LEAN_EMAIL_SMTP_PORT`, `LEAN_EMAIL_SMTP_USERNAME`, `LEAN_EMAIL_SMTP_PASSWORD`, `LEAN_EMAIL_SMTP_SECURE`, and `LEAN_EMAIL_RETURN` environment values to the StatefulSet, then restart the Pod.

Password recovery uses `/auth/resetPw` and sends a reset link by email. Configure SMTP before relying on self-service recovery. For a fresh deployment where the administrator password has not been set and the setup link is lost, delete and redeploy the instance, then complete account setup immediately.

## Scaling

This template runs one Leantime replica because the application uses ReadWriteOnce volumes for uploads, plugins, and logs, and one in-container scheduler processes reminders, webhooks, and email queues. The single replica supports multiple teams, projects, and concurrent browser sessions.

Scale vertically from the Leantime StatefulSet resource card. Increase CPU when page rendering or uploads sustain throttling, and increase memory when PHP-FPM workers, uploaded files, or installed plugins raise the working set. Adjust the MySQL component resources independently from the KubeBlocks cluster card.

Expand the four 1Gi application volumes when user files, plugin packages, or retained logs approach capacity. Expand the MySQL volume as the project database grows. Horizontal scaling requires shared session storage, a shared plugin and upload backend, and a single scheduler deployment; the shipped template keeps one application replica for predictable self-hosted operation.

## Troubleshooting

### The Installation page logs missing `zp_user` tables

Before the first installation, Leantime queries the empty `leantime` database and logs `Table 'leantime.zp_user' doesn't exist`. This is expected on a fresh deployment. Open `/install`, create the administrator, and confirm that the schema is created. The error stops after installation completes.

### Email invitations or password resets fail

The Pod log reports `production.ERROR: Could not instantiate mail function.` when Leantime tries to send mail through PHP `mail()` without an SMTP server. Add the `LEAN_EMAIL_USE_SMTP` and SMTP settings to the StatefulSet environment, restart the Pod, and send a test invitation. Until SMTP is configured, create users directly in the Leantime interface and manage passwords during account creation.

### The setup link is lost before the administrator password is set

The Leantime 3.17.0 setup flow starts immediately after installation and sets the administrator password. When the link is lost on a fresh deployment, delete the instance and deploy it again, then complete the setup flow before closing the browser. On an instance with existing data, configure SMTP first and use the Forgot Password flow, or reset the credential from a controlled database maintenance procedure.

### The Leantime Pod restarts or reports database connection errors

Check the `leantime-<id>-mysql` cluster and the `leantime-<id>-mysql-init` Job together. The application can start before MySQL accepts connections, so wait for the cluster to report `Running` and the Job to report `1/1 Completed`. Review the Secret `leantime-<id>-mysql-conn-credential` when the Pod cannot resolve the host, user, or password.

### The Pod becomes ready before the Installation page works

The `/health` endpoint verifies the web runtime while the database schema is created only by `/install`. Refresh the page after the MySQL init Job completes, and check the Job log when the database remains absent. The init Job creates the database itself; Leantime creates the tables during installation.

### An upload or plugin install fails

Check the four mounted paths and the available space in each volume. The Ingress allows request bodies up to 32Mi. Uploaded project avatars are stored under `/var/www/html/userfiles`, public user files under `/var/www/html/public/userfiles`, plugins under `/var/www/html/app/Plugins`, and logs under `/var/www/html/storage/logs`. Expand the affected claim before it reaches 1Gi.

### Getting Help

- [Leantime documentation](https://docs.leantime.io)
- [Leantime installation guide](https://docs.leantime.io/getting-started/installation/)
- [Leantime GitHub issues](https://github.com/Leantime/leantime/issues)
- [Leantime Docker image](https://hub.docker.com/r/leantime/leantime)
- [Sealos documentation](https://sealos.io/docs)

## License

Leantime is released under the [GNU Affero General Public License v3.0](https://github.com/Leantime/leantime/blob/v3.17.0/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Leantime project. This Sealos template is distributed under the templates repository license.
