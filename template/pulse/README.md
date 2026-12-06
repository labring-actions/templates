# Deploy and Host Pulse on Sealos

Pulse is a self-hosted monitoring and alerting dashboard for Proxmox, Docker, Kubernetes, TrueNAS, and Linux hosts. This Sealos template runs Pulse 6.10.0 with a persistent SQLite data directory, a seeded administrator account, and a public HTTPS endpoint.

![Pulse website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pulse/website-screenshot.webp)

## About Hosting Pulse

Pulse combines infrastructure inventory, resource charts, backup coverage, availability probes, and alert delivery in one Go application. It connects to Proxmox through the API, receives data from Pulse agents on Docker, Kubernetes, and standalone hosts, and keeps metric history in its own SQLite database. The interface presents the current state of each node, guest, container, cluster, and endpoint alongside the history needed to diagnose a change.

This template runs one StatefulSet on port `7655` with a 1Gi volume at `/data`. The volume stores authentication configuration, encryption keys, system settings, alert definitions, notification queues, audit events, and the metrics database. A Pod replacement keeps the administrator session, availability checks, and collected history available.

The deployment includes a ClusterIP Service, an HTTPS Ingress, a Sealos App entry, and an init container that assigns the data volume to UID/GID `1000`. The main container runs as a non-root user with all Linux capabilities dropped. Pulse hashes the plaintext deployment password at startup and stores the resulting credential in its persistent configuration.

## Common Use Cases

- **Proxmox Operations**: Review node, VM, container, storage, backup, replication, and Ceph health from one dashboard.
- **Docker and Kubernetes Monitoring**: Collect host and cluster inventory through the Pulse agent, including workloads, pods, services, storage, and events.
- **Availability Monitoring**: Probe ICMP, TCP, UDP, DNS, HTTP, and HTTPS endpoints and track uptime and latency history.
- **Backup Oversight**: Identify guests with stale or missing backups and review Proxmox Backup Server coverage.
- **Alert Consolidation**: Send threshold, availability, and certificate-expiry notifications to email, chat, incident tools, or webhooks.
- **Homelab History**: Keep CPU, memory, disk, network, and filesystem charts without deploying Prometheus, Grafana, or an external database.

## Dependencies for Pulse Hosting

The template includes one Pulse StatefulSet, one data-permission init container, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. Monitored Proxmox, Docker, Kubernetes, TrueNAS, and Linux systems provide their own API credentials or run the Pulse agent.

### Deployment Dependencies

- [Pulse official site](https://pulserelay.pro/) - Product overview, feature comparison, and live demonstration
- [Pulse documentation](https://github.com/rcourtman/Pulse/tree/v6.10.0/docs) - Installation, configuration, security, API, and troubleshooting guides
- [Pulse GitHub repository](https://github.com/rcourtman/Pulse) - Source code, releases, and issue tracker
- [Pulse installation guide](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/INSTALL.md) - System requirements and first-run guidance
- [Pulse Kubernetes guide](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/KUBERNETES.md) - Agent, RBAC, and DaemonSet reference
- [Pulse container image](https://hub.docker.com/r/rcourtman/pulse) - Published image used by this template
- [Pulse releases](https://github.com/rcourtman/Pulse/releases) - Version history and release assets

## Implementation Details

**Architecture Components:**

- **Pulse StatefulSet**: One replica running `rcourtman/pulse:v6.10.0` on port `7655`.
- **Data permission init container**: Runs the same image as UID `0`, assigns `/data` to UID/GID `1000`, and exits before the main container starts.
- **Persistent volume**: A 1Gi volume at `/data` stores SQLite databases, encrypted credentials, system settings, sessions, alert state, and metric history.
- **Pulse web application**: Serves the dashboard, REST API, WebSocket live updates, and an internal metrics listener on `127.0.0.1:9091`.
- **Availability monitor**: Runs ICMP, TCP, UDP, DNS, HTTP, and HTTPS probes from the Pulse container and records results in the metrics database.
- **Service**: ClusterIP port `80` forwards to the Pulse HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static asset caching.
- **App entry**: Opens the Pulse dashboard from the Sealos desktop.
- **Optional Pulse agent**: Runs on monitored Docker, Kubernetes, and standalone hosts and reports to the public Pulse URL.

**Configuration:**

- **Image**: `rcourtman/pulse:v6.10.0`
- **Web port**: `7655`
- **Service port**: `80`
- **Deployment label**: `PULSE_DEPLOYMENT_METHOD=container_other`
- **Public URL**: `PULSE_PUBLIC_URL` uses the generated Sealos HTTPS host for interface links, notifications, and OIDC callbacks
- **Trusted proxies**: `PULSE_TRUSTED_PROXY_CIDRS=10.0.0.0/8,172.16.0.0/12` allows the Ingress controller to supply the client address and scheme
- **Telemetry**: Disabled with `PULSE_TELEMETRY=false`
- **Administrator username**: Fixed as `admin` through `PULSE_AUTH_USER`
- **Administrator password**: Required `admin_password` input, generated by default and hashed at startup through `PULSE_AUTH_PASS`
- **Timezone**: `Asia/Shanghai`
- **Runtime user**: Non-root UID/GID `1000` with `fsGroup: 1000`, `allowPrivilegeEscalation: false`, all capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Persistence**: `/data` on a 1Gi ReadWriteOnce volume
- **Health checks**: HTTP startup, readiness, and liveness probes against `/api/health`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pulse | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| Data permission init | 10m | 100m | 12Mi | 128Mi | Shares the data volume |

The profile passed a cold start, administrator login, HTTP availability-check creation, metric-history retrieval, and Pod replacement with zero restarts. Idle memory settled near 19Mi, browser activity raised it to about 27Mi, and CPU stayed below 10m. The 512Mi limit leaves room above the upstream estimate of 200-250Mi for a typical homelab; larger estates can raise the limit to 1Gi from the StatefulSet resource settings.

## Why Deploy Pulse on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Pulse on Sealos gives you:

- **One-Click Deployment**: Launch the dashboard without assembling a StatefulSet, Service, Ingress, and persistent volume.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the dashboard, API, and agent connections.
- **Persistent History**: Keep metric charts, availability results, sessions, and alert state on a dedicated volume.
- **Managed Credentials**: Seed the first administrator from a deployment input and rotate the password through the same input.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Private Defaults**: Run with telemetry disabled and a non-root application container from the first start.

## Deployment Guide

1. Open the [Pulse template](https://sealos.io/products/app-store/pulse) and click **Deploy Now**.
2. Set the `admin_password` input to a strong password. The template generates one when the field is left at its default.
3. Wait for deployment to complete, typically in 2-3 minutes. The init container prepares the volume, then Pulse initializes its databases and starts the dashboard.
4. Open the public URL and sign in with username `admin` and the password from the deployment input.
5. Add monitored systems under **Settings → Infrastructure** or create an endpoint check from **Availability**.
6. Install the Pulse agent on Docker, Kubernetes, or standalone hosts when you need host, container, cluster, or sensor telemetry.

## Login and Access

The public URL opens the Pulse login page. The username is `admin`; the password is the `admin_password` deployment input, which defaults to a generated 16-character value. This template seeds the account directly, so the browser bootstrap-token flow runs only on installations without `PULSE_AUTH_USER` and `PULSE_AUTH_PASS`.

Pulse hashes a plaintext `PULSE_AUTH_PASS` during startup and writes the credential into its persistent configuration. The deployment environment remains authoritative on every restart. Change the password by updating `admin_password` in the template and rolling the StatefulSet; use the same input for recovery when the current password is unavailable. The `/data` volume keeps monitored systems, availability checks, sessions, and history across the credential change.

The password is present in the Pod environment, so cluster users with permission to read Pod specifications can view it. Restrict namespace access to the operators who manage the monitoring deployment.

## Using Pulse

### Connect Proxmox, Docker, and Kubernetes

- **Proxmox VE, PBS, and PMG**: Add the API endpoint and a read-only API token under **Settings → Infrastructure**.
- **Docker and Podman hosts**: Install the Pulse agent on the host. The template exposes Pulse through HTTPS; use the agent install command from **Settings → Infrastructure → Install on a host**.
- **Kubernetes clusters**: Run the unified agent with the Kubernetes module and the RBAC example from the upstream guide. Set a shared `PULSE_AGENT_ID` for a DaemonSet and grant read access to the resources and `metrics.k8s.io` API used for CPU and memory usage.
- **TrueNAS and Linux hosts**: Use the matching agent module or API integration and confirm outbound connectivity to the public Pulse URL.

### Create Availability Checks

Open **Availability** and select **Add check**. Choose ICMP ping, TCP, UDP, DNS, HTTP, or HTTPS, then set the address, polling interval, timeout, failure threshold, and response contract. HTTP and HTTPS checks can validate status ranges, response text, JSON fields, authentication, headers, TLS expiry, and certificate fingerprints. The dashboard shows the current state, latency, last success, and uptime history.

### Configure Alerts

Pulse supports threshold alerts for CPU, memory, disk, disk I/O, network, guest power state, availability, and certificate expiry. Add notification channels for email, Discord, Slack, Telegram, ntfy, Gotify, Pushover, PagerDuty, Apprise, or webhooks. Webhook destinations on private addresses are blocked by default; add the required private ranges to the Pulse webhook allowlist when an internal receiver is intentional.

### Review History and Backups

The built-in metrics database keeps raw samples, minute rollups, hourly rollups, and daily rollups under `/data`. Open a resource to inspect CPU, memory, disk, network, and filesystem charts. Protect the `/data` volume with your Sealos backup policy or snapshot process; it contains the authentication configuration, encryption keys, dashboards, and history required to restore the instance.

## Scaling

Run one Pulse replica. The application uses local SQLite databases and a ReadWriteOnce volume, so each replica needs its own state. One replica serves the dashboard, API, WebSocket updates, availability probes, and alert scheduler without a coordination layer.

Raise CPU and memory from the StatefulSet resource settings when the number of monitored systems, history retention, or concurrent dashboard users grows. The upstream guidance recommends 1-2 vCPU and 1GiB RAM for a typical homelab; this template starts at 512Mi and can move to 1Gi without changing storage or networking.

Grow the `/data` volume from the Sealos resource view as metric retention and audit history expand. For separate teams, environments, or security boundaries, deploy independent Pulse instances with separate volumes and public hosts.

## Troubleshooting

### The login page rejects the administrator password

Use username `admin` and the exact current `admin_password` input. Check the StatefulSet environment for `PULSE_AUTH_PASS`; Pulse hashes a plaintext value at startup. Update the input and roll the Pod when the value is unknown or needs rotation. The persistent volume keeps checks and history across the credential change.

### The public URL returns 503 `no healthy upstream` after a restart

The Ingress can route to the previous endpoint for a short period while a replacement Pod becomes Ready. Confirm the Pod is `1/1 Ready`, `/api/health` returns HTTP 200 from inside the cluster, and the Service has a ready endpoint. Refresh the URL after the endpoint list updates; the tested deployment recovered within about ten seconds.

### History is empty or reports `availability_history_unavailable`

Confirm `/data` is owned by UID `1000` and `/data/metrics.db` exists. The template's init container performs this ownership fix on every Pod start. If the volume came from a custom deployment, verify the init container is present and that the main container runs as UID/GID `1000`. A fresh volume needs one completed probe interval plus the 15-minute rollup interval before charts show useful coverage.

### A monitored host or cluster remains unavailable

Check outbound connectivity from the monitored host or agent to the public Pulse URL. For Proxmox, verify the API token, permissions, and endpoint reachability. For Kubernetes, verify the agent token, `PULSE_AGENT_ID`, RBAC, and access to `metrics.k8s.io`. For Docker, confirm the agent is installed on the host and its service is running.

### Alert notifications do not arrive

Run the channel test from Pulse, confirm cluster egress to the provider, and review **Alerts → Delivery History**. Private webhook targets require an explicit allowlist entry. Check the configured `PULSE_PUBLIC_URL`; Pulse uses it for links in notifications and agent installation commands.

### The Pod reaches its memory limit

Raise the Pulse memory limit to 1Gi and review the number of monitored systems, metric retention, and concurrent users. A 512Mi limit covers the tested single-instance workload; larger Proxmox or Kubernetes estates benefit from the upstream 1GiB baseline.

### Getting Help

- [Pulse documentation](https://github.com/rcourtman/Pulse/tree/v6.10.0/docs)
- [Pulse troubleshooting guide](https://github.com/rcourtman/Pulse/blob/v6.10.0/docs/TROUBLESHOOTING.md)
- [Pulse GitHub issues](https://github.com/rcourtman/Pulse/issues)
- [Pulse GitHub discussions](https://github.com/rcourtman/Pulse/discussions)
- [Sealos documentation](https://sealos.io/docs)

## License

Pulse is released under the [MIT License](https://github.com/rcourtman/Pulse/blob/v6.10.0/LICENSE). This Sealos template is distributed under the templates repository license.
