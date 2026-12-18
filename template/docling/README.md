# Deploy and Host Docling on Sealos

Docling Serve is the HTTP service and web playground for Docling, an open-source document conversion toolkit from IBM Research. It turns PDFs, Office files, images, HTML, and structured text formats into clean Markdown, JSON, or HTML for retrieval, analysis, and downstream AI pipelines. This Sealos template runs Docling Serve 1.43.0 on the CPU image with a persistent model cache, optional Sealos object storage, and a public HTTPS endpoint.

![Docling website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/docling/website-screenshot.webp)

## About Hosting Docling

Docling Serve runs as one StatefulSet with the official `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731` image. The HTTP server listens on port `5001`, serves the interactive playground at `/ui`, publishes its OpenAPI page at `/docs`, and exposes synchronous and asynchronous conversion endpoints. The App card opens the playground directly.

The default deployment `enable_s3_storage=false` returns conversion results inline or as a generated archive. Setting `enable_s3_storage=true` creates a private Sealos `ObjectStorageBucket`, configures the official S3 artifact-storage backend, and lets clients request presigned download URLs. This keeps large conversion artifacts out of API responses while preserving short-lived result handling.

Document models are cached on a 1Gi volume mounted at `/models`. `DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` loads the layout, table-structure, and OCR models during startup, so the first boot downloads model weights from Hugging Face and later restarts reuse the volume. In the final Sealos validation, the Pod became Ready in about 15 seconds after its image was present, converted a small HTML document in `0.007` seconds, and converted a two-page PDF in `1.77` seconds at the `3` CPU limit.

Memory is the binding resource. The live Pod held about `1388Mi` after model load and peaked at `1473.6Mi` during conversion. A `1024Mi` limit was killed while converting a complex PDF, so the tested profile uses a `2048Mi` limit. Docling Serve has no authentication layer, so the public endpoint accepts conversion requests from anyone who knows the hostname.

## Common Use Cases

- **RAG Ingestion**: Convert contracts, manuals, papers, and reports into Markdown with reading order and table structure preserved.
- **Document Digitization**: Turn scanned PDFs and images into searchable text with OCR enabled by default.
- **Structured Extraction**: Produce JSON representations of documents for downstream parsing, classification, and metadata pipelines.
- **Batch Conversion**: Submit multiple HTTP or file sources and collect Markdown, HTML, or JSON results from one API.
- **Agent Tooling**: Give an AI agent a self-hosted conversion endpoint for user-uploaded documents.
- **Content Migration**: Normalize a mixed archive of Office files, HTML pages, and PDFs into one Markdown corpus.

## Dependencies for Hosting Docling

- A Sealos workspace with `3` CPU, `2Gi` memory, and `1Gi` of persistent storage for the validated profile.
- Outbound network access to Hugging Face on the first boot so the models can be downloaded into `/models`.
- Outbound network access to any URL submitted through `/v1/convert/source`, or a local file for `/v1/convert/file`.
- A browser for the `/ui` playground, or `curl` and an HTTP client for the API.
- No external database or cache is required. Object storage is optional through the `enable_s3_storage` deployment input.

### Deployment Dependencies

- [Docling official site](https://www.docling.ai/) - Product overview and hosted offering
- [Docling documentation](https://docling-project.github.io/docling/) - Formats, conversion options, and Python API
- [Docling Serve repository](https://github.com/docling-project/docling-serve) - Server source, configuration, and API usage
- [Docling Serve API usage](https://github.com/docling-project/docling-serve/blob/main/docs/usage.md) - Endpoint examples and request bodies
- [Docling Serve CPU image](https://github.com/docling-project/docling-serve/pkgs/container/docling-serve-cpu) - Container image used by this template
- [Docling models](https://huggingface.co/ds4sd/docling-models) - Layout and table-structure model weights

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/docling`)**: defines the Docling metadata, localized descriptions, official links, icon, screenshot, README links, generated `app_name` and `app_host`, and the optional `enable_s3_storage` boolean input.
- **Docling Serve StatefulSet (`${{ defaults.app_name }}`)**: one fixed replica with `revisionHistoryLimit: 1`, `serviceName` matching the workload, and Launchpad minimum and maximum replicas set to `1`. The Pod disables ServiceAccount token mounting and runs as UID/GID `1001:1001` with `fsGroup: 1001`, `fsGroupChangePolicy: OnRootMismatch`, `RuntimeDefault` seccomp, privilege escalation disabled, and all Linux capabilities dropped.
- **Docling Serve container (`${{ defaults.app_name }}`)**: runs `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731`, listens on named port `http` at `5001/tcp`, and serves `/ui`, `/docs`, `/health`, `/ready`, `/version`, and the conversion API.
- **Model volume (`vn-models`)**: a 1Gi ReadWriteOnce claim template annotated with `path: /models` and mounted at `/models`. It holds Hugging Face model weights under `/models/huggingface` and runtime cache files under `/models/cache`.
- **Optional private object storage**: when `enable_s3_storage=true`, the template creates one private `ObjectStorageBucket` named after the app and configures Docling Serve's managed S3 artifact backend. The container reads the tenant endpoint and credentials from `object-storage-key` and the generated bucket name from `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}`.
- **Default local-mode ConfigMap (`${{ defaults.app_name }}-storage-mode`)**: created when `enable_s3_storage=false`; the main container also receives `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=false` and returns results inline or as an archive.
- **Application Service (`${{ defaults.app_name }}`)**: a ClusterIP Service exposing `80/tcp` named `http` and forwarding to container port `5001/tcp`, with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: publishes `https://<app_host>.<Sealos domain>` with TLS and HTTP-to-HTTPS redirect, permits `32Mi` request bodies, uses 64k request and proxy buffers, applies 300-second proxy read and send timeouts, and caches common script, style, and image assets for 30 days.
- **Sealos App entry (`${{ defaults.app_name }}`)**: opens `https://<app-host>.<Sealos domain>/ui/` from Launchpad and Desktop.
- **Runtime inventory**: the template emits the Template CR, optional `ObjectStorageBucket` and local-mode ConfigMap, one StatefulSet, one Service, one Ingress, and one App entry. It creates no external database, cache, Job, sidecar, or additional public service.

**Configuration:**

- **Image and port**: `ghcr.io/docling-project/docling-serve-cpu:v1.43.0@sha256:1e16b2a58b0c54aece1b2fbed1f6fa6c9934d6b35222fd4678dd4f92aaecb731` with `imagePullPolicy: IfNotPresent`, named port `http`, and `UVICORN_PORT=5001`. The immutable digest guarantees every rollout resolves the validated release.
- **Public surfaces**: `/ui/` is the interactive playground, `/docs` is the OpenAPI page, `/health` and `/ready` are health endpoints, and `/version` reports Docling Serve `1.43.0` plus its Docling component versions.
- **Conversion endpoints**: `POST /v1/convert/file`, `POST /v1/convert/source`, and their `/async` variants accept multipart or JSON conversion requests. File uploads accept up to `32Mi` through the Ingress.
- **Result targets**: `enable_s3_storage=false` uses the local inline or archive result flow and rejects the `presigned_url` target. `enable_s3_storage=true` enables `DOCLING_SERVE_ARTIFACT_STORAGE_ENABLED=true`, backend `s3`, region `us-east-1`, the managed bucket, external endpoint, access key, and secret key. Completed artifacts receive short-lived signed download links and use the `converted/` key prefix.
- **Model cache and startup**: `HF_HOME=/models/huggingface`, `XDG_CACHE_HOME=/models/cache`, `/models` is a 1Gi ReadWriteOnce volume, and `DOCLING_SERVE_LOAD_MODELS_AT_BOOT=true` warms the default pipeline before serving traffic.
- **Logging and locale**: `TZ=Asia/Shanghai`; `PYTHONWARNINGS` filters the known NumPy empty-slice warnings emitted while converting sparse HTML and PDF pages so the service log stays clean.
- **Health probes**: startup and liveness call `GET /health`, while readiness calls `GET /ready`. Startup uses a 5-second period, 5-second timeout, and failure threshold `120` (10 minutes); readiness uses 10 seconds, 5 seconds, and threshold `3`; liveness uses 20 seconds, 5 seconds, and threshold `3`.
- **Security context**: the Pod requires a non-root UID/GID `1001:1001`, `fsGroup: 1001`, `RuntimeDefault` seccomp, no privilege escalation, no Linux capabilities, and no ServiceAccount token.
- **First-boot behavior**: create the model volume, download the required model weights, start Uvicorn on port `5001`, and expose the UI and API. Keep `/models` bound across restarts and upgrades so the models are not downloaded again.
- **Storage switching**: changing `enable_s3_storage` takes effect on a fresh deployment. Inline responses and short-lived archives are never migrated automatically into a newly enabled bucket.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Docling Serve | 300m | 3 | 204Mi | 2048Mi | 1Gi |

Live Sealos validation on 2026-12-17 cold-started the StatefulSet, verified `/health`, `/ready`, `/version`, a missing-route 404, HTML conversion, and two-page PDF conversion, then observed a 60-second stability window. The `500m` CPU tier recorded `51.3%` CFS throttling, the `1` CPU tier peaked at `1.096` cores with `19.46%` throttling, and the `2` CPU tier peaked at `1.578` cores (`78.9%` of the limit) with `9.32%` throttling; both exceeded the required 70% CPU usage ceiling. The final `3` CPU / `2048Mi` tier completed the same checks with a `1.065`-core peak (`35.5%` of the limit), `17/313` throttled CFS periods (`5.43%`), `1473.6Mi` peak memory, zero OOM kills, zero restarts, zero readiness flaps, and clean logs. Requests follow the Sealos ladder mapping as `300m` CPU and `204Mi` memory. A `1024Mi` memory limit is insufficient for complex PDFs, so the validated minimum keeps `2048Mi`.

A second 65-second low-load validation on 2026-12-19 deployed the digest-pinned `v1.43.0` image, verified the public health, UI, API documentation, HTML conversion, PDF conversion, and missing-route responses, and recorded a `1.347`-core CPU peak (`44.9%` of the `3` CPU limit), `17/236` throttled CFS periods (`7.2%`), `1568.2Mi` peak working memory, zero OOM kills, zero restarts, continuous readiness, and clean application logs.

## Why Deploy Docling on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for Docling Serve in one interface:

- **One-Click Deployment**: Create the StatefulSet, model volume, Service, Ingress, and App entry from a single template.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate for the playground and API.
- **Persistent Model Cache**: Keep downloaded models on a dedicated volume so restarts skip the download.
- **Resource Control**: Raise CPU for large PDFs and memory for OCR-heavy pages from the resource card without changing the template.
- **Operational Visibility**: Inspect Pods, logs, events, and memory usage from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go**: Start with a small CPU footprint and keep the memory headroom that document conversion requires.

## Deployment Guide

1. Open the [Docling template](https://sealos.io/products/app-store/docling) and click **Deploy Now**.
2. Confirm the generated application name and host, keep the 1Gi model volume, and enable `enable_s3_storage` only when presigned artifact downloads are required.
3. A typical deployment completes in 2-3 minutes. First image pulls and model downloads can take longer; inspect Canvas for the StatefulSet, Pod, PVC, Service, Ingress, App entry, and optional bucket.
4. Wait for the Docling Serve Pod to report `1/1 Running`, the `vn-models` PVC to report `Bound`, and restarts to remain at zero.
5. Open the container logs and confirm application startup completes and Uvicorn listens on port `5001` without repeated traceback or warning lines.
6. Open the App card or `https://<app-host>.<Sealos domain>/ui/`, upload a small HTML or PDF file, choose Markdown, and confirm the converted text appears.
7. Call `GET /health`, `GET /ready`, and `GET /version` on the same host and confirm HTTP 200 and version `1.43.0`.
8. When object storage is enabled, submit `target_type=presigned_url`, download the returned artifact before `url_expires_at`, and confirm that the same object without its signature returns HTTP 403.
9. Delete temporary test files and unused deployments after validation.

## Using the Web Playground

Open `https://<your-app-host>/ui` and use the upload panel. The playground sends files to `/v1/convert/file`, shows the conversion progress, and renders the Markdown, JSON, or HTML result. OCR is enabled by default, so a scanned PDF produces text without extra configuration. The OpenAPI page at `/docs` lists every option, including page ranges, table mode, and OCR presets.

## Using the Conversion API

The base URL is `https://<your-app-host>`. Convert a public document by URL:

```bash
BASE=https://<your-app-host>

curl -sS -X POST "$BASE/v1/convert/source" \
  -H 'Content-Type: application/json' \
  -d '{
    "http_sources": [
      {"url": "https://arxiv.org/pdf/2206.01062"}
    ],
    "options": {"to_formats": ["md"]}
  }' > result.json
```

The response contains a `document.md_content` field with the converted Markdown, plus timing and confidence metadata. Convert an uploaded file with the multipart endpoint:

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" > manual.json
```

The live Sealos check returned `document.md_content` for both uploaded HTML and a two-page PDF, and confirmed that an unknown route returns HTTP 404. For long jobs, use the asynchronous endpoints `/v1/convert/source/async` and `/v1/convert/file/async`, then poll `/v1/status/poll/{task_id}` and fetch `/v1/result/{task_id}`. The Ingress allows 300-second read and send timeouts, which cover most synchronous conversions at the tested resource tier.

With `enable_s3_storage=true`, request the `presigned_url` target:

```bash
curl -sS -X POST "$BASE/v1/convert/file" \
  -F "files=@./manual.pdf" \
  -F "to_formats=md" \
  -F "target_type=presigned_url" > presigned.json
```

The response contains `documents[].artifacts[].uri` with a short-lived signed URL and `url_expires_at`. In the S3 validation, the downloaded object and the same document's inline output had the same SHA-256 digest, while an unsigned request to the raw bucket object returned HTTP 403 `AccessDenied`. The default `enable_s3_storage=false` mode returns the result inline or as an archive and rejects `presigned_url`; use the local target for small documents or redeploy with object storage enabled.

## Storage and Persistence

Docling writes its Hugging Face cache to `/models/huggingface` and its runtime cache to `/models/cache`. The StatefulSet maps a `volumeClaimTemplates` entry named `vn-models` to `/models`, with a 1Gi request. Keep the volume bound for the lifetime of the deployment; a fresh volume triggers the full model download again.

The volume holds model weights and cache files. With the default local-result mode, converted documents are returned in the HTTP response or a short-lived archive and remain ephemeral. With `enable_s3_storage=true`, selected conversion results are written to the private Sealos `ObjectStorageBucket` under `converted/` and delivered through presigned URLs. The bucket uses the Sealos `ObjectStorageBucket` resource and its object-storage quota. Keep the `vn-models` claim across restarts; deleting it forces the model download again. When growing the model cache, expand the claim with a storage class that supports expansion, or stop the StatefulSet, provision a larger replacement claim, copy `/models`, and start the workload again.

## Scaling

This template runs one replica because Docling Serve loads models into process memory and writes a shared cache. The template fixes Launchpad minimum and maximum replicas to `1` and binds `serviceName`, Service, and Ingress to that workload. Scale vertically by raising the CPU limit for large or image-heavy PDFs and the memory limit for OCR-heavy pages. The tested profile is `3` CPU and `2048Mi` memory with `300m / 204Mi` requests; increase one Sealos ladder step at a time and repeat a fresh rollout, HTML and PDF conversion, log review, OOM checks, and a 60-second stability window.

For higher throughput, deploy multiple independent instances and distribute work at the client, or queue jobs through the asynchronous endpoints. Horizontal replicas that share one ReadWriteOnce volume are not supported. The model claim starts at `1Gi`; grow it for larger model sets, and manage result retention through the optional bucket or the client because the default local results are short-lived. Before an image upgrade, wait for or cancel active jobs and keep the `/models` volume. For object-storage rollback, keep the bucket Secret and its stored objects until clients no longer need the signed-link targets.

## Troubleshooting

### The Pod stays in startup

Inspect the Pod events, PVC state, image pull progress, and logs:

```bash
kubectl get pod,pvc,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-pod> -c <app-name> --tail=300
```

The first boot pulls layout, table-structure, and OCR weights into `/models`; on a slow link this can take several minutes. The startup probe allows up to 10 minutes (120 failures over a 5-second period) before the first restart. Confirm that `vn-models` is `Bound` and that the Pod can reach Hugging Face.

### The Pod is OOMKilled

A `1024Mi` limit was killed while converting a complex PDF. Keep the `2048Mi` limit for general use, and raise it to `4096Mi` for very large scans or high-resolution OCR. Confirm the kill reason in the Pod events.

### Uploads return HTTP 413

The Ingress caps request bodies at 32Mi. Compress the PDF, split it by page range, or raise the `nginx.ingress.kubernetes.io/proxy-body-size` annotation for your deployment.

### `/ui` returns a redirect or 404

Use the trailing slash: `/ui/`. The App card already points to the correct path. The bare `/ui` path returns a redirect on this release.

### Conversion is slow

Inspect live CPU and memory usage, restart reasons, and cgroup counters:

```bash
kubectl top pod -n <namespace> <app-pod>
kubectl describe pod -n <namespace> <app-pod>
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/cpu.stat
kubectl exec -n <namespace> <app-pod> -c <app-name> -- cat /sys/fs/cgroup/memory.events
```

The tested `3` CPU limit completed a two-page PDF in `1.77` seconds with a `1.065`-core peak and `5.43%` CFS throttling. The `2` CPU tier exceeded the 70% usage ceiling, and the `1` CPU and `500m` tiers had higher throttling. Raise the CPU limit to `4` or higher for concurrent batches or multi-hundred-page PDFs, and keep memory at `2048Mi` or above. A warm server avoids repeated model loading; the first request after a restart is always slower.

### S3 artifact downloads fail

Confirm that `enable_s3_storage=true` at deployment time, the private `ObjectStorageBucket` exists, and both `object-storage-key` and `object-storage-key-${{ SEALOS_SERVICE_ACCOUNT }}-${{ defaults.app_name }}` are readable. The service requires the bucket, external endpoint, region, access key, and secret key together. A request to `presigned_url` while storage is disabled returns HTTP 422; use inline or archive output, or redeploy with object storage enabled. Download the signed `uri` before `url_expires_at`, keep its query string intact, and expect HTTP 403 when requesting the raw object without a signature.

### The public endpoint is reachable by anyone

Docling Serve has no built-in authentication. Keep the deployment on a trusted network, add an authenticating reverse proxy, restrict the Ingress with an allowlist, or delete the instance when the conversion work is complete.

### Getting Help

- [Docling documentation](https://docling-project.github.io/docling/)
- [Docling Serve issues](https://github.com/docling-project/docling-serve/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Docling and Docling Serve are released under the [MIT License](https://github.com/docling-project/docling-serve/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
