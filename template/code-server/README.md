# Deploy and Host code-server on Sealos

code-server runs VS Code in the browser with a persistent workspace volume. This Sealos template deploys code-server 4.128.0 with password authentication, persistent `/home/coder` storage, and automatic HTTPS access.

![code-server Screenshot](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/code-server/website-screenshot.webp)

## About Hosting code-server

code-server serves the full VS Code web IDE on port `8080`, including integrated terminals, extensions, file exploration, and language servers. Hosting it on Sealos gives you a browser-accessible development workspace backed by persistent cloud storage.

This template runs a single-replica StatefulSet using the pinned `codercom/code-server:4.128.0` image with a 1Gi `volumeClaimTemplates` volume mounted at `/home/coder`, a ClusterIP Service on port `8080`, a Sealos HTTPS Ingress, and an App Store desktop shortcut. The container runs as non-root UID/GID `1000` with `RuntimeDefault` seccomp and all Linux capabilities dropped.

## Common Use Cases

- **Browser IDE**: Edit code, inspect diffs, and run integrated terminals directly from any browser.
- **Persistent Remote Workspace**: Keep repositories, VS Code settings, and extensions on the `/home/coder` persistent volume across restarts.
- **Consistent Dev Environment**: Share reproducible coding setups for workshops, onboarding, or demos with one HTTPS URL.
- **Lightweight Maintenance Console**: Perform quick script edits and repository checks from a password-protected web IDE.

## Dependencies for code-server Hosting

The template is self-contained and packages the code-server StatefulSet, persistent volume claim template, Service, HTTPS Ingress, and Sealos App entry without external database dependencies.

### Deployment Dependencies

- [Coder official website](https://coder.com/) - Product overview and ecosystem
- [code-server Documentation](https://coder.com/docs/code-server) - Configuration, authentication, and hardware requirements
- [code-server GitHub repository](https://github.com/coder/code-server) - Source code and release notes
- [code-server container image](https://hub.docker.com/r/codercom/code-server) - Official Docker image used by this template

## Implementation Details

**Architecture Components:**

- **code-server StatefulSet**: Single replica running `codercom/code-server:4.128.0` (`sha256:bd4a3a022ff016954bf9ae6ea0bce6c7eef96a69da4d2fe34552638f32d4820c`) on port `8080` via `/usr/bin/dumb-init /usr/bin/code-server --bind-addr 0.0.0.0:8080 .`.
- **Persistent workspace volume**: 1Gi ReadWriteOnce `volumeClaimTemplates` (`vn-homevn-coder`) mounted at `/home/coder` for workspace files, configuration, and extensions.
- **Service**: ClusterIP Service exposing port `8080` to the StatefulSet Pod.
- **Ingress**: Sealos-managed HTTPS host with WebSocket-compatible nginx annotations, 32m body limit, and 300-second read/send timeouts.
- **App entry**: Launches the code-server HTTPS URL from Sealos Desktop.

**Configuration:**

- **Image**: `codercom/code-server:4.128.0@sha256:bd4a3a022ff016954bf9ae6ea0bce6c7eef96a69da4d2fe34552638f32d4820c`
- **Container port**: `8080` (`http`)
- **Timezone**: `TZ=Asia/Shanghai` (template default)
- **Authentication input**: `PASSWORD` (required deploy-time input passed directly to the container's `PASSWORD` environment variable)
- **Persistence**: `/home/coder` backed by a 1Gi ReadWriteOnce PVC
- **Health probes**: Startup, readiness, and liveness HTTP probes on `/healthz` (port `8080`)
- **Runtime user**: Non-root `UID 1000` / `GID 1000` with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| code-server | 200m | 2 | 204Mi | 2048Mi | 1Gi |

Live validation on Sealos Cloud verified cold start, password sign-in, opening a TypeScript workspace, running commands in the integrated terminal, and a 60-second stability window with zero restarts; active memory settled at ~761Mi under 2 CPU / 2048Mi limits (whereas 512Mi OOM-killed and 1 CPU / 1024Mi reached 878Mi with heavy CPU throttling).

## Why Deploy code-server on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that unifies app deployment, networking, persistent storage, and operations. Deploying code-server on Sealos provides:

- **One-Click Deployment**: Launch a ready-to-use VS Code workspace without hand-writing Kubernetes manifests.
- **Pay-As-You-Go Resources**: Pay only for the CPU, memory, and storage your IDE consumes.
- **Automatic Public HTTPS**: Access code-server securely over TLS with WebSocket support enabled out of the box.
- **Persistent Storage**: Retain `/home/coder` workspace files and settings across container restarts and resource adjustments.
- **Canvas & AI Dialog Operations**: Inspect resource cards, logs, terminal exec, and scaling settings directly in Sealos Canvas or the AI dialog.

## Deployment Guide

1. Open the [code-server template](https://sealos.io/products/app-store/code-server) and click **Deploy Now**.
2. Set `PASSWORD` to a strong password for web login and review the default resource specification (`2` CPU / `2048Mi` memory).
3. Wait 2-3 minutes for deployment to finish, then inspect the StatefulSet status and resource cards in Sealos Canvas.
4. Open the generated public HTTPS address from Canvas or the Sealos Desktop App shortcut.

## Login and Access

code-server uses single-password authentication driven by the `PASSWORD` deploy input (no separate username or signup step is required):

1. Open the public HTTPS URL assigned to your deployment (`https://<app_host>.<domain>`).
2. Enter the exact `PASSWORD` value you supplied in the deployment form and submit.
3. Once the VS Code workbench loads, open `/home/coder` or create project folders inside `/home/coder` so files persist on the attached volume.
4. **Password rotation / recovery**: If you forget or need to rotate the password, open the workload in Sealos Canvas, update the `PASSWORD` environment variable, and redeploy/restart the StatefulSet.

## Scaling

Keep code-server at `1` replica because `/home/coder` uses a `ReadWriteOnce` persistent volume tied to a single Pod. When working with large monorepos, Docker builds, or heavy language servers (Rust, Java, C++, or large TypeScript projects), scale CPU and memory vertically from the resource card in Sealos Canvas and expand the `/home/coder` PVC size from the storage panel as workspace files grow.

## Troubleshooting

### Password is rejected on sign-in

Verify the `PASSWORD` environment variable configured on the StatefulSet in Sealos Canvas. Update it if needed and restart the Pod so code-server reloads the credential (`Using password from $PASSWORD`).

### Out of memory (OOMKilled) during builds or language server indexing

Heavy compilers, npm/pip installs, or multiple language servers can exceed the default `2048Mi` memory limit. Raise the memory limit to `4096Mi` or higher in Sealos Canvas and restart the StatefulSet.

### Workspace files are missing after restart

Confirm that repositories and scripts are saved inside `/home/coder`. Files placed outside `/home/coder` reside in the ephemeral container filesystem and are cleared when the Pod restarts.

### Additional Support

- [code-server FAQ & Docs](https://coder.com/docs/code-server/FAQ)
- [code-server GitHub Issues](https://github.com/coder/code-server/issues)

## License

This Sealos template is distributed under the template repository license. Upstream code-server is licensed under the MIT License.
