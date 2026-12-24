# Deploy and Host Warpgate on Sealos

Warpgate is a self-hosted bastion and privileged-access gateway for SSH, HTTPS, MySQL, PostgreSQL, Kubernetes, RDP, and VNC targets. This Sealos template runs the official Warpgate 0.32.0 image with a persistent data volume, generated HTTPS, automatic first-boot setup, session recording, and a web administration console.

![Warpgate website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/warpgate/website-screenshot.webp)

## About Hosting Warpgate

Warpgate gives users one authenticated entry point for internal servers and services. Administrators define targets, users, roles, credential policies, and approval rules, while Warpgate keeps native SSH and database clients working without installing an agent on each target. The administration console shows active sessions, connection history, recordings, login protection, network status, and GitOps state.

This template runs one StatefulSet with a setup init container and one application container on port `8888`. A 1Gi ReadWriteOnce volume at `/data` stores the generated `warpgate.yaml`, the SQLite database, TLS certificate, recordings, and runtime state. The init container runs `unattended-setup` on every Pod start with `--if-config-exists=bootstrap`, so the first start creates the `admin` account and later starts reuse the existing configuration and credentials.

The public HTTPS Ingress publishes the administration console and the HTTP gateway listener. The SSH listener on `2222` and the MySQL listener on `33306` are available through the application Service inside the cluster. Public native-protocol access requires a TCP-capable load balancer or a private network path in front of the Service.

## Common Use Cases

- **SSH bastion**: assign individual users and roles to internal Linux hosts without distributing shared SSH keys.
- **Database access gateway**: route MySQL and PostgreSQL clients through one audited entry point with per-user credentials.
- **Web application proxy**: publish internal HTTP services with SSO, role checks, tickets, and session recording.
- **Remote desktop access**: provide browser-based RDP and VNC access to isolated workstations and lab machines.
- **Compliance and auditing**: record sessions, review connection history, and require approval for sensitive targets.
- **Small-team identity gateway**: combine local passwords, OTP, LDAP, and OpenID Connect SSO in one self-hosted service.

## Dependencies for Warpgate Hosting

The template creates a Warpgate StatefulSet, a `setup` init container, the application container, a 1Gi data volume, a multi-port ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The image includes the web console, HTTP gateway, SSH server, MySQL proxy, PostgreSQL proxy, SQLite database, recording storage, and command-line recovery tools. Warpgate does not require an external database, cache, or object store for this single-replica deployment.

### Deployment Dependencies

- [Warpgate official website](https://warpgate.null.page/) - Product overview, supported protocols, and feature summary
- [Warpgate documentation](https://warpgate.null.page/docs/) - Targets, users, roles, SSO, OTP, recordings, and operations
- [Official Docker guide](https://warpgate.null.page/getting-started-on-docker/) - Docker image, `/data` volume, ports, and first-time setup
- [Official Kubernetes guide](https://warpgate.null.page/getting-started-on-kubernetes/) - Kubernetes deployment model and service layout
- [Official Helm chart](https://github.com/warp-tech/warpgate/tree/v0.32.0/helm/warpgate) - Unattended setup, probes, persistence, and optional bundled PostgreSQL
- [Warpgate GitHub repository](https://github.com/warp-tech/warpgate) - Source code, releases, issues, and security policy
- [Warpgate GHCR image](https://github.com/warp-tech/warpgate/pkgs/container/warpgate) - Published container image
- [Warpgate release notes](https://github.com/warp-tech/warpgate/releases) - Version history and upgrade notes
- [Warpgate recovery guide](https://warpgate.null.page/recovering-access/) - Resetting an administrator password and HTTP authentication policy
- [Warpgate backup guide](https://warpgate.null.page/backup/) - Config, database, TLS, encryption key, and recording backup requirements

## Implementation Details

**Architecture Components:**

- **Warpgate StatefulSet**: one replica running the official `ghcr.io/warp-tech/warpgate:0.32.0` image with a single application container.
- **`setup` init container**: runs `warpgate unattended-setup` with the administrator password, HTTP port `8888`, SSH port `2222`, MySQL port `33306`, session recording enabled, and the public host configured as the external host.
- **Application container**: runs `warpgate run` and serves the administration console, HTTP gateway, SSH listener, MySQL listener, SQLite database, session recorder, and background session manager.
- **Persistent data volume**: a 1Gi ReadWriteOnce volume at `/data` containing `warpgate.yaml`, `db/db.sqlite3`, TLS certificate and key files, recordings, and generated runtime state.
- **Service**: a ClusterIP Service with named ports `http` (`8888`), `ssh` (`2222`), and `mysql` (`33306`) targeting the same container ports.
- **HTTPS Ingress**: publishes the generated hostname, terminates the public certificate, connects to the Pod over HTTPS with certificate verification disabled, forwards WebSocket upgrades, accepts 32Mi request bodies, and uses 3600-second proxy timeouts.
- **Sealos App entry**: a desktop and Launchpad shortcut that opens the generated public HTTPS URL.
- **Security context**: the Pod runs as UID/GID `1000` with `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `ghcr.io/warp-tech/warpgate:0.32.0`
- **Container and Service ports**: `8888` HTTP/HTTPS gateway and admin console, `2222` SSH, `33306` MySQL
- **Public entry**: `https://<app_host>.<Sealos domain>/@warpgate/admin`
- **External host**: `--external-host=<app_host>.<Sealos domain>` on the setup command so login cookies and generated redirect URLs use the public host
- **Administrator input**: `admin_password` is required; the built-in username is `admin`
- **First boot**: the init container generates `warpgate.yaml`, a self-signed TLS certificate, SSH host and client keys, a root CA, the SQLite database, and the administrator account
- **Later starts**: `--if-config-exists=bootstrap` preserves the existing configuration and password while reconciling an empty database
- **TLS path**: `/data/tls.certificate.pem` and `/data/tls.key.pem`; the Ingress connects with `proxy-ssl-verify: off` because this certificate is self-signed
- **Database path**: `/data/db/db.sqlite3` in WAL mode; it stores users, roles, targets, credentials, policies, tickets, approvals, and session state
- **Recording path**: `/data/recordings` with disk storage and session recording enabled
- **Health checks**: startup, readiness, and liveness probes run `warpgate -c /data/warpgate.yaml healthcheck`; startup allows 60 attempts at five-second intervals
- **Timezone**: `TZ=Asia/Shanghai`
- **Runtime identity**: fixed UID/GID `1000` and `fsGroup: 1000`
- **Proxy behavior**: the Ingress forwards `Host`, `X-Forwarded-Proto`, `Upgrade`, and `Connection` headers so browser sessions, SSO redirects, and web terminal connections use the public origin

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Warpgate | 50m | 500m | 12Mi | 128Mi | 1Gi ReadWriteOnce PVC at `/data` |
| `setup` init container | 50m | 500m | 12Mi | 128Mi | Shared `/data` PVC |

Live Sealos validation covered first boot, administrator login, creation of a non-admin user, password credential creation, the Users and Targets pages, session status, an SSH banner handshake, a MySQL handshake, a missing static asset returning HTTP `404`, a 60-second stability window, and a Pod replacement that preserved the configuration, administrator password, and browser session with zero restarts. The final `500m/128Mi` tier sampled at `27m` CPU and `19Mi` memory; the same tier also completed the initial setup and generated all keys and certificates without a restart.

## Why Deploy Warpgate on Sealos?

- **One-click bastion stack**: create the application, persistent data volume, automatic setup, Service, HTTPS Ingress, and desktop entry from one template.
- **Managed public HTTPS**: publish the administration console and HTTP gateway without running a separate reverse proxy or certificate workflow.
- **Persistent identity and audit state**: keep users, targets, roles, credentials, tickets, approvals, session history, and recordings across Pod replacements.
- **Automatic bootstrap**: generate the configuration, TLS certificate, SSH keys, database, and administrator account on first start.
- **Kubernetes operations**: inspect Pods, logs, volumes, resource cards, and events from Canvas or the Sealos AI dialog.
- **Namespace isolation**: keep the gateway and its credential database inside a dedicated namespace while connecting private targets through the cluster network.
- **Pay-as-you-go capacity**: start with the tested `500m/128Mi` profile and raise CPU, memory, or storage when recording volume or concurrent sessions grow.

## Deployment Guide

1. Open the [Warpgate template](https://sealos.io/products/app-store/warpgate) and click **Deploy Now**.
2. Enter a strong administrator password of 12-64 characters without double quotes. Keep the generated application name and host.
3. Submit the deployment. A typical deployment completes in 2-3 minutes; the first image pull can take longer.
4. Open `https://<app_host>.<Sealos domain>/@warpgate/admin` after the StatefulSet becomes Ready.
5. Sign in with the username `admin` and the password entered in step 2.
6. Open **Manage > Users > Add a user** to create a non-admin account, then add a password, public key, OTP, certificate, or SSO credential.
7. Open **Manage > Targets > Add a target** and choose the protocol, internal host, port, and access roles.
8. Open **Status > Sessions** to confirm that the administrator session is visible and that connection history is recorded.
9. Before production use, replace the generated self-signed certificate with a certificate for a custom hostname, or keep the Sealos TLS hostname and use the Ingress certificate.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>/@warpgate/admin`. The username is always `admin` for the built-in administrator created during setup. The password is the required `admin_password` deployment input.

The root path `/` is the HTTP gateway listener and returns HTTP `401` until a user session is established or an HTTP target matches the request host. The administration console lives under `/@warpgate/admin`; use that path directly in the browser.

After login, create separate accounts under **Manage > Users** instead of sharing the administrator account. Each user can receive a password, SSH public key, X.509 certificate, OTP, or SSO identity. Access roles and admin roles control which targets and administration pages the account can use.

If the administrator password is lost, run the interactive recovery command inside the Pod:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -c <app-name> -- \
  /usr/local/bin/warpgate -c /data/warpgate.yaml recover-access
```

The command asks for the user and a new password, then sets the HTTP authentication policy to password-only for that account. The image is distroless, so call the binary directly. The Pod must run with an interactive TTY for the prompts.

Changing `admin_password` in the Sealos template inputs on an existing deployment does not reset the stored password. The init container preserves the existing database and credentials. Use `recover-access` for an existing installation.

## Using Warpgate

- **Targets**: add SSH, HTTP, MySQL, PostgreSQL, Kubernetes, RDP, or VNC targets. Select the target host, port, protocol options, and the roles allowed to connect.
- **Users and credentials**: create a user, then add a password, public key, certificate, OTP, or SSO provider. Assign access roles and admin roles separately.
- **Access roles**: group targets and users by role. A user sees only the targets granted through the assigned roles.
- **Tickets**: issue time-limited access credentials for a target without creating a permanent account.
- **Session approvals**: require an administrator to approve selected connections before they reach the target.
- **Recordings**: play back SSH, HTTP, RDP, VNC, MySQL, and PostgreSQL sessions from the status pages. Recordings stay on the `/data` volume in this template.
- **Login protection**: review blocked IP addresses and locked accounts under **Status > Login protection**.
- **Audit log**: review authentication, administration, and connection events under **Log**.
- **GitOps**: apply versioned resource files from the command line or a GitOps integration when the deployment needs reproducible target and role management.

## Native Ports, Recordings, and Backups

The Service exposes `8888`, `2222`, and `33306` inside the namespace. SSH clients connect to `<app-name>:2222`, MySQL clients connect to `<app-name>:33306`, and the administration console is published through the HTTPS Ingress. Public SSH or MySQL access needs a TCP-capable load balancer or a private network route; the HTTP Ingress publishes only the web listener. For PostgreSQL, RDP, VNC, or Kubernetes listeners, enable the corresponding port in the setup command and add a matching Service port before exposing it.

Recordings use disk storage under `/data/recordings`. A complete backup includes `warpgate.yaml`, the entire `/data` directory, `db/db.sqlite3`, the TLS certificate and key, the generated SSH and CA material, and every recording file. For a consistent copy, pause the StatefulSet and copy the complete volume:

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# Snapshot or copy the /data volume.
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

Use a Sealos volume snapshot when the volume supports it. The database contains target credentials in plaintext unless encryption at rest is configured with `WARPGATE_ENCRYPTION_KEY`; protect backups accordingly. Restore the same Warpgate version and the complete data directory.

## Scaling

This template pins one StatefulSet replica and sets the Sealos minimum and maximum replicas to `1`. SQLite and the ReadWriteOnce `/data` volume use a single-writer model. Running multiple Warpgate replicas requires an external PostgreSQL or MySQL database, shared recording storage such as S3 or Azure Blob, the same at-rest encryption key on every node, and cluster networking between the HTTP listeners. Use the official Helm chart or a custom deployment for that topology.

The supported scaling path here is vertical. Raise CPU and memory from the StatefulSet resource card when login pages, recording playback, or many concurrent sessions increase demand. The tested profile uses `500m` CPU and `128Mi` memory, sampled at `27m` and `19Mi`. Increase the memory limit to `256Mi` or `512Mi` for a large recording library, many simultaneous users, or long-running playback sessions.

The `/data` claim starts at 1Gi and can be expanded from the StatefulSet volume claim or the Sealos volume resource card. Recordings dominate storage growth. Expand the volume before enabling recordings for high-traffic targets, and keep enough free space for the SQLite WAL and temporary files.

## Troubleshooting

### The public URL returns HTTP 401

The root path of the HTTP listener is the gateway, not the administration console. Open `https://<app_host>.<Sealos domain>/@warpgate/admin` directly. The console page returns HTTP `200` and redirects to `#/login` when there is no session. A `401` from `/` is expected until an HTTP target matches the host or a user completes authentication.

### The administrator password no longer works

The init container does not reset an existing database. Run the interactive recovery command:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -c <app-name> -- \
  /usr/local/bin/warpgate -c /data/warpgate.yaml recover-access
```

Choose `admin`, enter a new password, and confirm the HTTP policy reset. A password change in the template inputs affects only a fresh `/data` volume.

### The Ingress returns HTTP 502 or a TLS error

Warpgate serves HTTPS on port `8888` with a self-signed certificate. Keep `nginx.ingress.kubernetes.io/backend-protocol: HTTPS` and `nginx.ingress.kubernetes.io/proxy-ssl-verify: off` on the Ingress. If a custom certificate is installed in `/data`, replace the TLS files and restart the StatefulSet, or terminate TLS at the Ingress and keep the generated certificate for the Pod-to-Ingress hop.

### SSH or MySQL clients cannot connect from the internet

The template publishes only the HTTP listener through the Ingress. The SSH and MySQL ports are exposed by the ClusterIP Service inside the namespace. Connect from another Pod in the same namespace, use a private network path, or add a TCP-capable load balancer in front of the Service. Do not change the Service to `LoadBalancer` unless the cluster has a working load-balancer implementation.

### The setup init container fails on a reused volume

The template uses `--if-config-exists=bootstrap` to preserve an existing configuration and initialize an empty database. If the data volume contains a partially written or incompatible configuration, inspect the init container log:

```bash
kubectl logs -n <namespace> <app-name>-0 -c setup
```

Restore a consistent `/data` backup or start from a fresh volume. Do not delete the volume without backing up the database, recordings, and TLS material.

### The Pod is terminated with `OOMKilled`

The tested tier is `128Mi`. A large recording library, many live sessions, or simultaneous recording playback can exceed that budget. Raise the memory limit to `256Mi` or `512Mi` and check for restarts:

```bash
kubectl describe pod -n <namespace> <app-name>-0
```

Recording playback streams files through the Pod, so memory use grows with the number of concurrent viewers.

### Sessions are lost after a Pod replacement

Browser sessions and recorded history are stored in the SQLite database and on the `/data` volume. If sessions disappear, confirm that the PersistentVolumeClaim is Bound, that the Pod uses the same claim, and that the database file exists at `/data/db/db.sqlite3`. A new deployment with a new application name creates a new volume and a new database.

### Getting Help

- [Warpgate documentation](https://warpgate.null.page/docs/)
- [Warpgate Docker guide](https://warpgate.null.page/getting-started-on-docker/)
- [Warpgate Kubernetes guide](https://warpgate.null.page/getting-started-on-kubernetes/)
- [Warpgate reverse proxy guide](https://warpgate.null.page/reverse-proxy/)
- [Warpgate recovery guide](https://warpgate.null.page/recovering-access/)
- [Warpgate GitHub issues](https://github.com/warp-tech/warpgate/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Warpgate is distributed under the [Apache License 2.0](https://github.com/warp-tech/warpgate/blob/v0.32.0/LICENSE). This Sealos template is distributed under the templates repository license.
