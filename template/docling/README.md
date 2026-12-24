# Deploy and Host Docling on Sealos

Docling Serve is the HTTP service and web playground for Docling, an open-source document conversion toolkit from IBM Research. It turns PDFs, Office files, images, HTML, and structured text into clean Markdown, JSON, and HTML for retrieval, analysis, and downstream AI pipelines. This Sealos template runs Docling Serve `1.43.0` on the digest-pinned CPU image with a persistent cache volume, optional private object storage, and a public HTTPS endpoint.

![Docling official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/docling/website-screenshot.webp)

## About Hosting Docling

The template deploys one hardened StatefulSet with `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`. The container listens on port `5001`, serves the interactive playground at `/ui/`, publishes OpenAPI documentation at `/docs`, and exposes synchronous and asynchronous conversion APIs. A ClusterIP Service, TLS Ingress, and Sealos App entry publish the generated HTTPS address, and the App entry opens `/ui/` directly.

The official CPU image bundles about `871Mi` of model files under `/opt/app-root/src/.cache/docling/models` and sets `DOCLING_SERVE_ARTIFACTS_PATH` to that directory. Startup loads these bundled models; server logs report `artifacts_path is set to a valid directory. No model weights will be downloaded at runtime.` The template mounts a `1Gi` ReadWriteOnce volume at `/models` for `HF_HOME=/models/huggingface` and `XDG_CACHE_HOME=/models/cache`. After boot, the live volume held about `104K` of runtime cache.

The default deployment uses `enable_s3_storage=false` and returns results inline or as an archive. Setting `enable_s3_storage=true` creates one private Sealos `ObjectStorageBucket`, configures Docling Serve's S3 artifact backend, and returns one-hour presigned URLs in `documents[].artifacts[].uri`. The optional bucket stores artifacts under the `converted/` prefix.

Live Sealos validation on 2026-12-21 covered both storage modes. With a cached image, the final Pod reached Ready in `20.44` seconds and returned HTTP `200` for `/health`, `/ready`, `/version`, `/docs`, and `/ui/`; `/api/nope` returned `404`. Six file-conversion requests succeeded at `4` CPU / `2048Mi`, with a cold-start/action CPU peak of `2.4114` cores (`60.3%` of the limit), `10/293` throttled CFS periods (`3.41%`), and zero OOM kills or restarts. The `enable_s3_storage=true` branch stored HTML and PDF Markdown artifacts with SHA-256 values identical to inline conversion output, and unsigned direct requests to those objects returned HTTP `403 AccessDenied`. Docling Serve has no authentication layer, so every public route is available to anyone who can reach the hostname.

## Common Use Cases

- **RAG ingestion**: Convert contracts, manuals, papers, and reports into Markdown while preserving reading order and table structure.
- **Document digitization**: Turn scanned PDFs and images into searchable text with OCR available in the default pipeline.
- **Structured extraction**: Produce JSON representations for downstream parsing, classification, and metadata pipelines.
- **Batch conversion**: Submit files or HTTP sources and collect Markdown, HTML, or JSON through synchronous and asynchronous endpoints.
- **Agent tooling**: Provide a self-hosted document conversion endpoint for AI agents handling user-uploaded files.
- **Content migration**: Normalize a mixed archive of Office documents, HTML pages, and PDFs into one Markdown corpus.

## Dependencies for Hosting Docling

- A Sealos workspace with quota for the validated profile: `4` CPU, `2Gi` memory, and `1Gi` persistent storage.
- A modern browser for `/ui/` and `/docs`, or `curl` and an HTTP client for API work.
- Outbound HTTPS access to any remote URL submitted through `/v1/convert/source`. Local uploads through `/v1/convert/file` need no external network access.
- No external database, cache, message queue, or model-download service is required. The CPU image contains the default Docling models.
- Optional private object storage through the `enable_s3_storage` deployment input for presigned artifact delivery.

### Deployment Dependencies

- [Docling official site](https://www.docling.ai/) — Product overview, benchmarks, and hosted offering
- [Docling documentation](https://docling-project.github.io/docling/) — Supported formats, conversion options, and Python API
- [Docling Serve repository](https://github.com/docling-project/docling-serve) — Server source, configuration, and API implementation
- [Docling Serve API usage](https://github.com/docling-project/docling-serve/blob/main/docs/usage.md) — Endpoint examples and request bodies
- [Docling Serve CPU image](https://github.com/docling-project/docling-serve/pkgs/container/docling-serve-cpu) — Digest-pinned container image used by this template
- [Docling models](https://huggingface.co/ds4sd/docling-models) — Upstream model reference for layout and table structure
- [Docling Serve releases](https://github.com/docling-project/docling-serve/releases) — Version history and release notes

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/docling`)**: Declares the Docling title, website, GitHub repository, author `Sealos`, bilingual descriptions and README links, icon, screenshot, `ai` and `tool` categories, generated `app_name` and `app_host`, and the optional `enable_s3_storage` boolean input.
- **StatefulSet (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `serviceName: ${{ defaults.app_name }}`. The Pod disables ServiceAccount token mounting and runs as UID/GID `1001:1001` with `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Docling Serve CPU image on named port `http` (`5001/tcp`) and serves `/ui/`, `/docs`, `/health`, `/ready`, `/version`, and the conversion endpoints.
- **Persistent cache volume (`vn-models`)**: A `1Gi` ReadWriteOnce volume claim mounted at `/models`, annotated with `path: /models`. It stores runtime caches under `/models/huggingface` and `/models/cache`; the default model files remain in the image layer.
- **Conditional private object storage**: When `enable_s3_storage=true`, the template creates one private `ObjectStorageBucket` named `${{ defaults.app_name }}` and configures Docling Serve's S3 artifact backend. The container reads the shared endpoint and credentials from `object-storage-key` and the generated bucket name from `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}`.
- **Local-mode ConfigMap (`${{ defaults.app_name }}-storage-mode`)**: Created when `enable_s3_storage=false` and sets `storageMode: local`; the container also receives `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=false`.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes port `80/tcp` named `http` and forwards it to container port `5001/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>`, redirects HTTP to HTTPS, permits `32Mi` request bodies, uses `64k` client and proxy buffers, sets `300`-second proxy read and send timeouts, and caches JS, CSS, GIF, JPEG, and PNG assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Docling` with `displayType: normal` and opens `https://<app_host>.<Sealos domain>/ui/`.
- **Runtime inventory**: One StatefulSet, one application container, one `1Gi` volume claim, one ClusterIP Service, one TLS Ingress, and one App entry. The default branch also creates one local-mode ConfigMap; the S3 branch creates one `ObjectStorageBucket`. The template creates no external database, cache, Job, sidecar, or additional public Service.

**Configuration:**

- **Image and port**: `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731` with `imagePullPolicy: IfNotPresent`, `DOCLING_SERVE_ENABLE_UI=1`, and the image default listener on `0.0.0.0:5001`. The Service maps `80` to named port `http`.
- **Bundled models and cache**: The image sets `DOCLING_SERVE_ARTIFACTS_PATH=/opt/app-root/src/.cache/docling/models` and contains about `871Mi` of default models. `DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` loads them during startup. The template sets `HF_HOME=/models/huggingface` and `XDG_CACHE_HOME=/models/cache` on the `1Gi` `/models` claim.
- **Public surfaces**: `/ui/` serves the playground with HTTP `200`; bare `/ui` returns a redirect (`307` to `/ui/`); `/docs` serves OpenAPI; `/health` and `/ready` report health; `/version` returns component metadata.
- **Version metadata**: The live `/version` response reported `docling-serve` `1.43.0`, `docling-jobkit` `3.11.0`, `docling` `2.159.0`, `docling-core` `2.110.0`, `docling-ibm-models` `4.0.5`, `docling-parse` `7.29.1`, and Python `cpython-314 (3.14.10)`.
- **Conversion routes**: `POST /v1/convert/file`, `POST /v1/convert/source`, `/v1/convert/file/async`, and `/v1/convert/source/async` accept conversion work. The Ingress body limit is `32Mi`.
- **Local result mode (`enable_s3_storage=false`)**: Inline conversion returns `document.md_content` in the JSON response and supports archive-style outputs. Requesting `target_type=presigned_url` returns HTTP `422` with `Presigned URL target requires artifact storage to be configured and enabled on the server.`
- **S3 result mode (`enable_s3_storage=true`)**: Sets `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=true`, `DOCLING_SERVE_ARTIFACT_STORAGE_BACKEND=s3`, region `us-east-1`, endpoint from `object-storage-key.external`, bucket from `object-storage-key-<namespace>-<app>`, and the matching access and secret keys. Presigned responses return `documents[].artifacts[].uri` and `url_expires_at`; observed URLs carried `X-Amz-Expires=3600` and referenced the private bucket's `converted/default/<date>/<uuid>/<hash>/<filename>.md` object.
- **Logging and locale**: `TZ=Asia/Shanghai`; `PYTHONWARNINGS` filters known NumPy empty-slice warnings, and the validated logs contained no traceback, OOM, or repeated error lines.
- **Health probes**: Startup and liveness call `GET /health`; readiness calls `GET /ready`. Startup runs every `5` seconds with a `5`-second timeout and failure threshold `120` (`10` minutes). Readiness runs every `10` seconds with a `5`-second timeout and threshold `3`. Liveness runs every `20` seconds with a `5`-second timeout and threshold `3`.
- **Security context**: Non-root UID/GID `1001:1001`, `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, all Linux capabilities dropped, and `automountServiceAccountToken: false`.
- **Deployment input**: `enable_s3_storage` is a non-required boolean input with default `false`. The `false` branch creates the local-mode ConfigMap and returns inline or archived results. The `true` branch creates the private `ObjectStorageBucket` and enables presigned artifact URLs.
- **First-boot behavior**: The container starts Uvicorn on port `5001`, loads the bundled models into memory, binds the `1Gi` `/models` claim, and exposes the UI and API. The official image provides all default model weights locally; the volume persists runtime cache files across restarts.
- **Storage switching**: Changing `enable_s3_storage` applies to a fresh deployment. Results returned inline or archived before the change stay in the client or previous response; the template performs no automatic artifact migration.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Docling Serve (`${{ defaults.app_name }}`) | 400m | 4 | 204Mi | 2048Mi | 1Gi ReadWriteOnce at `/models` |

Live resource tuning on 2026-12-21 used fresh StatefulSet rollouts, real HTML and PDF conversions, and container cgroup sampling. At `2` CPU / `200m` requests, the Pod peaked at `2.0473` cores (`102.4%` of the limit) with `93/464` throttled CFS periods (`20.04%`) and `2047.66Mi` memory, exceeding both CPU and throttling acceptance thresholds. At `3` CPU / `300m` requests, it peaked at `2.6668` cores (`88.9%`) with `51/516` throttled CFS periods (`9.88%`) and `1955.44Mi` memory, exceeding the `70%` CPU ceiling.

The final `4` CPU / `400m`, `2048Mi` profile passed every check. A clean fresh rollout took `20.44` seconds to readiness on a cached-image node; the cold-start and action sampler recorded a peak of `2.4114` cores (`60.3%`), `10/293` throttled CFS periods (`3.41%`), `1629.75Mi` memory, zero OOM kills, and zero restarts across `/health`, `/ready`, `/version`, `/docs`, `/ui/`, one `404`, and six HTML/PDF conversions. The following `65.02`-second, `30`-sample window recorded `0.0206` cores peak, `1492.27Mi` memory, `0/173` CFS throttling, continuous readiness, and zero restarts. A second `4` CPU run peaked at `2.7007` cores (`67.5%`) with `9/474` throttled periods (`1.9%`) and `1737.71Mi` memory, also inside the thresholds. The `enable_s3_storage=true` branch recorded a `65.52`-second, `30`-sample peak of `2.5391` cores (`63.5%`), `6/235` throttled periods (`2.55%`), and `1700.49Mi` memory with continuous readiness and zero restarts.

Requests follow the Sealos resource ladder as `400m` CPU and `204Mi` memory for the `4` CPU / `2048Mi` limits. An earlier `1024Mi` limit was `OOMKilled` while converting a complex PDF, and all 2026-12-21 validation runs kept `2048Mi` with zero OOM kills.

## Why Deploy Docling on Sealos?

- **One-click deployment**: Create the StatefulSet, application container, persistent cache volume, Service, TLS Ingress, and App entry from one reviewable template.
- **Bundled AI models with durable cache**: The image supplies the default layout, table, and OCR models, while the `1Gi` volume keeps runtime Hugging Face and XDG caches across Pod replacements.
- **Optional private object storage**: Enable `enable_s3_storage` to add one private Sealos `ObjectStorageBucket` and one-hour presigned download links without bundling MinIO.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the playground, API docs, and conversion endpoints.
- **Measured resource baseline**: Start from the validated `400m / 204Mi` requests and `4` CPU / `2048Mi` limits that keep CPU usage below `70%` and CFS throttling below `10%`.
- **Resource and storage control**: Adjust CPU, memory, and the `1Gi` cache claim through Canvas resource cards as document size and concurrency grow.
- **Kubernetes-native operations**: Inspect the StatefulSet, Pod, Service, Ingress, PVC, ConfigMap, or bucket with Canvas, `kubectl`, and the Sealos AI dialog.
- **Pay-as-you-go infrastructure**: Keep document conversion self-hosted inside a Sealos workspace and scale CPU, memory, and object storage as needed.

## Deployment Guide

1. Open the [Docling template](https://sealos.io/products/app-store/docling) and click **Deploy Now**.
2. Keep the generated `app_name` and `app_host` or customize them. Keep the `1Gi` cache volume and enable `enable_s3_storage` when clients need presigned artifact URLs.
3. A typical deployment completes in 2-3 minutes when the image is cached. A fresh image pull can add several minutes; the 2026-12-21 validation took about `3.5` minutes to pull the image on a new node and about `20` seconds to become Ready after the image was present. Open Canvas to track the StatefulSet, Pod, PVC, Service, Ingress, App entry, and optional bucket.
4. Wait for the Docling Serve Pod to show `1/1 Running`, the `vn-models` PVC to show `Bound`, and the restart count to stay at zero.
5. Inspect the container log and confirm the server starts on port `5001`, reports the bundled artifacts path, and has no repeated traceback or warning lines:

```bash
kubectl -n <namespace> get statefulset,pod,pvc,svc,ingress | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

6. Open the App card or `https://<app-host>.<Sealos domain>/ui/`. The playground opens without a sign-in screen. Upload a small HTML or PDF file, select Markdown, and confirm the converted text renders.
7. Call the public health and metadata endpoints and confirm the expected statuses:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -fsS "$BASE/health"
curl -fsS "$BASE/ready"
curl -fsS "$BASE/version"
curl -o /dev/null -w '%{http_code}\n' "$BASE/api/nope"
```

The validation returned `200` for `/health`, `/ready`, `/version`, `/docs`, and `/ui/`, `307` for bare `/ui`, and `404` for `/api/nope`.

8. When `enable_s3_storage=true`, submit a file with `target_type=presigned_url`, download the returned artifact before `url_expires_at`, and confirm the unsigned object URL returns HTTP `403`.
9. Delete temporary test files, buckets, and unused deployments after validation.

## Access and Authentication

Docling Serve provides no user accounts, login form, API key, default credential, sign-up flow, or password recovery.

- **Web entry**: Open the App card or `https://<app-host>.<Sealos domain>/ui/`. The first visit shows the conversion playground immediately.
- **API entry**: Use `https://<app-host>.<Sealos domain>` as the base URL for `/health`, `/ready`, `/version`, `/docs`, and `/v1/convert/*`.
- **Credentials**: The template injects no username, password, or access token. Any client that can reach the public hostname can submit conversion requests.
- **Access control**: Restrict the Ingress with an allowlist, place an authenticating reverse proxy in front of the deployment, or delete the instance after completing conversion work.

## Using the Web Playground

Open `https://<app-host>.<Sealos domain>/ui/` and choose a file in the upload panel. The playground sends it to `/v1/convert/file`, displays conversion progress, and renders the Markdown, JSON, or HTML result. The default pipeline includes OCR support, so scanned PDFs can produce extracted text. The OpenAPI page at `/docs` lists conversion options such as page ranges, table settings, OCR presets, output formats, and `target_type`.

The validated release returns HTTP `307` for bare `/ui` and HTTP `200` for `/ui/`; bookmark or configure the trailing-slash path.

## Using the Conversion API

The API base URL is `https://<app-host>.<Sealos domain>`. Convert an uploaded file with the multipart endpoint:

```bash
BASE="https://<app-host>.<Sealos domain>"

curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" > manual.json
```

The inline response contains `document.md_content` with converted Markdown, plus `status`, `processing_time`, timing data, and confidence metadata. Live validation converted a small HTML document and a two-page PDF with HTTP `200`; both returned Markdown in `document.md_content`, and `/api/nope` returned HTTP `404`.

Convert a public URL with the JSON endpoint:

```bash
curl -sS -X POST "$BASE/v1/convert/source" \
  -H 'Content-Type: application/json' \
  -d '{
    "http_sources": [
      {"url": "https://arxiv.org/pdf/2206.01062"}
    ],
    "options": {"to_formats": ["md"]}
  }' > result.json
```

For long-running work, call `/v1/convert/source/async` or `/v1/convert/file/async`, poll `/v1/status/poll/{task_id}`, and read `/v1/result/{task_id}`. The Ingress read and send timeout is `300` seconds.

When `enable_s3_storage=true`, request a presigned artifact:

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" \
  -F "target_type=presigned_url" > presigned.json
```

The response contains `documents[].artifacts[].uri` with a signed object URL and `url_expires_at`. In live validation, the HTML and PDF Markdown artifacts downloaded through those URLs matched the corresponding inline `document.md_content` byte for byte:

- HTML artifact: `179` bytes, SHA-256 `bd779a1fdecb09ab86f3a02be911639006be224fc97f81d3d60980e4a71b60fe`
- PDF artifact: `70` bytes, SHA-256 `33d50c2f6cccaaf46e790ea749f6e0bee7dc1a120a702a7ac5e8bdb58f4d6317`

Removing the query string from each artifact URL and requesting the raw object returned HTTP `403` with `<Code>AccessDenied</Code>`. Presigned URLs from the tested release carried `X-Amz-Expires=3600`.

With `enable_s3_storage=false`, requesting `target_type=presigned_url` returns HTTP `422`:

```json
{"detail":"Presigned URL target requires artifact storage to be configured and enabled on the server."}
```

## Persistent Storage and Object Storage

- **Image-bundled models**: The Docker image contains about `871Mi` of model files in `/opt/app-root/src/.cache/docling/models` and sets `DOCLING_SERVE_ARTIFACTS_PATH` to that directory. These files arrive with the image and require no separate model download.
- **`vn-models` cache claim**: The StatefulSet mounts a `1Gi` ReadWriteOnce claim at `/models`. `HF_HOME=/models/huggingface` and `XDG_CACHE_HOME=/models/cache` place runtime caches on this volume. The live volume held about `104K` after startup.
- **Restart and upgrade behavior**: Keep the `vn-models` claim across Pod replacements and image upgrades so runtime caches persist. A fresh claim starts with empty caches; the bundled image models remain available.
- **Local result mode**: Results return in the JSON response or a short-lived archive and remain ephemeral. Save any converted output required after the request.
- **Private S3 bucket**: With `enable_s3_storage=true`, completed artifacts receive object paths under `converted/default/<date>/<uuid>/<hash>/<filename>`. Presigned download URLs expire after one hour. Direct unsigned access returned HTTP `403 AccessDenied`.
- **Deletion behavior**: Deleting the Instance removes the StatefulSet, Pod, Service, Ingress, App entry, `vn-models` PVC, and any generated `ObjectStorageBucket`. Export important converted artifacts before deleting the deployment.

## Scaling

This template runs one replica because Docling Serve loads model pipelines into process memory and binds one ReadWriteOnce cache volume. The StatefulSet fixes Launchpad minimum and maximum replicas to `1`, and the Service and Ingress route to that single workload.

Scale vertically through Canvas resource cards or the StatefulSet resource fields, changing one dimension at a time and waiting for the replacement Pod. The validated starting profile is requests `400m` CPU and `204Mi` memory with limits `4` CPU and `2048Mi` memory. The `2` CPU tier failed with a `2.0473`-core peak and `20.04%` CFS throttling; the `3` CPU tier failed the `70%` usage ceiling at `2.6668` cores (`88.9%`). Keep `4` CPU for conversion work, and raise memory to `4096Mi` when processing unusually large scans or high-resolution OCR workloads. After each resource change, repeat a fresh rollout, HTML and PDF conversions, log review, OOM checks, and a 60-second stability sample.

For higher throughput, submit work to the asynchronous endpoints and let the local worker queue process requests, or deploy multiple independent instances and distribute traffic between them. Multiple replicas sharing one ReadWriteOnce `/models` claim are unsupported.

The `1Gi` cache claim holds runtime caches; grow it through the StorageClass when cache requirements increase. If the StorageClass cannot expand in place, stop the StatefulSet, provision and attach a larger replacement claim, copy `/models`, and restart the workload. Object storage grows independently when `enable_s3_storage=true`; manage bucket retention and object lifecycle in the Sealos object storage quota and client workflow.

## Troubleshooting

### Pod Stays in ContainerCreating or Startup

**Symptom:** The Pod remains in `ContainerCreating`, restarts during startup, or does not pass the startup probe.

**Cause and fix:** A fresh node pulls the large CPU image from GHCR; the 2026-12-21 test took about `3.5` minutes for that pull. Then confirm that the `vn-models` PVC is `Bound` and inspect events and logs:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> logs <app-name>-0 -c <app-name> --tail=300
kubectl -n <namespace> get pvc,svc,endpoints | grep <app-name>
```

The default models are inside the image at `/opt/app-root/src/.cache/docling/models`; startup logs report the artifacts path and load those files. The startup probe allows up to `10` minutes (`5`-second period, `120` failures).

### HTTP 503 Immediately After a Rollout

**Symptom:** `/health`, `/ready`, `/version`, `/docs`, or `/ui/` briefly returns HTTP `503` immediately after the container reports Ready, then switches to `200`.

**Cause and fix:** Kubernetes Endpoints propagation can lag a newly Ready Pod by a short interval. Check that the Pod and Service endpoints are Ready, then retry after one or two seconds:

```bash
kubectl -n <namespace> get pod,svc,endpoints | grep <app-name>
curl -i "https://<app-host>.<Sealos domain>/ready"
```

A persistent `503` points to a missing endpoint, an unready Pod, or a Service selector mismatch.

### The Pod Is OOMKilled

**Symptom:** The restart count increases, `kubectl describe pod` reports `OOMKilled` or exit code `137`, and conversion requests fail during execution.

**Cause and fix:** An earlier `1024Mi` validation limit was killed while converting a complex PDF. Keep `2048Mi` for general use; large scans and high-resolution OCR can use `4096Mi`. Confirm the termination reason and current cgroup memory:

```bash
kubectl -n <namespace> describe pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

The 2026-12-21 `4` CPU profile recorded a `1700.49Mi` peak in the S3 branch and zero OOM kills at `2048Mi`.

### Uploads Return HTTP 413

**Symptom:** `POST /v1/convert/file` returns HTTP `413 Request Entity Too Large`.

**Cause and fix:** The Ingress sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`. Compress the file, split it with page ranges, or raise the Ingress annotation for larger documents.

### `/ui` Returns a Redirect or 404

**Symptom:** Opening `/ui` redirects or a saved link fails.

**Cause and fix:** Use `/ui/` with the trailing slash. The release returns HTTP `307` for bare `/ui` and HTTP `200` for `/ui/`. The template's App entry points directly to `/ui/`.

### Conversion Is Slow or CPU-Throttled

**Symptom:** HTML or PDF conversions take several seconds, latency rises under repeated requests, or cgroup metrics show throttling.

**Cause and fix:** Inspect live resource usage and counters:

```bash
kubectl -n <namespace> top pod <app-name>-0
kubectl -n <namespace> exec <app-name>-0 -c <app-name> -- sh -c \
  'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.current'
```

The `2` CPU tier peaked at `2.0473` cores (`102.4%`) with `20.04%` CFS throttling, and the `3` CPU tier peaked at `2.6668` cores (`88.9%`). The validated `4` CPU tier peaked at `2.4114` cores (`60.3%`) with `3.41%` throttling in the clean local run and `2.5391` cores (`63.5%`) with `2.55%` throttling in the S3 run. Raise CPU above `4` for concurrent batches or long PDFs, and keep memory at `2048Mi` or higher.

### S3 Artifact Downloads Fail

**Symptom:** Presigned requests return `422`, downloads return `403`, a signed URL expires, or the S3 branch fails to store output.

**Cause and fix:** Confirm the deployment used `enable_s3_storage=true`, the private `ObjectStorageBucket` exists, and both `object-storage-key` and `object-storage-key-<namespace>-<app>` are readable. The container requires the bucket, external endpoint, region, access key, and secret key together. Local deployments return HTTP `422` for `presigned_url`; use inline output or redeploy with object storage enabled. Download the signed `uri` before `url_expires_at`, which is one hour after creation in the tested release, and keep the full query string intact. Requesting the raw object without its signature returns HTTP `403 AccessDenied`.

### The Public Endpoint Is Open to Everyone

**Symptom:** Anyone who knows the hostname can use `/ui/` or call the conversion API.

**Cause and fix:** Docling Serve has no built-in authentication. Restrict access with an Ingress allowlist, add an authenticating reverse proxy, run the deployment on a trusted network, or delete the instance when conversion work finishes.

### Getting Help

- [Docling documentation](https://docling-project.github.io/docling/)
- [Docling Serve issues](https://github.com/docling-project/docling-serve/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Docling and Docling Serve are released under the [MIT License](https://github.com/docling-project/docling-serve/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
