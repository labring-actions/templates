# Deploy and Host Documenso on Sealos

Documenso is an open-source document signing platform for uploading PDFs, placing signing fields, collecting recipient signatures, and retaining a complete audit trail. This Sealos template runs Documenso `v2.22.0` with KubeBlocks PostgreSQL, persistent signing keys, optional Sealos object storage, SMTP delivery, and a managed HTTPS address.

![Documenso homepage](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/documenso/website-screenshot.webp)

## About Hosting Documenso

Documenso provides a private eSignature workflow for contracts, forms, approvals, and onboarding packets. Users create a team, upload documents, add recipients, place fields, send signing links, and download the completed PDF. Each action is recorded in the document activity history.

This template runs one Documenso StatefulSet and one KubeBlocks PostgreSQL `16.4.0` cluster. A dedicated `documenso` database keeps application tables separate from the monitoring objects created in the PostgreSQL `public` schema. Startup creates the database when needed, waits for PostgreSQL, runs the bundled Prisma migrations, and then starts the web application on port `3000`.

The template generates a local RSA signing certificate during first boot and stores the encrypted `.p12` file on a 1Gi persistent volume. The certificate, NextAuth secret, and field-encryption keys remain stable across Pod restarts. Document files use PostgreSQL storage by default; enabling the optional bucket stores them in Sealos object storage through the S3-compatible API.

Sealos provisions the public HTTPS route, Service discovery, storage, resource controls, health probes, and App entry. SMTP is a required deployment dependency because Documenso sends account verification, signing, and completion messages by email.

## Common Use Cases

- **Sales agreements**: Send proposals, order forms, service agreements, and renewals for online signature.
- **HR onboarding**: Collect acknowledgements, policy forms, contractor agreements, and employee documents.
- **Customer consent**: Publish repeatable consent and authorization flows with a verifiable activity trail.
- **Procurement approvals**: Route supplier agreements and internal sign-off documents to multiple recipients.
- **Private eSignature infrastructure**: Keep documents, signing keys, and database records inside your Sealos workspace.

## Dependencies for Documenso Hosting

- A Sealos workspace with capacity for one Documenso StatefulSet, one PostgreSQL cluster, one 1Gi application volume, and one 1Gi database volume.
- Network access to `ghcr.io` for the Documenso image and to `public.ecr.aws` for the PostgreSQL client image used by initialization.
- An SMTP server reachable from the cluster. Documenso uses it for email verification, signing notifications, reminders, and completed-document delivery.
- A bucket-capable Sealos workspace when `enable_s3_storage` is turned on.
- A modern browser for the document editor and recipient signing pages.

### Deployment Dependencies

- [Documenso website](https://documenso.com/) - Product overview and hosted service
- [Documenso documentation](https://docs.documenso.com/) - Product, administration, and self-hosting guides
- [Self-hosting overview](https://docs.documenso.com/docs/self-hosting) - Hosting requirements and architectural guidance
- [Environment variables](https://docs.documenso.com/docs/self-hosting/configuration/environment) - Database, email, signing, storage, and encryption settings
- [Storage configuration](https://docs.documenso.com/docs/self-hosting/configuration/storage) - PostgreSQL and S3-compatible document storage
- [Signing certificate guide](https://docs.documenso.com/docs/self-hosting/configuration/signing-certificate) - Certificate formats, passphrases, and validation
- [Documenso GitHub repository](https://github.com/documenso/documenso) - Source code and issue tracker
- [Documenso v2.22.0 release](https://github.com/documenso/documenso/releases/tag/v2.22.0) - Release notes for the deployed image
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **Documenso StatefulSet**: One application container runs `ghcr.io/documenso/documenso:v2.22.0` on port `3000`, serves the web UI and signing routes, and runs the local job scheduler.
- **PostgreSQL cluster**: KubeBlocks PostgreSQL `16.4.0` stores users, teams, documents, recipients, fields, signatures, audit events, and document blobs when external storage is disabled.
- **Database initialization**: The `pg-init` Job connects to the managed `postgres` database and creates the dedicated `documenso` database when absent. The `wait-for-database` init container holds application startup until the Job has created that database.
- **Signing certificate initialization**: `init-signing-certificate` creates an RSA 2048 self-signed certificate, exports it as `/opt/documenso/cert.p12`, encrypts the PKCS#12 bundle with `NEXT_PRIVATE_SIGNING_PASSPHRASE`, and skips generation when the file already exists.
- **Application volume**: A 1Gi ReadWriteOnce volume named `vn-optvn-documenso` mounts at `/opt/documenso` and preserves the signing certificate across Pod replacements.
- **Storage mode**: A generated ConfigMap selects the `s3` or `database` upload transport. `enable_s3_storage=true` additionally creates a private `ObjectStorageBucket`; Sealos-managed Secrets supply the endpoint, bucket, access key, and secret key.
- **Service and Ingress**: ClusterIP port `80` targets the application port `3000`; the root Ingress accepts request bodies up to `32m`, uses long proxy timeouts, and publishes the generated Sealos hostname over HTTPS.
- **App entry**: Creates a Sealos dashboard link for the generated Documenso address.
- **Health probes**: Startup, readiness, and liveness probes call `/api/health`, which validates both the PostgreSQL connection and signing certificate.
- **Runtime security**: The Pod runs as UID/GID `1001` with `runAsNonRoot`, `fsGroup`, `RuntimeDefault` seccomp, `allowPrivilegeEscalation: false`, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `ghcr.io/documenso/documenso:v2.22.0`
- **Public URL**: `NEXT_PUBLIC_WEBAPP_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **Internal URL**: `NEXT_PRIVATE_INTERNAL_WEBAPP_URL` uses the same generated HTTPS address for links and callbacks.
- **Database URL**: `NEXT_PRIVATE_DATABASE_URL` and `NEXT_PRIVATE_DIRECT_DATABASE_URL` point to the dedicated `documenso` database through the KubeBlocks connection Secret.
- **SMTP delivery**: Required `smtp_host`, `smtp_port`, and `smtp_from_address` inputs configure verification and signing email. `smtp_username`, `smtp_password`, implicit TLS, and STARTTLS behavior are selectable.
- **Secrets**: NextAuth, primary encryption, secondary encryption, and signing passphrase values are generated from `random()` expressions.
- **Document storage**: PostgreSQL LOB storage is the default. `enable_s3_storage=true` switches uploads to the bucket and enables path-style addressing for Sealos object storage.
- **Upload limit**: `NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT=32` and the Ingress body limit both allow files up to 32 MB.
- **Jobs**: `NEXT_PRIVATE_JOBS_PROVIDER=local` keeps scheduled cleanup, reminder, and document-sealing jobs inside the application container.
- **Time zone**: `Asia/Shanghai`
- **Telemetry**: `DOCUMENSO_DISABLE_TELEMETRY=true`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Documenso application | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| `wait-for-database` | 50m | 500m | 25Mi | 256Mi | None |
| `pg-init` Job | 50m | 500m | 25Mi | 256Mi | None |
| `init-signing-certificate` | 50m | 500m | 25Mi | 256Mi | Shared 1Gi |
| PostgreSQL component | 50m | 500m | 51Mi | 512Mi | 1Gi |

The final S3-enabled deployment reached Ready in about `2m22s` with zero restarts. A 60-second burst of 20 dashboard loads used `6.95` CPU-seconds, or about `11.6%` of one core, while memory stayed near `413Mi`; CFS throttling accumulated for `3.82s`, or `6.37%` of the window, across 24 throttled periods. The browser completed account creation, email verification, PDF upload, field placement, signing, and completed-document email delivery. The private bucket contained both the original `15KB` PDF and the `241KB` signed PDF, and the signed object matched the email attachment SHA-256.

## Why Deploy Documenso on Sealos?

- **One-click application stack**: Deploy Documenso, PostgreSQL, storage, TLS, and a public address from one template.
- **Durable signing material**: Keep the certificate, database, encryption keys, and generated documents across Pod replacements.
- **Managed email integration**: Supply your SMTP provider during deployment and use the built-in verification and notification flows.
- **Optional object storage**: Store document files in Sealos object storage when the PostgreSQL database should hold metadata only.
- **Kubernetes operations**: Inspect logs, health, CPU, memory, and storage from the Sealos Canvas.
- **Resource control**: Start from the tested profile and adjust CPU, memory, or volume size as signing volume grows.
- **Pay-as-you-go capacity**: Scale the application and database resources with actual usage.

## Deployment Guide

1. Open the [Documenso template](https://sealos.io/products/app-store/documenso) and click **Deploy Now**.
2. Enter the SMTP host, port, sender name, and sender address. Add SMTP credentials when the relay requires authentication, and set the TLS options to match the provider.
3. Turn on **Enable S3 Storage** when document files should use a private Sealos bucket. Keep it off to store files in PostgreSQL.
4. Keep the generated application name and hostname, then deploy.
5. Wait 2-3 minutes for the StatefulSet, PostgreSQL cluster, database initialization, migrations, Ingress, and TLS certificate to become ready.
6. Open the generated URL and select **Sign Up**.
7. Enter your name, email, password, and signature, then create the account.
8. Open the verification email and follow its confirmation link.
9. Sign in, open your personal team, upload a PDF, add recipients, place signature fields, preview the document, and send it.
10. Open the recipient signing link, complete the field, and download the signed PDF from the completion page or email.

### Login and Access

Registration is available at `/signup`, and existing users sign in at `/signin`. The verification email arrives through the configured SMTP server, so finish the SMTP setup before inviting users.

Every new account receives the `USER` role. To enable the admin panel, verify the account first, then update its role in PostgreSQL:

```sql
UPDATE "User" SET roles = '{ADMIN}' WHERE email = 'owner@example.com';
```

Run the statement in the `documenso` database with a database administrator account. Existing administrators can grant the role to other users from **Admin Panel > Users**.

## Configuration

SMTP is managed through the deployment inputs. Use port `587` with STARTTLS for a typical relay, port `465` with implicit TLS, or port `25` for an internal relay that accepts the cluster source address. Set `smtp_ignore_tls=true` when an internal server advertises STARTTLS without supporting a valid upgrade.

The optional S3 path stores document files in a private bucket and keeps database records in PostgreSQL. Keep the bucket private and verify the generated `object-storage-key-*` Secret exists before troubleshooting uploads.

The generated self-signed certificate supports signing immediately. For production workflows, replace `/opt/documenso/cert.p12` with a certificate from your trusted certificate authority and keep `NEXT_PRIVATE_SIGNING_PASSPHRASE` aligned with the new PKCS#12 bundle. Preserve the NextAuth and encryption key values after the first deployment so existing sessions and encrypted fields remain readable.

Document uploads are limited to 32 MB. Increase `NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT` and the Ingress `proxy-body-size` together when larger files are required.

## Scaling

The template uses one application replica because local job scheduling and the ReadWriteOnce certificate volume share one Pod lifecycle. Raise the application CPU limit when PDF previews, signing bursts, or simultaneous document editing produce sustained throttling. Raise memory when the container approaches the `1024Mi` limit during large document processing.

Scale PostgreSQL CPU, memory, and storage from its KubeBlocks resource card as the user and document count grows. Object storage scales independently when `enable_s3_storage` is on.

Running multiple Documenso replicas requires a shared signing certificate volume, an external job provider, and a load-balanced public URL. Keep the current single-replica profile for small teams and private signing workflows.

## Troubleshooting

### The verification email does not arrive

Check the SMTP host, port, credentials, sender address, and TLS mode in the StatefulSet environment. Confirm the cluster can reach the SMTP server, then review the Documenso logs for delivery errors. A sender address rejected by the relay also blocks verification and signing messages.

### Signing fails with a certificate error

Open `/api/certificate-status` and `/api/health`. Confirm `/opt/documenso/cert.p12` exists, is readable by UID `1001`, and matches `NEXT_PRIVATE_SIGNING_PASSPHRASE`. The initialization container regenerates the certificate only when the file is absent, so replace a corrupt file on the persistent volume and restart the Pod.

### The admin panel returns a forbidden page

New signups receive the `USER` role. Verify the account, update `roles` to `{ADMIN}` in the `documenso` database, then reload the admin page. Keep at least one verified administrator account before changing roles for other users.

### Uploads fail when S3 storage is enabled

Confirm the `ObjectStorageBucket` is ready and the `object-storage-key-*` Secret contains `external`, `bucket`, `accessKey`, and `secretKey`. Review the Pod environment and Documenso logs for endpoint, region, or permission errors. Keep `NEXT_PRIVATE_UPLOAD_FORCE_PATH_STYLE=true` for the Sealos S3-compatible endpoint.

### The Pod stays in initialization

Inspect the `pg-init` Job and `wait-for-database` init container. The PostgreSQL cluster must publish its connection Secret and accept connections before the Job can create the `documenso` database. Review the KubeBlocks cluster events when the database remains unavailable.

### A large PDF returns HTTP 413

The Ingress accepts bodies up to `32m`. Raise the `nginx.ingress.kubernetes.io/proxy-body-size` annotation and `NEXT_PUBLIC_DOCUMENT_SIZE_UPLOAD_LIMIT` together, then restart the StatefulSet.

### Getting Help

- [Documenso self-hosting documentation](https://docs.documenso.com/docs/self-hosting)
- [Documenso environment reference](https://docs.documenso.com/docs/self-hosting/configuration/environment)
- [Documenso GitHub issues](https://github.com/documenso/documenso/issues)
- [Sealos documentation](https://sealos.io/docs)

## Additional Resources

- [Documenso API reference](https://docs.documenso.com/docs/developers/api)
- [Documenso signing certificate guide](https://docs.documenso.com/docs/self-hosting/configuration/signing-certificate)
- [Documenso storage configuration](https://docs.documenso.com/docs/self-hosting/configuration/storage)
- [Documenso GitHub releases](https://github.com/documenso/documenso/releases)

## License

Documenso uses a dual-license model: the Community Edition is available under the [GNU Affero General Public License v3.0](https://github.com/documenso/documenso/blob/main/LICENSE), and the Enterprise Edition uses a commercial license. This Sealos template is an independent deployment definition distributed under the templates repository license.
