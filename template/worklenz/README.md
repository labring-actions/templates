# Deploy and Host Worklenz on Sealos

Worklenz is an open-source project management platform for planning projects, organizing tasks, tracking time, reporting progress, and collaborating with clients. This Sealos template runs the official Worklenz 3.4.6 frontend, backend, and client portal images with KubeBlocks PostgreSQL, optional private Sealos object storage, optional SMTP, generated HTTPS, and persistent database storage.

![Worklenz website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/worklenz/website-screenshot.webp)

## About Hosting Worklenz

Worklenz gives a team one workspace for projects, tasks, subtasks, priorities, assignees, due dates, files, comments, time logs, reports, and capacity planning. The web interface includes list, board, Gantt, planner, reporting, and client collaboration surfaces. The self-hosted build enables projects, finance, planner, and Client Portal features without a cloud subscription.

This template runs four application workloads: the React frontend, the Express backend, the Client Portal frontend, and an Nginx proxy for the portal. A KubeBlocks PostgreSQL 16.4 cluster stores users, teams, projects, tasks, comments, time entries, portal records, and application settings. Uploads go either to a private Sealos ObjectStorageBucket or to the bundled SeaweedFS service. The default path uses SeaweedFS, which keeps a 1Gi volume and publishes a private S3 endpoint for time-limited attachment URLs.

The first registered account becomes the workspace Owner. There is no preconfigured administrator account. After registration, Worklenz opens `/worklenz/setup` with three steps: Organization, Project, and Invite Team. The backend imports the upstream base schema on first boot, then runs the Worklenz migration runner before the application container starts.

## Common Use Cases

- **Software delivery**: plan sprints, organize backlogs, assign owners, and track work across list, board, Gantt, and planner views.
- **Client projects**: share selected projects with client organizations through a branded Client Portal.
- **Professional services**: track billable work, time estimates, utilization, project finance, and client approvals in one system.
- **Cross-functional teams**: coordinate product, design, engineering, marketing, and operations with shared statuses and reporting.
- **Internal project office**: keep project health, workload, capacity, dependencies, and activity history inside a private deployment.
- **Private collaboration**: run the full project workspace and client portal on Kubernetes with controlled database and object storage.

## Dependencies for Worklenz Hosting

The template creates the frontend, backend, Client Portal, portal proxy, PostgreSQL cluster, schema initialization Job, database migration init container, a private storage backend, Services, Ingresses, and a Sealos App entry. The backend uses the database connection exposed by KubeBlocks. The browser uses the generated HTTPS application host for the UI and API, while attachments use either the Sealos object storage API or the generated SeaweedFS endpoint.

SMTP is optional. Enable it to send team invitations, password reset messages, and six-digit Client Portal sign-in codes. Registration, password login, projects, tasks, time tracking, reporting, and attachments work without SMTP; emailed messages require a reachable standards-compliant SMTP relay.

### Deployment Dependencies

- [Worklenz official website](https://worklenz.com) - Product overview, feature pages, and hosted service
- [Worklenz documentation](https://docs.worklenz.com/en/start/introduction/) - Product guides, project management, reporting, and administration
- [Worklenz GitHub repository](https://github.com/Worklenz/worklenz) - Source code, releases, issues, and community
- [Worklenz Docker setup guide](https://github.com/Worklenz/worklenz/blob/v3.4.6/DOCKER_SETUP.md) - Supported Compose topology, environment variables, upgrades, and backups
- [Worklenz self-hosting guide](https://github.com/Worklenz/worklenz/blob/v3.4.6/SELF_HOSTING.md) - Self-hosted deployment, HTTPS, storage, and operational notes
- [Official Docker Compose file](https://github.com/Worklenz/worklenz/blob/v3.4.6/docker-compose.yml) - PostgreSQL, SeaweedFS, frontend, backend, portal, and migration services
- [Worklenz v3.4.6 release](https://github.com/Worklenz/worklenz/releases/tag/v3.4.6) - Release assets and version notes
- [Worklenz Discord community](https://discord.com/invite/6Qmm839mgr) - Community support and deployment discussion

## Implementation Details

**Architecture Components:**

- **Frontend Deployment**: one replica of `chamikajaycey/worklenz-frontend:3.4.6` on port `5000`. It serves the React application, static assets, and the public entry route `/`.
- **Backend Deployment**: one replica of `chamikajaycey/worklenz-backend:3.4.6` on port `3000`. It serves authentication, project and task APIs, upload presigning and confirmation, Client Portal APIs, and Socket.IO.
- **Backend startup gates**: the `db-wait` init container waits for the imported schema marker or a populated `pgmigrations` table; the `migrate` init container runs `node scripts/compose-migrate.js` before the backend starts.
- **Client Portal Deployment**: the portal frontend runs `chamikajaycey/worklenz-client-portal:3.4.6` on port `5174`. An `nginx-unprivileged` sidecar on port `8080` serves the portal and rewrites the upstream compiled API origin to the public Worklenz application host.
- **Portal ConfigMap**: stores the Nginx configuration used by the proxy sidecar. The proxy forwards the portal page, preserves host and forwarded headers, and replaces the Compose-era `http://backend:3000/api/client-portal` value in JavaScript responses.
- **KubeBlocks PostgreSQL**: one `postgresql` component on PostgreSQL `16.4.0`, with a 1Gi ReadWriteOnce data volume. It stores the application database, users, teams, projects, tasks, time entries, files metadata, and Client Portal state.
- **`pg-init` Job**: runs as UID/GID `999`, creates `worklenz_db` when absent, imports the bundled upstream v3.4.6 base schema into an empty database, and records an idempotent initialization marker.
- **Private Sealos object storage**: when `enable_s3_storage=true`, one private `ObjectStorageBucket` named after the application stores attachments through the Sealos S3-compatible API. The backend receives the endpoint, bucket, and credentials from Sealos object storage Secrets.
- **Bundled SeaweedFS**: when `enable_s3_storage=false`, one SeaweedFS StatefulSet runs `chrislusf/seaweedfs:4.41` on port `8333` with a 1Gi volume at `/data`. A `seaweedfs-init` Job creates the `worklenz-bucket` bucket.
- **SeaweedFS Ingress**: publishes the generated `s3_host` over HTTPS so uploaded objects can be delivered through time-limited presigned URLs. The bucket itself remains private and an unsigned direct object request is rejected.
- **Services**: ClusterIP Services expose the frontend on `5000`, backend on `3000`, Client Portal proxy on `8080`, and SeaweedFS S3 API on `8333`.
- **Application Ingresses**: the root Ingress publishes `/` to the frontend. Backend routes publish `/api`, `/secure`, `/public`, `/csrf-token`, `/uploads`, and `/storage`; a dedicated WebSocket Ingress publishes `/socket` and `/socket.io` with 3600-second timeouts. A separate Ingress publishes the Client Portal host.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated public application URL from the Sealos desktop and Launchpad.
- **Persistence**: PostgreSQL and bundled SeaweedFS use ReadWriteOnce volumes. The three application Deployments are stateless and keep uploaded content in the selected object store.

**Configuration:**

- **Release and images**: Worklenz `3.4.6`; frontend `chamikajaycey/worklenz-frontend:3.4.6`, backend `chamikajaycey/worklenz-backend:3.4.6`, portal `chamikajaycey/worklenz-client-portal:3.4.6`.
- **Supporting images**: PostgreSQL `16.4-alpine3.20`, SeaweedFS `4.41` pinned by digest, AWS CLI `2.27.49`, and `nginxinc/nginx-unprivileged:1.29.5-alpine` pinned by digest.
- **Public application URL**: `https://<app_host>.<Sealos domain>`, used for the UI, API, cookies, CORS, Socket.IO, and Client Portal API callbacks.
- **Public Client Portal URL**: `https://<client_portal_host>.<Sealos domain>`, configured through `CLIENT_PORTAL_HOSTNAME` and the portal Ingress.
- **Default local storage**: `enable_s3_storage=false`; attachments use SeaweedFS at `http://<app-name>-seaweedfs:8333/worklenz-bucket`, with presigned links delivered through `https://<s3_host>.<Sealos domain>`.
- **Managed storage option**: `enable_s3_storage=true`; attachments use a private Sealos bucket and the Sealos object storage external endpoint. The local SeaweedFS StatefulSet, bucket Job, Service, and Ingress remain absent in this mode.
- **Storage credentials**: generated in template defaults for SeaweedFS; Sealos object storage credentials come from `object-storage-key` and the application bucket Secret.
- **Database**: `worklenz_db` on KubeBlocks PostgreSQL, using the generated `<app-name>-pg-conn-credential` Secret and `DB_MAX_CLIENTS=50`.
- **Session security**: 64-character random `SESSION_SECRET`, `COOKIE_SECRET`, and `JWT_SECRET`; secure session cookies; frontend and portal origins added to CORS.
- **SMTP option**: `enable_smtp=false` by default. Set `smtp_host`, `smtp_port`, `smtp_from`, `smtp_user`, and `smtp_password`; set `smtp_secure=true` when the relay expects TLS from the first connection, commonly port `465`.
- **Email use**: invitations, password recovery, and Client Portal one-time sign-in codes require SMTP. The portal code has six digits, expires after ten minutes, and is valid for one use.
- **Runtime mode**: `WORKLENZ_DEPLOYMENT_MODE=self_hosted`, with project finance, planner, and Client Portal entitlements enabled for the workspace.
- **Ports and probes**: frontend `/` on `5000`; backend `/public/health` on `3000`; Client Portal `/auth/login` on `5174`; proxy `/auth/login` on `8080`; SeaweedFS `/cluster/status` on `9333`.
- **Upload path**: the Ingresses accept request bodies up to `32m`. Attachment uploads use an authenticated presigned `PUT`, followed by an application confirmation request; downloads use a time-limited presigned `GET`.
- **WebSocket behavior**: `/socket` and `/socket.io` use the Nginx `WS` backend protocol, HTTP/1.1 upgrades, and 3600-second read and send timeouts.
- **Timezone and identity**: `TZ=Asia/Shanghai`; the backend runs as UID/GID `1000`, the Nginx proxy as UID/GID `101`, and the database init Job as UID/GID `999`.
- **Telemetry**: Worklenz self-hosted builds send an optional installation heartbeat by default. Upstream documents `WORKLENZ_TELEMETRY_ENABLED=false` for installations that need to disable it.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend | 50m | 500m | 25Mi | 256Mi | None |
| Backend | 100m | 1 | 51Mi | 512Mi | None |
| `db-wait` init container | 50m | 500m | 12Mi | 128Mi | None |
| `migrate` init container | 100m | 1 | 51Mi | 512Mi | None |
| Client Portal | 50m | 500m | 25Mi | 256Mi | None |
| Client Portal proxy | 50m | 200m | 12Mi | 128Mi | None |
| PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi ReadWriteOnce PVC |
| `pg-init` Job | 50m | 500m | 25Mi | 256Mi | None |
| SeaweedFS | 50m | 500m | 25Mi | 256Mi | 1Gi ReadWriteOnce PVC |
| `seaweedfs-init` Job | 50m | 500m | 12Mi | 128Mi | None |

Live validation covered first-user registration, the three-step setup, project and task creation, attachment upload and confirmation, a byte-identical download, Client Portal email-code sign-in, the private bucket branch, the bundled SeaweedFS branch, and Pod-replacement persistence. A 60-second sample measured about `1m / 28Mi` for the frontend, `2-4m / 136Mi` for the backend, `1m / 48Mi` for the portal, `7-10m / 203Mi` for PostgreSQL, and `6-7m / 87Mi` for SeaweedFS. Every application Pod was Ready with zero main-container restarts.

## Why Deploy Worklenz on Sealos?

- **Complete project stack**: create the application, database, schema bootstrap, object storage, Services, HTTPS routes, and desktop entry from one template.
- **Persistent workspace state**: keep projects, tasks, time logs, reports, users, and Client Portal records in managed PostgreSQL across Pod replacements.
- **Two storage modes**: start with bundled SeaweedFS or use a private Sealos bucket for durable, externally managed attachment storage.
- **Client collaboration**: publish a separate branded Client Portal with email-code access and project-level sharing controls.
- **Managed HTTPS and WebSocket routing**: use generated TLS hosts for the UI, API, portal, object downloads, and real-time sessions.
- **Kubernetes operations**: inspect Pods, Jobs, logs, volumes, resource cards, and events from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: keep the tested requests small and raise CPU, memory, or volume size when teams, uploads, or reporting demand grows.

## Deployment Guide

1. Open the [Worklenz template](https://sealos.io/products/app-store/worklenz) and click **Deploy Now**.
2. Keep the generated application, Client Portal, and S3 hosts. Choose `enable_s3_storage` and configure SMTP when the workspace needs email delivery.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the initial database import and image pulls can take longer.
4. Open the public application URL after the frontend and backend Deployments become Ready.
5. Click **Sign up**, enter your name, email address, and a password with 8-32 characters, uppercase and lowercase letters, a number, and a supported special character.
6. Complete the setup wizard: enter the Organization name, create or choose the first Project, and optionally invite team members by email.
7. Create a task in the new project, open its detail panel, and add a small attachment to confirm the selected storage path.
8. To use the Client Portal, configure SMTP first, open **Client Portal > Clients**, add a client organization and user, assign projects, and switch the portal on for each shared project.
9. Before production use, expand the PostgreSQL or SeaweedFS volumes when their 1Gi starting capacity approaches the expected data volume.

## Login and Access

The main login page is `https://<app_host>.<Sealos domain>/auth/login`, and registration is at `/auth/signup`. The username is the registered email address. There is no default administrator username or password; the first account registered on a fresh database becomes the Owner.

Registration requires a name, a valid email address, and a password of 8-32 characters containing uppercase and lowercase letters, a number, and one of `@ $ ! % * ? & #`. After registration, the first login opens the Organization, Project, and Invite Team setup wizard. Completing setup creates the workspace and its first project.

The Owner can invite members from the team or project member interface. Email invitations require SMTP; where the interface offers an invitation link, copy and share that link through another secure channel. Invited users sign in or register with the invited email address.

Password recovery starts at `/auth/forgot-password` and sends a reset link through SMTP. Without a working SMTP relay, preserve the Owner password or configure SMTP before production use.

## Using Worklenz

- **Projects**: create projects from templates or a blank project, set status and health, assign members, and open the list, board, Gantt, or planner view.
- **Tasks and subtasks**: add priorities, assignees, due dates, descriptions, labels, dependencies, comments, and attachments.
- **Time tracking**: log work on tasks, use the live timer, record estimates, and review time reports by member or project.
- **Planner and workload**: review scheduled work, team capacity, utilization, and upcoming assignments across projects.
- **Reporting**: inspect project health, task distribution, team progress, time logs, estimated-versus-actual effort, and project profitability.
- **Client Portal**: create client organizations and users, assign visible projects, choose client-visible milestones, tasks, files, and discussions, then publish the branded portal.
- **Client Portal sign-in**: the client enters the email address registered by the project team and receives a six-digit code. The code expires after ten minutes and can be used once.
- **Attachments**: uploads use the configured object store. Download links are time limited and preserve the uploaded bytes.

## Storage, Portal, and Operations

The template supports two attachment backends. With `enable_s3_storage=false`, the bundled SeaweedFS StatefulSet keeps objects on its `/data` volume and serves presigned URLs through the generated S3 hostname. With `enable_s3_storage=true`, Sealos creates a private bucket and the backend uses its S3-compatible endpoint. In both modes, the object itself remains private and the browser receives a time-limited signed URL through the application flow.

PostgreSQL contains the authoritative workspace state. The `pg-init` Job imports the upstream base schema only when the database has no Worklenz schema marker or migration history. The backend `migrate` init container then applies current migrations on each cold start. Preserve the database and its connection Secret during upgrades.

For a consistent backup, snapshot the PostgreSQL cluster and the selected attachment backend together. With SeaweedFS, include the complete `/data` volume. With Sealos object storage, include the bucket contents. Restore matching database and object versions so attachment metadata continues to point to existing objects.

SMTP controls every emailed workflow. Configure a valid sender, host, port, and credentials, then confirm the relay accepts the sender domain. Use `smtp_secure=true` for implicit TLS on port `465`; use `false` with STARTTLS on port `587` when the relay supports it.

## Scaling

The template pins each application workload to one replica and sets the Sealos minimum and maximum replica counts to `1`. The current single-replica backend topology coordinates attachments, Socket.IO events, and database migrations without a shared cache or cross-replica socket adapter. PostgreSQL runs one KubeBlocks component. Horizontal scaling requires an application-level review, shared Socket.IO state, and database testing beyond this template's validated topology.

The supported path is vertical scaling. Adjust CPU and memory from the Workload resource card, then verify the backend health endpoint and a real project page. The tested limits are `500m/256Mi` for the frontend and Client Portal, `1/512Mi` for the backend and migration container, `500m/512Mi` for PostgreSQL, and `500m/256Mi` for SeaweedFS. Increase the backend memory limit to `1024Mi` for large projects, many concurrent socket clients, bulk imports, or heavy reporting; increase PostgreSQL memory before raising its connection count.

The database starts with a 1Gi ReadWriteOnce volume and SeaweedFS starts with a 1Gi ReadWriteOnce volume. PostgreSQL growth follows tasks, comments, time entries, activity, portal records, and report history. SeaweedFS growth follows attachment content. Expand the relevant claim before the volume approaches capacity, and confirm the StatefulSet returns to Ready after the resize.

## Troubleshooting

### The signup form rejects the password

Registration requires 8-32 characters with at least one uppercase letter, one lowercase letter, one number, and one character from `@ $ ! % * ? & #`. Enter the password in both fields and check that the browser or password manager did not add unsupported characters.

### Registration succeeds but the setup wizard never opens a project

Check the backend and database Jobs first:

```bash
kubectl get pods,jobs -n <namespace> -l app=<app-name>
kubectl logs -n <namespace> job/<app-name>-pg-init
kubectl logs -n <namespace> deploy/<app-name>-backend -c migrate
kubectl logs -n <namespace> deploy/<app-name>-backend -c <app-name>-backend
```

The `pg-init` Job must complete before the backend migration container can succeed. If the Job reports a connection error, inspect the KubeBlocks PostgreSQL Cluster and its connection Secret. Preserve the database volume while correcting the database or migration failure.

### Login works but password-reset or invitation email does not arrive

Set `enable_smtp=true`, provide the relay host, port, sender, username, and password, and redeploy the application. For port `465`, enable `smtp_secure`; for STARTTLS relays, leave it disabled and confirm the port and TLS policy. Review the backend log for SMTP authentication, sender rejection, timeout, or TLS errors. Test the same credentials with the provider's SMTP diagnostic if available.

### The Client Portal does not send a sign-in code

Email code delivery requires SMTP and an active Client Portal user. Confirm the client user's email, active status, and project access under **Client Portal > Clients** and **Client Portal > Projects**. Check the spam folder and the backend SMTP log. A valid code is six digits and expires after ten minutes; request a new code after that window.

### An attachment upload or download fails

For the default storage mode, confirm the `seaweedfs-init` Job completed, the SeaweedFS Pod is Ready, the `/data` claim is Bound, and the generated S3 Ingress returns a TLS response. For Sealos object storage, confirm the private `ObjectStorageBucket` exists and the backend has the `object-storage-key` and application bucket Secrets. Check that the file is below the `32m` request-body limit and that the presigned upload URL has not expired.

### The public page returns HTTP 502 after startup

Inspect the frontend, backend, `db-wait`, and `migrate` container logs. The backend waits for the base schema marker and a completed migration pass. A database restart, failed migration, or missing connection Secret can keep the backend unavailable. Confirm the PostgreSQL Cluster is Ready and the `<app-name>-pg-conn-credential` Secret is present, then restart the backend Deployment after the database recovers.

### Real-time updates disconnect or the task board stops refreshing

Keep the dedicated `/socket` and `/socket.io` Ingress on the `WS` backend protocol with 3600-second read and send timeouts. A custom proxy in front of Sealos must forward `Upgrade` and `Connection` headers and preserve those paths. Sign in again after changing the public application host or rotating session Secrets.

### The backend is terminated with `OOMKilled`

The tested backend limit is `512Mi`, with an idle-plus-project sample around `136Mi`. Large imports, many concurrent users, reporting exports, or long socket sessions can raise memory use. Increase the backend limit to `1024Mi`, then verify the health endpoint and a project page:

```bash
kubectl describe pod -n <namespace> -l app=<app-name>-backend
kubectl rollout status -n <namespace> deployment/<app-name>-backend
```

### Getting Help

- [Worklenz documentation](https://docs.worklenz.com/en/start/introduction/)
- [Worklenz Docker setup](https://github.com/Worklenz/worklenz/blob/v3.4.6/DOCKER_SETUP.md)
- [Worklenz self-hosting guide](https://github.com/Worklenz/worklenz/blob/v3.4.6/SELF_HOSTING.md)
- [Worklenz GitHub issues](https://github.com/Worklenz/worklenz/issues)
- [Worklenz releases](https://github.com/Worklenz/worklenz/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

Worklenz is distributed under the [GNU Affero General Public License v3.0](https://github.com/Worklenz/worklenz/blob/v3.4.6/LICENSE). This Sealos template is distributed under the templates repository license.
