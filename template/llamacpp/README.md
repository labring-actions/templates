# Deploy and Host llama.cpp on Sealos

llama.cpp is an efficient C/C++ inference engine for GGUF language models. This Sealos template runs a CPU-only llama.cpp server with Qwen2.5-0.5B-Instruct Q4_K_M, the built-in Llama Chat interface, an OpenAI-compatible API, a persistent model volume, and a public HTTPS address.

![llama.cpp website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/llamacpp/website-screenshot.webp)

## About Hosting llama.cpp

llama.cpp loads a local GGUF model and serves text generation through a lightweight HTTP server. The bundled Llama Chat interface provides conversations, message history, file attachments, system messages, model selection, and response statistics in the browser. The same server exposes OpenAI-compatible routes under `/v1`, so scripts, editors, coding agents, and SDK clients can use the deployment as a local inference endpoint.

This template runs one StatefulSet with the official `ghcr.io/ggml-org/llama.cpp:server-b12921` image. On first boot, an init container downloads `qwen2.5-0.5b-instruct-q4_k_m.gguf` from ModelScope into a 1Gi volume mounted at `/models`. The server loads that file with a 2048-token context and two inference threads. A ClusterIP Service publishes port `80`, and a Sealos Ingress exposes the application over HTTPS.

The container runs as UID and GID `1000` with a read-write model volume. Health checks use `/health`, while `/v1/models` reports the exact model identifier required by API clients. The interface and API accept anonymous requests, which keeps first-use setup short for a private workspace deployment.

## Common Use Cases

- **Private Chat Sandbox**: Test prompts and conversations through the bundled Llama Chat interface.
- **OpenAI-Compatible Development**: Connect coding agents, editors, SDKs, and scripts to a local `/v1` endpoint.
- **Prompt and Agent Prototyping**: Exercise tooling and workflow logic with a compact CPU model before moving to a larger deployment.
- **Low-Resource Inference**: Run a small quantized model without a GPU.
- **Workshop Demonstrations**: Give each participant or team a disposable model endpoint with a public HTTPS address.

## Dependencies for llama.cpp Hosting

The template includes the llama.cpp StatefulSet, model-download init container, persistent model volume, Service, HTTPS Ingress, and Sealos App entry. A browser is sufficient for the chat interface. API clients need the generated HTTPS address and the model identifier returned by `/v1/models`.

The first deployment needs outbound HTTPS access to `ghcr.io` for the server image and `modelscope.cn` for the 468MiB model file. The Pod requests 1Gi of persistent storage and a CPU profile capable of running the validated 1 CPU limit.

### Deployment Dependencies

- [llama.cpp official site](https://llama.app/) - Product overview and desktop application
- [llama.cpp repository](https://github.com/ggml-org/llama.cpp) - Source code and release notes
- [llama.cpp Docker guide](https://github.com/ggml-org/llama.cpp/blob/b12921/docs/docker.md) - Container images and server invocation
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/b12921/tools/server/README.md) - HTTP routes and server options
- [llama.cpp container image](https://github.com/ggml-org/llama.cpp/pkgs/container/llama.cpp) - Official GHCR image used by this template
- [Qwen2.5-0.5B-Instruct GGUF](https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF) - Model source and quantization files

## Implementation Details

**Architecture Components:**

- **llama.cpp StatefulSet**: One replica running `ghcr.io/ggml-org/llama.cpp:server-b12921` with the server on port `8080`.
- **Model download init container**: `curlimages/curl:8.16.0` downloads the GGUF file into `/models` when the final model file is absent or empty.
- **Model volume**: A 1Gi ReadWriteOnce volume at `/models` stores the 468MiB model and the temporary download copy.
- **Service**: ClusterIP port `80` forwards to the llama.cpp HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit, 300-second proxy timeouts, and static asset caching.
- **Llama Chat UI**: The server serves the bundled chat interface at the root path.
- **App entry**: Opens the public llama.cpp URL from the Sealos desktop.

**Configuration:**

- **Image**: `ghcr.io/ggml-org/llama.cpp:server-b12921`
- **Model**: `qwen2.5-0.5b-instruct-q4_k_m.gguf`, approximately 468MiB
- **Model source**: `https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF`
- **Model identifier for API clients**: `/models/qwen2.5-0.5b-instruct-q4_k_m.gguf`
- **Container port**: `8080`
- **Public route**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` at `/`
- **Context size**: `2048` tokens
- **Inference threads**: `2`
- **Authentication**: Anonymous access for the chat interface and API
- **Persistence**: `/models` on a 1Gi volume
- **Health checks**: HTTP startup, readiness, and liveness probes against `/health`
- **Runtime user**: UID and GID `1000`, non-root, with privilege escalation disabled and all Linux capabilities dropped
- **First boot**: Downloads the model, then starts the server; the downloaded file remains available across Pod restarts

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| llama.cpp server | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| Model download init | 50m | 500m | 12Mi | 128Mi | Shared 1Gi |

The final profile passed a cold start, model download, `/health`, `/v1/models`, an OpenAI-compatible chat completion, and a complete Llama Chat UI conversation with zero restarts. The model downloaded in about 39 seconds, loaded in about 1.2 seconds, and the server used approximately 132Mi of working memory during validation.

## Why Deploy llama.cpp on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying llama.cpp on Sealos gives you:

- **One-Click Inference**: Launch the server, model download, storage, Service, and HTTPS route from one template.
- **OpenAI-Compatible API**: Point existing clients at the generated `/v1` endpoint.
- **Built-In Chat Interface**: Use the bundled Llama Chat UI without a separate frontend.
- **Persistent Model Cache**: Keep the downloaded GGUF file across Pod restarts and rescheduling.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate.
- **Operational Visibility**: Inspect the StatefulSet, init container, Pod logs, volume, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [llama.cpp template](https://sealos.io/products/app-store/llamacpp) and click **Deploy Now**.
2. Review the generated application name and public host, confirm the 1Gi storage plan, and submit the deployment.
3. Wait for deployment to complete, typically in 2-3 minutes. The first boot downloads the 468MiB model before the server starts; use Canvas to follow the init container, Pod, and volume status.
4. Open the public URL. The Llama Chat interface loads with the Qwen2.5 0.5B model selected.
5. Enter a prompt and send it. The response statistics show token counts and generation speed.
6. Use the same host with the `/v1` API prefix for OpenAI-compatible clients.

## Access and API Usage

The template publishes the root path as the Llama Chat interface. No account, password, or API key is required. The API base URL is `https://<generated-host>/v1`.

```bash
export LLAMA_URL="https://<generated-host>"

curl --fail "$LLAMA_URL/health"
curl --fail "$LLAMA_URL/v1/models"

curl --fail "$LLAMA_URL/v1/chat/completions" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "/models/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    "messages": [{"role": "user", "content": "Explain what a GGUF file is."}],
    "max_tokens": 128
  }'
```

The model identifier comes from `/v1/models` and includes the `/models/` path. OpenAI SDK clients use the same identifier:

```python
from openai import OpenAI

client = OpenAI(base_url="https://<generated-host>/v1", api_key="unused")
response = client.chat.completions.create(
    model="/models/qwen2.5-0.5b-instruct-q4_k_m.gguf",
    messages=[{"role": "user", "content": "Reply with a short greeting."}],
)
print(response.choices[0].message.content)
```

The server allows cross-origin requests and anonymous API calls. Restrict access at the workspace or gateway layer when the endpoint is shared beyond a trusted environment.

## Scaling

Run llama.cpp as a single replica. The model volume uses ReadWriteOnce access, and each replica would load its own copy of the model. Increase the CPU limit to reduce prompt and generation latency, and raise the memory limit when using a larger context or a larger model. The validated profile uses one CPU and 1Gi of memory for the 0.5B Q4 model.

To use a larger GGUF file, update the model URL in the init container, update the model path in the server arguments, and expand the 1Gi volume to fit both the final file and the temporary download copy. Keep the thread count aligned with the available CPU limit. For higher concurrency, raise the CPU allocation before adding replicas, and route replicas through a shared model volume only when the storage class supports the required access mode.

## Troubleshooting

### The Pod stays in the model download init container

Check the init container log for DNS, TLS, or HTTP errors reaching `modelscope.cn`. Confirm that the namespace has outbound HTTPS access and 1Gi of available storage. A failed download leaves the model volume without the final file; restart the Pod to retry the download.

### The public URL returns HTTP 502 or 503 during startup

The server waits for the model download and load before it passes readiness. Wait for the startup probe to complete and follow the Pod logs. The model download and first load typically finish within a few minutes on a new volume.

### The API reports that the model was not found

Use the exact identifier returned by `/v1/models`. The identifier for this template is `/models/qwen2.5-0.5b-instruct-q4_k_m.gguf`. Update the client request and retry.

### A request fails after a long prompt or conversation

The template sets a 2048-token context. Start a new conversation or shorten the prompt. Increasing `--ctx-size` raises memory use and can require a larger memory limit.

### The Pod restarts or reaches the memory limit

Raise the memory limit from the resource card and inspect the Pod events for OOM termination. Larger models, longer contexts, and additional concurrent requests increase memory use beyond the validated 132Mi working set.

### Responses are slow

This is a CPU-only deployment with two inference threads. Raise the CPU limit and keep the thread count within the available CPU allocation. A larger model or a GPU-backed deployment is appropriate when latency requirements exceed the compact CPU profile.

### The endpoint is reachable by anyone with the URL

The template enables anonymous chat and API access. Restrict the public route at the workspace, ingress, or gateway layer, or deploy a separate instance for each trusted audience.

### Getting Help

- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/b12921/tools/server/README.md)
- [llama.cpp GitHub issues](https://github.com/ggml-org/llama.cpp/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

llama.cpp is released under the [MIT License](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE). Qwen2.5-0.5B-Instruct is released under the [Apache License 2.0](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
