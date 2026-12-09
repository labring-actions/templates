# Deploy and Host FOSSBilling on Sealos

FOSSBilling is a free, open-source billing and client management platform for hosting businesses. It combines client accounts, product catalogs, orders, invoices, support tickets, and payment adapters in one PHP application. This template deploys FOSSBilling 0.8.9 on Sealos Cloud as a single-replica Deployment backed by KubeBlocks MySQL 8.4, a persistent application volume, and an HTTPS Ingress.

![FOSSBilling admin dashboard](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/fossbilling/website-screenshot.webp)

## About Hosting FOSSBilling

The FOSSBilling image bundles Apache 2.4 and PHP 8.5 in one container and listens on port `80`. The application tree lives on a 1Gi persistent volume at `/var/www/html`, so `config.php`, themes, extensions, and uploaded files survive Pod replacement. MySQL stores clients, products, orders, invoices, transactions, tickets, and system settings.

The template automates the browser installer. A `wait-for-mysql` init container waits for the KubeBlocks endpoint and creates the `fossbilling` database. A `seed-app-data` init container copies the image application tree to the volume on first boot and assigns ownership to `www-data`. An `installer` sidecar then submits the local installation form with the administrator inputs, database credentials, USD currency, public URL, and trusted proxy ranges. Once `config.php` exists, the installer idles and the main container serves the application.

The image starts a cron daemon alongside Apache. The `www-data` crontab runs `/usr/local/bin/php /var/www/html/cron.php` every five minutes for invoice generation, recurring services, and scheduled tasks.

## Common Use Cases

- **Hosting billing**: sell shared hosting, VPS, domains, and recurring service plans with automated invoices.
- **Client management**: keep contact details, services, balances, and account history in one client area.
- **Order processing**: publish a storefront, collect orders, and convert them into invoices and services.
- **Support operations**: run help desk tickets, canned responses, and a knowledge base from the same admin area.
- **Payment instructions**: use the built-in Custom gateway for bank transfers and manual payment workflows, or enable PayPal.
- **Small hosting businesses**: replace spreadsheets and ad hoc invoicing with a self-hosted billing system.

## Dependencies for Hosting FOSSBilling

The template includes the FOSSBilling Deployment, a 1Gi application volume, a KubeBlocks MySQL 8.4 cluster with a 1Gi data volume, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry.

### Deployment Dependencies

- [FOSSBilling website](https://fossbilling.org/) - product overview and feature list
- [FOSSBilling documentation](https://docs.fossbilling.org/) - administration, extensions, and configuration guides
- [FOSSBilling installation guide](https://docs.fossbilling.org/getting-started/installation) - upstream requirements and installer behavior
- [FOSSBilling GitHub repository](https://github.com/FOSSBilling/FOSSBilling) - source code, issues, and release history
- [FOSSBilling releases](https://github.com/FOSSBilling/FOSSBilling/releases) - version notes and upgrade history
- [FOSSBilling Docker Hub image](https://hub.docker.com/r/fossbilling/fossbilling) - published container tags and image details

## Implementation Details

**Architecture Components:**

- **FOSSBilling Deployment**: one replica running `fossbilling/fossbilling:0.8.9` with a `Recreate` strategy.
- **Application volume**: a 1Gi PersistentVolumeClaim mounted at `/var/www/html` for the application tree, `config.php`, and runtime files.
- **Application data seed**: an init container copies the image application tree to the volume on first boot and assigns `www-data` ownership.
- **MySQL wait init**: a `mysql:8.4.2` init container waits for the KubeBlocks endpoint and creates the `fossbilling` database.
- **Installer sidecar**: submits the web installer once with the administrator inputs, database credentials, public URL, and proxy settings, then idles.
- **KubeBlocks MySQL Cluster**: MySQL `8.4.2`, one replica, a 1Gi data volume, and the `fossbilling` database.
- **Cron daemon**: the image starts cron, and the `www-data` crontab runs `cron.php` every five minutes.
- **Service and Ingress**: a ClusterIP Service exposes port `80`; the HTTPS Ingress routes the generated Sealos hostname to the container.
- **App entry**: a Sealos desktop shortcut opens the public HTTPS URL.
- **Health probes**: startup, readiness, and liveness probes use an exec check for `config.php` and a local request to `/admin/`, which avoids the HTTPS redirect that an HTTP probe on `/` would follow.

**Configuration:**

- **Image**: `fossbilling/fossbilling:0.8.9`
- **Administrator inputs**: `admin_name`, `admin_email`, and `admin_password` seed the first staff account during installation.
- **Password policy**: use at least 8 characters with one uppercase letter, one lowercase letter, and one number.
- **Billing currency**: the installer initializes the system with USD.
- **Public URL**: the installer writes `https://<app_host>.<Sealos domain>/` as the system URL.
- **Proxy trust**: the installer enables trusted proxies for `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, and `127.0.0.1` with the `x_forwarded` header set.
- **Database credentials**: the Deployment reads host, port, username, and password from `fossbilling-<suffix>-mysql-conn-credential`.
- **Timezone**: `TZ=Asia/Shanghai`; change the value in the Deployment for another timezone.
- **Runtime security**: the container starts as root to bind port `80` and manage the volume, keeps only the Apache capabilities it needs, and Apache worker processes run as `www-data`.
- **Ports**: the container exposes `80`; the Service exposes `80`; HTTPS terminates at the Sealos Ingress.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| FOSSBilling Deployment | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| MySQL wait init | 50m | 500m | 12Mi | 128Mi | None |
| Application data seed | 50m | 500m | 12Mi | 128Mi | None |
| Installer sidecar | 50m | 500m | 12Mi | 128Mi | None |
| MySQL Cluster | 50m | 500m | 51Mi | 512Mi | 1Gi |

Live validation covered administrator login, client creation, a USD 5.00 one-time product, the storefront product page, client login, cart checkout, invoice `FOSS00001`, Custom gateway payment instructions, cron execution, and two Pod replacements. The replacements preserved the administrator, client, product, invoice, gateway configuration, and `config.php`. The stable application Pod used about `12-16m` CPU and `23-52Mi` memory with zero restarts after the liveness probe fix. A clean deployment reaches Pod Ready in about 2-3 minutes.

## Why Deploy FOSSBilling on Sealos?

- **One-click deployment**: create the application, MySQL cluster, volumes, Service, Ingress, and App entry together.
- **Managed HTTPS**: receive a public TLS hostname without configuring certificates or a reverse proxy.
- **Persistent application data**: keep `config.php`, themes, extensions, and uploads on a dedicated volume.
- **Managed database**: use a KubeBlocks MySQL cluster with generated credentials and a persistent data volume.
- **Automated installation**: supply the administrator details once and let the installer create the database schema and `config.php`.
- **Kubernetes operations**: inspect logs, Pod status, database health, storage, and resource usage from Canvas or the Sealos AI dialog.
- **Resource control**: adjust application and database CPU, memory, and storage from the resource cards as the business grows.

## Deployment Guide

1. Open the [FOSSBilling template](https://sealos.io/products/app-store/fossbilling) and click **Deploy Now**.
2. Enter the administrator display name, a real email address, and a password that meets the policy.
3. Keep the generated application name and hostname, or adjust them for your environment.
4. Start the deployment and wait 2-3 minutes for the MySQL cluster, installer, and application to become Ready.
5. Open the public URL and go to `/admin/`.
6. Sign in with the administrator email and password entered during deployment.
7. Open **Payment Gateways**, edit the **Custom** adapter, and add payment instructions for bank transfers or manual payments.
8. Open **Products** and create a product with a price and an enabled status.
9. Open `/order` in a private window to confirm the storefront lists the product.

## Login and Access

The administrator area is available at `/admin/`. Sign in with the `admin_email` and `admin_password` supplied during deployment. The client area is available at `/login`, and the public storefront is available at `/order`.

The installer creates the first staff account with the `Sealos Administrator` role set from the display name input. Client accounts can be created from the admin area or through the storefront registration page. Sessions, clients, products, orders, invoices, and settings remain in MySQL and survive Pod replacement.

## Payment Gateway Setup

FOSSBilling ships with a **Custom** payment adapter and a **PayPal** adapter. The template enables the Custom adapter so the storefront has a usable payment method after deployment. The adapter starts without instructions, and checkout reports that it is not fully configured until you save text in **Enter Your Text for Single Payment Information**.

Open `/admin/invoice/gateways`, edit **Custom**, add the bank transfer or manual payment instructions, and save. Clients then select the adapter on an unpaid invoice and see the instructions on the payment page. Enable the PayPal adapter when you have a PayPal business email and want online payments.

## Scaling

The template pins FOSSBilling to one replica because the application volume uses `ReadWriteOnce` access and cron runs inside the application container. Scale vertically by increasing CPU and memory on the FOSSBilling Deployment and MySQL Cluster from their resource cards. Increase the application volume or MySQL storage through the persistent volume claims when uploads or billing data grow.

Horizontal scaling requires a shared `ReadWriteMany` application volume and a single cron owner. Keep one replica for ordinary hosting businesses; the application handles hundreds of clients comfortably on the default resource budget. Raise the memory limit when many staff members work in the admin area at the same time or when large CSV imports run.

## Troubleshooting

### The Pod restarts every three minutes

FOSSBilling sets `force_https`, so an HTTP request to `/` returns a redirect to HTTPS. A Kubernetes `httpGet` liveness probe follows that redirect to port `443`, which the Pod does not serve, and the kubelet restarts the container after six failures. Keep the exec-based liveness probe that checks `config.php` and requests `http://127.0.0.1/admin/` locally.

### The installer exits before `config.php` exists

Inspect the `installer` sidecar logs and the `wait-for-mysql` init logs. Confirm the MySQL cluster is `Running`, the `fossbilling` database exists, and the generated connection Secret contains the expected host, port, username, and password. The installer retries the installation page for about four minutes; a rollout after the database becomes ready runs the installation again.

### Administrator creation fails with `电子邮件地址 无效`

FOSSBilling production mode validates the email domain through DNS. Addresses on `example.com` are rejected with HTTP `503`. Use a real domain with valid DNS records for the administrator account, or change the environment to a development mode before installation.

### Checkout reports the Custom payment adapter is not fully configured

Open `/admin/invoice/gateways`, edit **Custom**, and save payment instructions in **Enter Your Text for Single Payment Information**. The adapter remains enabled, and the checkout message clears after the configuration is stored.

### The Products menu returns 404

The FOSSBilling 0.8.9 navigation can link to `/admin/products`, while the product manager listens on `/admin/product`. Open `/admin/product` directly to manage products and prices.

### Cron jobs do not run

The container starts a cron daemon, and the `www-data` crontab runs `cron.php` every five minutes. Check that the cron process is running, inspect `/var/log/cron.log`, and confirm the system activity log records scheduled task execution. Keep one application replica so cron has a single owner.

### Permission errors under `/var/www/html`

The seed init container assigns the application tree and `data` directory to `www-data` (UID and GID `33`). When restoring a volume from a backup, preserve that ownership or run the seed init container again with the same volume.

### Getting Help

- [FOSSBilling documentation](https://docs.fossbilling.org/)
- [FOSSBilling GitHub issues](https://github.com/FOSSBilling/FOSSBilling/issues)
- [FOSSBilling Discord](https://fossbilling.org/discord)

## License

This Sealos template is provided for use with Sealos Cloud. FOSSBilling is licensed under Apache-2.0; see the [FOSSBilling repository](https://github.com/FOSSBilling/FOSSBilling/blob/main/LICENSE) for the complete license text.
