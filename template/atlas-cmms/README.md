# Deploy and Host Atlas CMMS on Sealos

Atlas CMMS is a self-hosted computerized maintenance management system for work orders, preventive maintenance, assets, spare parts, requests, purchase orders, meters, teams, and maintenance analytics. This Sealos template runs the official Atlas CMMS 1.9.0 backend and frontend, nginx, KubeBlocks PostgreSQL 16.4, bundled MinIO-compatible object storage, a public HTTPS endpoint, and a measured resource profile.

![Atlas CMMS official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/atlas-cmms/website-screenshot.webp)

## About Hosting Atlas CMMS

Atlas CMMS gives maintenance teams a browser workspace for planning work, assigning technicians, recording asset history, managing stock, scheduling preventive tasks, reviewing requests, and measuring maintenance performance. The application serves web and mobile clients, with the mobile app connecting to the same backend through the public `/api` route.

This template creates five application components: one nginx entry Deployment, one React frontend Deployment, one Spring Boot API Deployment, one MinIO-compatible StatefulSet, and one KubeBlocks PostgreSQL Cluster. It also creates four application Services, two 1Gi ReadWriteOnce volumes, a root HTTPS Ingress, and a Sealos App entry. nginx routes `/` to the frontend, `/api/` to the backend, and `/storage/` to the object store.

The deployment runs the community edition with email, SSO, LDAP, and cloud billing features disabled. The first registered account becomes the organization administrator. Work orders, assets, locations, spare parts, users, and settings are stored in PostgreSQL; object data uses the private `atlas-bucket` in the bundled object store. File attachments and selected branding capabilities require an Atlas CMMS commercial license.

## Common Use Cases

- **Facility maintenance**: track buildings, equipment, requests, inspections, and recurring maintenance work.
- **Manufacturing maintenance**: manage machinery, production assets, spare parts, downtime, and technician assignments.
- **Field service operations**: create work orders, assign teams or vendors, and review completion history from web or mobile clients.
- **Preventive maintenance programs**: schedule recurring work, checklists, and asset-specific maintenance plans.
- **Inventory control**: monitor parts, minimum quantities, locations, costs, purchase orders, and stock consumption.
- **Maintenance reporting**: review work-order compliance, asset reliability, labor, cost trends, and operational dashboards.

## Dependencies for Atlas CMMS Hosting

The template supplies all runtime components, persistent storage, generated credentials, internal networking, HTTPS routing, health probes, and tested resource requests and limits. A Sealos namespace needs capacity for five long-running Pods, up to `4.5` CPU and about `2.3Gi` memory in declared limits, and `2Gi` persistent storage.

Core maintenance functions work without external services. Google Maps, Google Analytics, Sentry, Clarity, SMTP, SendGrid, OAuth2 SSO, LDAP, Paddle billing, and commercial branding are disabled or unconfigured. The mobile application can connect through the public URL and `/api` path. Atlas CMMS commercial licensing is separate from the AGPL community deployment.

### Deployment Dependencies

- [Atlas CMMS official website](https://atlas-cmms.com/) - Product overview, cloud plans, self-hosted editions, and demonstrations
- [Atlas CMMS documentation](https://docs.atlas-cmms.com/) - User guide for work orders, assets, inventory, users, and maintenance workflows
- [Atlas CMMS GitHub repository](https://github.com/Grashjs/cmms) - Source code, releases, discussions, and issue tracker
- [Atlas CMMS v1.9.0 release](https://github.com/Grashjs/cmms/releases/tag/v1.9.0) - Upstream release used by this template
- [Self-hosting quick start](https://github.com/Grashjs/cmms/blob/v1.9.0/README.MD#-quick-start-2-minutes) - Docker Compose files, environment setup, and local access
- [Official Docker Compose topology](https://github.com/Grashjs/cmms/blob/v1.9.0/docker-compose.yml) - PostgreSQL, backend, frontend, MinIO, nginx, environment variables, and volumes
- [Official environment example](https://github.com/Grashjs/cmms/blob/v1.9.0/.env.example) - Database, object storage, JWT, mail, SSO, LDAP, and branding settings
- [Atlas CMMS backend image](https://hub.docker.com/r/intelloop/atlas-cmms-backend) - Published Spring Boot API image
- [Atlas CMMS frontend image](https://hub.docker.com/r/intelloop/atlas-cmms-frontend) - Published React frontend image
- [Atlas CMMS GitHub issues](https://github.com/Grashjs/cmms/issues) - Upstream support and defect tracking
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **nginx Deployment**: one nginx `1.31.9-alpine` replica and one ClusterIP Service on port `80`; acts as the single public entry for the web interface, API, and object storage routes.
- **nginx ConfigMap**: mounts `/etc/nginx/conf.d/default.conf`, defines upstreams for the frontend, API, and object store, and applies response-security headers.
- **Frontend Deployment**: one Atlas CMMS React frontend container on port `3000`, with runtime environment values for the API path and public home URL.
- **API Deployment**: one Atlas CMMS Spring Boot container on port `8080`, with a PostgreSQL readiness init container named `wait-for-postgres`.
- **PostgreSQL Cluster**: one KubeBlocks `postgresql-16.4.0` component with a 1Gi ReadWriteOnce `data` claim.
- **MinIO-compatible StatefulSet**: one `pgsty/silo` object-storage server on port `9000`, with one 1Gi ReadWriteOnce volume mounted at `/data`.
- **Application Services**: ClusterIP Services for nginx port `80`, frontend port `3000`, API port `8080`, and object storage port `9000`; KubeBlocks also exposes PostgreSQL port `5432` and internal management ports.
- **Persistent storage**: one 1Gi claim for PostgreSQL and one 1Gi claim for object data.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` and routes `/`, `/api/`, and `/storage/` through nginx.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Runtime security**: service-account token mounting is disabled where supported; the API and nginx Pods use `RuntimeDefault` seccomp, and the API init container drops all Linux capabilities.

**Configuration:**

- **API image**: `intelloop/atlas-cmms-backend:v1.9.0@sha256:07b6e0ab5114bc8d726232af9aef73f2a0c2e9e866083f258d4ac5fd8a5573da`
- **Frontend image**: `intelloop/atlas-cmms-frontend:v1.9.0@sha256:073c1f9883b237dad74d9a5718142e029c7d7d3646fbbe08c03ad67e5b151eef`
- **Object-storage image**: `pgsty/silo:RELEASE.2026-10-18T00-00-00Z@sha256:2636fc4155d9a7e41ff58cdb65ddd13ba9304e67184e13c25bc5cb34016269d7`
- **nginx image**: `nginx:1.31.9-alpine@sha256:fb4658584bd9a916ffb6f6e365f97c25cfdb2923801f551ea08356e695f14ff7`
- **PostgreSQL**: KubeBlocks `postgresql-16.4.0`, one replica, database `postgres`, with credentials supplied through the KubeBlocks connection Secret.
- **Public URL**: `PUBLIC_SERVER_URL`, `PUBLIC_API_URL`, `PUBLIC_FRONT_URL`, `HOME_URL`, the Ingress, and the App entry use `https://<app_host>.<Sealos domain>`.
- **Public routes**: `/` is the React application, `/api/` is the Spring Boot API, and `/storage/` is the authenticated object-store proxy.
- **Ports**: nginx `80/tcp`, frontend `3000/tcp`, API `8080/tcp`, object store `9000/tcp`, and PostgreSQL `5432/tcp`; only nginx is public.
- **Authentication inputs**: no deployment-time administrator credentials are required. Open `/account/register` after deployment; the first registered user becomes the organization administrator and is signed in.
- **Generated secrets**: `jwt_secret` is a 64-character lowercase hexadecimal value; `minio_root_user` defaults to `atlasadmin`, and `minio_root_password` is a generated 32-character alphanumeric value.
- **JWT behavior**: `JWT_SECRET_KEY` signs browser and API sessions. Keep it unchanged after deployment so existing sessions remain valid.
- **Object storage**: `STORAGE_TYPE=MINIO`, internal endpoint `http://<app-name>-minio:9000`, bucket `atlas-bucket`, and public proxy prefix `/storage`.
- **Disabled integrations**: email notifications, invitation email, mail health checks, SSO, LDAP, Paddle billing, analytics, Sentry, and Clarity are disabled or left empty.
- **Commercial file attachments**: the free community mode displays `You need a license to add a file` when a user attaches a file. Supply an upstream commercial license when attachment workflows are required.
- **Persistence**: object data uses `/data` on a 1Gi ReadWriteOnce claim; PostgreSQL uses its own 1Gi ReadWriteOnce claim.
- **Health checks**: nginx, frontend, API, and object-storage containers use TCP startup, readiness, and liveness probes; the API waits for PostgreSQL in an init container for up to six minutes.
- **Sizing behavior**: nginx accepts request bodies up to `500M`, while the Sealos Ingress annotation permits `32m` per request. Raise both layers when larger browser uploads are required.
- **Timezone**: the template does not set `TZ`; containers use image defaults.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| nginx container | 50m | 500m | 25Mi | 256Mi | - |
| Frontend container | 50m | 500m | 25Mi | 256Mi | - |
| API container | 200m | 2 | 102Mi | 1024Mi | - |
| `wait-for-postgres` init container | 50m | 500m | 12Mi | 128Mi | - |
| Object-storage container | 100m | 1 | 25Mi | 256Mi | 1Gi at `/data` |
| PostgreSQL 16.4 component | 50m | 500m | 51Mi | 512Mi | 1Gi at `/home/postgres/pgdata` |

Live Sealos validation completed first-user registration, organization-administrator access, work order `WO000001`, asset `A000001`, and parts item `Sealos QA Filter`. Replacing the API, object-storage, and PostgreSQL Pods preserved the login, work order, asset, and parts records. A raw 32Mi object upload and readback produced matching SHA-256 digests; an anonymous request through `/storage` returned HTTP 403. During the final 60-second API sample, usage was about `288m` CPU and `544Mi` memory with 3.0% CFS throttling. Object storage settled near `98Mi`, PostgreSQL near `150Mi`, and every application Pod remained Ready with zero restarts.

## Why Deploy Atlas CMMS on Sealos?

- **One-click maintenance platform**: create the web entry, frontend, API, PostgreSQL, object storage, persistent volumes, HTTPS route, and App entry from one template.
- **Persistent operational data**: retain work orders, assets, inventory, accounts, attachments, and object data across Pod replacement.
- **Public HTTPS access**: use the generated Sealos certificate and domain from desktop, tablet, and mobile clients.
- **Measured resources**: start with a profile tested through registration, core maintenance workflows, object upload, and three-component restart persistence.
- **Private data services**: keep PostgreSQL and object storage on ClusterIP Services inside the namespace.
- **Kubernetes operations**: inspect Deployments, StatefulSet, Cluster, Pods, logs, events, Services, Ingress, and PVCs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from workload resource cards and expand each storage volume independently.
- **Maintenance-friendly lifecycle**: keep data on managed volumes while updating application images or replacing Pods.

## Deployment Guide

1. Open the [Atlas CMMS template](https://sealos.io/products/app-store/atlas-cmms) and click **Deploy Now**.
2. Keep the generated application name, public host, JWT secret, and object-storage credentials.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas to watch the five workloads, two PVCs, Services, Ingress, and App entry.
4. Wait for the nginx, frontend, API, and object-storage Pods to report `1/1 Running` and the PostgreSQL Pod to report `4/4 Running`.
5. Open `https://<app-host>/account/register` immediately and create the first account. This account becomes the organization administrator.
6. Open `/app/work-orders`, create a work order, and confirm it appears in the list.
7. Open `/app/assets` and `/app/inventory/parts`, create a test asset and a spare part, and confirm both records persist.
8. Open `/api/license/state` while signed in and confirm the API returns the current community-edition state.

## Access and First Login

The entry is `https://<app-host>`. Registration is enabled at `/account/register`. The first registered account becomes the organization administrator and is signed in automatically. Register immediately after deployment so the intended operator claims the administrator role.

First login:

1. Open `https://<app-host>/account/register`.
2. Enter the administrator name, email address, organization details, and password requested by the registration form.
3. Submit the form and confirm the browser enters the Atlas CMMS application.
4. Open **Settings** and review the organization, users, roles, date format, timezone, currency, and maintenance configuration.
5. Use **Logout** and sign in again from the login form to confirm the persisted account.
6. Create additional users or requesters from the people and teams area as the organization grows.

Password recovery uses `/account/recover-password`, and this template leaves SMTP disabled. Configure an upstream SMTP service before relying on emailed recovery. The installation administrator can manage users from the application after signing in.

## Using Atlas CMMS

- **Work orders**: create, prioritize, assign, schedule, update, and complete maintenance work.
- **Preventive maintenance**: define recurring work, schedules, checklists, triggers, and asset relationships.
- **Assets**: track asset identity, status, location, category, serial number, warranty, downtime, and maintenance history.
- **Parts and inventory**: maintain stock quantities, minimum levels, costs, locations, barcodes, and assigned workers.
- **Requests**: collect internal or external maintenance requests and convert accepted work into orders.
- **Locations**: organize sites, buildings, floors, rooms, and asset placement.
- **People and teams**: manage administrators, technicians, requesters, teams, vendors, and contractors.
- **Purchase orders and meters**: record procurement workflows and equipment readings.
- **Analytics**: review maintenance activity, costs, reliability, compliance, and work-order metrics.
- **Mobile access**: point the upstream Android or iOS client at `https://<app-host>/api`.

The validated community deployment created and reopened a work order, an asset, and a parts record after replacing the API and database Pods. File attachments remain a commercial-license capability, while the community edition provides the core maintenance, asset, and inventory workflows.

### Object Storage

The bundled object store keeps application object data in the private `atlas-bucket`. The API reaches it through the internal `<app-name>-minio:9000` endpoint, and nginx publishes the configured delivery prefix at `/storage`. The template disables anonymous bucket access.

The template does not include an object-bucket management UI. Operators can verify objects from the object-storage Pod with its bundled `mcli` client. Preserve both the PostgreSQL claim and the object-storage claim when backing up or migrating an installation.

## Scaling

The template runs one replica of nginx, the frontend, the API, object storage, and PostgreSQL. The application keeps users, assets, work orders, inventory, and settings in PostgreSQL, uses one ReadWriteOnce object-storage volume, and routes all public traffic through one nginx entry. This layout provides a tested single-writer deployment and a straightforward recovery path.

Horizontal frontend scaling can sit behind the nginx upstream, while horizontal API scaling requires validating WebSocket routing, Quartz scheduled jobs, and shared database connection capacity. Object storage and PostgreSQL remain single-writer in this template. A production high-availability topology should use replicated database and object-storage services, coordinated sessions, and a load-balanced web tier.

Vertical scaling is available from each workload resource card. The validated API profile uses a `200m` CPU request, a `2` CPU limit, a `102Mi` memory request, and a `1024Mi` memory limit. Raise API memory before large imports, reporting jobs, or heavy concurrent usage. The object store uses `100m` CPU and `25Mi` memory requests with a `1` CPU and `256Mi` memory limit; raise it when attachment volume or object concurrency grows. PostgreSQL uses `50m` CPU and `51Mi` memory requests with a `500m` CPU and `512Mi` memory limit.

Both volumes start at 1Gi. Expand the PostgreSQL claim as maintenance history, users, and metadata grow. Expand the object-storage claim as attachments and generated files grow. Keep the database and object-store backups from the same recovery point so metadata and files remain consistent.

## Troubleshooting

### The first account cannot register

Confirm the public URL resolves and the frontend and API Pods are Ready:

```bash
kubectl get pod,service,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-frontend --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

The first registration creates the organization administrator. Protect the URL until the intended administrator completes registration. If an unexpected account claimed the first-user role, preserve a database backup, review the organization roles in PostgreSQL or the application administration area, and correct the account state through the supported Atlas CMMS user workflow.

### The page returns HTTP 502 during first startup

The API init container waits for PostgreSQL and then runs the Spring Boot migrations. The initial database and image pull can take several minutes. Check Pod events and both workloads:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> deployment/<app-name>-api -c wait-for-postgres --tail=100
kubectl logs -n <namespace> deployment/<app-name>-api --tail=200
```

Wait for PostgreSQL `4/4 Running`, the API `1/1 Running`, and the API log to report application startup completion. A pending PVC or failed image pull requires resolving the underlying storage or registry event before restarting the Deployment.

### File attachment shows a license message

The community edition displays `You need a license to add a file` when a user attaches a file. This behavior is enforced by Atlas CMMS licensing. Supply the applicable commercial license through the upstream runtime configuration when attachment workflows are required. Core work orders, assets, locations, parts, and maintenance records remain available without that license.

### Uploads return HTTP 413

The Sealos Ingress permits `32m` per request. nginx accepts up to `500M`, yet the edge limit takes effect first. For larger browser uploads, raise `nginx.ingress.kubernetes.io/proxy-body-size` on the Ingress, review the nginx `client_max_body_size`, and keep API and object-storage memory in step with the larger transfer.

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
```

### Sessions expire or the API rejects a login after configuration changes

`JWT_SECRET_KEY` signs user sessions. Keep the generated value or a deliberate replacement stable across upgrades and restart the API after changing it. Replacing the key invalidates existing sessions, so users must sign in again.

### Object requests or attachments return HTTP 403

The `atlas-bucket` is private. Confirm the object-storage Pod, the `<app-name>-minio` Service, and the object-storage credentials:

```bash
kubectl get pod,service,pvc -n <namespace> | grep <app-name>-minio
kubectl logs -n <namespace> statefulset/<app-name>-minio --tail=100
```

Use the internal endpoint `<app-name>-minio:9000` from the API and the authenticated `/storage/` proxy from the browser. Anonymous bucket access is expected to fail.

### Getting Help

- [Atlas CMMS documentation](https://docs.atlas-cmms.com/)
- [Atlas CMMS self-hosting guide](https://github.com/Grashjs/cmms/blob/v1.9.0/README.MD)
- [Atlas CMMS GitHub issues](https://github.com/Grashjs/cmms/issues)
- [Atlas CMMS Discord](https://discord.gg/cHqyVRYpkA)
- [Sealos documentation](https://sealos.io/docs)

## License

Atlas CMMS is dual-licensed under the [GNU Affero General Public License v3.0](https://github.com/Grashjs/cmms/blob/v1.9.0/LICENSE) and a [commercial license](https://github.com/Grashjs/cmms/blob/v1.9.0/COMMERCIAL_LICENSE.MD). Review both licenses before modifying, distributing, or operating the application. White labeling, custom branding, and selected advanced features require a commercial license from the upstream project.
