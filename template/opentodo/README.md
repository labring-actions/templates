# Deploy and Host OpenTodo on Sealos

OpenTodo is a self-hosted, local-first task and project manager for personal lists, shared projects, and small teams. It provides offline sync, natural-language capture, CalDAV, a REST API, and an MCP endpoint from one Go server and one persistent data directory.

![OpenTodo self-hosted task manager](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/opentodo/website-screenshot.webp)

## About Hosting OpenTodo

OpenTodo combines the web application, REST API, live sync stream, background jobs, SQLite database, attachments, audit log, and optional integrations in one `ghcr.io/opentodoapp/opentodo` container. The image runs as an unprivileged user and keeps all durable state below `/data`, making the deployment portable across restarts and image upgrades.

This template runs one StatefulSet with a 1Gi ReadWriteOnce volume at `/data`. The ClusterIP Service publishes port `80` to the application on port `8080`, and the Ingress provides the generated HTTPS address with a `32m` request-body limit, larger header buffers, 300-second proxy timeouts, and static-asset caching.

The first owner is created from the public setup screen. `OPENTODO_SETUP_CODE=required` protects that first boot with a one-time code printed in the Pod log. Public registration stays closed, so additional people join through invitation links created by the owner.

## Common Use Cases

- **Personal Task Management**: Keep Inbox, Today, Upcoming, Anytime, and Calendar views in one private workspace.
- **Shared Household Lists**: Share projects with family members and assign tasks without sending task data to a hosted service.
- **Small-Team Projects**: Use list, board, and timeline views with sections, deadlines, priorities, labels, comments, and progress.
- **Natural-Language Capture**: Enter phrases such as “Book the plumber friday 10am #Home p1” and let Quick Add extract the date, project, and priority.
- **Calendar and Automation Workflows**: Connect CalDAV clients or call the REST API from scripts, CI jobs, and internal tools.
- **Local-First Access**: Keep working offline in the web app and synchronize changes when the server is reachable.

## Dependencies for OpenTodo Hosting

This deployment needs a Sealos workspace with at least 128Mi of memory, 1Gi of persistent storage, and outbound access to GitHub Container Registry for the pinned image. The template creates the StatefulSet, data volume, ClusterIP Service, HTTPS Ingress, TLS certificate, public hostname, and Sealos App entry.

OpenTodo stores its data in SQLite on the included volume. SMTP, IMAP email capture, Google or Microsoft calendar sync, and external object storage are optional upstream integrations. The default deployment needs no external database, cache, or object-storage bucket.

### Deployment Dependencies

- [OpenTodo official site](https://open-todo.app/) - Product overview, feature tour, downloads, and hosted demo
- [OpenTodo documentation](https://open-todo.app/docs/) - Installation, administration, API, sync, and feature guides
- [Docker self-hosting guide](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/docker.md) - Setup code, reverse proxy, user management, recovery, and updates
- [Configuration reference](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/configuration.md) - Environment variables, defaults, email, backups, and feature presets
- [Kubernetes and Helm guide](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/kubernetes.md) - Upstream cluster, storage, ingress, and Helm guidance
- [REST API guide](https://open-todo.app/docs/api/) - Authentication, projects, tasks, sync, audit, and administration endpoints
- [CalDAV guide](https://open-todo.app/docs/caldav/) - Calendar app setup, app passwords, and task mapping
- [GitHub repository](https://github.com/OpenTodoApp/OpenTodo) - Source code, releases, and issue tracker
- [Container image](https://github.com/OpenTodoApp/OpenTodo/pkgs/container/opentodo) - Published `linux/amd64` and `linux/arm64` images
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **OpenTodo StatefulSet**: One replica running `ghcr.io/opentodoapp/opentodo:1.16.0` on port `8080`, serving the browser UI, REST API, live sync stream, health endpoint, and optional CalDAV and MCP routes.
- **Persistent data volume**: A 1Gi ReadWriteOnce volume mounted at `/data` for the SQLite database, attachments, audit records, application secrets, and backup archives.
- **Service**: A ClusterIP Service on port `80` forwarding to the container's named `http` port `8080`.
- **Ingress**: A root-path HTTPS Ingress for the generated Sealos host with a `32m` request-body limit, 64KiB buffer settings, 300-second proxy read and send timeouts, and 30-day caching for static assets.
- **App entry**: A Sealos desktop link to the generated OpenTodo URL.
- **Generated public origin**: `OPENTODO_BASE_URL` uses the generated HTTPS host, so secure cookies, WebAuthn, invitation links, API links, and external integrations use the public address.
- **First-owner bootstrap**: The server prints a one-time setup code while no owner exists; the setup screen creates the owner and discards the code.
- **Closed registration**: `OPENTODO_ALLOW_SIGNUP=false` keeps public registration closed; the owner adds people through invitation links.
- **Runtime security**: The Pod runs as non-root UID/GID `65532`, disables service-account token mounting, drops all Linux capabilities, disables privilege escalation, and uses the `RuntimeDefault` seccomp profile.

**Configuration:**

- **Image**: `ghcr.io/opentodoapp/opentodo:1.16.0`
- **Ports**: Application port `8080`, Service port `80`, and HTTPS Ingress on the generated host
- **Public routes**: `/` for the web app, `/healthz` for health, `/api/v1/` for the REST API, `/api/v1/openapi.json` for the OpenAPI description, and `/api/v1/sync/events` for live updates
- **Server settings**: `OPENTODO_ADDR=:8080`, `OPENTODO_DATA_DIR=/data`, `OPENTODO_BASE_URL=https://<generated-host>`, `OPENTODO_LOG_LEVEL=info`, and `TZ=UTC`
- **Account bootstrap**: `OPENTODO_SETUP_CODE=required`, `OPENTODO_ALLOW_SIGNUP=false`, and `OPENTODO_SESSION_DAYS=90`
- **Persistence**: `/data` holds `opentodo.db`, attachments, backups, integration secrets, and audit data; the template allocates 1Gi
- **Health checks**: Startup, readiness, and liveness probes call `/healthz`; the startup window allows 300 seconds for image pull and database initialization
- **Runtime user**: UID/GID `65532`, `fsGroup: 65532`, and `fsGroupChangePolicy: OnRootMismatch`
- **Ingress request limit**: `nginx.ingress.kubernetes.io/proxy-body-size: 32m`; raise it when larger task attachments are required
- **Optional features**: CalDAV and MCP are off until the owner enables them in Settings; SMTP and IMAP email capture use upstream environment variables or owner settings

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenTodo | 50m | 500m | 12Mi | 128Mi | 1Gi data |

On a fresh Sealos instance, the Pod completed first-owner setup, natural-language task capture, project creation, Upcoming and Settings navigation, and a Pod replacement with zero restarts. Two 60-second mixed UI and API runs returned HTTP 200 for all 189-196 requests; CPU stayed at or below about `14m` and memory peaked at `32Mi`. The 128Mi limit keeps four times the measured memory headroom, and the 500m CPU tier preserves startup headroom.

## Why Deploy OpenTodo on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying OpenTodo on Sealos gives you:

- **One-Click Private Task Management**: Create the application, SQLite volume, Service, HTTPS endpoint, and App entry from one template.
- **Automatic HTTPS**: Reach the web app, REST API, CalDAV, MCP, and live sync stream through a managed public hostname and certificate.
- **Persistent Local-First State**: Keep the owner account, projects, tasks, attachments, audit records, and settings across Pod replacement.
- **Secure First Boot**: Use the one-time setup code to claim the owner account before exposing the instance.
- **Invite-Based Collaboration**: Keep public registration closed and add trusted people with single-use invitation links.
- **Resource Visibility**: Inspect the Pod, logs, events, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Growth**: Adjust CPU, memory, and persistent storage from the application resource view as projects, attachments, or backups grow.

## Deployment Guide

1. Open the [OpenTodo template](https://sealos.io/products/app-store/opentodo) and click **Deploy Now**.
2. Review the generated application name and public host, then submit the deployment. The template requires no credential input.
3. Wait for the StatefulSet to become ready, typically in 2-3 minutes while the image pulls and the SQLite database initializes.
4. Open the generated URL. If the setup screen asks for a setup code, open the Pod logs in Canvas and copy the value printed by the `setup_code` log line.
5. Enter the setup code, owner name, email address, and password to create the first account. The code is consumed when the owner is created.
6. Add a project, create a few tasks, and open **Upcoming** to confirm that dates and priorities appear in the expected views.
7. Use **Settings → People → Users and invitations** to create invitation links for additional accounts.

### Login and Access

The first account created on a fresh instance becomes the owner. Sign in at `https://<generated-host>/` with that email address and password. The setup code is a one-time bootstrap credential, and a restart before setup prints a fresh code. Once the owner exists, the setup code has no effect.

Public registration stays closed. The owner can create invitation links, promote trusted users to admins, deactivate accounts, create password reset links, or transfer ownership from **Settings → People**. Every account can change its own password from **Settings → Account → Security → Password**.

If the owner password is lost, run the upstream recovery command inside the Pod and open the printed single-use link:

```bash
kubectl exec -n <namespace> <opentodo-pod> -- /opentodo reset-owner-password
```

The command reads the existing `/data` volume, works while the server is running, signs the owner out everywhere, and records `password.reset_issued` in the audit log. Keep namespace access restricted because shell access to the Pod is the proof of ownership.

### Tasks, Projects, and Natural-Language Capture

The main navigation includes **Inbox**, **Today**, **Upcoming**, **Anytime**, and **Calendar**. Projects support list, board, and timeline views, with sections, deadlines, priorities, labels, comments, attachments, and shared members.

Quick Add accepts natural-language phrases in nine languages. For example, `Book the plumber friday 10am #Home p1` creates a task with the due date, the `Home` project, and priority `1`. The parsed result is shown before saving so the date, project, and priority can be adjusted.

Deleted tasks and projects remain in the Trash for 30 days by default. The owner can change the retention period or empty the Trash from Settings.

### REST API, OpenAPI, and CalDAV

Every instance serves the REST API below `/api/v1/`. Create an API token in **Settings → Integrations → API tokens** and send it as a Bearer token:

```bash
curl -H "Authorization: Bearer <api-token>" \
  https://<generated-host>/api/v1/projects
```

The complete OpenAPI 3.1 description is available without authentication at `https://<generated-host>/api/v1/openapi.json`. The live update stream is `/api/v1/sync/events`.

CalDAV is off by default. Enable **Settings → Integrations → Calendar apps (CalDAV)**, then create an app password for each device. Calendar apps use `https://<generated-host>/dav/` with the account email and the `otap_...` app password. The MCP endpoint at `/mcp` is also off until the owner enables it and creates an API token for the assistant.

### Storage, Backups, and Upgrades

The 1Gi volume at `/data` contains the SQLite database, attachments, audit records, application secrets, and local backup archives. Copy or snapshot the complete volume for a manual backup, or enable scheduled backups in **Settings → Server → Backups** with local, S3-compatible, or WebDAV storage.

For a consistent manual copy, stop the workload before copying the volume. Preserve the entire directory so the database, attachments, and generated secrets stay together. Upstream releases apply database migrations at startup, so back up the volume before changing the image tag.

## Scaling

Run one OpenTodo replica with this template. SQLite provides a single local writer, and the ReadWriteOnce volume keeps all projects, tasks, attachments, audit records, and settings on one Pod. The supported scaling path is vertical: raise CPU and memory limits from the Sealos application resource view when concurrent users, sync streams, API traffic, or imports increase.

Increase the persistent volume when attachments, audit history, or backup archives approach 1Gi. Keep the volume bound for the deployment lifetime because deleting the instance also removes the application state. For horizontal scaling, use the upstream Kubernetes and Helm guidance with shared storage and a deployment design that preserves a single writer for SQLite and background jobs.

## Troubleshooting

### The setup screen asks for a setup code

Open the Pod log and find the line containing `setup_code`. Enter the code with or without dashes; it works once and creates the owner. If the Pod restarted before setup, use the newest code from the current container log. On an instance with an existing owner, the setup screen is no longer part of the account flow.

### The Pod cannot write to the data volume

The image runs as UID/GID `65532`. Confirm that the PVC is `Bound`, then keep `fsGroup: 65532` and `fsGroupChangePolicy: OnRootMismatch` in the Pod security context. A volume created by another workload with different ownership needs an administrative ownership reset before OpenTodo can initialize `/data`.

### Login redirects back with “cross-site request rejected”

`OPENTODO_BASE_URL` must match the hostname used in the browser. When changing `app_host`, update the environment value, the Ingress host, and the TLS host together. A mismatch produces a host refusal even when the certificate and Service are healthy.

### Invitations or password reset emails do not arrive

This template starts without SMTP. Create invitation and password reset links in the owner settings and share them directly, or configure `OPENTODO_SMTP_*` and restart the Pod. Outgoing email also depends on the public `OPENTODO_BASE_URL` so the links use the correct origin.

### Live updates stop behind another proxy

The app keeps `/api/v1/sync/events` open as a server-sent event stream. The bundled Ingress settings are sufficient for live updates. An additional proxy should disable response buffering and keep read timeouts above 25 seconds so the heartbeat can pass through.

### A large attachment is rejected

The Ingress accepts request bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` for larger attachments and confirm that `/data` has enough free space. Upstream attachment limits can also be adjusted by the owner in **Settings → Server → Attachments**.

### The Pod is OOM-killed during imports or backups

Imports, backup compression, and large attachment operations can raise memory use above the idle working set. Raise the memory limit from the resource card, run one large operation at a time, and keep the volume below its capacity so temporary files have space.

### Getting Help

- [OpenTodo documentation](https://open-todo.app/docs/)
- [Docker self-hosting guide](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/docker.md)
- [Configuration reference](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/configuration.md)
- [Kubernetes and Helm guide](https://github.com/OpenTodoApp/OpenTodo/blob/main/docs/self-hosting/kubernetes.md)
- [OpenTodo GitHub Issues](https://github.com/OpenTodoApp/OpenTodo/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

OpenTodo is released under the [GNU Affero General Public License v3.0](https://github.com/OpenTodoApp/OpenTodo/blob/main/LICENSE). This Sealos template is an independent deployment definition distributed under the templates repository license.
