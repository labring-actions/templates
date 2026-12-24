# Deploy and Host Dreeve on Sealos

Dreeve is a self-hosted dashboard for sports and fitness data, with activity imports, training-load analysis, gear tracking, segments, heatmaps, and long-term trends. This template deploys Dreeve 5.9.4 on Sealos Cloud as a single-replica StatefulSet running the web application and background daemon against shared persistent SQLite storage.

![Dreeve website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/dreeve/website-screenshot.webp)

## About Hosting Dreeve

Dreeve imports FIT, TCX, and GPX activity files from a watch folder or through the administrator panel. The web container serves the dashboard and admin interface, while the daemon container runs imports, automation rules, maintenance jobs, and notifications. Both containers use the same official image and mount the same database, file, render-cache, watch, and backup volumes.

The deployment uses SQLite at `/var/www/storage/database/dreeve.db`, uploaded activity files at `/var/www/storage/files`, a generated cache at `/var/www/build`, an import inbox at `/var/www/watch`, and local backups at `/var/www/backups`. Five 1Gi ReadWriteOnce volumes keep these directories separate and persistent across Pod replacements.

Sealos provisions the public HTTPS endpoint, Service, Ingress, persistent volumes, and desktop App entry. The first administrator signs in with the password chosen during deployment, completes the athlete profile, and can then import activities and explore the dashboard.

## Common Use Cases

- **Cycling and running history**: combine years of FIT, TCX, and GPX files into one training dashboard.
- **Training-load review**: compare fitness, fatigue, form, weekly strain, and sport-specific trends.
- **Gear maintenance**: track distance and usage for bikes, shoes, and other equipment.
- **Route and segment analysis**: review heatmaps, segment efforts, personal bests, and activity locations.
- **Private fitness archive**: retain activity files and statistics on infrastructure you control.
- **Local automation**: run scheduled imports, automation rules, backups, and notifications without a hosted account.

## Dependencies for Hosting Dreeve

The template includes the Dreeve web container, the Dreeve daemon, five persistent volumes, a Service, an HTTPS Ingress, and a Sealos App entry. It requires no external database, cache, or object storage.

### Deployment Dependencies

- [Dreeve website](https://dreeve.app/) - product overview, feature tour, and live demo
- [Dreeve documentation](https://docs.dreeve.app/) - installation, imports, integrations, and administration
- [Docker installation guide](https://docs.dreeve.app/getting-started/installation/) - official Compose topology and environment variables
- [Kubernetes installation guide](https://docs.dreeve.app/getting-started/installation-on-k8s/) - official app and daemon Pod layout
- [Dreeve GitHub repository](https://github.com/dreeveapp/dreeve) - source code, issues, and release history
- [Dreeve releases](https://github.com/dreeveapp/dreeve/releases) - version notes and upgrade history

## Implementation Details

**Architecture Components:**

- **Dreeve web StatefulSet**: one replica running `robiningelbrecht/dreeve:v5.9.4` on container port `8080`.
- **Web container**: runs the official FrankenPHP entrypoint, applies database migrations, and serves the dashboard and administrator panel.
- **Daemon container**: runs `bin/console app:daemon:run` for file imports, automation rules, scheduled maintenance, and notifications.
- **Database volume**: a 1Gi volume at `/var/www/storage/database` for the shared SQLite database.
- **Files volume**: a 1Gi volume at `/var/www/storage/files` for imported activity files and related data.
- **Build volume**: a 1Gi volume at `/var/www/build` for the shared render cache.
- **Watch volume**: a 1Gi volume at `/var/www/watch` for automatic file imports.
- **Backups volume**: a 1Gi volume at `/var/www/backups` for Dreeve-generated local backups.
- **Service and Ingress**: a ClusterIP Service on port `80` and a Sealos-managed HTTPS hostname.
- **App entry**: a Sealos desktop shortcut to the public URL.

**Configuration:**

- **Image**: `robiningelbrecht/dreeve:v5.9.4`
- **Administrator username**: `admin`
- **Administrator password**: the required `admin_password` deployment input
- **Session secret**: `APP_SECRET` receives a random 64-character value.
- **Public URL**: `APP_URL` uses the generated Sealos HTTPS hostname.
- **Import mode**: `IMPORT_MODE=files` enables FIT, TCX, and GPX imports from the watch folder and upload page.
- **Timezone**: `TZ=Asia/Shanghai`; change it in the StatefulSet when another timezone is required.
- **Proxy trust**: `TRUSTED_PROXIES=private_ranges` accepts forwarded client information from the Sealos ingress.
- **PHP memory**: the mounted `memory-limit.ini` sets `memory_limit = 1024M`; the container memory limit is `128Mi` for ordinary personal use.
- **Health checks**: startup, readiness, and liveness probes request `/` on port `8080`; the daemon startup probe waits for the SQLite file.
- **Password hashing**: a startup wrapper derives `ADMIN_PASSWORD_HASH` from the deployment password before invoking the official entrypoint.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit |
| --- | ---: | ---: | ---: | ---: |
| Dreeve web | 100m | 1 | 12Mi | 128Mi |
| Dreeve daemon | 100m | 1 | 12Mi | 128Mi |

Live validation covered administrator login, athlete-profile setup, a GPX upload, file import, the activity list, the dashboard, and a Pod replacement that preserved the account, profile, and imported activity. Sign in again after a Pod replacement because the generated bcrypt hash changes the session identity. The web container used about `88Mi` and the daemon about `30Mi`; both restarted zero times. A `500m` CPU limit throttled 89% of sampled CFS periods during cold start, while `1` CPU passed with about 5% throttling. Raise memory for large imports or large activity libraries; upstream recommends much more headroom for full-history processing.

## Why Deploy Dreeve on Sealos?

- **One-click deployment**: create the web and daemon containers, five volumes, Service, Ingress, and App entry together.
- **Managed HTTPS**: receive a public TLS hostname without configuring a reverse proxy.
- **Persistent SQLite storage**: keep the database, activities, cache, inbox, and backups across Pod replacements.
- **Kubernetes operations**: inspect logs, Pod status, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Resource control**: adjust CPU, memory, and storage from the StatefulSet resource card as the archive grows.
- **Pay-as-you-go infrastructure**: allocate compute and storage for a personal fitness archive.

## Deployment Guide

1. Open the [Dreeve template](https://sealos.io/products/app-store/dreeve) and click **Deploy Now**.
2. Enter an administrator password with at least 12 characters. Keep the generated application name and hostname.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL. Dreeve redirects to `/admin/login`.
5. Sign in as `admin` with the password from step 2.
6. Complete the athlete profile and save it.
7. Return to the app, upload FIT, TCX, or GPX files at **File upload**, then review **Activities** and the dashboard after the import completes.

## Login and Access

The administrator login page is available at `/admin/login`. The username is `admin`; the password is the `admin_password` value supplied during deployment. The template stores only a bcrypt hash of that password in the running container and generates a persistent session secret automatically.

The daemon imports files every five minutes. A manual import can be triggered after uploading files:

```bash
POD=$(kubectl get pod -n <namespace> -l app=<app-name> -o jsonpath='{.items[0].metadata.name}')
kubectl exec -n <namespace> "$POD" -c daemon -- bin/console app:import:files --no-interaction
```

Use **File upload** for browser uploads or copy files into `/var/www/watch` in the web container. The admin panel also exposes activity management, gear, automation rules, backups, and system settings.

## Importing Activities

Supported formats are `.fit`, `.tcx`, and `.gpx`. After upload, Dreeve stores the source file and processes it through the daemon. The activity list shows imported activities, while the dashboard calculates distance, moving time, elevation, training load, streaks, heatmaps, and milestones.

For one-time bulk imports, copy files into the watch volume and run the import command from the login section. Large histories need additional memory and CPU; monitor the daemon container for restarts and raise the container limits before importing a large archive.

## Scaling

Keep the StatefulSet at one replica. The web and daemon containers share one SQLite database and ReadWriteOnce volumes, so multiple replicas would create competing writers and separate storage. Scale vertically by increasing CPU and memory from the StatefulSet resource card.

The template uses `1` CPU and `128Mi` limits per container for a personal archive with ordinary imports. Increase the web and daemon limits together when importing large files, rebuilding caches, or serving several concurrent dashboard users. Expand the five volumes through the Sealos storage interface when the storage class supports online expansion.

## Troubleshooting

### The login page rejects the administrator password

Redeploy with a new `admin_password` value. The startup wrapper creates a fresh bcrypt hash from that input and the session secret remains stable. Confirm the username is `admin` and that the password input was not truncated by an external secret manager.

### Uploaded files remain in the queue

The daemon runs file imports every five minutes. Check that both containers are Ready, inspect the daemon logs, and trigger `app:import:files` with the command in the login section. A malformed activity file appears in **File imports** with its parsing error.

### The dashboard shows no activity after a successful import

Refresh the dashboard after the import finishes. Confirm the import summary reports one or more imported files, then open **Activities** to inspect the activity metadata. Use `app:import:refresh-activities-from-files` when derived fields need rebuilding.

### Weather or location details remain empty

Dreeve enriches imported activities through `api.open-meteo.com`, `archive-api.open-meteo.com`, and `nominatim.openstreetmap.org`. A blocked outbound connection or rate limit leaves the activity usable while its weather or reverse-geocoded location stays empty. Restore egress to those hosts, then use the activity's **Retry weather and reverse geocoding** action.

### The daemon or web container is OOMKilled

Large imports, cache rebuilds, and large history calculations use more memory than ordinary dashboard browsing. Raise both container memory limits together, then restart the Pod. Keep the mounted PHP `memory_limit` at or below the container memory limit.

### The Pod reports Pod Security warnings

The upstream FrankenPHP image starts as root and drops privileges inside its official entrypoint, so this template leaves the image security context intact. The namespace may report a restricted-profile warning while the containers remain functional. Use a namespace policy that permits the official image startup sequence.

### The public URL returns an ingress error

Confirm the Service has endpoints and the Ingress host matches the generated hostname. Check the Dreeve web logs for migration or startup errors. Files larger than the Ingress request limit are rejected before they reach Dreeve.

### Getting Help

- [Dreeve documentation](https://docs.dreeve.app/)
- [Dreeve GitHub issues](https://github.com/dreeveapp/dreeve/issues)
- [Dreeve Discord](https://discord.gg/p4zpZyCHNc)

## License

This Sealos template is provided for use with Sealos Cloud. Dreeve is licensed under the MIT License; see the [Dreeve repository](https://github.com/dreeveapp/dreeve/blob/master/LICENSE) for the complete license text.
