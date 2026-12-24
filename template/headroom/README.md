# Deploy and Host Headroom on Sealos

Headroom is a context-compression proxy for OpenAI-compatible and Anthropic LLM traffic. This Sealos template runs Headroom `0.45.0` with a public savings dashboard, a token-protected API gateway, Prometheus metrics, and a persistent 1Gi workspace.

![Headroom website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/headroom/website-screenshot.webp)

## About Hosting Headroom

Headroom compresses tool outputs, logs, JSON, code, RAG results, and conversation history before an LLM request reaches the provider. The proxy reduces input tokens, preserves structured content, and records token savings for the current process and the durable lifetime counter.

This template runs one StatefulSet with two containers. The Headroom container listens on port `8787` and owns the compression pipeline, API proxy, workspace, and savings tracker. The `nginx-unprivileged` sidecar listens on port `8080`, publishes the dashboard and stats pages, and injects the proxy token for browser requests. A single Service exposes both containers, and the Ingress publishes the dashboard on the generated HTTPS hostname.

The required `proxy_token` protects `/v1` API requests from non-loopback callers. Dashboard pages and the Prometheus metrics endpoint are reachable at the generated hostname. Provider credentials remain in each client request and pass through to the selected upstream. The 1Gi workspace at `/home/nonroot/.headroom` keeps configuration, caches, logs, and durable savings totals across Pod replacements.

## Common Use Cases

- **Coding-agent token control**: Route Codex, Claude Code, Cursor, or OpenAI SDK traffic through one compression gateway.
- **Operations log reduction**: Compress large JSON, log, trace, and tool-output payloads before sending them to an LLM.
- **Shared team proxy**: Give multiple API clients one HTTPS endpoint with a single proxy token.
- **Cost and usage visibility**: Review live savings, durable lifetime totals, and Prometheus metrics from the dashboard.
- **Private AI infrastructure**: Keep compression inside a Sealos workspace while provider requests use each caller's own credentials.

## Dependencies for Headroom Hosting

- A Sealos workspace with one 1Gi ReadWriteOnce volume for the Headroom workspace.
- Network access to `ghcr.io` for the Headroom and Nginx images.
- Outbound HTTPS access to each LLM provider used through `/v1/chat/completions`, `/v1/responses`, or `/v1/messages`.
- A modern browser for the dashboard and a client that can send custom HTTP headers.
- A provider API key in the client request for provider passthrough. The local `/v1/compress` endpoint needs only the proxy token.

### Deployment Dependencies

- [Headroom website](https://www.headroomlabs.ai/) - Product overview and hosted offering
- [Headroom proxy documentation](https://docs.headroomlabs.ai/docs/proxy) - Proxy startup, API endpoints, token behavior, and compression modes
- [Headroom security model](https://docs.headroomlabs.ai/docs/security-model) - Local data handling, telemetry, and network behavior
- [Headroom Docker guide](https://docs.headroomlabs.ai/docs/docker-install) - Container runtime details
- [Headroom GitHub repository](https://github.com/headroomlabs-ai/headroom) - Source code, issues, and examples
- [Headroom v0.45.0 release](https://github.com/headroomlabs-ai/headroom/releases/tag/v0.45.0) - Release notes for the deployed image
- [Headroom troubleshooting](https://docs.headroomlabs.ai/docs/troubleshooting) - Startup, connection, latency, and savings diagnostics
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Headroom StatefulSet**: One replica runs the Headroom proxy and the Nginx dashboard sidecar in the same Pod and network namespace.
- **Headroom container**: Runs `ghcr.io/headroomlabs-ai/headroom:0.45.0-nonroot` as UID/GID `1000`, listens on `8787`, and serves `/health`, `/readyz`, `/v1`, `/stats`, and `/metrics`.
- **Dashboard sidecar**: Runs `nginxinc/nginx-unprivileged:1.30.3-alpine-slim` as UID/GID `101`, listens on `8080`, serves `/dashboard` and `/stats`, and adds the proxy token header for browser requests.
- **ConfigMap**: `${{ defaults.app_name }}` stores the Nginx configuration under a vn-named key. The Pod mounts the file at `/etc/nginx/conf.d/default.conf`.
- **Service**: `${{ defaults.app_name }}` exposes port `80` to the Headroom API and port `8080` to the dashboard sidecar.
- **Ingress**: The generated HTTPS host routes `/` to the dashboard sidecar, `/dashboard`, `/stats`, and `/metrics` to port `8080`, and `/health`, `/readyz`, and `/v1` to port `80`.
- **Persistent volume**: `vn-homevn-nonrootvn-headroom` is a 1Gi ReadWriteOnce volume mounted at `/home/nonroot/.headroom`.
- **App entry**: The Sealos dashboard link opens the generated public HTTPS address.
- **Health probes**: Headroom probes `/health` on port `8787` for startup, readiness, and liveness. The sidecar uses a TCP readiness probe on port `8080`.
- **Runtime security**: Both containers run as non-root with `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.

**Configuration:**

- **Headroom image**: `ghcr.io/headroomlabs-ai/headroom:0.45.0-nonroot`
- **Sidecar image**: `nginxinc/nginx-unprivileged:1.30.3-alpine-slim`
- **Headroom port**: `8787`, named `http`; Service port `80`
- **Dashboard port**: `8080`, named `dashboard`; Service port `8080`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Proxy token**: Required input `proxy_token`; send it as `Authorization: Bearer <token>` or `X-Headroom-Proxy-Token: <token>`.
- **Workspace**: `/home/nonroot/.headroom`, with configuration under `/home/nonroot/.headroom/config`
- **Local telemetry**: `HEADROOM_TELEMETRY=on` enables in-process dashboard, stats, and metrics counters.
- **Anonymous beacon**: `HEADROOM_BEACON=off` disables outbound usage summaries.
- **Compression engine**: `HEADROOM_DISABLE_KOMPRESS=1` uses structural SmartCrusher compression and keeps the deployment CPU and memory profile predictable.
- **Remote compression**: `HEADROOM_COMPRESS_ALLOW_REMOTE=1` exposes `/v1/compress` through the token-protected gateway.
- **Savings profile**: `HEADROOM_SAVINGS_PROFILE=balanced`
- **Provider access**: `/v1/chat/completions`, `/v1/responses`, and `/v1/messages` forward the caller's provider credentials to the configured upstream.
- **Dashboard routes**: `/dashboard`, `/stats`, `/stats-lifetime`, `/metrics`, and the root redirect
- **Ingress limits**: 32m request body, 300-second proxy send and read timeouts
- **Persistence**: The workspace volume survives Pod replacement and template upgrades.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Headroom proxy | 100m | 1 | 102Mi | 1024Mi | Shared 1Gi |
| Dashboard sidecar | 50m | 200m | 12Mi | 128Mi | None |
| Persistent volume | - | - | - | - | 1Gi |

The final test deployment reached `2/2 Ready` with zero restarts. A structured JSON request compressed from `2884` to `2060` tokens, saving `824` tokens with a compression ratio of `0.7142857`; the `FATAL` marker remained in the output. The dashboard recorded `824` saved tokens, about `28.6%` of input. During idle operation, the Headroom container used about `350-372Mi` of memory and `5m` of CPU; the sidecar used about `25-34Mi` and `1m`.

## Why Deploy Headroom on Sealos?

- **One-click compression gateway**: Deploy the proxy, dashboard, HTTPS route, token gate, and persistent workspace together.
- **Private context handling**: Compression runs inside the workspace, and the template disables the anonymous beacon.
- **Provider flexibility**: Use OpenAI-compatible, Anthropic, OpenRouter, or self-hosted upstreams with credentials supplied by each client.
- **Durable savings history**: Keep lifetime totals and workspace state across Pod replacements.
- **Operational visibility**: Inspect health, logs, CPU, memory, storage, and Prometheus metrics from Sealos Canvas.
- **Resource control**: Start from the tested profile and raise CPU, memory, or storage as traffic grows.
- **Pay-as-you-go capacity**: Match the deployment to the number of clients and the size of the payloads.

## Deployment Guide

1. Open the [Headroom template](https://sealos.io/products/app-store/headroom) and click **Deploy Now**.
2. Enter a long random value for `proxy_token`. Use letters, digits, dots, underscores, or hyphens.
3. Keep the generated application name and hostname, review the 1Gi workspace volume, and start the deployment.
4. Wait 2-3 minutes for the StatefulSet, PVC, Service, Ingress, and TLS certificate to become ready.
5. Open the generated URL. The root path redirects to `/dashboard`; `/stats`, `/stats-lifetime`, `/metrics`, and `/health` are available on the same hostname.
6. Point an OpenAI-compatible client at `https://<generated-host>/v1`, keep the provider key in `Authorization`, and send the proxy token in `X-Headroom-Proxy-Token`.
7. Point an Anthropic client at `https://<generated-host>`, keep the provider key in `x-api-key`, and send the proxy token in `X-Headroom-Proxy-Token`.
8. For local compression without a provider call, send `POST /v1/compress` with a `model` and `messages` payload and the proxy token.

### Login and Access

The dashboard uses the generated HTTPS hostname and opens at `/dashboard`. The dashboard and stats pages are public on that hostname; add an external access layer when deployment metadata is sensitive.

Every `/v1` API request from outside the Pod requires the deployment token. The local compression endpoint accepts either `Authorization: Bearer <proxy_token>` or `X-Headroom-Proxy-Token: <proxy_token>`. Provider passthrough requests use the provider credential in the standard provider header and the proxy token in `X-Headroom-Proxy-Token`, so the two credentials stay separate.

To rotate the token, update `HEADROOM_PROXY_TOKEN` in the StatefulSet and the matching header value in the `${{ defaults.app_name }}` ConfigMap, then restart the StatefulSet. Update every client with the new value.

## Using Headroom

The dashboard shows current request totals, cached requests, token savings, lifetime savings, and recent provider activity. `/stats` returns JSON for automation, `/stats-lifetime` returns the durable counter, and `/metrics` returns Prometheus text for scraping.

Compress a tool result without contacting a provider:

```bash
curl https://<generated-host>/v1/compress \
  -H "Authorization: Bearer <proxy-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4o",
    "messages": [
      {
        "role": "tool",
        "content": "{\"status\":\"ok\",\"message\":\"repeated log line\"}"
      }
    ]
  }'
```

The response includes `tokens_before`, `tokens_after`, `tokens_saved`, `compression_ratio`, and `transforms_applied`. The `model` field selects the tokenizer and context limit, so use the real model name that the client will call.

Forward an OpenAI request with the provider key and proxy token:

```bash
curl https://<generated-host>/v1/chat/completions \
  -H "Authorization: Bearer <provider-key>" \
  -H "X-Headroom-Proxy-Token: <proxy-token>" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Summarize this log."}]}'
```

Provider traffic needs outbound HTTPS access from the Pod. The proxy forwards the provider credential and records compression results in the dashboard and metrics.

## Scaling

The template runs one StatefulSet replica because the workspace uses a ReadWriteOnce volume and the compression pipeline keeps in-process state. Vertical scaling is the supported path: raise the Headroom container CPU limit when compression latency or concurrent requests produce sustained throttling, and raise its memory limit when large payloads, logs, or caches approach `1024Mi`.

The sidecar stays within the tested `200m` CPU and `128Mi` memory profile. Increase its limits only when dashboard traffic or large response pages require more headroom. Expand the 1Gi workspace volume from the Sealos resource card as logs, caches, and savings history grow.

Running multiple application replicas requires shared workspace storage and a shared compression or session store. The current template provides the tested single-replica model with one Service and one public hostname.

## Troubleshooting

### API requests return 401

Confirm the request includes `Authorization: Bearer <proxy_token>` or `X-Headroom-Proxy-Token: <proxy_token>`. When the client also sends a provider key in `Authorization`, use `X-Headroom-Proxy-Token` for the proxy token. Verify the token in the StatefulSet and the Nginx ConfigMap match after a rotation.

### Dashboard returns 502 or 503

Check that both containers report Ready. The sidecar forwards to `127.0.0.1:8787`, so the Headroom container must pass `/health` first. Inspect Headroom startup logs, the PVC status, and the sidecar readiness state from Sealos Canvas.

### Provider requests return 401 or 404

Use the provider key in the header expected by that provider and keep the proxy token in `X-Headroom-Proxy-Token`. Check the base URL: OpenAI-compatible clients use `/v1`, while Anthropic clients use the host root. Confirm the Pod can reach the provider API over HTTPS.

### Compression reports zero savings

Headroom preserves user messages by default and focuses on tool, assistant, JSON, log, code, and structured content. Send realistic tool or JSON payloads and inspect `compression_ratio` and `transforms_applied`. The dashboard reports savings for requests that the proxy processed; a request that already contains compressed content can legitimately return `tokens_saved: 0`.

### Workspace storage fills up

Inspect the `vn-homevn-nonrootvn-headroom` PVC usage. Expand the volume from the Sealos resource card, remove stale logs or caches, and keep the workspace volume attached when replacing the Pod.

### Getting Help

- [Headroom proxy documentation](https://docs.headroomlabs.ai/docs/proxy)
- [Headroom security model](https://docs.headroomlabs.ai/docs/security-model)
- [Headroom troubleshooting](https://docs.headroomlabs.ai/docs/troubleshooting)
- [Headroom GitHub Issues](https://github.com/headroomlabs-ai/headroom/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Headroom is licensed under the [Apache License 2.0](https://github.com/headroomlabs-ai/headroom/blob/main/LICENSE). This Sealos template is an independent deployment definition distributed under the templates repository license.
