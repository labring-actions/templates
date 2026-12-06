# Deploy and Host OpenWA on Sealos

OpenWA is a self-hosted WhatsApp messaging gateway with a bundled dashboard, multi-session management, webhooks, and an authenticated REST API. This Sealos template runs OpenWA 0.35.0 with SQLite on persistent storage and generates the initial administrator API key on first boot.

![OpenWA website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/openwa/website-screenshot.webp)

## About Hosting OpenWA

OpenWA combines the WhatsApp Web engine, a React dashboard, and a NestJS REST API in one container. The dashboard manages sessions, QR pairing, webhook subscriptions, API keys, contacts, chats, and message delivery. The REST API exposes the same capabilities for applications, automation platforms, and internal services.

This template runs one StatefulSet with the official `ghcr.io/rmyndharis/openwa:0.35.0` image on port `2785`. The application stores its operational databases and key material in `/app/data` on a 1Gi persistent volume, so sessions, webhooks, API keys, and message state survive Pod replacement and normal restarts.

The first start creates an administrator API key, prints a masked prefix in the log, and writes the full key to `/app/data/.api-key`. Open the dashboard, paste the key into the sign-in field, and manage the gateway from one public HTTPS address.

## Common Use Cases

- **Customer Notifications**: Send order updates, appointment reminders, and service alerts through a controlled WhatsApp number.
- **Support Automation**: Route inbound messages to a helpdesk, ticketing system, or internal workflow through webhooks and the REST API.
- **Application Messaging**: Add WhatsApp delivery to monitoring systems, CRM tools, e-commerce platforms, and custom backends.
- **Team Operations**: Give operators a shared dashboard for sessions, QR pairing, message status, and webhook delivery.
- **Multi-Session Management**: Keep separate WhatsApp accounts for brands, regions, or business units inside one deployment.

## Dependencies for OpenWA Hosting

The template includes one OpenWA StatefulSet, a 1Gi persistent data volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The public deployment requires outbound HTTPS access from the Pod to WhatsApp Web.

### Deployment Dependencies

- [OpenWA official site](https://www.open-wa.org/) - Product overview and feature summary
- [OpenWA documentation](https://docs.open-wa.org/) - Installation, configuration, and operations guides
- [OpenWA API reference](https://docs.open-wa.org/api-reference) - REST endpoint documentation
- [OpenWA Docker Compose](https://github.com/rmyndharis/OpenWA/blob/main/docker-compose.dev.yml) - Reference container topology
- [OpenWA GitHub repository](https://github.com/rmyndharis/OpenWA) - Source code and release notes
- [OpenWA container image](https://github.com/rmyndharis/OpenWA/pkgs/container/openwa) - Published image used by this template

## Implementation Details

**Architecture Components:**

- **OpenWA StatefulSet**: One replica running `ghcr.io/rmyndharis/openwa:0.35.0` with the REST API and bundled dashboard on port `2785`.
- **Dashboard**: Served by the API container at the root path, with API-key sign-in and management pages for sessions, webhooks, contacts, chats, messages, and keys.
- **REST API**: Exposes WhatsApp session, message, webhook, contact, group, media, automation, and administration routes under `/api`.
- **SQLite databases**: `/app/data/main.sqlite` stores application records and `/app/data/openwa.sqlite` stores the data-plane records for the bundled engine.
- **API key file**: `/app/data/.api-key` holds the administrator key generated on first boot. Later boots log only its masked prefix.
- **Persistent volume**: A 1Gi volume at `/app/data` holds both SQLite databases, the API key, generated environment data, and plugin state.
- **Service**: ClusterIP port `80` forwards to the OpenWA container port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, and 30-day static asset caching.
- **App entry**: Opens the OpenWA dashboard from the Sealos desktop.

**Configuration:**

- **Image**: `ghcr.io/rmyndharis/openwa:0.35.0`
- **Web port**: `2785`
- **Service port**: `80`
- **Public URL**: `BASE_URL` and `DASHBOARD_URL` use the generated HTTPS host
- **CORS**: `CORS_ORIGINS` uses the generated HTTPS host
- **Trusted proxies**: `TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12`
- **Dashboard cookie**: `DASHBOARD_SESSION_COOKIE_SECURE=true` issues a Secure, HttpOnly, SameSite=Strict session cookie
- **API key hashing**: A generated `API_KEY_PEPPER` enables HMAC-SHA-256 storage for API keys and browser-session tokens
- **Session startup**: `AUTO_START_SESSIONS=false` keeps new sessions stopped until an operator starts them
- **Update checks**: Disabled with `UPDATE_CHECK_ENABLED=false`
- **Timezone**: `Asia/Shanghai`
- **Runtime user**: Non-root UID/GID `997` with a read-only root capability set and the default seccomp profile
- **Persistence**: `/app/data` on a 1Gi volume
- **Health checks**: HTTP startup, readiness, and liveness probes against `/api/health/ready`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| OpenWA | 100m | 1 | 102Mi | 1024Mi | 1Gi data |

The profile passed a cold start, dashboard API-key sign-in, browser session creation, session and webhook creation, API authentication, and Pod replacement with zero restarts. Idle memory settled near 121-132Mi. A `whatsapp-web.js` connection attempt reached about 320Mi before the test cluster's egress to `web.whatsapp.com` timed out. The upstream guide estimates 300-500Mi per active `whatsapp-web.js` session, which leaves headroom for one session at the 1Gi limit.

## Why Deploy OpenWA on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying OpenWA on Sealos gives you:

- **One-Click Deployment**: Launch the gateway without assembling a StatefulSet, Service, Ingress, and persistent volume.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the dashboard and REST API.
- **Persistent Sessions**: Keep SQLite databases, API keys, webhook records, and session state on a dedicated volume.
- **Simple Credentials**: Read the generated administrator key from one file and use it for both dashboard sign-in and API requests.
- **Managed Runtime**: Run Node.js, NestJS, Chromium, and SQLite on a Kubernetes foundation with health probes and restart handling.
- **Sealos Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [OpenWA template](https://sealos.io/products/app-store/openwa) and click **Deploy Now**.
2. Review the generated application name and public host. The template requires no deployment inputs.
3. Wait for deployment to complete, typically in 2-3 minutes. The first boot initializes both SQLite databases and creates the administrator API key.
4. Open Canvas, enter the OpenWA Pod terminal, and read the key with `cat /app/data/.api-key`. The file has no trailing newline, so copy the complete key value.
5. Open the public URL and paste the API key into the dashboard sign-in field.
6. Create a WhatsApp session, click **Start**, and scan the QR code with the WhatsApp app on the phone that owns the number.
7. Add a webhook endpoint, select its events, and call the REST API with the same administrator key or a scoped key created from the dashboard.

## Login and Access

The dashboard and API share the generated public HTTPS URL. OpenWA uses API keys for authentication; the template creates the first administrator key during initial boot.

Read the key from the Pod:

```bash
kubectl -n <namespace> exec <openwa-pod> -- cat /app/data/.api-key
```

The prefix identifies the key type, and the complete value contains the raw secret. Paste the complete value into the dashboard sign-in page. API clients can send it in either header:

```bash
curl https://<public-host>/api/sessions \
  -H "X-API-Key: <api-key>"

curl https://<public-host>/api/sessions \
  -H "Authorization: Bearer <api-key>"
```

The dashboard exchanges the API key for an HttpOnly browser cookie. The cookie is Secure and SameSite=Strict, and a Pod replacement preserves the server-side browser session. Create operator or viewer keys from the dashboard when an integration needs a smaller permission scope.

## Using OpenWA

- **Sessions**: Create one session per WhatsApp account, start it, scan the QR code, and monitor connection state from the dashboard.
- **Messages**: Send and receive text, media, documents, locations, contacts, stickers, polls, replies, reactions, and bulk messages through the REST API.
- **Webhooks**: Subscribe endpoints to events such as `message.received`, `message.sent`, `session.qr`, `session.authenticated`, and `session.disconnected`. Configure retry counts, custom headers, filters, and an HMAC secret.
- **API Keys**: Create admin, operator, or viewer keys. Restrict keys by session, chat, IP address, expiry, or denied capabilities.
- **Dashboard Operations**: Manage contacts, groups, channels, labels, templates, automation rules, audit logs, and webhook delivery failures.
- **Persistence**: Keep sessions, API keys, webhooks, and stored messages across Pod restarts through the `/app/data` volume.

## WhatsApp Connectivity and Account Safety

The Pod requires outbound HTTPS access to `web.whatsapp.com` for the default `whatsapp-web.js` engine. The connection also uses WhatsApp media and WebSocket endpoints. Allow cluster egress to WhatsApp on TCP port `443`. When the network blocks this path, the Pod remains Ready and the dashboard works, while session startup ends in a disconnected state after the engine timeout.

OpenWA connects through community-maintained reverse-engineered WhatsApp Web clients. WhatsApp may restrict accounts that use unofficial automation. Operate numbers you control, send to recipients who expect the messages, begin with a small test audience, and keep message volume consistent with normal account activity. The upstream project estimates 300-500Mi of memory for each `whatsapp-web.js` session.

## Scaling

Run OpenWA as a single replica. The two SQLite databases and the ReadWriteOnce data volume serve one OpenWA process, and multiple replicas would create independent state. Increase the CPU and memory limits when the dashboard, message volume, or an active `whatsapp-web.js` session needs more capacity. For several WhatsApp accounts or isolated teams, deploy separate OpenWA instances with independent volumes and public hosts.

Grow storage from the Sealos resource view when stored messages, media, or plugin state increases. The 1Gi profile covers the default single-session deployment; larger message archives benefit from a larger PVC.

## Troubleshooting

### Dashboard sign-in rejects the API key

Read `/app/data/.api-key` again and copy the complete value, including the `owa_` prefix. Paste it into the dashboard sign-in field without spaces or a trailing newline. A fresh data volume receives a new key during initial boot.

### API requests return HTTP 401

Send the full key in `X-API-Key` or `Authorization: Bearer`. Confirm that the key belongs to this instance and that its role, session scope, chat scope, IP allowlist, and expiry permit the requested route.

### A session remains in the created or disconnected state

Select the session and click **Start**. The template disables automatic session startup, so new sessions wait for an operator. If the QR code never appears, test outbound HTTPS from the Pod:

```bash
kubectl -n <namespace> exec <openwa-pod> -- \
  curl -I --max-time 20 https://web.whatsapp.com/
```

Allow cluster egress to WhatsApp and restart the session after the network path works.

### The Pod restarts during QR pairing

An active `whatsapp-web.js` session can use 300-500Mi. Raise the memory limit in the StatefulSet resource settings, keep one or two active sessions on this profile, and review memory in Canvas while the session initializes.

### Webhook deliveries fail

Confirm that the receiving endpoint is reachable from the public internet, presents a valid TLS certificate, and accepts the selected event payload. Use the webhook test action, inspect delivery failures in the dashboard, and confirm the subscribed event names.

### The public URL returns HTTP 502 or 504

Check that the OpenWA Pod is Ready and `/api/health/ready` returns HTTP 200. Review the Ingress host and Service target in Canvas after changing the application host. The template uses 300-second proxy timeouts for long-running API operations.

### Getting Help

- [OpenWA documentation](https://docs.open-wa.org/)
- [OpenWA API reference](https://docs.open-wa.org/api-reference)
- [OpenWA GitHub issues](https://github.com/rmyndharis/OpenWA/issues)
- [OpenWA GitHub discussions](https://github.com/rmyndharis/OpenWA/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

OpenWA is released under the [MIT License](https://github.com/rmyndharis/OpenWA/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
