# Deploy and Host PhotoCraft on Sealos

PhotoCraft is an open-source, GPU-accelerated image editor written in Rust, with layers, masks, adjustment layers, layer styles, type, vectors, brushes, and PSD support. This Sealos template serves the official PhotoCraft 0.24.5 web build through a public HTTPS address, with all editing executed inside the visitor's browser.

![PhotoCraft website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/photocraft/website-screenshot.webp)

## About Hosting PhotoCraft

PhotoCraft provides a desktop-class editing surface in the browser. Layers, masks, adjustment layers, blend modes, selection tools, transforms, filters, text, and PSD documents are handled by a Rust and WebAssembly application that uses the GPU for compositing.

This template runs one NGINX Deployment that serves the official web bundle on port `8080`, a ClusterIP Service, a managed HTTPS Ingress, and a Sealos App entry. The template creates no database, object storage bucket, persistent volume, secret, or user account.

Images are opened from the visitor's local disk and processed in the browser tab. The server only delivers static application files. Export finished images before closing the tab, because the browser session holds the working document and the server stores no project data.

PhotoCraft uses a `wgpu` compositor that runs on WebGPU or WebGL2. The template was validated with the WebGL2 renderer, selected by appending `?webgl` to the public URL, which is the dependable choice when a browser has WebGPU disabled.

## Common Use Cases

- **Photo retouching**: combine layers, masks, adjustment layers, and filters for portrait, product, and landscape edits.
- **PSD review and editing**: open layered Photoshop documents, inspect the layer stack, adjust content, and export a flattened image.
- **Marketing graphics**: resize, crop, add type, and export images for web pages, social posts, and documentation.
- **Private image editing**: process sensitive photos on the local machine while the server hosts only the editor bundle.
- **Workshops and demos**: give a group a shared HTTPS editor address with no installation and no account provisioning.

## Dependencies for PhotoCraft Hosting

The template includes the PhotoCraft Deployment, the NGINX static server inside the container, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. PhotoCraft has no server-side database, cache, object storage, queue, or credential dependency. The browser provides WebAssembly execution, GPU access, local file selection, and download handling.

### Deployment Dependencies

- [PhotoCraft official site](https://getartcraft.com/apps/photocraft) - Product overview, screenshots, and downloads
- [PhotoCraft GitHub repository](https://github.com/storytold/photocraft) - Source code, issues, and development documentation
- [PhotoCraft v0.24.5 release](https://github.com/storytold/photocraft/releases/tag/v0.24.5) - Upstream release used by this template
- [PhotoCraft web bundle](https://github.com/storytold/photocraft/releases/download/v0.24.5/photocraft-web-0.24.5.zip) - Official web build packaged by the image
- [Reproducible web image build](https://github.com/yangchuansheng/craft-web-images) - Public build recipe and verified release checksum
- [PhotoCraft tutorials](https://getartcraft.com/tutorials) - Official learning material for the editor
- [PhotoCraft support](https://getartcraft.com/support) - Official support entry

## Implementation Details

**Architecture Components:**

- **PhotoCraft Deployment**: one replica running the digest-pinned web image; NGINX serves the compiled Rust/WebAssembly bundle on port `8080`.
- **NGINX static server**: serves `index.html`, the boot loader, `app/photocraft-web.js`, `app/parts.txt`, the split Wasm payload, and the `app/snippets` directory from `/usr/share/nginx/html`, with `/healthz` returning `ok`.
- **Service**: ClusterIP Service on port `80` forwarding to the container's `http` port on `8080`.
- **Ingress**: managed HTTPS host with a 32Mi request-body limit, 64k buffers, 300-second proxy timeouts, TLS redirect, and 30-day caching for JavaScript, CSS, and image assets.
- **App entry**: a Sealos desktop shortcut that opens the generated public HTTPS URL.
- **Stateless design**: no PersistentVolumeClaim, database, object storage bucket, ConfigMap, or Secret; image files and edit history remain in the browser.

**Configuration:**

- **Image**: `ghcr.io/yangchuansheng/craft-web-images@sha256:7bf4734d178ad3eacc0cfc90d26a807517081c0d53148567ac1c5d23d3a1fdcc`
- **Image provenance**: built from the official `photocraft-web-0.24.5.zip` release asset with SHA-256 `0d776ca343391a2f2f634332ba0bdb4a82891a7b56e980ef2df6bc9d90025ec8`; the build recipe is public.
- **Container port**: `8080`
- **Service port**: `80`
- **Public URL**: `https://<app_host>.<Sealos domain>` from `defaults.app_host` and `SEALOS_CLOUD_DOMAIN`
- **Health checks**: HTTP startup, readiness, and liveness probes against `/healthz`; startup allows 30 attempts at two-second intervals, readiness checks every five seconds, and liveness checks every ten seconds
- **Runtime user**: UID and GID `101`, `runAsNonRoot`, `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped
- **Application assets**: approximately 34 MB of WebAssembly payload split into `part-aa` and `part-ab`, plus the boot loader and `app/photocraft-web.js`
- **Caching**: NGINX marks `.js`, `.wasm`, and split parts as immutable for one year; the Ingress caches common static extensions for 30 days
- **Rendering backend**: WebGPU by default, with WebGL2 selected by the `?webgl` query parameter
- **Persistence**: none on the server; images are read from the local disk and exports are downloaded to the local disk
- **Credentials**: none; the template creates no login, password, API key, or bootstrap account
- **First load**: the editor opens directly into the workspace with an empty canvas and image drop target

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| PhotoCraft Deployment | 50m | 500m | 12Mi | 128Mi | None |

Live validation started the Pod in about 10 seconds, loaded the official 256x256 logo, resized it to 128x128, and exported a 128x128 PNG. The container stayed Ready with zero restarts, and idle usage settled at approximately `1m` CPU and `24-30Mi` memory.

## Why Deploy PhotoCraft on Sealos?

- **One-click deployment**: create the Deployment, Service, HTTPS Ingress, and desktop entry from a single template.
- **Managed HTTPS**: receive a public TLS address without operating a certificate or edge proxy.
- **Private editing workflow**: keep source images and edit operations inside the browser while the cluster serves only static files.
- **Low baseline cost**: run the static tier with a tested 50m CPU and 12Mi memory request profile.
- **Kubernetes operations**: inspect Pod status, logs, networking, and resource usage from Canvas or the Sealos AI dialog.
- **Pay-as-you-go resources**: adjust CPU, memory, and replica count from the workload resource cards as usage grows.

## Deployment Guide

1. Open the [PhotoCraft template](https://sealos.io/products/app-store/photocraft) and click **Deploy Now**.
2. Keep the generated application name and host, or set a recognizable host for the public URL.
3. Start the deployment. The template has no database, storage, or credential options to configure.
4. Wait 2-3 minutes for the Deployment, Service, and Ingress to become Ready.
5. Open the public HTTPS URL. PhotoCraft loads directly into the editor with no sign-in step.
6. On a browser with WebGPU disabled, append `?webgl` to the URL to start the WebGL2 renderer.
7. Click **Open...** and select a PNG, JPEG, WebP, TIFF, or PSD file from the local disk.
8. Edit the document with the layer, mask, adjustment, type, vector, brush, and filter tools.
9. Choose **File > Export > Quick Export as PNG** to download the result.

## Accessing PhotoCraft

The public entry is `https://<app_host>.<Sealos domain>`. PhotoCraft has no login screen, no default account, and no server-side user data. Every visitor who can reach the URL can open the editor and process files locally.

Use a current desktop version of Chrome, Edge, Firefox, or Safari with WebAssembly enabled and hardware acceleration turned on. WebGPU provides the default renderer; browsers without WebGPU use the `?webgl` URL suffix to run on WebGL2. Large images and complex layer stacks benefit from additional client memory and a discrete GPU.

The initial page load downloads roughly 34 MB of WebAssembly assets. Later visits reuse the immutable browser cache. Loaded documents remain in the tab, and a reload clears the working state. Export images before closing or refreshing the page.

## Using PhotoCraft

- **Open and import**: open raster images and layered PSD documents from the local disk, or drag a file onto the workspace.
- **Layers and masks**: create, reorder, hide, and blend layers; add raster masks and adjustment layers.
- **Selections and transforms**: use marquee, lasso, and wand tools, then crop, scale, rotate, or distort the selection.
- **Filters and adjustments**: apply curves, levels, color adjustments, blur, sharpen, and other filters from the image and filter menus.
- **Type and vectors**: add editable text and vector shapes with layer styles.
- **Export**: use quick export for PNG or the export menu for other formats supported by the build.

## Scaling

The template pins one replica and sets the Sealos minimum and maximum replicas to `1`. The server is stateless, so additional replicas can serve the static bundle without session affinity; the single-replica default keeps the baseline footprint minimal. Raise `spec.replicas` and the Sealos replica annotations when many users download the bundle at the same time.

Scale vertically by increasing CPU and memory on the PhotoCraft Deployment from its resource card. The container is idle between asset requests, so the default 50m CPU and 12Mi memory request covers small teams. The template provisions no storage; image size limits come from browser memory and the local disk rather than a cluster volume.

## Troubleshooting

### The page stays on the loading screen

Open `/healthz` on the public host and confirm that it returns `ok`. Check the Deployment log for `404` responses on `app/parts.txt`, `app/photocraft-web.js`, or `app/snippets`. The container must include the complete official web bundle; a partial bundle leaves the editor on the loading screen. Hard-refresh the browser after replacing the image.

### WebGPU is unavailable or the canvas stays black

Append `?webgl` to the public URL to start the WebGL2 renderer. Enable hardware acceleration in the browser, update the graphics driver, and retry in a current Chrome or Edge build. Software rendering can load the interface with reduced performance.

### The first load is slow

The initial visit transfers about 34 MB of WebAssembly assets. Confirm that the cluster has outbound bandwidth and that no proxy truncates large responses. The Ingress allows 300 seconds for proxy reads, and NGINX serves `.wasm` and split parts with immutable caching so later visits avoid the download.

### Export does not start a download

Allow downloads for the site in the browser, then repeat **File > Export > Quick Export as PNG**. A blocked automatic download or a full local disk prevents the file from being saved. Check the browser download list for a completed or failed entry.

### Images disappear after a refresh

PhotoCraft keeps the working document in the browser tab and stores nothing on the server. Export the current image before reloading or closing the tab. For long editing sessions, keep the tab open and save intermediate exports.

### The public URL returns 502 or 504

Check that the Pod is Ready and that the startup probe passed. Inspect the Deployment log for NGINX startup errors, confirm the Service has endpoints, and verify that the Ingress host matches `defaults.app_host`. A newly created Ingress can take a short interval to provision TLS and routes.

### Getting Help

- [PhotoCraft GitHub issues](https://github.com/storytold/photocraft/issues)
- [PhotoCraft tutorials](https://getartcraft.com/tutorials)
- [PhotoCraft support](https://getartcraft.com/support)
- [Sealos documentation](https://sealos.io/docs)

## License

PhotoCraft is dual-licensed under the [MIT License](https://github.com/storytold/photocraft/blob/main/LICENSE-MIT) or the [Apache License 2.0](https://github.com/storytold/photocraft/blob/main/LICENSE-APACHE), at your option. This Sealos template is distributed under the templates repository license.
