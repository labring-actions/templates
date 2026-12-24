# Deploy and Host Degoog on Sealos

Degoog is a self-hosted search aggregator that queries multiple engines and merges their results into one privacy-focused page. It supports custom engines, autocomplete providers, plugins, themes, bangs, and result panels. This Sealos template runs Degoog 1.2.0 as a password-protected public search instance with a 1Gi persistent volume and managed HTTPS access.

![Degoog search results for Sealos Cloud](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/degoog/website-screenshot.webp)

## About Hosting Degoog

Degoog runs as one Bun process in a StatefulSet and listens on port `4444`. The web interface, search API, settings API, extension loader, and in-process cache share that process. A 1Gi volume at `/app/data` stores settings, search engines, autocomplete providers, plugins, themes, the extension-store checkout, caches, and the installation identifier.

This template enables public-instance mode and protects the settings console with the required `settings_password` input. Visitors can search immediately, while the password controls engine installation, server settings, API keys, and every operation that can run extension code.

The upstream project starts with no enabled search engine. This template seeds the official Bing engine and Bing autocomplete provider before the main container starts, so a new deployment can return results on its first search. In live testing Bing returned 10 results, a Pod restart reached Ready in 8 seconds, and all settings and engine files remained on the volume.

## Common Use Cases

- **Private search frontend**: Combine several engines behind one HTTPS address while keeping the browsing workflow consistent.
- **Community search instance**: Offer public search without exposing the administration and extension console.
- **Research workbench**: Add engines, bang commands, result panels, and autocomplete providers for a specific team.
- **Extension testing**: Run community engines, themes, and plugins against a persistent self-hosted installation.
- **Search API backend**: Use the JSON endpoints from compatible tools, dashboards, or custom clients.
- **Privacy-oriented deployment**: Keep engine credentials and server-side networking under your own control.

## Dependencies for Degoog Hosting

- A Sealos workspace with at least 1Gi of memory and 1Gi of persistent storage.
- Outbound HTTPS access to `github.com`, `api.bing.com`, and the search engines you enable.
- A strong password for the settings and administration console.
- A browser for the web interface and extension store.
- No external database, Redis, or object storage for this single-replica profile.

### Deployment Dependencies

- [Degoog website](https://degoog.org/) - Project homepage and public instances
- [Degoog documentation](https://degoog-org.github.io/docs/) - Settings, engines, plugins, transports, and deployment guides
- [Degoog GitHub repository](https://github.com/degoog-org/degoog) - Source code and releases
- [Degoog container image](https://github.com/degoog-org/degoog/pkgs/container/degoog) - GHCR image used by this template
- [Official extensions](https://github.com/degoog-org/official-extensions) - Bing engine and autocomplete source seeded by the init container
- [Environment variable reference](https://degoog-org.github.io/docs/environment-variables.html) - Runtime configuration and storage paths
- [Community extensions](https://degoog-org.github.io/community-extensions) - Additional engines, plugins, themes, and transports
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Degoog StatefulSet**: One replica running the Bun web server, search aggregation, settings console, extension loader, and in-process cache on port `4444`.
- **prepare-data init container**: Checks for `/app/data/engines/bing`; when missing, shallow-clones `degoog-org/official-extensions` and copies the Bing engine and Bing autocomplete provider into the data volume.
- **Data volume**: A 1Gi volume at `/app/data` for engines, autocomplete providers, themes, plugins, store repositories, settings, caches, and settings sessions.
- **Service**: ClusterIP port `80` forwarding to the Degoog HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, buffering disabled, 300-second proxy timeouts, and extended request-header buffers.
- **App entry**: Opens the search page at `/`.
- **Protected console**: `/settings` and `/admin` lead to the password-gated administration interface.
- **Search APIs**: `/api/search`, `/api/suggest`, and `/api/suggest/opensearch` provide JSON search and suggestion responses.

**Configuration:**

- **Image**: `ghcr.io/degoog-org/degoog:1.2.0`
- **HTTP port**: `4444`
- **Public-instance mode**: `DEGOOG_PUBLIC_INSTANCE=true`
- **Settings password**: value of the required `settings_password` input, passed through `DEGOOG_SETTINGS_PASSWORDS`
- **Public URL**: `DEGOOG_BASE_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Data directory**: `DEGOOG_DATA_DIR=/app/data`
- **Proxy handling**: `DEGOOG_DISTRUST_PROXY=false` so Sealos proxy headers identify client IPs correctly
- **Home directory**: `HOME=/app/data/home`
- **Seeded search source**: the official Bing engine at `/app/data/engines/bing`
- **Seeded autocomplete source**: the official Bing provider, loaded from `/app/data/autocomplete/bing-autocomplete`
- **Health checks**: `GET /readyz` for startup, readiness, and liveness
- **Settings session**: a password login issues a secure, HTTP-only settings cookie valid for 24 hours
- **Security context**: runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Degoog | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| prepare-data (init) | 50m | 500m | 51Mi | 512Mi | - |

The values above are the live-tested profile. The seeded Bing engine returned 10 results, correct and incorrect settings passwords returned `200` and `401`, and a Pod restart preserved the engine and settings. The main container used about `33Mi` while idle and `55Mi` during a 64-second window of 12 searches and 3 suggestion requests; that window used about `8.4m` of average CPU and added no throttled CFS periods. Cold start completed with 6 throttled periods at the 1 CPU limit, and the tested Pod reached Ready with zero restarts.

## Why Deploy Degoog on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for Degoog in one interface:

- **One-Click Deployment**: Create the StatefulSet, persistent volume, Service, Ingress, and App entry from one template.
- **Managed HTTPS**: Publish the search page on a stable public hostname with an automatically managed certificate.
- **Persistent Extensions**: Keep engines, themes, plugins, and settings on a dedicated volume across restarts.
- **Resource Control**: Adjust CPU and memory from the resource card as searches, extensions, or traffic grow.
- **Operations Visibility**: Inspect Pod logs, events, and resource usage from Canvas or the Sealos AI dialog.
- **Pay-As-You-Go Capacity**: Start with a small footprint and raise limits when the instance becomes public or busy.

## Deployment Guide

1. Open the [Degoog template](https://sealos.io/products/app-store/degoog) and click **Deploy Now**.
2. Enter a strong password for the settings console.
3. Confirm the generated application name and deploy with the default resources.
4. Wait 2-3 minutes for the container and HTTPS certificate to become ready.
5. Open the App card, enter a query, and confirm that the seeded Bing engine returns results.

### Access and Initial Setup

The public search page has no account login. Type a query on the home page and submit it; Degoog sends the request through its server-side Bing engine and renders the merged results. The settings gear opens the protected console.

Degoog uses a password-only settings form. Enter the value supplied as `settings_password`. A correct password creates a secure session for 24 hours, and an incorrect password returns `401`. The first visit should confirm the search page, the settings page, and one live search.

To change the password later, update the `settings_password` input and redeploy. Degoog fingerprints the current password environment variable at startup, signs out sessions created under the old value, and accepts the new value on the next login. The volume and installed extensions remain in place.

### Install More Search Sources

Open the settings console, select **Store**, and use the official extension repository to install additional engines, autocomplete providers, themes, and plugins. Installed extensions remain on `/app/data` across Pod restarts.

Plugins and transports can run server-side code. Review the source of community extensions before installing them. After adding or updating an engine, use the **Engines** tab to enable it, set its weight, and choose the result tabs where it should run.

The template seeds Bing because it was the only public search engine that returned results consistently from the test cluster. Bing autocomplete is also installed, while its live suggestions depend on server access to `api.bing.com`; an empty suggestion list leaves normal searches available.

## Scaling

Degoog stores its configuration and extensions on one ReadWriteOnce volume and uses an in-process cache, so this template runs one replica. Scale vertically by raising the CPU limit when many engines answer concurrently, and raise the memory limit when many extensions, store repositories, or result panels stay loaded. Use the resource card to apply new values; the Pod restarts with the updated limits.

The 1Gi volume holds engines, plugins, themes, cache data, and the extension repository. Remove unused installed extensions from the Store, clear Degoog caches from the settings console, and expand the `vn-appvn-data` PVC when the working set approaches capacity.

For multiple replicas, the upstream project supports shared Valkey and PostgreSQL deployments. This template keeps the single-replica, file-backed profile. Move to an external cache and database topology before adding replicas.

## Troubleshooting

### A search returns no results

Open the settings console and check that at least one engine is installed and enabled under **Engines**. The template seeds Bing; if `/app/data/engines/bing` is missing, the init container clones the official extensions repository on the next Pod start. Confirm that the Pod can reach `github.com` and the selected engine's search domain.

### The prepare-data init container fails

The init container needs outbound HTTPS access to GitHub. Inspect its log with `kubectl logs <pod> -c prepare-data`. A failed clone leaves `/app/data/engines/bing` absent and blocks startup. Restore GitHub egress, delete the Pod, and wait for the StatefulSet to recreate it. Files already present on the volume do not trigger another clone.

### Bing autocomplete shows an empty suggestion list

The Bing autocomplete provider calls `https://api.bing.com/osjson.aspx`. Network filtering, regional blocking, or an empty upstream response produces an empty array while ordinary Bing searches continue to work. Install another autocomplete provider from the Store or leave suggestions disabled.

### The settings password is rejected or lost

Open the deployment inputs and confirm the current `settings_password`. Update it and redeploy when the value is unknown. Degoog reads `DEGOOG_SETTINGS_PASSWORDS` on startup and invalidates sessions tied to the previous password. Updating the input preserves the volume and installed extensions.

### A new engine does not appear after installation

Reload the settings page and check the Store's installed list. Some extension types require a Degoog restart; use the restart prompt or restart the Pod from Sealos. After restart, confirm the extension directory exists under `/app/data/engines`, `/app/data/plugins`, or the matching extension path, then enable it in the relevant settings tab.

### The volume fills up or the instance becomes slow

The 1Gi volume holds store repositories, extensions, and cache data. Remove unused extensions, clear caches from **Settings** → **Server**, and inspect volume usage from Sealos. Expand `vn-appvn-data` when the collection of engines, plugins, or themes no longer fits. Raise the memory limit when several result panels and extensions stay active.

### The Pod restarts while loading an extension

An incompatible or faulty plugin can terminate the Bun process. Check the main container log for the last extension loaded, then remove its directory from `/app/data` or disable it through the settings console. Reproduce with one engine and one plugin at a time to identify the extension that breaks startup.

### Getting Help

- [Degoog documentation](https://degoog-org.github.io/docs/)
- [Degoog GitHub issues](https://github.com/degoog-org/degoog/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Degoog is released under the [GNU Affero General Public License v3.0](https://github.com/degoog-org/degoog/blob/main/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the Degoog project. This Sealos template is distributed under the templates repository license.
