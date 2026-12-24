# Deploy and Host Chili3D on Sealos

Chili3D is an open-source, browser-native 3D CAD workspace that combines AI-assisted, parametric, and direct modeling in one document, viewport, and undo stack. This Sealos template serves the digest-pinned `0.8.0` release as one hardened static-web Deployment with a generated public HTTPS endpoint.

![Chili3D official homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/chili3d/website-screenshot.webp)

## About Hosting Chili3D

Chili3D compiles the OpenCascade geometry kernel to WebAssembly and renders the viewport with Three.js. Because all modeling runs inside the user's browser, the Sealos template needs no application database, cache, backend API, or persistent volume. The container only serves the compiled web bundle, the roughly 10.7 MB OpenCascade WebAssembly module, plugins, and static assets through an unprivileged Nginx process.

The template packages a digest-pinned build of upstream tag `0.8.0` at commit `e35a8eecba803a463698f2e49a7404f25c607ba5`. The build runs the official Dockerfile's `npm install && npm run build` stage and serves `dist/` with `nginxinc/nginx-unprivileged:1.29.8-alpine`, so the Pod runs as UID/GID `101` and listens on container port `8080`. A ClusterIP Service, root TLS Ingress, and Sealos App entry publish `https://<app-host>.<Sealos domain>`.

Live validation on 2026-12-22 loaded the deployed app in Chromium with WebGL, created a new document, built a cube, renamed it, changed its height from `402.57` to `600`, exported valid STEP and STL files, and re-imported the STEP file into a blank document. The fresh final rollout reached Ready in `6.14` seconds. A `97.33`-second cgroup observation during browser modeling and 40 concurrent static asset downloads recorded a peak of `0.0442` CPU cores and `34.32Mi` memory with `0/173` throttled CFS periods, zero OOM kills, and zero restarts.

The application stores documents locally in the browser's IndexedDB rather than on the Sealos Pod. The optional AI assistant calls an LLM endpoint directly from the browser with a user-supplied key, and the official `v0.8.0` page includes a Microsoft Clarity analytics script. The template installs no server-side AI relay or analytics backend.

## Common Use Cases

- **Personal parametric CAD**: Sketch constrained 2D profiles, extrude or revolve them, edit dimensions, and keep an editable feature tree in the browser.
- **Direct modeling and repair**: Import an existing STEP, IGES, BREP, or STL shape and reshape, fillet, chamfer, trim, offset, split, or boolean it without a feature history.
- **AI-assisted part design**: Connect an Anthropic or OpenAI-compatible model and describe dimensions, fillets, holes, booleans, materials, measurements, or exports in natural language.
- **Classroom and workshop workbenches**: Provide a zero-install CAD workspace reachable from any modern browser with WebAssembly and WebGL 2 support.
- **Private self-hosted delivery**: Serve a fixed, auditable Chili3D release from your own Sealos namespace without depending on the public demo site.

## Dependencies for Chili3D Hosting

- A Sealos namespace with capacity for one single-replica Deployment, one Pod, one ClusterIP Service, one TLS Ingress, and one App entry. The validated starting profile requests `50m` CPU and `12Mi` memory, with limits of `500m` CPU and `128Mi` memory.
- No persistent volume, external database, Redis, KubeBlocks Cluster, ObjectStorageBucket, Secret, or ConfigMap. The web container is stateless.
- A modern desktop browser with JavaScript, WebAssembly, WebGL 2, and IndexedDB enabled. Live browser validation used Chromium with hardware-accelerated WebGL.
- No mandatory deployment inputs. `app_name` and `app_host` both default to `chili3d-${{ random(8) }}`.
- Optional outbound HTTPS access from the user's browser to an Anthropic, OpenAI Completions, OpenAI Responses, or OpenAI-compatible endpoint when using the AI assistant. The Sealos Pod does not proxy model calls.
- An LLM provider API key supplied by the user for the AI assistant. Keys are session-scoped in the browser UI and never stored in the cluster or template.
- Client-side document capacity in the browser profile. Server-side storage remains empty, and the template has no PVC to grow.

### Deployment Dependencies

- [Chili3D official website](https://chili3d.com/) — Hosted product demo, feature tour, videos, and browser entry point.
- [Chili3D GitHub repository](https://github.com/xiangechen/chili3d) — Source code, packages, issues, discussions, and contribution guide.
- [Chili3D v0.8.0 README](https://github.com/xiangechen/chili3d/blob/0.8.0/README.md) — Feature overview, architecture, local development, and Docker instructions.
- [Official Dockerfile](https://github.com/xiangechen/chili3d/blob/0.8.0/Dockerfile) — Two-stage Node build and Nginx static-file image.
- [Official Docker Compose file](https://github.com/xiangechen/chili3d/blob/0.8.0/compose.yml) — Single-service build with port `8080`.
- [v0.8.0 release tag](https://github.com/xiangechen/chili3d/releases/tag/0.8.0) — Upstream source and release notes for the pinned build.
- [Chili3D license](https://github.com/xiangechen/chili3d/blob/0.8.0/LICENSE) — GNU Affero General Public License v3.0.
- [Chili3D GitHub discussions](https://github.com/xiangechen/chili3d/discussions) — Community questions, workflows, and modeling guidance.
- [Chili3D GitHub issues](https://github.com/xiangechen/chili3d/issues) — Upstream bug reports and support.
- [Sealos documentation](https://sealos.io/docs) — App Store, Canvas, Kubernetes, networking, and resource operations.

## Implementation Details

**Architecture Components:**

- **Template CR (`Template/chili3d`)**: Declares the Chili3D title, `https://chili3d.com` website, `xiangechen/chili3d` repository, author `xiangechen`, bilingual descriptions and README links, SVG icon, official-site screenshot, `tool` category, and generated `app_name` and `app_host` defaults.
- **Deployment (`${{ defaults.app_name }}`)**: Runs one replica with `deploy.cloud.sealos.io/minReplicas: "1"`, `deploy.cloud.sealos.io/maxReplicas: "1"`, `revisionHistoryLimit: 1`, and `terminationGracePeriodSeconds: 30`. It disables ServiceAccount token mounting and runs as non-root UID/GID `101:101` with `fsGroup: 101`, `fsGroupChangePolicy: OnRootMismatch`, and `RuntimeDefault` seccomp.
- **Application container (`${{ defaults.app_name }}`)**: Runs the digest-pinned Chili3D image with `allowPrivilegeEscalation: false` and all Linux capabilities dropped. Nginx listens on named container port `http` (`8080`) and serves the compiled web app and static assets. The container has no persistent mounts; Nginx temporary files remain on the ephemeral writable layer.
- **ClusterIP Service (`${{ defaults.app_name }}`)**: Exposes TCP port `80` named `http` and forwards traffic to the named container port `http` (`8080`).
- **Root TLS Ingress (`${{ defaults.app_name }}`)**: Publishes `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` with TLS secret `${{ SEALOS_CERT_SECRET_NAME }}`, HTTP-to-HTTPS redirect, `32m` request bodies, 64k header and client-body buffers, four 128k large header buffers, 300-second proxy read/send timeouts, and 30-day caching for JavaScript, CSS, GIF, JPEG, and PNG assets.
- **Sealos App entry (`${{ defaults.app_name }}`)**: Creates a `link` App named `Chili3D` with `displayType: normal`, the generated HTTPS URL, and the template icon.
- **Runtime inventory**: One Deployment, one application container, one ClusterIP Service, one TLS Ingress, and one App entry. The template creates no StatefulSet, PVC, Secret, ConfigMap, Job, CronJob, sidecar, database cluster, ObjectStorageBucket, or HorizontalPodAutoscaler.

**Configuration:**

- **Image and source**: `ghcr.io/yangchuansheng/chili3d:0.8.0@sha256:f9c979f1eb1dd337ae3fd239bbf964805289014a2f754ae915f21d53fbfd3341`, with `imagePullPolicy: IfNotPresent`. The build uses upstream tag `0.8.0` at commit `e35a8eecba803a463698f2e49a7404f25c607ba5`, runs the official Dockerfile build stage, and places `dist/` on `nginxinc/nginx-unprivileged:1.29.8-alpine`.
- **Generated names**: `app_name` and `app_host` both default to `chili3d-${{ random(8) }}`. The Service, Ingress, Deployment, and App use `${{ defaults.app_name }}`, and the Ingress host is `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`.
- **Runtime environment**: `TZ=Asia/Shanghai`. No databases, passwords, tokens, or API keys are injected into the Pod.
- **Ports and published routes**: Nginx listens on container port `8080`, the Service maps port `80` to `8080`, and the TLS Ingress publishes the root path `/`. Verified paths include `/` (HTTP `200`, `text/html`, `<title>Chili3D</title>`), `/main.js` (`560,250` bytes), `/index.css`, `/favicon.svg`, `/dbdfd306f73db9ae.wasm` (`10,678,493` bytes, `application/wasm`), `/videos.json`, and the bundled plugin manifests and scripts under `/plugins/`. A missing static path such as `/does-not-exist-qa.js` returns a normal Nginx HTTP `404`.
- **Health probes**: Startup, readiness, and liveness use `GET /` on port `http`. Startup runs every 5 seconds with timeout 3 and failure threshold 12; readiness runs every 10 seconds with timeout 3 and threshold 3; liveness runs every 30 seconds with timeout 3 and threshold 3.
- **Ingress behavior**: HTTP requests redirect to HTTPS. The Ingress accepts bodies up to `32m`, uses 300-second proxy read and send timeouts, configures 64k proxy and client-body buffers, and adds 30-day public caching headers for `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` files. WebAssembly files are served as `application/wasm`.
- **Browser storage and first-run behavior**: There is no server-side login, account table, default administrator, or environment-injected credential. The home page offers **New Document** and **Open Document**; new documents enter the browser CAD workspace immediately. Documents and the recent-project list are stored in IndexedDB in the user's browser profile under the deployed origin, not on the Sealos PVC or filesystem.
- **Language and workspace controls**: The interface provides English, Portuguese (Brazil), Russian, and Simplified Chinese, plus light, dark, and system themes; Chili3d, Revit, Blender, Creo, and Solidworks navigation profiles; and turntable or trackball orbit modes. The workspace exposes Basic, Parametric, Manager, and Plugin ribbons.
- **AI assistant configuration**: The AI Assistant Settings panel supports Anthropic API, Completions API, and Responses API providers with configurable Base URL, model, thinking depth, context window, and API key. Requests go directly from the browser to the configured endpoint. The UI states that the API key is not written to browser storage and may be entered again each session. Live validation opened and inspected this panel, but did not perform a billable LLM inference.
- **Plugins and local bridge**: Bundled macro and Rete.js visual-programming plugins load from `/plugins/`. Upstream also supports `?plugin=<url>` for runtime plugins and `?bridge=<port>` for an optional local MCP bridge process; the Sealos template ships no bridge server and does not require either feature.
- **Analytics notice**: Upstream `v0.8.0` `public/index.html` loads Microsoft Clarity. Disable it by removing the Clarity script from that file and rebuilding the image if analytics is not permitted in your environment.
- **Security context**: The Pod and container run as non-root UID/GID `101:101`, use `fsGroup: 101` with `OnRootMismatch`, enable `RuntimeDefault` seccomp, disallow privilege escalation, drop all Linux capabilities, and disable ServiceAccount token mounting. There are no writable persistent volumes or cluster credentials inside the container.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chili3D Nginx container (`${{ defaults.app_name }}`) | 50m | 500m | 12Mi | 128Mi | None; stateless static bundle, documents remain in browser IndexedDB |

Live tuning on 2026-12-22 used a fresh `500m` CPU / `128Mi` memory rollout, browser modeling actions, and 40 concurrent static asset downloads. The Pod became Ready in `6.14` seconds and a 59-sample, `97.33`-second cgroup window recorded a `0.0442`-core CPU peak (`8.84%` of the `500m` limit), `34.32Mi` peak memory, `0/173` throttled CFS periods, zero OOM kills, zero restarts, and Ready on every sample. Requests use the lowest ladder entries `50m` CPU and `12Mi` memory, and limits use the lowest permitted application tiers `500m` CPU and `128Mi` memory. Raise memory to `256Mi` or higher and CPU to `1` or more only for heavy many-user concurrency; typical browser use is dominated by the client device's own CPU and GPU.

## Why Deploy Chili3D on Sealos?

- **One-click CAD workspace**: Create the Deployment, Service, TLS Ingress, and App card from one reviewable template with a generated HTTPS address.
- **Zero external services**: Run the complete web delivery layer without a database, Redis, object storage bucket, or persistent volume.
- **Measured lightweight baseline**: Start from the lowest Sealos ladder tiers (`50m` / `12Mi` requests and `500m` / `128Mi` limits), validated at `8.84%` peak CPU usage and `34.32Mi` peak memory under browser and download load.
- **Kubernetes foundation**: Run as a standard Pod with health probes, non-root UID/GID `101`, dropped capabilities, and declarative configuration.
- **Canvas operations**: Inspect the Deployment, Pod, Service, Ingress, logs, events, and resource cards from the Sealos console.
- **Public HTTPS on arrival**: Receive a generated TLS hostname, automatic HTTP-to-HTTPS redirect, and an App Store card.
- **Private release pinning**: Serve the exact `0.8.0` image digest and rebuild from the verified upstream tag whenever you want to adopt a newer release.
- **Pay-as-you-go scaling**: Adjust replicas or CPU and memory in Canvas while keeping browser-side CAD computation on the user's device.
- **Open-source control**: Run the AGPL-3.0 application on infrastructure you control; model documents can be exported to standard CAD files at any time.

## Deployment Guide

1. Open the [Chili3D template](https://sealos.io/products/app-store/chili3d) and click **Deploy Now**.
2. Keep or customize the generated `app_name` and `app_host`. There are no required inputs and no database or storage choices. Pulling the pinned image and passing the probes typically completes in 2-3 minutes.
3. Open Canvas and confirm the Deployment is `1/1 Ready`, the Pod is `Running` with zero restarts, and the Service, Ingress, and App entry exist. No PVC, Secret, or ConfigMap is expected.
4. Inspect the public endpoint, static bundle, and container logs:

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -sSI "$BASE/dbdfd306f73db9ae.wasm" | grep -i '^content-type'
kubectl -n <namespace> logs deployment/<app-name> --tail=100
```

The expected results are HTTP `200` for `/`, `content-type: application/wasm` for the OpenCascade module, and clean Nginx startup and access logs.
5. Open the App card or `https://<app-host>.<Sealos domain>/` in a modern browser with WebAssembly and WebGL 2 enabled. No registration or login is required.
6. Click **New Document**, select **Box** from the Basic ribbon, and click three points in the viewport to create a solid. Select it in the Items tree and adjust a dimension in Properties to confirm parametric-style direct editing.
7. Open the Import/Export group, choose **Export**, select `.step` or `.stl`, and download the selected solid. Open a new blank document, choose **Import**, and select the exported STEP file to verify the round trip.
8. If you use the AI assistant, open **AI Assistant → Settings**, choose Anthropic, Completions, or Responses, and enter your own Base URL, model, and API key. No provider key is stored in the cluster.
9. Reload the page and confirm the recent-project list reflects documents saved in this browser. To move work to another browser or device, export the model as STEP, IGES, BREP, or STL and import it there.
10. When finished, delete the Instance. Because the template has no PVC or external storage, no data volume remains in the namespace; exported files and browser-local documents remain wherever you saved them.

## Access and First Run

The public entry is `https://<app-host>.<Sealos domain>/`. Chili3D has no server-side accounts, no default username or password, no registration step, and no password-recovery flow.

1. Open the generated URL. The landing page displays **New Document**, **Open Document**, language, theme, 3D navigation, orbit controls, recent projects, and community videos.
2. Choose the interface language and optionally set the theme or navigation profile.
3. Click **New Document** to enter the CAD workspace. The main WebGL canvas and OpenCascade WebAssembly kernel load in the browser; the status bar error counter should read `错误: 0` (or the English equivalent, `Errors: 0`).
4. Create geometry with the Basic ribbon, or switch to Parametric to work with sketches and feature timelines. The Items tree and Properties panel show the active model.
5. To connect an LLM, open **AI Assistant → Settings**, select the provider, enter the endpoint, model, thinking depth, context window, and your API key, then click **Save**. The key comes from your own provider account and is kept in the session rather than the cluster.
6. Because accounts are browser-local, there is no server password reset. Clearing the browser profile, using a private window, changing the hostname, or switching devices hides previously saved local documents. Export important models and keep a browser-profile backup if you need local restore.

Live browser validation opened the home page, created a new document, drew a cube, confirmed the WebGL canvas rendered, and completed property edits without any UI errors. No LLM credentials were available for an end-to-end inference test.

## Using Chili3D

### Direct and Parametric Modeling

The **Basic** ribbon creates lines, arcs, rectangles, boxes, and extrusions, and applies move, rotate, mirror, array, trim, extend, fillet, chamfer, shell, sew, simplify, explode, boolean union, cut, and intersect operations. The **Parametric** ribbon provides feature-list modeling with sketches, constraints, dimensions, extrude, revolve, loft, sweep, thicken, rib, helix, hole, split, pattern, and shell features. Features remain editable in the Items tree and replay in order, so changing an upstream dimension rebuilds downstream geometry.

The **Properties** panel shows the name, transform matrix, material, shape type, placement, length, width, and height of the selected shape. Live validation renamed a cube to `Sealos Cube` and changed its height from `402.57` to `600`, confirming that the viewport and property model updated together.

### Import, Export, and File Formats

Use **Import** in the Import/Export group to load `.step`, `.stp`, `.iges`, `.igs`, `.brep`, and `.stl` files. Use **Export** to write `.step`, `.iges`, `.brep`, `.stl`, `.stl binary`, `.ply`, `.ply binary`, or `.obj`. The export panel lets you select one or more models and optionally merge them into a single file.

Live validation exported a selected edited cube as `Sealos Cube.step` (15.8 KB, ISO-10303-21 Open CASCADE 8.0 model) and `Sealos Cube.stl` (2.6 KB, 12 facets). Importing the STEP file into a fresh document produced a `sealos-cube.step` entry and an `Open CASCADE STEP translator 8.0 1` child in the Items tree without raising errors.

### AI Assistant

The AI assistant shares the active document, selection, feature tree, and undo stack. Its settings support Anthropic API, OpenAI Completions API, and OpenAI Responses API endpoints. It can inspect the model, create or modify geometry, run parametric or program operations, measure shapes, change materials, manage variables, adjust the view, and export results when the model supports tool calls.

Model calls originate in the browser and connect directly to the configured provider, so the provider must allow browser CORS and the user's network must permit outbound HTTPS. The API key is not persisted in browser storage or in a Kubernetes Secret. No real provider request was executed during Sealos validation; verify your chosen endpoint, model name, and API key before relying on AI workflows.

### Plugins and Workspace Tools

The bundled **Plugins** ribbon loads the macro editor and visual-programming plugin from `/plugins/`. The workspace also includes dynamic workplanes, measurement, curve projection, grouping, mirroring, sectioning, camera recall, snapping, tracking, theme switching, and i18n. Upstream runtime plugins can be requested with `?plugin=<url>`, and an optional local MCP bridge can be enabled with `?bridge=<port>` when a separate local bridge process is running.

## Documents, Browser Storage, and Backups

- **Server state**: The Pod stores no user projects and mounts no PVC. Restarting or replacing the Pod does not migrate documents because documents never leave the browser's IndexedDB.
- **Browser state**: Documents, undo history metadata, recent projects, settings, and plugin preferences live in the browser profile for the exact deployed origin. The same hostname and browser profile are required to see previously saved documents.
- **Portable backups**: Export important work to STEP, IGES, BREP, or STL and store it in your own file system or version-control/object-storage backup. These formats also make the model usable in other CAD tools.
- **Upgrades**: Updating the container image changes the static assets served at the same origin. Existing IndexedDB documents remain in the browser, but verify compatibility with exported backups before adopting a new image version.
- **Analytics and AI data**: The official `v0.8.0` bundle includes a Microsoft Clarity script and the AI assistant can send prompts to a third-party provider. Review privacy requirements, remove Clarity and rebuild if needed, and decide which model providers are permitted.
- **Deletion**: Deleting the Instance removes the Deployment, Pod, Service, Ingress, and App entry. No server-side project data remains to back up.

## Scaling

The template pins the Deployment to one replica through `deploy.cloud.sealos.io/minReplicas: "1"` and `deploy.cloud.sealos.io/maxReplicas: "1"`, with `spec.replicas: 1`. The container is a stateless static-file server: every replica serves the same immutable `dist/` bundle, and user documents, AI keys, and undo stacks live in the browser. For a personal or small-team workspace, one replica is sufficient and was validated at `0.0442` peak CPU cores and `34.32Mi` peak memory under modeling and concurrent download load.

For many simultaneous users or larger static downloads, raise `spec.replicas` through Canvas or edit the Deployment annotations accordingly; the Service load-balances across identical Pods and no cross-replica synchronization is required. Keep at least the validated `50m` / `12Mi` requests and `500m` / `128Mi` limits. If concurrent downloads or many clients increase CPU or memory pressure, adjust one dimension at a time to the next Sealos ladder tier, wait for a fresh rollout, exercise two representative actions, inspect logs, and observe at least 60 seconds with zero OOM kills, zero restarts, CPU below 70% of the limit, and CFS throttling below 10%.

There is no server-side storage growth path because the template creates no PVC. Storage growth happens in each user's browser profile. To support larger or longer-lived projects, export CAD files regularly, keep browser storage available on the client, and use the same origin when upgrading the server image.

## Troubleshooting

### Blank Viewport, WebAssembly Failure, or WebGL Error

**Symptoms:** The home page loads, but **New Document** shows a blank canvas, the browser console reports WebAssembly or WebGL failures, or the status bar shows errors.

**Cause and fix:** Chili3D requires WebAssembly, WebGL 2, and IndexedDB. Enable hardware acceleration and WebGL in a current desktop browser, open `chrome://gpu` or the browser's equivalent diagnostics page, and disable extensions that block WebAssembly or IndexedDB. Confirm the WASM asset is served with the right content type:

```bash
curl -sSI "https://<app-host>.<Sealos domain>/dbdfd306f73db9ae.wasm" | grep -i '^content-type'
```

The expected response is `application/wasm`. If the file is `404`, verify that the running image digest matches `0.8.0` and that the Ingress path `/` reaches the Service on port `80`.

### Pod Is Not Ready or the Public URL Returns 502

**Symptoms:** The Deployment stays below `1/1`, the Pod shows `ImagePullBackOff`, or the public URL returns `502` or `503`.

**Cause and fix:** Verify that the GHCR image digest is available and that the Pod can reach the registry. Inspect the rollout, events, probes, and Nginx startup logs:

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

The container listens on `8080` as UID/GID `101`; do not override the container command or port without matching the Nginx configuration. If the rollout is OOMKilled or CPU-throttled, restore the validated `500m` / `128Mi` ladder profile or increase one dimension at a time.

### Large Import or Export Fails with HTTP 413

**Symptoms:** Importing a large STEP or mesh file fails, the browser shows a gateway error, or the Ingress log contains `413 Request Entity Too Large`.

**Cause and fix:** The template sets `nginx.ingress.kubernetes.io/proxy-body-size: 32m`. Reduce the model or split/merge components, or increase that annotation in the Ingress when larger files are required, then retry in a fresh tab. The Ingress also sets `300`-second proxy timeouts; very large conversions should run in smaller model chunks. The export panel only exports selected models, so ensure at least one model is selected before clicking the confirm button.

### AI Assistant Returns No Response, Authentication, or CORS Errors

**Symptoms:** Clicking send in the AI panel does nothing, the UI reports an API error, or the browser console shows `401`, `403`, `404`, `CORS`, or a network timeout.

**Cause and fix:** Open **AI Assistant → Settings** and verify the provider, Base URL, model, thinking depth, context window, and API key. The model name must exist at the chosen endpoint, the key must be valid for that provider, and the browser must be allowed to call the endpoint cross-origin. Test connectivity from the user's browser rather than from the Pod:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://api.anthropic.com/
```

The Sealos Pod does not proxy model traffic, so cluster network policy cannot fix a browser CORS or provider error. Remove and re-enter the key if a session expires; keys are intentionally kept only for the session.

### Documents Disappear After Another Device, Browser, or Hostname

**Symptoms:** A previously created document is missing from the home page, or a new browser shows an empty recent-project list.

**Cause and fix:** Documents live in IndexedDB for the exact origin in the current browser profile. A different device, browser, private window, cleared site data, or changed hostname uses a different IndexedDB store. Return to the original browser profile and origin, or import a previously exported STEP, IGES, BREP, or STL file. For durable portability, export important work after each modeling session.

### Stale Interface After Updating the Image

**Symptoms:** The Pod runs a newer image, but the browser continues to show an older UI or a missing static asset.

**Cause and fix:** The Ingress caches `.js`, `.css`, `.gif`, `.jpg`, `.jpeg`, and `.png` responses for 30 days. Perform a hard reload or clear the site's cached files, then reopen the App card. Confirm the new Pod image digest and check that the browser is not using a stale Service Worker or cached bundle from a previous deployment:

```bash
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{range .items[*].spec.containers[*]}{.image}{"\n"}{end}'
```

### Nginx Logs Show a 404 for a Missing Asset

**Symptoms:** `kubectl logs` contains an `open() ... failed (2: No such file or directory)` line and an HTTP `404` for a requested path.

**Cause and fix:** A request for an asset that does not exist in the static bundle should return Nginx's normal `404`; this was verified with `/does-not-exist-qa.js` and is expected test behavior. Check that the missing path belongs to the bundled `v0.8.0` `dist/` directory, and confirm `/main.js` and `/dbdfd306f73db9ae.wasm` return `200`. Repeated 404s for actual UI assets usually indicate a stale cached HTML page or a broken reverse-proxy rewrite.

For upstream help, see the [Chili3D README](https://github.com/xiangechen/chili3d/blob/0.8.0/README.md), [GitHub issues](https://github.com/xiangechen/chili3d/issues), [discussions](https://github.com/xiangechen/chili3d/discussions), and [Sealos documentation](https://sealos.io/docs).

## License

Chili3D is licensed under the [GNU Affero General Public License v3.0](https://github.com/xiangechen/chili3d/blob/0.8.0/LICENSE). The C++ WebAssembly module under `cpp/` is licensed under LGPL-3.0. The unprivileged Nginx base image is Apache-2.0. This Sealos template follows the license of the `labring-actions/templates` repository; bundled third-party components retain their own licenses.
