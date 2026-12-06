# FastGPT 4.18

Deploy FastGPT Community on Sealos, optionally with Pro. The template also deploys Plugin, Code Sandbox, MCP, AIProxy, MongoDB, and Redis.

## New installations

- Pro defaults to single-team mode (`single`). Choose `multi` or `sync` if needed. Sync mode requires an external user-system base URL. If that service requires authentication, create a Secret named `<app-name>-external-user-system` in the instance namespace with the key `auth-token`, and ensure the Pro Pod is restarted to read it.
- A dedicated, persistent PostgreSQL 16 instance with pgvector 0.8.7 is the default vector database. It has no public endpoint. AIProxy continues to use Sealos-managed PostgreSQL. Enable managed vector storage only after confirming its compatibility. Before App starts, the template checks pgvector ≥ 0.8.0 and `btree_gin`, GIN, and HNSW support with the App's database identity in a rolled-back transaction. Update any installed `vector` extension below 0.8.0 before deploying.
- Sealos object storage is the default, with optional bundled S3-compatible storage. The MCP HTTPS endpoint is seeded on first initialization. Optional Skills use the cluster's BatchSandbox controller, OpenSandbox Server, and the volume manager; the target cluster must provide the associated controller, permissions, and storage class.
- After startup, sign in to FastGPT as `root` with initial password `123456`, set a new password immediately, and configure models. A successful login alone does not validate storage, retrieval, or Skills.

## Existing installations

Do not reapply a one-click install over an existing instance or redirect its vector connection to the new empty database. Back up MongoDB, PostgreSQL, and object storage and follow the [4.18 upgrade guide](https://doc.fastgpt.io/self-host/upgrading/4-18/4180). Preserve the existing connections, secrets, volumes, and actual Pro team mode. Do not change PostgreSQL major versions without a separate data migration.

The mounted `defaultConfig.json` seeds only an instance with no existing business configuration domains. It does not override saved configuration. After upgrade, check site URLs, object storage, subservices, and the sandbox image in the admin UI. To keep full-text search available during upgrade, set `TMP_MIGRATE_FULL_TEXT=true` before startup as documented. Validate historical search, new writes, file round trips, and sandbox create/pause/resume before a production rollout.
