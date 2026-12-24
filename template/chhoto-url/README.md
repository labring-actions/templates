# Deploy and Host Chhoto URL on Sealos

Chhoto URL is a lightweight self-hosted URL shortener written in Rust. This Sealos template runs Chhoto URL 7.11.12 with a persistent SQLite database, an administrator password from the deployment form, click counting, QR codes, custom slugs, and a public HTTPS address.

![Chhoto URL website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/chhoto-url/website-screenshot.webp)

## About Hosting Chhoto URL

Chhoto URL turns long links into short links that redirect immediately, without an interstitial page. The interface supports custom slugs, link expiration, notes, filtering, hit counts, edit and delete actions, and QR code generation. Authentication uses a single administrator password, and each short link can also receive an expiration time.

This template runs one StatefulSet with the official `sintan1729/chhoto-url:7.11.12-alpine` image. The application listens on port `4567`, and a 1Gi persistent volume at `/data` stores `urls.sqlite`, its WAL files, and automatic backups. A ClusterIP Service publishes the application internally, and a Sealos Ingress provides the public HTTPS address.

The administrator password comes from the `CHHOTO_PASSWORD` deployment input, which defaults to a generated value. The application enables WAL mode, uses temporary `307` redirects, generates adjective-noun slugs, and starts even when the password is empty. This template requires a password input and keeps authentication enabled.

## Common Use Cases

- **Personal Link Management**: Keep branded short links for a blog, portfolio, or documentation site.
- **Team Campaign Links**: Create memorable links for launches, newsletters, and social posts.
- **Expiring Share Links**: Set a deadline for temporary files, event pages, or private resources.
- **Link Inventory**: Track destinations, notes, expiration dates, and hit counts in one table.
- **QR Code Sharing**: Generate a QR code for any short link directly from the dashboard.

## Dependencies for Chhoto URL Hosting

The template includes the Chhoto URL StatefulSet, persistent SQLite volume, administrator password input, Service, HTTPS Ingress, and Sealos App entry. Chhoto URL uses an embedded SQLite database, so no external database or cache is required.

### Deployment Dependencies

- [Chhoto URL official site](https://chhoto.link) - Product overview and public demo
- [Chhoto URL documentation](https://github.com/SinTan1729/chhoto-url/blob/main/docs/INSTALLATION.md) - Configuration and deployment reference
- [Chhoto URL repository](https://github.com/SinTan1729/chhoto-url) - Source code and release notes
- [Chhoto URL Docker image](https://hub.docker.com/r/sintan1729/chhoto-url) - Official container image used by this template
- [Sealos App Store](https://sealos.io/products/app-store/chhoto-url) - One-click deployment entry

## Implementation Details

**Architecture Components:**

- **Chhoto URL StatefulSet**: One replica running `sintan1729/chhoto-url:7.11.12-alpine` on port `4567`, with a separate health listener on port `1729`.
- **Administrator password**: The required `CHHOTO_PASSWORD` input is injected directly into the application container.
- **Data volume**: A 1Gi volume mounted at `/data` for `urls.sqlite`, WAL files, and automatic backups.
- **Service**: ClusterIP port `80` forwarding to the application HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit and 300-second proxy timeouts.
- **App entry**: Opens the shortener dashboard from the Sealos desktop.

**Configuration:**

- **Image**: `sintan1729/chhoto-url:7.11.12-alpine`
- **Application port**: `4567`
- **Health port**: `1729`, bound to `127.0.0.1` inside the container
- **Public URL**: Injected through `CHHOTO_SITE_URL` for clipboard links, generated short links, and QR codes
- **Database**: `/data/urls.sqlite` with WAL journaling and full ACID synchronous mode
- **Redirects**: `CHHOTO_REDIRECT_METHOD=TEMPORARY` returns `307` redirects
- **Slug style**: `CHHOTO_SLUG_STYLE=Pair` with `CHHOTO_TRY_LONGER_SLUG=True`
- **Authentication**: `CHHOTO_PASSWORD` comes from the deployment input; `CHHOTO_EXIT_ON_NO_AUTH=True`
- **Backups**: Automated SQLite backups are written under `/data/backups`
- **Health checks**: Exec startup and readiness probes call `wget -qO- http://127.0.0.1:1729/healthz`
- **Timezone**: `Asia/Shanghai`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chhoto URL | 50m | 500m | 12Mi | 128Mi | 1Gi |

The profile passed a cold start, password login, custom short-link creation, browser redirect, QR code rendering, hit counting, link deletion, and a Pod replacement with persistent data and zero application restarts. Steady usage measured about 3m CPU and 3Mi memory.

## Why Deploy Chhoto URL on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying Chhoto URL on Sealos gives you:

- **One-Click Deployment**: Launch the shortener without assembling StatefulSet, Service, and Ingress resources.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate.
- **Persistent Links**: Keep the SQLite database and automatic backups on a dedicated volume.
- **Low Baseline Cost**: Run the service with a tested 50m CPU and 12Mi memory request profile.
- **Sealos Operations**: Inspect the StatefulSet, logs, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Upgrades**: Change the image tag and roll the StatefulSet while the data volume remains attached.

## Deployment Guide

1. Open the [Chhoto URL template](https://sealos.io/products/app-store/chhoto-url) and click **Deploy Now**.
2. Keep the generated application name and password in the `CHHOTO_PASSWORD` field, or replace the password with your own value.
3. Wait for deployment to complete, typically in 2-3 minutes. Use Canvas to follow the StatefulSet, Pod, and volume status.
4. Open the public URL, enter the administrator password, and click **Login**.
5. Paste a destination URL, optionally enter a custom short slug, and click **Shorten!**.
6. Open the generated short link to confirm the redirect, then review the hit count in the Active links table.

## Using Chhoto URL

- Enter a long URL in the **Long URL** field and click **Shorten!** to generate a random adjective-noun slug.
- Enter a value in **Short URL** to choose a custom slug. Lowercase letters, digits, hyphens, and underscores are supported.
- Open **More options** to set an expiration time or add notes during creation.
- Use the filter above the Active links table to search by short link, destination, or notes.
- Use the action buttons to copy a short link, display its QR code, inspect metadata, edit the destination, or delete it.
- Open **logout** in the header to end the administrator session.
- Open `/<short-link>` in any browser to receive a `307` redirect to the stored destination.

## Administrator Access

The deployment form shows the `CHHOTO_PASSWORD` value, and a random password is supplied by default. Record that value before deploying; the Instance manifest also keeps it in the container environment. To rotate the password, update the environment value in the Instance and restart the Pod.

The public homepage shows the login dialog because authentication is enabled. Chhoto URL has a single administrator role; it has no user registration or password recovery email flow. Store the password in a password manager after the first login.

## Scaling

Run Chhoto URL as a single replica. The SQLite database uses a ReadWriteOnce volume and serves one writer, and multiple replicas would maintain independent state. For higher traffic, raise the CPU and memory limits in Canvas while keeping one replica. The 1Gi volume holds the database and seven daily backups; expand the volume when link volume or backup growth approaches the limit.

## Troubleshooting

### The Pod stays Pending

Check that the namespace has 1Gi of available storage for the data volume. Review Pod events in Canvas for volume-binding or scheduling errors.

### Login rejects the generated password

Use the exact `CHHOTO_PASSWORD` value shown in the deployment form or stored in the Instance manifest. Environment changes require a Pod restart.

### The public URL returns a gateway error during startup

The application initializes SQLite and creates the first automatic backup before it starts listening. Wait for the readiness probe to pass and reload the page. If the error persists, inspect the Pod logs for volume permission or database errors.

### Short links return 404 after an upgrade

Confirm that the container startup command still sets `CHHOTO_DB_URL` to `/data/urls.sqlite` and that the Pod mounted the same PersistentVolumeClaim. A replacement volume creates an empty database, so restore a backup from `/data/backups` before serving traffic.

### The health probe fails

Chhoto URL binds its health listener to `127.0.0.1:1729`, so the probe runs inside the container. Confirm that the image includes `wget` and that port `1729` remains enabled. The Alpine image includes the required tooling.

### Getting Help

- [Chhoto URL installation guide](https://github.com/SinTan1729/chhoto-url/blob/main/docs/INSTALLATION.md)
- [Chhoto URL GitHub issues](https://github.com/SinTan1729/chhoto-url/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Chhoto URL is licensed under the [MIT License](https://github.com/SinTan1729/chhoto-url/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
