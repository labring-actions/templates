# Deploy and Host MiroTalk WEB on Sealos

MiroTalk WEB is a self-hosted WebRTC meeting scheduler and control plane with user accounts, room management, dashboards, availability calendars, public booking pages, invitations, and a documented REST API.

![MiroTalk WEB official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mirotalkwebrtc/website-screenshot.webp)

## About Hosting MiroTalk WEB

This Sealos template deploys the pinned `mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` image (upstream version `1.9.70`) as one hardened single-replica Deployment. It creates a KubeBlocks MongoDB `8.0.4` Cluster with a `1Gi` persistent data volume, a ConfigMap-mounted `backend/config.js`, a ClusterIP Service, a TLS Ingress, and a Sealos App entry. MongoDB stores user accounts, rooms, bookings, and application settings, so replacing the application Pod keeps the registered administrator and meeting data.

MiroTalk WEB is the web control plane for the wider MiroTalk suite. The default `backend/config.js` points meeting actions to public MiroTalk P2P, SFU, C2C, BRO, CME, and RND endpoints. A fully self-contained media deployment requires running those MiroTalk media servers separately and changing their URLs in the mounted ConfigMap. Live validation on 2026-12-21 covered administrator registration, login, room creation and editing, persistence across page reloads, dashboard statistics, Swagger API documentation, unauthenticated access handling, and clean Pod logs.

## Common Use Cases

- **Self-hosted meeting scheduling**: Give a team one private dashboard for creating, editing, and sharing video meeting rooms.
- **Account and room administration**: Manage user registration, administrator privileges, room ownership, and meeting history in a controlled workspace.
- **Public booking and availability workflows**: Publish booking pages and meeting types so external guests can choose available slots and receive confirmations.
- **Branded internal collaboration hub**: Present one organization-specific HTTPS link that launches your selected MiroTalk meeting services.
- **Small-team video SaaS foundation**: Start with a lightweight MongoDB-backed self-hosted control plane, then connect self-hosted P2P, SFU, broadcast, or call services as demand grows.
- **API-driven automation**: Integrate user authentication, room availability checks, room lookup, and dashboard statistics through the documented REST API.

## Dependencies for MiroTalk WEB Hosting

- A Sealos namespace with capacity for one application Deployment, one KubeBlocks MongoDB `8.0.4` replica, and one `1Gi` ReadWriteOnce MongoDB claim.
- One generated public HTTPS hostname with TLS termination. The template routes all browser and API paths through one root-prefix Ingress.
- An administrator email address, username, and strong password supplied at deployment time. These values configure role assignment for the first registration that matches them.
- A `1Gi` ReadWriteOnce volume on `openebs-backup` for MongoDB. Back up this claim together with any manually edited application configuration.
- MongoDB `8.0.4` resources at `50m / 51Mi` requests and `500m / 512Mi` limits. The application factory profile uses `400m / 12Mi` requests and `4 / 128Mi` limits.
- Outbound HTTPS access only when you enable optional external MiroTalk meeting endpoints, SMTP password recovery, OIDC, Stripe, SMS, or other integrations. Core accounts, rooms, and scheduling work inside the cluster.
- Optional MiroTalk P2P, SFU, C2C, BRO, CME, or RND deployments if you want all meeting media traffic to stay on infrastructure you control.
- Optional SMTP credentials for forgot-password emails and server-side room invitations. The template ships without an SMTP provider.

### Deployment Dependencies

- [MiroTalk WEB official website](https://webrtc.mirotalk.com) — Hosted product and scheduler overview.
- [MiroTalk WEB documentation](https://docs.mirotalk.com/mirotalk-web/) — Product features, configuration, and deployment guides.
- [Official self-hosting guide](https://docs.mirotalk.com/mirotalk-web/self-hosting/) — Supported Node.js and Docker deployment workflow.
- [MiroTalk WEB GitHub repository](https://github.com/miroslavpejic85/mirotalkwebrtc) — Source code, issues, and release history.
- [Upstream README at commit `d8b2244c`](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/README.md) — Version `1.9.70` feature and configuration reference.
- [Official Docker Compose template](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/docker-compose.template.yml) — Upstream application and MongoDB service definition.
- [Official environment template](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/.env.template) — Authentication, SMTP, OIDC, Stripe, calendar sync, and logging variables.
- [Official frontend configuration template](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/backend/config.template.js) — MiroTalk service endpoints and interface toggles.
- [MiroTalk WEB REST API documentation](https://docs.mirotalk.com/mirotalk-web/api/) — Authentication, room, and integration API reference.
- [Official container image on Docker Hub](https://hub.docker.com/r/mirotalk/webrtc) — Published `mirotalk/webrtc` images.
- [MiroTalk WEB license](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/LICENSE) — GNU Affero General Public License v3.0.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/mirotalkwebrtc`)**: Declares the `MiroTalk WEB` title, official website `https://webrtc.mirotalk.com`, GitHub repository, author `miroslavpejic85`, bilingual descriptions, logo, screenshot, bilingual README links, and the `tool` category. It generates unique `app_name` and `app_host` values (`mirotalkwebrtc-${{ random(8) }}`), plus 64-character `jwt_key` and `api_secret_key` defaults.
- **MongoDB RBAC (`${{ defaults.app_name }}-mongo`)**: Creates one namespace-scoped ServiceAccount, Role, and RoleBinding with the `sealos-db-provider-cr`, `app.kubernetes.io/instance`, and `app.kubernetes.io/managed-by` labels required by KubeBlocks.
- **KubeBlocks MongoDB Cluster (`${{ defaults.app_name }}-mongo`)**: Declares an `apps.kubeblocks.io/v1alpha1` Cluster using `componentDef: mongodb` and version `8.0.4`, with one `mongodb` replica, preferred Pod anti-affinity, `SharedNode` tenancy, `terminationPolicy: Delete`, and a `1Gi` ReadWriteOnce `data` volume on `openebs-backup`.
- **Application ConfigMap (`${{ defaults.app_name }}`)**: Stores the complete `backend/config.js` file under the path-derived key `vn-srcvn-backendvn-configvn-js`. The file sets the public origin, MiroTalk P2P/SFU/C2C/BRO/CME/RND links, English interface defaults, disabled analytics, disabled SaaS mode, disabled server-side email by default, and the operator legal metadata.
- **Application Deployment (`${{ defaults.app_name }}`)**: Runs one hardened replica of `mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` as UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `revisionHistoryLimit: 1`. The main container named `${{ defaults.app_name }}` listens on named port `http` (`9000`).
- **MongoDB readiness init container (`wait-for-mongodb`)**: Runs `busybox:1.36.1` as a non-root, capability-free init container and waits until TCP port `27017` on `${{ defaults.app_name }}-mongo-mongodb.${{ SEALOS_NAMESPACE }}.svc.cluster.local` accepts connections before starting Node.js.
- **MongoDB persistence (`data-${{ defaults.app_name }}-mongo-mongodb-0`)**: A `1Gi` ReadWriteOnce KubeBlocks claim on `openebs-backup` stores MongoDB databases, including MiroTalk user accounts, rooms, bookings, and runtime settings.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes port `80` and forwards to the Deployment's named `http` port (`9000`) for the Ingress and internal callers.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes Prefix `/` on `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` to the application Service, redirects HTTP to HTTPS, uses `${{ SEALOS_CERT_SECRET_NAME }}`, allows `32m` request bodies, sets 64k buffers, uses 300-second proxy read/send timeouts, and caches static assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `MiroTalk WEB` with `displayType: normal`, the generated HTTPS URL, and the template logo so the application appears in Launchpad, Desktop, and Canvas.
- **Runtime inventory**: One Template, one ServiceAccount, one Role, one RoleBinding, one KubeBlocks MongoDB Cluster, one ConfigMap, one Deployment with one init container and one application container, one `1Gi` MongoDB volume, one Service, one Ingress, and one App entry.

**Configuration:**

- **Pinned application image**: `mirotalk/webrtc@sha256:419815131052a4fc96a9b9f4291c1ac7b06b1e16b01c4364285d87e83ae47fb7` identifies upstream version `1.9.70`. The container uses `NODE_ENV=production`, `SERVER_HOST=0.0.0.0`, `SERVER_PORT=9000`, and `NODE_OPTIONS=--max-http-header-size=65536`.
- **Generated names and public URL**: `app_name` and `app_host` default to `mirotalkwebrtc-${{ random(8) }}`. `SERVER_URL`, `CORS_ORIGIN`, the Ingress host, TLS host, and App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Administrator inputs**: `admin_email`, `admin_username`, and `admin_password` are required deployment inputs and map to `ADMIN_EMAIL`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. The email must be valid, the username is limited to 20 characters, and the password must be 6–64 characters with lowercase, uppercase, a number, and a symbol and at most 72 UTF-8 bytes.
- **Generated secrets**: `jwt_key` and `api_secret_key` each use `${{ random(64) }}`. `JWT_KEY` signs two-hour login tokens (`JWT_EXP=2h`), and `API_SECRET_KEY` validates service-to-service API requests.
- **MongoDB connection**: The application reads `MONGO_USERNAME` and `MONGO_PASSWORD` from KubeBlocks Secret `${{ defaults.app_name }}-mongo-mongodb-account-root`, then composes `MONGO_URL=mongodb://$(MONGO_USERNAME):$(MONGO_PASSWORD)@$(MONGO_HOST):$(MONGO_PORT)/mirotalk?authSource=admin`. The template sets `MONGO_DATABASE=mirotalk` and uses the cluster-local MongoDB Service on port `27017`.
- **Mounted frontend configuration**: The ConfigMap is mounted read-only at `/src/backend/config.js` through `subPath: vn-srcvn-backendvn-configvn-js`. It controls the public origin, MiroTalk endpoint URLs, visible meeting services, legal contact information, pricing display, and interface defaults.
- **Authentication and registration**: `USER_REGISTRATION_MODE=true`, `EMAIL_VERIFICATION=false`, `USER_DEMO_MODE=false`, and `ADMIN_REQUIRE_2FA=false`. The first registration using the configured administrator email, username, and password receives the `admin` role; subsequent registrations create regular accounts.
- **Disabled integrations**: `OIDC_ENABLED=false`, `SAAS=false`, `NGROK_ENABLED=false`, `TWILIO_SMS=false`, `SENTRY_ENABLED=false`, and `UMAMI_ENABLED=false`. No OIDC provider, Stripe keys, SMS provider, or monitoring service is required.
- **Email behavior**: `EMAIL_INVITATION_SERVER_SIDE` is unset, so server-side invitations default to off and the room share action uses `mailto:`. The template includes no SMTP credentials; forgot-password email requires operator-supplied SMTP variables before it can send reset links.
- **Timezone and CORS**: `TZ=Asia/Shanghai` sets the runtime timezone. `CORS_ORIGIN` allows only the generated public HTTPS origin, and `CORS_METHODS` allows `GET`, `POST`, `PATCH`, and `DELETE`.
- **Health probes**: Startup, readiness, and liveness probes call `GET /app-config` on the named `http` port. Startup runs every 5 seconds with a failure threshold of 60, readiness runs every 10 seconds with threshold 6, and liveness runs every 30 seconds with threshold 3.
- **Public and internal routes**: `/` serves the web application, `/app-config` exposes public application metadata, `/api/v1/docs/` serves Swagger UI, `/api/v1/user/login` and `/api/v1/user` handle authentication and registration, and authenticated `/api/v1/*` routes manage users, rooms, bookings, calendars, and dashboard statistics.
- **Persistence**: MongoDB uses the `1Gi` `data` claim on `openebs-backup`. `terminationPolicy: Delete` removes derived database resources with the Cluster, so export or snapshot MongoDB data before deleting the deployment.
- **Runtime security**: The Pod runs as non-root UID/GID `1000:1000`, uses the `RuntimeDefault` seccomp profile, disables ServiceAccount token mounting, blocks privilege escalation, and drops all Linux capabilities.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Application container (`${{ defaults.app_name }}`) | 400m | 4 | 12Mi | 128Mi | None; reads configuration from the ConfigMap |
| `wait-for-mongodb` init container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks MongoDB `8.0.4` `mongodb` component | 50m | 500m | 51Mi | 512Mi | One `1Gi` ReadWriteOnce `data` claim on `openebs-backup` |

Live resource tuning rejected `500m` CPU because cold start and room operations peaked at `1.2706` cores with `59/484` throttled CFS periods (`12.19%`), and rejected `1`, `2`, and `3` CPU tiers because peaks reached `1.0811`, `1.9251`, and `2.1289` cores. The final `4` CPU / `128Mi` profile recorded a `1.5728`-core peak (`39.3%` of the limit), `0/843` throttled CFS periods, `127.59Mi` current-memory peak including reclaimable file cache, `92.55Mi` anonymous-memory peak, zero OOM kills, zero restarts, and zero readiness flaps; the final 60-second window peaked at `0.4351` cores. Since current memory reached `127.59Mi` under the test workload, raise memory to `256Mi` or higher when enabling additional integrations, larger traffic, calendar sync, or other background jobs.

## Why Deploy MiroTalk WEB on Sealos?

- **One-click deployment**: Provision the application, hardened non-root workload, MongoDB Cluster, persistent volume, Service, HTTPS Ingress, and App entry from one template.
- **Managed Kubernetes operations**: Inspect the Deployment, init container, KubeBlocks Cluster, Pods, PVC, Service, and Ingress in Canvas with native Kubernetes visibility.
- **Persistent meeting data**: Keep users, rooms, bookings, and security settings in MongoDB on a dedicated persistent claim you control.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirect, large request-body support, and long-running proxy timeouts.
- **Measured resource baseline**: Start from a numerically validated CPU and memory profile and adjust resource cards as usage grows.
- **Pay-as-you-go resources**: Scale CPU, memory, and storage independently in Canvas while monitoring live usage and Kubernetes events.
- **Canvas, AI dialog, and resource cards**: Operate, observe, and tune the deployment from one workspace while reviewing topology, logs, and resource health.
- **Open-source control**: Run an AGPL-3.0 platform on your own infrastructure and connect it to the MiroTalk services, SMTP mail, identity provider, or payment stack you choose.

## Deployment Guide

1. Open the [MiroTalk WEB template](https://sealos.io/products/app-store/mirotalkwebrtc) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them, then enter the required administrator email, username, and password. Pulling the pinned image, starting MongoDB `8.0.4`, binding the `1Gi` claim, and reaching Ready with all probes passing typically takes 2-3 minutes.
3. Open Canvas and confirm the Deployment is `1/1 Running` with zero restarts, the KubeBlocks MongoDB Cluster is running, the PVC is `Bound`, and the Service, Ingress, and App entry exist.
4. Verify workload state, logs, metadata, and API documentation before signing in:

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> get cluster | grep <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
curl -fsS https://<app-host>.<Sealos domain>/app-config
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos domain>/api/v1/docs/
```

The `/app-config` endpoint returns JSON containing the application name, analytics state, legal metadata, and SaaS state. `/api/v1/docs/` returns HTTP `200`. The `wait-for-mongodb` init container exits successfully after port `27017` becomes reachable, and startup logs report the public server URL and MongoDB connection.

5. Open `https://<app-host>.<Sealos domain>/` and choose **Sign up**.
6. Register with the exact `admin_email`, `admin_username`, and `admin_password` entered during deployment. After registration and sign-in, confirm that the account has the administrator role.
7. Open the room dashboard, create a meeting room, save it, edit it, and refresh the browser to confirm that the change persists in MongoDB.
8. Review the MiroTalk P2P, SFU, C2C, BRO, CME, and RND links in `backend/config.js`. To use self-hosted media servers, edit the `${{ defaults.app_name }}` ConfigMap in Canvas and restart the Deployment so the new configuration is read.
9. Before deleting the Instance, back up MongoDB data because deleting the Cluster follows `terminationPolicy: Delete`.

## Login and First Boot

MiroTalk WEB has no pre-created user database and no hardcoded default account. The three required inputs configure the identity that becomes administrator when registered.

1. Open `https://<app-host>.<Sealos domain>/` and choose **Sign up**.
2. Enter the exact `admin_email`, `admin_username`, and `admin_password` supplied during deployment. Passwords must contain lowercase and uppercase letters, a number, and a symbol and must be 6–64 characters long.
3. Complete registration. `USER_REGISTRATION_MODE=true` and `EMAIL_VERIFICATION=false` allow immediate sign-in without an SMTP service.
4. Confirm administrator access through the account interface and authenticated API. Live validation confirmed an account registered with the configured values received `role=admin`.
5. Sign out and sign back in to confirm the credentials work. Login tokens are signed with the generated `JWT_KEY` and expire after two hours (`JWT_EXP=2h`).
6. Public self-registration remains enabled after the administrator is created, and new signups receive regular user access. To require invite-only onboarding, set `USER_REGISTRATION_MODE=false` on the Deployment in Canvas and restart the Pod; then create accounts as administrator through the API.
7. Password reset uses email. Because the template includes no SMTP provider, add `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USERNAME`, `EMAIL_PASSWORD`, and `EMAIL_FROM` to the Deployment before using **Forgot Password**. Password reset links use `SERVER_URL`, which already resolves to the generated HTTPS origin.
8. Administrator 2FA is optional and disabled by default (`ADMIN_REQUIRE_2FA=false`). It can be enabled per account from the authenticated security interface.

## Using MiroTalk WEB

### Rooms, dashboard, and meeting scheduling

After signing in, the root application opens the meeting workspace. Live validation created a room named `Sealos QA Standup`, saved it, edited it to `Sealos QA Standup Edited`, reopened the room details, refreshed the browser, and confirmed the updated value persisted in MongoDB.

- **Rooms**: Create, update, open, share, and remove scheduled rooms. Room records are stored in MongoDB and survive page reloads and Pod replacement.
- **Dashboard statistics**: The authenticated `/api/v1/dashboard/stats` endpoint reports room and account totals used by the dashboard.
- **Meeting launch targets**: Each meeting type opens the corresponding MiroTalk P2P, SFU, C2C, BRO, CME, or RND URL configured in `/src/backend/config.js`. The default template shows the public MiroTalk services; edit the ConfigMap to point those entries to your own deployments.
- **Booking and availability**: The upstream application exposes authenticated booking profile and event-type routes plus public slot, booking, cancellation, and reschedule routes under `/api/v1/booking/*`. These use the same MongoDB database.

### API, health, and expected access responses

- **Health and metadata**: `GET /app-config` returns HTTP `200` and public application metadata without authentication. Kubernetes startup, readiness, and liveness probes use this route.
- **Swagger UI**: `GET /api/v1/docs/` serves the bundled OpenAPI interface for users, rooms, bookings, tokens, and dashboard operations.
- **Authenticated user routes**: `POST /api/v1/user` registers an account, `POST /api/v1/user/login` returns a session token, and `GET /api/v1/user/me` returns the active account and role.
- **Anonymous API requests**: Routes protected by JWT authentication return HTTP `404` with `{"message":"Token not found"}` when the token is absent. Live validation observed this response on `/api/v1/dashboard/stats` and `/api/v1/room/findBy/...`.
- **Invalid tokens**: Supplying an expired or malformed bearer token returns HTTP `401` with `{"message":"Token invalid or expired"}`.
- **Missing routes**: Unknown paths return HTTP `404`. Live validation confirmed `/does-not-exist` returned `{"message":"Page not found"}` while `/app-config` remained healthy.
- **Server-to-server API key**: The upstream middleware accepts `api_secret_key` in the JSON request body for service endpoints and compares it against `API_SECRET_KEY` using a timing-safe comparison.

### Self-hosted meeting services and email

The mounted ConfigMap contains the full `MiroTalk` endpoint map. Update it from Canvas or Kubernetes when you deploy your own MiroTalk servers:

```bash
kubectl -n <namespace> edit configmap <app-name>
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> rollout status deployment/<app-name>
```

Change entries such as `MiroTalk.P2P.Home`, `MiroTalk.P2P.Room`, `MiroTalk.SFU.Home`, and their `Join` URLs to the generated HTTPS addresses of your media servers, then restart the Deployment. Keep `SERVER_URL` and `CORS_ORIGIN` aligned with the public MiroTalk WEB hostname.

To send invitations directly from the server instead of opening the visitor's mail client, configure SMTP variables on the Deployment and set `EMAIL_INVITATION_SERVER_SIDE=true`. The ConfigMap reads that flag to expose the server-side invitation action; queued invitations and reminders use MongoDB for delivery state.

## Storage and Persistence

- **MongoDB claim (`data-${{ defaults.app_name }}-mongo-mongodb-0`)**: One `1Gi` ReadWriteOnce volume on `openebs-backup` stores the `mirotalk` database, including accounts, password hashes, rooms, bookings, calendar connections, and runtime settings.
- **KubeBlocks lifecycle**: The MongoDB Cluster uses `terminationPolicy: Delete`. Removing the Sealos Instance also removes derived KubeBlocks resources and the MongoDB PVC.
- **Application configuration**: The ConfigMap remains declarative and cluster-local. Store a copy of the modified `vn-srcvn-backendvn-configvn-js` content if you customize meeting endpoints or legal metadata.
- **Backup set**: For a recoverable deployment, back up the MongoDB claim and the final ConfigMap together. Restoring only the database preserves users and rooms, while restoring only the ConfigMap preserves configuration.
- **Growth**: `1Gi` covers initial personal or small-team use. Increase MongoDB storage before room history, bookings, or calendar data growth approaches the volume capacity.

## Scaling

This template uses a single-replica application Deployment with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, and KubeBlocks MongoDB running one replica. HorizontalPodAutoscaler resources are absent. The application signs JWT sessions with the shared `JWT_KEY`, while account and room state live in MongoDB; horizontal scaling still requires validating shared-session behavior, MongoDB high availability, and deployment-specific load balancing before raising the replica count.

Vertical scaling is available from Canvas resource cards or by editing the Deployment and KubeBlocks Cluster resources in Kubernetes. The measured starting profile is `400m / 12Mi` requests with `4 / 128Mi` limits for the application, `50m / 12Mi -> 500m / 128Mi` for `wait-for-mongodb`, and `50m / 51Mi -> 500m / 512Mi` for MongoDB `8.0.4`. Increase one dimension at a time, then repeat cold start, registration, login, room CRUD, API calls, Pod replacement, and a 60-second stability sample while watching OOM kills, restarts, readiness flaps, and CFS throttling.

MongoDB storage starts at `1Gi` on `openebs-backup`. Expand the claim when storage usage grows or provision a larger database volume during a planned migration when the storage class cannot expand in place.

## Troubleshooting

### The first account does not receive administrator access

Registration must use the exact `admin_email`, `admin_username`, and `admin_password` configured at deployment time. Email verification is disabled, registration is enabled, and usernames are limited to 20 characters.

```bash
kubectl -n <namespace> get deployment <app-name> -o yaml | grep -E 'ADMIN_EMAIL|ADMIN_USERNAME|USER_REGISTRATION_MODE'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'admin|register|login|error'
curl -fsS -H "Authorization: Bearer <token>" https://<app-host>.<Sealos domain>/api/v1/user/me
```

Confirm that `/api/v1/user/me` reports the `admin` role. If a regular account already owns the intended email, sign in with the administrator credentials created from the deployment inputs, or remove the incorrect regular account while signed in as administrator and register again.

### Pod stays in Init or never becomes Ready

The `wait-for-mongodb` init container waits for TCP `27017`. Check the MongoDB Cluster, its Pod, PVC, and credential Secret, then inspect recent Kubernetes events.

```bash
kubectl -n <namespace> get cluster,pod,pvc,svc | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name> | tail -n 80
kubectl -n <namespace> logs deployment/<app-name> -c wait-for-mongodb --tail=80
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=160
```

Confirm the `${{ defaults.app_name }}-mongo` Cluster is Running, its `data` claim is `Bound`, and the root credential Secret exists. MongoDB cold start on a new volume can take tens of seconds.

### Login loops, API calls return `404`, or the browser shows CORS errors

Check `SERVER_URL`, `CORS_ORIGIN`, the Ingress host, and the App URL. All must use the same generated `https://<app-host>.<Sealos domain>` origin. Missing JWTs return HTTP `404` with `Token not found`; invalid or expired JWTs return HTTP `401`. Sessions expire after two hours, so sign in again to obtain a fresh token.

```bash
kubectl -n <namespace> get deployment <app-name> -o yaml | grep -A2 -E 'SERVER_URL|CORS_ORIGIN|JWT_EXP'
kubectl -n <namespace> get ingress <app-name> -o yaml | grep -E 'host:|secretName:'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'cors|jwt|auth|error'
```

For browser checks, open developer tools and confirm requests target the generated HTTPS hostname. A malformed Host header, mixed HTTP/HTTPS origin, or changed `app_host` after deployment breaks CORS and cookie flows.

### Forgot Password or email invitations fail

The template contains no SMTP credentials. The bundled `.env` defaults point SMTP to `localhost:1025`, which is unreachable inside this Pod. Add real SMTP variables to the Deployment, restart it, and verify `/src/.env` or container environment values before retrying.

```bash
kubectl -n <namespace> set env deployment/<app-name> \
  EMAIL_HOST=<smtp-host> EMAIL_PORT=<smtp-port> \
  EMAIL_USERNAME=<username> EMAIL_PASSWORD=<password> EMAIL_FROM=<from-address>
kubectl -n <namespace> rollout restart deployment/<app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240 | grep -i -E 'smtp|mail|reset|error'
```

Password-reset links use `SERVER_URL` and expire after one hour. Server-side room invitations additionally require `EMAIL_INVITATION_SERVER_SIDE=true`; without it, the UI opens the visitor's local mail client through `mailto:`.

### A meeting button opens mirotalk.com or an unreachable media server

MiroTalk WEB is the scheduling and account control plane. Meeting buttons open the endpoints configured in `/src/backend/config.js`. On a fresh deployment those values point to public MiroTalk P2P, SFU, C2C, BRO, CME, and RND services.

```bash
kubectl -n <namespace> get configmap <app-name> -o yaml | grep -A4 -E 'Home:|Room:|Join:'
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --tail=240
```

Deploy the required MiroTalk media service on HTTPS, replace the matching URLs in the `${{ defaults.app_name }}` ConfigMap, and restart the Deployment. Verify that both the public meeting endpoint and the MiroTalk WEB origin are reachable from the user's browser.

### Application OOMs, restarts, or shows throttling under higher load

The tested low-load profile uses `4` CPU and `128Mi` memory with zero OOM kills, zero restarts, and zero CFS throttling. A `127.59Mi` current-memory peak includes reclaimable file cache, while anonymous memory peaked at `92.55Mi`. Additional bookings, background email jobs, many concurrent operators, or calendar sync can push memory and CPU higher.

```bash
kubectl -n <namespace> top pod -l app=<app-name> --containers
kubectl -n <namespace> describe deployment <app-name>
kubectl -n <namespace> logs deployment/<app-name> -c <app-name> --previous --tail=240
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{.items[0].status.containerStatuses[0].lastState}'
```

Raise the application limit to the next tested ladder tier (`256Mi` memory or an appropriate CPU tier), keep requests aligned with expected steady-state load, and repeat the live validation sequence. Monitor MongoDB `50m / 51Mi -> 500m / 512Mi` separately.

### Getting help

- [MiroTalk WEB GitHub Issues](https://github.com/miroslavpejic85/mirotalkwebrtc/issues)
- [MiroTalk WEB documentation](https://docs.mirotalk.com/mirotalk-web/)
- [MiroTalk Discord community](https://discord.gg/rgGYfeYW3N)
- [Sealos documentation](https://sealos.io/docs)

## License

MiroTalk WEB is licensed under the [GNU Affero General Public License v3.0](https://github.com/miroslavpejic85/mirotalkwebrtc/blob/d8b2244c8b03adbc4aa9adebbace8293a361150b/LICENSE). Commercial SaaS use may require an extended license from the upstream project. This Sealos template follows the license of the `labring-actions/templates` repository.
