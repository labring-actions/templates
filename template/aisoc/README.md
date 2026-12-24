# Deploy and Host AiSOC on Sealos

AiSOC is an open-source, self-hosted AI Security Operations Center (SOC) featuring alert triage, MITRE ATT&CK investigation, deterministic offline agent workflows (no API keys required), and a replayable decision ledger. This Sealos template deploys the lean `v24.5.0` production stack (`aisoc-web`, `aisoc-core-api`, `aisoc-agents`, and `aisoc-realtime`) in a single-replica StatefulSet backed by KubeBlocks PostgreSQL `16.4.0` and Redis `7.2.7`, with automatic schema migration, Fernet vault key generation, and first-admin bootstrapping.

![AiSOC official English website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/aisoc/website-screenshot.webp)

## About Hosting AiSOC

Following the upstream lean deployment architecture (`infra/fly/README.md`), the template co-locates four digest-pinned `v24.5.0` containers inside one single-replica StatefulSet: `aisoc-web` (Next.js console on port `3000`), `api` (FastAPI core API on port `8000`), `agents` (LangGraph orchestrator on port `8084` running in `deterministic` offline mode), and `realtime` (WebSocket gateway on port `4000`). A `migrate-and-bootstrap` initContainer generates a persistent 32-byte urlsafe-base64 Fernet `AISOC_CREDENTIAL_KEY` under `/opt/aisoc/keys/credential.key`, runs `python -m app.scripts.run_migrations`, and creates the initial administrator via `python -m app.scripts.bootstrap_admin --password-stdin`. KubeBlocks PostgreSQL `16.4.0` (initialized by `pg-init` Job) enforces row-level security through the runtime `aisoc_app` role, and KubeBlocks Redis `7.2.7` (`replication` topology) backs queuing, caching, and pub/sub.

Live Sealos validation verified all `182` PostgreSQL `16.4.0` migrations created `226` tables, `admin@example.com` bootstrapped cleanly as an active administrator, browser login reached `/onboarding` (`Get started | AiSOC`), and navigating `/alerts`, `/cases`, `/threat-intel`, and `/settings` succeeded with zero restarts and zero OOM kills. In the final tuned allocation, `aisoc-web` measured `98.6MiB` (`0/61 = 0.00%` throttled at `2` CPU), `api` measured `244.6MiB` (`1/143 = 0.70%` throttled at `1` CPU), `agents` measured `145.1MiB` (`1/121 = 0.83%` throttled at `1` CPU), and `realtime` measured `25.8MiB` (`5/98 = 5.10%` throttled at `1` CPU).

## Common Use Cases

- **Self-hosted alert triage and case console**: Centralize alerts, investigation queues, cases, and MITRE coverage views behind HTTPS login.
- **Zero-key deterministic AI evaluation**: Explore AiSOC workflows immediately with `AISOC_AGENT_MODE=deterministic` before connecting external LLM keys.
- **Auditable security investigation ledger**: Review step-by-step agent decisions, detections, and compliance dashboards in one workspace.
- **API and WebSocket automation**: Integrate external workflows through `/api/v1/*` and `/ws/*` on the same Sealos hostname.

## Dependencies for AiSOC Hosting

- A Sealos workspace capable of scheduling one StatefulSet (`web` `2/256Mi`, `api` `1/512Mi`, `agents` `1/256Mi`, `realtime` `1/128Mi`), KubeBlocks PostgreSQL `16.4.0` (`500m/512Mi`, `1Gi`), KubeBlocks Redis `7.2.7` replication (`redis` + `sentinel`, `500m/512Mi` and `1Gi` each), and one `1Gi` `openebs-backup` PVC for `/opt/aisoc/keys`.
- A valid email domain for `admin_email` (for example `admin@example.com`; Pydantic `EmailStr` rejects `.local`, `.test`, and `.invalid`).

### Deployment Dependencies

- [AiSOC official documentation](https://beenuar.github.io/AiSOC/) - Product overview, architecture, and runbooks.
- [AiSOC GitHub repository](https://github.com/beenuar/AiSOC) - Source code, releases, and container builds.
- [AiSOC lean deployment reference](https://github.com/beenuar/AiSOC/blob/main/infra/fly/README.md) - Upstream four-service topology using PostgreSQL and Redis.

## Implementation Details

### Architecture Components

- **StatefulSet (`${{ defaults.app_name }}`)**: Co-locates `aisoc-web` (`3000`), `api` (`8000`), `agents` (`8084`), and `realtime` (`4000`) with a `migrate-and-bootstrap` initContainer.
- **Database init Job (`${{ defaults.app_name }}-pg-init`)**: Runs `postgres:16.4-alpine` to create database `aisoc` idempotently.
- **PostgreSQL (`${{ defaults.app_name }}-pg`)**: KubeBlocks `postgresql-16.4.0` cluster (`1` replica, `1Gi` `openebs-backup`).
- **Redis (`${{ defaults.app_name }}-redis`)**: KubeBlocks `redis-7.2.7` replication cluster (`redis` + `redis-sentinel`, `1Gi` `openebs-backup` each).
- **ConfigMap (`${{ defaults.app_name }}`)**: Supplies `/opt/aisoc/api-start.sh` and `/opt/aisoc/agents-start.sh` to load `/opt/aisoc/keys/credential.key` and construct PostgreSQL URLs at runtime.
- **Persistent volume (`vn-optvn-aisocvn-keys`)**: `1Gi` `openebs-backup` ReadWriteOnce claim storing the Fernet encryption key at `/opt/aisoc/keys/credential.key`.
- **Service (`${{ defaults.app_name }}`)**: Single ClusterIP forwarding `80 -> 3000`, `8000 -> 8000`, `8084 -> 8084`, and `4000 -> 4000`.
- **HTTP & WS Ingress (`${{ defaults.app_name }}`, `${{ defaults.app_name }}-ws`)**: Routes `/` first (for Launchpad URL discovery), `/api/v1` and `/auth` to `api:8000`, `/api/v1/contextual`, `/api/v1/playbooks`, `/api/v1/hunt`, `/api/v1/hunts`, `/api/v1/copilot`, and `/api/v1/explain` to `agents:8084`, and `/ws` over WebSocket (`3600s` timeouts) to `realtime:4000`.
- **App (`${{ defaults.app_name }}`)**: Sealos Desktop link card opening `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.

### Configuration

- **Images (`v24.5.0`)**: `ghcr.io/beenuar/aisoc-web:v24.5.0@sha256:d71ff592b89786f264064826f9970fb19356662491750225af4e64b7f3800f79`, `ghcr.io/beenuar/aisoc-core-api:v24.5.0@sha256:72165c71f4f26b032a42cf5dc2b644867fce6b0f7bb906615878932376c5cfb9`, `ghcr.io/beenuar/aisoc-agents:v24.5.0@sha256:3ff35d11c38efb65987360c3112007f0e2b6fe9788638c006dfc60586a4a309d`, `ghcr.io/beenuar/aisoc-realtime:v24.5.0@sha256:91010c46bfdc44b6787390eb50b0b329f46e810446018674148d7bac3c5a0bbc`, and `public.ecr.aws/docker/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`.
- **User inputs**: `admin_email` (default `admin@example.com`) and `admin_username` (default `admin`).
- **Generated defaults**: `secret_key`, `jwt_secret`, `realtime_jwt_secret`, `realtime_internal_token`, `aisoc_service_token`, `aisoc_api_service_token`, `aisoc_agents_service_token`, `aisoc_internal_token`, `aisoc_approval_token_secret`, `metrics_token`, `aisoc_app_db_password`, and `admin_password`.
- **Production posture**: `ENVIRONMENT=production`, `AISOC_DEV_MODE=0`, `AISOC_ALLOW_CLEARTEXT_DB=1`, `AISOC_AGENT_MODE=deterministic`, `AISOC_CORS_ORIGINS` and `ALLOWED_ORIGINS` locked to the assigned Sealos origin, and `PASSKEY_RP_ID` matching the Sealos hostname.
- **Health probes**: `aisoc-web` probes HTTP `/`, `api` and `agents` probe HTTP `/readyz` (readiness/startup) and `/health` (liveness), and `realtime` uses TCP socket probes on port `4000` (because `/healthz` reports `503` when optional Kafka brokers are absent).

### Resource Allocation

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | --- | --- | --- | --- | --- |
| Console (`${{ defaults.app_name }}`) | `200m` | `2` | `25Mi` | `256Mi` | Stateless |
| Core API (`api`) | `100m` | `1` | `51Mi` | `512Mi` | Reads `/opt/aisoc/keys` |
| Agents (`agents`) | `100m` | `1` | `25Mi` | `256Mi` | Reads `/opt/aisoc/keys` |
| Realtime (`realtime`) | `100m` | `1` | `12Mi` | `128Mi` | Stateless |
| Init/Migrate (`migrate-and-bootstrap`) | `100m` | `1` | `51Mi` | `512Mi` | `1Gi` `/opt/aisoc/keys` (`openebs-backup`) |
| PG Init Job (`pg-init`) | `50m` | `500m` | `12Mi` | `128Mi` | Stateless |
| PostgreSQL (`-pg`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |
| Redis (`-redis`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |
| Redis Sentinel (`-redis-sentinel`) | `50m` | `500m` | `51Mi` | `512Mi` | `1Gi` (`openebs-backup`) |

Live Sealos validation measured `web` at `98.6MiB` (`0/61 = 0.00%` throttled at `2` CPU), `api` at `244.6MiB` (`1/143 = 0.70%` throttled at `1` CPU), `agents` at `145.1MiB` (`1/121 = 0.83%` throttled at `1` CPU), and `realtime` at `25.8MiB` (`5/98 = 5.10%` throttled at `1` CPU) with zero OOM kills and zero restarts.

## Why Deploy AiSOC on Sealos?

- **One-click lean stack**: Provisions the four core AiSOC services, PostgreSQL `16.4.0`, Redis `7.2.7`, migrations, Fernet vault key, and HTTPS/WS routing from one [Sealos](https://sealos.io) template.
- **No dev-mode bypass**: Runs with `ENVIRONMENT=production`, `AISOC_DEV_MODE=0`, generated internal tokens, and row-level security enforced via `aisoc_app`.
- **Offline-ready agent mode**: Uses `AISOC_AGENT_MODE=deterministic` so core triage and console features work immediately without paid LLM keys.
- **Right-sized resources**: Requests only `500m` total CPU and `113Mi` total runtime memory across the four app containers.

## Deployment Guide

1. Open the [AiSOC template](https://sealos.io/products/app-store/aisoc) and click **Deploy Now**.
2. Keep or customize `admin_email` (use a valid domain such as `admin@example.com`) and `admin_username`.
3. Wait 2-3 minutes after images finish pulling for PostgreSQL `16.4.0`, Redis `7.2.7`, `pg-init`, `migrate-and-bootstrap`, and all four runtime containers to reach `1/1 Running`.
4. Open Sealos App Launchpad for your instance, inspect the `migrate-and-bootstrap` initContainer environment variables, and copy the generated `AISOC_ADMIN_PASSWORD` (or reset it anytime inside the `api` container via `python -m app.scripts.bootstrap_admin --email <admin_email> --reset-password`).
5. Visit the generated HTTPS App URL (redirects `307` to `/login`), sign in with `admin_email` and `AISOC_ADMIN_PASSWORD`, and complete the **Get started** onboarding checklist.

## Access and Security

AiSOC runs with `ENVIRONMENT=production` and `AISOC_DEV_MODE=0`, ensuring unauthenticated visits redirect to `/login` and protected endpoints such as `/api/v1/system/version` return HTTP `401`. Only the first administrator account created by `bootstrap_admin` exists initially; rotate its password after first sign-in and keep `/opt/aisoc/keys/credential.key` backed up so encrypted connector credentials remain readable.

## Using AiSOC

### Console Navigation

- **Get started (`/onboarding`)**: Guided setup to inspect pipeline health and connect data sources.
- **Alerts & Cases (`/alerts`, `/cases`)**: Manage alert triage, investigation queues, and auditable case records.
- **Threat Intel (`/threat-intel`)**: Browse threat indicators and MITRE coverage views.
- **Settings (`/settings`)**: Configure users, roles, two-factor auth, connectors, and optional LLM keys.

## Storage and Persistence

All relational state, users, tenants, alerts, cases, and the `182`-entry `aisoc_schema_migrations` ledger persist in KubeBlocks PostgreSQL `16.4.0` (`1Gi` `openebs-backup`). Redis `7.2.7` handles caching and pub/sub, and the generated 32-byte urlsafe-base64 Fernet key lives on the `1Gi` `/opt/aisoc/keys` ReadWriteOnce volume.

## Scaling

Because `/opt/aisoc/keys` uses a `ReadWriteOnce` volume, this lean template runs as `1` replica (`minReplicas: 1`, `maxReplicas: 1`). For larger ingestion or production SIEM deployments, deploy the optional ClickHouse, Qdrant, and Kafka components from the upstream full Compose/Helm stack and raise `api` and PostgreSQL resources above `512Mi`.

## Troubleshooting

### `realtime` logs `ECONNREFUSED localhost:9092` or `/api/v1/realtime/healthz` returns `404`

This lean template omits Kafka and ClickHouse (matching the upstream Railway/Fly profile). `realtime` keeps retrying Kafka in the background while remaining listening on TCP `4000`, so its Kubernetes probes use TCP socket checks. In addition, `/api/v1/realtime/healthz` is forwarded without path rewriting to `realtime:4000`; WebSocket clients connect via `/ws` on the dedicated WS Ingress.

### `api` logs `lake migrations could not run` (`localhost:9000`) or `ready_degraded` (`SchemaSkewed`)

Optional ClickHouse lake migrations log a benign warning when ClickHouse is absent. All `182` PostgreSQL migrations (`226` tables) are applied cleanly by `migrate-and-bootstrap`.

### Getting Help

- [AiSOC Documentation](https://beenuar.github.io/AiSOC/)
- [AiSOC GitHub Issues](https://github.com/beenuar/AiSOC/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

AiSOC is released under the [AGPL-3.0 License](https://github.com/beenuar/AiSOC/blob/main/LICENSE).
