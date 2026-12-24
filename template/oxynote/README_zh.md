# 在 Sealos 上部署和托管 Oxynote

Oxynote 是自托管技术 Wiki，可在说明系统本身的页面中嵌入 Prometheus、Loki 和 SQL 实时图表。本 Sealos 模板运行官方 Oxynote 容器，内置 PostgreSQL 18、持久化数据卷、托管 HTTPS 和桌面 App 入口。

![Oxynote 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/oxynote/website-screenshot.webp)

## 关于 Oxynote 托管

Oxynote 将工程 Wiki、实时指标图表、日志视图、变量、搜索和草稿审阅流程集中在一个应用中。页面可以保存架构说明、API 参考、值班步骤、发布清单，以及用于判断系统健康状况的查询。

本模板运行一个 StatefulSet，使用官方 `ghcr.io/oxynote/oxynote` 镜像并监听 `8080` 端口。镜像在同一个容器中内置 PostgreSQL 18、Web 前端、核心 API、认证和长期运行的 launcher。`/oxynote/data` 上的 1Gi 卷保存内置数据库、生成的密钥、上传图片和搜索索引；同一卷的 `tmp` 子目录挂载到 `/tmp`，容器使用只读根文件系统。

首次启动会创建一个工作区和管理员账号。公网 HTTPS Ingress 发布生成的 Sealos 域名，`OXYNOTE_PUBLIC_URL` 设置为相同来源，使 Cookie、CORS 规则和生成的链接指向正确地址。

## 常见使用场景

- **工程 Wiki**：在同一个页面树中保存架构说明、API 参考、部署流程和事故手册。
- **运维仪表盘**：将 PromQL 或 SQL 图表放在所监控服务的说明旁边。
- **日志调查**：嵌入 Loki 查询，按服务、级别或请求标识过滤，无需切换独立仪表盘。
- **变更审阅**：使用 Main 和 Draft 工作流，在页面变更发布前完成审阅。
- **值班文档**：将检查清单、命令、负责人和实时健康信号合并到一个页面。
- **私有知识库**：将内部文档和数据源凭据保存在自己的 Kubernetes 命名空间中。

## Oxynote 托管依赖

模板创建 Oxynote StatefulSet、1Gi 数据卷、从该卷挂载的 `/tmp` subPath、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。容器自带 PostgreSQL 18，因此默认部署不需要独立数据库工作负载。后续可通过 `OXYNOTE_DB_DSN` 接入外部 PostgreSQL。

### 部署依赖

- [Oxynote 官方网站](https://oxynote.io/) - 产品概览、功能演示和托管版候补名单
- [自托管指南](https://oxynote.io/blog/self-host-oxynote) - Docker、Compose、域名、备份和升级说明
- [Oxynote GitHub 仓库](https://github.com/oxynote/oxynote) - 源代码、版本发布和问题跟踪
- [生产镜像文档](https://github.com/oxynote/oxynote/blob/main/docker/prod/README.md) - 环境变量、内置 PostgreSQL、邮件行为和运维命令
- [官方 Helm values](https://github.com/oxynote/oxynote/blob/main/helm/values.yaml) - 容器端口、探针、持久化、安全上下文和外部数据库选项
- [Oxynote 版本发布](https://github.com/oxynote/oxynote/releases) - 版本说明和镜像标签
- [Oxynote Discord](https://discord.gg/mNJd5zJkvC) - 社区支持和部署讨论

## 实现细节

**架构组件：**

- **Oxynote StatefulSet**：一个副本，运行镜像摘要固定的官方镜像，容器端口为 `8080`。
- **内置 PostgreSQL 18**：未设置 `OXYNOTE_DB_DSN` 时由镜像 launcher 启动；数据位于 `/oxynote/data/postgres`。
- **应用卷**：`volumeClaimTemplates` 创建的 1Gi 卷挂载到 `/oxynote/data`，保存 PostgreSQL、生成的密钥、上传图片和搜索索引。
- **临时路径**：数据卷的 `tmp` 子目录挂载到 `/tmp`；应用根文件系统保持只读。
- **Service 与 Ingress**：ClusterIP Service 将 `80` 端口转发到命名 `http` 端口；HTTPS Ingress 发布生成的域名，启用 TLS 跳转、32MiB 请求体、64KiB 缓冲和 300 秒代理超时。
- **Sealos App 入口**：桌面快捷方式，打开生成的公网 HTTPS 地址。

**配置：**

- **镜像**：`ghcr.io/oxynote/oxynote:0.13.1@sha256:c0c79f46ca5bc0a15c9951cc4086f13ea902434ab1bd3f14bc698e8ad48db2b7`
- **容器端口**：`8080`；Service 监听 `80`，转发到命名 `http` 端口
- **公网地址**：`OXYNOTE_PUBLIC_URL` 使用 `https://<app_host>.<Sealos 域名>`，与 Ingress 域名和 App 入口一致
- **时区**：`TZ=Asia/Shanghai`
- **默认工作区**：`OXYNOTE_MAX_ORGANIZATIONS` 保持上游默认值 `1`，镜像以单工作区运行，成员通过邀请加入
- **数据库**：内置 PostgreSQL 18 位于 `/oxynote/data/postgres`；手动设置 `OXYNOTE_DB_DSN` 可改用外部 PostgreSQL
- **文件存储**：上传图片和搜索索引保存在数据卷；`OXYNOTE_OBJECT_STORAGE_DSN` 可将上传迁移到 S3 兼容存储
- **邮件**：模板未配置 `OXYNOTE_SMTP_DSN`，因此邮件验证和密码重置不可用
- **持久化路径**：`/oxynote/data`，1Gi ReadWriteOnce；`/tmp` 使用同一卷的 `tmp` subPath
- **健康检查**：启动和就绪探针运行 `/usr/bin/node /oxynote/prod/healthcheck.mjs`；存活探针请求命名 `http` 端口上的 `/auth-realtime/api/auth-config`
- **启动时间**：启动探针允许 60 次、每 10 秒一次，覆盖首次启动的 `initdb` 和数据库迁移
- **运行时安全**：UID 和 GID 为 `65532`，非 root 运行，`fsGroup` 使用 `OnRootMismatch`，`RuntimeDefault` seccomp，只读根文件系统，禁止提权，丢弃全部 Linux capabilities
- **Service links**：`enableServiceLinks: false` 防止 Kubernetes 注入 launcher 会拒绝的未知 `OXYNOTE_*` 变量
- **关闭流程**：`terminationGracePeriodSeconds: 60` 为 launcher 留出刷新未关闭文档并按顺序停止 PostgreSQL 的时间
- **首次启动**：镜像创建内置数据库、生成密钥、执行迁移，并创建默认工作区和管理员

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Oxynote StatefulSet | 100m | 1 | 51Mi | 512Mi | 1Gi |

线上验证覆盖了 `512Mi` 上限下的全新部署，以及用于 Pod 重建持久化测试的第二个实例。管理员完成登录，创建并编辑页面标题和正文，刷新页面并确认自动保存。内置欢迎页从模拟数据源渲染了两个实时指标图表。运行时内存范围为 `246-325Mi`，空闲时 CPU 约 `54m`，页面创建和编辑时达到 `773m`，重启次数为零。Pod 重建后会话、页面标题、正文和工作区数据均保留。

## 为什么在 Sealos 上部署 Oxynote？

- **一键部署应用栈**：用一个模板创建 Wiki、内置 PostgreSQL、数据卷、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：无需维护证书流程即可将工作区发布到公网 TLS 域名。
- **知识库持久化**：页面、审阅历史、用户、密钥和上传图片在 Pod 重建后继续保留。
- **运维上下文集中**：将实时指标图表和日志放在解释系统的文档旁边。
- **Kubernetes 运维能力**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、卷和资源卡。
- **命名空间隔离**：将 Wiki 及其内置数据库保存在独立 Kubernetes 命名空间中。
- **按需扩容**：从实测资源规格起步，随着知识库增长提高 CPU、内存或存储。

## 部署指南

1. 打开 [Oxynote 模板](https://sealos.io/products/app-store/oxynote)，点击 **Deploy Now**。
2. 保留生成的应用名称和域名。模板没有额外部署输入。
3. 提交部署。首次部署通常需要 2-3 分钟；首次 `initdb`、数据库迁移和镜像拉取可能多花几分钟。
4. 等待 StatefulSet 就绪后打开公网 HTTPS 地址。
5. 使用 `admin@example.com` 和 `oxynote-admin-1234` 登录。密码修改前，登录页会显示这组默认凭据。
6. 在设置中修改管理员邮箱、密码和工作区名称，然后再分享实例。
7. 创建页面，输入标题和正文，使用 `/` 插入区块。使用 `%%` 插入实时指标区块，使用 `||` 插入分栏文档区块。
8. 从工作区设置邀请团队成员。没有 SMTP 时，复制每个邀请链接并通过其他渠道发送。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。全新实例会创建一个工作区和一个管理员账号，默认凭据为 `admin@example.com` / `oxynote-admin-1234`。密码修改前，登录页会同时显示邮箱和密码。

首次登录后立即修改邮箱、密码和工作区名称。默认凭据有效期间，任何能访问实例的人都可以登录。工作区上限默认为一个，后续用户通过邀请加入，开放注册不可用。

模板未配置 SMTP。邀请仍会创建，但邀请链接需要手动传递；工作区设置会为每个待处理邀请提供 **Copy invitation link**。邮件验证和密码重置不可用。上游说明在没有 SMTP 时不存在其他密码恢复方式，因此请安全保存管理员凭据，并在修改前做好备份。

忘记密码时，可以恢复包含已知管理员凭据的数据卷备份，或使用全新数据卷重新部署并重新配置工作区。两种操作都会破坏当前工作区状态。

## 使用 Oxynote

左侧边栏包含搜索、收件箱、变量、页面树和标签。使用 **Workspace** 旁的加号创建页面，然后直接编辑标题和正文。页面会自动保存，并通过 Main 和 Draft 工作流保留可审阅的历史。

在编辑器中输入 `/` 打开区块菜单。常用区块包括标题、检查清单、代码、图表、分栏文档和实时指标。欢迎页包含使用模拟数据的实时指标图表示例；在工作区设置中连接 Prometheus、Loki、PostgreSQL、MySQL 或 MariaDB 数据源后，可将模拟序列替换为真实数据。

变量保存环境、区域或发布版本等可复用值。内置指标时间范围和刷新间隔作用于图表，自定义变量可按 key 插入查询。搜索覆盖页面内容，收件箱收集审阅邀请和 hook 通知。

## 扩缩容

本模板运行一个 Oxynote 副本，因为容器在单个 ReadWriteOnce 卷上内置 PostgreSQL。第二个 Pod 会打开相同的数据库文件并造成损坏。通过 StatefulSet 资源设置提高 CPU 和内存；页面、图片、历史或搜索索引占用空间增加时，扩大 1Gi 数据卷。

更大规模或高可用部署可将 `OXYNOTE_DB_DSN` 指向外部 PostgreSQL，并将上传迁移到 S3 兼容对象存储。这些变更将状态依赖外置，但模板仍固定一个副本。水平扩容需要单独评估搜索索引、实时协作、会话存储和 launcher 的单节点假设。

## 故障排查

### Pod 因内存不足重启

容器在同一个内存预算中运行 PostgreSQL、API、前端和 launcher。实测规格使用 `512Mi` 上限，稳定在约 `325Mi`；大页面、多人同时编辑或重查询会提高用量。负载增长时将内存上限提高到 `768Mi` 或 `1Gi`。

### 容器启动时退出

launcher 会拒绝未知的 `OXYNOTE_*` 环境变量。模板设置 `enableServiceLinks: false`，避免 Kubernetes 注入与服务相关的变量，并仅保留必需的 `OXYNOTE_PUBLIC_URL`。除非官方生产镜像文档列出，否则不要添加其他 `OXYNOTE_` 前缀变量。

### 登录页拒绝默认凭据

默认管理员只存在于全新工作区。密码修改后请使用新密码。没有 SMTP 时密码重置被关闭，上游不提供自助恢复。使用包含已知凭据的数据卷备份恢复，或使用全新数据卷重新部署并重新配置工作区。

### 公网页面跳转到错误域名或登录失败

`OXYNOTE_PUBLIC_URL` 必须与公网来源完全一致，包括 HTTPS 协议和域名。模板从 `defaults.app_host` 和 Sealos 域名生成该值，Ingress 使用相同域名。添加自定义域名时需要同时修改两者。

### 首次启动耗时较长

镜像首次启动会执行 `initdb` 和数据库迁移。启动探针允许十分钟后失败。查看 Pod 日志中的数据库初始化进度，并确认数据卷已绑定。

### 页面保存失败或图片上传失败

确认 1Gi 数据卷已绑定且有可用空间。页面、历史、图片或搜索索引接近上限时扩展 PVC。搜索索引会在下次启动时从数据库重建，上传图片和 PostgreSQL 数据必须保留。

### 获取帮助

- [Oxynote 自托管指南](https://oxynote.io/blog/self-host-oxynote) - Docker、Compose、域名、备份和升级
- [生产镜像 README](https://github.com/oxynote/oxynote/blob/main/docker/prod/README.md) - 完整环境变量和恢复说明
- [Oxynote GitHub Issues](https://github.com/oxynote/oxynote/issues) - 缺陷报告和版本相关问题
- [Oxynote Discord](https://discord.gg/mNJd5zJkvC) - 社区支持

## 许可证

Oxynote 采用 Apache License 2.0 发布。完整条款见 [Oxynote 许可证](https://github.com/oxynote/oxynote/blob/main/LICENSE)。
