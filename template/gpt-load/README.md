# Deploy and Host GPT-Load on Sealos

GPT-Load is a self-hosted AI gateway that puts many upstream channels and credentials behind one base URL and one AccessKey. This Sealos template runs GPT-Load 2.0.0-rc.69 with a persistent SQLite database, a management key from the deployment form, and a public HTTPS address.

![GPT-Load self-hosted AI gateway](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/gpt-load/website-screenshot.webp)

## About Hosting GPT-Load

GPT-Load presents OpenAI, Anthropic, Gemini, and other supported client protocols through one gateway. Upstream API keys, subscription credentials, groups, models, scheduling policy, retry behavior, request logs, and usage accounting stay inside your Sealos workspace. The management console and data plane share the generated HTTPS endpoint.

This template runs one StatefulSet with a 1Gi ReadWriteOnce volume at `/app/data`. An init container assigns the volume to UID/GID `10001` before the application starts, which satisfies GPT-Load's managed-data-directory check on a fresh PVC. The application container then runs as UID/GID `10001` with dropped Linux capabilities, disabled privilege escalation, no service-account token, and the `RuntimeDefault` seccomp profile.

The management key comes from the required `AUTH_KEY` input and defaults to a generated 24-character value. Upstream credentials and client AccessKeys are created after login. The embedded SQLite database and `encryption.key` live together on the persistent volume so channel credentials remain decryptable across Pod replacements.

## Common Use Cases

- **Unified AI API Gateway**: Give applications one stable base URL while routing requests across several providers and accounts.
- **Multi-Credential Load Distribution**: Spread traffic across multiple API keys with weights, retries, cooldowns, and failure isolation.
- **Team Access Management**: Issue scoped AccessKeys for projects, clients, or team members and track their usage separately.
- **Protocol Compatibility**: Serve OpenAI-compatible, Anthropic, Gemini, image, embedding, reranking, and audio clients through one deployment.
- **Private AI Infrastructure**: Keep upstream credentials, request logs, and accounting data inside a self-hosted environment.
- **Cost and Health Monitoring**: Review request logs, usage statistics, credential health, and estimated cost from the built-in console.

## Dependencies for GPT-Load Hosting

This deployment needs a Sealos workspace with 512Mi of available memory, 1Gi of persistent storage, and outbound access to `ghcr.io` plus the AI providers configured as upstreams. The template creates the StatefulSet, data volume, ClusterIP Service, HTTPS Ingress, TLS certificate, public hostname, and Sealos App entry.

GPT-Load uses its application-managed SQLite database by default. An external MySQL or PostgreSQL database is optional and can be connected later through `DATABASE_DSN` when a custom deployment requires a shared database.

### Deployment Dependencies

- [GPT-Load official site](https://gpt-load.com/en) - Product overview, architecture, channel coverage, and deployment entry
- [GPT-Load documentation](https://gpt-load.com/en/docs) - Concepts, installation, groups, models, monitoring, security, and operations
- [Quick start](https://gpt-load.com/en/docs/quickstart) - First login, channel setup, group creation, and AccessKey issuance
- [Environment reference](https://gpt-load.com/en/docs/reference/env) - Runtime variables, data directory, authentication, database, proxy, and logging
- [AccessKey guide](https://gpt-load.com/en/docs/access-keys) - Protocol scopes, model filters, rate limits, and client usage
- [Database guide](https://gpt-load.com/en/docs/database) - Embedded SQLite and external MySQL or PostgreSQL configuration
- [Security guide](https://gpt-load.com/en/docs/security) - Management keys, credential encryption, AccessKeys, and deployment hardening
- [GitHub repository](https://github.com/tbphp/gpt-load) - Source code, releases, issue tracker, and upstream documentation
- [Container image](https://github.com/tbphp/gpt-load/pkgs/container/gpt-load) - Published `ghcr.io/tbphp/gpt-load` images
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guidance

## Implementation Details

**Architecture Components:**

- **GPT-Load StatefulSet**: One replica running `ghcr.io/tbphp/gpt-load:2.0.0-rc.69` on port `3001`, serving the management console, `/api` endpoints, OpenAI and Anthropic compatible routes, Gemini routes, and `/health`.
- **Volume ownership init container**: A `busybox:1.37.0` init container runs `chown 10001:10001 /app/data` so GPT-Load can secure its managed data directory on a fresh ReadWriteOnce volume.
- **Persistent data volume**: A 1Gi volume mounted at `/app/data` for `gpt-load.db`, SQLite sidecar files, `encryption.key`, the Models.dev catalog, and runtime state.
- **Service**: A ClusterIP Service on port `80` forwarding to the container's named `http` port `3001`.
- **Ingress**: A root-path HTTPS Ingress for the generated Sealos host with a `32m` request-body limit, 64KiB buffer settings, 300-second proxy read and send timeouts, and 30-day static-asset caching.
- **App entry**: A Sealos desktop link to the generated GPT-Load console.
- **Management authentication**: The required `AUTH_KEY` input becomes the Bearer key for the console and `/api` management routes.
- **Data-plane authentication**: AccessKeys created in the console authenticate client requests to `/v1`, `/v1beta`, and the other supported gateway routes.
- **Credential encryption**: GPT-Load stores upstream credentials encrypted with `encryption.key` from the data volume.
- **Runtime security**: UID/GID `10001`, `fsGroup: 10001`, `fsGroupChangePolicy: OnRootMismatch`, dropped capabilities, disabled privilege escalation, no service-account token, and the `RuntimeDefault` seccomp profile.

**Configuration:**

- **Image**: `ghcr.io/tbphp/gpt-load:2.0.0-rc.69`
- **Application port**: `3001`
- **Service and Ingress**: ClusterIP port `80`, public HTTPS root route, and the generated Sealos hostname
- **Server settings**: `HOST=0.0.0.0`, `PORT=3001`, `DATA_DIR=/app/data`, `CLIENT_IP_HEADER=X-Forwarded-For`, `LOG_LEVEL=info`, and `TZ=Asia/Shanghai`
- **Management key**: `AUTH_KEY` comes from the required deployment input and defaults to `${{ random(24) }}`
- **AccessKeys**: Created in **Access Keys** with optional group, protocol, model, CIDR, concurrency, RPM, cost, and expiry controls
- **Database**: `/app/data/gpt-load.db` with SQLite WAL files; `DATABASE_DSN` can point to MySQL or PostgreSQL in a custom deployment
- **Credential encryption**: `/app/data/encryption.key`; back it up together with the database
- **Persistence**: A 1Gi ReadWriteOnce volume at `/app/data`
- **Health checks**: Startup and readiness probes call `/health`; the startup window allows 180 seconds for volume setup and application initialization
- **Ingress request limit**: `nginx.ingress.kubernetes.io/proxy-body-size: 32m`; raise it for unusually large multimodal uploads

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-Load | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| Volume ownership init | 50m | 500m | 12Mi | 128Mi | Shared data volume |

A fresh Sealos instance completed management-key login, group and upstream credential creation, AccessKey authentication, and a `/v1/models` request. A Pod replacement preserved the group, credential, AccessKey, database, and encryption key with zero application restarts. The restarted workload measured about `1m` CPU and `149Mi` memory, while the `512Mi` limit retains working headroom for routing, logs, and usage aggregation.

## Why Deploy GPT-Load on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying GPT-Load on Sealos gives you:

- **One-Click Gateway Deployment**: Create the application, data volume, Service, HTTPS endpoint, and App entry from one template.
- **Managed Public HTTPS**: Use a generated TLS hostname for the console and every supported client protocol.
- **Persistent Credentials and Usage Data**: Keep the database and encryption key on a dedicated volume across Pod replacements and upgrades.
- **Kubernetes Operations**: Inspect the StatefulSet, Pod, logs, events, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Resource Visibility**: Watch CPU, memory, network, and storage cards while tuning upstream concurrency and gateway limits.
- **Pay-As-You-Go Growth**: Raise CPU, memory, and storage from the application resource view as traffic and log retention grow.

## Deployment Guide

1. Open the [GPT-Load template](https://sealos.io/products/app-store/gpt-load) and click **Deploy Now**.
2. Keep the generated `AUTH_KEY` management key or replace it with your own value. Record it before submitting the deployment.
3. Review the generated application name and public host, then submit the deployment. Wait for the StatefulSet to become ready, typically in 2-3 minutes.
4. Open the generated URL and sign in with the `AUTH_KEY` value from the deployment form.
5. Open **Groups** and create a group for the upstream channel type, such as OpenAI Compatible, OpenAI, Anthropic, Gemini, or another supported channel.
6. Add the upstream API key or subscription credential, select the models that the group should expose, and save the group.
7. Open **Access Keys**, create a key for the client or project, and choose the groups, protocols, models, and limits it may use.
8. Copy the generated AccessKey and the public Base URL into the client configuration.

### Management Login

The login page is `https://<generated-host>/login`. Enter the exact `AUTH_KEY` value shown in the deployment form. GPT-Load has no email-based account recovery flow; namespace users can retrieve the value from the Instance configuration, or you can set a new `AUTH_KEY` and restart the Pod.

The management key unlocks the full console, including channels, groups, models, AccessKeys, logs, usage, health, proxies, and global settings. Restrict namespace access because the deployment input is visible to principals who can inspect the Instance.

### Channel Groups and Upstream Credentials

Create a group from **Groups → Add Group**, select the upstream channel type, and add at least one credential. The group defines the models available through the gateway, the routing policy, retry behavior, cooldown, weight, and session affinity.

For an OpenAI-compatible provider, enter the provider's base URL and API key, then add the model IDs manually when the provider does not publish a model catalog. Use the **Test** action in the group or credential view before directing production traffic to the upstream.

### AccessKeys and API Clients

Create an AccessKey from **Access Keys → New Key**. Restrict the key to the required groups, client protocols, and models. Optional controls cover CIDR allow lists, concurrency, requests per minute, cost limits, request-body recording, and expiration.

The public host is the client Base URL. For an OpenAI-compatible client:

```bash
curl https://<generated-host>/v1/models \
  -H "Authorization: Bearer <access-key>"
```

Use `https://<generated-host>/v1` as the OpenAI Base URL, `https://<generated-host>` for Anthropic and Gemini routes, and the protocol-specific paths listed in the GPT-Load documentation. The AccessKey issuance dialog also provides a login link for the key owner to inspect usage, quota, and available models.

### Storage, Backups, and Upgrades

The 1Gi volume at `/app/data` contains `gpt-load.db`, SQLite WAL files, `encryption.key`, the Models.dev catalog, and runtime state. Back up the database and `encryption.key` as one unit. GPT-Load decrypts every stored channel credential with that key; a database restored with a different key loses access to those credentials.

For a consistent backup, stop the StatefulSet or use a volume snapshot before copying the directory. Keep the entire data directory together during migration. Upstream database migrations run during application startup, so create a backup before changing the image tag.

## Scaling

Run one GPT-Load replica with this template. The application-managed SQLite database and ReadWriteOnce volume use a single writer, and multiple replicas would keep separate local state. The supported scaling path in this template is vertical: raise the CPU and memory limits from the Sealos application resource view when request concurrency, streaming responses, logs, or usage aggregation increase.

Increase the persistent volume when the database, request history, model catalog, and WAL files approach 1Gi. For a shared-database topology, configure `DATABASE_DSN` for MySQL or PostgreSQL, keep the same `encryption.key` on every instance, and follow the upstream multi-instance guidance before adding replicas.

## Troubleshooting

### The Pod stays in CrashLoopBackOff with a data-directory error

GPT-Load requires `/app/data` to be owned by its runtime UID and secured with restrictive permissions. Check the `take-data-dir-ownership` init container and confirm that the PVC is bound and writable. A volume prepared for another UID can require an administrative ownership reset before the init container can complete.

### The console rejects the management key

Use the exact `AUTH_KEY` value from the deployment form or Instance manifest. The value is case-sensitive, and changing the input requires a Pod restart. Clear the old browser session or use a private window when rotating the key.

### API requests return 401 or no models

Send an AccessKey as `Authorization: Bearer <access-key>`. The management key and AccessKey serve separate roles: the management key opens the console and `/api`, while AccessKeys authorize client traffic. Confirm that the key is active, has access to the requested group and model, and has not expired.

### Upstream requests fail after a restore

Restore `gpt-load.db` and the original `encryption.key` together. A new `encryption.key` makes existing channel credentials undecryptable. After the restore, open the group, run its credential test, and confirm that the upstream provider still accepts the stored key.

### Large multimodal requests return 413

The bundled Ingress accepts bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` and confirm that the upstream provider accepts the same payload size. Audio, image, and long-context requests can also be constrained by per-key or per-group limits in the console.

### The console loads while upstream calls time out

Check the Pod outbound connection to the provider and review the request log for the failing group. GPT-Load retries according to the group policy, then places failing credentials into cooldown. Confirm the upstream Base URL, API key, model ID, and egress policy, then use the group credential test before resuming traffic.

### Getting Help

- [GPT-Load documentation](https://gpt-load.com/en/docs)
- [GPT-Load troubleshooting FAQ](https://gpt-load.com/en/docs/faq)
- [GPT-Load GitHub issues](https://github.com/tbphp/gpt-load/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

GPT-Load is released under the [MIT License](https://github.com/tbphp/gpt-load/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
