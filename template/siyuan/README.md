# Deploy and Host SiYuan on Sealos

SiYuan is a privacy-first, self-hosted knowledge workspace with block references, Markdown editing, databases, search, and local file storage. This template deploys SiYuan 3.8.12 as one StatefulSet with a persistent workspace volume and an HTTPS endpoint on Sealos Cloud.

![SiYuan website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/siyuan/website-screenshot.webp)

## About Hosting SiYuan

SiYuan stores a workspace as an on-disk notebook collection. The browser client connects to the Go kernel, which serves the editor, indexes block-level content, handles references, and writes every document to the mounted workspace.

This template runs the official `b3log/siyuan:v3.8.12` image on port `6806`. It creates one StatefulSet, a 1Gi ReadWriteOnce workspace volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The image entrypoint starts as root, prepares the workspace ownership, and drops the kernel process to UID and GID `1000`.

The `access_auth_code` input protects the web workspace. An unauthenticated request to `/` redirects to the lock screen, while `/api/system/version` remains available for health checks. After unlock, the browser receives an application session and can edit documents, search indexed blocks, and reopen the workspace after a Pod replacement.

## Common Use Cases

- **Personal Knowledge Base**: Combine notes, daily logs, references, and project material in a linked workspace.
- **Technical Documentation**: Write Markdown documents with block references, code blocks, tables, and formulas.
- **Research Databases**: Build structured attribute views for reading lists, contacts, tasks, and project registers.
- **Local-First Ownership**: Keep notes as files in the persistent SiYuan workspace and back up the volume directly.
- **Flashcard and Review Workflows**: Turn blocks into spaced-repetition cards and review them in the browser.
- **Remote Note Taking**: Use the same HTTPS workspace from laptops, tablets, and other trusted devices.

## Dependencies for SiYuan Hosting

The template includes one SiYuan StatefulSet, a 1Gi workspace volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. PostgreSQL, Redis, and external object storage are unnecessary for this deployment.

### Deployment Dependencies

- [SiYuan website](https://b3log.org/siyuan/en/) - Product overview, downloads, and pricing
- [SiYuan GitHub repository](https://github.com/siyuan-note/siyuan) - Source code, issues, and release notes
- [Docker hosting guide](https://github.com/siyuan-note/siyuan/blob/master/README.md#docker-hosting) - Official workspace, entrypoint, and access-code options
- [SiYuan container image](https://hub.docker.com/r/b3log/siyuan) - Published image tags and platform variants
- [SiYuan releases](https://github.com/siyuan-note/siyuan/releases) - Version history and changelogs
- [SiYuan user guide](https://b3log.org/siyuan/en/guide/) - Editor, block, database, and synchronization documentation

## Implementation Details

**Architecture Components:**

- **SiYuan StatefulSet**: One replica running `b3log/siyuan:v3.8.12` on container port `6806`.
- **Workspace volume**: A 1Gi ReadWriteOnce claim at `/siyuan/workspace` stores notebooks, assets, configuration, and the local search database.
- **SiYuan kernel**: Serves the browser application, block index, document API, search, and optional synchronization settings.
- **Service**: ClusterIP port `80` forwards to the SiYuan HTTP port.
- **Ingress**: A Sealos-managed HTTPS host with a 32Mi request-body limit, larger request headers, 300-second proxy timeouts, and 30-day static-asset caching.
- **App entry**: Opens the SiYuan workspace from the Sealos desktop.

**Configuration:**

- **Image**: `b3log/siyuan:v3.8.12`
- **Web port**: `6806`
- **Service port**: `80`
- **Access control**: Required `access_auth_code` input, generated as a 24-character value by default and passed through `SIYUAN_ACCESS_AUTH_CODE`
- **Workspace**: `/siyuan/workspace` through `SIYUAN_WORKSPACE_PATH` and the `serve --workspace` argument
- **Runtime identity**: The official entrypoint drops the kernel from root to PUID and PGID `1000`
- **Timezone**: `Asia/Shanghai`
- **Persistent storage**: One 1Gi ReadWriteOnce workspace claim
- **Ephemeral storage**: Requests 1Gi and limits 2Gi for image layers, entrypoint ownership work, and runtime scratch files
- **Health checks**: HTTP startup, readiness, and liveness probes against `/api/system/version`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| SiYuan | 50m | 500m | 25Mi | 256Mi | 1Gi workspace |

The profile passed access-code login, document editing, global search, and a full Pod replacement with the document and session intact. Runtime usage settled near `7m` CPU and `112Mi` memory with zero restarts. The 256Mi memory limit leaves room for block indexing and several browser tabs. Raise it for very large workspaces or plugin-heavy use.

## Why Deploy SiYuan on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying SiYuan on Sealos gives you:

- **One-Click Deployment**: Launch the StatefulSet, Service, Ingress, persistent workspace, and App entry as one application.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for the workspace.
- **Durable Workspace Storage**: Keep notebooks and assets on a dedicated persistent volume that survives Pod replacement.
- **Managed Access Control**: Generate the workspace access code from a deployment input and rotate it through the environment.
- **Browser-Based Editing**: Reach the same workspace from any trusted device with a modern browser.
- **Kubernetes Operations**: Inspect Pods, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Updates**: Recreate from a newer SiYuan image tag while the workspace volume remains in place.

## Deployment Guide

1. Open the [SiYuan template](https://sealos.io/products/app-store/siyuan) and click **Deploy Now**.
2. Keep the generated `access_auth_code`, or replace it with a strong value and record it for the first unlock.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and enter the access code on the SiYuan lock screen.
5. Select the existing notebook, open a document, and add a block to confirm editing works.
6. Use the search control in the top bar to query the new content, then configure themes or optional synchronization from the workspace menu.

## Login and Access

The first browser visit redirects to `/check-auth`. Enter the value supplied in `access_auth_code`; the template passes it to `SIYUAN_ACCESS_AUTH_CODE`. A correct code opens the notebook workspace and creates an application session. Changing the environment value or rebuilding the instance with a new workspace requires a fresh unlock.

`/api/system/version` is public and returns the running kernel version, which is why it serves as the probe endpoint. Workspace and document APIs require the unlocked session. The access code provides full workspace access, so treat it as an administrator credential and restrict the Sealos namespace to trusted operators.

## Scaling

SiYuan runs one StatefulSet because the kernel writes to one workspace directory and the volume uses ReadWriteOnce access. Multiple browsers can share the same replica, while separate teams should use separate instances and volumes.

Adjust CPU or memory from the StatefulSet resource card when indexing a large workspace, rendering heavy documents, or keeping many tabs open. Expand the workspace claim through the Sealos storage interface when the storage class supports online expansion, and take a workspace backup before changing capacity. A second replica would require a shared-writer storage design and coordinated kernel state, so scale vertically for this template.

## Troubleshooting

### The lock screen rejects the access code

Check the `SIYUAN_ACCESS_AUTH_CODE` value in the StatefulSet environment and compare it with the deployment input. After changing it, wait for the rollout and use the new value in a fresh browser tab.

### The Pod is evicted for ephemeral storage

The official entrypoint adjusts ownership under `/opt/siyuan` and `/home/siyuan`, and the container also keeps runtime scratch data. The template requests 1Gi and limits 2Gi of ephemeral storage. Increase the limit before installing many plugins or processing unusually large assets.

### Startup remains on the health probe

Open `/api/system/version` and inspect the Pod logs for kernel database or certificate initialization errors. Confirm the workspace PVC is Bound and writable by UID and GID `1000`. The first start can rebuild the block index, so allow the 5-minute startup window to complete.

### The public URL returns 503 after a replacement

Wait for the StatefulSet to report `1/1 Ready`, then reload the page. The Ingress removes the old Pod endpoint during replacement, and the new kernel needs several seconds to restore the workspace database before the Service has a healthy backend.

### A document is missing after an update

Confirm the StatefulSet still mounts `vn-siyuanvn-workspace` at `/siyuan/workspace` and that the original PVC remains Bound. Deleting the Instance or workspace claim removes the notebook data. Take a volume snapshot or file-level backup before recreating the application.

### Getting Help

- [Docker hosting guide](https://github.com/siyuan-note/siyuan/blob/master/README.md#docker-hosting)
- [SiYuan user guide](https://b3log.org/siyuan/en/guide/)
- [SiYuan GitHub issues](https://github.com/siyuan-note/siyuan/issues)

## License

SiYuan is licensed under the GNU Affero General Public License v3.0. The source repository contains the complete license text and third-party notices.
