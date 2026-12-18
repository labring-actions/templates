# Deploy and Host SolidCraft on Sealos

SolidCraft is an open-source parametric 3D CAD application for the browser, desktop, and scripting. This Sealos template serves the official `solidcraft-web` 0.67.1 build as a single-replica static Nginx Deployment behind a managed HTTPS Ingress, with designs stored in each visitor's browser.

![SolidCraft official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/solidcraft/website-screenshot.webp)

## About Hosting SolidCraft

SolidCraft compiles to WebAssembly and runs entirely in the visitor's browser. The pinned `ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2` image serves the static application from `/srv/solidcraft/` with unprivileged Nginx on port `8080`. A ConfigMap supplies the top-level Nginx process configuration, the Deployment runs one hardened container, and a ClusterIP Service and TLS Ingress publish the generated HTTPS hostname.

All CAD computation, file handling, and persistence happen locally in the browser. Designs saved through the application are written to the origin-private OPFS filesystem, and local exports download through the browser's normal file flow. The Pod needs no backend API, database, cache, object storage bucket, account system, init job, or persistent volume.

Live Sealos validation on 2026-12-19 confirmed HTTP 200 on `/` and `/build.json`, byte-range support with HTTP 206 for the WebAssembly payload, and HTTP 404 for a missing asset. The browser created a `40 × 30 × 15 mm` box with a closed solid result, 6 planar faces, 12 edges, 8 vertices, and an `18000 mm³` volume, saved it to `/opfs/solidcraft-final-qa.sc`, reloaded the page, and reopened the file with the same geometry and bounding box. The first remote browser load transferred about `101.5 MB` of WebAssembly, decoded about `259.6 MB`, and completed in about `205` seconds; subsequent visits reuse the browser's cached application and service worker.

## Common Use Cases

- **Mechanical part design**: Build editable parts from constrained sketches, extrusions, revolves, sweeps, lofts, fillets, shells, holes, threads, and patterns.
- **Sheet-metal and fabrication work**: Create flanges, hems, tabs, and bend deductions, unfold flat patterns, and export DXF for cutting.
- **Product assemblies**: Combine parts with joints, gears, and cams, run motion studies and interference checks, and generate exploded views and bills of materials.
- **Engineering drawings and rendering**: Produce multi-view drawings with dimensions and balloons, or render product images with materials, studio lighting, and HDR environments.
- **Education and quick reviews**: Share a URL so students or reviewers can open a sample or a design immediately in a modern browser with local browser storage.
- **Automation and plugin workflows**: Drive the same command engine from the browser command API, the desktop MCP server, the CLI, or sandboxed WebAssembly plugins.

## Dependencies for SolidCraft Hosting

- A Sealos workspace able to schedule the single validated container at `1` CPU and `128Mi` memory limits, with `100m` CPU and `12Mi` memory requests.
- A modern browser with WebAssembly, WebGL2 or WebGPU, and origin-private file storage support for browser saves.
- A public HTTPS endpoint so the browser treats the site as a secure context and grants OPFS storage access; the Sealos Ingress provides the managed hostname and TLS certificate.
- Enough browser cache and local disk space for the roughly `101.5 MB` initial transfer and `259.6 MB` decoded WebAssembly payload, plus space under the browser profile for saved designs and exports.
- Network access from the visitor's browser to the generated HTTPS hostname for the initial static download and later service-worker updates. The running container needs no outbound network access.
- No external database, Redis, object storage, message queue, or persistent volume. The template creates a stateless static web workload only.

### Deployment Dependencies

- [SolidCraft official website](https://solidcraft.io/) - Product overview, downloads, and browser entry point.
- [SolidCraft documentation](https://docs.solidcraft.io/) - User guide, feature reference, scripting, formats, and self-hosting instructions.
- [SolidCraft GitHub repository](https://github.com/tangency-labs/solidcraft) - Source code, command reference, plugin runtime, and issue tracker.
- [Self-hosting with Docker guide](https://docs.solidcraft.io/guide/getting-started.html#self-hosting-with-docker) - Official container and reverse-proxy guidance.
- [Official Dockerfile](https://github.com/tangency-labs/solidcraft/blob/main/packaging/docker/Dockerfile) - Static site build and unprivileged Nginx runtime definition.
- [Official Docker Compose file](https://github.com/tangency-labs/solidcraft/blob/main/packaging/docker/compose.yaml) - Upstream container contract for port `8080`, read-only runtime, and dropped capabilities.
- [SolidCraft web container image](https://github.com/tangency-labs/solidcraft/pkgs/container/solidcraft-web) - Published `solidcraft-web` image used by this template.
- [SolidCraft v0.67.1 release](https://github.com/tangency-labs/solidcraft/releases/tag/v0.67.1) - Release matching the pinned image digest.
- [SolidCraft support and issues](https://github.com/tangency-labs/solidcraft/issues) - Upstream bug reports and feature requests.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/solidcraft`)**: Defines the SolidCraft title, official website, GitHub repository, English and Chinese descriptions, icon, website screenshot, README links, and generated `app_name` and `app_host` defaults.
- **Deployment (`${{ defaults.app_name }}`)**: Runs one fixed replica with `revisionHistoryLimit: 1` and Launchpad minimum and maximum replicas fixed to `1`. The Pod disables ServiceAccount token mounting and runs as UID/GID `101:101` with `fsGroup: 101`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **SolidCraft container (`${{ defaults.app_name }}`)**: Runs the pinned `ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2` image with `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped. It serves the static WASM application on named port `http` at `8080/tcp`.
- **ConfigMap (`${{ defaults.app_name }}`)**: Stores the top-level Nginx configuration under `vn-etcvn-nginxvn-nginxvn-conf`, mounted read-only at `/etc/nginx/nginx.conf`. It sets one worker process, sends logs to stdout and stderr, places the pid and temporary directories under `/dev/shm`, and includes `/etc/nginx/conf.d/*.conf` from the image.
- **Application Service (`${{ defaults.app_name }}`)**: A ClusterIP Service exposes `80/tcp` as named port `http` and forwards to container port `8080/tcp` with matching `app` and `cloud.sealos.io/app-deploy-manager` labels.
- **Root Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<Sealos domain>` with the managed wildcard TLS secret, HTTP-to-HTTPS redirect, a `32m` request body limit, 64k header and proxy buffers, 300-second proxy read and send timeouts, and a 30-day cache rule for JS, CSS, GIF, JPEG, and PNG responses.
- **Sealos App entry (`${{ defaults.app_name }}`)**: A `link` App named `SolidCraft` opens the generated HTTPS root URL from Launchpad, Sealos Desktop, and Canvas.
- **Runtime inventory**: One Template CR, one ConfigMap, one Deployment with one container, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no init container, sidecar, Job, PVC, database, cache, object storage bucket, Secret input, or additional public Service.

**Configuration:**

- **Image and ports**: `ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2` with `imagePullPolicy: IfNotPresent`. Nginx listens on container port `8080/tcp`; the Service exposes `80/tcp` to the Ingress.
- **Public host and TLS**: The Ingress host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` and uses `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`. The App entry points to `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`. The default `app_host` uses `solidcraft-${{ random(8) }}`.
- **Static content and caching**: The image serves `/srv/solidcraft/` with `try_files $uri $uri/ =404`, gzip for application assets, revalidation for the app shell, and immutable one-year caching for content-hashed assets. The Ingress adds a 30-day public cache policy for matching JS, CSS, GIF, JPEG, and PNG paths.
- **Request handling**: The Ingress permits request bodies up to `32m`, uses 64k request and proxy buffers, enables TLS redirects, and sets 300-second proxy read and send timeouts.
- **Nginx runtime configuration**: The ConfigMap runs `worker_processes 1`, logs access and errors to stdout or stderr, sets `pid /dev/shm/nginx.pid`, and directs proxy, client-body, FastCGI, uWSGI, and SCGI temporary paths to `/dev/shm`. `NGINX_ENTRYPOINT_QUIET_LOGS=1` keeps the read-only filesystem startup quiet.
- **Security context**: The Pod runs non-root as UID/GID `101:101` with `RuntimeDefault` seccomp, no ServiceAccount token, no privilege escalation, a read-only root filesystem, and an empty capability set.
- **Health probes**: Startup and readiness call `GET /` on named port `http` every 5 seconds with a 5-second timeout and failure thresholds of `30` and `3`. Liveness calls `GET /` every 20 seconds with a 5-second timeout and failure threshold `3`.
- **Inputs and credentials**: The template exposes no runtime inputs beyond the generated `app_name` and `app_host` defaults, and it defines no Secrets or credential values. The application has no login layer.
- **Persistence and browser behavior**: No PVC or volume is mounted on the server. Designs saved in SolidCraft reside in the visitor's origin-private OPFS storage, scoped to the generated HTTPS hostname and browser profile. Client-side exports can be saved to local files.
- **Timezone and first boot**: No `TZ` variable is set; container Nginx access logs use UTC timestamps. The container starts immediately from the baked static site, needs no bootstrap download or job, serves `/` after the image is present, and keeps all application state outside the Pod.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SolidCraft web container | 100m | 1 | 12Mi | 128Mi | None; static image with read-only root filesystem |

Live Sealos tuning on 2026-12-19 first tested a `500m` CPU limit with `128Mi` memory over `87.81` seconds. The sample peaked at `0.2374` CPU cores and `8.07Mi` working memory, with `17/41` CFS periods throttled (`41.46%`), above the `10%` acceptance ceiling. Raising the CPU limit to `1` removed the throttling while keeping `128Mi` memory. An initial `71.76`-second sample at `1` CPU / `128Mi` recorded a `0.1572`-core CPU peak, `11.96Mi` memory peak, `0/46` throttled CFS periods, zero OOM kills, zero restarts, and continuous readiness.

The final `69.16`-second stability run at `1` CPU / `128Mi` collected 20 samples after the browser and save/reopen checks. It recorded a `0.0093`-core CPU peak, `7.95Mi` memory peak, `0/52` throttled CFS periods (`0%`), zero OOM kills, zero restarts, all samples Ready, and zero sampling errors. The container logs contained only normal static asset responses and health probes. Requests are set to the Sealos ladder values `100m` CPU and `12Mi` memory, with `1` CPU and `128Mi` memory as the validated limits.

## Why Deploy SolidCraft on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It packages the compute, networking, and operations needed to publish SolidCraft in one workflow:

- **One-Click Deployment**: Launch the pinned static web image, ConfigMap, Service, TLS Ingress, and App entry from a single template.
- **Managed Kubernetes foundation**: Run the workload on managed Kubernetes resources and inspect Deployment status, Pods, Services, events, and logs from Sealos Canvas.
- **Automatic public HTTPS**: Obtain a certificate-backed hostname required for browser OPFS saves and service-worker features without configuring a separate ingress controller.
- **Persistent browser-side designs**: Keep CAD files in each user's origin-private browser storage across Pod restarts and image upgrades, with no server-side database or PVC to maintain.
- **Pay-as-you-go resources**: Start from the measured `100m / 12Mi` request profile and adjust CPU or memory from the resource card as traffic changes.
- **Canvas, AI dialog, and resource cards**: Review the stateless resource set, read logs, and resize the container interactively in one console.

## Deployment Guide

1. Open the [SolidCraft template](https://sealos.io/products/app-store/solidcraft) and click **Deploy Now**.
2. Confirm the generated application name and public host, leave the defaults unchanged, and submit the deployment.
3. A typical deployment completes in 2-3 minutes after the image is available. Inspect Canvas for the Deployment, Pod, ConfigMap, Service, Ingress, and App resources.
4. Wait for the Pod to report `1/1 Running` with zero restarts. The container runs as UID/GID `101:101` with a read-only root filesystem and requires no init job or PVC.
5. Open the generated HTTPS address or the SolidCraft App card. The first load downloads and decodes the WebAssembly application; allow roughly three to four minutes on a slow connection before the editor appears.
6. Create a new design, draw a rectangle sketch, constrain its dimensions, extrude it into a solid, and inspect its mass properties. The live validation created a `40 × 30 × 15 mm` box with volume `18000 mm³`, 6 planar faces, 12 edges, and 8 vertices.
7. Save the design to browser storage with **File → Save** or **Save As**. Reload the page, reopen the saved design, and confirm that the volume, bounding box, and timeline remain intact.
8. Export a backup copy to the local computer in `.sc`, STEP, STL, or 3MF format before testing browser storage cleanup or changing the hostname.
9. Review the Pod logs for steady `200` responses on `/` and `/build.json`, then delete temporary designs and unused test deployments.

## Access and Browser Storage

The public entry point is `https://<app_host>.<Sealos domain>/`. SolidCraft has no username/password account system, signup flow, default administrator password, API key, or password recovery path. Anyone who can reach the hostname can use the editor, and the server stores no user designs.

1. Open the generated HTTPS address or click the SolidCraft App card. The static application loads directly with no login screen.
2. Create or edit a design. Browser saves use origin-private OPFS storage tied to the exact scheme, hostname, and browser profile.
3. In the live validation, saving to `/opfs/solidcraft-final-qa.sc` and reloading the page allowed the file to reopen as `solidcraft-final-qa` with `dirty=false`, `18000 mm³` volume, and the same bounding box.
4. Use **File → Save As** and export commands to keep durable backups on local storage. Clearing site data, using a private window, switching browsers or devices, or changing the hostname creates a different storage scope and hides earlier browser-held designs.
5. Keep the managed HTTPS certificate active. OPFS requires a secure context; plain HTTP access on a LAN or remote host does not provide the same browser storage capability.

## Using SolidCraft

### Create and inspect a parametric part

Start a new design in millimetres or inches, choose a sketch plane, and draw geometry with dimensions and constraints. Finish the sketch, then apply an extrude, revolve, sweep, loft, fillet, shell, hole, or pattern feature. Each operation stays in the editable timeline, so changing a dimension or named parameter rebuilds dependent features.

The browser build also supports assemblies, sheet metal, 2D drawings, rendering, and import/export workflows described by the official documentation. Use **Tools** and **Inspect** in the ribbon to check solid validity, face and edge counts, bounding boxes, volume, surface area, and interference results.

### Save, reopen, and export designs

The application saves new designs as `.sc` containers, continues to open legacy `.solidcraft` files, and supports plain JSON imports. Browser saves stay in OPFS under the current HTTPS origin. Local exports and downloads let you move designs between machines or keep independent backups.

Official format coverage includes STEP, IGES, 3MF, STL, OBJ, glTF, and OpenUSD import/export, FreeCAD and Rhino import, URDF output for robotics, DXF flat patterns, and 2D drawing export to PDF, SVG, PNG, or DXF. Use a persistent local folder for important production designs and keep browser storage as a working cache.

### Browser command API

After the web app starts, `window.solidcraft` exposes the same command engine used by the desktop control channel and MCP server. For example, this browser-console snippet creates a solid and reads its measured geometry:

```js
await solidcraft.execute("solid.box", {
  length: 40,
  width: 30,
  height: 15,
  body_name: "QA Box"
});
const geometry = await solidcraft.inspect({ measure: true });
```

The validated call returned a closed solid with 6 planar faces, 12 edges, 8 vertices, and `18000 mm³` volume. Calls run inside the active browser tab and use the browser's virtual and OPFS filesystem permissions.

## Scaling

This template fixes the Deployment to one replica through `spec.replicas: 1` and Launchpad minimum and maximum replica annotations set to `1`. The workload is completely stateless: Nginx serves immutable static assets and stores nothing on the server. The single-replica default keeps the resource footprint minimal and matches the template's resource-card workflow. Extra replicas can be added only by changing or replacing the Deployment replica limits; because all replicas serve the same static image and keep no server state, multiple replicas behind one hostname remain compatible as long as the browser continues to use the same HTTPS origin.

Adjust capacity from the Sealos resource card in Canvas. The tested profile uses `100m` CPU and `12Mi` memory requests with `1` CPU and `128Mi` memory limits. The `500m` CPU tier produced `41.46%` CFS throttling during validation, so keep at least a `1` CPU limit for large WebAssembly downloads and concurrent requests. For heavier static concurrency, raise memory first if Nginx worker buffers grow, then increase CPU and watch CFS throttle counters, Pod restarts, readiness, and logs over a fresh 60-second window.

There is no PVC or object storage bucket to resize. Design storage grows inside each visitor's browser OPFS quota and local export destination. Manage capacity on the client by exporting and removing old designs, and keep browser origin data intact across upgrades so existing designs remain visible.

## Troubleshooting

### First load stays on the loading screen

The WebAssembly module is large. In the validated remote browser session, the first load transferred about `101.5 MB`, decoded about `259.6 MB`, and took about `205` seconds. Verify that `GET /` returns HTTP 200 and that the Pod is Ready, then allow the initial transfer to finish. A warm visit uses the browser cache and service worker, so later loads are faster.

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <pod-name> -c <app-name> --tail=200
curl -I https://<app-host>.<Sealos domain>/
```

### Designs disappear after clearing site data or changing the host

Browser saves live in OPFS scoped to the exact HTTPS origin. Clearing site data, browsing in a private window, switching browsers or computers, or redeploying under a different hostname hides earlier browser-held files. Return to the original hostname and browser profile, or restore from a local `.sc`, STEP, STL, 3MF, or JSON export.

### Saving or exporting fails in the browser

Confirm that the address uses HTTPS and that the browser allows site storage. Private browsing, strict storage blocking, a full browser profile, or disabled File System Access permissions can prevent local or OPFS writes. Free disk space, allow storage for the site, reload, and use the local export or download flow to preserve the design.

### The Pod stays unready or restarts

Inspect Pod events and container logs first. The container needs no database or init container, so startup issues usually come from image pull failure, an invalid ConfigMap mount, or an environment that removes writable `/dev/shm`. Confirm that the Pod uses UID/GID `101:101`, `/etc/nginx/nginx.conf` is mounted from the template ConfigMap, and `NGINX_ENTRYPOINT_QUIET_LOGS=1` is present.

```bash
kubectl describe pod -n <namespace> <pod-name>
kubectl logs -n <namespace> <pod-name> -c <app-name> --previous
```

### A missing asset returns HTTP 404 or an old build remains

The Nginx site uses `try_files $uri $uri/ =404`, so genuinely missing hashed files return HTTP 404. Confirm the requested path matches the current `build.json` and that the deployment uses the intended image digest. The app shell requires revalidation and hashed assets carry immutable cache headers; after an upgrade, reload once so the service worker refreshes its cached build.

### Official support

- [SolidCraft documentation](https://docs.solidcraft.io/)
- [SolidCraft GitHub issues](https://github.com/tangency-labs/solidcraft/issues)
- [SolidCraft releases](https://github.com/tangency-labs/solidcraft/releases)
- [Sealos documentation](https://sealos.io/docs)

## License

SolidCraft is available under the [MIT License](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-MIT) or the [Apache License 2.0](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-APACHE), at your option. Brand and icon artwork is covered separately by [LICENSE-BRAND](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-BRAND), and third-party component notices are listed in [ATTRIBUTION.md](https://github.com/tangency-labs/solidcraft/blob/main/ATTRIBUTION.md) and [THIRD-PARTY-LICENSES.txt](https://github.com/tangency-labs/solidcraft/blob/main/THIRD-PARTY-LICENSES.txt). This Sealos template follows the templates repository license.
