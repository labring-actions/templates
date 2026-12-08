# Deploy and Host Dashy on Sealos

Dashy is a self-hosted start page for organizing links, status widgets, homelab services, and team resources in a customizable dashboard. This template runs Dashy 4.10.0 as a persistent, single-replica web application on Sealos Cloud.

![Dashy dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dashy/website-screenshot.webp)

## About Hosting Dashy

Dashy serves a browser-based dashboard backed by a YAML configuration file. Sections, items, icons, themes, layouts, search behavior, and widgets are rendered from that configuration. The editor can preview changes, save them to disk, or export the configuration for version control.

This template provisions a StatefulSet, a 1Gi persistent volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. A bootstrap init container copies the initial configuration into the volume when `conf.yml` is absent. Later edits made through Dashy's **Save to disk** action survive Pod restarts and rolling updates.

Dashy opens as a public dashboard with authentication disabled. The default configuration includes a welcome group, an infrastructure group, documentation links, and the Sealos website. Add authentication in `conf.yml` when the dashboard needs private access.

## Common Use Cases

- **Homelab launchpad**: Keep self-hosted services, storage consoles, and monitoring tools one click away.
- **Team resource directory**: Organize runbooks, dashboards, repositories, and internal tools by project.
- **Operations overview**: Add widgets for service status, weather, RSS feeds, markets, or release notes.
- **Personal start page**: Group bookmarks by category and filter them from the built-in search box.
- **Environment navigation**: Publish separate development, staging, and production link groups with shared branding.

## Dependencies for Dashy Hosting

The template includes the Dashy StatefulSet, persistent configuration volume, Service, Ingress, and App entry. Dashy requires a modern browser with JavaScript enabled. The default configuration uses remote icons and optional widgets that fetch public data from their upstream providers.

### Deployment Dependencies

- [Dashy official website](https://dashy.to) - Product overview and hosted documentation
- [Dashy documentation](https://dashy.to/docs) - Configuration, authentication, widgets, and deployment guides
- [Dashy GitHub repository](https://github.com/Lissy93/dashy) - Source code, releases, and issue tracker
- [Dashy Docker image](https://hub.docker.com/r/lissy93/dashy) - Container image used by this template
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, and networking guides

## Implementation Details

**Architecture Components:**

- **Dashy StatefulSet**: One replica running `lissy93/dashy:4.10.0` on port `8080`.
- **Persistent volume**: A 1Gi volume mounted at `/app/user-data` for `conf.yml` and dashboard assets.
- **Bootstrap init container**: Copies the initial configuration into the volume only when no configuration exists.
- **Service and Ingress**: ClusterIP port `8080` and a Sealos-managed HTTPS public host.
- **Sealos App entry**: Opens the dashboard directly from the Sealos desktop.

**Configuration:**

- **Initial dashboard**: The ConfigMap provides the Welcome and Infrastructure groups, document links, and the Sealos website card.
- **Editor persistence**: Use **Edit mode** and **Save to disk** to write changes to the persistent volume.
- **Authentication**: Disabled by default. Configure users or OIDC in `conf.yml` when access control is required.
- **Image and port**: `lissy93/dashy:4.10.0`, container port `8080`, Service port `8080`.
- **Health checks**: Startup, readiness, and liveness probes request `/` on the HTTP port.
- **Security context**: The main and init containers run as UID/GID `1000` with privilege escalation disabled and all Linux capabilities dropped.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dashy | 50m | 500m | 25Mi | 256Mi | 1Gi |
| Bootstrap init | 50m | 500m | 12Mi | 128Mi | Shared with Dashy |

The final profile completed a cold start, browser validation, search filtering, configuration persistence, a Pod restart, and a 60-second request window with zero container restarts and no new CPU throttling periods.

## Why Deploy Dashy on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Dashy on Sealos gives you:

- **One-click deployment**: Start from the App Store and avoid writing Kubernetes manifests.
- **Managed HTTPS**: Receive a public domain and certificate for the dashboard.
- **Persistent configuration**: Keep dashboard edits on a managed volume across restarts.
- **Canvas operations**: Inspect the StatefulSet, Service, Ingress, volume, and logs from the Sealos Canvas.
- **AI-assisted updates**: Describe resource or configuration changes in the Canvas dialog.
- **Pay-as-you-go resources**: Begin with a compact profile and raise limits as traffic grows.

## Deployment Guide

1. Open the [Dashy template](https://sealos.io/products/app-store/dashy) and click **Deploy Now**.
2. Review the generated application name, host, and resource plan, then start the deployment.
3. Wait for deployment to complete, typically in 2-3 minutes. Sealos opens the Canvas after the resources are created.
4. Open the public URL from the App entry. Dashy loads without a sign-in prompt.
5. Confirm that the Welcome and Infrastructure groups are visible, type `Sealos` in the search box, and verify that the Sealos card remains.
6. Open **Options**, choose **Edit mode**, and click **Save to disk** to confirm write access to the persistent volume.
7. Return to the Canvas to inspect the StatefulSet, Service, Ingress, PVC, and logs.

## Configuration

Use the dashboard editor for link and layout changes, or update the ConfigMap in the template for repeatable defaults. The bootstrap script copies the initial file only when the persistent volume has no `conf.yml`, so existing edits remain intact during Pod restarts.

Authentication, OIDC, status checks, RSS widgets, and custom themes are configured in `conf.yml`. The Dashy documentation includes examples for basic authentication, Keycloak, and alternative identity providers.

## Scaling

Dashy uses a single configuration volume and one application replica by default. For personal and small-team dashboards, keep one replica and increase CPU or memory limits from the StatefulSet resource card when widgets or concurrent editors need more headroom. A multi-replica layout requires shared write coordination for `conf.yml`; the current template prioritizes a single writer with durable configuration.

When a larger deployment is necessary, move shared dashboard assets to object storage, place configuration in a controlled deployment pipeline, and scale replicas only after the configuration workflow is read-only from the application Pods.

## Troubleshooting

### Dashboard changes disappear

Confirm that you clicked **Save to disk** in Dashy's edit panel, then inspect the StatefulSet volume and the `/app/user-data/conf.yml` file. The bootstrap init container preserves an existing file, so delete only the intended configuration when a reset is necessary.

### The dashboard reports an invalid configuration

Open the Pod logs and look for the configuration schema check. Restore the previous `conf.yml` from the volume backup or use **Export configuration** in the editor before making large changes.

### The page returns HTTP 503 after a restart

The StatefulSet may still be starting or the Service may have no ready endpoint. Wait for the Pod to become Ready, then reload the public URL. Inspect startup and readiness probes when the condition persists.

### External widgets show unavailable data

Widgets that fetch RSS feeds, markets, weather, or release information depend on their upstream providers. Check the provider URL and network policy, and remove optional widgets that cannot reach their data source.

### Getting Help

- [Dashy configuration documentation](https://dashy.to/docs/configuring)
- [Dashy authentication documentation](https://dashy.to/docs/authentication)
- [Dashy GitHub issues](https://github.com/Lissy93/dashy/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Dashy is licensed under the [MIT License](https://github.com/Lissy93/dashy/blob/master/LICENSE). This Sealos template is distributed under the templates repository license.
