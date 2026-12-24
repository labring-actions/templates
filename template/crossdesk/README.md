# Deploy and Host CrossDesk Server on Sealos

CrossDesk Server is the self-hosted signaling, device authentication, and TURN relay service for the CrossDesk remote desktop ecosystem. This template deploys the server, Coturn relay, SQLite persistence, encrypted WebSocket signaling, and the web admin dashboard on Sealos Cloud.

![CrossDesk Screenshot](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crossdesk/website-screenshot.webp)

## About Hosting CrossDesk Server

CrossDesk connects desktop, mobile, and browser clients through a self-hosted signaling server. The server handles device registration, password-based access, presence, remote-session negotiation, and short-lived TURN credentials. The bundled Coturn sidecar provides STUN and TURN relay paths when direct peer-to-peer connectivity is unavailable.

The Sealos template preserves the upstream single-server topology. One StatefulSet runs the CrossDesk signaling process and Coturn sidecar, while a 1 GiB persistent volume stores the SQLite database, generated certificates, shared secrets, and logs. A one-shot Job allocates four consecutive NodePorts for two UDP relay ports plus signaling and TURN traffic, then updates the running services.

Sealos provides a public HTTPS hostname and managed certificate for the admin dashboard, status API, and WebSocket signaling endpoint. The template generates the TURN shared secrets on first start and keeps them across restarts.

## Common Use Cases

- **Private Remote Support**: Host the connection service for your own CrossDesk devices and support sessions.
- **Cross-Platform Device Access**: Connect Windows, macOS, Linux, mobile, and browser clients through one self-hosted endpoint.
- **Restricted Network Environments**: Use bundled TURN over UDP or TCP when direct peer connections fail.
- **Small Team Administration**: Review online devices, active sessions, device activity, risk controls, and announcements from the admin dashboard.
- **Self-Hosted Operations**: Keep device metadata and session state in a persistent volume under your control.

## Dependencies for CrossDesk Server Hosting

The template includes the server runtime, Coturn, SQLite storage, internal TLS certificate generation, persistent storage, and public ingress routing.

### Deployment Dependencies

- [CrossDesk Website](https://www.crossdesk.cn/en/) - Product overview and downloads
- [CrossDesk Server Repository](https://github.com/kunkundi/crossdesk-server) - Server source and release notes
- [Self-Hosting Guide](https://github.com/kunkundi/crossdesk-server/blob/main/docs/DEPLOYMENT_EN.md) - Port, TURN, and client configuration details
- [Admin Guide](https://github.com/kunkundi/crossdesk-server/blob/main/docs/ADMIN_EN.md) - Dashboard and risk-control documentation

### Implementation Details

**Architecture Components:**

- **CrossDesk Server**: Handles secure WebSocket signaling, device identity, presence, session negotiation, status APIs, and the admin dashboard.
- **Coturn Relay**: Provides STUN and TURN over UDP and TCP with dynamically generated credentials.
- **SQLite**: Stores devices, presence, session state, activity data, and risk-control records on the persistent volume.
- **Init Container**: Creates persistent TURN secrets and the internal TLS certificate used by the signaling process.
- **Network Allocation Job**: Selects four consecutive free NodePorts and applies the two-port TURN media range to the running workload.
- **Persistent Volume**: Provides 1 GiB of storage for `/var/lib/crossdesk` and the application log directory.

**Public Endpoints:**

- The generated application URL serves `/admin`, `/api/*`, `/stats`, and WebSocket signaling over HTTPS on port 443.
- Coturn uses a `tcp.<cloud-domain>` hostname and the NodePorts allocated by the template.
- The dashboard is available at `https://<your-app-host>/admin`.

**Resources:**

- CrossDesk, init, and network-allocation containers: verified `500m` CPU and `128Mi` memory limits, with `50m` CPU and `12Mi` memory requests.
- Coturn sidecar: verified `200m` CPU and `128Mi` memory limits, with `50m` CPU and `12Mi` memory requests.
- Persistent storage: `1Gi`.

**Administration:**

- Admin sessions are held in memory for up to eight hours.
- Restarting the server requires administrators to sign in again.
- Device data and generated secrets remain on persistent storage across restarts.

**License Information:**

CrossDesk Server is licensed under the [GNU Lesser General Public License v3.0](https://github.com/kunkundi/crossdesk-server/blob/main/LICENSE).

## Why Deploy CrossDesk Server on Sealos?

Sealos is an AI-assisted Cloud Operating System built on Kubernetes that unifies application deployment, scaling, and day-2 operations. By deploying CrossDesk Server on Sealos, you get:

- **One-Click Deployment**: Deploy the signaling server and TURN relay without assembling Kubernetes manifests.
- **Public HTTPS and WSS Access**: Reach the dashboard and signaling endpoint through a managed public hostname.
- **Persistent State Included**: Keep SQLite data, generated secrets, and certificates across workload restarts.
- **Canvas-Based Operations**: Inspect services and edit settings through Canvas, the AI dialog, and resource cards.
- **Resource-Efficient Defaults**: Start with the lowest verified Sealos resource tier for this workload.
- **Kubernetes Foundation**: Benefit from container orchestration, health probes, and declarative storage while using the Sealos interface.
- **Pay-As-You-Go Resources**: Adjust CPU, memory, and storage as your usage grows.

Deploy CrossDesk Server on Sealos and give your remote desktop clients a dedicated connection service.

## Deployment Guide

1. Open the [CrossDesk Server template](https://sealos.io/products/app-store/crossdesk) and click **Deploy Now**.
2. Configure the administrator credentials:
   - `admin_username`: dashboard username; the default is `admin`.
   - `admin_password`: a unique password with at least 12 characters.
3. Wait for deployment to complete, typically 2-3 minutes. After deployment, you will be redirected to Canvas. For later changes, use the AI dialog or the relevant resource cards.
4. Open the generated CrossDesk Server application URL. The template opens `/admin`.
5. Sign in with the `admin_username` and `admin_password` entered during deployment.
6. In each CrossDesk client, open **Settings → General → Self-Hosted Config**, enter the generated application hostname and signaling port `443`, then enable and save the configuration.
7. Connect both remote-desktop peers to the same server and complete the normal device pairing or password flow in the client.

The first deployment can take slightly longer while the network-allocation Job assigns TURN ports and the StatefulSet restarts with the final configuration.

## Login and Registration

CrossDesk Server uses one administrator account supplied through template inputs. The server has no self-service user registration and no public signup page.

- **Admin URL**: `https://<your-app-host>/admin`
- **Username**: the `admin_username` value entered during deployment
- **Password**: the `admin_password` value entered during deployment
- **Session lifetime**: up to eight hours; a server restart ends all admin sessions

The admin dashboard provides the overview, device presence, active sessions, data management, risk controls, announcements, and server information.

To change the administrator password after deployment, open the StatefulSet resource card in Canvas, update the `ADMIN_PASSWORD` environment variable, and restart the workload. Update `ADMIN_USERNAME` in the same way when changing the account name.

## Client Configuration

CrossDesk clients use the public application hostname for WSS signaling:

- **Signaling host**: `<your-app-host>`
- **Signaling port**: `443`
- **Scheme**: `wss://`

Use port `443` with the generated public hostname. The template's internal self-signed certificate protects the connection from the ingress controller to the pod, while clients connect through the Sealos-managed HTTPS endpoint.

The server sends STUN and TURN endpoints with temporary credentials during client login and session setup. The Coturn hostname uses `tcp.<cloud-domain>`, and the relay ports come from the Service allocation. Review the generated Service in Canvas when troubleshooting relay connectivity.

## Configuration

After deployment, you can manage the application through:

- **Canvas AI Dialog**: Describe the configuration or resource change you need.
- **Resource Cards**: Inspect the StatefulSet, Service, Ingress, Job, and persistent volume.
- **Admin Dashboard**: Manage devices, active sessions, activity data, and access restrictions.

### Input Parameters

- **`admin_username`**: Administrator username for `/admin`. The default is `admin`.
- **`admin_password`**: Administrator password for `/admin`. Use a unique value with at least 12 characters.

### Persistent Data

The 1 GiB volume stores:

- SQLite database: `/var/lib/crossdesk/db/crossdesk-server.db`
- Generated certificates and TURN secrets: `/var/lib/crossdesk`
- Application and Coturn logs: `/var/log/crossdesk`

Back up the persistent volume before major upgrades or administrative cleanup operations.

## Scaling

Keep the StatefulSet at one replica. CrossDesk Server uses local SQLite state and allocates a fixed NodePort range for one Coturn instance, so multiple replicas would require a shared database and coordinated TURN allocation.

The template allocates exactly two UDP relay ports and supports up to two simultaneous TURN relay allocations. Keep this relay port limit fixed.

To support more devices or non-relay traffic:

1. Open the Canvas for your deployment.
2. Select the CrossDesk StatefulSet resource card.
3. Raise CPU and memory limits based on measured demand.
4. Apply the change and monitor startup probes, connection counts, and memory usage in the dashboard and logs.

## Troubleshooting

### The Admin Page Returns 503

Verify that both `ADMIN_USERNAME` and `ADMIN_PASSWORD` are non-empty. The dashboard enables when both values are present.

### Login Fails

Use the exact username and password supplied during deployment. Five failed attempts from one source, or 20 across all sources within 15 minutes, trigger a temporary login cooldown.

### A Client Cannot Connect

Use the generated public hostname with port `443`. Confirm that both clients point to the same server and that the Ingress and StatefulSet are ready.

### Media Traffic Fails

Inspect the CrossDesk Service in Canvas and confirm that the TURN and relay NodePorts are present. Check the Coturn log at `/var/log/crossdesk/coturn/turn.log` and verify that both peers can reach the public TURN hostname.

### The Network Allocation Job Fails

Open the `<app-name>-network` Job logs in Canvas. The Job requires its ServiceAccount and RoleBinding to read and patch the Service and StatefulSet and to recreate the CrossDesk pod.

### Admin State Is Lost After a Restart

Admin sessions are intentionally stored in memory. Sign in again after any server restart. Device and session records remain in SQLite on the persistent volume.

### Getting Help

- [CrossDesk Server Documentation](https://github.com/kunkundi/crossdesk-server/tree/main/docs)
- [CrossDesk GitHub Issues](https://github.com/kunkundi/crossdesk-server/issues)
- [Sealos Discord](https://discord.gg/wdUn538zVP)

## Additional Resources

- [CrossDesk Product Website](https://www.crossdesk.cn/en/)
- [CrossDesk Server Releases](https://github.com/kunkundi/crossdesk-server/releases)
- [CrossDesk Desktop Source](https://github.com/kunkundi/crossdesk)

## License

This Sealos template is provided under the repository license policy of the Sealos templates project. CrossDesk Server itself is licensed under the GNU Lesser General Public License v3.0.
