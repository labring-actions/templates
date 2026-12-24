# Deploy and Host Khoj on Sealos

Khoj is an open-source AI second brain for semantic document search, research, and personal assistants. This Sealos template runs the official Khoj 2.0.0-beta.28 server with KubeBlocks PostgreSQL 16.4 and pgvector, persistent storage, HTTPS ingress, and bootstrap administrator credentials.

![Khoj official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/khoj/website-screenshot.webp)

## About Hosting Khoj

Khoj indexes documents, notes, and other knowledge sources, then makes them searchable with semantic retrieval. The web workspace supports document upload, natural-language search, profile settings, and an extensible assistant interface. Embeddings and reranking run locally with Hugging Face models cached on the Pod volume, while chat responses can use an external or local model provider configured by the administrator.

This template deploys the official Khoj server image in `--anonymous-mode`, so visitors who can reach the public URL can use document search, uploads, and workspace features without an end-user account. The Django administrator panel at `/server/admin/` is protected by the required deployment inputs `khoj_admin_email` and `khoj_admin_password`. Restrict network access or add an authenticated proxy before sharing the URL broadly.

Application state is split across two persistent volumes. The Khoj container mounts a 1Gi volume at `/data` for configuration, logs, and downloaded model caches. A KubeBlocks PostgreSQL 16.4 cluster stores relational data and pgvector embeddings in its own 1Gi volume. The template creates the `khoj` database and enables the `vector` extension before the application starts.

## Common Use Cases

- **Personal knowledge search**: upload notes and documents, then find relevant passages with semantic search instead of exact keyword matching.
- **Source-grounded research assistant**: connect an OpenAI-compatible model or another supported provider to reason over indexed personal or team material.
- **Self-hosted AI workspace**: keep documents, embeddings, profiles, and assistant settings inside a Sealos namespace that you control.
- **Multi-provider experimentation**: switch between OpenAI, Anthropic, Gemini, and OpenAI-compatible endpoints from the administrator interface.
- **Private document workflows**: operate search and document indexing on dedicated infrastructure, with model caches persisted across Pod restarts.

## Dependencies for Khoj Hosting

The template supplies the pinned Khoj application image, a KubeBlocks PostgreSQL 16.4 cluster with embedded pgvector, a database initialization Job, a database readiness init container, a StatefulSet, two ReadWriteOnce volumes, a ClusterIP Service, HTTPS and WebSocket Ingress resources, and a Sealos App entry. One namespace needs capacity for two containers, two short-lived init workloads, a PostgreSQL instance, and 2Gi total persistent storage.

Outbound HTTPS access is required while the Pod downloads embedding and reranking models. The template points Hugging Face downloads to `https://hf-mirror.com` because the upstream host was unreachable from the validated cluster. Chat inference requires a reachable model endpoint; the template ships without an API key or bundled chat model. The public HTTPS URL requires no end-user account in anonymous mode, and `/server/admin/` requires the administrator credentials supplied at deployment.

### Deployment Dependencies

- [Khoj official website](https://khoj.dev) - Product overview, cloud application, agents, and feature documentation
- [Khoj documentation](https://docs.khoj.dev) - Setup, features, configuration, and administration guides
- [Self-hosting setup guide](https://docs.khoj.dev/get-started/setup) - Official installation and deployment guidance
- [Administrator guide](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/documentation/docs/advanced/admin.md) - Admin panel login, AI model APIs, chat models, and search model configuration
- [Official Docker Compose file](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/docker-compose.yml) - Image, port, environment variables, volumes, and startup arguments used by this template
- [Khoj GitHub repository](https://github.com/khoj-ai/khoj) - Source code, releases, issues, and contribution guides
- [Khoj 2.0.0-beta.28 release](https://github.com/khoj-ai/khoj/releases/tag/2.0.0-beta.28) - Upstream version pinned by this template
- [Khoj container package](https://github.com/khoj-ai/khoj/pkgs/container/khoj) - Published server image tags and digests
- [Khoj GitHub issues](https://github.com/khoj-ai/khoj/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **Khoj StatefulSet**: one replica running the official server image on container port `42110/tcp`. The container runs as UID and GID `1000` with `RuntimeDefault` seccomp, privilege escalation disabled, all capabilities dropped, and the service-account token unmounted.
- **`wait-for-database` init container**: waits until the `khoj` database in the KubeBlocks cluster has the `vector` extension enabled, then allows the application container to start.
- **`pg-init` Job**: connects to the managed PostgreSQL cluster, creates the `khoj` database when absent, and installs the `vector` extension. It retries until the database is ready and exits successfully.
- **KubeBlocks PostgreSQL 16.4 cluster**: one PostgreSQL instance with `KB_EMBEDDED_PGVECTOR=on`, a 1Gi ReadWriteOnce data volume, and connection credentials stored in the generated `${{ defaults.app_name }}-pg-conn-credential` Secret.
- **Persistent application volume**: one 1Gi ReadWriteOnce claim named `vn-data` mounted at `/data`. It stores `/data/.khoj/`, the Khoj log file, Hugging Face cache data, and sentence-transformer model files.
- **Application Service**: a ClusterIP Service publishes port `80/tcp` and forwards traffic to the container's `http` port `42110/tcp`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/` with TLS, a `32m` request-body limit, 64k buffers, disabled proxy buffering, 300-second timeouts, and 30-day static asset caching.
- **WebSocket Ingress**: publishes `/api/chat/ws` on the same host with WebSocket protocol annotations and 3600-second proxy timeouts for long-lived assistant connections.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.

**Configuration:**

- **Application image**: `ghcr.io/khoj-ai/khoj:2.0.0-beta.28@sha256:eb2e44669df44b51cb206b394dc0a00c782ac152dda02c97c9e3dac3d643dbb4`.
- **Generated defaults**: `app_name` and `app_host` use `khoj-<random>`; `django_secret_key` generates a random 64-character value.
- **Required inputs**: `khoj_admin_email` and `khoj_admin_password` become `KHOJ_ADMIN_EMAIL` and `KHOJ_ADMIN_PASSWORD`. Khoj creates the administrator on first boot only when no staff user exists.
- **Startup arguments**: `--host=0.0.0.0`, `--port=42110`, `--anonymous-mode`, `--non-interactive`, and `--log-file=/data/.khoj/khoj.log`.
- **Model download settings**: `HF_ENDPOINT=https://hf-mirror.com`, `HF_HOME=/data/.cache/huggingface`, and `SENTENCE_TRANSFORMERS_HOME=/data/.cache/torch/sentence_transformers`.
- **Runtime environment**: `TZ=Asia/Shanghai`, `HOME=/data`, `PYTHONUNBUFFERED=1`, `KHOJ_DEBUG=False`, and `KHOJ_TELEMETRY_DISABLE=True`.
- **Public host settings**: `KHOJ_DOMAIN` and `KHOJ_ALLOWED_DOMAIN` use the generated `app_host` plus the Sealos cloud domain, keeping Django CSRF and host validation aligned with the public Ingress.
- **Database connection**: `POSTGRES_DB=khoj`; `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, and `POSTGRES_PASSWORD` are read from the KubeBlocks connection Secret.
- **Persistence**: `/data` is a 1Gi ReadWriteOnce volume. The PostgreSQL cluster has a separate 1Gi volume for its database files and vector indexes.
- **Ports and routes**: Khoj listens on `42110/tcp`; Service port `80/tcp` serves the root Ingress and the `/api/chat/ws` WebSocket Ingress. The public URL is `https://<app-host>`.
- **Health probes**: startup, readiness, and liveness probes request `/api/health` on the `http` port with the public `Host` header. The startup probe allows up to 450 seconds for image startup and initial model preparation.
- **Authentication behavior**: anonymous visitors use the web workspace without signing in. The `/server/admin/` route uses Django authentication with the administrator created from the deployment inputs.
- **First-boot behavior**: the PostgreSQL cluster starts, the `pg-init` Job creates the database and extension, the init container waits for pgvector, and Khoj then creates the initial administrator and downloads its default embedding and reranking models.
- **Chat model configuration**: the template does not inject provider API keys. Add an AI Model API, Chat Model Option, and Server Chat Settings in `/server/admin/` before using model-backed chat.
- **Ingress limits**: uploads up to `32m` are accepted, TLS redirects are enabled, proxy buffering is disabled for streaming responses, static assets are cached for 30 days, and WebSocket connections allow 3600 seconds.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Khoj container | 100m | 1 | 102Mi | 1024Mi | 1Gi at `/data` |
| `wait-for-database` init container | 50m | 500m | 12Mi | 128Mi | None |
| `pg-init` Job container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks PostgreSQL container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/var/lib/postgresql/data` |

Live Sealos validation showed that a `500m` CPU limit throttled `226/336` CFS periods (`67.3%`) during cold start, so `1` CPU is the tested minimum. A `512Mi` memory limit was OOMKilled while loading models, while `1024Mi` completed cold start, administrator login, two document uploads, semantic search, and a 60-second stability window with zero restarts. During the operation window, CPU peaked at `663m` and working-set memory at `958Mi` with `6.86%` throttled CFS periods; the final stability window held near `992Mi` working-set memory with zero throttled periods and zero OOM kills.

## Why Deploy Khoj on Sealos?

- **One-click complete stack**: create the Khoj StatefulSet, KubeBlocks PostgreSQL with pgvector, initialization Job, persistent volumes, Service, HTTPS Ingress, WebSocket route, and App entry from one template.
- **Managed public HTTPS**: obtain a Sealos domain and certificate without maintaining a separate reverse proxy.
- **Persistent embeddings and settings**: retain downloaded models, logs, profiles, and database state across Pod replacement.
- **Measured resource profile**: start from CPU and memory limits validated through cold start, administrator login, document upload, semantic search, and a stability window.
- **Kubernetes operations**: inspect the PostgreSQL cluster, Job, init container, StatefulSet, Pod, Service, Ingresses, and PVCs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU, memory, and storage from resource cards as model caches or document collections grow.
- **Flexible model backends**: add hosted or OpenAI-compatible model providers in the administrator panel while keeping document indexes on infrastructure you control.
- **Fast upgrades**: replace the application image while retaining `/data` and the PostgreSQL cluster volume.

## Deployment Guide

1. Open the [Khoj template](https://sealos.io/products/app-store/khoj) and click **Deploy Now**.
2. Keep the generated application name and public host, enter a valid administrator email and a password of at least 12 characters, and submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first image pull and initial model downloads can take longer. Open Canvas to watch the PostgreSQL cluster, `pg-init` Job, StatefulSet, Pod, Service, Ingresses, and PVCs.
4. Wait for the KubeBlocks PostgreSQL cluster to become `Running`, the `pg-init` Job to complete, and the Khoj Pod to report `1/1 Running`.
5. Open `https://<app-host>`. The Khoj web workspace opens in anonymous mode without an end-user login prompt.
6. Wait for the default embedding and reranking models to finish loading on the first start, then upload a document and test semantic search.
7. Open `https://<app-host>/server/admin/` and sign in with the administrator email and password from step 2.
8. Under **AI Model API**, add an OpenAI, Anthropic, Gemini, or OpenAI-compatible provider key and base URL. Under **Chat Model Options**, add the model, then set the default under **Server Chat Settings**.
9. Review the persisted models at `/server/admin/database/searchmodelconfig/` and keep the anonymous exposure in mind before sharing the URL.

## Access and First Login

The public entry is `https://<app-host>`. Because the template runs Khoj with `--anonymous-mode`, ordinary visitors who can reach the URL can open the workspace, upload documents, run semantic searches, and update profile settings without a user account. There is no end-user signup flow and no default end-user credentials.

The administrator entry is `https://<app-host>/server/admin/`. Its credentials come from the required `khoj_admin_email` and `khoj_admin_password` deployment inputs, which are passed as `KHOJ_ADMIN_EMAIL` and `KHOJ_ADMIN_PASSWORD`.

First administrator login:

1. Open `https://<app-host>/server/admin/`.
2. Enter the email from `khoj_admin_email` as the username.
3. Enter the password from `khoj_admin_password`.
4. Open **AI Model API** to configure a model provider and **Chat Model Options** to register accessible chat models.
5. Open **Server Chat Settings** to select the default chat model for the server.
6. Open **Search Model Configs** to confirm the locally downloaded embedding and reranking models.

Khoj creates the administrator only on first boot when the database has no staff user. Changing the deployment inputs after the first start does not overwrite an existing administrator password. To rotate the password, update the user with Django's `changepassword` management command inside the Pod, or recreate the database when a fresh first-boot setup is acceptable. Protect `/data` and the PostgreSQL volume as sensitive credentials storage.

Before sharing the URL beyond a trusted group, put an authenticated reverse proxy or network policy in front of the Ingress. Anonymous mode intentionally exposes document upload, semantic search, and workspace settings to anyone who can reach the public endpoint.

## Using Khoj

- **Documents and search**: use the web workspace to upload notes or files, wait for indexing to finish, and run semantic queries from the search view.
- **Profile settings**: update the display name and other workspace preferences from the Settings page; profile changes are stored in PostgreSQL.
- **Admin model configuration**: manage provider credentials, chat models, default server models, and embedding or reranking models at `/server/admin/`.
- **Model cache visibility**: the validated instance downloaded `thenlper/gte-small` for embeddings and `mixedbread-ai/mxbai-rerank-xsmall-v1` for reranking, stored under `/data/.cache/`.
- **Health endpoint**: `GET /api/health` returns HTTP `200` when the server is ready for probes and external checks.
- **WebSocket chat route**: `/api/chat/ws` is published through a dedicated WebSocket Ingress for streaming assistant features.

The validated workflow uploaded two Markdown notes containing unique markers, then retrieved the matching `lighthouse-742` and `harbor-908` entries through semantic search. It saved the profile name `Sealos QA` and retained it after refresh, signed in to `/server/admin/` with the generated deployment credentials, confirmed the default embedding and reranking models, and verified that Pod logs contained no continuous errors or tracebacks.

## Scaling

The template runs one Khoj StatefulSet replica against one KubeBlocks PostgreSQL instance with a single ReadWriteOnce data volume and a ReadWriteOnce application volume. Khoj uses local model caches under `/data`, background indexing work, and server-side sessions. Keep the StatefulSet at `1` replica in this topology; adding replicas requires shared asset storage, shared session handling, and a deliberate KubeBlocks replication or HA design.

Adjust CPU and memory from the Khoj StatefulSet resource card. The tested profile uses `100m` CPU request, `1` CPU limit, `102Mi` memory request, and `1024Mi` memory limit. Raise memory before uploading large document sets or running multiple simultaneous indexing jobs, and raise CPU when multiple users search or chat concurrently. Keep resource changes aligned with the Sealos resource ladder.

The application volume starts at 1Gi and holds model caches, logs, and Khoj state; larger embedding models need additional space before download. The KubeBlocks PostgreSQL volume also starts at 1Gi and stores the `khoj` database, document metadata, profiles, conversations, and vector indexes. Expand the corresponding claim as model size, document count, or chat history grows, and keep the volumes available when replacing the Pod.

## Troubleshooting

### The Pod exits with `PermissionError: '~'` or cannot write its log file

Khoj's default log path treats `~` as a literal directory when the process runs as a non-root user, which caused a startup permission error in live validation. The template passes `--log-file=/data/.khoj/khoj.log` so logs stay on the writable persistent volume:

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'permission|log|traceback'
kubectl exec -n <namespace> <app-name>-0 -- ls -ld /data /data/.khoj
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
```

Confirm that the `vn-data` PVC is Bound, the `fsGroup` security context is intact, and the startup arguments still include `--log-file=/data/.khoj/khoj.log`.

### Model download hangs or startup stays on a loading state

The validated cluster could not reach `huggingface.co`, which blocked the initial embedding model download. The template sets `HF_ENDPOINT=https://hf-mirror.com` and stores downloads under `/data/.cache`. Check connectivity from the container and review the startup logs:

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=200 | grep -i -E 'huggingface|sentence|model|download|timeout|error'
kubectl exec -n <namespace> <app-name>-0 -- python -c "import urllib.request; print(urllib.request.urlopen('https://hf-mirror.com', timeout=10).status)"
kubectl exec -n <namespace> <app-name>-0 -- du -sh /data/.cache 2>/dev/null || true
```

Verify that `HF_ENDPOINT` is present on the StatefulSet, that the Pod can reach the mirror over HTTPS, and that `/data` has free space. A slow first start can take several minutes while the image and model files download; the startup probe allows 450 seconds.

### Administrator login fails with CSRF, host, or cookie errors

Django rejects admin requests when the configured domain does not match the browser address. The template sets `KHOJ_DOMAIN` and `KHOJ_ALLOWED_DOMAIN` to the generated public host:

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A4 -E 'KHOJ_DOMAIN|KHOJ_ALLOWED_DOMAIN'
kubectl get ingress -n <namespace> -l app=<app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'csrf|host|origin|cookie|400|403'
```

Open the exact `https://<app-host>` address, clear stale cookies for the generated domain, and keep `KHOJ_DOMAIN` aligned with the Ingress host. If the administrator password was changed after the first boot, the deployment input retains the initial value; reset the account with Django's `changepassword` command inside the Pod.

### The Pod is OOMKilled or throttled during first start or search

A `512Mi` memory limit was OOMKilled while Khoj loaded its models, and a `500m` CPU limit throttled `67.3%` of CFS periods during cold start. The template uses `1` CPU and `1024Mi` for the tested baseline. Increase the memory limit before serving larger model configurations, multiple concurrent users, or large document collections:

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
kubectl describe pod -n <namespace> <app-name>-0 | grep -i -E 'oom|throttl|memory|cpu'
```

Adjust CPU and memory from the Khoj StatefulSet resource card, then restart the Pod. Confirm that `/data` and the PostgreSQL cluster are Ready after the change.

### The public URL opens without a user login

This is the expected behavior of `--anonymous-mode`. Any visitor who can reach the URL can upload documents and search indexed content, while `/server/admin/` still requires the administrator credentials. Add an authenticated reverse proxy, IP allowlist, private network route, or namespace policy before exposing the deployment beyond trusted users.

```bash
kubectl get pod,statefulset,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'anonymous|admin|forbidden|unauthorized'
```

### Getting Help

- [Khoj documentation](https://docs.khoj.dev)
- [Self-hosting setup guide](https://docs.khoj.dev/get-started/setup)
- [Administrator guide](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/documentation/docs/advanced/admin.md)
- [Khoj GitHub issues](https://github.com/khoj-ai/khoj/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Khoj is licensed under the [GNU Affero General Public License v3.0](https://github.com/khoj-ai/khoj/blob/2.0.0-beta.28/LICENSE). Review the upstream license, model licenses, and third-party API terms before distributing or operating the service.
