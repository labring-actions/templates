# Deploy and Host Mattermost on Sealos

Mattermost is a self-hosted team collaboration platform for channels, threads, direct messages, file sharing, search, and integrations. This Sealos template runs the official Mattermost Team Edition container with KubeBlocks PostgreSQL 16.4, five persistent volumes, and an optional private Sealos object storage bucket for attachments.

![Mattermost website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mattermost/website-screenshot.webp)

## About Hosting Mattermost

Mattermost brings team chat, threaded conversations, direct messages, file sharing, search, playbooks, and integrations into one workspace that you operate. The first account created on a new instance becomes the system administrator, so the initial signup also establishes control over workspace settings, users, and the System Console.

This template runs one StatefulSet with the Mattermost application on port `8065`. A KubeBlocks PostgreSQL 16.4 cluster stores users, teams, channels, posts, preferences, and configuration. Five 1Gi volumes keep the configuration file, uploaded data, logs, server plugins, and client plugins independent from the container lifecycle. A `wait-for-postgres` init container gates startup on the initialized `mattermost` database.

The default deployment stores attachments on the `/mattermost/data` volume. Set `enable_s3_storage=true` during deployment to create a private Sealos `ObjectStorageBucket`; Mattermost then writes attachments through the S3-compatible endpoint while PostgreSQL continues to hold message metadata. The public HTTPS Ingress accepts uploads up to 32MiB and allows 30MiB per file in Mattermost.

## Common Use Cases

- **Team chat**: organize projects, departments, and incident response into public and private channels with threads and mentions.
- **Private collaboration**: keep message history, files, and user accounts on infrastructure controlled by your organization.
- **Incident and operations rooms**: coordinate alerts, runbooks, and post-incident reviews with searchable channel history.
- **Developer workflows**: connect GitHub, GitLab, Jira, and webhook-based automation through incoming and outgoing integrations.
- **File sharing**: upload documents, screenshots, and logs to a local persistent volume or a private object storage bucket.
- **Self-hosted workspace evaluation**: test Mattermost Team Edition with managed PostgreSQL and HTTPS before rolling it out to a larger team.

## Dependencies for Mattermost Hosting

The template creates a Mattermost StatefulSet, a `wait-for-postgres` init container, a PostgreSQL initialization Job, a KubeBlocks PostgreSQL 16.4 cluster with a 1Gi data volume, a ConfigMap for local file storage, five application volumes, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The S3 path replaces the local ConfigMap with a private `ObjectStorageBucket` and injects its endpoint and credentials through Sealos-managed Secrets.

### Deployment Dependencies

- [Mattermost official website](https://mattermost.com/) - Product overview, editions, and deployment options
- [Official Docker installation guide](https://docs.mattermost.com/install/install-docker.html) - Supported container topology, configuration, and upgrade guidance
- [Mattermost GitHub repository](https://github.com/mattermost/mattermost) - Source code, releases, and issue tracker
- [Official Mattermost Docker repository](https://github.com/mattermost/docker) - Reference Compose file and environment template used for this conversion
- [Mattermost Team Edition image](https://hub.docker.com/r/mattermost/mattermost-team-edition) - Published container image used by the template
- [Mattermost configuration settings](https://docs.mattermost.com/configure/configuration-settings.html) - Environment variable reference for team, file, email, and database settings
- [Mattermost community forum](https://forum.mattermost.com/) - Community support and operational discussions

## Implementation Details

**Architecture Components:**

- **Mattermost StatefulSet**: one replica running the digest-pinned `mattermost/mattermost-team-edition:11.7.16` image on container port `8065`.
- **`wait-for-postgres` init container**: uses `postgres:16.4-alpine3.20` to wait until the generated credentials can query the `mattermost` database.
- **PostgreSQL initialization Job**: idempotently creates the `mattermost` database before the application starts.
- **KubeBlocks PostgreSQL Cluster**: one `postgresql-16.4.0` replica with a 1Gi data volume and a generated connection Secret.
- **Local storage ConfigMap**: sets `MM_FILESETTINGS_DRIVERNAME=local` and `MM_FILESETTINGS_DIRECTORY=/mattermost/data` when object storage is disabled.
- **ObjectStorageBucket**: an optional private Sealos bucket; the application reads its bucket name, endpoint, access key, and secret key from generated Secrets.
- **Configuration volume**: a 1Gi volume at `/mattermost/config` that preserves `config.json` across Pod replacements.
- **Data volume**: a 1Gi volume at `/mattermost/data` for local attachments and generated files.
- **Logs volume**: a 1Gi volume at `/mattermost/logs`.
- **Plugin volumes**: two 1Gi volumes at `/mattermost/plugins` and `/mattermost/client/plugins`.
- **Service and Ingress**: a ClusterIP Service exposes port `80` to the named `http` port; the HTTPS Ingress publishes the generated hostname with TLS redirect, 32MiB request bodies, 64KiB header buffers, and 300-second proxy timeouts.
- **Sealos App entry**: a desktop shortcut that opens the generated public HTTPS URL.
- **PostgreSQL access resources**: a ServiceAccount, Role, and RoleBinding used by the KubeBlocks cluster.

**Configuration:**

- **Image**: `mattermost/mattermost-team-edition:11.7.16@sha256:b463d9b3ff2a0905d801d49a5b5c654ec57c45b3dac3f212e00c8dfd12bed207`
- **Container port**: `8065`; the Service listens on `80` and targets the named `http` port
- **Public URL**: `MM_SERVICESETTINGS_SITEURL` uses `https://<app_host>.<Sealos domain>`, matching the Ingress host and App entry
- **Open registration**: `MM_TEAMSETTINGS_ENABLEOPENSERVER=true`, so users can create accounts and join the open team from the public URL
- **First account**: the first registered user receives the `system_admin` role and creates the first team during onboarding
- **Database**: `MM_SQLSETTINGS_DRIVERNAME=postgres`; host, port, username, and password come from the KubeBlocks connection Secret; the database name is `mattermost`
- **Default file storage**: the local driver stores attachments under `/mattermost/data`
- **Optional S3 input**: `enable_s3_storage` defaults to `'false'`; `true` creates a private bucket and sets `MM_FILESETTINGS_DRIVERNAME=amazons3`
- **S3 settings**: bucket, access key, secret key, endpoint, region `us-east-1`, SSL enabled, and server-side encryption disabled
- **Upload limits**: `MM_FILESETTINGS_MAXFILESIZE=31457280` (30MiB) and an Ingress request-body limit of `32m`
- **Email notifications**: `MM_EMAILSETTINGS_SENDEMAILNOTIFICATIONS=false`; the template does not configure SMTP
- **Timezone**: `TZ=Asia/Shanghai`
- **Persistence paths**: `/mattermost/config`, `/mattermost/data`, `/mattermost/logs`, `/mattermost/plugins`, and `/mattermost/client/plugins`, each on a 1Gi ReadWriteOnce volume
- **Health checks**: startup, readiness, and liveness probes call `/api/v4/system/ping`; startup allows 120 attempts at five-second intervals
- **Runtime security**: UID and GID `2000`, non-root execution, `fsGroup` with `OnRootMismatch`, `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped
- **First boot**: PostgreSQL starts, the init Job creates the database, `wait-for-postgres` confirms connectivity, and Mattermost runs its schema migrations before serving traffic

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mattermost StatefulSet | 100m | 1 | 51Mi | 512Mi | 5Gi across five 1Gi volumes |
| `wait-for-postgres` init | 50m | 500m | 12Mi | 128Mi | None |
| PostgreSQL init Job | 50m | 500m | 12Mi | 128Mi | Database only |
| KubeBlocks PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi data |

Live validation covered local and S3-backed Mattermost instances on Sealos. The local instance completed first-user registration, team onboarding, channel creation, 40 posts, 1MiB and 5MiB uploads, search, and a Pod replacement with the session, message, and attachment intact. The application used approximately `317-337Mi` memory and `4m` CPU at idle, and reached `71m` CPU under the validation load while staying below the `512Mi` limit with zero restarts. The S3 instance reported `FileSettings.DriverName=amazons3`, stored the attachment in the private bucket, returned HTTP `403` for anonymous object access, and preserved the attachment across a Pod replacement.

## Why Deploy Mattermost on Sealos?

- **One-click full stack**: create the application, PostgreSQL, five volumes, Service, Ingress, and desktop entry from one template.
- **Managed HTTPS**: publish Mattermost at a public TLS hostname without operating a certificate workflow.
- **Persistent collaboration data**: keep messages, users, teams, configuration, logs, and plugins across Pod replacements.
- **Flexible attachment storage**: use the local data volume for a compact deployment or enable a private Sealos bucket.
- **Operational visibility**: inspect Pods, logs, database health, volumes, and resource cards from Canvas or the Sealos AI dialog.
- **Kubernetes foundation**: run Mattermost with declarative resources, health probes, and namespace-scoped access controls.
- **Pay-as-you-go capacity**: start with the tested resource profile and raise CPU, memory, or storage as the workspace grows.

## Deployment Guide

1. Open the [Mattermost template](https://sealos.io/products/app-store/mattermost) and click **Deploy Now**.
2. Keep the generated application name and host. Choose whether attachments should use a private Sealos bucket through `enable_s3_storage`.
3. Submit the deployment. A typical first deployment completes in 2-3 minutes; the initial image pull and PostgreSQL initialization can take a few minutes longer.
4. Wait for the StatefulSet, the PostgreSQL cluster, and the initialization Job to become Ready, then open the public HTTPS URL.
5. On the landing page, choose **View in Browser**.
6. Select **Create your account**, enter an email address, a username, and a password, accept the terms, and submit the form. The first account becomes the system administrator.
7. Enter an organization name, skip or select integrations, then select **Finish setup**.
8. Open **Town Square** or create a channel, send a message, upload a file, and run a search to confirm the workspace is operational.

## Login and Access

The public entry is `https://<app_host>.<Sealos domain>`. A new instance opens the Mattermost landing page; choose **View in Browser** to reach the signup or login screen. The first account created on the instance receives the `system_admin` role. The template ships no default email address or password.

After signup, complete the onboarding screens: organization name, optional tool integrations, and the invitation step. The first team is created automatically from the organization name. Open **System Console** from the product menu or the welcome checklist to manage users, teams, authentication, file storage, and server settings.

Open registration stays enabled, so later users can create accounts from the public URL and join the open team. Disable open registration in **System Console > Authentication > Signup** or restrict it to invitations when the instance should be private.

The template does not configure SMTP, so email invitations and email-based password reset messages are unavailable. A system administrator can reset a password through the Mattermost API with a personal access token:

```bash
curl -X PUT "https://<app_host>.<Sealos domain>/api/v4/users/<user_id>/password" \
  -H "Authorization: Bearer <personal_access_token>" \
  -H "Content-Type: application/json" \
  -d '{"new_password":"<new_password>"}'
```

Create the personal access token from **Profile > Security > Personal Access Tokens** while signed in as a system administrator. The reset endpoint was verified against the live template: an administrator changed another user's password, and the user signed in with the new password.

## Using Mattermost

**Town Square** is the default channel for every team member. Use **Add Channels** to create public or private channels, then open a message thread to reply without interrupting the main channel. Direct messages start from **Invite Members** or the **Direct Messages** section.

The composer supports file attachments, emoji, mentions, and formatted text. Uploaded files follow the configured storage driver: local mode writes to `/mattermost/data`, while S3 mode writes to the private bucket. Search covers channel history and supports modifiers such as `from:`, `in:`, and `before:`.

Mattermost ships prepackaged plugins. **Boards** and **Playbooks** may appear in the product menu; Playbooks requires a Professional or Enterprise license and logs a license warning in Team Edition. The AI plugin may log an icon-format warning and a missing-`ffmpeg` notice; chat, channels, files, and search continue to work normally.

## Scaling

This template runs one Mattermost replica because the application volumes are ReadWriteOnce and the bundled plugin directory is local to the Pod. Scale CPU and memory through the StatefulSet resource settings when the team grows, and expand the data volume when attachments or logs consume the available space.

Mattermost horizontal scaling requires a shared database, a shared file store such as S3, shared plugin storage, and a load-balanced WebSocket setup. The S3 branch removes the attachment dependency on the local data volume, but the template still pins one replica. Treat multi-replica deployment as a separate architecture change and validate session affinity, WebSocket routing, plugin distribution, and database connection limits before raising `replicas`.

## Troubleshooting

### The Pod is evicted with `ephemeral-storage`

Mattermost writes temporary files while unpacking plugins and serving uploads. A Pod with a small ephemeral-storage request can be evicted even when the persistent volumes have space. The template requests `1Gi` and limits `2Gi` of ephemeral storage; keep those values or raise them when large uploads or many plugins are expected.

### The Pod stays in `Init:0/1`

The `wait-for-postgres` init container waits for the KubeBlocks PostgreSQL cluster and the `mattermost` database. Check the cluster and the init Job:

```bash
kubectl get cluster <app_name>-pg -n <namespace>
kubectl get job <app_name>-pg-init -n <namespace>
kubectl logs <app_name>-0 -c wait-for-postgres -n <namespace>
```

A first deployment can spend several minutes pulling images and initializing PostgreSQL. If the Job fails, inspect its logs and confirm that the connection Secret exists.

### The first account is not a system administrator

The first account created on an empty database becomes `system_admin`. If an earlier account already exists, later signups receive regular user roles. Sign in with the original administrator, open **System Console > User Management**, and assign the required role, or reset the instance with an empty database when the original administrator is unavailable.

### Attachments fail in S3 mode

Confirm that the `ObjectStorageBucket` is Ready and that the application Pod has the `object-storage-key` and bucket-specific Secrets mounted as environment variables. The S3 branch must show `MM_FILESETTINGS_DRIVERNAME=amazons3` and the generated bucket name in **System Console > Environment > File Storage**. Direct anonymous requests to an object should return HTTP `403`; use the Mattermost file endpoint or a signed URL for access.

### Email invitations and password reset messages do not arrive

The template disables email notifications and does not include SMTP settings. Add the SMTP host, port, username, password, and sender address from the official configuration reference to the Mattermost container, then enable email notifications. Without SMTP, invite users with the invitation link and reset passwords through the administrator API.

### The log contains plugin warnings

Playbooks requires a Professional or Enterprise license, and the bundled AI plugin can log an icon-format warning or a missing-`ffmpeg` notice. These messages do not stop the server. Confirm that `/api/v4/system/ping` returns HTTP `200` and that channels, messages, uploads, and search work before treating a plugin warning as a deployment failure.

### Getting Help

- [Mattermost documentation](https://docs.mattermost.com/) - Installation, configuration, and administration guides
- [Mattermost GitHub issues](https://github.com/mattermost/mattermost/issues) - Bug reports and release-specific discussions
- [Mattermost community forum](https://forum.mattermost.com/) - Community troubleshooting and deployment experience

## License

Mattermost Team Edition is distributed under the GNU Affero General Public License v3.0. Enterprise features and some prepackaged plugins require a commercial Mattermost license. See the [Mattermost license](https://github.com/mattermost/mattermost/blob/master/LICENSE.txt) for the complete terms.
