# Deploy and Host WebCalendar on Sealos

WebCalendar is a self-hosted, multi-user PHP calendar for shared scheduling, layered personal and group calendars, recurring events, reminders, iCalendar exchange, reports, and RSS feeds. This Sealos template runs WebCalendar 1.9.29 on the official Apache and PHP image, with SQLite by default, optional KubeBlocks MySQL 8.0, a persistent data volume, a public HTTPS endpoint, and a measured resource profile.

![WebCalendar official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/webcalendar/website-screenshot.webp)

## About Hosting WebCalendar

WebCalendar gives families, teams, clubs, schools, and small organizations a browser-based shared calendar. Users can keep private calendars, share selected layers with other accounts, publish read-only views, group events by category, invite participants, attach locations and descriptions, and export or subscribe to iCalendar data. Month, week, day, year, agenda, and search views expose the same records from desktop and mobile browsers.

This template creates one Apache and PHP StatefulSet, one initialization container, a ConfigMap, a 1Gi data volume, a ClusterIP Service, a root HTTPS Ingress, and a Sealos App entry. The default branch stores calendar data in SQLite at `/data/webcalendar.sqlite3`. Setting `enable_mysql=true` adds a KubeBlocks MySQL 8.0.30 cluster with one MySQL replica and a separate 1Gi data claim, and stores the same schema in the `webcalendar_php8` database.

The headless installer creates the first administrator from the required `admin_login` and `admin_password` inputs, disables the browser wizard behind an Apache 403 rule, and writes the public server URL and timezone into the application configuration. Calendar data and administrator records remain on persistent storage across Pod replacement.

## Common Use Cases

- **Shared team scheduling**: publish team events, shifts, on-call rotations, deadlines, and office calendars in one place.
- **Family and personal planning**: combine private calendars with shared household events and reminders.
- **Club and community calendars**: publish meetings, matches, rehearsals, volunteer shifts, and public events.
- **Education scheduling**: coordinate classes, exams, term dates, room bookings, and parent-facing events.
- **Resource planning**: reserve rooms, equipment, vehicles, or other shared resources with conflict-aware views.
- **Calendar integration**: import and export iCalendar files, subscribe through RSS, and connect external clients through stable URLs.

## Dependencies for WebCalendar Hosting

The template supplies the web runtime, the installer, the database branch, persistent storage, generated internal credentials, health probes, the HTTPS route, and tested requests and limits. A namespace needs capacity for one WebCalendar Pod plus an optional KubeBlocks MySQL Pod, declared limits of up to `1` CPU and `640Mi` memory, and `1Gi` of application storage plus `1Gi` of MySQL storage when the managed database is enabled.

Core calendar functions work inside the namespace. Email reminders require an SMTP service configured through the WebCalendar administration pages. LDAP, IMAP, HTTP authentication, and custom authentication bridges are optional upstream integrations. Public calendar subscriptions and iCalendar clients use the generated HTTPS host.

The SQLite branch suits personal and small-team installations with a single application replica. The MySQL branch centralizes the database outside the application Pod and suits larger calendars, backups managed by KubeBlocks, and installations that expect database growth beyond a single SQLite file.

### Deployment Dependencies

- [WebCalendar official website](https://www.k5n.us/webcalendar/) - Product overview, feature list, screenshots, downloads, and release history
- [WebCalendar Docker guide](https://www.k5n.us/webcalendar/webcalendar-docker/) - Official container deployment notes and image usage
- [WebCalendar GitHub repository](https://github.com/craigk5n/webcalendar) - Source code, releases, translations, wiki, and issue tracker
- [WebCalendar v1.9.29 release](https://github.com/craigk5n/webcalendar/releases/tag/v1.9.29) - Upstream release used by this template
- [Installation guide](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docs/installation.md) - Web wizard, headless CLI, environment variables, database setup, and upgrade notes
- [Production Docker Compose](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docker/docker-compose-prod.yml) - Official MariaDB and WebCalendar container topology
- [WebCalendar image](https://hub.docker.com/r/craigk5n/webcalendar) - Published Apache and PHP image tags
- [WebCalendar GitHub issues](https://github.com/craigk5n/webcalendar/issues) - Upstream defect reports and support
- [WebCalendar wiki](https://github.com/craigk5n/webcalendar/wiki) - Community documentation and operational notes
- [Sealos documentation](https://sealos.io/docs) - Platform, storage, networking, and operations guides

## Implementation Details

**Architecture Components:**

- **WebCalendar StatefulSet**: one Apache and PHP 8.4 container on port `80`, serving the application, login, calendar views, reports, iCalendar endpoints, and RSS feeds.
- **Install init container**: uses the same WebCalendar image, validates the administrator inputs, runs `wizard/headless.php` with environment-based database settings, retries once after fresh MySQL database creation, and writes runtime settings through `/opt/sealos/configure.php`.
- **WebCalendar ConfigMap**: mounts the headless install script, the settings writer, an Apache rule that denies `/wizard/`, and a PHP configuration file with the `Asia/Shanghai` timezone and `128M` memory limit.
- **Application data volume**: one 1Gi ReadWriteOnce claim mounted at `/data`; it stores the SQLite database at `/data/webcalendar.sqlite3` and the query cache at `/data/cache`.
- **KubeBlocks MySQL Cluster**: created when `enable_mysql=true`; one `ac-mysql-8.0.30-1` MySQL component, one replica, database `webcalendar_php8`, a 1Gi data claim, and connection credentials in the `<app-name>-mysql-conn-credential` Secret.
- **MySQL support resources**: a ServiceAccount, Role, and RoleBinding carry the `sealos-db-provider-cr` labels used by the Sealos database provider.
- **Application Service**: a ClusterIP Service exposes WebCalendar port `80` to the Ingress and to internal clients.
- **MySQL Services**: KubeBlocks exposes the writable MySQL endpoint on port `3306` and a headless Service with MySQL management and exporter ports.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k header and proxy buffers, 300-second upstream timeouts, and 30-day caching for static assets.
- **Sealos App entry**: an `app.sealos.io/v1` link opens the generated HTTPS URL from Launchpad and Desktop.
- **Runtime security**: the Pod runs as UID and GID `33`, uses `RuntimeDefault` seccomp, disables privilege escalation, drops all Linux capabilities, and disables service-account token mounting.

**Configuration:**

- **Image**: `craigk5n/webcalendar:1.9.29-php8-apache@sha256:5ece0e49b0d4c792d339e4124fc9997af46f368ee1621242d19e612e68ac883b`.
- **Public URL**: `WEBCALENDAR_SERVER_URL`, the `SERVER_URL` application setting, the Ingress, and the App entry use `https://<app_host>.<Sealos domain>`.
- **Ports and probes**: the container listens on `80/tcp`; startup, readiness, and liveness probes request `/login.php` over HTTP.
- **Administrator inputs**: `admin_login` accepts at least three letters, numbers, underscores, or hyphens; `admin_password` requires at least eight characters. Both inputs are required and have no default credentials.
- **First-boot behavior**: the headless installer creates the administrator only when the user table has no administrator. The installation inputs initialize the first administrator and keep the existing password on later deployments.
- **Database mode**: `enable_mysql=false` selects SQLite at `/data/webcalendar.sqlite3`; `enable_mysql=true` selects MySQL database `webcalendar_php8` through the KubeBlocks connection Secret.
- **MySQL initialization**: the installer creates the database, retries until the base schema and administrator exist, and skips administrator creation when an administrator is already present.
- **Runtime settings**: `TIMEZONE`, `SERVER_TIMEZONE`, and the PHP `date.timezone` use `Asia/Shanghai`; `TZ` applies the same zone to the container process.
- **PHP limits**: `memory_limit=128M`, `upload_max_filesize=32M`, and `post_max_size=32M`.
- **Upload path**: the Ingress accepts request bodies up to `32m`, matching the PHP upload and POST limits.
- **Wizard access**: `/wizard/` returns HTTP 403 by design; the headless installer performs the supported first-boot configuration.
- **Persistence**: the application claim is 1Gi at `/data`; the optional MySQL component uses a separate 1Gi claim managed by KubeBlocks.
- **Timezone and locale**: the interface language follows the browser preference, while stored timestamps and server settings use the configured `Asia/Shanghai` timezone.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebCalendar container | 50m | 500m | 12Mi | 128Mi | 1Gi at `/data` |
| `install` init container | 50m | 500m | 12Mi | 128Mi | shared `/data` claim |
| MySQL 8.0.30 component | 50m | 500m | 51Mi | 512Mi | 1Gi data claim |

Live Sealos validation exercised both database branches. The SQLite branch completed administrator login, two event creations, month and detail views, a 60-second stability window with 39 authenticated HTTP requests, and Pod replacement persistence. The MySQL branch completed first-boot initialization, login, two event creations, the administration page, a 60-second window with 36 authenticated requests, and Pod replacement persistence. Application usage stayed between `9m` and `21m` CPU and between `22Mi` and `39Mi` memory, with zero restarts and zero CFS-throttled periods during the final stability samples.

## Why Deploy WebCalendar on Sealos?

- **One-click calendar stack**: create the web runtime, installer, database branch, persistent volumes, HTTPS route, and App entry from one template.
- **Persistent shared records**: retain users, events, categories, participants, and settings across Pod replacement.
- **Two database modes**: start with SQLite for a compact personal deployment or enable managed MySQL for larger shared calendars.
- **Public HTTPS access**: use the generated Sealos certificate and domain from desktop and mobile browsers.
- **Measured resources**: start with a profile tested through login, event creation, administration, stability, and restart persistence on both database branches.
- **Private data services**: keep SQLite on a namespace volume and expose the optional MySQL endpoint only inside the namespace.
- **Kubernetes operations**: inspect the StatefulSet, optional MySQL Cluster, Pods, logs, events, Service, Ingress, and PVCs from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from workload resource cards and expand storage as calendar history grows.
- **Maintainable lifecycle**: keep the data claim while replacing the application image or Pod during upgrades.

## Deployment Guide

1. Open the [WebCalendar template](https://sealos.io/products/app-store/webcalendar) and click **Deploy Now**.
2. Enter the administrator login and password, choose whether to enable managed MySQL, and keep the generated application name and public host.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; open Canvas to watch the StatefulSet, optional MySQL Cluster, Service, Ingress, PVC, and App entry.
4. Wait for the WebCalendar Pod to report `1/1 Running`. With MySQL enabled, wait for the MySQL Pod to report `4/5 Running` and the Cluster to report `Running`.
5. Open `https://<app-host>/login.php` and sign in with the administrator login and password entered during deployment.
6. Create two events on different dates, open the month and day views, and confirm both entries appear.
7. Open `/admin.php` and review the site name, server URL, language, timezone, users, groups, and calendar settings.
8. Export one event as iCalendar and confirm the downloaded file contains the event.

## Access and First Login

The public entry is `https://<app-host>/login.php`. The initial username and password come from the required `admin_login` and `admin_password` template inputs; the headless installer creates that administrator during first boot. No default `admin` account or generated password exists outside these inputs.

First login:

1. Open `https://<app-host>/login.php`.
2. Enter the `admin_login` value as the username and the `admin_password` value as the password.
3. Submit the form and confirm the month view opens.
4. Open `/admin.php` to review administrator settings, the server URL, the timezone, users, groups, and application defaults.
5. Open a day view, create an event, and confirm the event appears in the month view and its detail page.
6. Sign out and sign in again to confirm the persisted account.

The login inputs are initialization values. A later deployment keeps the existing administrator password even when the input value changes. Use the WebCalendar user administration pages to change passwords and manage additional accounts. Password recovery is an administrator workflow; the template does not configure SMTP-based self-service reset.

The browser wizard is intentionally blocked at `/wizard/`. The supported setup path is the headless installer, and subsequent configuration happens through `/admin.php`.

## Using WebCalendar

- **Calendar views**: switch between month, week, day, year, agenda, and search views.
- **Events**: create timed or all-day events with descriptions, locations, categories, priorities, participants, reminders, and access levels.
- **Recurring events**: define daily, weekly, monthly, yearly, weekday, and custom repetition patterns.
- **Shared calendars**: grant view or edit access to other users, groups, and resources.
- **Reminders**: configure browser-visible reminders and email notifications when SMTP is available.
- **iCalendar**: import and export `.ics` files for interoperability with desktop and mobile calendar clients.
- **RSS feeds**: publish selected calendar views as RSS subscriptions.
- **Reports and search**: review event history, upcoming schedules, and matching records.
- **Administration**: manage users, groups, resources, categories, colors, site settings, email, and the MCP server from `/admin.php`.

The validated deployment created two events, opened both event detail pages, returned HTTP 200 from the month, day, and administration views, and preserved the administrator and both events after replacing the application Pod.

### Data Storage and the MySQL Branch

The default SQLite branch keeps the complete calendar database in `/data/webcalendar.sqlite3`. The 1Gi claim also holds `/data/cache`, so the StatefulSet replacement keeps accounts, events, and configuration on the same volume.

The MySQL branch creates database `webcalendar_php8` in a one-replica KubeBlocks MySQL 8.0.30 cluster. Database credentials stay in the generated connection Secret, and the application receives them as environment variables. The application claim remains mounted for cache data.

Choose the database mode during the initial deployment. Switching `enable_mysql` on an existing deployment points the application at an empty database, so migrate the existing records before changing the mode. Keep the selected database volume and the application volume together in backups.

## Scaling

The template fixes the application at one replica. SQLite is a single-writer database on a ReadWriteOnce volume, and the MySQL branch still keeps PHP session files inside each Pod. A second application replica would require a shared session store, coordinated upload and cache storage, and sticky routing or a shared session backend. This template provides a tested single-replica deployment.

Vertical scaling is available from the WebCalendar workload resource card. The validated profile uses a `50m` CPU request, a `500m` CPU limit, a `12Mi` memory request, and a `128Mi` memory limit. Raise memory before importing large iCalendar files, enabling heavy reports, or serving many concurrent users. Keep the install init container at the same CPU and memory tier so first-boot initialization retains comparable headroom.

The application claim starts at 1Gi. Expand it as SQLite database size, cache entries, and uploaded import files grow. With MySQL enabled, expand the KubeBlocks data claim separately as event history and user records grow. Back up the application claim and the MySQL claim from the same recovery point.

## Troubleshooting

### The Pod stays in Init or the first request returns HTTP 502

The init container validates the administrator inputs, waits for MySQL when that branch is enabled, runs the schema installer, and writes runtime settings. First boot can take a few minutes while the MySQL Cluster starts and the schema is created.

```bash
kubectl get pod,pvc,cluster -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 -c install --tail=120
kubectl logs -n <namespace> <app-name>-0 --tail=120
```

For the MySQL branch, confirm the MySQL Pod reaches `4/5 Running` and the Cluster reaches `Running`. The installer retries once after creating a fresh MySQL database, and the second pass creates the base tables and administrator. A repeated failure points to the database Secret, MySQL readiness, or the administrator input validation messages in the init log.

### Login fails with the deployment inputs

The administrator is created during first boot from `admin_login` and `admin_password`. Later deployments keep the existing administrator password, even when the input values change.

```bash
kubectl logs -n <namespace> <app-name>-0 -c install --tail=80 | grep -E "Admin user|Admin users"
kubectl exec -n <namespace> <app-name>-0 -- ls -l /data/webcalendar.sqlite3
```

For the SQLite branch, confirm `/data/webcalendar.sqlite3` exists and the install log reports an administrator. For the MySQL branch, confirm the Cluster is Running and the connection Secret exists. Use the WebCalendar user administration pages to reset an existing password.

### The administration page shows a server URL warning

The init container writes `SERVER_URL`, `TIMEZONE`, and `SERVER_TIMEZONE` through `/opt/sealos/configure.php`. A warning on `/admin.php` means the settings write did not complete or the public host changed after initialization.

```bash
kubectl logs -n <namespace> <app-name>-0 -c install --tail=120
kubectl exec -n <namespace> <app-name>-0 -- php -r 'echo getenv("WEBCALENDAR_SERVER_URL"), "\n";'
```

Update the **Server URL** field on `/admin.php` after changing the public host, and keep `WEBCALENDAR_SERVER_URL` aligned with the Ingress host.

### `/wizard/` returns HTTP 403

The template denies the browser wizard with an Apache `LocationMatch` rule because the headless installer owns first-boot setup. This response is expected. Use `/login.php` for access and `/admin.php` for configuration. Remove the Apache rule only when an operator needs the browser wizard for a deliberate recovery procedure.

### Uploads or imports return HTTP 413

The Ingress accepts `32m` per request, and PHP accepts `32M` uploads and POST bodies. Larger iCalendar imports or attachments need both layers raised.

```bash
kubectl get ingress -n <namespace> <app-name> -o yaml | grep proxy-body-size
kubectl exec -n <namespace> <app-name>-0 -- php -i | grep -E "upload_max_filesize|post_max_size"
```

Raise `nginx.ingress.kubernetes.io/proxy-body-size` and the two PHP limits together, then restart the Pod.

### The MySQL branch does not become Ready

Check the KubeBlocks Cluster, the MySQL Pod, and the generated connection Secret:

```bash
kubectl get cluster,pod,pvc -n <namespace> | grep <app-name>-mysql
kubectl describe cluster -n <namespace> <app-name>-mysql
kubectl logs -n <namespace> <app-name>-mysql-mysql-0 -c mysql --tail=120
```

Wait for the Cluster condition to report `Running`, then inspect the WebCalendar init log. A missing Secret or a pending 1Gi claim blocks the application from starting.

### Sessions expire after Pod replacement

PHP session files live inside the application container, so replacing the Pod signs users out while calendar records remain on the database volume. Sign in again after a rollout. A horizontally scaled deployment needs a shared session backend and a tested load-balancing model.

### Calendar records disappear after a redeployment

Confirm the StatefulSet still uses the original application claim and that the database mode matches the original deployment:

```bash
kubectl get statefulset,pvc -n <namespace> | grep <app-name>
kubectl exec -n <namespace> <app-name>-0 -- ls -lh /data
```

Deleting the PVC removes SQLite data. Changing `enable_mysql` selects a different database and leaves the previous records in the original store. Restore the original claim or database before serving users.

### Getting Help

- [WebCalendar installation guide](https://github.com/craigk5n/webcalendar/blob/v1.9.29/docs/installation.md)
- [WebCalendar Docker guide](https://www.k5n.us/webcalendar/webcalendar-docker/)
- [WebCalendar GitHub issues](https://github.com/craigk5n/webcalendar/issues)
- [WebCalendar wiki](https://github.com/craigk5n/webcalendar/wiki)
- [Sealos documentation](https://sealos.io/docs)

## License

WebCalendar is licensed under the [GNU General Public License v2.0](https://github.com/craigk5n/webcalendar/blob/v1.9.29/LICENSE). Review the license before modifying, distributing, or operating the application.
