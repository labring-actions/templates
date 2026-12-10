# Deploy and Host Logseq on Sealos

Logseq is a privacy-first, open-source knowledge base for linked notes, journals, tasks, PDF annotations, and visual thinking. This Sealos template runs the official Logseq Web App behind a public HTTPS address, with graph files opened directly from a folder on the user's computer.

![Logseq website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/logseq/website-screenshot.webp)

## About Hosting Logseq

The Logseq Web App delivers the full browser interface for pages, journals, block references, linked references, queries, flashcards, whiteboards, and the plugin ecosystem. The included sample graph makes the interface usable immediately, while its built-in tutorial explains block editing, page links, tags, tasks, and priorities.

This template runs one Deployment using the official `ghcr.io/logseq/logseq-webapp` image pinned by digest. The container serves the compiled web application with Nginx on port `80`; a ClusterIP Service and Sealos Ingress publish the interface over HTTPS. The template creates no database, object storage bucket, credential, or persistent volume.

Graph content stays in the user's browser and selected local folder. **Add Graph** uses the File System Access API to request a directory, create Logseq files there, and write changes back to that folder. Sealos provides the HTTPS origin required by modern browsers for this API. Use a compatible desktop browser and keep regular backups of the selected graph folder.

## Common Use Cases

- **Personal Knowledge Management**: Connect daily notes, meeting notes, books, people, and projects through pages and block references.
- **Research and Writing**: Collect source material, outline ideas, annotate PDFs, and assemble longer documents from linked blocks.
- **Task and Project Tracking**: Use TODO states, priorities, schedules, deadlines, and queries in a daily journal workflow.
- **Study and Recall**: Turn notes into flashcards and navigate back through linked references while reviewing a topic.
- **Private Self-Hosting**: Control the public web entry while keeping graph files on the devices where you work.

## Dependencies for Logseq Hosting

The template includes the Logseq Web App Deployment, Service, HTTPS Ingress, and Sealos App entry. Graph storage depends on a supported local browser and a folder on the user's computer. There are no server-side database, cache, object storage, or secret dependencies.

### Deployment Dependencies

- [Logseq official site](https://logseq.com/) - Product overview and desktop downloads
- [Logseq Docker Web App guide](https://github.com/logseq/logseq/blob/master/docs/docker-web-app-guide.md) - Official container and HTTPS guidance
- [Logseq GitHub repository](https://github.com/logseq/logseq) - Source code, releases, and issue tracker
- [Logseq Web App container](https://github.com/logseq/logseq/pkgs/container/logseq-webapp) - Official image used by this template
- [Logseq documentation](https://docs.logseq.com/) - Feature guides and reference material
- [File System Access API support](https://caniuse.com/native-filesystem-api) - Browser compatibility for local graph folders

## Implementation Details

**Architecture Components:**

- **Logseq Web App Deployment**: One replica running the digest-pinned official image and serving the interface on port `80`.
- **Service**: ClusterIP port `80` forwarding to the Nginx container port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, and 30-day caching for static assets.
- **App entry**: Opens Logseq from the Sealos desktop using the generated public URL.
- **Local graph folder**: The browser reads and writes Markdown, Org-mode, asset, configuration, and database files in a folder chosen by the user.
- **Persistent storage**: No Kubernetes volume is required because the server hosts static assets while graph data remains client-side.

**Configuration:**

- **Image**: `ghcr.io/logseq/logseq-webapp@sha256:de87c4a26986278b52f778d4d28c03e32d68a7c7f42bae128614bcaa3f26c231`
- **Container port**: `80`
- **Public URL**: Generated from `defaults.app_host` and `SEALOS_CLOUD_DOMAIN`
- **Health checks**: HTTP startup, readiness, and liveness probes against `/`
- **Persistence path**: No server-side path; graphs live in the folder selected through **Add Graph**
- **Storage size**: No PVC
- **Timezone**: Journal dates follow the browser's local timezone; the container receives no application timezone setting
- **Credentials**: None generated; the template creates no account, password, API key, or bootstrapped login
- **First boot**: Opens with a non-persistent sample graph and a three-minute interactive tutorial
- **Browser requirement**: A desktop browser with File System Access API support and a secure HTTPS origin

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logseq Web App | 50m | 500m | 12Mi | 128Mi | None |

The final profile passed a cold start, sample-graph load, tutorial-page navigation, global search, and repeated browser refreshes with zero restarts. Live metrics measured approximately 1m CPU and 28Mi memory after interaction.

## Why Deploy Logseq on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Logseq on Sealos gives you:

- **One-Click Deployment**: Launch the official container without writing Deployment, Service, or Ingress manifests.
- **HTTPS for Local Graph Access**: Receive a managed public TLS address that satisfies the secure-context requirement of the File System Access API.
- **Client-Side Data Control**: Keep graph files on the computer where they are opened instead of uploading them to the server.
- **Low Baseline Cost**: Run the static web tier with a tested 50m CPU and 12Mi memory request profile.
- **Global Browser Access**: Open the same interface from any compatible desktop browser with the public URL.
- **Sealos Operations**: Inspect the Pod, logs, networking, and resource cards from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [Logseq template](https://sealos.io/products/app-store/logseq) and click **Deploy Now**.
2. Keep the generated application name and host, or set a host that is easy to recognize, then start the deployment.
3. Wait for the Deployment to become Ready, typically in 2-3 minutes. Use Canvas to follow the Pod and public Ingress status.
4. Open the public HTTPS URL in a compatible desktop browser such as Chrome or Edge.
5. Explore the sample graph and tutorial. Changes made there are temporary.
6. Select **Add Graph**, choose an empty folder or an existing Logseq graph folder, and allow read and write access.
7. Reload the page and confirm that the selected graph opens with its journals and pages intact.

## Accessing Logseq

Logseq uses no application account. Open the generated public URL and the interface loads immediately; there is no username, default password, registration flow, or password recovery path.

The URL publishes the web interface and does not create an authentication boundary. Graph content remains in the browser and selected local folder. On a later visit, reopen the graph folder if the browser asks for permission again.

## Using Logseq

- Use the left sidebar to switch between journals, pages, favorites, and recent work.
- Open the sample tutorial or press the search button to find pages, blocks, commands, and recent files.
- Select **Add Graph** to open a local graph folder for persistent editing.
- Press `Enter` to create a block, `Shift+Enter` for a line break, and `/` to open the command menu.
- Link pages with `[[page name]]`, tag content with `#tag`, and use block references to reuse ideas across notes.
- Open a daily journal to add tasks, priorities, schedules, and deadlines.
- Use the right sidebar to keep referenced pages and blocks visible while writing.
- Install community plugins and themes from the marketplace when additional workflows are needed.

## Scaling

The template runs one replica and sets the Sealos minimum and maximum replicas to `1`. The web tier is stateless, so additional replicas can serve the same interface behind the existing Service when traffic requires horizontal scaling. Update `spec.replicas` and both `deploy.cloud.sealos.io/minReplicas` and `deploy.cloud.sealos.io/maxReplicas` together, then roll out the Deployment.

Resource growth comes from browser assets and concurrent page loads rather than stored graph data. Raise the CPU or memory limits when many users load the application concurrently. No PVC needs resizing; grow storage on the client device that holds the graph, and keep independent backups of that folder.

## Troubleshooting

### Changes to the sample graph disappear

The bundled graph is a tutorial and intentionally does not save edits. Select **Add Graph**, choose a local folder, grant write access, and make changes in that graph.

### Add Graph does not open a folder picker

Use a desktop Chromium browser with File System Access API support and open the HTTPS Sealos URL. Check that browser permissions allow file and folder access. Reload the page after changing a browser privacy or permission setting.

### The browser asks for folder access on every visit

Browser permission persistence depends on the browser profile, site-data settings, and the selected folder. Allow persistent access for the Sealos host, keep the same browser profile, and reselect the graph folder when prompted.

### The public URL returns a gateway error

Check that the Pod is Ready and that the startup probe has passed. Open the Pod logs from Canvas and confirm that Nginx started successfully. A newly created Ingress can also need a short interval for TLS certificate and route provisioning.

### Pages load without styles or JavaScript after an upgrade

The Ingress caches JavaScript, CSS, and image assets for 30 days. Perform a hard refresh or clear the cached assets for the site after changing the image digest. If the problem remains, inspect the browser network panel for failed asset requests and review the Pod logs.

### The Pod stays Pending or restarts repeatedly

Review Pod events and resource usage in Canvas. Confirm that the namespace can schedule the `50m` CPU and `12Mi` memory request, and compare the memory limit against the current image requirements. The template needs no PVC, so storage binding errors indicate unrelated namespace resources.

### Getting Help

- [Logseq documentation](https://docs.logseq.com/)
- [Logseq forum](https://discuss.logseq.com/)
- [Logseq GitHub issues](https://github.com/logseq/logseq/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Logseq is licensed under the [GNU Affero General Public License v3.0](https://github.com/logseq/logseq/blob/master/LICENSE.md). This Sealos template is distributed under the templates repository license.
