# Deploy and Host Puter on Sealos

Puter is a self-hosted internet computer that brings a desktop, file manager, editors, apps, and developer services into one browser workspace. This Sealos template runs the official Puter container with persistent storage, an embedded DynamoDB sidecar, a reverse proxy, and optional Sealos object storage or KubeBlocks MySQL.

![Puter website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/puter/website-screenshot.webp)

## About Hosting Puter

Puter provides a desktop-style web interface where users can manage files, open apps, edit documents, and build small applications. The self-hosted edition keeps the same desktop experience while storing application data in your own namespace.

This template runs one StatefulSet with three cooperating containers: the Puter application on port `4100`, an embedded `amazon/dynamodb-local` service on port `8000`, and an Nginx reverse proxy on port `8080`. A `write-config` init container generates `/var/puter/config/config.json` before the application starts. The StatefulSet mounts a 1Gi volume at `/var/puter` for the SQLite database, DynamoDB files, configuration, and local storage.

The default deployment uses a private Sealos object storage bucket for media and file blobs. Set `enable_s3_storage` to `false` to use Puter's embedded S3-compatible store on port `4566`. Set `enable_mariadb` to `true` to replace SQLite with a KubeBlocks MySQL 8.4.2 cluster.

## Common Use Cases

- **Personal cloud desktop**: keep files, notes, images, and small apps in one browser-based workspace.
- **Private file storage**: store documents and media in a namespace-controlled bucket with authenticated access.
- **Web development sandbox**: use the built-in editor and developer surfaces for small HTML, JavaScript, and Node.js experiments.
- **Team workspace**: give a small group a shared Puter instance without depending on the public hosted service.
- **Self-hosted evaluation**: test Puter's desktop, file manager, app runtime, and storage model before adopting it more widely.

## Dependencies for Puter Hosting

The template includes the Puter StatefulSet, configuration init container, DynamoDB Local sidecar, Nginx proxy sidecar, 1Gi application volume, ClusterIP Service, HTTPS Ingress, and Sealos App entry. The default path also creates a private `ObjectStorageBucket`; the optional MySQL path creates a KubeBlocks MySQL cluster and connection Secret (with least-privilege database pod RBAC managed automatically by KubeBlocks).

### Deployment Dependencies

- [Puter official site](https://puter.com/) - Product overview and hosted service
- [Puter self-hosting guide](https://github.com/HeyPuter/puter/blob/main/doc/self-hosting.md) - Official Docker Compose topology and configuration reference
- [Puter GitHub repository](https://github.com/HeyPuter/puter) - Source code, releases, and issue tracker
- [Puter container package](https://github.com/HeyPuter/puter/pkgs/container/puter) - Official GHCR image used by this template
- [Puter configuration reference](https://github.com/HeyPuter/puter/blob/main/config.template.jsonc) - Runtime configuration defaults
- [DynamoDB Local image](https://hub.docker.com/r/amazon/dynamodb-local) - Embedded key-value store used by the template

## Implementation Details

**Architecture Components:**

- **Puter StatefulSet**: one replica running `ghcr.io/heyputer/puter@sha256:d2a07523e44421dae9d5de9e6a3f955456d2c1e9eaf769f053eecdcde1557628`; the main container listens on `4100`, and the embedded local S3 listener uses `4566`.
- **write-config init container**: renders `/var/puter/config/config.json` from template inputs, including the public domain, JWT secret, URL signature secret, database mode, and storage mode.
- **DynamoDB Local sidecar**: an init container with `restartPolicy: Always` running `amazon/dynamodb-local:3.3.2`; Puter uses it as the key-value store for application metadata and state.
- **Nginx proxy sidecar**: `nginxinc/nginx-unprivileged:1.29.8-alpine` listens on `8080` and forwards requests to the Puter container on `4100`, preserving the original Host header for Puter's subdomain routing.
- **Application volume**: a 1Gi `volumeClaimTemplates` claim mounted at `/var/puter` for SQLite, configuration, DynamoDB data, local S3 data, and runtime files.
- **ObjectStorageBucket**: a private Sealos bucket named after the application; the configuration init container reads its endpoint, bucket name, access key, and secret from the generated object-storage Secret.
- **Optional KubeBlocks MySQL**: MySQL `8.4.2`, one replica, a 1Gi data volume, and a `wait-for-mysql` init container that creates the `puter` database.
- **Service and Ingress**: a ClusterIP Service exposes port `80` to the proxy; one HTTPS Ingress publishes the root host plus the `api-`, `site-`, `host-`, `app-`, and `dev-` subdomains used by Puter.
- **App entry**: a Sealos desktop shortcut opens the generated public HTTPS URL.

**Configuration:**

- **Image**: `ghcr.io/heyputer/puter@sha256:d2a07523e44421dae9d5de9e6a3f955456d2c1e9eaf769f053eecdcde1557628`
- **Container ports**: Puter `4100`, embedded local S3 `4566`, DynamoDB Local `8000`, Nginx proxy `8080`
- **Service port**: `80`, targeting the proxy container
- **Public URL**: `https://<app_host>.<Sealos domain>`; Puter also receives the matching `api-`, `site-`, `host-`, `app-`, and `dev-` hostnames
- **Secrets**: `defaults.jwt_secret` and `defaults.url_signature_secret` are generated with `random(64)`
- **Storage default**: private Sealos `ObjectStorageBucket`; set `enable_s3_storage=false` to use the embedded local S3-compatible store
- **Database default**: SQLite at `/var/puter/puter-database.sqlite`; set `enable_mariadb=true` to use KubeBlocks MySQL with database `puter`
- **Persistence path**: `/var/puter/config`, `/var/puter/puter-database.sqlite`, `/var/puter/dynamo-data`, and local S3 data under `/var/puter/fauxqs-data` or `/var/puter/fauxqs-s3-data`
- **Storage size**: 1Gi
- **Timezone**: `TZ=Asia/Shanghai`
- **Runtime user**: UID and GID `1000`; the volume uses `fsGroup: 1000` with `OnRootMismatch`
- **Health checks**: HTTP startup, readiness, and liveness probes against `/test` on port `4100` with the public Host header
- **First boot**: the init container writes the configuration, Puter initializes SQLite or MySQL, and DynamoDB Local creates its tables

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Puter StatefulSet | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| write-config init | 50m | 500m | 25Mi | 256Mi | None |
| DynamoDB Local | 50m | 500m | 51Mi | 512Mi | None |
| Nginx proxy | 50m | 200m | 12Mi | 128Mi | None |
| KubeBlocks MySQL (optional) | 50m | 500m | 51Mi | 512Mi | 1Gi |
| MySQL wait init (optional) | 50m | 500m | 25Mi | 256Mi | None |

Live validation measured approximately `33m` CPU and `247Mi` memory for Puter, `15m` and `144Mi` for DynamoDB Local, and `1m` and `25Mi` for the Nginx proxy after login, file listing, file write, and file read. The Pod stayed at three of three containers Ready with zero restarts.

## Why Deploy Puter on Sealos?

- **One-click desktop cloud**: create the application, proxy, DynamoDB, storage, Ingress, and optional database together.
- **Managed HTTPS and subdomains**: receive the root host and every companion hostname Puter needs without operating a wildcard certificate or edge proxy.
- **Persistent local state**: keep SQLite, DynamoDB data, configuration, and runtime files on a dedicated volume.
- **Managed private object storage**: store user files in a private Sealos bucket with generated credentials.
- **Optional managed MySQL**: switch from SQLite to a KubeBlocks MySQL cluster without changing the application image.
- **Kubernetes operations**: inspect logs, Pod status, resource usage, storage, and ingress health from Canvas or the Sealos AI dialog.
- **Pay-as-you-go resources**: adjust CPU, memory, and storage from the resource cards as usage grows.

## Deployment Guide

1. Open the [Puter template](https://sealos.io/products/app-store/puter) and click **Deploy Now**.
2. Keep the generated application name and host, or set a recognizable host. The same base host is used for the Puter subdomains.
3. Leave `enable_s3_storage=true` to use private Sealos object storage, or disable it to use the embedded local S3 store.
4. Leave `enable_mariadb=false` for SQLite, or enable it to create a KubeBlocks MySQL cluster.
5. Start the deployment and wait 2-3 minutes for the StatefulSet, DynamoDB sidecar, proxy, and Ingress to become Ready.
6. Open the public HTTPS URL. The Puter desktop loads in English.
7. Retrieve the generated administrator password from the Puter container log:

```bash
kubectl logs statefulset/puter-<suffix> -c puter-<suffix> | grep "password for admin"
```

8. Sign in with username `admin` and the password from the log.
9. Open **Files** and create or upload a file, then reopen it or read it through the file API to confirm storage works.
10. Change the administrator password from the account or security page after the first login.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. Puter creates a built-in `admin` account on first boot and generates a 16-byte hexadecimal password. The password is printed in the main container log on first boot and on later boots until the password is changed:

```text
password for admin is: <generated-password>
```

In Sealos, open the application, select the Puter container, and open its logs to read the same line. The template sets `disable_user_signup: true`, so visitors cannot create additional accounts from the login screen; use the administrator account for the initial configuration.

The file manager and file API were verified end to end: a text file was written to `/admin/`, read back with identical content, and the write exercised the private Sealos object storage bucket. The browser session survived page reloads.

## Using Puter

- **Files**: browse the home directory, create folders, upload files, and inspect storage usage.
- **Apps**: open the app launcher and the Dev Center. The hosted App Center depends on Puter's external catalog and may report `Something went wrong` on an isolated self-hosted instance.
- **Desktop**: use the taskbar, window controls, and app windows as a browser desktop.
- **Developer surfaces**: use the Dev Center and Puter.js APIs for small applications that call the local Puter backend.
- **Storage**: files written through the desktop or the file API are stored in the configured S3 backend, while metadata and application state live in SQLite or MySQL plus DynamoDB Local.

## Scaling

The template pins one replica and sets the Sealos minimum and maximum replicas to `1`. Puter uses a `ReadWriteOnce` volume for SQLite, configuration, DynamoDB data, and local S3 state; multiple replicas would contend for the same files. The embedded DynamoDB sidecar and the mock Redis mode are also single-instance services.

Scale vertically by increasing CPU and memory on the Puter StatefulSet, DynamoDB Local, and Nginx proxy from their resource cards. Increase the 1Gi volume when local files, SQLite, or DynamoDB data grow. For horizontal scaling, move state to external MySQL, Redis, S3, and a shared database, then run Puter as a stateless Deployment behind the same Service; this template keeps the single-node topology for a self-contained deployment.

## Troubleshooting

### The login page rejects the administrator password

Read the current password from the Puter container log with `grep "password for admin"`. The line is reprinted on every boot until the password is changed. If the password was already rotated, use the new password or reset the account through the Puter security page.

### The pod is Ready but the App Center shows `Something went wrong`

The App Center loads Puter's hosted app catalog, which can fail when the instance has no outbound access to the catalog or when the upstream service is unavailable. The desktop, Files, Dev Center, and the local file API remain usable. Retry later or install apps through the development surfaces.

### Files upload but cannot be read back

Confirm that the private `ObjectStorageBucket` exists and that the `object-storage-key-<workspace>-<app>` Secret contains the expected bucket, endpoint, access key, and secret. Check the Puter log for `[s3] configured with remote endpoint` and inspect the proxy log for failed `/upload` or `/read` requests. If you disabled S3 storage, confirm that `/var/puter/fauxqs-data` and `/var/puter/fauxqs-s3-data` are writable by UID `1000`.

### The StatefulSet stays in `Init` or the MySQL option never becomes Ready

Inspect the `wait-for-mysql` init container and the KubeBlocks MySQL cluster. The init container waits for the generated connection Secret and creates the `puter` database. A cold MySQL cluster can take several minutes; check the cluster status and the init log before rolling out again.

### The log repeats `redisClient.send_command is not a function`

The template uses Puter's mock Redis mode for a single-instance deployment. The socket adapter logs a non-fatal warning while HTTP sessions, file operations, and the desktop continue to work. Keep one replica. For multi-replica deployments, configure a real Redis or Valkey service and disable the mock.

### The public URL returns a gateway error

Check that all three containers are Ready and that the Nginx proxy startup probe passed. Open the proxy log for upstream connection errors and the Puter log for boot failures. A new Ingress can also need a short interval for TLS and route provisioning.

### Getting Help

- [Puter self-hosting guide](https://github.com/HeyPuter/puter/blob/main/doc/self-hosting.md)
- [Puter GitHub issues](https://github.com/HeyPuter/puter/issues)
- [Puter Discord](https://discord.com/invite/PQcx7Teh8u)
- [Sealos documentation](https://sealos.io/docs)

## License

Puter is licensed under the [GNU Affero General Public License v3.0](https://github.com/HeyPuter/puter/blob/main/LICENSE.txt). This Sealos template is distributed under the templates repository license.
