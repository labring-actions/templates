# Deploy and Host Auto Ontology on Sealos

Auto Ontology is an open-source enterprise semantic layer from NVIDIA that generates and reconciles ontologies from database metadata for Web, API, and LLM workflows. This Sealos template deploys Auto Ontology v1.5.0 with the Next.js frontend, FastAPI backend, ingestion worker, Alembic/Prisma migration Jobs, and KubeBlocks PostgreSQL 16.4 with `pgvector 0.8.0`.

![Auto Ontology Settings dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/auto-ontology/website-screenshot.webp)

## About Hosting Auto Ontology

Auto Ontology aligns closely with NVIDIA's official Kubernetes Helm chart (`helm/auto-ontology`), splitting the platform into three stateless services backed by one PostgreSQL database with `pgvector`: the Next.js frontend (port `3000`, Better Auth), the FastAPI semantic backend (port `3001`), and the ingestion worker service (port `3002`). Separate schema migration Jobs own `public` (Alembic revision `9551aa9edbb4`) and `frontend` (Prisma), preventing table collisions.

Self-service sign-up is disabled by upstream design. On first startup, the frontend idempotently creates the bootstrap administrator account from `AUTO_ONTOLOGY_ADMIN_EMAIL` (configurable input) and `AUTO_ONTOLOGY_ADMIN_PASSWORD` (auto-generated 24-character secret). Database connections and optional NVIDIA NIM / OpenAI-compatible API keys can be added inside **Settings** or passed at deployment time.

## Common Use Cases

- **Enterprise Semantic Layer**: Build governed business terms, tags, rules, and relationships on top of connected analytical databases.
- **Deterministic Text-to-SQL Context**: Provide verified schema grounding and semantic retrieval for LLM agents and analysts.
- **Collaborative Ontology Governance**: Manage users, groups, roles, SSO providers, and API tokens from one self-hosted control plane.
- **Automated Metadata Ingestion**: Run schema extraction and vector indexing through the dedicated ingestion worker backed by `pgvector`.

## Dependencies for Auto Ontology Hosting

This template provisions a KubeBlocks PostgreSQL `16.4.0` cluster (with `pgvector 0.8.0` enabled by `pg-init`), schema migration Jobs, the backend API, the ingestion worker, the Next.js frontend, Services, HTTPS Ingress, and a Sealos App entry. An LLM API key (`nvidia_api_key`, optional) is required only when running chat follow-up resolution, reasoning, or embedding tasks.

### Deployment Dependencies

- [Auto Ontology GitHub repository](https://github.com/NVIDIA/auto-ontology) - Upstream source code, Helm chart, and releases
- [Auto Ontology authentication docs](https://github.com/NVIDIA/auto-ontology/blob/main/docs/authentication.md) - Better Auth bootstrap admin, SSO redirect URI, and API token guide
- [Auto Ontology Helm chart](https://github.com/NVIDIA/auto-ontology/tree/main/helm/auto-ontology) - Official Kubernetes architecture reference

## Implementation Details

**Architecture Components:**

- **PostgreSQL (`-pg`)**: KubeBlocks `postgresql-16.4.0` single-replica Cluster with a `1Gi` `openebs-backup` PVC, plus RBAC (`ServiceAccount`, `Role`, `RoleBinding`).
- **Database init Job (`-pg-init`)**: Creates the `auto_ontology` database, enables the `vector` extension (`pgvector 0.8.0`), and prepares `frontend` and `vdb` schemas.
- **Backend migrate Job (`-backend-migrate`)**: Runs `nvcr.io/nvidia/auto-ontology:1.5.0 migrate` to advance Alembic to revision `9551aa9edbb4` (46 `public.*` tables).
- **Frontend migrate Job (`-frontend-migrate`)**: Runs `nvcr.io/nvidia/auto-ontology-frontend:1.5.0` `sh prisma/migrate.sh` to create 20 `frontend.*` tables.
- **Ingestion worker (`-ingestion`)**: Single-replica Deployment on port `3002` (`args: ["ingestion_service"]`), gated on `alembic_version='9551aa9edbb4'`.
- **Backend API (`-backend`)**: Single-replica Deployment on port `3001` (`args: ["server"]`), gated on Alembic revision `9551aa9edbb4` and Prisma `target_db` columns (`messages.target_db`, `conversation_analytics.target_db`).
- **Frontend Web UI (`auto-ontology`)**: Single-replica Next.js 16.4.6 Deployment on port `3000`, gated on `frontend.user`, exposing `/login`, `/chat`, `/discovery`, `/terms`, `/analysis`, `/exploration`, `/data`, `/analytics`, and `/settings`.
- **Services & Ingress**: Internal ClusterIP Services for ingestion (`3002`), backend (`3001`), and frontend (`3000`); Sealos-managed HTTPS Ingress routes `/` to the frontend (`3000`) with a Sealos App entry.

**Configuration:**

- **Images**: `nvcr.io/nvidia/auto-ontology:1.5.0@sha256:19e158a8e997197628202c0cb61ef5ec4d31c67129e61f0effeecb63d13f09a0` and `nvcr.io/nvidia/auto-ontology-frontend:1.5.0@sha256:460639f3c300282280f1d8ca3d5a83a3557ea98fb3f12464a8918bb3165a0116` (`linux/amd64`)
- **Ports**: Frontend `3000` (public via HTTPS Ingress), backend `3001` (internal), ingestion `3002` (internal)
- **Public & internal URLs**: `APP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `PYTHON_API_URL=http://<app>-backend.<ns>.svc.cluster.local:3001`, `INGESTION_SERVICE_URL=http://<app>-ingestion.<ns>.svc.cluster.local:3002`
- **Authentication**: `AUTH_SECRET` (48-char random default), `AUTO_ONTOLOGY_ADMIN_EMAIL` (required input, default `admin@example.com`), `AUTO_ONTOLOGY_ADMIN_PASSWORD` (24-char auto-generated secret)
- **Optional LLM key**: `nvidia_api_key` feeds `NVIDIA_API_KEY` and `DEFAULT_MODELS_API_KEY`
- **Database**: KubeBlocks `postgresql-16.4.0` (`auto_ontology` database) wired via `secretKeyRef` from `<app>-pg-conn-credential`
- **Health probes**: Frontend `/api/health` (readiness/startup) and `/` (liveness); backend `/api/health` and `/api/health/live`; ingestion `/health` and `/health/live`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend (`auto-ontology`) | 200m | 2 | 51Mi | 512Mi | - |
| Backend (`-backend`) | 100m | 1 | 102Mi | 1024Mi | - |
| Ingestion (`-ingestion`) | 100m | 1 | 51Mi | 512Mi | - |
| PostgreSQL (`-pg`) | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Init & wait containers | 50m | 500m | 12Mi | 128Mi | - |
| Migrate Jobs (`-backend-migrate`, `-frontend-migrate`) | 100m | 1 | 51Mi | 512Mi | - |

Live validation on Sealos Cloud verified database migrations (`vector 0.8.0`, 46 `public.*` tables at `9551aa9edbb4`, 20 `frontend.*` tables), `/api/health` (`200`), unauthenticated `/api/terms` (`401`), missing-route `404`, Better Auth admin login (`/login` -> `/chat`), `/data`, `/settings/connections`, and `/discovery`, plus a 60-second stability window: frontend settled at `164.5Mi` (`4/69 = 5.8%` CFS throttled, down from `42.9%` at 1 CPU), backend at `429.5Mi` (`22/326 = 6.7%` CFS throttled, raised from `512Mi`), and ingestion at `213.8Mi` (`6/911 = 0.66%` CFS throttled), all with zero OOM kills or restarts.

## Why Deploy Auto Ontology on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying Auto Ontology on Sealos gives you:

- **One-Click Deployment**: Provision KubeBlocks PostgreSQL with `pgvector`, schema migration Jobs, and all three app services automatically.
- **Pay-As-You-Go Resources**: Keep compute tuned to measured baselines and scale up when running heavy ingestion jobs.
- **Automatic HTTPS & Better Auth Origin**: Wire `APP_URL` and TLS certificates automatically so session cookies and CSRF checks work immediately.
- **Persistent Managed Database**: Store ontologies, conversations, users, and embeddings on KubeBlocks PostgreSQL with backups.
- **Canvas & AI Dialog Operations**: Retrieve `AUTO_ONTOLOGY_ADMIN_PASSWORD`, inspect logs, and manage connections or scaling directly from Sealos Canvas or the AI dialog.

## Deployment Guide

1. Open the [Auto Ontology template](https://sealos.io/products/app-store/auto-ontology) and click **Deploy Now**.
2. Confirm the generated application name, public domain, `admin_email` (default `admin@example.com`), and optional `nvidia_api_key`, then start deployment.
3. Wait 2-3 minutes (cold pull of the NVIDIA images may take 3-5 minutes) until PostgreSQL, migration Jobs, ingestion, backend, and frontend are Ready in Sealos Canvas.
4. Retrieve the auto-generated `AUTO_ONTOLOGY_ADMIN_PASSWORD` from the frontend workload's **Environment Variables** panel in Sealos Canvas and sign in at the public HTTPS URL.

## Login and Access

Self-service sign-up is disabled; Auto Ontology seeds the single bootstrap administrator on frontend startup:

1. In **Sealos Canvas**, open the main `auto-ontology` Deployment -> **Environment Variables** and copy `AUTO_ONTOLOGY_ADMIN_PASSWORD`.
2. Open `https://<app_host>.<domain>` (redirects `307` to `/login?next=%2F`).
3. Enter your `admin_email` (default `admin@example.com`) and the copied `AUTO_ONTOLOGY_ADMIN_PASSWORD`, then click **Sign in**.
4. You land on `/chat`. Open **Settings -> Connections** to connect your target databases, and **Settings -> Users / Groups / Single Sign-On** to invite teammates or configure SSO (`<APP_URL>/api/auth/sso/callback`).
5. **Unauthenticated behavior**: Calling `/api/terms` or other protected API routes without a session cookie or `x-api-key` returns HTTP `401`; `/api/health` returns `200 {"status":"ok","postgres":{"status":"ok"}}`.
6. **Password recovery / rotation**: Because `seed-admin` re-applies `AUTO_ONTOLOGY_ADMIN_PASSWORD` on every frontend startup, updating that environment variable in Sealos Canvas and restarting the frontend Deployment resets the administrator password immediately.

## Scaling

Keep PostgreSQL at `1` replica (`1Gi` `ReadWriteOnce` PVC) and keep the three stateless services (`auto-ontology`, `-backend`, `-ingestion`) at `1` replica by default for personal/team workloads. When running larger metadata crawls or multi-user semantic queries, increase CPU/memory vertically (for example backend `2 CPU / 2048Mi` and frontend `2 CPU / 1024Mi`) in Sealos Canvas, and expand the PostgreSQL PVC as embeddings grow.

## Troubleshooting

### Backend logs show `NON_REASONING_API_KEY is not set` or `No connections configured`

Those messages are expected before you configure an LLM API key and database connection. Pass `nvidia_api_key` at deploy time (or add provider credentials later) and create database connections under **Settings -> Connections**.

### Frontend or backend waits in `PodInitializing` during first boot

Init containers wait for `pg-init`, `backend-migrate` (`public.alembic_version='9551aa9edbb4'`), and `frontend-migrate` (`frontend.user` plus `messages.target_db` and `conversation_analytics.target_db`). Allow 3-5 minutes for `nvcr.io/nvidia/auto-ontology:1.5.0` (351 MB) to pull on a cold node, and inspect the migration Job logs in Sealos Canvas if it stalls longer.

### Additional Support

- [Auto Ontology Documentation](https://github.com/NVIDIA/auto-ontology/tree/main/docs)
- [Auto Ontology GitHub Issues](https://github.com/NVIDIA/auto-ontology/issues)

## License

This Sealos template is provided under the template repository license. Upstream Auto Ontology is licensed under the Apache-2.0 License.
