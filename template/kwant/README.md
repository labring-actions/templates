# Deploy and Host kwant on Sealos

kwant is an open-source (AGPL-3.0), self-hosted team of AI bots packaged as a single Rust binary with SQLite. It is a self-hosted alternative to Grok Bot, Claude Duet and OpenAI Dots. This Sealos template runs kwant 0.12.36 with a persistent data volume and a public HTTPS address.

![kwant website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/kwant/website-screenshot.webp)

## About Hosting kwant

kwant gives you a team of AI bots that live on your own server. Bots hand work to each other with an @mention, run routines on a schedule, use MCP tools and ask for your approval before risky steps. Isolated spaces keep work and personal accounts apart. Bots can use local Ollama models or AI accounts you already have, and kwant fails over to the next account when one reaches its usage limit.

This template runs one StatefulSet with the official `ghcr.io/alexsergivan/kwnt:0.12.36` image. kwant listens on port `8799`, and a 2Gi volume at `/data` stores the SQLite database, bots, chats and settings. A ClusterIP Service exposes port `80`, and a Sealos Ingress publishes the app over HTTPS.

The container runs as UID and GID `10001` with a group-writable data volume. Health checks use kwant's `/api/health` endpoint. The web UI asks for the sign-in token you entered at deploy time the first time you open it.

## Common Use Cases

- **Personal AI Team**: Keep a small team of bots that remember your projects and hand work to each other.
- **Work and Private Spaces**: Separate company AI accounts from your own models with isolated spaces.
- **Scheduled Routines**: Run daily digests, monitors and checks on a schedule without keeping a laptop open.
- **Local Models**: Point bots at an Ollama server you host and keep prompts on your own infrastructure.
- **Approval Gates**: Let bots prepare changes and wait for a human decision before anything risky runs.

## Dependencies for kwant Hosting

The template includes the kwant StatefulSet, persistent data volume, Service, HTTPS Ingress and Sealos App entry. AI provider accounts, API keys, Telegram bots and MCP servers are optional extensions configured inside kwant after deployment.

### Deployment Dependencies

- [kwant website](https://kwant.si/) - Product overview and install guides
- [kwant GitHub repository](https://github.com/alexsergivan/kwant) - Source code, releases and issue tracker
- [kwant container image](https://github.com/alexsergivan/kwant/pkgs/container/kwnt) - Image used by this template
- [kwant install documentation](https://kwant.si/docs/install) - Self-hosting options and environment variables

## Implementation Details

**Architecture Components:**

- **kwant StatefulSet**: One replica running `ghcr.io/alexsergivan/kwnt:0.12.36` on port `8799`.
- **Data volume**: A 2Gi volume mounted at `/data` for the SQLite database, bots, chats and settings.
- **Service**: ClusterIP port `80` forwarding to the kwant HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit and 3600-second proxy timeouts for long-lived connections.
- **App entry**: Opens kwant from the Sealos desktop.

**Configuration:**

- **Image**: `ghcr.io/alexsergivan/kwnt:0.12.36`
- **Container port**: `8799`
- **Data directory**: `/data` (`HOME` is `/data/home`)
- **Sign-in token**: `KWNT_API_TOKEN`, set from the deploy-time input
- **Allowed origin**: `KWNT_ALLOWED_ORIGINS`, set to the generated HTTPS address
- **Health checks**: HTTP startup, readiness and liveness probes against `/api/health`
- **User**: Runs as UID and GID `10001`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| kwant | 50m | 500m | 64Mi | 512Mi | 2Gi |

## Why Deploy kwant on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage and operations in one interface. Deploying kwant on Sealos gives you:

- **One-Click Deployment**: Launch kwant without writing StatefulSet and Ingress resources.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate.
- **Persistent Data**: Keep bots, chats and settings on a dedicated volume.
- **Always-On Routines**: Scheduled routines keep running without your laptop.
- **Your Own Accounts**: Bring API keys, existing AI accounts or a local Ollama server.
- **Sealos Operations**: Inspect the StatefulSet, logs and resource usage from Canvas.

## Deployment Guide

1. Open the [kwant template](https://sealos.io/products/app-store/kwant) and click **Deploy Now**.
2. Enter a sign-in token of at least 16 characters and keep it somewhere safe.
3. Review the generated application name and host, confirm the resource plan, and start the deployment.
4. Wait for deployment to complete, typically in 2-3 minutes. Use Canvas to follow the StatefulSet and volume status.
5. Open the public URL and paste your sign-in token on the sign-in screen.
6. Add an AI account or API key in kwant and ask your first question.

## Using kwant

- Add an AI account from the settings: an API key, an existing sign-in, or your own OpenAI- or Anthropic-compatible server.
- Create spaces to keep work and personal bots apart.
- Mention a bot with `@name` to hand it a task.
- Add routines for scheduled work such as daily summaries.
- Connect MCP tools and review approval requests before risky steps run.

## Scaling

Run kwant as a single replica. The data volume uses ReadWriteOnce access and kwant keeps its state in one SQLite database, so multiple replicas would not share state. If bots work on larger projects, raise the CPU and memory limits in Canvas, expand the data volume, and keep regular off-cluster backups of `/data`.

## Troubleshooting

### The sign-in screen rejects my token

Use the exact token you entered at deploy time. You can read it from the `KWNT_API_TOKEN` environment variable of the kwant StatefulSet in Canvas. After changing it, restart the Pod.

### The page loads but the live connection fails

Confirm that `KWNT_ALLOWED_ORIGINS` matches the public HTTPS address you opened. If you added a custom domain, change that value to the new address and restart the Pod.

### The Pod stays Pending

Check that the namespace has 2Gi of available storage. Review Pod events in Canvas for volume-binding or scheduling errors.

### Bots cannot reach a local model

Make sure the Ollama or OpenAI-compatible server is reachable from the cluster and enter its public or in-cluster address in kwant's account settings.

### Getting Help

- [kwant documentation](https://kwant.si/docs/install)
- [kwant GitHub issues](https://github.com/alexsergivan/kwant/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

kwant is licensed under the [AGPL-3.0 License](https://github.com/alexsergivan/kwant/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
