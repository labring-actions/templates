# Deploy and Host DeepTutor on Sealos

DeepTutor is an open-source, self-hosted learning workspace that combines personalized AI tutoring, knowledge-base retrieval, visual explanations, notebooks, a task board, and multi-user administration. This Sealos template runs DeepTutor v1.7.7 as a single-container application with persistent storage, HTTPS access, and first-user administrator registration.

![DeepTutor official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/deeptutor/website-screenshot.webp)

## About Hosting DeepTutor

DeepTutor gives learners, educators, and teams one browser workspace for tutoring conversations, guided learning, source-grounded knowledge bases, collaborative notebooks, calendars, task boards, and learning progress. Users can configure their preferred model providers, switch tutoring modes such as Explain, Solve, Practice, Plan, and Research, and keep different learning workspaces isolated.

This template creates one StatefulSet running the official combined DeepTutor image. The container starts the Next.js frontend on port `3782` and the FastAPI backend on port `8001` under supervisor. The frontend proxies `/api/*` and `/ws/*` to the local backend, so the browser only needs the single public HTTPS origin. A `prepare-auth` init container initializes the authentication settings before the application starts.

All application state lives in a 1Gi PersistentVolumeClaim mounted at `/app/data`. This includes account records, hashed credentials, the generated JWT signing secret, administrator and per-user settings, chat history, notebooks, knowledge bases, memory, and partner data. The first account registered at `/register` becomes the administrator; no administrator password is pre-seeded. Later accounts are created by the administrator at `/admin/users`.

## Common Use Cases

- **Personalized self-study**: use Explain, Solve, Practice, Plan, and Research modes to work through a topic with an AI tutor.
- **Source-grounded learning**: upload course notes, papers, and documents to knowledge bases and retrieve cited context during study.
- **Teaching and tutoring**: organize notebooks, learning paths, question banks, and study materials for small classes or one-to-one tutoring.
- **Team knowledge workspace**: enable multi-user access with isolated per-user resources and administrator-managed model, knowledge-base, and skill grants.
- **Study planning and notes**: track tasks on the Kanban board, schedule review sessions in the calendar, and write structured notes in the notebook.
- **Private AI deployment**: keep account data, settings, conversations, and learning materials inside your own Sealos namespace.

## Dependencies for DeepTutor Hosting

The template supplies the DeepTutor application image, authentication bootstrap, persistent storage, health probes, ClusterIP Service, root HTTPS Ingress, generated public hostname, and Sealos App entry. A namespace needs capacity for one StatefulSet Pod, one init container, declared limits of `500m` CPU and `512Mi` memory, and `1Gi` persistent storage.

Chat, embeddings, knowledge-base indexing, speech, search, and other AI capabilities require model or service credentials configured in **Settings → Models & services**. The template does not include provider API keys. Without an active language model, the web interface, account management, notebook, task board, calendar, and settings remain usable, while chat and generation show a configuration prompt.

DeepTutor runs as one combined frontend and backend container. No external database, Redis, object storage, or message broker is required by this template. The public endpoint must be reachable by users' browsers, and any external model endpoints you configure must be reachable from the Pod.

### Deployment Dependencies

- [DeepTutor official website](https://deeptutor.info) - Product overview, feature guides, documentation, and community links
- [DeepTutor documentation](https://deeptutor.info/docs) - Getting started, self-hosting, configuration, and user guides
- [Docker deployment guide](https://deeptutor.info/docs/self-hosting/docker/) - Official container usage, volumes, ports, reverse proxy, and upgrades
- [Multi-user deployment guide](https://deeptutor.info/docs/self-hosting/multi-user/) - Authentication configuration, first-user administrator flow, account grants, and workspace layout
- [DeepTutor GitHub repository](https://github.com/HKUDS/DeepTutor) - Source code, releases, issues, and contribution guides
- [DeepTutor v1.7.7 release](https://github.com/HKUDS/DeepTutor/releases/tag/v1.7.7) - Upstream release used by this template
- [Official pre-built GHCR Compose file](https://github.com/HKUDS/DeepTutor/blob/v1.7.7/docker-compose.ghcr.yml) - Official container topology, data volume, port mappings, and workspace settings
- [DeepTutor container registry](https://github.com/HKUDS/DeepTutor/pkgs/container/deeptutor) - Published application image tags and digests
- [DeepTutor troubleshooting guide](https://deeptutor.info/docs/self-hosting/troubleshooting/) - Upstream diagnostics for ports, model providers, knowledge bases, authentication, and Docker
- [DeepTutor GitHub issues](https://github.com/HKUDS/DeepTutor/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **DeepTutor StatefulSet**: one replica running `ghcr.io/hkuds/deeptutor:1.7.7` with the Next.js frontend on `3782/tcp` and FastAPI backend on `8001/tcp`; the browser uses the frontend proxy for `/api/*` and `/ws/*`.
- **`prepare-auth` init container**: uses `busybox:1.37.0` to create `/app/data/user/settings` and copy the bootstrap `auth.json` from the ConfigMap only when no authentication file exists. This enables multi-user authentication on first boot while preserving later account and permission changes in the persistent volume.
- **Authentication bootstrap ConfigMap**: holds the `vn-bootstrapvn-authvn-json` file consumed by the init container, with authentication enabled, secure cookies, a 24-hour token lifetime, and no pre-seeded password hash.
- **Persistent data volume**: one 1Gi ReadWriteOnce claim mounted at `/app/data`, storing settings, `system/auth/users.json`, the generated `auth_secret`, per-user chat and notebook databases, knowledge bases, memory, and partner data.
- **Application Service**: a ClusterIP Service exposes port `80/tcp` and forwards it to the container's `http` port `3782/tcp` for the public entry and internal health checks.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/` with TLS, a `32m` request-body limit, 64k header and proxy buffers, 300-second proxy timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Security context**: the Pod runs as UID and GID `1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all Linux capabilities dropped, and service-account token mounting disabled.

**Configuration:**

- **Application image**: `ghcr.io/hkuds/deeptutor:1.7.7@sha256:288c5a731cfbeed951a5676101372ef076db789cd1858e1ced6e9b84086af594`.
- **Generated defaults**: `app_name` and `app_host` use `deeptutor-<random>`; no template inputs are required during deployment.
- **Ports and routes**: Next.js listens on `3782/tcp` and is published by Service port `80/tcp` and the root Ingress. FastAPI listens on `8001/tcp` inside the Pod and is reached through the frontend proxy and health probes.
- **Public URL**: the Ingress host and App entry use `https://<app_host>.<Sealos domain>`. Because the container proxies API and WebSocket traffic internally, no separate public API base is required.
- **Authentication bootstrap**: `/app/data/user/settings/auth.json` is created only when missing, with `enabled: true`, `cookie_secure: true`, `token_expire_hours: 24`, an empty `password_hash`, and `private_login_hosts: []`.
- **First-user administrator**: the first account registered at `/register` becomes `admin`, and `/register` closes automatically after an administrator exists. No default administrator password is bundled.
- **Additional users**: the administrator signs in and opens `/admin/users` to create Standard, Learner, or Custom accounts, import users, and manage grants and shared-book permissions.
- **Persistence**: `/app/data` is a 1Gi ReadWriteOnce volume. It holds user and system settings, `data/system/auth/auth_secret`, `data/system/auth/users.json`, per-user workspaces, knowledge bases, memory, and partner data, so accounts and content survive Pod replacement.
- **Health probes**: startup and readiness probes request `/health/ready` on port `8001`; liveness requests `/health/live`. The startup probe allows five minutes for a cold start.
- **Provider configuration**: language, embedding, search, voice, and multimodal providers are configured in the web interface under **Settings → Models & services**; credentials are stored in the persistent volume.
- **Runtime settings**: `TZ=Asia/Shanghai` is set for the container, and the web interface can switch interface and response language independently.
- **Ingress limits**: request bodies are capped at `32m`; proxy read and send timeouts are 300 seconds to support streaming responses and WebSocket connections.
- **Runtime log behavior**: before an LLM is configured, the backend logs a non-fatal warning that no active LLM model is available and continues startup.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| DeepTutor container | 50m | 500m | 51Mi | 512Mi | 1Gi at `/app/data` |
| `prepare-auth` init container | 50m | 500m | 12Mi | 128Mi | shared `/app/data` claim |

Live Sealos validation used the `500m` CPU and `512Mi` memory tier for cold start, first-user registration, login, task-board and notebook writes, page navigation, and a 60-second stability window. The workload stayed Ready with zero restarts, sampled CPU below `229m`, and memory between `208Mi` and `234Mi`. A `256Mi` trial reached `223Mi` memory and `427m` CPU during cold start, so `512Mi` is the tested minimum for reliable operation.

## Why Deploy DeepTutor on Sealos?

- **One-click learning workspace**: create the DeepTutor StatefulSet, authentication bootstrap, persistent volume, Service, HTTPS Ingress, and App entry from one template.
- **First-user administration built in**: start with public registration for the first administrator, then manage users and grants from `/admin/users`.
- **Persistent learning data**: retain accounts, encrypted credentials, notebooks, knowledge bases, chat history, and settings on one namespace volume.
- **Public HTTPS access**: use the generated Sealos certificate and domain without managing a separate reverse proxy.
- **Private AI workspace**: keep application state and configured provider credentials inside your own namespace.
- **Measured resource profile**: start with CPU and memory values tested through registration, login, content writes, page navigation, and a stability window.
- **Kubernetes operations**: inspect the StatefulSet, Pod, init logs, Service, Ingress, ConfigMap, PVC, and application logs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust workload resources from resource cards and expand persistent storage as knowledge bases, notebooks, and user history grow.
- **Upgrade-friendly persistence**: replace the image or Pod while keeping `/app/data` and the existing accounts intact.

## Deployment Guide

1. Open the [DeepTutor template](https://sealos.io/products/app-store/deeptutor) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. No provider credentials or administrator password are required at deploy time.
3. A typical deployment completes in 2-3 minutes; the first deployment can take longer while the multi-hundred-megabyte image is pulled. Open Canvas to watch the StatefulSet, init container, Pod, Service, Ingress, ConfigMap, and PVC.
4. Wait for the DeepTutor Pod to report `1/1 Running`.
5. Open `https://<app-host>/register` and create the first account. It becomes the administrator and closes public registration.
6. Sign in at `/login`, confirm the learning workspace opens, and create a task on **Task Board** and a page in **Notebook** to verify persistence.
7. Open **Settings → Models & services** to configure an LLM and embedding provider for chat and knowledge-base workflows.
8. Open `/admin/users` to add additional users and assign their model, knowledge-base, skill, and book access.

## Access and First Login

The public entry is `https://<app-host>`, the registration page is `/register`, and the sign-in page is `/login`. The template enables authentication through the persisted `auth.json` file but does not pre-seed an administrator password or username. The first account that completes registration becomes the administrator.

First login:

1. Open `https://<app-host>/register`.
2. Enter an email address or username and a password of at least eight characters, then confirm the password.
3. Click **Create account**. The first account receives administrator privileges and the page redirects to `/login`.
4. Sign in with the same account. The workspace opens at `/chat`.
5. Open **Settings → Models & services** to configure your model provider before using chat, embeddings, or knowledge-base indexing.
6. Open `https://<app-host>/admin/users` to confirm the account has the `Admin` role and to add other users.
7. Use **Task Board**, **Notebook**, **Calendar**, and **Knowledge Center** in the sidebar to verify that content is saved in the workspace.

The template does not configure email delivery or self-service password recovery. Administrators manage accounts and roles at `/admin/users`. If the only administrator loses access, restore the `/app/data/system/auth/` state from a backup or follow the upstream multi-user recovery steps; replacing the PVC creates a fresh instance where the next registration becomes administrator.

## Using DeepTutor

- **Chat and study modes**: start a conversation and choose Explain, Solve, Practice, Plan, or Research to guide the tutoring style.
- **Knowledge Center**: create knowledge bases, attach documents, manage retrieval engines, and select grounded sources for study.
- **Notebook**: create linked pages, write Markdown notes, import documents, and review saved pages later.
- **Task Board**: organize tasks across To do, In progress, and Done columns and archive completed cards.
- **Calendar**: plan study sessions and review upcoming tasks and learning activity.
- **Resources and search**: browse chat history, favorites, learning journal, question bank, and knowledge bases.
- **Partner and personalization settings**: configure agents, language, appearance, attachments, conversation behavior, and learning preferences.
- **Administration**: manage users, roles, resource grants, shared books, and audit activity from the administrator pages.
- **Models and services**: configure LLM, task models, embedding models, search, speech, image, and video providers under Settings.

The validated deployment registered the first administrator, signed in, created a task-board card, created and edited a notebook page, reloaded it to confirm persistence, opened `/admin/users`, and exercised the main workspace routes and missing-static-asset handling without repeated runtime errors.

## Scaling

The template runs one StatefulSet replica. DeepTutor stores runtime state in local JSON files, SQLite-style user databases, and workspace content under `/app/data`, mounted from a ReadWriteOnce volume. The official multi-user guide also relies on a single-process bootstrap lock for first-administrator promotion. Keep the replica at one unless you first externalize shared state and review multi-worker coordination.

Vertical scaling is available from the DeepTutor workload resource card. The tested profile uses a `50m` CPU request, a `500m` CPU limit, a `51Mi` memory request, and a `512Mi` memory limit. Raise memory to `1024Mi` or more before indexing large document collections, using multiple model providers, or serving several concurrent learners, and raise CPU to `1` or higher for heavier ingestion and simultaneous browser sessions. Keep the `prepare-auth` init container at a compatible CPU and memory tier.

The application volume starts at 1Gi. Expand it as accounts, notebooks, knowledge bases, chat history, memory, and uploaded documents grow. Keep `/app/data` and `data/system/auth/auth_secret` in backups so accounts and sessions remain recoverable. When scaling out, evaluate PostgreSQL/Redis and shared storage requirements from the upstream deployment documentation before changing the single-writer model.

## Troubleshooting

### The Pod stays in `Init` or `/register` returns HTTP 404

The `prepare-auth` init container creates `/app/data/user/settings/auth.json` only when it is missing. Check the init logs, the phase of the PersistentVolumeClaim, and the rendered ConfigMap:

```bash
kubectl get pod,statefulset,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 -c prepare-auth --tail=80
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/user/settings/auth.json
```

If an administrator already exists, `/register` closes by design and the response may redirect or report that registration is unavailable. Sign in at `/login` and add accounts from `/admin/users`. A missing or unwritable `/app/data` claim prevents initialization; recreate the claim or inspect the node events before retrying.

### Chat reports no active model or knowledge-base creation stays disabled

DeepTutor starts without embedding or chat credentials and logs a non-fatal warning such as `No active LLM model is configured`. Open **Settings → Models & services**, add a language model and embedding model, save the provider profiles, and reload the page. The **Create** button in **Knowledge Center** stays disabled until a usable embedding model is available.

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'LLM|embedding|model'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/user/settings/
```

Confirm the provider base URL, model name, and API key, then run the connection test in Settings. If the provider is external, verify that the Pod can resolve and reach its endpoint.

### The Pod restarts or becomes slow during cold start

The tested minimum is `500m` CPU and `512Mi` memory. A `256Mi` limit produced `223Mi` memory usage and `427m` CPU during cold-start sampling, leaving too little headroom. Raise memory to `512Mi` or `1024Mi` and CPU to `1` before retrying a heavy first load or indexing workload.

```bash
kubectl top pod -n <namespace> <app-name>-0
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount}{"\n"}'
kubectl describe pod -n <namespace> <app-name>-0 | tail -n 60
```

A first image pull can also take several minutes. Keep the startup probe's five-minute window intact and confirm the image digest and registry connectivity before changing probes.

### Login succeeds but the browser returns to `/login` or API calls return HTTP 401

The template sets `cookie_secure: true` because Sealos serves the application over HTTPS. Confirm that you are using the generated HTTPS hostname, check the `auth_secret` and `auth.json` files, and inspect backend logs for authentication errors:

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=120 | grep -i -E 'auth|401|token'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /app/data/system/auth/
```

If the volume was replaced, existing tokens and accounts are gone and the first new registration becomes administrator. If an SSL-terminating proxy sits in front of the app, preserve the original HTTPS host and cookie policy.

### The application is accessible but the first user is not marked as administrator

Inspect `/app/data/system/auth/users.json` and confirm the first account has `"role": "admin"`. The upstream multi-user guide documents this check and the manual recovery edit; keep the Pod at one replica while repairing the authentication state. Use `/admin/users` to create or promote additional accounts and review the `Admin` role column.

### The public page shows HTTP 502 or times out

During first start, the frontend and backend may not yet be listening while the image, Python runtime, and FastAPI application initialize. Wait for readiness, then check the StatefulSet, Service, Ingress, and logs:

```bash
kubectl get statefulset,pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=120
kubectl get events -n <namespace> --sort-by=.lastTimestamp | tail -n 30
```

Verify that the Ingress host matches the generated `app_host` and that Service target port `3782` is reachable from the Pod. If the backend is ready but the proxy fails, check the frontend logs for `Next.js` startup messages and ensure the Pod has not exhausted memory.

### Getting help

- [DeepTutor documentation](https://deeptutor.info/docs)
- [Docker operations guide](https://deeptutor.info/docs/self-hosting/docker/)
- [Multi-user deployment guide](https://deeptutor.info/docs/self-hosting/multi-user/)
- [DeepTutor troubleshooting](https://deeptutor.info/docs/self-hosting/troubleshooting/)
- [DeepTutor GitHub issues](https://github.com/HKUDS/DeepTutor/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

DeepTutor is licensed under the [Apache License 2.0](https://github.com/HKUDS/DeepTutor/blob/v1.7.7/LICENSE). Review the upstream license before modifying, distributing, or operating the application.
