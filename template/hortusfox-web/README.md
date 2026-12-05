# Deploy and Host HortusFox on Sealos

HortusFox is a self-hosted collaborative plant management system for locations, plants, care tasks, notes, photos, logs, inventory, calendars, and team chat. This Sealos template runs HortusFox 6.4 with KubeBlocks MySQL 8.0.30, seven persistent volumes, a generated administrator account, and a public HTTPS address.

![HortusFox website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hortusfox-web/website-screenshot.webp)

## About Hosting HortusFox

HortusFox organizes every plant by location and keeps its care history, attachments, photos, tasks, and notes with that plant. The workspace also provides inventory, search, a care calendar, group chat, themes, QR codes, an activity log, a REST API, and workspace backups.

This template runs one HortusFox StatefulSet alongside a KubeBlocks MySQL cluster. A one-time Job creates the `hortusfox` database, the application waits for MySQL, runs the official schema migration and seed commands on first start, and then serves Apache on port `80`. A ClusterIP Service, HTTPS Ingress, TLS certificate, and Sealos App entry expose the generated hostname.

The deployment form supplies the first administrator e-mail and password. Six ReadWriteOnce volumes preserve uploaded images, attachments, logs, backups, themes, and migrations, while the MySQL volume preserves accounts and plant records. The template was validated through first login, location and plant creation, notes, tasks, photo upload, logout and login, and a full Pod replacement.

## Common Use Cases

- **Household plant collection**: Track indoor and outdoor plants across rooms, balconies, gardens, and greenhouses.
- **Collaborative care**: Give household members or a small team one shared workspace for watering, fertilizing, repotting, and task handoff.
- **Plant journaling**: Keep photos, notes, care logs, attachments, health observations, and purchase details beside each plant.
- **Care scheduling**: Plan recurring maintenance in the task system and calendar, then review overdue work from the dashboard.
- **Private plant data**: Keep plant records, photos, chat, and backups inside a dedicated Sealos namespace.
- **Collection inventory**: Track pots, soil, tools, fertilizer, and other supplies alongside plant care history.

## Dependencies for HortusFox Hosting

This deployment needs a Sealos workspace that can schedule about 1.5 CPU, 1.5Gi of container memory limits, and 7Gi of persistent storage. The cluster pulls the application image from `ghcr.io` and the MySQL images used by KubeBlocks. The template creates the StatefulSet, MySQL Cluster, database initialization Job, ConfigMap, Service, HTTPS Ingress, six application volumes, one MySQL volume, and Sealos App entry.

HortusFox uses a MySQL-compatible database and a set of local files. User-uploaded images and attachments live on application volumes, generated workspace backups live on the backup volume, and MySQL stores the relational workspace data. Keep all seven volumes for a complete restore.

### Deployment Dependencies

- [HortusFox official site](https://www.hortusfox.com/) - Product overview, screenshots, themes, and download entry
- [HortusFox documentation](https://www.hortusfox.com/documentation) - Installation, configuration, features, API, and maintenance guidance
- [HortusFox FAQ](https://www.hortusfox.com/faq) - Common setup and usage questions
- [HortusFox support](https://www.hortusfox.com/support) - Official support entry
- [GitHub repository](https://github.com/danielbrendel/hortusfox-web) - Source code, releases, issue tracker, and manuals
- [Docker Compose reference](https://github.com/danielbrendel/hortusfox-web/blob/main/docker-compose.yml) - Official application, database, and volume layout
- [Environment reference](https://github.com/danielbrendel/hortusfox-web/blob/main/.env.example) - Database, session, SMTP, logging, and application settings
- [Container image](https://github.com/danielbrendel/hortusfox-web/pkgs/container/hortusfox-web) - Published `ghcr.io/danielbrendel/hortusfox-web` images
- [Sealos App Store](https://sealos.io/products/app-store/hortusfox-web) - One-click deployment entry

## Implementation Details

**Architecture Components:**

- **HortusFox StatefulSet**: One replica running `ghcr.io/danielbrendel/hortusfox-web:v6.4` on container port `80`, with Apache, PHP 8.3, the application code, and the startup wrapper.
- **Startup wrapper**: A ConfigMap-mounted `/etc/hortusfox/startup.sh` runs the official entrypoint with `APP_DEBUG=true` for migrations and first-boot seeding, writes `APP_DEBUG=false` to `/var/www/html/.env`, disables PHP error display, and then `exec`s `apache2-foreground`.
- **MySQL client configuration**: A ConfigMap-mounted `/etc/mysql/conf.d/99-hortusfox-client.cnf` sets `ssl-verify-server-cert=0` so the bundled MySQL client can connect through the KubeBlocks self-signed TLS endpoint.
- **KubeBlocks MySQL cluster**: `ac-mysql-8.0.30-1` with one replica, a 1Gi data volume, generated connection credentials, and a KubeBlocks-managed Service.
- **Database initialization Job**: `mysql:8.0.30` waits for the MySQL endpoint, creates the `hortusfox` database with `utf8mb4` and `utf8mb4_unicode_ci`, and exits successfully.
- **Application volumes**: Six 1Gi ReadWriteOnce volumes mount at `/var/www/html/public/img`, `/var/www/html/public/attachments`, `/var/www/html/app/logs`, `/var/www/html/public/backup`, `/var/www/html/public/themes`, and `/var/www/html/app/migrations`.
- **Service**: A ClusterIP Service on port `80` forwards to the StatefulSet's named `http` port.
- **Ingress**: A root-path HTTPS Ingress for the generated host with a `32m` request-body limit, 64KiB request and proxy buffers, 300-second proxy read and send timeouts, and 30-day caching for static assets.
- **App entry**: A Sealos desktop link to the generated HortusFox login page.
- **Account model**: The deployment inputs create the first administrator only while the database has no administrator account. Administrators can create and manage additional users from `/admin`.

**Configuration:**

- **Image**: `ghcr.io/danielbrendel/hortusfox-web:v6.4`, pinned to digest `sha256:bea58ac1f2884d672277ad2444de372b0a5032ef827bdc51d2b368285dbdb4dd`
- **Ports**: Container and Service `80`, public HTTPS Ingress on port `443`
- **Administrator inputs**: `APP_ADMIN_EMAIL` defaults to `admin@example.com`; `APP_ADMIN_PASSWORD` defaults to a generated 16-character value. Both are required and are read during first-boot seeding.
- **Workspace and language**: `APP_WORKSPACE=HortusFox`, `APP_LANG=en`, and `APP_TIMEZONE=UTC`
- **Database connection**: Host, port, username, and password come from `<app>-mysql-conn-credential`; `DB_DATABASE=hortusfox` and `DB_CHARSET=utf8mb4`
- **First boot**: The wrapper invokes the official entrypoint in debug mode so the Asatru CLI can run `migrate:fresh`, create the settings profile, create the first administrator, seed calendar classes and plant attributes, and create AquaShell configuration files. A MySQL row check makes later starts run upgrades and skip existing settings and administrators.
- **Production runtime**: The wrapper writes `APP_DEBUG=false` and `display_errors=Off` before Apache starts; the PHP CLI reports that CLI commands are available only in debug mode after the transition.
- **Persistence**: Six application volumes of 1Gi each plus a 1Gi MySQL volume, for 7Gi total
- **Health checks**: Startup, readiness, and liveness probes call `/` on the named `http` port; the startup window allows 600 seconds for database readiness and migrations.
- **Runtime security**: `fsGroup: 33` with `OnRootMismatch`, the `RuntimeDefault` seccomp profile, and no service-account token. The startup wrapper runs as UID `0` for timezone configuration, file ownership, ConfigMap preparation, and Apache startup; Apache serves requests as `www-data`.
- **Input behavior**: The administrator credentials are consumed only while no administrator exists. An existing account keeps its stored e-mail and password hash when deployment inputs change.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| HortusFox | 50m | 500m | 102Mi | 1024Mi | 6Gi across six volumes |
| KubeBlocks MySQL | 50m | 500m | 51Mi | 512Mi | 1Gi data |
| MySQL initialization Job | 50m | 500m | 12Mi | 128Mi | None |

A fresh instance reached `1/1 Ready` with zero restarts, completed the schema migration, created the settings profile and first administrator, and served the login page. The tested workflow created a location, plant, note, task, and uploaded photo, preserved all records across a Pod replacement, and logged in again with the deployment credentials. The restarted application container measured about `13m` CPU and `60Mi` memory; the MySQL container measured about `10m` CPU and `163Mi` memory.

## Why Deploy HortusFox on Sealos?

Sealos packages the HortusFox application, MySQL database, initialization Job, persistent volumes, Service, HTTPS Ingress, TLS certificate, and App entry into one deployable template. The workspace provides Kubernetes scheduling, Pod replacement, resource cards in Canvas, pay-as-you-go CPU and memory, and persistent storage that survives Pod changes. The App Store delivers the full stack in one click, and the generated HTTPS hostname is ready for browsers, phones, QR-code scanning, and integrations.

## Deployment Guide

1. Open the [HortusFox template](https://sealos.io/products/app-store/hortusfox-web) and click **Deploy Now**.
2. Set the administrator e-mail and password, then record both values before submitting the deployment.
3. Keep the generated application name and public host, review the resource quota, and submit the deployment. The first boot typically takes 2-3 minutes while MySQL starts, the database is created, and migrations run.
4. Open the generated HTTPS address. The login page appears at `/auth`.
5. Sign in with `APP_ADMIN_EMAIL` and `APP_ADMIN_PASSWORD`.
6. Open **Admin area → Locations**, create at least one active location, and assign a meaningful name such as `Living room`, `Garden`, or `Greenhouse`.
7. Use **Add Plant** to create the first plant, choose its location, and open its detail page.
8. Add notes, tasks, photos, attachments, log entries, and care dates from the plant detail page. Return to the dashboard to review upcoming tasks and workspace activity.

### Logging In and Managing Users

The public hostname opens HortusFox and redirects to `/auth`. The first login uses the administrator e-mail and password from the deployment form. The administrator dashboard is available at `/admin` and includes environment, media, users, locations, authentication, attributes, calendar, mail, themes, backup, weather, API, and system information tabs.

Open **Admin area → Users** to create accounts for household members or collaborators. Each user can update their profile and password from the profile page. For e-mail-based password restoration and task notifications, configure SMTP under **Admin area → Mail** and use the **Restore password** link on `/auth`.

The deployment inputs seed the initial administrator while the workspace has no administrator. Record the generated password before deployment; changing `APP_ADMIN_PASSWORD` later leaves the stored hash untouched. A namespace operator can recover the last locked-out administrator by updating the matching password hash in the `UserModel` MySQL table.

### Using HortusFox

- **Locations**: Create the rooms, gardens, greenhouses, and other places that hold plants. Every plant belongs to one location.
- **Plants**: Add names, scientific names, care attributes, photos, tags, notes, attachments, and QR codes.
- **Tasks**: Schedule one-time or recurring care, assign due dates, and mark work as done from the plant page or task view.
- **Calendar**: Track care events and reminders in the workspace calendar.
- **Inventory**: Record pots, soil, tools, fertilizer, and other supplies with quantities and descriptions.
- **Search and history**: Find plants across the workspace and review activity by plant, location, or time.
- **Chat**: Use the shared workspace chat for care coordination and quick notes.
- **Themes and media**: Adjust the workspace look through themes and manage the logo, banner, background, and notification sound in the admin area.
- **API**: Create workspace API keys in **Admin area → API** for custom integrations.

### Data, Backup, and Restore

The MySQL volume stores the application database, including users, locations, plants, tasks, notes, settings, chat, and logs. The six application volumes store files outside the database:

- `/var/www/html/public/img` contains uploaded images, including plant photos.
- `/var/www/html/public/attachments` contains uploaded plant attachments.
- `/var/www/html/app/logs` contains application logs.
- `/var/www/html/public/backup` contains workspace backups generated from the admin area.
- `/var/www/html/public/themes` contains the bundled and imported themes.
- `/var/www/html/app/migrations` contains the migration files copied from the image.

Create a MySQL backup with a volume snapshot or a logical dump, and back up the six application volumes as one set. For a full restore, recover MySQL and all six volumes into the same application name so the StatefulSet reconnects to the original paths. The admin **Backup** tab exports workspace data, and automatic backup can be scheduled there; keep an external MySQL and volume backup for disaster recovery.

## Scaling

Run one HortusFox replica with this template. The application keeps files on ReadWriteOnce volumes and uses MySQL as the single writer, so multiple application replicas would share web sessions while operating on separate local files. The supported scaling path is vertical: raise the application CPU or memory limit from the Instance resource view when photo processing, larger user counts, or traffic increases; raise the MySQL resources when database queries and concurrent sessions grow.

The default allocation provides 7Gi of persistent storage. Expand the six application volumes when images, attachments, or backups grow, and expand the MySQL volume when the database and its binary logs require more room. Back up the data before a storage expansion or instance migration, and remain with one active application replica while using the local volumes.

## Troubleshooting

### The Pod logs repeatedly show `Waiting for database to be available`

Check the KubeBlocks MySQL Cluster, its Pod, Service, and persistent volume claim, then inspect the connection secret used by the application. The application waits for the MySQL endpoint before migrations. Keep the mounted `/etc/mysql/conf.d/99-hortusfox-client.cnf` in place because KubeBlocks presents a self-signed server certificate that the MySQL client must accept.

### The database initialization Job fails

Inspect the Job log and confirm that the MySQL endpoint is ready and that the generated connection secret contains `host`, `port`, `username`, and `password`. The Job retries up to six times and waits 180 seconds for MySQL. When the database exists, a completed Job can expire after five minutes and disappear from the default resource list.

### The login page rejects the deployment credentials

Use the original `APP_ADMIN_EMAIL` and `APP_ADMIN_PASSWORD` values. The template seeds the administrator only while `UserModel` has no administrator account, and later input changes keep the existing hash. When an administrator is already signed in, create a replacement account under **Admin area → Users**. For the last locked-out administrator, update the matching `UserModel` password hash from a namespace shell with MySQL access.

### Password restoration e-mail never arrives

Configure **Admin area → Mail** with an SMTP host, port, sender, username, password, and encryption mode before using **Restore password**. The template starts with placeholder SMTP values, and the mail test button in the admin panel is the quickest way to verify the connection.

### Photo or attachment uploads return 413

The Ingress accepts request bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` in the Instance networking configuration for larger files, then confirm that the application container can write to `/var/www/html/public/img` and `/var/www/html/public/attachments`.

### The application returns an error page after an upgrade

Review the application log at `/var/www/html/app/logs` and the Pod log. The startup wrapper runs the official migration and upgrade path on every restart, then restores production error display settings. Verify the MySQL Cluster, PVC bindings, and the current image digest before retrying the Pod.

### Getting Help

- [HortusFox documentation](https://www.hortusfox.com/documentation)
- [HortusFox FAQ](https://www.hortusfox.com/faq)
- [HortusFox support](https://www.hortusfox.com/support)
- [HortusFox GitHub issues](https://github.com/danielbrendel/hortusfox-web/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

HortusFox is released under the [MIT License](https://github.com/danielbrendel/hortusfox-web/blob/main/LICENSE). This Sealos template is distributed under the templates repository license.
