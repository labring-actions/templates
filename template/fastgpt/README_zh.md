# FastGPT 4.18

在 Sealos 上部署 FastGPT 社区版；勾选“部署商业版”会另外创建 Pro。模板同时部署 Plugin、Code Sandbox、MCP、AIProxy、MongoDB 和 Redis。

## 全新部署

- 商业版默认是单团队（`single`）。也可选 `multi` 或 `sync`。选择 `sync` 时必须填写外部账号系统 URL；若外部系统需要鉴权，在该实例命名空间创建名为 `<应用名>-external-user-system` 的 Secret，键为 `auth-token`，并确保 Pro Pod 重新启动后读取该 Secret。
- 默认使用独立的 PostgreSQL 16 + pgvector 0.8.7 向量库，使用持久卷，没有公网入口。AIProxy 保留 Sealos 托管 PostgreSQL。只有确认托管向量库兼容时，才开启“复用 Sealos PostgreSQL”。App 启动前用同一数据库账号检查 pgvector ≥ 0.8.0、`btree_gin`、GIN 和 HNSW 建索引能力；试建操作会回滚。若已有 `vector` 扩展低于 0.8.0，须先按升级文档更新扩展。
- 默认使用 Sealos 对象存储，也可选择随模板部署 S3 兼容存储。MCP 的 HTTPS 地址由模板初始化。启用 Skills 时使用 Sealos 集群的 BatchSandbox、OpenSandbox Server 和持久卷服务；目标集群需具备对应控制器、权限及存储类。
- 等待各组件启动后，通过 FastGPT 入口以 `root` / `123456` 首次登录并立即设置新密码，然后配置模型。登录成功不代表对象存储、检索和 Skills 已通过验收。

## 已有实例升级

不要重新点击一键部署来覆盖已有数据，也不要把已有实例的向量库指向这个新建的空库。按照[官方 4.18 升级说明](https://doc.fastgpt.cn/self-host/upgrading/4-18/4180)备份 MongoDB、PostgreSQL 和对象存储，保留原连接、密钥、卷和实际团队模式，在隔离环境验证升级。保持 PostgreSQL 主版本不变，除非已完成单独的数据迁移。

模板中的 `defaultConfig.json` 只初始化业务配置域均为空的实例，不会覆盖已有数据库配置。升级后在后台核对站点地址、对象存储、子服务和沙箱镜像；若要保持升级期间全文检索不中断，按升级说明在启动前设置 `TMP_MIGRATE_FULL_TEXT=true`。正式切换前验证历史知识库查询、新写入、文件读写和沙箱创建/暂停/恢复。
