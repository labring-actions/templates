# Deploy and Host AliasVault on Sealos

AliasVault is a privacy-first password manager with a built-in email alias service, end-to-end encrypted vault data, TOTP, passkeys, and browser or mobile clients. This Sealos template runs the official AliasVault 0.32.0 all-in-one image with generated HTTPS, four persistent data paths, bundled PostgreSQL, Nginx, SMTP, the admin application, and the task runner.

![AliasVault website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/aliasvault/website-screenshot.webp)

## About Hosting AliasVault

AliasVault creates a unique identity and email alias for each website while keeping the decryption keys inside the client vault. The server stores encrypted vault revisions, account metadata, email routing state, and received messages. The web client provides login items, aliases, cards, notes, folders, import and export, two-factor authentication, and the master-password lock model.

The all-in-one image bundles PostgreSQL, Nginx, the web client, the ASP.NET API, the Blazor admin application, the SMTP receiver, and the background task runner under s6-overlay. This template runs that bundle in one StatefulSet. The upstream project recommends its multi-container layout for large production deployments; the all-in-one image keeps the Sealos template compact and preserves the official single-container deployment path.

The public HTTPS Ingress publishes the client application and the `/admin` management application. A ClusterIP Service also exposes SMTP port `25` and submission port `587` inside the namespace. Public inbound mail requires a TCP-capable path in front of those Service ports, together with MX, A, PTR, firewall, and TLS configuration for a domain that you control.

## Common Use Cases

- **Personal privacy**: use one password vault with a different email alias for every online account.
- **Password migration**: import credentials from KeePass, Bitwarden, Chrome, Firefox, and other supported managers.
- **Email isolation**: receive aliases and their messages inside the vault while keeping the primary address private.
- **Self-hosted identity storage**: keep encrypted vault data and account metadata on infrastructure that you operate.
- **Cross-device access**: pair the web app with the official browser extensions and iOS or Android clients.
- **Recovery testing**: exercise export, restore, lock and unlock, SMTP, and persistent-volume behavior in a controlled namespace.

## Dependencies for AliasVault Hosting

The template creates one AliasVault StatefulSet, one application container, four 1Gi ReadWriteOnce volumes, a three-port ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. PostgreSQL, Nginx, SMTP, the API, the admin service, the client service, and the task runner run inside the container. External DNS and TCP forwarding are required only when you enable a private inbound email domain.

### Deployment Dependencies

- [AliasVault official website](https://www.aliasvault.com/) - Product overview, security model, clients, and self-hosting summary
- [AliasVault documentation](https://docs.aliasvault.com/) - Installation, configuration, email domains, security, and operations
- [All-in-one Docker Compose guide](https://docs.aliasvault.com/installation/docker-compose/) - Official single-container deployment, ports, volumes, and SMTP setup
- [Docker troubleshooting guide](https://docs.aliasvault.com/installation/docker-compose/troubleshooting/) - PostgreSQL, mail delivery, admin, and certificate failures
- [Private versus public email domains](https://docs.aliasvault.com/installation/docs/private-vs-public-email/) - SpamOK domains and custom-domain tradeoffs
- [Security whitepaper](https://docs.aliasvault.com/security-whitepaper) - Zero-knowledge architecture, encryption, and threat model
- [AliasVault GitHub repository](https://github.com/aliasvault/aliasvault) - Source code, releases, issues, and security policy
- [AliasVault GHCR image](https://github.com/aliasvault/aliasvault/pkgs/container/aliasvault) - Official container image used by this template
- [Self-hosting requirements](https://github.com/aliasvault/aliasvault/tree/1f454e6/dockerfiles) - Upstream all-in-one compose files and deployment notes

## Implementation Details

**Architecture Components:**

- **AliasVault StatefulSet**: one replica running `ghcr.io/aliasvault/aliasvault:0.32.0` with the primary container named after the application.
- **Bundled application stack**: PostgreSQL, Nginx, the web client, ASP.NET API, Blazor admin service, SMTP receiver, and task runner managed by s6-overlay inside the same container.
- **`/database` volume**: one 1Gi ReadWriteOnce claim for PostgreSQL data, including users, encrypted vault storage, email metadata, and background-job state.
- **`/logs` volume**: one 1Gi ReadWriteOnce claim for application, service, Nginx, and PostgreSQL logs.
- **`/secrets` volume**: one 1Gi ReadWriteOnce claim for the generated PostgreSQL password, JWT signing key, and data-protection certificate password.
- **`/certificates` volume**: one 1Gi ReadWriteOnce claim for generated certificates and SMTP certificate material.
- **Service**: ClusterIP Service with named ports `http` on `80`, `smtp` on `25`, and `submission` on `587`.
- **HTTPS Ingress**: publishes the generated Sealos host, terminates public TLS, forwards HTTP to port `80`, accepts 32Mi request bodies, and sets 300-second proxy timeouts.
- **Sealos App entry**: opens the public HTTPS address from the desktop and Launchpad.
- **Pod security**: `RuntimeDefault` seccomp, no service-account token, and fixed group ownership for the four persistent claims.

**Configuration:**

- **Image**: `ghcr.io/aliasvault/aliasvault:0.32.0`
- **Public entry**: `https://<app_host>.<Sealos domain>/`
- **Admin entry**: `https://<app_host>.<Sealos domain>/admin`
- **API health endpoint**: `/api`, returning `OK` after the API is ready
- **Ports**: HTTP `80`, SMTP `25`, submission `587`
- **Public hostname**: `HOSTNAME=<app_host>.<Sealos domain>` so generated application links use the Sealos address
- **TLS handoff**: the Sealos Ingress terminates public TLS; the container keeps HTTP on port `80` with `FORCE_HTTPS_REDIRECT=false`
- **Registration**: `PUBLIC_REGISTRATION_ENABLED=true`; the first browser visit can create a vault account
- **Secrets path**: `SECRETS_PATH=/secrets`; startup generates the database password, JWT key, and data-protection password when the volume is empty
- **Email domains**: `PRIVATE_EMAIL_DOMAINS` is empty, so the client uses the public SpamOK domain pool until a custom inbound domain is configured
- **Upload limit**: `MAX_UPLOAD_SIZE_MB=32`; larger request bodies receive HTTP `413` at Nginx or the Ingress
- **Timezone**: `TZ=Asia/Shanghai`
- **Startup probe**: HTTP `GET /api` every five seconds with a 180-second budget for PostgreSQL initialization, certificate generation, and database migrations
- **Readiness and liveness probes**: HTTP `GET /api` with five-second request timeouts
- **Runtime user**: UID and GID `0`; the bundled PostgreSQL, Nginx, and s6-overlay process manager require root-owned files and local user management inside the image
- **First boot**: initializes PostgreSQL, generates runtime secrets and self-signed certificates, applies the migration set, and starts all six services
- **Persistence**: four 1Gi ReadWriteOnce claims at `/database`, `/logs`, `/secrets`, and `/certificates`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| AliasVault all-in-one container | 400m | 4 | 102Mi | 1024Mi | Four 1Gi ReadWriteOnce PVCs at `/database`, `/logs`, `/secrets`, and `/certificates` |

Live Sealos validation covered first-user registration, the welcome flow, a login item with username and password, an email alias on a SpamOK domain, vault lock and unlock, logout and password login, the admin login page, SMTP listeners on `25` and `587`, and an items-to-email navigation workload over 60 seconds. The final sample peaked at `55m` CPU and `642Mi` memory with zero restarts. Cold-start sampling selected 4 CPU because 3 CPU produced approximately 19.8% CFS throttling; the 4 CPU tier completed the 60-second window with no additional throttled periods.

## Why Deploy AliasVault on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and operations in one interface. Deploying AliasVault on Sealos gives you:

- **One-click application stack**: create AliasVault, its internal database, reverse proxy, email service, volumes, Service, and Ingress from one template.
- **Managed public HTTPS**: publish the vault and admin applications with a Sealos certificate while keeping internal services private.
- **Persistent encrypted state**: keep the database, generated secrets, logs, and certificates across Pod replacement and application rollout.
- **Elastic CPU bursts**: start with a low request and allow the migration-heavy all-in-one image to consume up to 4 CPU during cold start.
- **Private email extension path**: add a TCP load balancer, DNS records, and a custom domain when you need encrypted inbound aliases.
- **Kubernetes operations**: inspect Pods, events, logs, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: raise the request, memory limit, or persistent volumes as vault traffic and retained email history grow.

## Deployment Guide

1. Open the [AliasVault template](https://sealos.io/products/app-store/aliasvault) and click **Deploy Now**.
2. Keep the generated application name and host, review the four 1Gi volumes, and submit the deployment.
3. Wait for the StatefulSet to become Ready. A typical deployment completes in 2-3 minutes; the first image pull and the initial PostgreSQL migration can take longer.
4. Open the public HTTPS URL and click **Create a new vault** or **Set up** on the start page.
5. Enter a username and email address, then create a strong master password.
6. Complete or skip the welcome tour, then create the first login, alias, card, or note.
7. Open `/admin` to verify the admin login page. Configure admin access only when server statistics, user management, logs, maintenance, and invites are needed.

## Login and First-Run Setup

The client entry is `https://<app_host>.<Sealos domain>/`. The first account is created through **Create a new vault** on `/user/start` or the login page. The registration flow collects a username, an email address used for account contact, and a master password. The master password encrypts the vault in the browser and is never sent to the server. Store it in a password manager or physical recovery record before adding data.

After registration, AliasVault opens a welcome guide. The guide explains alias creation and displays the master-password warning. Use **Get started** to reach the main items view, then **Create new** to add a login, alias, card, or note.

The admin application is available at `/admin`. A fresh container reports **Admin User Not Configured** because this template defers the admin password to first-run setup. Create the admin password inside the Pod:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /usr/local/bin/aliasvault reset-admin-password
kubectl delete pod -n <namespace> <app-name>-0
```

The command prints the generated admin password. Save it, wait for the replacement Pod to become Ready, open `/admin`, and sign in with the username `admin` and the generated password.

The vault master password has no server-side recovery path. If it is lost, the encrypted vault cannot be opened. Use **Settings > Import / Export** while the vault is unlocked to maintain an encrypted or full export. The admin password is separate from the vault master password and can be regenerated with `aliasvault reset-admin-password`.

## Using AliasVault

- **Create login items**: open **Create new > Login**, enter the service name, URL, username, and password. The password generator is available beside the password field.
- **Generate passwords**: use the generator button or adjust the length control for each credential.
- **Create email aliases**: open **Create new > Alias**, enter a name and website URL, and save. With an empty `PRIVATE_EMAIL_DOMAINS`, AliasVault uses a SpamOK address such as `<name>@spamok.com`.
- **Read alias mail**: open the alias item or the **Emails** view. The detail page refreshes its inbox and displays messages sent to the generated address.
- **Store notes and cards**: use the corresponding project types for secure notes, payment cards, identities, and other credentials.
- **Organize the vault**: create folders, use search, and assign items to folders from the item editor.
- **Import existing data**: open **Settings > Import / Export** and choose the KeePass, Bitwarden, Chrome, Firefox, or other supported source.
- **Enable two-factor authentication**: open **Settings > Two-factor authentication** and enroll a TOTP authenticator.
- **Lock the vault**: open the account menu and choose **Lock vault**, or use the `g+l` shortcut. Unlock with the master password.
- **Sign out**: use the account menu and confirm **Sign out**. The next login requires the account email or username and account password, followed by the master-password unlock.
- **Use official clients**: open **Settings > Extensions and apps** for the Chrome, Firefox, Edge, Safari, iOS, and Android downloads, then point the client to the public HTTPS URL.

## Email Aliases, SMTP, and Custom Domains

The template keeps `PRIVATE_EMAIL_DOMAINS` empty. This mode works without DNS control and uses public domains operated through SpamOK. The alias creation flow and inbox are available immediately. SpamOK domains are useful for testing, disposable registrations, and low-sensitivity aliases; messages can be read by anyone who knows the alias address.

The container listens on SMTP `25` and submission `587`, and the Service exposes both ports inside the namespace. The HTTP Ingress publishes only web traffic. To receive mail for a domain that you control, provide a TCP load balancer or private route to the Service, publish an MX record for the mail domain, publish an A record for the SMTP hostname, configure reverse DNS, allow ports `25` and `587` through the network firewall, and set `PRIVATE_EMAIL_DOMAINS` to the comma-separated domain list.

SMTP TLS is disabled in this template. For STARTTLS, place a PEM bundle containing the certificate and private key under `/certificates/smtp`, set `SMTP_TLS_ENABLED=true`, set `SMTP_ADVERTISED_HOSTNAME` to the public mail hostname, and restart the StatefulSet. Certificate SANs must cover every private mail domain.

## Storage, Backup, and Recovery

The four claims are mounted as follows:

| Path | Content | Initial size |
| --- | --- | ---: |
| `/database` | PostgreSQL data, users, encrypted vault revisions, aliases, email metadata, and message bodies | 1Gi |
| `/logs` | Application, API, admin, SMTP, task-runner, Nginx, and PostgreSQL logs | 1Gi |
| `/secrets` | Generated PostgreSQL password, JWT key, and data-protection certificate password | 1Gi |
| `/certificates` | Generated HTTP certificates and optional SMTP certificate material | 1Gi |

The upstream self-hosting requirement calls for at least 5GB of free disk and recommends 16GB for sustained use. Sealos templates start each claim at 1Gi. Expand `/database` first when email attachments, vault revisions, or usage statistics grow, and expand `/logs` when retention consumes the initial allocation.

For a consistent backup, stop the workload before copying the four volumes:

```bash
kubectl scale -n <namespace> statefulset/<app-name> --replicas=0
# Snapshot or copy the four persistent volumes.
kubectl scale -n <namespace> statefulset/<app-name> --replicas=1
```

Use a Sealos volume snapshot where available. A complete restore includes all four paths. `/secrets` and `/database` must come from the same backup point because the database password and application encryption material are generated together. The vault export is an application-level recovery path for user data and remains useful alongside volume snapshots.

## Scaling

Run one StatefulSet replica. The bundled PostgreSQL instance, root-owned runtime files, ReadWriteOnce claims, and local process supervisor form a single writer stack. Multiple replicas would attach independent volume sets and create separate databases. For a larger deployment, use the upstream multi-container architecture with managed PostgreSQL and an external SMTP or reverse-proxy tier.

The supported Sealos scaling path is vertical. Increase the memory limit to `2048Mi` when email history, large vault imports, or many simultaneous sessions raise the working set. Raise the CPU limit above `4` only after measuring longer cold starts or sustained throttling. The request can move with the next CPU ladder tier when the namespace benefits from a larger guaranteed share.

Expand `/database` as encrypted revisions and mail attachments accumulate. Expand `/logs` when the logging retention window grows. Keep at least 20% free capacity in the database and log claims so PostgreSQL checkpoints, WAL files, and log rotation have headroom.

## Troubleshooting

### The Pod stays in startup for several minutes

The first cold start initializes PostgreSQL, generates `/secrets`, creates certificates, applies 26 migrations, and waits for the API, SMTP service, task runner, admin service, and client service. Follow startup from the Pod:

```bash
kubectl logs -n <namespace> <app-name>-0 --follow
kubectl get pod -n <namespace> <app-name>-0 -o wide
```

Keep at least 4Gi of available storage and allow the 180-second startup probe window. The initial image pull adds time before the container starts.

### The public page loads but `/admin` reports that an admin user is not configured

Generate the admin password inside the Pod and restart it:

```bash
kubectl exec -it -n <namespace> <app-name>-0 -- /usr/local/bin/aliasvault reset-admin-password
kubectl delete pod -n <namespace> <app-name>-0
```

Save the printed password, wait for the new Pod to become Ready, and use username `admin` at `/admin`.

### The master password is unavailable

Open an existing unlocked client or use a previously exported vault backup. The server stores encrypted vault revisions and has no master-password recovery key. Keep an encrypted export and a volume snapshot as independent recovery paths.

### Alias creation returns a SpamOK address or no mail arrives

The default public-domain mode depends on the SpamOK service and outbound internet access. Check the task runner and SMTP logs, then test alias creation again. For a private domain, verify the MX and A records, reverse DNS, firewall rules, public TCP path to ports `25` and `587`, and the exact comma-separated value of `PRIVATE_EMAIL_DOMAINS`.

### A large import or upload returns HTTP 413

The template sets `MAX_UPLOAD_SIZE_MB=32` and aligns the Ingress body limit to 32Mi. Increase both the environment value and the Ingress `proxy-body-size` annotation when larger exports or mail attachments are required, then roll the StatefulSet.

### PostgreSQL or the application reports a full volume

Inspect the claims and expand the affected volume from the Sealos volume resource card:

```bash
kubectl get pvc -n <namespace>
kubectl exec -n <namespace> <app-name>-0 -- df -h /database /logs /secrets /certificates
```

Expand `/database` for encrypted data and mail growth, and `/logs` for retained log files. Keep the Pod running while expanding the block volume, then restart it if the filesystem reports stale capacity after resizing.

### The admin page fails through a custom reverse proxy

The admin application uses WebSocket connections. Forward the `Upgrade` and `Connection` headers, use HTTP/1.1 to the upstream, and set a long WebSocket read timeout. Sealos Ingress and the bundled Nginx already provide this path.

### Backups restore an empty or inaccessible vault

Restore `/database`, `/logs`, `/secrets`, and `/certificates` together from the same snapshot. Confirm that `/secrets` still contains the generated database password and JWT key and that the PostgreSQL files are readable by the root runtime. Use a client export when only user-level vault data needs restoration.

### Getting Help

- [AliasVault documentation](https://docs.aliasvault.com/)
- [AliasVault Docker Compose guide](https://docs.aliasvault.com/installation/docker-compose/)
- [AliasVault troubleshooting](https://docs.aliasvault.com/installation/docker-compose/troubleshooting/)
- [AliasVault email-domain guide](https://docs.aliasvault.com/installation/docs/private-vs-public-email/)
- [AliasVault GitHub issues](https://github.com/aliasvault/aliasvault/issues)
- [AliasVault Discord](https://discord.gg/DsaXMTEtpF)
- [Sealos documentation](https://sealos.io/docs)

## License

AliasVault is distributed under the [GNU Affero General Public License v3.0](https://github.com/aliasvault/aliasvault/blob/1f454e6/LICENSE), with trademark rights described separately. This Sealos template is distributed under the templates repository license.
