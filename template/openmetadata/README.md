# Deploy and Host OpenMetadata on Sealos

OpenMetadata is an open-source unified metadata platform for data discovery, lineage, data quality, observability, and governance. This Sealos template deploys OpenMetadata 2.1.2 with a KubeBlocks PostgreSQL 16.4 cluster, OpenSearch 3.10.1, database initialization and migration Jobs, persistent log and index volumes, and Sealos-managed HTTPS Ingress.

![OpenMetadata homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openmetadata/website-screenshot.webp)

## About Hosting OpenMetadata

OpenMetadata centralizes technical metadata, business glossaries, data domains, lineage graphs, observability metrics, and data contracts in a single schema-first catalog. This template packages the OpenMetadata server (`8585` HTTP UI/API, `8586` admin healthcheck), a single-node OpenSearch `3.10.1` search backend (`9200`), and a KubeBlocks PostgreSQL `16.4.0` database connected over internal ClusterIP Services.

On first boot, the `-pg-init` Job creates the `openmetadata_db` database and the `-migrate` Job runs `./bootstrap/openmetadata-ops.sh -d migrate --force` to apply all 233 PostgreSQL schema tables. The server waits for the `user_entity` table and OpenSearch cluster health before starting, seeds the built-in administrator and bots, and initializes search indices automatically. Because Airflow is omitted in this self-contained template, `PIPELINE_SERVICE_CLIENT_ENABLED` is set to `false` with `NoopClient` so metadata management, search, governance, and API workflows work immediately.

## Common Use Cases

- **Data Discovery and Search**: Index databases, tables, dashboards, pipelines, and glossary terms in OpenSearch for full-text discovery.
- **Business Glossary and Domains**: Organize domain ownership, glossary terms, tags, classifications, and data products across teams.
- **Data Governance and Quality**: Define stewardship roles, access policies, review workflows, and data contracts from one control plane.
- **AI Context and Lineage**: Expose governed metadata and lineage graphs over REST APIs and MCP endpoints for AI assistants and agents.

## Dependencies for OpenMetadata Hosting

This template provisions a KubeBlocks PostgreSQL `16.4.0` cluster, a `-pg-init` database creation Job, a `-migrate` schema migration Job, a single-node OpenSearch `3.10.1` StatefulSet with persistent index storage, the OpenMetadata `2.1.2` StatefulSet with persistent log storage, ClusterIP Services, HTTPS Ingress, and a Sealos App entry.

### Deployment Dependencies

- [OpenMetadata official website](https://open-metadata.org) - Product overview, architecture, and release highlights
- [OpenMetadata GitHub repository](https://github.com/open-metadata/OpenMetadata) - Source code, Docker Compose definitions, and releases
- [OpenMetadata documentation](https://docs.open-metadata.org) - Self-hosting, security, connector, and API documentation
- [OpenMetadata Docker Hub image](https://hub.docker.com/r/openmetadata/server) - Official multi-architecture container images (`2.1.2`)

## Implementation Details

**Architecture Components:**

- **PostgreSQL (`-pg`)**: KubeBlocks `postgresql-16.4.0` single-replica Cluster with a `1Gi` `openebs-backup` PVC and dedicated RBAC (`ServiceAccount`, `Role`, `RoleBinding`).
- **Database init Job (`-pg-init`)**: Uses `postgres:16.4-alpine` to wait for PostgreSQL readiness and idempotently create the `openmetadata_db` database.
- **Migration Job (`-migrate`)**: Waits for `openmetadata_db` and runs `./bootstrap/openmetadata-ops.sh -d migrate --force` to initialize the 233 PostgreSQL tables using the same `FERNET_KEY` as the server.
- **OpenSearch (`-opensearch`)**: Single-replica StatefulSet running `opensearchproject/opensearch:3.10.1` on internal port `9200` with a `1Gi` `ReadWriteOnce` PVC mounted at `/usr/share/opensearch/data` (`fsGroup: 1000`, `node.store.allow_mmap=false`, `DISABLE_SECURITY_PLUGIN=true`).
- **OpenMetadata Server (`openmetadata`)**: Single-replica StatefulSet running `openmetadata/server:2.1.2` as non-root UID/GID `65532` with a `1Gi` `ReadWriteOnce` PVC at `/opt/openmetadata/logs`, gated on the `user_entity` table and OpenSearch `/_cluster/health`.
- **Services, Ingress & App**: ClusterIP Services for `-opensearch` (`9200`) and `openmetadata` (`8585` HTTP, `8586` admin); Sealos-managed HTTPS Ingress routes `/` to port `8585` with `proxy-body-size: 32m` and registers a Sealos App entry.

**Configuration:**

- **Images**: `docker.io/openmetadata/server:2.1.2@sha256:0a9eebfc52f076373d3e4b2fb7cc9986b638f0ee3d75a2ef532ee3eee2ced515`, `docker.io/opensearchproject/opensearch:3.10.1@sha256:e4376b22e50c281676aba06a35eefcb28c6481d956ac751c71f2a4551eb4a108`, and `docker.io/library/postgres:16.4-alpine@sha256:5660c2cbfea50c7a9127d17dc4e48543eedd3d7a41a595a2dfa572471e37e64c`
- **Ports**: Web UI and API `8585` (public via HTTPS Ingress), Dropwizard admin `/healthcheck` `8586` (internal), OpenSearch `9200` (internal)
- **Public & internal URLs**: `OPENMETADATA_SERVER_URL`, `OIDC_SERVER_URL`, and `OIDC_CALLBACK` point to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`; `SERVER_HOST_API_URL` uses internal Service DNS on port `8585`; `AUTHENTICATION_PUBLIC_KEYS` uses `["http://127.0.0.1:8585/api/v1/system/config/jwks"]`
- **Database settings**: `DB_DRIVER_CLASS=org.postgresql.Driver`, `DB_SCHEME=postgresql`, `DB_PARAMS=sslmode=disable`, `OM_DATABASE=openmetadata_db`, pool sizes `min=2`/`initial=2`/`max=20` (`max=10` in the migration Job)
- **JVM & memory**: OpenMetadata server uses `OPENMETADATA_HEAP_OPTS="-Xms512m -Xmx1024m -XX:+UseG1GC -XX:MaxGCPauseMillis=200"`; migration Job uses `JAVA_TOOL_OPTIONS="-Xms256m -Xmx768m"`; OpenSearch uses `OPENSEARCH_JAVA_OPTS="-Xms512m -Xmx512m"`
- **Security & secrets**: `FERNET_KEY` is generated once via `${{ base64(random(32)) }}` and shared by `-migrate` and the server; OpenMetadata normalizes standard Base64 to base64url internally. `SECRET_MANAGER=db`, `AUTHENTICATION_PROVIDER=basic`, `AUTHENTICATION_ENABLE_SELF_SIGNUP=true`, `PIPELINE_SERVICE_CLIENT_ENABLED=false`, and `PIPELINE_SERVICE_CLIENT_CLASS_NAME=org.openmetadata.service.clients.pipeline.noop.NoopClient`
- **Persistence & probes**: `1Gi` `/usr/share/opensearch/data` (OpenSearch) and `1Gi` `/opt/openmetadata/logs` (OpenMetadata); startup, readiness, and liveness probes hit `GET /healthcheck` on `8586` (server) and `GET /_cluster/health` on `9200` (OpenSearch)
- **Runtime users**: OpenMetadata runs as `65532:65532` and OpenSearch runs as `1000:1000`, both with `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, and `RuntimeDefault` seccomp

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenMetadata Server (`openmetadata`) | 300m | 3 | 204Mi | 2048Mi | 1Gi (`/opt/openmetadata/logs`) |
| OpenSearch (`-opensearch`) | 300m | 3 | 204Mi | 2048Mi | 1Gi (`/usr/share/opensearch/data`) |
| PostgreSQL (`-pg`) | 50m | 500m | 51Mi | 512Mi | 1Gi |
| Migrate Job (`-migrate`) | 200m | 2 | 204Mi | 2048Mi | - |
| DB Init & Wait Containers | 50m | 500m | 12Mi | 128Mi | - |

Live validation on Sealos Cloud confirmed PostgreSQL initialized 233 tables in `openmetadata_db`, OpenSearch reached `GREEN` cluster health, `/api/v1/system/version` returned `2.1.2`, unauthenticated `/api/v1/tables` and `/api/v1/glossaries` returned `401`, missing static asset returned `404`, and basic-auth login, glossary/term creation, OpenSearch indexing (`hits.total=1`), and browser navigation across `/`, `/explore`, `/glossary/sealos_qa_glossary`, `/domain`, and `/settings/members/users` all succeeded with zero restarts and persisted across both StatefulSet rollouts; tuning raised OpenMetadata from `2` CPU (`189/1132 = 16.7%` CFS throttled) to `3` CPU (`29/935 = 3.10%` cold-start and `0/598 = 0%` 60s steady-window CFS throttled, `825.5Mi` memory) and OpenSearch from `1` CPU (`55.9%`) and `2` CPU (`60.9%`) to `3` CPU (`13/354 = 3.67%` cold-start and `1/724 = 0.14%` 60s steady-window CFS throttled, `951.0Mi` memory).

## Why Deploy OpenMetadata on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies container deployment, networking, storage, and operations. Deploying OpenMetadata on Sealos gives you:

- **One-Click Deployment**: Provision KubeBlocks PostgreSQL, run the 233-table migration Job, start OpenSearch `3.10.1`, and launch OpenMetadata `2.1.2` automatically.
- **Pay-As-You-Go Resources**: Run with measured 3 CPU / 2048Mi baselines for both Java workloads and scale up only when catalog size grows.
- **Automatic HTTPS & Routing**: Publish the UI and REST API over managed TLS without manual Nginx or certificate setup.
- **Persistent Managed Storage**: Store catalog state in KubeBlocks PostgreSQL, search indices on a `1Gi` OpenSearch PVC, and rotated logs on a `1Gi` server PVC.
- **Canvas & AI Dialog Operations**: Inspect migration Jobs, OpenSearch health, server logs, and resource limits from Sealos Canvas.

## Deployment Guide

1. Open the [OpenMetadata template](https://sealos.io/products/app-store/openmetadata) and click **Deploy Now**.
2. Leave all defaults ready (no required deployment inputs; `FERNET_KEY` is generated automatically) and confirm deployment.
3. Wait 2-3 minutes for PostgreSQL, `-pg-init`, `-migrate`, `-opensearch`, and `openmetadata` to become Ready in Sealos Canvas (initial image pull of OpenSearch and JVM index initialization may take an extra 1-2 minutes on a cold node).
4. Open the generated public URL to reach `/signin` and log in with the default administrator account.

## Login and Access

OpenMetadata uses Basic Authentication (`AUTHENTICATION_PROVIDER=basic`) with self-signup enabled (`AUTHENTICATION_ENABLE_SELF_SIGNUP=true`):

1. Open `https://<app_host>.<domain>/` (redirects automatically to `/signin` when unauthenticated).
2. Sign in with the upstream default administrator credentials seeded during first startup:
   - **Email**: `admin@open-metadata.org`
   - **Password**: `admin`
3. Change the default password immediately under your user profile or **Settings -> Members -> Admins**, and consider setting `AUTHENTICATION_ENABLE_SELF_SIGNUP=false` for private deployments.
4. **Core areas**: Open **Explore** (`/explore`), **Glossary** (`/glossary`), **Domains** (`/domain`), and **Settings -> Users** (`/settings/members/users`).
5. **Unauthenticated behavior**: API calls such as `/api/v1/tables` and `/api/v1/glossaries` return HTTP `401` without a valid Bearer token; `/api/v1/system/version` and `/api/v1/system/config/auth` remain publicly readable.
6. **Password recovery**: SMTP is not bundled in this template, so self-service forgot-password emails require adding `AUTHORIZER_ENABLE_SMTP=true` and `SMTP_SERVER_*` variables to the `openmetadata` StatefulSet. Administrators can also reset user passwords from **Settings -> Users**.

## Scaling

Keep PostgreSQL at `1` replica (`1Gi` `ReadWriteOnce` PVC), OpenSearch at `1` single-node replica (`1Gi` `ReadWriteOnce` PVC), and OpenMetadata Server at `1` replica (`1Gi` `ReadWriteOnce` logs PVC). For larger catalogs or heavy search queries, vertically scale OpenMetadata and OpenSearch CPU/memory in Sealos Canvas (alongside `OPENMETADATA_HEAP_OPTS` and `OPENSEARCH_JAVA_OPTS`), expand the PostgreSQL and OpenSearch PVCs, and attach an external Airflow or Kubernetes ingestion runner using bot tokens if scheduled ingestion is needed.

## Troubleshooting

### OpenSearch fails with `setting [plugins.security.disabled] already set`

OpenSearch `3.10.1` rejects setting both `DISABLE_SECURITY_PLUGIN=true` and `plugins.security.disabled=true` simultaneously. This template sets only `DISABLE_SECURITY_PLUGIN=true`. If you customize environment variables, omit `plugins.security.disabled`.

### OpenMetadata stays in `PodInitializing` after deployment

The `wait-for-deps` initContainer waits until `openmetadata_db` contains the `user_entity` table (created by `-migrate`) and OpenSearch responds on `http://<app>-opensearch.<ns>.svc.cluster.local:9200/_cluster/health`. Check the `-pg-init` and `-migrate` Job logs and the `-opensearch` StatefulSet logs in Sealos Canvas to locate any delay or error.

### Ingestion pipelines are disabled in the UI

This template omits Apache Airflow to keep the footprint compact and sets `PIPELINE_SERVICE_CLIENT_ENABLED=false` with `NoopClient`. You can push metadata via the REST API (`/api/v1`), OpenMetadata Python SDK, or an external Airflow/ingestion worker pointed at your instance URL and a bot JWT token.

### Additional Support

- [OpenMetadata Documentation](https://docs.open-metadata.org)
- [OpenMetadata GitHub Issues](https://github.com/open-metadata/OpenMetadata/issues)

## License

This Sealos template is provided under the template repository license. Upstream OpenMetadata is licensed under the Apache-2.0 License.
