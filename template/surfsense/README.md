# Deploy and Host SurfSense on Sealos

SurfSense is an open-source private AI workspace for confidential documents. This Sealos template runs the official SurfSense v2.4.0 container as one password-protected StatefulSet with persistent storage, HTTPS access, source indexing, citation-backed chat, and Studio document generation.

![SurfSense official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/surfsense/website-screenshot.webp)

## About Hosting SurfSense

SurfSense combines a private document library, NotebookLM-style research, citation-backed answers, and document generation in one browser workspace. It supports PDF, Word, Excel, PowerPoint, Markdown, HTML, images, ebooks, and audio sources, giving teams a self-hosted place to search and transform confidential material.

This template follows the official one-container Docker architecture. The container supervises the FastAPI API, background workers, local model runtimes, the web application, and Caddy on the loopback interface. Caddy is the only listener on the Pod network, enforces the workspace password, serves the frontend and API on the same origin, and routes `/api/*` internally.

All application state lives in a 1Gi PersistentVolumeClaim mounted at `/data`. The volume stores the password hash, SQLite databases, document indexes, embeddings, chats, artifacts, model configuration, and downloaded runtime data. The deployment input creates the password before the public URL is shared.

## Common Use Cases

- **Confidential document research**: upload internal reports, contracts, policies, and research material, then ask questions with clickable source citations.
- **Private knowledge workspace**: keep documents, indexes, chat history, and generated artifacts inside your own Sealos namespace.
- **Document transformation**: generate Markdown summaries and use the Studio workspace for supported writing, table, slide, PDF, mind-map, flashcard, quiz, podcast, and image workflows.
- **Team research assistant**: connect an OpenAI-compatible model endpoint and share one password-protected research workspace across trusted devices.
- **Air-gapped or regulated environments**: operate the application on infrastructure you control and select the model provider that meets your data policy.
- **NotebookLM alternative**: combine source-grounded chat, citations, notes, and generated documents in a self-hosted product.

## Dependencies for SurfSense Hosting

The template supplies the SurfSense application image, password-protected Caddy entry, API and worker supervisor, persistent storage, health probes, ClusterIP Service, HTTPS Ingress, generated public hostname, and Sealos App entry. One namespace needs capacity for one StatefulSet Pod, one init container, a declared `1` CPU and `2048Mi` memory limit, and 1Gi persistent storage.

SurfSense can use a local model or an OpenAI-compatible remote endpoint. The template does not bundle model weights or provider credentials. During onboarding, select the built-in BGE Small embedding model, then connect a local model or configure a remote server such as vLLM, LM Studio, OpenRouter, or another OpenAI-compatible API.

The public endpoint needs browser access, and any configured remote model endpoint must be reachable from the Pod. No external database, Redis, object store, or message broker is required.

### Deployment Dependencies

- [SurfSense official website](https://www.surfsense.com) - Product overview, downloads, and feature documentation
- [SurfSense documentation](https://www.surfsense.com/docs) - User guides, source setup, model configuration, and advanced workflows
- [Docker architecture guide](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker.md) - Official one-container topology, data layout, sidecars, ports, and runtime behavior
- [Docker access guide](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker-access.md) - Password ownership, sessions, host allowlisting, and recovery behavior
- [Official Docker Compose file](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docker/surfsense/docker-compose.yml) - Image, port, environment, volume, and restart contract used by this template
- [SurfSense source repository](https://github.com/MODSetter/SurfSense) - Source code, releases, issues, and contribution guides
- [SurfSense v2.4.0 release](https://github.com/MODSetter/SurfSense/releases/tag/v2.4.0) - Upstream release used by this template
- [SurfSense container package](https://github.com/MODSetter/SurfSense/pkgs/container/surfsense) - Published container tags and digests
- [SurfSense GitHub issues](https://github.com/MODSetter/SurfSense/issues) - Upstream defect reports and support
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **SurfSense StatefulSet**: one replica running the official combined image. The main container supervises the FastAPI API, ingest and plugin workers, Studio worker, llama.cpp and audio runtimes, the built frontend, and Caddy.
- **`prepare-caddy` init container**: copies `/usr/local/bin/caddy` into `/data/bin/caddy`. The copy removes the image binary's file capability bit, so the main container can run with all Linux capabilities dropped. The Pod sysctl permits an unprivileged process to bind the container's port `80`.
- **Persistent data volume**: one 1Gi ReadWriteOnce claim mounted at `/data`. It stores `access.json`, `surfsense.db`, `huey.db`, document indexes and vectors, uploaded sources, chats, Studio artifacts, provider settings, plugins, local models, and runtime data.
- **Caddy access gateway**: enforces the password on every request, serves the SPA, exposes `/api/health`, proxies `/api/*` to the loopback API, and refuses `/api/internal/*` from browsers.
- **Application Service**: a ClusterIP Service publishes port `80/tcp` and forwards it to the container's `http` port `80/tcp`.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` for `/` with TLS, a `32m` request-body limit, 64k header and proxy buffers, 300-second streaming timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Security context**: the Pod runs as UID and GID `1000` with `fsGroup: 1000`, `RuntimeDefault` seccomp, privilege escalation disabled, all capabilities dropped, and the service-account token unmounted.

**Configuration:**

- **Application image**: `ghcr.io/modsetter/surfsense:2.4.0@sha256:8e8686e27f40d6b606044451938cb7f961a9c7f628ce45e30ec71c58d8c093ef`.
- **Generated defaults**: `app_name` and `app_host` use `surfsense-<random>`.
- **Required input**: `surfsense_password` sets the single workspace password and must contain at least eight characters. SurfSense applies it at every start and records the password as installation-owned.
- **Public URL**: `SURFSENSE_ALLOWED_HOSTS` contains the generated host, and the Ingress and App entry use `https://<app_host>.<Sealos domain>`.
- **Ports and routes**: Caddy listens on container port `80/tcp`; the API, workers, and model runtimes stay on Pod loopback ports.
- **Authentication model**: one password protects the workspace. SurfSense does not create multiple application accounts in this Docker build.
- **Password change**: because the deployment input owns the password, update `SURFSENSE_PASSWORD` and restart the workload. The official Docker access guide describes this as the setup-owned password flow.
- **Persistence**: `/data` is a 1Gi ReadWriteOnce volume. The directory contains the SQLite databases, indexes, uploaded files, chat messages, generated artifacts, and model settings; the validated content survived Pod replacement.
- **Model configuration**: onboarding supports local models and OpenAI-compatible servers. The tested flow connected a remote OpenAI-compatible base URL, loaded its model catalog, tested a chat completion, and selected the model.
- **Embedding configuration**: BGE Small English ships with the image and is ready without an additional download. Multilingual embedding models can be downloaded from the onboarding screen.
- **Runtime settings**: `TZ=Asia/Shanghai`, `SURFSENSE_LOCAL_CADDY=/data/bin/caddy`, and the generated allowed-host value are injected into the main container.
- **Health probes**: startup, readiness, and liveness request `/api/health` on port `http` with the generated public host header. The startup probe allows five minutes for the supervised runtime to initialize.
- **Ingress behavior**: request bodies up to `32m` are accepted, proxy buffering is disabled for streaming, and read and send timeouts are 300 seconds.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SurfSense container | 100m | 1 | 204Mi | 2048Mi | 1Gi at `/data` |
| `prepare-caddy` init container | 50m | 500m | 51Mi | 512Mi | shared `/data` claim |

Live Sealos validation covered a cold start, password login, onboarding, a real remote-model chat test, Markdown upload and indexing, a citation-backed question, and a 60-second stability window. The final tier stayed Ready with 394m peak CPU, 500Mi working-set memory, and zero restarts. A `1024Mi` trial was OOMKilled when chat began, so `2048Mi` is the tested memory minimum. Deleting the Pod and waiting for its replacement preserved the login, uploaded source, chat thread, and answer.

## Why Deploy SurfSense on Sealos?

- **One-click private workspace**: create the StatefulSet, Caddy gateway, persistent volume, Service, HTTPS Ingress, and App entry from one template.
- **Password-protected public access**: receive a managed Sealos domain and certificate without running a separate reverse proxy.
- **Persistent document state**: keep the SQLite databases, indexes, sources, chats, and generated artifacts on a dedicated namespace volume.
- **Measured resource profile**: start with CPU and memory values tested through onboarding, model verification, indexing, chat, and Pod replacement.
- **Kubernetes operations**: inspect the StatefulSet, init logs, Pod, Service, Ingress, and PVC from Canvas or the Sealos AI dialog.
- **Resource cards and pay-as-you-go capacity**: adjust the vertical profile as document volume or concurrency grows.
- **Data ownership**: keep confidential files and indexes inside your own infrastructure and choose an approved model endpoint.
- **Upgrade-friendly storage**: replace the image or Pod while preserving `/data`.

## Deployment Guide

1. Open the [SurfSense template](https://sealos.io/products/app-store/surfsense) and click **Deploy Now**.
2. Keep the generated application name and host. Enter a workspace password with at least eight characters and submit the deployment.
3. A typical deployment completes in 2-3 minutes; the first image pull can take several minutes longer. Open Canvas to watch the StatefulSet, init container, Pod, Service, Ingress, and PVC.
4. Wait for the SurfSense Pod to report `1/1 Running`.
5. Open `https://<app-host>` and sign in with the password from step 2.
6. Click **Start setup**, then choose a local model or connect an OpenAI-compatible server.
7. For a remote server, enter its base URL and API key, run the built-in chat test, and select the tested model.
8. Keep BGE Small English as the embedding model, or download another supported embedding model, then click **Complete**.
9. Upload a document, select it as a source, ask a question, and open the citation to verify the workspace.

## Access and First Login

The public entry is `https://<app-host>`. The template presets `SURFSENSE_PASSWORD` from the required `surfsense_password` input, so the deployment is protected before the first visitor arrives. There is no default username or password.

First login:

1. Open `https://<app-host>`.
2. Enter the password supplied during deployment.
3. Wait for the workspace to finish starting.
4. Click **Start setup**.
5. Choose **Use a server** for an OpenAI-compatible endpoint, or download a local model.
6. Enter the base URL in the form expected by the provider, including `/v1` when required, plus the API key.
7. Run the model conversation test, select the model, and continue.
8. Keep the bundled BGE Small embedding model or download a multilingual alternative.
9. Click **Complete** to open **My Workspace**.

The password is stored as a hash in `/data/access.json`. Because the deployment environment owns it, change `SURFSENSE_PASSWORD` on the workload and restart the Pod to replace it. Removing the variable later hands ownership to the app, after which **Settings → Access** can change it. Keep `/data` backed up; it contains the password state, documents, indexes, sessions, and chats.

## Using SurfSense

- **Workspaces**: use **My Workspace** for the default document set and create additional workspaces when projects need separate sources.
- **Sources**: upload files or folders, wait for indexing to finish, then select the sources that a conversation should use.
- **Chat**: ask source-grounded questions in Basic Q&A mode, inspect citation chips, and continue the thread with follow-up questions.
- **Studio**: generate Markdown documents and open the other available document, slide, table, PDF, mind-map, flashcard, quiz, podcast, image, and comic workflows.
- **Plugins and tasks**: connect supported plugins and use the Tasks area for longer Studio or research jobs.
- **Settings**: manage models, network egress, appearance, language, plugins, and access from the settings panel.

The validated flow uploaded a Markdown brief, indexed it, asked for the project identifier, received the expected answer with a citation, opened the cited snippet, generated a Markdown summary, and confirmed the thread and source after replacing the Pod.

## Scaling

The template runs one StatefulSet replica. SurfSense uses SQLite for documents and chats, a Huey queue for background work, local files under `/data`, and in-memory event delivery among supervised processes. Keep the replica at one unless the upstream project adds a supported shared database and queue topology.

Vertical scaling is available from the SurfSense workload resource card. The tested profile uses a `100m` CPU request, a `1` CPU limit, a `204Mi` memory request, and a `2048Mi` memory limit. Raise memory before indexing large collections or serving several concurrent users, and raise CPU for heavier Studio jobs. Keep `/data` available when replacing the Pod.

The volume starts at 1Gi and holds databases, indexes, sources, artifacts, and model settings. Expand or provision larger storage as the document library grows. The default volume fits a document workspace comfortably; a local model needs additional space before download, and the tested Qwen3 0.6B download requested 1.5GB free. Use a remote OpenAI-compatible endpoint when working within the default 1Gi volume.

## Troubleshooting

### The Pod is ready but the page keeps returning the login form

Confirm that the browser is using the exact generated HTTPS hostname, and verify that `SURFSENSE_ALLOWED_HOSTS` matches that hostname. Check the access service and Caddy logs for 401, 403, or refused-host responses:

```bash
kubectl get pod,statefulset,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'access|host|401|403'
kubectl exec -n <namespace> <app-name>-0 -- cat /data/access.json
```

Wrong passwords are rate-limited after five attempts in one minute. If the password is unknown, set a new `SURFSENSE_PASSWORD` value on the workload and restart the Pod. The official Docker access guide is the source of truth for password ownership and session behavior.

### The init container fails or Caddy exits with a permission error

The `prepare-caddy` init container needs a writable `/data` claim and enough space to copy the Caddy binary. The main container must keep the unprivileged port sysctl and the dropped-capability security context:

```bash
kubectl logs -n <namespace> <app-name>-0 -c prepare-caddy --tail=80
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A12 'securityContext:'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /data/bin/caddy
```

If `/data/bin/caddy` is missing, confirm that the PVC is Bound and re-create the Pod. Keep the init image and main image on the same SurfSense version so the copied binary matches the Caddy configuration.

### A remote model cannot be added or the chat test fails

Use the OpenAI-compatible base URL that serves `/models` and `/chat/completions`, including the `/v1` suffix when the provider requires it. Confirm that the API key is valid and that the Pod can reach the endpoint:

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'connection|model|provider|401|403'
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'curl -sS -o /dev/null -w "%{http_code}\\n" https://<provider-host>/v1/models'
```

If the provider is private, allow its host through **Settings → Network** and verify outbound connectivity from the namespace. A model that appears in the catalog still needs a successful chat test before selection.

### Document indexing stays pending or uploads fail

Check the ingest worker log, the document status, and the remaining space on `/data`:

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=200 | grep -i -E 'worker-ingest|ingest|document'
kubectl exec -n <namespace> <app-name>-0 -- df -h /data
kubectl get pvc -n <namespace> | grep <app-name>
```

Large files and local model downloads compete for the same claim. Remove unused sources or provision a larger volume, then retry the upload. A document can be uploaded successfully before its index finishes; wait for its status to become `ready` before sending a source-scoped question.

### The Pod is OOMKilled during chat or indexing

The tested `1024Mi` tier was OOMKilled when chat started, while `2048Mi` passed cold start, onboarding, model verification, indexing, chat, and the stability window. Raise the memory limit to at least `2048Mi` and keep the CPU tier at `1` or higher for interactive use:

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
```

### Getting Help

- [SurfSense documentation](https://www.surfsense.com/docs)
- [Docker architecture guide](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker.md)
- [Docker access guide](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker-access.md)
- [SurfSense GitHub issues](https://github.com/MODSetter/SurfSense/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

SurfSense is licensed under the [Apache License 2.0](https://github.com/MODSetter/SurfSense/blob/v2.4.0/LICENSE). Review the upstream license and third-party model or service terms before distributing or operating the workspace.
