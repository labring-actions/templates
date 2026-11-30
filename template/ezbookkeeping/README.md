# Deploy and Host ezBookkeeping on Sealos

ezBookkeeping is a self-hosted personal finance application for recording daily transactions, importing bank statements, and reviewing spending through charts and custom queries. This Sealos template runs ezBookkeeping 2.2.0 with SQLite storage, local file storage, and a 1Gi volume for each.

![ezBookkeeping website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ezbookkeeping/website-screenshot.webp)

## About Hosting ezBookkeeping

ezBookkeeping runs as one StatefulSet with a single Go container. The web application, API, scheduled transaction logic, and exchange-rate fetcher share the same process on port `8080`. SQLite stores users, accounts, categories, and transactions under `/ezbookkeeping/data`, while uploaded avatars and transaction images go to `/ezbookkeeping/storage`.

The template enables self-registration with the upstream default, so there is no pre-seeded administrator account. The first visitor creates an account from the Sign up page, then selects a default currency and adds preset categories. All later users register through the same page and keep their own separate ledger.

The tested profile uses `50m` CPU and `12Mi` memory as requests and `500m` CPU and `128Mi` memory as limits. The Pod started with zero CFS throttled periods, used about `14Mi` of memory, and retained the account, categories, and transaction after a restart.

## Common Use Cases

- **Personal bookkeeping**: Record income and expenses, split them by account and category, and review monthly trends.
- **Multi-currency tracking**: Keep accounts in different currencies and use the built-in exchange-rate data.
- **Statement import**: Import CSV, Excel, OFX, QFX, QIF, and other bank exports for reconciliation.
- **Household finance**: Give each family member a separate account inside one self-hosted instance.
- **Expense analysis**: Build custom charts and filter transactions by tags, accounts, and time ranges.

## Dependencies for ezBookkeeping Hosting

- A Sealos workspace with at least 128Mi of memory and 2Gi of persistent storage.
- A browser for the desktop or mobile web interface.
- Outbound HTTPS access for exchange-rate updates and optional AI features.
- No external database, Redis, or object storage for the default SQLite profile.

### Deployment Dependencies

- [ezBookkeeping documentation](https://ezbookkeeping.mayswind.net) - Installation, configuration, and usage guides
- [ezBookkeeping GitHub repository](https://github.com/mayswind/ezbookkeeping) - Source code and releases
- [Docker installation guide](https://ezbookkeeping.mayswind.net/installation/installation-docker) - Official container commands and persisted paths
- [Docker Hub image](https://hub.docker.com/r/mayswind/ezbookkeeping) - Official image used by this template
- [Release 2.2.0](https://github.com/mayswind/ezbookkeeping/releases) - Version used by this template
- [Online demo](https://ezbookkeeping-demo.mayswind.net) - Public demo instance
- [Sealos documentation](https://sealos.io/docs) - Platform concepts and operations

## Implementation Details

**Architecture Components:**

- **ezBookkeeping StatefulSet**: One replica running the Go web server, REST API, scheduler, and exchange-rate client on port `8080`.
- **Database volume**: A 1Gi volume at `/ezbookkeeping/data` containing the SQLite database `ezbookkeeping.db`.
- **Storage volume**: A 1Gi volume at `/ezbookkeeping/storage` for avatars, custom icons, and transaction pictures.
- **Service**: ClusterIP port `80` forwarding to the ezBookkeeping HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request body limit and 300-second proxy timeouts.
- **App entry**: Opens the desktop web client at `/desktop#/`.

**Configuration:**

- **Image**: `mayswind/ezbookkeeping` pinned to the 2.2 manifest digest
- **HTTP port**: `8080`
- **Database path**: `/ezbookkeeping/data/ezbookkeeping.db`
- **Object storage path**: `/ezbookkeeping/storage`
- **Public domain**: `EBK_SERVER_DOMAIN` set to the generated Sealos host
- **Public root URL**: `EBK_SERVER_ROOT_URL` set to the HTTPS App URL
- **Encryption key**: generated 64-character `EBK_SECURITY_SECRET_KEY`
- **Health check**: `GET /healthz.json`
- **Registration**: enabled by default through `enable_register = true`
- **Public URL**: `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **Security context**: Runs as UID `1000` and GID `1000`, drops all Linux capabilities, disables privilege escalation, and applies the `RuntimeDefault` seccomp profile

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| ezBookkeeping | 50m | 500m | 12Mi | 128Mi | 2Gi |

The values above are the live-tested profile. The Pod reached Ready with zero restarts, registration and login succeeded, an account with a `$1,234.56` balance and a `$42.50` expense were created, and a Pod restart preserved both records. Memory stayed near `14Mi` and CFS throttled periods remained at zero.

## Why Deploy ezBookkeeping on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes. It provides the compute, storage, networking, and operations layer for ezBookkeeping in one interface:

- **One-Click Deployment**: Create the StatefulSet, two volumes, Service, Ingress, and App entry from one template.
- **Single-Container Stack**: Run the application and SQLite without a database cluster.
- **Automatic HTTPS**: Receive a managed public domain and TLS certificate for the ledger.
- **Persistent Data**: Keep transactions and uploaded images on dedicated volumes.
- **Resource Control**: Adjust CPU and memory from the resource card as the ledger grows.
- **Operational Visibility**: Inspect Pod logs, events, and resource usage from Canvas or the Sealos AI dialog.

## Deployment Guide

1. Open the [ezBookkeeping template](https://sealos.io/products/app-store/ezbookkeeping) and click **Deploy Now**.
2. Confirm the generated application name and start the deployment.
3. Wait 2-3 minutes for the Pod to become ready and for the HTTPS certificate to be issued.
4. Open the App card and click **Create a new account** on the login page.
5. Enter a username, email, nickname, password, and default currency, then submit the registration form.
6. Open **Settings → Transaction Categories** and click **Add Default Categories**, then **Save**.
7. Open **Accounts**, add a cash or checking account, and record the first transaction.

### First Login

ezBookkeeping ships no default administrator. The first account is created through the public Sign up page, and every account owns a separate ledger. The template keeps the upstream registration setting enabled, so additional household members can create their own accounts. The account password can be changed later under **Settings → Security**.

After registration, add preset categories before recording transactions. Without categories the transaction form disables the category selector. The preset dialog provides English category names and can be reopened at any time to import more categories.

## Using ezBookkeeping

The **Overview** page summarizes monthly expenses, income, net assets, a transaction heatmap, category ranking, and trend charts. **Transaction Details** lists and filters transactions by month, category, account, tag, or keyword. **Statistics & Analysis** provides deeper charts, and **Insights Explorer** supports custom dimensions. **Accounts** manages cash, checking, savings, credit card, investment, and other account types.

Every account, category, tag, template, and transaction is stored in SQLite. Uploaded images are written to the storage volume, while the exchange-rate cache and logs use the container filesystem. A scheduled transaction runs inside the same process and needs no separate worker.

## Scaling

The default SQLite profile runs one replica with a single writer. Scale vertically by raising the memory limit for large transaction histories and increasing both volumes as attachments or imports grow. CPU use is minimal outside imports, statistics, and exchange-rate refreshes.

ezBookkeeping supports MySQL and PostgreSQL for larger deployments, but this template intentionally uses SQLite to keep the stack self-contained. Moving to an external database requires changing `EBK_DATABASE_*` variables and migrating the data. Horizontal scaling with SQLite is unsupported because every replica would need the same writable database file.

## Troubleshooting

### The Sign up page is missing

The template preserves the upstream `enable_register = true` default. If registration was disabled in a custom configuration, set `EBK_AUTH_ENABLE_REGISTER=true` and restart the Pod. An existing account can still sign in while registration is closed.

### The transaction form has no selectable category

Open **Settings → Transaction Categories** and click **Add Default Categories**, then **Save**. A new account starts with an empty category list, and the category selector stays disabled until at least one category exists.

### Uploaded images or avatars return a broken URL

`EBK_SERVER_DOMAIN` and `EBK_SERVER_ROOT_URL` must match the actual public host and HTTPS scheme. The template derives both from the generated Sealos host. After changing a custom domain, update both values and restart the Pod so generated URLs use the new origin.

### Users cannot decrypt existing data after a redeploy

`EBK_SECURITY_SECRET_KEY` encrypts sensitive user data and must stay stable for the lifetime of the database. The template generates one value per deployment. Replacing the key makes existing encrypted fields unreadable; restore the previous key or keep the original Instance.

### The Pod fails to write the SQLite database

The container runs as UID `1000`. Both volumes must be writable by that user, which the template provides through `fsGroup: 1000`. A volume created with a different ownership policy produces `unable to open database file` errors. Recreate the StatefulSet or correct ownership before retrying.

### Exchange rates do not refresh

The exchange-rate client needs outbound HTTPS access. A blocked egress path leaves the last cached rates in place and logs a request failure. Configure rates manually under **Settings → Exchange Rates Data** when the cluster has no internet access.

### Getting Help

- [ezBookkeeping documentation](https://ezbookkeeping.mayswind.net)
- [ezBookkeeping GitHub issues](https://github.com/mayswind/ezbookkeeping/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

ezBookkeeping is released under the [MIT License](https://github.com/mayswind/ezbookkeeping/blob/main/LICENSE). This template is an independent deployment definition and is not affiliated with or endorsed by the ezBookkeeping project. This Sealos template is distributed under the templates repository license.
