# Deploy and Host SolidPing on Sealos

SolidPing is self-hosted uptime monitoring: it checks websites, APIs, servers and certificates, opens incidents, sends alerts and publishes public status pages. This template deploys SolidPing 0.69.2 as a single StatefulSet with a persistent volume for its SQLite database, a managed HTTPS URL and health probes.

![SolidPing dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/solidping/website-screenshot.webp)

## About Hosting SolidPing

SolidPing is one Go process that serves the dashboard (`/d`), the public status pages (`/s`), the REST API (`/api`) and runs the checks. It listens on port `4000` and exposes `/api/mgmt/health` for Kubernetes probes. Data lives in SQLite under `/data`, on a 1Gi persistent volume.

The admin account is created on the first start from the email and password you enter in the template form. SolidPing asks you to change that password at the first login.

## Common Use Cases

- **Website and API monitoring**: HTTP checks with status, body and response time conditions.
- **Infrastructure checks**: TCP ports, ping, DNS records, TLS certificate expiry, SMTP and databases.
- **Cron and backup jobs**: heartbeat checks that alert when a job stops reporting.
- **Public status pages**: publish the state of your services to your users.
- **Incidents and on-call**: group failures into incidents and escalate alerts.

## Dependencies for SolidPing Hosting

- A Sealos workspace with about 512Mi of memory and 1Gi of storage.
- Outbound network access from the Pod to the monitored targets.
- No external database: SQLite is embedded.

### Deployment Dependencies

- [SolidPing website](https://www.solidping.io)
- [SolidPing documentation](https://solidping.io/docs)
- [SolidPing GitHub repository](https://github.com/fclairamb/solidping)
- [Container image](https://github.com/fclairamb/solidping/pkgs/container/solidping)

## Implementation Details

**Architecture Components:**

- **SolidPing StatefulSet**: one replica of `ghcr.io/fclairamb/solidping:0.69.2` on port `4000`.
- **Persistent volume**: 1Gi mounted at `/data` for the SQLite database and uploaded files.
- **Secret**: holds the admin email and first password.
- **Service**: ClusterIP port `80` forwarding to port `4000`.
- **Ingress**: Sealos-managed HTTPS host with long proxy timeouts for WebSocket connections of private agents.
- **App entry**: opens the dashboard at the generated public URL.

**Configuration:**

- **Public URL**: `SP_BASE_URL` is set to the generated Sealos domain.
- **Runtime user**: UID `65532`, all capabilities dropped, `RuntimeDefault` seccomp profile.
- **Ping checks**: the Pod sets the `net.ipv4.ping_group_range` sysctl so the non-root process can send ICMP echo requests without `NET_RAW`.
- **More settings**: any `SP_*` environment variable from the [configuration reference](https://solidping.io/docs/configuration) can be added to the container.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SolidPing | 50m | 500m | 64Mi | 512Mi | 1Gi |

## Deployment Guide

1. Open the SolidPing template and click **Deploy Now**.
2. Enter the admin email and a first password.
3. Wait for the Pod to become ready and for the HTTPS certificate to be issued.
4. Open the App card and sign in with the email and password you entered. Choose a new password when asked.
5. Create your first check from the dashboard.

## Scaling

Keep one replica: SQLite is a single-writer database. Raise CPU and memory as the number of checks grows. For several replicas or check workers in other regions, SolidPing also runs on PostgreSQL (`SP_DB_URL`).

## Troubleshooting

### I lost the first password

While the first password has not been changed, SolidPing resets the admin password to the value of `SP_ADMIN_PASSWORD` at each start. Update the Secret and restart the Pod.

### Ping checks fail with a permission error

The cluster must allow the `net.ipv4.ping_group_range` sysctl, which Kubernetes treats as a safe sysctl.

### Getting Help

- [SolidPing documentation](https://solidping.io/docs)
- [SolidPing GitHub issues](https://github.com/fclairamb/solidping/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

SolidPing is released under the [AGPL-3.0 license](https://github.com/fclairamb/solidping/blob/main/LICENSE). This Sealos template is an independent deployment definition and is distributed under the templates repository license.
