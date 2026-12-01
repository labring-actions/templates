# Deploy and Host Beaver Habit Tracker on Sealos

Beaver Habit Tracker is a self-hosted habit tracker focused on daily check-ins, streaks, tags, notes, and visual statistics. This Sealos template runs version 0.10.1 as a single StatefulSet with an embedded SQLite database and a persistent 1Gi data volume.

![Beaver Habit Tracker habit overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/beaverhabits/website-screenshot.webp)

## About Hosting Beaver Habit Tracker

Beaver Habit Tracker presents each habit as a row of daily completion cells. A check-in takes one click, while the habit detail page adds a calendar heatmap, completion history, streak views, notes, tags, and ordering controls. The interface is responsive and works well from both desktop and mobile browsers.

The official `daya0576/beaverhabits:0.10.1` image runs a FastAPI application through Gunicorn, with one Uvicorn worker and the NiceGUI interface in the same process. SQLite stores users, habits, check-ins, notes, tags, uploaded note images, preferences, and API tokens. The template mounts one ReadWriteOnce volume at `/app/.user` for the complete application state.

The first account created through `/register` becomes the only account because the template sets `MAX_USER_COUNT=1`. Later visits use `/login`, and the registration entry disappears after the first account exists. The tested profile uses `100m` CPU and `25Mi` memory as requests and `1` CPU and `256Mi` memory as limits.

## Common Use Cases

- **Personal Habit Journal**: Track exercise, reading, medication, chores, or other daily routines from one compact grid.
- **Streak Tracking**: Review completion history and current streaks for each habit on its detail page.
- **Routine Grouping**: Organize related habits with tags and arrange the index in the order that matches the day.
- **Private Self-Hosting**: Keep behavioral history and personal notes on infrastructure you control.
- **Single-User Household Deployment**: Publish one account without exposing an open registration flow.
- **Data Portability**: Export habits as JSON, import an existing export, or generate an API token for external clients.

## Dependencies for Hosting Beaver Habit Tracker

- A Sealos workspace with 1Gi of persistent storage for the application volume.
- A browser for registration, check-ins, habit detail pages, and statistics.
- Optional Gmail SMTP credentials for self-service password reset email.
- Outbound HTTPS access to the current Sealos host for normal browser traffic.
- Outbound TCP access to `smtp.gmail.com:465` when password reset email is enabled.

### Deployment Dependencies

- [Beaver Habit Tracker website](https://beaverhabits.com) - Product overview, hosted demo, and pricing
- [Beaver Habit Tracker repository](https://github.com/daya0576/beaverhabits) - Source code, releases, and issue tracker
- [Release v0.10.1](https://github.com/daya0576/beaverhabits/releases/tag/v0.10.1) - Version used by this template
- [Docker Hub image](https://hub.docker.com/r/daya0576/beaverhabits) - Public container image used by this template
- [Environment variables](https://github.com/daya0576/beaverhabits/wiki/Environment-variables) - Storage, timezone, user limit, and appearance settings
- [API guide](https://github.com/daya0576/beaverhabits/wiki/Beaver-Habit-Tracker-API-How%E2%80%90to-Guide) - Token authentication and habit automation examples
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, and operations

## Implementation Details

**Architecture Components:**

- **Beaver Habit Tracker StatefulSet**: One replica running the FastAPI, Gunicorn, Uvicorn, and NiceGUI application on port `8080`.
- **Application volume**: A 1Gi ReadWriteOnce volume mounted at `/app/.user` for SQLite, NiceGUI browser storage, and all persistent application state.
- **Service**: ClusterIP port `80` forwarding to the application's `http` container port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit, 64k proxy buffers, and 300-second proxy timeouts.
- **App entry**: Opens the generated HTTPS address and sends unauthenticated visitors to the sign-in page.

**Configuration:**

- **Image**: `daya0576/beaverhabits:0.10.1`
- **HTTP port**: `8080`
- **Storage mode**: `HABITS_STORAGE=DATABASE`, using SQLite at `/app/.user/habits.db`
- **Browser storage**: `/app/.user/.nicegui`, created by the official production start script
- **User limit**: `MAX_USER_COUNT=1`; the first registration creates the only account
- **Generated secrets**: `JWT_SECRET`, `NICEGUI_STORAGE_SECRET`, and `RESET_PASSWORD_TOKEN_SECRET`
- **Public URL**: `APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Secure session**: `NICEGUI_SESSION_HTTPS_ONLY=true`
- **Timezone**: `TIME_ZONE=Asia/Shanghai` and `TZ=Asia/Shanghai`
- **Appearance**: `DARK_MODE=false` provides a stable light theme
- **Gunicorn runtime**: `XDG_RUNTIME_DIR=/tmp` keeps the control socket writable for the non-root process
- **Health check**: `GET /health` for startup, readiness, and liveness probes
- **Startup budget**: 36 attempts at 5-second intervals, allowing up to 3 minutes for a cold start
- **Runtime user**: UID `65534`, GID `65534`, with all Linux capabilities dropped and privilege escalation disabled
- **Public route**: `/gui` for the habit dashboard, `/login` for sign-in, and `/health` for health checks

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Beaver Habit Tracker | 100m | 1 | 25Mi | 256Mi | 1Gi |

The final profile passed cold start, first-user registration, habit creation, two days of check-ins, two 60-second navigation rounds, and a Pod rebuild with zero OOMKilled events and zero restarts. The rebuilt Pod retained the account, browser session, custom habit, and both check-ins. CPU averages stayed below `175m`, CFS throttling stayed below 1% after the 1 CPU tier was selected, and observed memory reached about 235Mi under the tested workload.

## Why Deploy Beaver Habit Tracker on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It combines deployment, networking, storage, and operations in one interface:

- **One-Click Deployment**: Create the StatefulSet, persistent volume, Service, HTTPS Ingress, and App entry from one template.
- **Embedded Database**: Run the complete tracker with SQLite, without a separate database cluster.
- **Managed HTTPS**: Receive a public TLS endpoint for the browser interface.
- **Persistent Habit History**: Keep accounts, check-ins, notes, uploaded images, API tokens, and browser sessions on a dedicated volume.
- **Controlled Registration**: Use the first-account rule and generated secrets to keep the deployment single-user by default.
- **Operational Visibility**: Inspect Pods, logs, events, storage, and resource use from Canvas or the Sealos AI dialog.
- **Flexible Resources**: Adjust CPU and memory from the resource card as habit history, notes, and usage grow.

## Deployment Guide

1. Open the [Beaver Habit Tracker template](https://sealos.io/products/app-store/beaverhabits) and click **Deploy Now**.
2. Confirm the generated application name and public host, then submit the deployment.
3. Wait 2-3 minutes for the Pod, persistent volume, Service, Ingress, and TLS certificate to become ready.
4. Open the App card. The first unauthenticated visit opens the sign-in page.
5. Select **Create account**, enter an email address and password, and confirm the password.
6. After registration, the habit dashboard opens with a small sample habit list.
7. Create a habit from the menu, check in for today, and open the habit card to review its history.

## Using Beaver Habit Tracker

The dashboard shows the latest five date columns by default, with today at the right edge. Select a cell below a habit name to mark that day complete, and select it again to clear the record. The heading opens the habit detail page, which includes the monthly calendar, recent completion grid, streak links, and notes.

Use **Add habit** from the menu to create a habit. The add page also supports renaming, starring, sorting, and deleting habits. Habit tags, notes, completion status, and recurrence controls are available from the habit editor and detail views.

The **Tools** menu opens statistics, export, import, settings, and API token pages. The export produces a JSON file named with the current date. The API token page creates a persistent token for external automation and supports later rotation or deletion.

## Signing In and Password Recovery

The first registration creates the only user and signs that browser in automatically. Store the email address and password securely before closing the browser. The sign-in page remains at `/login`, while `/register` returns HTTP 404 after the user limit is reached.

Password recovery sends a reset link based on `APP_URL`. Set `SMTP_EMAIL_USERNAME` to a Gmail address and `SMTP_EMAIL_PASSWORD` to a Google App Password in the StatefulSet environment, then restart the Pod. Select **Forgot password?** on `/login`, enter the registered email, and follow the message sent through `smtp.gmail.com:465`.

The generated `RESET_PASSWORD_TOKEN_SECRET` signs recovery tokens with a one-hour lifetime. Keep the same value across restarts so links issued immediately before a restart remain valid. Use a Gmail App Password instead of the normal account password.

## Data and Persistence

All application state lives under `/app/.user`. `habits.db` contains the user account, habits, check-ins, notes, tags, uploaded note images, preferences, and API tokens. The `.nicegui` subdirectory contains browser-session storage, including the authentication token and interface preferences. Keep the complete directory together when taking a filesystem backup.

The volume survives Pod restarts and template updates within the same Instance. Deleting the Instance removes its StatefulSet, Service, Ingress, and PVC, along with all habit history. For a portable per-user backup, use the JSON export from the Tools menu.

The default 1Gi volume fits a personal habit history with notes and small uploaded images. Review volume usage after adding large note images. Sealos block storage may create a `lost+found` directory at the volume root; keep it in place during backup and restore.

## Scaling

Run Beaver Habit Tracker with one replica. SQLite, the single Gunicorn worker, NiceGUI in-process state, and the ReadWriteOnce volume all rely on one active application process. The template explicitly limits the workload to one replica to keep writes and websocket sessions consistent.

Scale vertically by raising the memory limit from `256Mi` to `512Mi` or higher when many months of history, large note images, or several concurrent browser tabs increase memory pressure. Raise CPU above `1` only when measured usage or CFS throttling requires it. Expand the volume when the stored history and images approach 1Gi.

For team use or workload isolation, deploy separate Beaver Habit Tracker instances with separate volumes and public hosts. This keeps each SQLite database and session store independent.

## Troubleshooting

### The Create Account link is missing

The template creates one user. After that account exists, `/login` hides the registration link and `/register` returns HTTP 404. Sign in with the original email and password. A new deployment with a new volume starts the first-user flow again.

### Forgot Password reports a mail failure

The recovery flow requires Gmail SMTP credentials. Add `SMTP_EMAIL_USERNAME` and `SMTP_EMAIL_PASSWORD` to the StatefulSet, use a Google App Password, confirm `APP_URL` matches the public HTTPS host, and restart the Pod. Verify that the cluster can reach `smtp.gmail.com:465`.

### Gunicorn logs a control server permission error

Gunicorn 26 writes its control socket under the process runtime directory. The template sets `XDG_RUNTIME_DIR=/tmp` so the non-root process can create `/tmp/gunicorn.ctl`. Restore this variable if a custom deployment overrides the environment.

### The Pod is killed for exceeding memory

The validated `256Mi` profile peaks around 235Mi with sample data, a custom habit, notes pages, and repeated navigation. Increase the memory limit to `512Mi` for larger databases, numerous note images, or many simultaneous sessions.

### The page returns HTTP 502 during startup

The Python application needs several seconds to initialize SQLite and NiceGUI. The startup probe allows up to three minutes. Confirm that the PVC is `Bound`, the container is Ready, and `GET /health` returns HTTP 200.

### The habit dashboard shows sample habits

Beaver Habit Tracker seeds every new account with five sample habits and 30 days of example records. Rename, star, or delete them from the add/edit page, then create your own habits.

### The volume fills up

Habit records are small, while note images consume more space. Export JSON for a lightweight backup, remove unneeded images, and expand the 1Gi volume when usage remains high. Keep the full `/app/.user` directory in filesystem backups.

### Getting Help

- [Beaver Habit Tracker wiki](https://github.com/daya0576/beaverhabits/wiki)
- [GitHub issues](https://github.com/daya0576/beaverhabits/issues)
- [Environment variable reference](https://github.com/daya0576/beaverhabits/wiki/Environment-variables)
- [Sealos documentation](https://sealos.io/docs)

## License

Beaver Habit Tracker is released under the [BSD 3-Clause License](https://github.com/daya0576/beaverhabits/blob/v0.10.1/LICENSE). This Sealos template is an independent deployment definition and follows the templates repository license.
