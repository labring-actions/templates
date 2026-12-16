# Deploy and Host RustXNG on Sealos

RustXNG is a self-hosted metasearch and web extraction service written in Rust. It merges results from multiple independent search providers, offers a browser search interface and structured HTTP API, and can fetch public pages as Markdown with metadata, links, and extracted records. This Sealos template runs one stateless RustXNG 0.41.0 replica behind a public HTTPS endpoint, with its runtime settings supplied through a ConfigMap.

![RustXNG website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustxng/website-screenshot.webp)

## About Hosting RustXNG

The template creates one Deployment, one ConfigMap, one ClusterIP Service, one TLS Ingress, and one Sealos App entry. RustXNG listens on port `29483` and serves the browser interface at `/`, JSON, CSV, RSS, and HTML search results, page extraction routes, and operational health endpoints. The service has no database, local index, persistent volume, sidecar, or init container.

The embedded `standard` profile starts with 35 keyless search sources. The template enables a per-client limiter of 30 requests per 60 seconds and caps pagination at page `20`. A live Sealos deployment returned MDN and other public web results through the UI and JSON API, extracted a public page with `/scrape`, and reported all 35 configured engines in `/readyz`.

Access is anonymous. The public Ingress exposes the service directly, so protect the hostname with an authenticating proxy or network allowlist when only a private group should use it. RustXNG still needs outbound HTTPS access to the enabled search providers and to any public pages requested through its extraction routes.

## Common Use Cases

- **Private web search**: Give a small team a self-hosted search entry point that combines results from many public providers behind one HTTPS address.
- **Research and reference discovery**: Search technical documentation, compare sources, and fetch selected public pages as structure-preserving Markdown.
- **Agent and workflow integration**: Call the JSON search and scrape APIs from automation, scripts, or internal tools without deploying a separate search stack.
- **Public-page content extraction**: Convert a known public article or documentation page into Markdown, metadata, links, and structured records.
- **Isolated utility deployment**: Run a lightweight search gateway in its own Sealos workspace while keeping configuration versioned in a Kubernetes ConfigMap.

## Dependencies for RustXNG Hosting

- A Sealos workspace able to schedule one `500m` CPU and `128Mi` memory limit.
- Outbound HTTPS access from the Pod to the enabled search providers and to public target pages requested through content extraction.
- A public HTTPS hostname for browser and API clients. Sealos generates the Ingress hostname and certificate.
- A modern browser for the web interface, or any HTTP client that can call `/search`, `/scrape`, `/readyz`, and `/stats`.
- A RustXNG-compatible client when using the search profiles and response formats documented upstream.
- The template includes the application server and configuration. It creates no database, Redis cache, message broker, object-storage bucket, queue, or persistent volume.

### Deployment Dependencies

- [RustXNG GitHub repository](https://github.com/sahenjp/RustXNG) - Application source, releases, issues, and product documentation.
- [RustXNG README](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/README.md) - Quick start, HTTP API, search profiles, configuration, and operating guidance.
- [RustXNG Dockerfile](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/Dockerfile) - Official container build and runtime baseline.
- [RustXNG content API reference](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/CONTENT-API.md) - Scrape, crawl, map, extract, and output contract details.
- [RustXNG provider documentation](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/PROVIDERS.md) - Supported provider sets and source-specific conditions.
- [RustXNG issues](https://github.com/sahenjp/RustXNG/issues) - Upstream defect reports and support.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/rustxng`)**: Defines the title, official repository and website URL, English and localized descriptions, README references, icon, screenshot, generated `app_name`, and generated `app_host`.
- **RustXNG Deployment (`${{ defaults.app_name }}`)**: Runs one replica with `revisionHistoryLimit: 1` and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting, applies `RuntimeDefault` seccomp, runs as UID/GID `10001`, prevents privilege escalation, and drops all Linux capabilities.
- **RustXNG container (`${{ defaults.app_name }}`)**: Runs the pinned RustXNG 0.41.0 image, listens on named port `http` at `29483/tcp`, serves the browser interface and HTTP API, and reads its operational settings from `/app/settings.toml`.
- **Configuration ConfigMap (`${{ defaults.app_name }}`)**: Supplies the mounted `settings.toml` file through the data key `vn-appvn-settingsvn-toml`. It enables the request limiter, sets the limiter window to `60` seconds and the per-client maximum to `30`, and sets the search pagination ceiling to page `20`.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as `http` and forwards traffic to container port `29483/tcp`.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes the generated hostname with managed TLS, HTTP-to-HTTPS redirect, 32Mi request bodies, 64k request and proxy buffers, 300-second proxy read and send timeouts, and 30-day caching for common script, style, and image assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Opens the generated HTTPS root URL from Launchpad and Sealos Desktop.
- **Runtime inventory**: The rendered template contains one Deployment, one ConfigMap, one Service, one Ingress, and one App entry. It contains no StatefulSet, PVC, init container, Job, CronJob, sidecar, database, Redis, bucket, or MCP HTTP service.

**Configuration:**

- **Image and port**: `ghcr.io/sahenjp/rustxng@sha256:f1782a8392e969b09192123084e89cec9e10603b3173564b169ce53b49986f6c`, version `0.41.0`, with `imagePullPolicy: IfNotPresent`. The server listens on `29483/tcp`.
- **Search profile**: The image starts with the embedded `standard` profile, which contains 35 keyless provider entries. `/readyz` reported `"ready":true` and `"engines":35` in live validation.
- **Rate limiting**: `/app/settings.toml` sets `limiter = true`, `limiter_window = 60`, and `limiter_max = 30`. The public service therefore allows 30 requests per minute per client identity as interpreted by the upstream limiter.
- **Search pagination**: `/app/settings.toml` sets `max_page = 20`, which caps the accepted result page number.
- **HTTP MCP**: The upstream HTTP MCP transport is disabled because `mcp.http` is absent and defaults to false. The browser interface and `/search`, `/scrape`, `/crawl`, `/map`, `/extract`, `/healthz`, `/readyz`, `/stats`, and `/metrics` routes remain available.
- **Persistence**: RustXNG is stateless in this template. There is no PVC and no local search index; the only mounted file is the read-only ConfigMap at `/app/settings.toml`.
- **Health probes**: Startup and liveness call `GET /healthz`. Readiness calls `GET /readyz`. Startup runs every 5 seconds with a 3-second timeout and failure threshold `24`; readiness runs every 10 seconds with threshold `3`; liveness runs every 20 seconds with threshold `3`.
- **Runtime identity and security**: The Pod runs as non-root UID/GID `10001`, uses `RuntimeDefault` seccomp, disables privilege escalation, drops all capabilities, and does not mount a ServiceAccount token.
- **Timezone and storage behavior**: `TZ=Asia/Shanghai`. No application state is written to the container filesystem or to a persistent claim.
- **First-start behavior**: The Deployment mounts the generated ConfigMap, starts RustXNG on port `29483`, and becomes search-ready after its configured providers initialize. No administrator account, password, database migration, or setup wizard is required.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| RustXNG application | 50m | 500m | 12Mi | 128Mi | None |

Live Sealos validation on 2026-12-17 exercised the browser search UI, JSON search, `/scrape`, `/stats`, `/healthz`, and `/readyz` with the final profile. A 64-second sample recorded a `0.0380`-core CPU peak, `4.3-6.2MiB` cgroup memory, `1/173` throttled CFS periods (`0.58%`), zero OOM kills, zero restarts, and continuous readiness. The Pod log stayed free of errors while several optional upstream providers occasionally timed out.

## Why Deploy RustXNG on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, HTTPS, operations, and workspace layer for a self-hosted RustXNG instance:

- **One-click deployment**: Create the Deployment, runtime ConfigMap, Service, TLS Ingress, and App entry from one template.
- **Managed public HTTPS**: Publish a browser interface and API through a generated certificate and hostname.
- **Kubernetes operations**: Inspect Pod state, logs, events, resource use, and rollout status from Canvas.
- **Pay-as-you-go resources**: Start with the tested `500m` CPU and `128Mi` memory limits and raise them when concurrency grows.
- **Configuration as a Kubernetes object**: Review and version request limits, pagination, and future runtime settings in the generated ConfigMap.
- **Canvas and AI dialog**: Follow deployment health and receive operational guidance in the same Sealos workspace.

## Deployment Guide

1. Open the [RustXNG template](https://sealos.io/products/app-store/rustxng) and click **Deploy Now**.
2. Keep the generated application name and public host, then submit the deployment. The template supplies the tested ConfigMap settings automatically.
3. A typical deployment completes in 2-3 minutes. First image pulls can take longer; open Canvas to follow the Deployment, ConfigMap, Service, Ingress, and App entry.
4. Wait for the RustXNG Pod to report `1/1 Running` with zero restarts.
5. Open the App card or the generated HTTPS URL and run a search such as `Rust language official documentation`. Confirm that the interface displays ranked results and provider status.
6. Check readiness with `curl --fail https://<app-host>.<Sealos domain>/readyz`. The response should report `ready: true` and `engines: 35`.
7. Call a JSON search and a scrape request to confirm the API path, then inspect `/stats` and the Pod log.
8. Remove test requests or client allowlists, and delete unused deployments after validation. The template has no persistent volume to clean up.

## Anonymous Access

The access entry is `https://<app-host>.<Sealos domain>/`. RustXNG ships without accounts, roles, passwords, or a first-user setup flow. Any visitor who can reach the public hostname can use the browser interface and API.

The template enables the upstream limiter with a `60`-second window and a limit of `30` requests per client. Exceeding that window returns HTTP `429` until the limiter window resets. Keep the public hostname behind an authenticating proxy or allowlist when access should be private, and coordinate API clients so they respect the configured request budget.

There is no password recovery path because the template creates no user account. To change access policy, place an identity-aware proxy in front of the existing Ingress or deploy a customized template with stricter network and limiter settings.

## Using RustXNG

The browser interface at `/` provides a search field, provider selection, query options, formatted results, and runtime information. The live validation search displayed real public results from MDN and other sources, while individual providers occasionally reported timeouts.

The same search backend is available through `/search`:

```bash
curl --fail --get 'https://<app-host>.<Sealos domain>/search' \
  --data-urlencode 'q=Rust language official documentation' \
  --data 'format=json' \
  --data 'max_results=5'
```

The `format` parameter accepts JSON, CSV, RSS, and HTML. Supported search options include `language`, `engines`, `include_domains`, `exclude_domains`, `time_range`, `include_raw_content=1`, and `accept_language`. Provider support determines which filters change results.

`/scrape` accepts a public URL and returns structure-preserving Markdown, page metadata, links, and extracted records:

```bash
curl --fail --get 'https://<app-host>.<Sealos domain>/scrape' \
  --data-urlencode 'url=https://doc.rust-lang.org/book/'
```

The upstream service also exposes `/crawl`, `/map`, and `/extract` for bounded discovery and structured extraction. These routes enforce public-address checks and respect `robots.txt`; they are intended for public web content and reject destinations that resolve to private or loopback addresses.

Operational endpoints are available without authentication:

- `GET /healthz` confirms that the process is answering.
- `GET /readyz` reports configured engines and whether search can serve requests.
- `GET /stats` reports runtime statistics.
- `GET /metrics` exposes runtime metrics for monitoring clients.

RustXNG can also provide read-only MCP tools over stdio. The HTTP MCP transport is disabled in this Sealos template, so clients use the browser interface and HTTP API shown above. To expose MCP over HTTP, create a customized deployment with `mcp.http = true`, a strong `mcp.auth_token`, and reviewed host restrictions.

## Data and Stateless Operation

This template has no persistent writable directory. Search requests, page fetches, provider status, and metrics are handled in memory or recomputed on demand. Replacing the Pod preserves the generated hostname, ConfigMap settings, and public routes, while in-memory statistics and caches start fresh.

No local index is configured. The `standard` profile sends queries to the enabled external providers, while `/scrape`, `/crawl`, `/map`, and `/extract` fetch only destinations allowed by the upstream public-address and robots checks. Runtime configuration lives in the Kubernetes ConfigMap and is reproduced automatically when the deployment is recreated.

Backups of application data are unnecessary. Export the generated ConfigMap or store its settings in Git when the deployment should be reproducible, and retain any external provider credentials in a separate secret-management system if a custom deployment adds billed providers.

## Scaling

This template fixes the Deployment to one replica through both `spec.replicas` and the Launchpad minimum and maximum replica annotations. The request limiter and in-memory runtime statistics are process-local, and the template intentionally presents one consistently configured search entry point.

Use vertical scaling through the Deployment resource card. Increase CPU or memory one Sealos ladder step at a time, perform a fresh rollout, repeat a browser search, JSON search, scrape request, `/readyz` check, and 60-second stability sample, then inspect CPU throttling, peak memory, OOM state, restarts, and logs. The validated profile uses requests of `50m` CPU and `12Mi` memory and limits of `500m` CPU and `128Mi` memory. Raise the limits first when concurrent searches, larger scrape responses, or provider fan-out increase load.

Horizontal scaling requires a custom deployment design because each replica has its own in-process limiter, statistics, and provider state. The current template keeps one replica and does not provision shared rate limiting or a shared cache. Deploy separate instances when different teams or workloads need independent limits.

Storage does not grow with this template because no PVC is provisioned and no local index is enabled. For local-index workloads, create a separate customized deployment with an explicit persistent volume and retrieval workflow.

## Troubleshooting

### The page works, but some providers show timeouts

The `standard` profile queries 35 external providers, and an individual provider can time out while other sources still return valid results. `/readyz` reported `ready: true` with all 35 sources configured during validation, even when providers such as `mwmbl`, `wiby`, `wikidata`, and `wikipedia` produced isolated timeouts.

Retry the query, select additional providers, and inspect:

```bash
kubectl logs -n <namespace> <rustxng-pod> --tail=300
kubectl get pod -n <namespace> <rustxng-pod>
```

Confirm cluster DNS and outbound HTTPS access to the affected provider domains. A provider-side timeout does not require a Pod restart while `/healthz` and `/readyz` remain successful.

### Search returns HTTP 429

The template limits each client to `30` requests in a `60`-second window. Batch workers and multiple browser tabs can consume the same budget quickly. Wait for the limiter window to reset, retry with backoff, and aggregate or cache repeated queries in the calling application.

For a deliberate workload change, edit the generated ConfigMap, adjust `limiter_max` and `limiter_window`, and restart the Deployment so the new `/app/settings.toml` is loaded. Re-run the normal search and stability checks before lowering the protection.

### The Pod is slow, throttled, or OOMKilled

Inspect the container state, CPU throttling, memory, events, and log:

```bash
kubectl describe pod -n <namespace> <rustxng-pod>
kubectl top pod -n <namespace> <rustxng-pod>
kubectl logs -n <namespace> <rustxng-pod> --tail=300
```

Raise the memory or CPU limit one Sealos ladder step, perform a new rollout, and repeat browser search, JSON search, scrape, and a 60-second stability sample. The shipped `500m` CPU and `128Mi` memory limits passed low-load validation with zero OOM kills and restarts. Keep the requests and limits aligned with observed concurrency and response size.

### ConfigMap changes have no effect

RustXNG reads `/app/settings.toml` when the process starts. After editing the ConfigMap, trigger a new Deployment rollout and confirm that the replacement Pod is Ready. Then verify the active behavior with `/readyz`, `/stats`, and a controlled search or scrape request. A ConfigMap update by itself does not modify a file already loaded by the running process.

### Scrape or URL requests are rejected

RustXNG permits public web destinations and follows redirects with the same destination checks. It respects `robots.txt`, rejects loopback and private network addresses, and can fail when a public page blocks automated retrieval. Test the target URL from an external browser, confirm the provider or site allows automated access, and check Pod logs for the upstream error category.

For more detail, see the [RustXNG content API reference](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/CONTENT-API.md), [provider documentation](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/PROVIDERS.md), and [RustXNG issues](https://github.com/sahenjp/RustXNG/issues).

## License

RustXNG is licensed under [AGPL-3.0-or-later](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/LICENSE). The project builds on SearXNG's design and engine behavior and preserves upstream attribution in its notice and license files. A software license does not grant permission to collect, redistribute, or reuse data from external search providers. Review each provider's terms before enabling sources beyond the shipped template profile.
