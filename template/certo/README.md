# Deploy and Host Certo on Sealos

Certo is a self-hosted Open Badges 3.0 and W3C Verifiable Credentials platform with a Strapi 5 backend, Nuxt 3 frontend, PostgreSQL or SQLite persistence, local or S3-compatible uploads, cryptographic issuance, public verification, and revocation.

![Certo official website overview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/certo/website-screenshot.webp)

## About Hosting Certo

This Sealos template deploys the pinned `ghcr.io/schroedinger-hat/certo-frontend:v1.0.0@sha256:30101196550e8a8e36a016eb800c37f6703d4a8cb1ce935e39a1d1d195b164cc` image as one hardened Deployment and the pinned `ghcr.io/schroedinger-hat/certo-backend:v1.0.0@sha256:b20250892ed88faaddcbcebda9fd7543bf2562765a46147e92790b098e8db74d` image as one hardened StatefulSet. The backend runs Strapi `5.15.0` on Node.js `22.23.2`; the frontend runs the Nuxt 3 application. One public HTTPS Ingress exposes the browser application, Strapi Admin, REST API, uploads, and verification routes under one generated hostname.

Two boolean inputs select the persistence topology. `use_postgresql` defaults to `true` and provisions a single-replica KubeBlocks PostgreSQL `16.4.0` Cluster, an idempotent `pg-init` Job that creates the `certo` database, and a `wait-for-postgres` init container. Setting `use_postgresql=false` switches the backend to SQLite at `/app/.tmp/data.db` on a persistent application volume and omits the PostgreSQL Cluster, Job, and dependency init container. `enable_s3_storage` defaults to `false` and stores uploads in `/app/public/uploads` on a `1Gi` claim; setting it to `true` creates a `publicRead` Sealos `ObjectStorageBucket` named after `app_name` and omits the uploads claim.

Because the template sets `NODE_ENV=production`, Certo skips its development seed data and creates no preset administrator account. The deployer registers the first Strapi administrator at `/admin`, creates and publishes an Issuer Profile and Achievement in Strapi Content Manager, and uses the frontend registration, issuance, dashboard, and verification flows. Live validation on 2026-12-21 covered the default PostgreSQL and local-storage branch, the S3 branch, and the SQLite branch, including administrator login, user registration, Issuer Profile and Achievement creation, single and batch issuance, index progression, cryptographic verification, revocation, uploads with SHA-256 comparison, and persistence across Pod replacement.

## Common Use Cases

- **Course and workshop certificates**: Create achievement definitions and issue verifiable completion credentials from one self-hosted portal.
- **Conference and community badges**: Recognize speakers, volunteers, contributors, and event participants with public verification links.
- **Corporate training and skills records**: Track internal certifications, professional development achievements, and supporting evidence.
- **Open source contributor recognition**: Publish portable Open Badges 3.0 credentials that recipients can display and share.
- **Membership and association credentials**: Issue renewable, revocable membership certificates with a public validation endpoint.
- **Standards-compliant credential lab**: Test OBv3, Ed25519 proofs, status-list revocation, external credential validation, and data export/import.

## Dependencies for Certo Hosting

- A Sealos namespace with capacity for one frontend Deployment, one backend StatefulSet, and durable storage. The default branch adds one KubeBlocks PostgreSQL `16.4.0` replica, one `pg-init` Job, and PostgreSQL RBAC resources.
- Either the default managed PostgreSQL database plus backend scratch storage, or SQLite mode with only persistent application claims. PostgreSQL mode uses a `1Gi` database claim; both modes use a `1Gi` `/app/.tmp` claim.
- Local uploads use a `1Gi` ReadWriteOnce claim on `openebs-backup` when `enable_s3_storage=false`. S3 mode creates a `publicRead` `ObjectStorageBucket` instead.
- One generated public HTTPS hostname with TLS termination. The root-prefix Ingress routes `/` to the frontend and `/api`, `/admin`, `/uploads`, and Strapi support paths to the backend.
- Outbound HTTPS access when uploading to or serving objects from Sealos object storage. No external database, cache, email service, or identity provider is required for core issuance and verification.
- Optional SMTP credentials for credential-notification email, password recovery, and administrator password resets. The template ships without an SMTP service.
- Operator backups of PostgreSQL or SQLite data, local uploads when enabled, and the backend compatibility ConfigMap. The public bucket stores uploaded media separately when S3 mode is selected.

### Deployment Dependencies

- [Certo official website](https://certo.schroedinger-hat.org) — Hosted product overview and credential platform entry point.
- [Certo GitHub repository](https://github.com/Schroedinger-Hat/certo) — Source code, releases, issues, and documentation.
- [Certo v1.0.0 release tree](https://github.com/Schroedinger-Hat/certo/tree/v1.0.0) — Pinned upstream source used for the certified images and compatibility overlay.
- [Official Docker Compose file](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docker-compose.yml) — Upstream frontend, backend, PostgreSQL, and development email topology.
- [Certo self-hosting guide](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/self-hosting.md) — CORS, persistence, S3, backup, restore, data portability, and webhook guidance.
- [Certo Kubernetes and Helm guide](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/kubernetes.md) — Upstream Helm values, probes, scaling constraints, and image configuration.
- [Certo architecture documentation](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/architecture.md) — Frontend, Strapi backend, database, signing, and request-flow details.
- [Certo Open Badges implementation](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/open-badges.md) — OBv3 serialization, Ed25519 signing, verification, and revocation behavior.
- [Open Badges 3.0 specification](https://www.imsglobal.org/spec/ob/v3p0/) — IMS Global credential format and achievement model.
- [W3C Verifiable Credentials Data Model](https://www.w3.org/TR/vc-data-model/) — W3C credential data model used by Certo.
- [Certo GitHub Issues](https://github.com/Schroedinger-Hat/certo/issues) — Upstream bug reports and support.
- [Certo AGPL-3.0 license](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/LICENSE) — Full upstream license text.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/certo`)**: Declares the `Certo` title, official website `https://certo.schroedinger-hat.org`, GitHub repository, author `Schroedinger Hat`, bilingual descriptions, logo, screenshot, bilingual README links, the `tool` category, and generated values for `app_name`, `app_host`, `jwt_secret`, `admin_jwt_secret`, `app_keys`, `api_token_salt`, `transfer_token_salt`, and `encryption_key`. It exposes `use_postgresql` with default `'true'` and `enable_s3_storage` with default `'false'`.
- **Conditional object storage (`ObjectStorageBucket/${{ defaults.app_name }}`)**: Created when `enable_s3_storage=true`. It uses `policy: publicRead` and the instance label so Strapi stores uploads in the generated Sealos bucket.
- **Conditional local-storage marker (`ConfigMap/${{ defaults.app_name }}-storage-mode`)**: Created when `enable_s3_storage=false`. It records `storageMode: local` and keeps the local upload branch explicit in the deployed topology.
- **Backend compatibility ConfigMap (`ConfigMap/${{ defaults.app_name }}-backend`)**: Mounts five read-only files over the pinned backend image: the idempotent `profiles.owner_id` migration, permission bootstrap, revocation-list service, credential service, and server index hook. These files align the `v1.0.0` image with multi-tenancy ownership checks, revocation status-list updates, and permission initialization.
- **PostgreSQL RBAC (`${{ defaults.app_name }}-pg`)**: Created only in PostgreSQL mode. One namespace-scoped ServiceAccount, Role, and RoleBinding use the KubeBlocks labels required to reconcile the PostgreSQL Cluster.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Created when `use_postgresql=true`. It uses `postgresql-16.4.0`, one `postgresql` replica, preferred Pod anti-affinity on hostname, `SharedNode` tenancy, `terminationPolicy: Delete`, `disableExporter: true`, and a `1Gi` ReadWriteOnce `data` claim on `openebs-backup`. It stores profiles, achievements, credentials, users, issuer keys, revocation lists, audit entries, and upload metadata.
- **Database initialization Job (`${{ defaults.app_name }}-pg-init`)**: Created in PostgreSQL mode. It runs `public.ecr.aws/docker/library/postgres:16.4-alpine` as UID/GID `70:70`, waits up to 480 seconds for PostgreSQL, and idempotently creates the `certo` database when absent. It uses `activeDeadlineSeconds: 900`, `backoffLimit: 8`, and `ttlSecondsAfterFinished: 300`.
- **Backend StatefulSet (`${{ defaults.app_name }}-backend`)**: Runs one replica of the pinned backend image as UID/GID `1000:1000` on port `1337`. In PostgreSQL mode it includes the `wait-for-postgres` init container, which waits up to 360 seconds for `pg_isready` against the `certo` database. The StatefulSet mounts the compatibility ConfigMap and the `/app/.tmp` volume, adds `/app/public/uploads` in local mode, and exposes `GET /api/health` for all probes.
- **Backend Service (`${{ defaults.app_name }}-backend`)**: A ClusterIP Service exposes port `1337` to the frontend Service consumers and Ingress paths that route to Strapi.
- **Frontend Deployment (`${{ defaults.app_name }}`)**: Runs one hardened replica of the pinned Nuxt image as UID/GID `1001:1001` on port `3000`. It receives the generated public HTTPS URL through `NUXT_PUBLIC_API_URL` and `NUXT_PUBLIC_WEBSITE_URL`, and probes `GET /` on named port `http`.
- **Frontend Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes port `80` and forwards to the Deployment's named `http` port (`3000`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Routes one HTTPS host to the frontend at `/` and to the backend for `/api`, `/admin`, `/uploads`, `/content-manager`, `/content-type-builder`, `/upload`, `/users-permissions`, `/i18n`, `/email`, and `/documentation`. It redirects HTTP to HTTPS, uses `${{ SEALOS_CERT_SECRET_NAME }}`, allows `32m` request bodies, sets `64k` buffers, uses 300-second proxy timeouts, and caches JS, CSS, GIF, JPEG, and PNG responses for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Certo` with `displayType: normal`, the generated HTTPS URL, and the template logo for Launchpad, Desktop, and Canvas.
- **Persistent volumes**: PostgreSQL mode creates a `1Gi` database claim. Every mode creates a `1Gi` `/app/.tmp` claim for Strapi runtime data and, in SQLite mode, `/app/.tmp/data.db`. Local upload mode adds a `1Gi` `/app/public/uploads` claim. S3 mode replaces the uploads claim with the `ObjectStorageBucket`.
- **Runtime inventory**: PostgreSQL and local mode emit one frontend Deployment, one backend StatefulSet with one init container, one PostgreSQL Cluster, one `pg-init` Job, PostgreSQL RBAC, two Services, one Ingress, one App, and three `1Gi` claims. SQLite and local mode remove PostgreSQL resources and keep two claims. S3 mode removes the uploads claim and adds one object storage bucket.

**Configuration:**

- **Pinned images**: Frontend uses `ghcr.io/schroedinger-hat/certo-frontend:v1.0.0@sha256:30101196550e8a8e36a016eb800c37f6703d4a8cb1ce935e39a1d1d195b164cc`; backend uses `ghcr.io/schroedinger-hat/certo-backend:v1.0.0@sha256:b20250892ed88faaddcbcebda9fd7543bf2562765a46147e92790b098e8db74d`; PostgreSQL helpers use `public.ecr.aws/docker/library/postgres:16.4-alpine`; KubeBlocks uses `postgresql-16.4.0`.
- **Generated names and public origin**: `app_name` and `app_host` default to `certo-${{ random(8) }}`. `PUBLIC_URL`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `NUXT_PUBLIC_API_URL`, `NUXT_PUBLIC_WEBSITE_URL`, the Ingress host, TLS host, and App URL all use `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Generated secrets**: `jwt_secret`, `admin_jwt_secret`, `app_keys`, `api_token_salt`, and `transfer_token_salt` use `${{ random(64) }}`; `encryption_key` uses base64-encoded 32-byte random data. `ENCRYPTION_KEY` encrypts per-issuer Ed25519 signing keys, so retain the deployed value when restoring a database.
- **Database input**: `use_postgresql` is a boolean input with default `'true'`. In PostgreSQL mode the backend sets `DATABASE_CLIENT=postgres`, `DATABASE_NAME=certo`, and reads host, port, username, and password from `${{ defaults.app_name }}-pg-conn-credential`. With `'false'`, it sets `DATABASE_CLIENT=sqlite` and `DATABASE_FILENAME=.tmp/data.db`.
- **Object storage input**: `enable_s3_storage` is a boolean input with default `'false'`. Local mode sets `UPLOAD_PROVIDER=local` and mounts `/app/public/uploads`. S3 mode sets `UPLOAD_PROVIDER=s3`, `S3_REGION=us-east-1`, `S3_ENDPOINT=https://$(BACKEND_STORAGE_MINIO_EXTERNAL_ENDPOINT)`, `S3_FORCE_PATH_STYLE=true`, and `S3_ACL=public-read`, and reads credentials and bucket name from the Sealos object-storage Secrets.
- **Backend runtime**: Sets `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=1337`, with Strapi behind a single Ingress. Production mode skips development seed accounts, so no default administrator exists.
- **Frontend runtime**: Sets `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=3000`, `NITRO_HOST=0.0.0.0`, and `NITRO_PORT=3000`. External analytics remains disabled by default.
- **Health probes**: Frontend startup, readiness, and liveness probes call `GET /`; backend probes call `GET /api/health`, which checks database connectivity. Startup runs every 5 seconds with threshold 60, readiness every 10 seconds with threshold 6, and liveness every 30 seconds with threshold 3. This provides a 300-second startup window for Node.js and Strapi initialization.
- **Public and internal routes**: `/` serves the Nuxt application; `/login`, `/register`, `/dashboard`, `/issue`, `/profile`, `/verify`, `/forgot-password`, `/reset-password`, and `/get-started` provide browser workflows. `/api/health` is public; `/api/*` serves Strapi REST endpoints; `/admin` serves Strapi Admin; `/uploads/*` serves local uploads; `/content-manager`, `/content-type-builder`, `/upload`, `/users-permissions`, `/i18n`, `/email`, and `/documentation` expose Strapi administration and plugin routes.
- **Mounted compatibility overlay**: The ConfigMap files repair the `profiles.owner_id` schema when upgrading older data, initialize public and authenticated permissions, synchronize revocation status-list indices, and preserve the tenant ownership checks used by the frontend.
- **Uploads and email**: Uploads go through Strapi's upload provider. Local mode stores files under `/app/public/uploads` and serves them from `/uploads`. S3 mode stores objects in the generated bucket and returns bucket URLs. SMTP variables are not configured by the template; credential notification and password-reset email require operator-supplied `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURE`, and `SMTP_REQUIRE_TLS` values on the backend StatefulSet.
- **Runtime security**: Frontend, backend, `pg-init`, and `wait-for-postgres` run as non-root, disable ServiceAccount token automounting where Kubernetes API access is not required, block privilege escalation, drop all Linux capabilities, and use `RuntimeDefault` seccomp. Backend volumes use `fsGroup: 1000` with `fsGroupChangePolicy: OnRootMismatch`.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | None |
| Backend container (`${{ defaults.app_name }}-backend`) | 300m | 3 | 25Mi | 256Mi | One `1Gi` `/app/.tmp` claim; one `1Gi` `/app/public/uploads` claim when S3 is disabled |
| `wait-for-postgres` init container (PostgreSQL mode) | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container (PostgreSQL mode) | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL `16.4.0` `postgresql` component (PostgreSQL mode) | 50m | 500m | 51Mi | 512Mi | One `1Gi` ReadWriteOnce `data` claim on `openebs-backup` |

Live tuning on 2026-12-21 rejected lower backend CPU tiers: `500m` peaked at `0.5632` cores (`112.6%`) with `29/448` CFS periods (`6.47%`); `1` CPU peaked at `0.7482` cores (`74.8%`); `2` CPU peaked at `1.4931` cores (`74.7%`); the final `3` CPU / `256Mi` profile recorded 45 samples over 77.13 seconds with a `1.5363`-core cold-start peak (`51.2%`), `192.03Mi` memory, `1/490` CFS periods (`0.2%`), zero OOM kills, zero restarts, zero readiness flaps, and Ready at 12.34 seconds. Frontend on `500m / 128Mi` recorded 43 samples over 71.29 seconds with `0.0391` cores, `41.05Mi`, and `1/110` CFS periods (`0.9%`); PostgreSQL on `500m / 512Mi` recorded 41 samples over 71.03 seconds with `0.1604` cores, `165.12Mi`, and `2/211` CFS periods (`0.95%`). All three workloads stayed free of OOM kills and restarts.

## Why Deploy Certo on Sealos?

- **One-click credential platform**: Provision the Nuxt frontend, Strapi backend, database, storage, Services, HTTPS Ingress, and App entry from one template.
- **PostgreSQL or SQLite topology**: Run the default managed PostgreSQL Cluster for shared data or disable it for a compact SQLite deployment.
- **Local or managed object storage**: Keep uploads on a persistent local claim or switch to a public-read Sealos `ObjectStorageBucket` with one boolean input.
- **Standards-based verification**: Issue Open Badges 3.0 credentials signed with per-issuer Ed25519 keys and verify signatures, expiration, and revocation through a public endpoint.
- **Persistent identity and credential data**: Store users, profiles, achievements, credentials, issuer keys, and revocation lists across Pod replacements.
- **Managed Kubernetes operations**: Inspect the Deployment, StatefulSet, init container, KubeBlocks Cluster, Job, PVCs, Services, and Ingress in Canvas with native Kubernetes visibility.
- **Public HTTPS access**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirect, 32MiB upload bodies, and 300-second proxy timeouts.
- **Canvas, AI dialog, and resource cards**: Operate, debug, and resize the stack in one workspace while reviewing logs, events, and resource health.
- **Pay-as-you-go scaling**: Adjust CPU, memory, database capacity, and storage independently as issuers, recipients, and media volume grow.
- **Open-source control**: Run an AGPL-3.0 credentialing platform on infrastructure you own and connect it to your SMTP and storage services.

## Deployment Guide

1. Open the [Certo template](https://sealos.io/products/app-store/certo) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or customize them. Keep `use_postgresql` enabled for the managed PostgreSQL Cluster, or disable it for SQLite. Keep `enable_s3_storage` disabled for local uploads, or enable it for a public-read Sealos bucket. Pulling the pinned images, starting the database, binding the persistent claims, and passing all probes typically takes 2-3 minutes.
3. Open Canvas and confirm the frontend Deployment is `1/1 Running`, the backend StatefulSet is `1/1 Running` with zero restarts, the PostgreSQL Cluster is `Running` in PostgreSQL mode, every PVC is `Bound`, and the Services, Ingress, and App entry exist. The completed `pg-init` Job can disappear after its 300-second TTL.
4. Verify workload state, backend logs, and the public health endpoint:

```bash
kubectl -n <namespace> get deployment,statefulset,pod,svc,ingress,pvc,job,cluster | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=160
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

The health endpoint returns JSON with `status: ok` and `database: ok`. The backend log reports `Strapi started successfully`, the database client (`postgres` or `sqlite`), and the public URL. In PostgreSQL mode, `pg-init` completes after creating the `certo` database and `wait-for-postgres` exits before Strapi starts.

5. Open `https://<app-host>.<Sealos domain>/admin` and create the first Strapi administrator. Production mode skips Certo's development seed account, so this registration supplies the initial administrator credentials.
6. Open `https://<app-host>.<Sealos domain>/login` after creating a regular frontend user through `/api/auth/local/register`. In Strapi Admin **Content Manager**, create a published Profile with `profileType: Issuer`, the same email as the frontend user, and the matching owner user. Create a published Achievement with that Profile as `creator`.
7. Sign in at `/login`, open `/issue`, select the published achievement, and issue a credential to a test recipient. Open `/dashboard` or inspect the API response for the generated `urn:uuid:...` identifier, then verify it at `/verify`.
8. In S3 mode, confirm the bucket, backend storage environment, and upload behavior:

```bash
kubectl -n <namespace> get objectstoragebucket <app-name> -o yaml
kubectl -n <namespace> get statefulset <app-name>-backend -o yaml | grep -A3 UPLOAD_PROVIDER
kubectl -n <namespace> get secret object-storage-key -o yaml
```

The bucket uses `policy: publicRead`. Upload a media file from Strapi Admin **Media Library** and confirm its returned object URL serves the exact content. Anonymous object GET succeeds; anonymous listing and PUT requests return HTTP `403`.
9. Before deleting the Instance, back up all retained data. PostgreSQL mode follows `terminationPolicy: Delete`, while deleting the Instance also removes the derived SQLite, temporary, upload, and bucket resources owned by the template.

## Login and First Boot

Certo produces no preset administrator or user credentials in this template. `NODE_ENV=production` disables the development seed path that would otherwise create `admin@certo.com`.

1. Open `https://<app-host>.<Sealos domain>/admin`. On a fresh database, Strapi Admin shows its first-administrator registration form. The backend endpoint for this flow is `POST /admin/register-admin`; `/admin/auth/register-admin` returns HTTP `405`.
2. Enter the administrator's first name, last name, email, and a strong password. Strapi stores the administrator in the database and redirects to the admin sign-in page.
3. Sign in at `/admin` and open **Content Manager**. Create a **Profile** with a name, the frontend user's email, `profileType: Issuer`, and optional image or description. Set **Owner** to the matching Users & Permissions user, then **Publish** the Profile. `GET /api/profiles/me` resolves the profile by the signed-in user's email, and the owner relation enables multi-tenant edit and delete checks.
4. Create an **Achievement** with a name, description, criteria narrative, tags, and optional image. Set **Creator** to the published Issuer Profile, then **Publish** the Achievement. Only published achievements appear in `/issue`.
5. Create a regular frontend user with the public registration API:

```bash
curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/auth/local/register" \
  -H 'Content-Type: application/json' \
  -d '{"username":"issuer","email":"issuer@example.com","password":"ChangeThisPassword123!"}'
```

The response contains a user object and JWT. The `v1.0.0` `/register` page currently renders one username field while its submit handler requires both `firstName` and `lastName`, so the API is the reliable registration path.
6. Open `/login`, enter the email and password, and confirm the browser redirects to `/dashboard`. The account starts with Strapi's `Authenticated` role; issuer status comes from the published Profile with `profileType: Issuer` whose email matches the user.
7. Confirm issuer access by opening `/issue`. The page loads published achievements when the account resolves to an Issuer Profile. Without a matching Profile, it redirects to `/dashboard`.
8. Configure SMTP on the backend StatefulSet before using **Forgot Password**, `/reset-password`, or credential-notification email:

```bash
kubectl -n <namespace> set env statefulset/<app-name>-backend \
  SMTP_HOST=<smtp-host> SMTP_PORT=<smtp-port> \
  SMTP_USERNAME=<smtp-username> SMTP_PASSWORD=<smtp-password> \
  SMTP_FROM=<from-address> SMTP_SECURE=false SMTP_REQUIRE_TLS=false
kubectl -n <namespace> rollout restart statefulset/<app-name>-backend
```

Without SMTP, core registration, issuance, verification, and revocation work, while password-reset and notification delivery cannot reach recipients. Recover a locked-out Strapi administrator through operator database access or by configuring SMTP and using Strapi's recovery flow.

## Using Certo

### Achievements, issuance, and dashboard

Strapi Content Manager is the authoring interface for Profiles and Achievements. After publishing an Achievement with an Issuer Profile as its creator, open `/issue`, select the achievement, and add one or more recipients with names and email addresses.

- **Single issuance**: `POST /api/credentials/issue` accepts an achievement and recipient payload and creates one signed credential.
- **Batch issuance**: `POST /api/credentials/batch-issue` accepts an achievement ID and recipient array. Live validation issued three recipients in one request and received three `success: true` results.

```bash
curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/credentials/batch-issue" \
  -H "Authorization: Bearer <user-jwt>" \
  -H 'Content-Type: application/json' \
  -d '{"data":{"achievementId":3,"recipients":[{"name":"Ada Lovelace","email":"ada@example.com"},{"name":"Grace Hopper","email":"grace@example.com"}]}}'
```

Each successful result contains a `credentialId` in `urn:uuid:...` form and an incrementing `statusListIndex`. When the first credential is issued for an issuer, Certo generates and encrypts that issuer's Ed25519 keypair; subsequent credentials use the same issuer key. The `/issue` page clears its form and result list after a successful submission, so review issued credentials in `/dashboard` or through the response and API.
- **Dashboard**: `/dashboard` displays received and issued credentials for the signed-in profile. Live validation confirmed issued credentials appeared after batch issuance.
- **Data portability**: Authenticated profiles can export and import their own achievements, credentials, and evidence through `GET /api/profiles/me/export` and `POST /api/profiles/me/import`.
- **Scheduled issuance and webhooks**: Strapi Content Manager stores scheduled-issuance and webhook-subscription records. Webhooks use the in-memory event bus by default, so delivery does not survive a backend restart.

### Verification and revocation

Public verification requires no login. Open `/verify`, paste a credential's `urn:uuid:...` identifier, and submit it, or call the public API directly:

```bash
curl -fsS "https://<app-host>.<Sealos domain>/api/credentials/urn%3Auuid%3A<credential-uuid>/verify"
```

The response reports `verified: true` or `false` together with three checks: `not_revoked`, `not_expired`, and `proof`. For locally issued credentials, `proof` verifies the Ed25519 JWS against the issuer's public key. Live validation confirmed an active credential returned `verified: true` with all three checks successful.

Revoke a credential by its Strapi record ID with the authenticated endpoint or through Strapi Content Manager:

```bash
curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/credentials/<record-id>/revoke" \
  -H "Authorization: Bearer <user-jwt>" \
  -H 'Content-Type: application/json' \
  -d '{"reason":"Sealos QA revocation test"}'
```

The numeric record ID comes from the issued credential object; the verification URL uses the separate `credentialId` URN. Revocation sets `revoked: true`, stores the reason, and updates the issuer's revocation status list. Live validation confirmed a revoked credential returned `verified: false` with the `not_revoked` check reporting the reason, while an untouched credential remained verified.

### Uploads and storage modes

Uploads use Strapi's Media Library and are handled by the backend. Public frontend user tokens receive HTTP `403` from `/api/upload`; upload with the Strapi Admin session or an admin token through Media Library / `POST /upload`.

- **Local uploads (`enable_s3_storage=false`)**: The backend stores files under `/app/public/uploads` on a `1Gi` claim and serves them at `/uploads/<filename>`. Live validation uploaded a text file through Strapi Admin, recorded SHA-256 `670ba68c49977dcc6c8295c2568f2c453de315c00af1b05979dcd1a0988ecf86`, confirmed the same digest through the public `/uploads/...` URL, deleted the backend Pod, and confirmed the file remained readable.
- **S3 uploads (`enable_s3_storage=true`)**: The template creates `ObjectStorageBucket/<app-name>` with `policy: publicRead`, sets `UPLOAD_PROVIDER=s3`, and injects Sealos object-storage credentials through the optional Secret references. Uploaded objects receive public object URLs under the regional `objectstorageapi` endpoint. Live validation uploaded an object, confirmed SHA-256 `231537f22f9e5c24225a503a212d9b29a866d46e1d9e8d02ef9f3edc9687322a`, received HTTP `200` from the anonymous object URL, deleted the backend Pod, and confirmed the object remained available. Anonymous bucket listing and anonymous PUT returned HTTP `403`.

The public-read bucket makes uploaded objects readable by anyone who knows the object URL. Treat badge and profile images as public assets when enabling S3 mode. Switching modes creates a new deployment topology; the template does not migrate files between a claim and a bucket.

### PostgreSQL and SQLite modes

- **PostgreSQL (`use_postgresql=true`)**: Deploys KubeBlocks PostgreSQL `16.4.0` with database `certo` on a `1Gi` claim. `pg-init` creates the database idempotently, and `wait-for-postgres` gates backend startup. Live validation confirmed users, profiles, achievements, credentials, issuer keys, revocation lists, and upload metadata persisted in PostgreSQL across Pod replacement.
- **SQLite (`use_postgresql=false`)**: Sets `DATABASE_CLIENT=sqlite` and stores the database at `/app/.tmp/data.db` on the persistent `/app/.tmp` claim. The template emits no PostgreSQL Cluster, `pg-init` Job, PostgreSQL RBAC, or `wait-for-postgres` init container. Live validation confirmed the same admin login, user, credential issuance, upload, and persistence across backend Pod deletion with only the SQLite and local-upload claims.

Changing `use_postgresql` on an existing installation chooses a different data store and does not migrate existing rows. Choose the target mode for a new deployment before importing or reissuing data.

### API and access behavior

- **Public health and verification**: `GET /api/health` is public and checks database connectivity. Credential verification, certificate rendering, and published achievement/profile reads are public.
- **Authenticated routes**: Credential issuance, revocation, renewal, import, export, profile ownership, and administration require a valid Strapi user or admin token. Anonymous requests to protected APIs return HTTP `401`.
- **Issuer authorization model**: The frontend treats a user as an issuer when their resolved Profile has `profileType: Issuer` or `Both`; the Strapi role remains `Authenticated`.
- **Credential listing behavior**: In multi-tenant mode, `GET /api/credentials` can return an empty list because of Strapi 5 draft/published relation filtering. Use `/api/profiles/<profile-id>/issued-credentials` or `/api/profiles/<profile-id>/received-credentials` for reliable per-profile lists; Dashboard uses these profile-scoped endpoints.
- **Ingress routes**: Known routes resolve through the root Ingress; unknown `/api/*` paths return JSON HTTP `404` without crashing the backend.

## Storage and Persistence

- **PostgreSQL data (`data-${{ defaults.app_name }}-pg-postgresql-0`)**: A `1Gi` ReadWriteOnce claim on `openebs-backup`, present only when `use_postgresql=true`. It stores all Strapi tables, including users, profiles, achievements, credentials, issuer keys, revocation lists, audit logs, and upload metadata.
- **Backend temporary and SQLite volume (`vn-appvn-tmp-${{ defaults.app_name }}-backend-0`)**: A `1Gi` ReadWriteOnce claim always mounted at `/app/.tmp`. It stores Strapi temporary data and holds the SQLite database at `/app/.tmp/data.db` when PostgreSQL is disabled.
- **Local uploads (`vn-appvn-publicvn-uploads-${{ defaults.app_name }}-backend-0`)**: A `1Gi` ReadWriteOnce claim mounted at `/app/public/uploads` when `enable_s3_storage=false`. It stores achievement, profile, and credential media served through `/uploads`.
- **S3 bucket (`${{ defaults.app_name }}`)**: A Sealos `ObjectStorageBucket` with `publicRead` policy, present only when `enable_s3_storage=true`. It stores uploaded media separately and persists when the backend Pod is replaced.
- **KubeBlocks lifecycle**: The PostgreSQL Cluster uses `terminationPolicy: Delete`. Deleting the Sealos Instance removes the derived PostgreSQL Cluster and persistent claims owned by the template.
- **Backup set**: Back up the PostgreSQL claim (or `/app/.tmp/data.db`), `/app/.tmp`, local uploads when enabled, the S3 bucket when enabled, and the final `${{ defaults.app_name }}-backend` ConfigMap and environment secrets. Keep `ENCRYPTION_KEY` with PostgreSQL backups so stored issuer private keys remain decryptable.
- **Capacity growth**: The initial `1Gi` claims cover personal and small-team usage. Expand the database or `.tmp` volume as audit history, credentials, and key material grow; expand uploads or move to S3 mode as media increases.

## Scaling

The template pins the frontend Deployment and backend StatefulSet to one replica with `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`, and runs one PostgreSQL replica in PostgreSQL mode. It includes no HorizontalPodAutoscaler.

The backend uses ReadWriteOnce claims for local uploads and SQLite, and the default event bus is in-memory. A horizontally scaled deployment therefore requires S3 upload storage, a shared HA database, shared session/key consistency, and a durable event bus such as Redis Streams (`EVENT_BUS_PROVIDER=redis`) before increasing replicas. The template keeps single-replica topology so every supported branch has a consistent storage and session model.

Adjust CPU and memory through Canvas resource cards or by editing the Deployment and StatefulSet, one dimension at a time. The validated starting profile is:

- Frontend: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- Backend: requests `300m` CPU / `25Mi` memory, limits `3` CPU / `256Mi` memory.
- `wait-for-postgres` and `pg-init`: requests `50m` CPU / `12Mi` memory, limits `500m` CPU / `128Mi` memory.
- PostgreSQL `16.4.0`: requests `50m` CPU / `51Mi` memory, limits `500m` CPU / `512Mi` memory.

After each change, rerun cold start, Strapi Admin login, normal user registration, one credential issue and verify, one Pod replacement, and a 60-second cgroup sample. Check CPU utilization below 70% of the limit, CFS throttling below 10%, zero OOM kills, zero restarts, and stable readiness. Increase frontend memory for heavier browser workloads, backend CPU or memory for larger batches and media handling, and PostgreSQL resources as credential and audit volume grows.

Storage growth follows the same mode-specific path: expand PostgreSQL or `/app/.tmp` claims when data approaches capacity, and expand local uploads or switch to the S3 branch for larger media collections. If the storage class cannot expand online, schedule a maintenance window to create a larger replacement claim and migrate data.

## Troubleshooting

### Backend remains in Init or never becomes Ready

In PostgreSQL mode, `wait-for-postgres` waits for `pg_isready` against database `certo`, and `pg-init` creates that database. Check the Cluster, its Pod, the connection Secret, the Job, and recent events:

```bash
kubectl -n <namespace> get cluster,pod,pvc,svc,job | grep <app-name>
kubectl -n <namespace> describe pod <app-name>-backend-0
kubectl -n <namespace> logs statefulset/<app-name>-backend -c wait-for-postgres --tail=80
kubectl -n <namespace> logs job/<app-name>-pg-init --tail=80
```

Confirm the PostgreSQL Cluster is `Running`, `data-<app-name>-pg-postgresql-0` is `Bound`, and `<app-name>-pg-conn-credential` exists. The `pg-init` Job has `ttlSecondsAfterFinished: 300`, so a completed Job can disappear from normal listings; inspect PostgreSQL databases or Pod events when the Job is absent. In SQLite mode, check the `/app/.tmp` claim and backend logs instead.

### Strapi Admin returns 404 or cannot create the first administrator

The Strapi Admin paths must reach the backend Service on port `1337`. Verify the Ingress routes and backend health:

```bash
kubectl -n <namespace> get ingress <app-name> -o yaml
kubectl -n <namespace> get svc <app-name>-backend
curl -fsS https://<app-host>.<Sealos domain>/api/health
```

Use `/admin` for first-administrator registration, which calls `POST /admin/register-admin`; `/admin/auth/register-admin` returns HTTP `405`. Confirm `PUBLIC_URL`, `FRONTEND_URL`, and `CORS_ALLOWED_ORIGINS` all match the generated HTTPS hostname. Production mode skips the development `admin@certo.com` account; if registration reports an existing administrator, sign in or recover the account through SMTP.

### `/issue` redirects to Dashboard or shows no achievements

The signed-in user needs a published Profile with `email` equal to the user's email and `profileType: Issuer` or `Both`. Each available Achievement must be published and have that Profile set as `creator`. Verify through the API:

```bash
TOKEN=$(curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/auth/local" \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"issuer@example.com","password":"<password>"}' | jq -r .jwt)
curl -fsS -H "Authorization: Bearer $TOKEN" \
  "https://<app-host>.<Sealos domain>/api/profiles/me"
curl -fsS -H "Authorization: Bearer $TOKEN" \
  "https://<app-host>.<Sealos domain>/api/achievements"
```

Create or edit the Profile and Achievement in Strapi Admin **Content Manager**, attach the matching owner user and creator Profile, and click **Publish**. Draft records remain invisible to `/issue` and the public API.

### `/register` does not submit a new account

The `v1.0.0` registration page renders one username field while its submit handler requires both `firstName` and `lastName`, so the browser form can remain idle after submission. Register through the public API instead:

```bash
curl -fsS -X POST "https://<app-host>.<Sealos domain>/api/auth/local/register" \
  -H 'Content-Type: application/json' \
  -d '{"username":"issuer","email":"issuer@example.com","password":"ChangeThisPassword123!"}'
```

Then sign in at `/login`. Check backend logs for CORS or validation errors when a request still fails.

### Upload returns 403 or uploaded files disappear

The `/api/upload` endpoint requires Strapi Admin authorization; a regular frontend user token receives HTTP `403`. Upload from Strapi Admin **Media Library** or use an admin token for `POST /upload`.

```bash
kubectl -n <namespace> get statefulset <app-name>-backend \
  -o jsonpath='{range .spec.template.spec.containers[0].env[?(@.name=="UPLOAD_PROVIDER")]}{.name}={.value}{"\n"}{end}'
kubectl -n <namespace> get pvc | grep <app-name>
kubectl -n <namespace> get objectstoragebucket <app-name>
```

In local mode, confirm the `/app/public/uploads` claim is `Bound` and `UPLOAD_PROVIDER=local`. In S3 mode, confirm the bucket exists, `UPLOAD_PROVIDER=s3`, and the `object-storage-key` Secrets contain credentials and bucket names. The Ingress accepts files up to `32m`; larger uploads return HTTP `413`. Anonymous `GET` on a public object succeeds, while anonymous bucket listing and `PUT` return `403` by design.

### Credential verification fails after issuance or revocation

The verification URL takes the credential's `credentialId` URN, while the revoke URL takes the numeric Strapi record ID. Confirm both identifiers:

```bash
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=200 \
  | grep -E 'credentials|verify|revoke|error'
curl -fsS "https://<app-host>.<Sealos domain>/api/credentials/urn%3Auuid%3A<uuid>/verify"
```

`verified: false` with a `not_revoked` message means the credential was revoked; use a different active credential when testing. A `proof` failure usually indicates a changed `ENCRYPTION_KEY` against existing issuer keys or an incomplete database restore. Restore the original database with its matching encryption key, then restart the backend.

### Password reset or notification email never arrives

The template includes no SMTP service. Credential issuance still succeeds when email delivery fails, and the API reports the notification status. Add real SMTP variables to the backend StatefulSet, restart it, and inspect logs:

```bash
kubectl -n <namespace> set env statefulset/<app-name>-backend \
  SMTP_HOST=<smtp-host> SMTP_PORT=<smtp-port> \
  SMTP_USERNAME=<smtp-username> SMTP_PASSWORD=<smtp-password> \
  SMTP_FROM=<from-address>
kubectl -n <namespace> rollout restart statefulset/<app-name>-backend
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --tail=200 \
  | grep -i -E 'smtp|mail|reset|error'
```

Verify outbound SMTP reachability, TLS mode (`SMTP_SECURE`, `SMTP_REQUIRE_TLS`), and sender verification with your mail provider.

### Backend restarts, hits OOM, or shows CFS throttling

The final `3` CPU / `256Mi` backend profile peaked at `1.5363` cores and `192.03Mi` with zero OOM kills. `256Mi` leaves about `64Mi` of memory headroom for larger batches and uploads, so increase memory to `512Mi` when media processing or concurrent issuance grows.

```bash
kubectl -n <namespace> top pod -l app=<app-name>-backend --containers
kubectl -n <namespace> describe statefulset <app-name>-backend
kubectl -n <namespace> logs statefulset/<app-name>-backend -c <app-name>-backend --previous --tail=200
kubectl -n <namespace> get pod <app-name>-backend-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
```

Raise one resource dimension at a time, roll out a fresh Pod, and repeat login, issuance, verification, upload, and a 60-second sample. Keep requests aligned with the Sealos resource ladder.

### Getting help

- [Certo GitHub Issues](https://github.com/Schroedinger-Hat/certo/issues)
- [Certo self-hosting guide](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/docs/self-hosting.md)
- [Certo documentation index](https://github.com/Schroedinger-Hat/certo/tree/v1.0.0/docs)
- [Sealos documentation](https://sealos.io/docs)

## License

Certo is licensed under the [GNU Affero General Public License v3.0](https://github.com/Schroedinger-Hat/certo/blob/v1.0.0/LICENSE). Network use and modifications may carry AGPL source-availability obligations; review the license before operating a commercial service. This Sealos template follows the license of the `labring-actions/templates` repository.
