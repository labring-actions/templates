# Deploy and Host CaseCite on Sealos

CaseCite is an open-source, self-hosted legal RAG caselaw research and document analysis platform combining OCR, citation checking, contract review, drafting, tabular review, workflows, and a built-in Word add-in. This Sealos template deploys CaseCite (`ghcr.io/thomasunise/casecite:bf235d45389a30670c32a12fcdfbd32204ca814e`) backed by a managed KubeBlocks PostgreSQL `16.4.0` database (with a dedicated non-superuser `casecite_app` role enforcing row-level security), KubeBlocks Redis `7.2.7` (`noeviction`), and a `1Gi` `ReadWriteOnce` volume at `/app/data`.

![CaseCite GitHub repository](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/casecite/website-screenshot.webp)

## About Hosting CaseCite

CaseCite bundles an nginx frontend and FastAPI/Uvicorn backend in a single container, serving the web workspace on port `80`, the Word add-in task pane at `/addin/`, and API routes under `/api/v1/*`. On every cold start, `start.sh` fixes `/app/data` ownership, drops privileges to `appuser` via `gosu`, applies Alembic migrations, seeds clause-intel rules, and verifies that PostgreSQL row-level security (RLS) is active.

In production mode, CaseCite refuses to boot as a PostgreSQL superuser or without strong runtime secrets and explicit `ALLOWED_HOSTS`/`TRUSTED_PROXIES`. This template generates `SECRET_KEY`, `ENCRYPTION_SALT`, and `AUDIT_HMAC_KEY` automatically, provisions the `casecite` database and non-superuser role `casecite_app` (`NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`) via an idempotent `pg-init` Job, connects with `DB_SSL=internal` over the isolated cluster network, and pins kubelet `startupProbe`, `readinessProbe`, and `livenessProbe` `Host` headers to `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` so `TrustedHost` validation passes cleanly.

To prevent unauthorized takeover on a fresh deployment, self-service registration is disabled (`ALLOW_REGISTRATION=false`) and creating the first (admin) account requires the deployment input `registration_bootstrap_token`. Bring-your-own-key LLM and embedding providers (OpenAI, Anthropic, Voyage, or OpenAI-compatible endpoints) can be configured after login under **Settings**.

## Common Use Cases

- **Matter research and document analysis**: Upload PDFs (with built-in Tesseract OCR) and run citation-backed Q&A over a private matter corpus stored in embedded ChromaDB (`/app/data/chroma`) and PostgreSQL.
- **Contract review and redlining**: Review, redline, and compare contracts against seeded clause-intel rules (32 canonicals, 24 rules, 104 requirements seeded on first boot).
- **Tabular review and multi-step workflows**: Extract structured fields across multiple contracts and run repeatable legal workflows with audit logging.
- **Microsoft Word add-in**: Load the built-in Word add-in task pane served from `/addin/` with its dynamic manifest at `/api/v1/addin/manifest.xml`.

## Dependencies for CaseCite Hosting

### Deployment Dependencies

- [CaseCite GitHub repository](https://github.com/thomasunise/casecite)
- [CaseCite deployment guide](https://github.com/thomasunise/casecite/blob/main/docs/deployment.md)
- [CaseCite environment reference](https://github.com/thomasunise/casecite/blob/main/.env.example)
- [CaseCite Coolify Compose reference](https://github.com/thomasunise/casecite/blob/main/docker-compose.yml)

## Implementation Details

**Architecture Components:**

- **StatefulSet (`${{ defaults.app_name }}`)**: Single-replica unified CaseCite container (nginx on port `80` proxying `/api/*` to Uvicorn on `127.0.0.1:8000` running as `appuser`), with a `wait-for-pg` init container verifying `casecite_app` connectivity before startup.
- **KubeBlocks PostgreSQL Cluster (`${{ defaults.app_name }}-pg`)**: Managed `postgresql-16.4.0` single-replica database with KubeBlocks-managed pod RBAC and `1Gi` `ReadWriteOnce` storage on `openebs-backup`.
- **KubeBlocks Redis Cluster (`${{ defaults.app_name }}-redis`)**: Managed `redis-7.2.7` replication cluster (`redis` + `redis-sentinel`, verified `maxmemory-policy: noeviction` for token revocations and lockout counters) with KubeBlocks-managed pod RBAC and `1Gi` `ReadWriteOnce` volumes.
- **Database Init Job (`${{ defaults.app_name }}-pg-init`)**: Uses `postgres:16.4-alpine` to idempotently create database `casecite` and non-superuser role `casecite_app` (`NOSUPERUSER NOBYPASSRLS`) owning both `casecite` and schema `public`.
- **Persistent Volume (`vn-appvn-data`)**: `1Gi` `ReadWriteOnce` PVC mounted at `/app/data` for encrypted uploads, embedded ChromaDB vectors, audit logs, and user settings.
- **Service (`${{ defaults.app_name }}`)**: `ClusterIP` Service forwarding port `80` to container port `http` (`80`).
- **Ingress (`${{ defaults.app_name }}`)**: Public HTTPS Ingress with automatic TLS, `32m` body limit (standard Sealos default; raise in Canvas if uploading larger PDFs), and `300s` timeouts.
- **App CR (`${{ defaults.app_name }}`)**: Registers the Sealos launch card pointing to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

**Configuration:**

- **Images**: `ghcr.io/thomasunise/casecite:bf235d45389a30670c32a12fcdfbd32204ca814e@sha256:2b2a2e74141e02d8a8435b0b74c1e0798bea51948ba1350b9150d9246f73b5f3` (`amd64`, ~277 MB compressed) and helper `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c` (`IfNotPresent`).
- **Required Input**: `registration_bootstrap_token` protects first-time admin registration via `/api/v1/auth/register`.
- **Auto-generated Secrets**: `SECRET_KEY` (64 chars), `ENCRYPTION_SALT` (32 chars), and `AUDIT_HMAC_KEY` (64 chars) are generated once via template defaults. Keep them stable after first boot so encrypted uploads, API keys, and audit chains remain valid.
- **Database and Cache Wiring**: `PG_HOST`, `PG_PORT`, and `PG_PASSWORD` come from `${{ defaults.app_name }}-pg-conn-credential`, composing `DATABASE_URL=postgresql+asyncpg://casecite_app:$(PG_PASSWORD)@$(PG_HOST):$(PG_PORT)/casecite` with `DB_SSL=internal`. `REDIS_PASSWORD` comes from `${{ defaults.app_name }}-redis-redis-account-default`, composing `REDIS_URL=redis://default:$(REDIS_PASSWORD)@$(REDIS_HOST):$(REDIS_PORT)/0`.
- **Security Posture**: `ENVIRONMENT=production`, `DEBUG=false`, `ALLOW_REGISTRATION=false`, `DISK_ENCRYPTION_ACKNOWLEDGED=true`, `CORS_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`, `TRUSTED_PROXIES=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`.
- **Health Probes**: HTTP `startupProbe` (`300s` budget), `readinessProbe`, and `livenessProbe` on `GET /health` with `Host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Persistence**: `/app/data` (`1Gi` `ReadWriteOnce`), PostgreSQL `data` (`1Gi` `ReadWriteOnce`, 35 tables initialized), Redis `data` (`1Gi` `ReadWriteOnce` per component).

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| CaseCite (`${{ defaults.app_name }}`) | 100m | 1 | 51Mi | 512Mi | `1Gi` ReadWriteOnce at `/app/data` (`ephemeral-storage` `256Mi` / `1Gi`) |
| Init container (`wait-for-pg`) | 50m | 500m | 12Mi | 128Mi | None |
| DB init Job (`${{ defaults.app_name }}-pg-init`) | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL (`${{ defaults.app_name }}-pg`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |
| Redis (`${{ defaults.app_name }}-redis` `redis`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |
| Redis Sentinel (`${{ defaults.app_name }}-redis` `redis-sentinel`) | 50m | 500m | 51Mi | 512Mi | `1Gi` ReadWriteOnce (`openebs-backup`) |

Live validation on Sealos (2026-12-23): initial `1 CPU / 1024Mi` held `267.1-269.1MiB` idle memory with `7/248` cold-start CFS throttling (`0` new throttled periods after startup), zero OOM kills, and zero restarts. Tuning down to `1 CPU / 512Mi` (`100m / 51Mi` requests) held `239.2-239.7MiB` steady memory with `11/112` cold-start CFS throttling, `0` new throttled periods over a 10-second check, zero OOM kills, and zero restarts.

## Why Deploy CaseCite on Sealos?

- **One-click production security stack**: Provision CaseCite, KubeBlocks PostgreSQL `16.4.0` with non-superuser RLS role setup, Redis `7.2.7` (`noeviction`), persistent storage, HTTPS Ingress, and App card together.
- **Database row-level security out of the box**: The init Job sets up `casecite_app` (`NOSUPERUSER NOBYPASSRLS`) automatically so CaseCite enforces per-user tenant isolation immediately.
- **Pay-as-you-go resources**: Start from the lean `1 CPU / 512Mi` baseline and scale up only for heavy OCR or concurrent tabular reviews.
- **Persistent storage**: Retain uploaded documents, ChromaDB embeddings, audit logs, and database records across Pod replacements.
- **Automatic HTTPS**: Serve the React app, API, and Microsoft Word add-in manifest over managed TLS certificates.
- **Canvas operations**: Configure optional AI provider keys, raise upload body limits, restart workloads, and resize volumes directly in Sealos Canvas.
- **Kubernetes visibility**: Inspect init Jobs, PostgreSQL/Redis readiness, events, and structured JSON logs in an isolated namespace.
- **Sealos AI dialog**: Ask the built-in assistant to inspect Alembic migrations, probe responses, or Redis policy status.

## Deployment Guide

1. Open the [CaseCite template](https://sealos.io/products/app-store/casecite) and click **Deploy Now**.
2. Enter a strong `registration_bootstrap_token` (required). Image pull, PostgreSQL and Redis startup, role initialization, Alembic migrations, and clause-intel seeding typically complete in 2-3 minutes.
3. Open Sealos Canvas and confirm `${{ defaults.app_name }}-pg` and `${{ defaults.app_name }}-redis` are `Running`, `${{ defaults.app_name }}` is `1/1 Ready`, and PVC `vn-appvn-data-<app-name>-0` is `Bound`.
4. Open the **CaseCite** App card (or visit `https://<app-host>.<Sealos domain>`) to verify the interface loads cleanly.

## First-Time Admin Registration and Login

- **Entry URL**: `https://<app-host>.<Sealos domain>`
- **Credential source**: No default account exists. The first registered account becomes the administrator and requires the exact `registration_bootstrap_token` value supplied at deployment.
- **First-login steps**:
  1. Register the first admin account via CSRF-protected API call (per upstream docs):
     ```bash
     DOMAIN="<app-host>.<Sealos domain>"
     CSRF=$(curl -s -c /tmp/casecite.jar "https://$DOMAIN/api/v1/csrf-token" \
       | python3 -c 'import sys, json; print(json.load(sys.stdin)["csrf_token"])')
     curl -s -b /tmp/casecite.jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \
       -d '{"email":"admin@example.com","name":"Admin","password":"<12+ chars, upper, lower, number, symbol>","bootstrap_token":"<registration_bootstrap_token>"}' \
       "https://$DOMAIN/api/v1/auth/register"
     rm -f /tmp/casecite.jar
     ```
  2. Open `https://<app-host>.<Sealos domain>` and sign in with that email and password.
  3. Navigate through **Matter Strategy** (`/research`), **Contracts** (`/contracts`), **Drafting** (`/drafting`), **Tabular Review** (`/review-tables`), **Workflows** (`/workflows`), and **Case Lookup** (`/tools/case-lookup`). Add your LLM/embedding API keys in **Settings** when ready.
- **Expected unauthenticated responses**: `GET /` and `GET /health` return `HTTP 200`; `GET /api/v1/documents` returns `HTTP 401`; missing static assets return `HTTP 404`; registering with an invalid bootstrap token or attempting a second self-service registration returns `HTTP 403`.

## Scaling

CaseCite runs as a **1-replica** StatefulSet (`UVICORN_WORKERS=1`) because embedded ChromaDB uses a single-process SQLite store on the `ReadWriteOnce` `/app/data` volume. Keep the application workload at 1 replica unless you migrate to an external vector database (`VECTOR_DB=pinecone`).

For faster OCR or heavier concurrent reviews, raise the StatefulSet CPU and memory limits in Sealos Canvas. If uploaded documents or embeddings exceed `1Gi`, expand the `/app/data` PVC and PostgreSQL `data` PVC from Sealos storage management without data loss.

## Troubleshooting

### Startup probe returns `HTTP 400` if `Host` header is removed

- **Symptom**: Removing `httpHeaders` from the `startupProbe`, `readinessProbe`, or `livenessProbe` causes kubelet probes to fail with `HTTP 400` (`GET /health HTTP/1.0 400`).
- **Fix**: Keep the `Host: ${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` header on all three HTTP probes so FastAPI's `TrustedHost` validation matches `ALLOWED_HOSTS`.

### `GET /api/v1/auth/azure/config` logs `HTTP 503 Azure AD not configured`

- **Symptom**: Opening the login screen logs one `HTTP 503` for `/api/v1/auth/azure/config`.
- **Fix**: This is expected when optional Azure AD SSO environment variables (`MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID`) are unset. Local password authentication continues normally.

### Uploading PDFs larger than 32 MB returns `HTTP 413`

- **Symptom**: Large scanned PDFs fail at the Ingress layer before reaching CaseCite.
- **Fix**: CaseCite supports uploads up to 100 MB, while the default Sealos Ingress annotation sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`. Raise that annotation to `100m` in Sealos Canvas if needed.

### Official Support

- [CaseCite GitHub Issues](https://github.com/thomasunise/casecite/issues)
- [CaseCite documentation](https://github.com/thomasunise/casecite/tree/main/docs)

## License

CaseCite is distributed under the [Apache License 2.0](https://github.com/thomasunise/casecite/blob/main/LICENSE).
