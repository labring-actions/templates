# Deploy and Host BrowserBox on Sealos

BrowserBox is commercial remote browser isolation software that runs Chromium inside a container and streams rendered pixels, audio, document previews, and DevTools to your local browser over HTTPS. This template runs BrowserBox `21.1.10` as a persistent, single-replica Bring-Your-Own-License (BYOL) deployment on Sealos Cloud.

![BrowserBox isolated browser](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/browserbox/website-screenshot.webp)

## About Hosting BrowserBox

BrowserBox keeps untrusted browsing sessions, extensions, downloads, and DevTools off endpoint laptops by executing Chromium in an isolated remote Pod. One internal Nginx listener on port `8080` dispatches traffic across four isolated HTTPS sub-origins (`main`, `audio`, `docs`, and `devtools`) so document rendering and remote DevTools stay separated from the main viewer origin.

BrowserBox is commercial BYOL software, not an unrestricted open-source freeware image. You supply a commercial license key or 7-day evaluation key from [BrowserBox](https://browserbox.io/go/cat-sealos?to=truenas) and explicitly set `accept_agreement` to `"true"` after reading the DOSAYGO Terms and BrowserBox License. While `accept_agreement` remains `"false"`, the container fails closed and exits with code `2`.

This template creates a Secret for your license key and optional login token, a single-replica StatefulSet with a persistent `/home/bbuser` volume (`10Gi` default), a ClusterIP Service, four HTTPS Ingress rules for the four required origins, and a Sealos App entry.

## Common Use Cases

- **Isolated enterprise browsing**: Let staff open external web apps and untrusted links without executing third-party JavaScript or downloads on corporate laptops.
- **Safe attachment preview**: Inspect PDFs and uploaded files inside the isolated `docs` origin instead of opening them locally.
- **Remote DevTools debugging**: Grant engineers full Chromium DevTools access against an isolated browser session from a browser tab.
- **Persistent team browser profiles**: Preserve bookmarks, extensions, and session state across Pod restarts on the `/home/bbuser` persistent volume.

## Dependencies for BrowserBox Hosting

BrowserBox runs self-contained inside its pinned container image with no external database required. It requires at least 4 GiB of Pod memory for Chromium, four distinct Sealos HTTPS Ingress hostnames with WebSocket support, and a valid commercial or 7-day evaluation license key from DOSAYGO.

### Deployment Dependencies

- [BrowserBox official website](https://browserbox.io) - Product overview, commercial licensing, and 7-day evaluation keys
- [BrowserBox GitHub repository](https://github.com/BrowserBox/BrowserBox) - Public repository, release notes, and documentation
- [BrowserBox License](https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md) - Commercial software license terms
- [DOSAYGO Terms of Service](https://dosaygo.com/terms.txt) - Platform and evaluation terms required before setting `accept_agreement` to `"true"`
- [Sealos documentation](https://sealos.io/docs) - Kubernetes, storage, and Ingress guides

## Implementation Details

**Architecture Components:**

- **License Secret**: Stores `license.key` (mounted read-only at `/run/browserbox-secrets/license.key`) and optional `login-token` for `LOGIN_TOKEN`.
- **BrowserBox StatefulSet**: Single replica running `ghcr.io/browserbox/browserbox:21.1.10@sha256:dea4940c2262fd9700903d8d89407ecd088e765731684e4943333a637f883084` with `PORT=8080`, `BBX_TLS_MODE=external`, and `BBX_SUDOLESS=true`.
- **Seed Init Container (`seed-home`)**: Seeds `/home/bbuser` on an empty persistent volume (including `/home/bbuser/.config/dosaygo/bbpro/chai` document-viewer assets) and sets `1000:1000` ownership.
- **Persistent Volume (`vn-homevn-bbuser`)**: `ReadWriteOnce` volume (`10Gi` default) mounted at `/home/bbuser` for browser profiles, viewer assets, and the generated `login.link`.
- **Service and Four Ingress Hosts**: ClusterIP port `8080` fronted by four single-level Sealos HTTPS Ingress objects (`main`, `-audio`, `-docs`, `-devtools`) with WebSocket timeouts (`3600s`) and `100m` upload limit.
- **Sealos App Entry**: Opens the primary HTTPS viewer origin from the Sealos desktop.

**Configuration:**

- **Image and digest**: `ghcr.io/browserbox/browserbox:21.1.10@sha256:dea4940c2262fd9700903d8d89407ecd088e765731684e4943333a637f883084` with `IfNotPresent` pull policy.
- **Ports and TLS**: Internal Nginx listener on port `8080` (`BBX_TLS_MODE=external`); Sealos Ingress terminates TLS across all four hostnames in `BBX_SERVICE_HOSTS`.
- **Sudo-free and container `/dev/shm` mode**: `BBX_SUDOLESS=true` skips host priority mutations cleanly; no `emptyDir` volume is attached because BrowserBox passes `--disable-dev-shm-usage` automatically inside containers.
- **Commercial BYOL inputs**: `license_key` (required), `accept_agreement` (`"false"` by default; set `"true"` only after accepting terms), `login_token` (optional 32-128 hex chars), and `volume_size` (`"10"` GiB default).
- **Health probes**: Startup, readiness, and liveness probes execute `/usr/local/bin/bbx-container-health` as `bbuser` (avoiding HTTP `421` from hostless HTTP probes).
- **Service account**: `automountServiceAccountToken` is set to `false` with a `300s` termination grace period.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| BrowserBox | 500m | 2000m | 2Gi | 4Gi | 10Gi (configurable) |
| seed-home init | 100m | 500m | 128Mi | 256Mi | Shared with BrowserBox |

Resource values above match the StatefulSet requests and limits configured for Chromium workloads in `index.yaml` (minimum 4 GiB memory limit recommended).

## Why Deploy BrowserBox on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines application deployment, Ingress routing, persistent storage, and operations in one interface. Deploying BrowserBox on Sealos gives you:

- **One-click deployment**: Launch from the App Store without assembling multi-origin Kubernetes Ingress and Secret manifests by hand.
- **Managed wildcard HTTPS**: Provision TLS certificates and public domains for all four BrowserBox origins (`main`, `audio`, `docs`, `devtools`) automatically.
- **Persistent browser state**: Store Chromium profiles, viewer assets, and login credentials on managed Kubernetes volumes.
- **Pay-as-you-go scaling**: Pay for allocated compute and storage and adjust limits from Sealos resource cards.
- **Canvas and AI dialog**: Inspect Pods, Secrets, PVCs, Ingress routes, and container logs visually from Canvas or adjust specs through the AI dialog.

## Deployment Guide

1. Open the [BrowserBox template](https://sealos.io/products/app-store/browserbox) in the Sealos App Store and click **Deploy Now**.
2. Enter your commercial or 7-day evaluation `license_key`, review the DOSAYGO Terms and BrowserBox License, set `accept_agreement` to `true`, optionally provide a `login_token` or custom `volume_size`, and submit the form.
3. Wait 2-3 minutes for the image pull, `seed-home` initialization, and startup probe to complete; Sealos opens Canvas once the resources are created.
4. Retrieve your generated login URL (if you left `login_token` empty) from the container terminal in Canvas (`cat /home/bbuser/.config/dosaygo/bbpro/login.link`), then paste the complete URL it prints into your browser's address bar.

## Login and Access

BrowserBox secures every session with `LOGIN_TOKEN`.

- **If `login_token` was left empty**: On first boot, `bbx setup` generates a random hex token and writes the full sign-in URL to `/home/bbuser/.config/dosaygo/bbpro/login.link`. Read that file via the Sealos Canvas terminal (`cat /home/bbuser/.config/dosaygo/bbpro/login.link`).
- **If `login_token` was supplied**: Pass `?token=<your-login-token>` when opening the App URL `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`.
- **Rotating credentials**: Update `login-token` in the template Secret (`${{ defaults.app_name }}`) or rotate the key inside `/home/bbuser/.config/dosaygo/bbpro/` and restart the StatefulSet Pod.

## Scaling

BrowserBox runs as a single-replica StatefulSet (`minReplicas: 1`, `maxReplicas: 1`) bound to a `ReadWriteOnce` persistent volume at `/home/bbuser`. Horizontal replica scaling across multiple Pods is not supported against a shared `ReadWriteOnce` profile directory.

To handle heavier tab workloads, increase CPU and memory limits (keeping memory at `4Gi` or higher) from the StatefulSet resource card in Sealos Canvas. To expand profile or download storage, resize the `vn-homevn-bbuser` PVC if your Sealos storage class supports volume expansion, or increase `volume_size` before deployment.

## Troubleshooting

### Container Exits with Code 2 on Startup

BrowserBox requires explicit acceptance of the DOSAYGO Terms and BrowserBox License. If `accept_agreement` is still `"false"`, `BBX_TEST_AGREEMENT=false` causes the container to exit immediately with code `2`.

Review https://dosaygo.com/terms.txt and https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md, update `BBX_TEST_AGREEMENT` to `"true"` in the StatefulSet environment via Canvas, and restart the Pod.

### License Certification or Regional Screening Failure

Check the Pod logs in Sealos Canvas for license validation messages. Ensure `license.key` in the `${{ defaults.app_name }}` Secret contains an active 8-group (`XXXX-XXXX-...`) license or 7-day evaluation key from https://browserbox.io/go/cat-sealos?to=truenas with no trailing whitespace. Note that commercial license certification enforces US embargo/sanctions screening; deploy on an eligible global Sealos region (`os.sealos.io`).

### Pod Restarts and the Log Shows `could not build server_names_hash` (BrowserBox 21.1.2 and earlier)

BrowserBox 21.1.2 and earlier could not start its internal Nginx when a hostname was longer than 46 characters. This template uses 21.1.10, which does not stop on long host names. If you changed the image to 21.1.2 or an earlier version, use a version from 21.1.10 on, or a shorter cluster domain.

### HTTP 421 Misdirected Request or Missing Audio/Docs Frames

BrowserBox's internal Nginx listener rejects unrecognized `Host` headers with HTTP `421`. Verify that all four Ingress resources (`main`, `-audio`, `-docs`, `-devtools`) exist, point to port `8080`, use valid TLS certificates, and match the hostnames listed in `BBX_SERVICE_HOSTS`.

### Getting Help

- [BrowserBox Licensing and Evaluation](https://browserbox.io/go/cat-sealos?to=truenas)
- [BrowserBox GitHub Issues](https://github.com/BrowserBox/BrowserBox/issues)
- [Sealos Documentation](https://sealos.io/docs)

## License

BrowserBox (`ghcr.io/browserbox/browserbox:21.1.10`) is commercial software governed by the [BrowserBox License](https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md) and [DOSAYGO Terms](https://dosaygo.com/terms.txt); a paid license or 7-day evaluation key is required to run the container. This Sealos template manifest (`index.yaml` and documentation) is contributed under the Sealos templates repository license.
