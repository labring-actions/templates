# Deploy and Host AgentDesk on Sealos

AgentDesk is a self-hosted AI customer support platform that combines live chat, knowledge-base retrieval, ticket workflows, human handoff, and an OpenAI-compatible AI runtime. This Sealos template deploys the digest-pinned official AgentDesk v1.6.3 image with a Qdrant v1.17.1 vector database sidecar, a shared persistent volume, public HTTPS access, and an optional KubeBlocks MySQL 8.0 database.

![AgentDesk website preview](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/agent-desk/website-screenshot.webp)

## About Hosting AgentDesk

AgentDesk provides a private support operations stack for teams that want AI-first replies with human escalation. The Go backend and Next.js frontend deliver an administrator dashboard, customer conversations, an agent workspace, knowledge bases with document and FAQ storage, quick replies, ticket tracking, tags, customers, companies, agents, teams, schedules, channels, permissions, AI models, workflows, Skills, MCP tools, and audit views. The interface renders Chinese labels by default because the generated configuration sets `language: zh-CN`.

This Sealos template runs one StatefulSet that contains the AgentDesk application container and the Qdrant vector database sidecar. A single 1Gi ReadWriteOnce volume is mounted into both containers at `/app/data` and `/qdrant/storage`, keeping SQLite data, uploaded files, generated configuration, Qdrant collections, and snapshots on one persistent claim. The default database mode uses SQLite. Setting the boolean input `enable_mysql` to `true` adds a single-replica KubeBlocks MySQL 8.0.30 Cluster, a `wait-for-mysql` init container, and database connection wiring through the KubeBlocks credential Secret.

Core dashboards, authentication, knowledge-base management, quick replies, and MCP tool discovery work on a fresh deployment without external AI credentials. OpenAI-compatible LLM, embedding, and rerank providers remain external services that you configure under **AI Models** before expecting generated AI replies or vector retrieval. The Pod needs outbound HTTPS access to any model provider or external channel service you enable.

## Common Use Cases

- **Website and SaaS customer support**: combine an AI-first response flow, human takeover, conversation history, and ticket follow-up behind one self-hosted endpoint.
- **Knowledge-base support desks**: organize documents and FAQs, maintain retrieval settings, and expose support knowledge through the built-in MCP system endpoint.
- **Small-team shared inboxes**: manage customers, companies, agents, teams, schedules, tags, and conversation assignments in a single workspace.
- **Internal enterprise service desks**: use ticket statuses, progress records, role permissions, and audit pages for internal request tracking.
- **Private AI operations testing**: configure OpenAI-compatible providers, workflows, Skills, and tools while keeping application data on Sealos persistent storage.

## Dependencies for AgentDesk Hosting

The template bundles the complete application runtime: one StatefulSet with the AgentDesk main container and Qdrant sidecar, one ConfigMap containing the startup script, one ClusterIP Service, one root TLS Ingress, one Sealos App entry, and one 1Gi ReadWriteOnce volume shared by the two containers. When `enable_mysql` is `true`, the template also creates one `ac-mysql-8.0.30-1` MySQL Cluster with a 1Gi data claim and the conditional `wait-for-mysql` init container. The template includes no Redis, message broker, or object storage bucket.

You supply model provider credentials separately when you want AI-generated replies, embeddings, reranking, or workflows. The upstream documentation covers OpenAI-compatible endpoints, model limits, and embedding configuration. Optional external channels such as WhatsApp, Telegram, or enterprise messaging require their own credentials and reachable APIs. The AgentDesk Pod needs outbound HTTPS connectivity to those providers.

### Deployment Dependencies

- [AgentDesk official website](https://agent-desk.huabei.pro/) - English product overview, architecture summary, and navigation to documentation
- [AgentDesk documentation](https://agent-desk.huabei.pro/docs/) - Configuration, deployment, integrations, and operational guides
- [Docker Compose quick start](https://agent-desk.huabei.pro/docs/getting-started/docker-compose.html) - Official Compose topology with AgentDesk, MySQL, and Qdrant
- [Model provider configuration](https://agent-desk.huabei.pro/docs/config/model-provider.html) - OpenAI-compatible LLM, embedding, and rerank settings
- [Web widget integration](https://agent-desk.huabei.pro/docs/integration/web-widget.html) - Customer chat embedding and SDK usage
- [AgentDesk GitHub repository](https://github.com/huabeitech/agent-desk) - Source code, releases, issues, and project documentation
- [AgentDesk v1.6.3 README](https://github.com/huabeitech/agent-desk/blob/v1.6.3/README.md) - Default administrator credentials, capabilities, use cases, and quick start
- [Official Docker Compose file](https://github.com/huabeitech/agent-desk/blob/v1.6.3/docker-compose.yml) - Official service topology, ports, and volumes
- [Example configuration file](https://github.com/huabeitech/agent-desk/blob/v1.6.3/config/config.example.yaml) - Database, auth, storage, Qdrant, and MCP configuration reference
- [Docker Hub image](https://hub.docker.com/r/mlogclub/agent-desk) - Published `mlogclub/agent-desk` images and tags
- [AgentDesk GitHub Issues](https://github.com/huabeitech/agent-desk/issues) - Upstream bug reports and support
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, persistent storage, networking, Canvas, and resource management guides

## Implementation Details

**Architecture Components:**

- **AgentDesk StatefulSet (`${{ defaults.app_name }}`)**: one replica with `revisionHistoryLimit: 1`, `serviceName: ${{ defaults.app_name }}`, and Launchpad minimum and maximum replica annotations fixed to `1`. The Pod disables ServiceAccount token mounting, runs as non-root UID/GID `1000:1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`, enables `RuntimeDefault` seccomp, drops all Linux capabilities, and mounts the shared persistent volume and startup ConfigMap.
- **AgentDesk main container (`${{ defaults.app_name }}`)**: runs the digest-pinned official v1.6.3 image on port `8083`. A short command executes `/opt/agent-desk/entrypoint.sh`, which prepares the runtime configuration and then `exec`s `/app/agent-desk -config /app/data/config.yaml`. It serves the administrator dashboard, customer and agent APIs, `/api/health`, MCP endpoint, and persisted local storage.
- **Qdrant sidecar (`${{ defaults.app_name }}-qdrant`)**: runs the digest-pinned official Qdrant v1.17.1 image, matching the AgentDesk v1.6.3 Go client `v1.17.1` compatibility contract. It listens on `127.0.0.1:6333` for HTTP and `127.0.0.1:6334` for gRPC, disables telemetry, stores collections under `/qdrant/storage/qdrant`, stores snapshots under `/qdrant/storage/qdrant-snapshots`, and exposes `/readyz` and `/healthz` probes.
- **`wait-for-mysql` init container**: created only when `enable_mysql` is `true`. It uses the digest-pinned `mysql:8.4.2` client image, waits up to 300 seconds for the KubeBlocks MySQL endpoint, and idempotently runs `CREATE DATABASE IF NOT EXISTS agent_desk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` before the application starts.
- **Configuration ConfigMap (`${{ defaults.app_name }}`)**: stores the `vn-optvn-agentvn-deskvn-entrypointvn-sh` shell script mounted read-only at `/opt/agent-desk/entrypoint.sh` through the `${{ defaults.app_name }}-cm` volume. The script creates `/app/data/storage`, waits up to 240 seconds for local Qdrant `/readyz`, renders `/app/data/config.yaml` from the selected database mode and template defaults, and starts AgentDesk.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing port `80/tcp` to the main container's `http` port (`8083/tcp`), plus internal `qdrant-http` (`6333/tcp`) and `qdrant-grpc` (`6334/tcp`) ports.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS, redirects HTTP to HTTPS, routes `/` to the application Service, allows request bodies up to `32m`, sets 64k client and proxy buffers with enlarged header buffers, uses HTTP backend proxying, configures 300-second read and send timeouts, and caches common script, style, and image assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: an `app.sealos.io/v1` link that opens the generated HTTPS address from Launchpad and Desktop.
- **Persistent application volume (`vn-appvn-data`)**: one 1Gi ReadWriteOnce PVC on `openebs-backup`, mounted at `/app/data` in the AgentDesk container and `/qdrant/storage` in the Qdrant container. It persists SQLite at `/app/data/app.db`, generated configuration at `/app/data/config.yaml`, uploads under `/app/data/storage`, Qdrant collections under `/qdrant/storage/qdrant`, and snapshots under `/qdrant/storage/qdrant-snapshots`.
- **Optional KubeBlocks MySQL Cluster (`${{ defaults.app_name }}-mysql`)**: created when `enable_mysql` is `true`, with one `mysql` component using `apecloud-mysql` and version `ac-mysql-8.0.30-1`, `monitor: true`, `switchPolicy: Noop`, one replica, and a 1Gi ReadWriteOnce data claim on `openebs-backup`. KubeBlocks automatically manages least-privilege database pod RBAC (`kb-<cluster>` bound to `kubeblocks-cluster-pod-role`), cleans it up with the cluster, and creates the database Services and `${{ defaults.app_name }}-mysql-conn-credential` Secret consumed by the init container and application.

**Configuration:**

- **Images**: `docker.io/mlogclub/agent-desk:v1.6.3@sha256:40c753cfc3461482374bc0c81b03552b6d6c6e14754cc5b7d047f64c58722286` for AgentDesk, `docker.io/qdrant/qdrant:v1.17.1@sha256:94728574965d17c6485dd361aa3c0818b325b9016dac5ea6afec7b4b2700865f` for Qdrant, and `docker.io/library/mysql:8.4.2@sha256:ac80b6e09e5b12b4f9d5cd4f6425e43464247aa4ba4f6169da5daf59e5877f7d` for the optional MySQL client init container.
- **Generated defaults**: `app_name` and `app_host` follow the `agent-desk-<random>` pattern; `customer_session_secret` uses `${{ random(64) }}` and is written into the customer-session configuration.
- **Template input**: `enable_mysql` is a boolean defaulting to `false`. With `false`, the entrypoint generates SQLite configuration using `file:/app/data/app.db?_busy_timeout=5000`. With `true`, it builds a MySQL DSN from the KubeBlocks Secret host, port, username, and password targeting the `agent_desk` database.
- **Database connection**: the MySQL branch maps `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` from `${{ defaults.app_name }}-mysql-conn-credential` via `secretKeyRef`, and sets `AGENT_DESK_DB_TYPE=mysql`. The SQLite branch sets `AGENT_DESK_DB_TYPE=sqlite`. The entrypoint overwrites `/app/data/config.yaml` on each start while persisted database rows and uploaded files remain on the volume.
- **Public and internal URLs**: the public entry is `https://<app_host>.<Sealos domain>`, generated from `app_host` and the Sealos domain and written to the App entry. The application listens on `8083/tcp`, the Service exposes port `80` internally, Qdrant connects only through `127.0.0.1`, and the root Ingress terminates TLS and forwards HTTP traffic.
- **Authentication**: `auth.passwordLoginEnabled: true`, `tokenTTLHours: 12`, `maxFailedAttempts: 5`, and `credentialLockMinute: 15` are generated in `config.yaml`. The initial migration seeds the administrator account `admin` with password `ChangeMe123!` and writes a startup warning until the password is changed. The template configures no SMTP provider and AgentDesk has no first-user signup flow.
- **Runtime settings**: `TZ=Asia/Shanghai`, `language: zh-CN`, rate limiting with a 60-second window, `maxUploadSizeMB: 20`, local storage root `/app/data/storage`, MCP enabled with `system` pointing to `http://127.0.0.1:8083/api/mcp`, and OIDC and WeCom integrations disabled by default.
- **Qdrant configuration**: `QDRANT__STORAGE__STORAGE_PATH=/qdrant/storage/qdrant`, `QDRANT__STORAGE__SNAPSHOTS_PATH=/qdrant/storage/qdrant-snapshots`, `QDRANT_INIT_FILE_PATH=/qdrant/storage/.qdrant-initialized`, and `QDRANT__TELEMETRY_DISABLED=true`. Qdrant v1.17.1 matches the application Go client version and removes the compatibility warning seen with newer server builds.
- **Health probes**: AgentDesk startup, readiness, and liveness probes call `GET /api/health` on port `8083` with 5-second/10-second/30-second periods and failure thresholds of 60/6/3. Qdrant startup and readiness probes call `GET /readyz` on port `6333`; liveness calls `GET /healthz`.
- **Security context**: the Pod runs as non-root UID/GID `1000:1000` with `fsGroup: 1000`, `fsGroupChangePolicy: OnRootMismatch`, `seccompProfile: RuntimeDefault`, `automountServiceAccountToken: false`, disabled privilege escalation, and all Linux capabilities dropped. The main container, Qdrant sidecar, and optional MySQL init container share the restricted context.
- **API and health baseline**: live validation confirmed `GET /api/health` returns HTTP `200` with `data.status=ok`, a nonexistent API route returns HTTP `404` JSON, and the root SPA fallback serves the dashboard HTML shell for browser routes. Protected dashboard APIs return a JSON envelope with `success:false` and the localized login-expired message when called anonymously.
- **Persistence and restart behavior**: live validation created a quick reply and knowledge base, replaced the Pod, and confirmed the same records remained visible. Changing the administrator password rejected the previous default password with `errorCode: 3003` and accepted the new password after logout and re-login; the new credential also survived Pod replacement.
- **MySQL branch behavior**: with `enable_mysql=true`, KubeBlocks MySQL reached `Running`, the credential Secret exposed `host`, `port`, `username`, and `password`, `wait-for-mysql` created `agent_desk`, and AgentDesk started with `DB: mysql`. The database contained the application tables, including `t_user`, `t_quick_reply`, and `t_knowledge_base`, and login, quick-reply creation, knowledge-base creation, and Pod replacement persisted data through MySQL 8.0.30.
- **Built-in extensibility**: the MCP page loads the internal `system` server at `http://127.0.0.1:8083/api/mcp`, and clicking **List tools** exposes `server_time` and `service_info`. Skills, workflows, and external tools remain available through the dashboard, while live AI responses require a configured model provider.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AgentDesk main container | 100m | 1 | 12Mi | 128Mi | 1Gi at `/app/data` |
| Qdrant sidecar container | 50m | 500m | 12Mi | 128Mi | Shared 1Gi at `/qdrant/storage` |
| `wait-for-mysql` init container | 50m | 500m | 12Mi | 128Mi | None |
| KubeBlocks MySQL 8.0.30 component | 50m | 500m | 51Mi | 512Mi | 1Gi data claim |

Live Sealos validation on 2026-12-16 exercised both SQLite and KubeBlocks MySQL branches. The lower candidate with `500m` AgentDesk and `200m` Qdrant CPU limits exceeded the 10% CFS throttling threshold during cold start, recording `5/15` (`33.3%`) throttled periods for AgentDesk and `5/9` (`55.6%`) for Qdrant. The final `1` CPU and `500m` CPU limits with `128Mi` memory limits passed fresh deployment and browser validation. Across cold start, authenticated actions, and a 60-second stability window, CFS throttling totaled `1/242` (`0.41%`) for AgentDesk and `1/96` (`1.04%`) for Qdrant, with memory near `20.8Mi` and `15.0Mi`, a representative API action burst at about `7.2%` of the AgentDesk CPU limit, zero restarts, and zero OOM kills. The `wait-for-mysql` init container completed in under one second after the KubeBlocks Cluster reached `Running` and a replacement Pod reached `2/2 Running`.

## Why Deploy AgentDesk on Sealos?

- **One-click complete support stack**: create the StatefulSet, Qdrant sidecar, startup ConfigMap, Service, TLS Ingress, App entry, shared persistent volume, and optional KubeBlocks MySQL Cluster from one template.
- **Managed public HTTPS**: receive a Sealos hostname and certificate for the administrator dashboard, support APIs, and customer entry points.
- **Persistent self-hosted state**: keep SQLite data, uploaded files, generated configuration, Qdrant collections, snapshots, and optional MySQL records on Kubernetes persistent storage.
- **Kubernetes-native operations**: inspect the StatefulSet, Pod, PVC, Service, Ingress, ConfigMap, and optional KubeBlocks Cluster in Sealos Canvas.
- **Pay-as-you-go resources**: start with the validated `100m / 12Mi` requests and `1 / 128Mi` limits for the application, and adjust CPU, memory, and storage through resource cards.
- **Canvas and AI dialog**: review workload health, logs, resource consumption, and storage usage from the Sealos workspace and use the AI dialog for operations guidance.
- **Security-focused defaults**: run as non-root with dropped capabilities, seccomp, disabled ServiceAccount tokens, password authentication enabled, TLS termination, and a digest-pinned application image.
- **Built-in extensibility**: manage knowledge bases, quick replies, tickets, agents, channels, Skills, workflows, and MCP tools from one interface while integrating external model providers.

## Deployment Guide

1. Open the [AgentDesk template](https://sealos.io/products/app-store/agent-desk) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` values or supply valid alternatives. Keep `enable_mysql` disabled to use SQLite on the persistent volume, or enable it to provision a dedicated KubeBlocks MySQL 8.0 database. Submit the deployment.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas after deployment to monitor the StatefulSet, Pod, PVC, Service, Ingress, and container logs.
4. Wait for the Pod to report `2/2 Running`, the `vn-appvn-data` PVC to report `Bound`, and restarts to remain at zero. When MySQL is enabled, also confirm the KubeBlocks Cluster is `Running` and `wait-for-mysql` is `Completed`.
5. Open `https://<app-host>.<Sealos domain>/dashboard/login` and sign in with the seeded administrator username `admin` and password `ChangeMe123!`.
6. Change the default password immediately from the administrator menu by choosing **Change Password** (labeled `修改密码` in the default Chinese UI), then sign out and sign back in with the new password.
7. Open **Overview** (`总览`), **Quick Replies** (`快捷回复`), and **Knowledge Base** (`知识库`). Create a test quick reply and knowledge base to confirm write access and list rendering.
8. Open **MCP tools**, verify the `system` server URL `http://127.0.0.1:8083/api/mcp`, click **List tools** (`列出工具`), and confirm `server_time` and `service_info` appear.
9. To enable AI replies, RAG embeddings, or reranking, open **AI Models** (`AI模型`), add an OpenAI-compatible provider with its base URL, API key, and model names, and save an enabled configuration. Configure channels under **Channels** when connecting external messaging services.
10. When `enable_mysql` is enabled, confirm AgentDesk logs show `DB: mysql` and that the `agent_desk` database contains the application tables. Review container logs, resource cards, and PVC usage in Canvas before relying on the deployment for production support.

## Login and First Access

The public administrator entry is `https://<app-host>.<Sealos domain>/dashboard/login`. On first boot, AgentDesk runs its migrations, seeds the built-in administrator account, and logs `initialized bootstrap admin user`. The preseeded credentials come from the selected v1.6.3 release:

- Username: `admin`
- Default password: `ChangeMe123!`

First-login steps:

1. Open `https://<app-host>.<Sealos domain>/dashboard/login`.
2. Enter `admin` and `ChangeMe123!`, then click **Login** (`登录`). The browser lands on the administrator dashboard at `/dashboard/`.
3. Open the administrator menu in the upper-right corner, choose **Change Password** (`修改密码`), and set a strong replacement password.
4. Sign out and sign back in with the new password. Live validation confirmed the old default password returns `errorCode: 3003` after the change, the new password signs in successfully, and the changed credential persists across Pod replacement.
5. Confirm **Overview**, **Quick Replies**, **Knowledge Base**, and **MCP tools** load. Creating a quick reply and a knowledge base exercises both database and persistent-volume write paths.
6. Configure model providers under **AI Models** before using AI-generated replies, embeddings, reranking, or retrieval workflows.
7. Use the administrator menu to review users, roles, permissions, and audit pages. The login page exposes a **Forgot Password?** link, while this template configures no SMTP provider and AgentDesk has no built-in self-service reset flow. Preserve a backup of the persistent volume after changing credentials; recovery requires restoring the saved data or recreating the administrator state with database access.

AgentDesk records failed sign-ins under the configured `maxFailedAttempts: 5` and `credentialLockMinute: 15` policy. Wait for the lockout window or sign in from an authenticated session before retrying heavily.

## Using AgentDesk

- **Overview and conversations**: review today's new conversations, active handling, unassigned sessions, online agents, AI participation rate, and conversation metrics. Open **Conversations** (`会话`) to inspect visitor sessions, messages, assignment, transfer, and close flows.
- **Knowledge bases**: create document or FAQ knowledge bases, configure top-K, score threshold, rerank limit, chunking strategy, and answer mode, then manage directories, documents, FAQs, retrieval logs, and index rebuilds.
- **Quick replies and tickets**: maintain grouped quick replies for agent replies and use **Tickets** (`工单`) to track follow-up work, statuses, tags, and progress records connected to conversations.
- **Agents, customers, and organizations**: manage agent profiles, teams, schedules, customers, companies, tags, and assignments from the service configuration and customer management pages.
- **AI configuration and extensibility**: register OpenAI-compatible LLM, embedding, and rerank models under **AI Models**; manage agents, workflows, Skills, MCP servers, workflow runs, and agent audit records from the AI section.
- **MCP diagnostics**: the template enables the `system` MCP server at `http://127.0.0.1:8083/api/mcp`. Live validation listed `server_time` and `service_info` from the MCP page.
- **Channel and external integrations**: configure supported messaging channels with your own provider credentials. Live validation opened the channel and support-chat pages and confirmed their UI rendering; actual external message delivery depends on configured channel credentials and network reachability.
- **API and health diagnostics**: `GET /api/health` returns HTTP `200` with `data.status=ok`, and a nonexistent API path returns HTTP `404` JSON. Protected dashboard APIs require a valid Bearer token from `/api/auth/login`; anonymous calls return HTTP `200` with `success:false` and the localized login-expired message.
- **Backups and database inspection**: back up `/app/data` while the workload is stopped, or use SQLite backup tooling for `/app/data/app.db`. When MySQL is enabled, back up the KubeBlocks MySQL data claim with native MySQL dump tooling and verify `t_user`, `t_quick_reply`, and `t_knowledge_base` remain present.

## Scaling

Keep the AgentDesk StatefulSet at one replica. The template fixes the Launchpad minimum and maximum replica annotations to `1`, mounts one ReadWriteOnce volume into both the application and Qdrant containers, and stores SQLite data plus Qdrant collections on the same claim. Multiple replicas would contend for that claim and split vector and application state. Enabling MySQL moves relational data to a managed cluster while the local Qdrant sidecar and ReadWriteOnce volume continue to define the single-replica application topology.

Scale vertically through the StatefulSet resource card. The validated starting profile is `100m / 12Mi` requests and `1 / 128Mi` limits for AgentDesk, plus `50m / 12Mi` requests and `500m / 128Mi` limits for Qdrant. The lower `500m` AgentDesk and `200m` Qdrant tier exceeded the 10% CFS throttling threshold during cold start, so keep at least `1` CPU for AgentDesk and `500m` for Qdrant. Retune the init container separately when enabling MySQL; its validated profile is `50m / 12Mi` requests and `500m / 128Mi` limits. After any resource change, perform a fresh rollout and verify cold start, login, quick-reply and knowledge-base actions, logs, OOM events, and CFS throttling over at least 60 seconds.

Expand the 1Gi `vn-appvn-data` claim as uploads, embeddings, Qdrant collections, snapshots, and SQLite history grow. Use a storage class that supports volume expansion, or stop the StatefulSet, provision a larger replacement claim, restore `/app/data` and `/qdrant/storage` data, and start the workload again. With MySQL enabled, expand the separate 1Gi KubeBlocks data claim for relational growth. Back up persistent data before resizing or changing the database mode.

## Troubleshooting

### Administrator login fails, the default password is rejected, or the account is locked

Confirm the Pod is ready and the first migration seeded the default administrator:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -E 'bootstrap admin|ERROR|WARN'
curl -s -o /dev/null -w '%{http_code}\n' 'https://<app-host>.<Sealos domain>/api/health'
```

Try `admin` with `ChangeMe123!` only on a fresh instance. After you change the password, the old default value returns `errorCode: 3003`, which confirms the credential was replaced. Repeated failures hit the configured `5`-attempt lockout for `15` minutes. If the replacement password is lost, restore the previous persistent volume state, redeploy with the original volume snapshot, or reset the administrator credential with database access and restart the Pod. The login page's **Forgot Password?** link has no configured mail provider in this template.

### Pod stays `Pending` or `0/2`, Qdrant is not ready, or the startup script exits

AgentDesk waits for Qdrant `/readyz` before starting the main process. Inspect both containers, the PVC, and Qdrant logs:

```bash
kubectl describe pod -n <namespace> <app-pod>
kubectl get pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
kubectl logs -n <namespace> <app-pod> -c <app-name>-qdrant --tail=200
```

Verify the `vn-appvn-data` claim is `Bound`, the Qdrant sidecar listens on `6333` and `6334`, and `/qdrant/storage` is writable by UID `1000`. If the log says `Qdrant did not become ready`, resolve Qdrant startup errors, storage capacity, or probe failures first. The main container starts only after Qdrant responds, and Qdrant v1.17.1 starts without client-version compatibility warnings.

### `wait-for-mysql` fails or the MySQL branch cannot connect

When `enable_mysql` is `true`, verify the KubeBlocks Cluster, credential Secret, MySQL pod, and init container:

```bash
kubectl get cluster.apps.kubeblocks.io,secret,pod -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c wait-for-mysql --tail=200
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200
```

The KubeBlocks Cluster must reach `Running` with version `ac-mysql-8.0.30-1`, and the `<app-name>-mysql-conn-credential` Secret must provide `host`, `port`, `username`, and `password`. The init container waits up to 300 seconds and then creates the `agent_desk` database. If AgentDesk starts with `DB: sqlite` while MySQL was requested, confirm the input evaluated to `true` and the StatefulSet contains the MySQL init container and `AGENT_DESK_DB_TYPE=mysql`. Switching an existing SQLite deployment to MySQL creates a fresh `agent_desk` database; migrate existing rows explicitly before changing the input.

### AI replies or knowledge retrieval fail

The template does not include model credentials. Open **AI Models** (`AI模型`), add an enabled OpenAI-compatible provider with a valid base URL, API key, LLM model, and embedding model, then verify that the Pod can reach the provider over HTTPS:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E 'model|embedding|qdrant|timeout|error'
kubectl exec -n <namespace> <app-pod> -c <app-name> -- wget -qO- 'http://127.0.0.1:6333/readyz'
```

Administrator pages, quick replies, and knowledge-base records work without an AI provider. Generated replies, embeddings, reranking, and workflow model nodes require configured model credentials. If retrieval fails while the dashboard works, confirm Qdrant is ready, the knowledge base index has been built, and the configured embedding model matches the provider's available models.

### CPU throttling, OOMKilled, or slow cold start

The validated baseline is `1` CPU and `128Mi` memory for AgentDesk and `500m` CPU and `128Mi` memory for Qdrant. The `500m` AgentDesk and `200m` Qdrant tier recorded more than 10% CFS throttling during cold start. Inspect current usage and termination reasons:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name>-qdrant -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- grep -E '^(oom|oom_kill) ' /sys/fs/cgroup/memory.events
```

Raise CPU or memory through the StatefulSet resource card when you add large uploads, embedding jobs, or heavier traffic, then perform a fresh rollout and rerun login, representative write actions, logs, and a 60-second stability check.

### Protected APIs return HTTP `200` with `success:false`, or the UI session expires

AgentDesk returns authentication and API errors inside a JSON envelope, so a protected dashboard API can respond with HTTP `200` while `success:false` and a message such as `未登录或登录已过期` appear in the body. Sign in again at `/dashboard/login`, confirm the browser origin matches the public HTTPS URL, and check that the `Authorization: Bearer <token>` header is valid for direct API calls. A nonexistent route returns HTTP `404`, while `/api/health` returns HTTP `200` with `data.status=ok`. Inspect application logs in Canvas when the SPA loads while API calls fail:

```bash
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=200 | grep -i -E '401|403|3001|3003|error'
```

### Persistent data, SQLite backups, or upgrades fail

Verify the shared volume is `Bound` and inspect the persisted paths:

```bash
kubectl get pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- ls -la /app/data /app/data/storage
kubectl exec -n <namespace> <app-pod> -c <app-name>-qdrant -- ls -la /qdrant/storage/qdrant
```

Stop the StatefulSet before copying the full persistent volume, or use SQLite `.backup` for a consistent copy of `/app/data/app.db`. Keep `/app/data/config.yaml` and uploads together with the database when backing up. For MySQL, dump the `agent_desk` database using native MySQL tooling and verify the KubeBlocks data claim is healthy before upgrades. Because the application mounts a ReadWriteOnce claim and local Qdrant storage, restore data into a fresh volume before starting the replacement Pod.

### Getting Help

- [AgentDesk Docker Compose quick start](https://agent-desk.huabei.pro/docs/getting-started/docker-compose.html)
- [AgentDesk model provider configuration](https://agent-desk.huabei.pro/docs/config/model-provider.html)
- [AgentDesk web widget integration](https://agent-desk.huabei.pro/docs/integration/web-widget.html)
- [AgentDesk GitHub Issues](https://github.com/huabeitech/agent-desk/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

AgentDesk is released under the [Apache License 2.0](https://github.com/huabeitech/agent-desk/blob/v1.6.3/LICENSE). Review the upstream license and third-party notices before copying, modifying, or redistributing the application.
