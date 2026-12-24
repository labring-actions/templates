# Deploy and Host PdfCraft on Sealos

PdfCraft is an open-source PDF workbench written in Rust, with reading, page organization, combining, splitting, forms, comments, OCR, protection, and digital signing. This Sealos template serves the official PdfCraft 0.23.2 web build through a public HTTPS address, with every document opened and processed inside the visitor's browser.

![PdfCraft website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pdfcraft/website-screenshot.webp)

## About Hosting PdfCraft

PdfCraft provides a desktop-style PDF workspace in the browser. The application renders complex typography, vertical scripts, color emoji, gradients, soft masks, and transparency; edits page order and rotation; fills and creates forms; adds comments and attachments; recognizes text with OCR; and signs documents.

This template runs one NGINX Deployment that serves the official web bundle on port `8080`, a ClusterIP Service, a managed HTTPS Ingress, and a Sealos App entry. The template creates no database, object storage bucket, persistent volume, secret, or user account.

PDF files are opened from the visitor's local disk and processed in the browser tab. The server delivers static application files and receives no document data. Save and export actions write through the browser's download or file-picker flow on the local machine.

PdfCraft has no server-side code, no account system, and no telemetry. The deployment provides WebAssembly execution, GPU rendering through WebGPU or WebGL2, and the HTTPS origin required for the clipboard and other secure-context APIs.

## Common Use Cases

- **Document review**: read reports, contracts, manuals, and scanned PDFs with threaded comments and annotations.
- **Page organization**: reorder, rotate, delete, split, and combine pages across documents.
- **Form workflows**: fill interactive forms, create form fields, and export a completed copy.
- **Paperless administration**: redact or protect sensitive documents and add digital signatures.
- **Text extraction**: run OCR on scanned pages locally, with the recognition models served from the same deployment.
- **Private PDF workbench**: process confidential files without uploading them to a third-party service.

## Dependencies for PdfCraft Hosting

The template includes the PdfCraft Deployment, the NGINX static server inside the container, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. PdfCraft has no server-side database, cache, object storage, queue, or credential dependency. The browser provides WebAssembly execution, GPU access, local file access, the file picker, and download handling.

### Deployment Dependencies

- [PdfCraft official site](https://getartcraft.com/apps/pdfcraft) - Product overview, screenshots, and downloads
- [PdfCraft GitHub repository](https://github.com/storytold/pdfcraft) - Source code, issues, and development documentation
- [PdfCraft v0.23.2 release](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2) - Upstream release used by this template
- [PdfCraft web bundle](https://github.com/storytold/pdfcraft/releases/download/v0.23.2/pdfcraft-web-0.23.2.zip) - Official web build with its hosting guide
- [Reproducible web image build](https://github.com/yangchuansheng/craft-web-images) - Public build recipe and verified release checksum
- [PdfCraft tutorials](https://getartcraft.com/tutorials) - Official learning material for the document tools
- [PdfCraft support](https://getartcraft.com/support) - Official support entry

## Implementation Details

**Architecture Components:**

- **PdfCraft Deployment**: one replica running the digest-pinned web image; NGINX serves the compiled Rust/WebAssembly bundle on port `8080`.
- **NGINX static server**: serves `index.html`, the wasm-bindgen glue, the main application Wasm module, the OCR worker files, the `snippets` directory, and the OCR `models` directory from `/usr/share/nginx/html`; `/healthz` returns `ok`.
- **Service**: ClusterIP Service on port `80` forwarding to the container's `http` port on `8080`.
- **Ingress**: managed HTTPS host with a 32Mi request-body limit, 64k buffers, 300-second proxy timeouts, TLS redirect, and 30-day caching for static assets.
- **App entry**: a Sealos desktop shortcut that opens the generated public HTTPS URL.
- **Stateless design**: no PersistentVolumeClaim, database, object storage bucket, ConfigMap, or Secret; PDF documents and edit state remain in the browser.

**Configuration:**

- **Image**: `ghcr.io/yangchuansheng/craft-web-images@sha256:f82fc053e696c6ade9824972dc548174491dcfb9aa6579b5bdccda304966df0e`
- **Image provenance**: built from the official `pdfcraft-web-0.23.2.zip` release asset with SHA-256 `b5e754838b000e4ad1633cfe9f73b268a3a1dc905ffcfbfdbadd530c9358dedb`; the build recipe is public.
- **Container port**: `8080`
- **Service port**: `80`
- **Public URL**: `https://<app_host>.<Sealos domain>` from `defaults.app_host` and `SEALOS_CLOUD_DOMAIN`
- **Health checks**: HTTP startup, readiness, and liveness probes against `/healthz`; startup allows 30 attempts at two-second intervals, readiness checks every five seconds, and liveness checks every ten seconds
- **Runtime user**: UID and GID `101`, `runAsNonRoot`, `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped
- **Application assets**: the main Wasm module measures about 116 MB raw and about 42 MB with gzip; the JavaScript glue is about 187 KB, and the OCR worker adds about 3 MB
- **OCR models**: about 12 MB under `models/`, downloaded only when **Scan & OCR > Recognize Text** is used; each recognition worker needs about 600 MB of browser memory and closes after a minute idle
- **Response headers**: `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`, and `application/wasm` for `.wasm`
- **Caching**: hashed `.js` and `.wasm` files use one-year immutable caching; `index.html` and `models/` use `no-cache`
- **Rendering backend**: WebGPU on secure contexts, with automatic WebGL2 fallback where WebGPU is unavailable
- **Persistence**: none on the server; documents are read from the local disk and saved through the browser
- **Credentials**: none; the template creates no login, password, API key, or bootstrap account
- **First load**: the editor opens directly into the workspace with the All tools panel and an Open action

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| PdfCraft Deployment | 50m | 500m | 12Mi | 128Mi | None |

Live validation started the Pod in about 11 seconds, loaded a three-page PDF, navigated the pages, opened the page organizer, rotated page 2, and invoked the save-pages action. The container stayed Ready with zero restarts. Idle usage settled at approximately `1m` CPU and `30Mi` memory, while the first Wasm delivery peaked near `119m` CPU as NGINX compressed the response.

## Why Deploy PdfCraft on Sealos?

- **One-click deployment**: create the Deployment, Service, HTTPS Ingress, and desktop entry from a single template.
- **Managed HTTPS**: receive a public TLS address without operating a certificate or edge proxy.
- **Private document workflow**: keep PDF files and edit operations inside the browser while the cluster serves only static files.
- **Low baseline cost**: run the static tier with a tested 50m CPU and 12Mi memory request profile.
- **Kubernetes operations**: inspect Pod status, logs, networking, and resource usage from Canvas or the Sealos AI dialog.
- **Pay-as-you-go resources**: adjust CPU, memory, and replica count from the workload resource cards as usage grows.

## Deployment Guide

1. Open the [PdfCraft template](https://sealos.io/products/app-store/pdfcraft) and click **Deploy Now**.
2. Keep the generated application name and host, or set a recognizable host for the public URL.
3. Start the deployment. The template has no database, storage, or credential options to configure.
4. Wait 2-3 minutes for the Deployment, Service, and Ingress to become Ready.
5. Open the public HTTPS URL. PdfCraft loads directly into the workspace with no sign-in step.
6. Click **Open...** and select a PDF from the local disk.
7. Use the left toolbar for reading, editing, page organization, comments, forms, OCR, protection, and signing.
8. Choose **File > Save** or **File > Export** to write the result through the browser.

## Accessing PdfCraft

The public entry is `https://<app_host>.<Sealos domain>`. PdfCraft has no login screen, no default account, and no server-side user data. Every visitor who can reach the URL can open the workbench and process local documents.

Use a current desktop version of Chrome, Edge, Firefox, or Safari with WebAssembly and hardware acceleration enabled. WebGPU provides the default renderer on secure HTTPS origins; the application falls back to WebGL2 where WebGPU is unavailable, including plain HTTP without TLS. The clipboard tools also require HTTPS or localhost.

The initial page load downloads a large Wasm module, about 42 MB with gzip. Later visits reuse the immutable browser cache. OCR downloads its models on first use. Documents remain in the tab, and a reload clears the working state, so save or export before closing the page.

## Using PdfCraft

- **Read and search**: open a PDF, navigate pages, zoom, search text, select and copy content, and follow document links.
- **Organize pages**: reorder, rotate, delete, insert, split, crop, and combine pages from multiple documents.
- **Edit content**: insert text and images, redact sensitive areas, add highlights and drawings, and attach comments.
- **Forms and layers**: fill existing AcroForm fields, create new fields, and work with optional content layers and attachments.
- **Scan and OCR**: recognize text on scanned pages; the models are served from the same deployment and the worker runs locally.
- **Protect and sign**: set passwords and permissions, remove hidden information, and apply digital signatures with a certificate.
- **Save and export**: write the updated document through the browser's file picker or download flow.

## Scaling

The template pins one replica and sets the Sealos minimum and maximum replicas to `1`. The server is stateless, so additional replicas can serve the static bundle without session affinity; the single-replica default keeps the baseline footprint minimal. Raise `spec.replicas` and the Sealos replica annotations when many users download the Wasm bundle at the same time.

Scale vertically by increasing CPU and memory on the PdfCraft Deployment from its resource card. Gzip compression of the large Wasm module can use a short CPU burst during first visits, while idle traffic stays near 1m CPU. The template provisions no storage; document size limits come from browser memory and the local disk rather than a cluster volume.

## Troubleshooting

### The page stays blank or keeps loading

Open `/healthz` on the public host and confirm that it returns `ok`. Check the Deployment log for `404` responses on `index.html`, the `pdfcraft-web-*.js` glue, the `pdfcraft-web-*_bg.wasm` module, or the `snippets` directory. The container must include the complete official web bundle, and `.wasm` must be served as `application/wasm`.

### WebGPU is unavailable or the canvas stays black

PdfCraft falls back to WebGL2 when WebGPU is unavailable. Enable browser hardware acceleration, update the graphics driver, and retry in a current Chrome or Edge build. Software rendering can load the interface with reduced performance.

### The first load is slow

The main Wasm module is about 116 MB raw and about 42 MB with gzip. Confirm that the Ingress and the container both allow large responses and that compression is active. Hashed assets use immutable caching, so later visits avoid the download. The Ingress allows 300 seconds for proxy reads.

### OCR reports that the model download failed

Confirm that `models/text-detection.onnx` and `models/text-recognition.onnx` are present and match the checksums in `ATTRIBUTION.toml`. The browser downloads about 12 MB on first use. Each recognition worker needs roughly 600 MB of browser memory; close unused tabs and retry on a machine with enough free memory.

### Save or export does not open a file picker

Allow the site to open files and save downloads in the browser. Sandboxed iframes need `allow-downloads` and `allow-same-origin`. The response must include `Cross-Origin-Opener-Policy: same-origin` for the full document workflow.

### The public URL returns 502 or 504

Check that the Pod is Ready and that the startup probe passed. Inspect the Deployment log for NGINX startup errors, confirm the Service has endpoints, and verify that the Ingress host matches `defaults.app_host`. A newly created Ingress can take a short interval to provision TLS and routes.

### Getting Help

- [PdfCraft GitHub issues](https://github.com/storytold/pdfcraft/issues)
- [PdfCraft tutorials](https://getartcraft.com/tutorials)
- [PdfCraft support](https://getartcraft.com/support)
- [Sealos documentation](https://sealos.io/docs)

## License

PdfCraft is dual-licensed under the [MIT License](https://github.com/storytold/pdfcraft/blob/main/LICENSE-MIT) or the [Apache License 2.0](https://github.com/storytold/pdfcraft/blob/main/LICENSE-APACHE), at your option. This Sealos template is distributed under the templates repository license.
