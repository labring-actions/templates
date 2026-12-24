# Deploy and Host Homelable on Sealos

Homelable is a self-hosted homelab visualizer for mapping network topology, documenting devices, scanning subnets, and monitoring service status. This Sealos template runs Homelable `3.8.0` with a React frontend, FastAPI backend, persistent SQLite storage, deployment-provided administrator credentials, public HTTPS access, and a 1Gi data volume.

![Homelable network topology](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/homelable/website-screenshot.webp)

## About Hosting Homelable

Homelable gives infrastructure owners one canvas for network diagrams, racks, devices, documentation, and live status. Nodes can represent routers, switches, servers, Proxmox hosts, VMs, containers, NAS systems, access points, IoT devices, and Zigbee or Z-Wave equipment. Device details, links, status checks, and documentation stay attached to the topology.

This template runs one StatefulSet with two containers. The backend serves the FastAPI API, SQLite database, scanner, scheduler, and status checks on port `8000`. The frontend runs an nginx server on port `80`, serves the React application, and proxies `/api`, WebSocket, OpenAPI, and documentation routes to the backend. The Service exposes the frontend, and the Ingress publishes it over HTTPS.

Administrator credentials come from deployment inputs. Startup reads the initial password from the runtime ConfigMap, converts it to a bcrypt hash, and then launches uvicorn. The database and uploaded media live under `/app/data` on a 1Gi ReadWriteOnce volume, so the administrator account, canvases, device inventory, documentation, settings, and media persist across Pod restarts.

The scanner uses `nmap` and therefore inspects destinations reachable from the cluster network. A workspace can scan a private subnet when routing, VPN, or peering connects that subnet to the cluster. Manual node entry, imports, canvas editing, inventory management, and status checks remain available for devices with reachable IP addresses.

## Common Use Cases

- **Homelab topology**：Map routers, switches, hypervisors, containers, storage, and wireless devices on one interactive canvas.
- **Device inventory**: Keep IP addresses, hostnames, services, types, notes, and status in a searchable inventory.
- **Network discovery**: Scan CIDR ranges, review discovered hosts, and approve them as canvas nodes.
- **Operations documentation**: Store runbooks, incidents, network plans, and device pages beside the diagram.
- **Service monitoring**: Check ping, HTTP, HTTPS, TCP, SSH, Prometheus, or health endpoints and view live online and offline totals.

## Dependencies for Homelable Hosting

- A Sealos workspace with one 1Gi ReadWriteOnce volume for SQLite and uploaded media.
- Network access to `ghcr.io` for the `homelable-backend` and `homelable-frontend` images.
- A CIDR range reachable from the cluster for network scanning, or manual device entry for remote networks.
- Network reachability from the backend to each monitored host and service.
- A modern browser for the canvas, inventory, scan history, documentation, and settings pages.

### Deployment Dependencies

- [Homelable website](https://homelable.net/) - Product overview, screenshots, and feature tour
- [Homelable Docker installation guide](https://github.com/Pouzor/homelable/blob/main/INSTALLATION.md) - Container images, environment variables, networking, and upgrade guidance
- [Homelable features](https://github.com/Pouzor/homelable/blob/main/FEATURES.md) - Canvas, inventory, imports, monitoring, and documentation workflows
- [Homelable environment reference](https://github.com/Pouzor/homelable/blob/main/.env.example) - Authentication, scanner, status checker, and optional integration settings
- [Homelable GitHub repository](https://github.com/Pouzor/homelable) - Source code and issue tracker
- [Homelable v3.8.0 release](https://github.com/Pouzor/homelable/releases/tag/v3.8.0) - Release notes for the deployed version
- [Homelable issues](https://github.com/Pouzor/homelable/issues) - Support and bug reports
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Homelable StatefulSet**: One Pod runs the backend and frontend containers on the same network namespace.
- **Backend container**: Runs `ghcr.io/pouzor/homelable-backend:3.8.0`, launches FastAPI with uvicorn on port `8000`, and manages SQLite, scanning, status checks, scheduled jobs, and the REST API.
- **Frontend container**: Runs `ghcr.io/pouzor/homelable-frontend:3.8.0`, serves the React application with nginx on port `80`, and proxies API and WebSocket traffic to `127.0.0.1:8000`.
- **Runtime ConfigMap**: `${{ defaults.app_name }}-env` stores `AUTH_USERNAME`, `AUTH_PASSWORD`, the generated `SECRET_KEY`, local authentication mode, the SQLite path, CORS origin, scanner ranges, and the 60-second status-check interval.
- **Startup script ConfigMap**: `${{ defaults.app_name }}` mounts `start.sh` at `/opt/homelable/start.sh`. The backend wrapper executes that script, which converts the initial password to a bcrypt hash before starting uvicorn.
- **Application volume**: A 1Gi ReadWriteOnce volume named `vn-appvn-data` mounts at `/app/data` and stores `homelab.db` plus uploaded media.
- **Service**: ClusterIP port `80` targets the frontend HTTP port and provides a stable internal endpoint.
- **Ingress**: The root Ingress publishes the generated Sealos hostname over HTTPS, allows 32 MB request bodies, and sets 300-second proxy timeouts for WebSocket traffic.
- **App entry**: A Sealos dashboard link opens the generated public HTTPS address.
- **Health probes**: The backend probes `/api/v1/health` on port `8000`; the frontend probes `/` on port `80`. Startup, readiness, and liveness checks keep the Pod gated until both services respond.

**Configuration:**

- **Backend image**: `ghcr.io/pouzor/homelable-backend:3.8.0`
- **Frontend image**: `ghcr.io/pouzor/homelable-frontend:3.8.0`
- **Backend port**: `8000`, named `api`; exposed through the frontend nginx proxy.
- **Frontend port**: `80`, named `http`; published by the Service and Ingress.
- **Public URL**: `CORS_ORIGINS` is set to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Administrator username**: Required input `admin_username`; the template default is `admin`.
- **Administrator password**: Required input `admin_password`; use at least 12 characters.
- **Scanner ranges**: Required input `scanner_ranges` as a JSON array; the default is `["192.168.1.0/24"]`.
- **Session secret**: Generated by `${{ random(64) }}` and preserved in the runtime ConfigMap.
- **Database**: SQLite at `/app/data/homelab.db`.
- **Uploads**: Stored below `/app/data` on the same persistent volume.
- **Status checker**: Runs every 60 seconds by default.
- **Ingress body limit**: 32 MB.
- **Persistent storage**: 1Gi ReadWriteOnce at `/app/data`.
- **Runtime security**: The Pod uses `RuntimeDefault` seccomp and drops all Linux capabilities. The scanner runs as a non-root process and uses `nmap`'s TCP connect behavior when raw sockets are unavailable.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Homelable backend | 100m | 1 | 51Mi | 512Mi | Shared 1Gi |
| Homelable frontend | 50m | 200m | 12Mi | 128Mi | None |

The final deployment reached `2/2` Ready with zero restarts. The administrator logged in through the public HTTPS address, saved a canvas with 11 devices and diagram annotations, opened the 11-device inventory, completed a scan entry in Scan History, and viewed live online and offline totals. A Pod restart preserved the account session, canvas, inventory, and scan history. The test scan completed in about 4 seconds and returned zero hosts because the configured `192.168.1.0/24` range was unreachable from the cluster; the saved canvas and inventory still exercised the full review and persistence paths.

## Why Deploy Homelable on Sealos?

- **One-click topology workspace**: Deploy the frontend, backend, authentication, storage, HTTPS route, and App entry together.
- **Durable homelab records**: Keep canvases, inventory, documentation, and settings in one persistent volume.
- **Browser-based operations**: Use any modern browser to manage the topology and inspect service status.
- **Kubernetes visibility**: Check logs, health, CPU, memory, and storage from Sealos Canvas.
- **Resource control**: Start from the validated profile and raise CPU, memory, or storage as inventories grow.
- **Pay-as-you-go capacity**: Match resources to the number of devices and the frequency of scans and checks.

## Deployment Guide

1. Open the [Homelable template](https://sealos.io/products/app-store/homelable) and click **Deploy Now**.
2. Set the administrator username and a strong administrator password.
3. Set `scanner_ranges` to one or more CIDR ranges reachable from the cluster, for example `["10.0.0.0/24"]`.
4. Keep the generated application name and hostname, review the 1Gi persistent volume, then start deployment.
5. Wait 2-3 minutes for the StatefulSet, PVC, Service, Ingress, and TLS certificate to become ready.
6. Open the generated URL, enter the administrator username and password, and sign in.
7. Review the starter canvas, then use **Add Node**, **Add Zone**, or **Add Text** to build the topology.
8. Click **Save Canvas** after editing, then open **Device Inventory** to review the device records.
9. Open **Scan Network** to scan the configured ranges or enter an override for the current run.
10. Open **Scan History** to inspect scan status, duration, ranges, and discovered device counts.

### Login and Access

The public URL opens the Homelable login page. Use the `admin_username` and `admin_password` values supplied during deployment. The template default username is `admin`; the password is required and should contain at least 12 characters.

The backend hashes the initial password with bcrypt before starting uvicorn. Existing sessions remain valid across a Pod restart because `SECRET_KEY` is stored in the runtime ConfigMap. To rotate the password, update `AUTH_PASSWORD` in the `${{ defaults.app_name }}-env` ConfigMap and restart the StatefulSet so the backend generates a new hash.

## Using Homelable

The starter canvas supports device nodes, zones, groups, text annotations, links, themes, exports, and multiple canvases. Click **Save Canvas** after changes; saves are explicit. Device Inventory shows every node and imported device with search, source filters, type filters, services, and hidden-device controls.

Use **Scan Network** to submit a CIDR range for the current scan. The backend records the run in Scan History and adds discoveries to the review flow. Use **Settings** to inspect scan configuration, status-check settings, themes, and optional integrations. The sidebar totals show online, offline, and unknown statuses and update from the status checker.

## Scaling

The template runs one StatefulSet replica because the SQLite database and uploaded media share one ReadWriteOnce volume. Both frontend and backend containers live in that Pod, so they scale together and keep a simple local `127.0.0.1:8000` proxy path.

Raise backend memory when large inventories, documentation search, or scan processing approach `512Mi`. Raise backend CPU when concurrent scans or many status checks produce sustained throttling. The frontend stays within a small static-site footprint; raise its limits only when request concurrency grows beyond the tested profile.

Expand the 1Gi volume from the Sealos resource card as device count, documentation versions, uploaded floor plans, and scan history grow. Running multiple application replicas requires shared database storage and a coordinated scheduler; the current template provides the tested single-replica model.

## Troubleshooting

### Login fails after a password change

Confirm the `AUTH_PASSWORD` value exists in the `${{ defaults.app_name }}-env` ConfigMap, then restart the StatefulSet. The backend reads the password during container startup and produces the bcrypt hash before uvicorn starts. Verify the signed-in username matches `AUTH_USERNAME`.

### Network scans return zero devices

Confirm the CIDR range is routable from the cluster. Cloud workspaces commonly cannot reach a home `192.168.x.x` network without VPN, peering, or a routed subnet. Enter a reachable range in the Scan Network dialog and review the Scan History entry for status, duration, and discovered count.

### Canvas changes disappear after a reload

Click **Save Canvas** after moving nodes, editing devices, or adding links. Confirm the `vn-appvn-data` PVC is Bound and the StatefulSet mounts it at `/app/data`. Preserve the volume when replacing or upgrading the workload.

### The UI returns API errors

Check that both containers report Ready. The frontend proxies `/api`, `/ws`, `/docs`, `/redoc`, and `/openapi.json` to `127.0.0.1:8000`; the backend health endpoint is `/api/v1/health`. Review frontend nginx logs and backend uvicorn logs from Sealos Canvas.

### Every device shows as offline

Confirm the monitored IPs and ports are reachable from the cluster. Open Settings and review the status-check interval and enabled checks. For remote networks, establish routing or VPN connectivity before relying on live status totals.

### Getting Help

- [Homelable installation guide](https://github.com/Pouzor/homelable/blob/main/INSTALLATION.md)
- [Homelable environment reference](https://github.com/Pouzor/homelable/blob/main/.env.example)
- [Homelable issues](https://github.com/Pouzor/homelable/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Homelable is licensed under the [MIT License](https://github.com/Pouzor/homelable/blob/main/LICENSE). This Sealos template is an independent deployment definition distributed under the templates repository license.
