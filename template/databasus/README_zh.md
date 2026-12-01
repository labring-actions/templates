# 在 Sealos 上部署和托管 Databasus

Databasus 是自托管的 PostgreSQL 备份平台，支持定时备份、时间点恢复、恢复验证、保留策略和多云存储。本 Sealos 模板运行 Databasus `v3.74.0`，使用单个 StatefulSet、持久数据卷、公网 HTTPS 地址和 App 入口。

![Databasus PostgreSQL 备份官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/databasus/website-screenshot.webp)

## 关于 Databasus 托管

Databasus 在容器端口 `4005` 上集成 Web 仪表盘、备份调度器、恢复验证和嵌入式 PostgreSQL 数据库。备份源支持 PostgreSQL、MySQL、MariaDB、MongoDB 和 SQLite，备份目标支持本地存储、兼容 S3 的对象存储、Azure Blob Storage、FTP、SFTP 等。

本模板运行一个 StatefulSet 副本，并把一个 1Gi ReadWriteOnce 卷挂载到 `/databasus-data`。该卷保存嵌入式 PostgreSQL 数据、实例主密钥 `/databasus-data/secret.key` 和本地备份文件。Sealos 提供 ClusterIP Service、托管 HTTPS Ingress 和 App 入口。

浏览器中创建的第一个账户将成为实例管理员。完成四步初始化、下载主密钥、创建工作区并连接数据库后，即可开始定时备份。

## 常见使用场景

- **PostgreSQL 备份自动化**：按计划执行全量、增量、逻辑和 WAL 流式备份，并应用保留策略。
- **恢复可信度验证**：在每次备份后或独立计划中执行真实恢复，并查看表级恢复报告。
- **多云保护**：把每份备份复制到多个不同云厂商和区域的存储目标。
- **小团队数据库运维**：在工作区内统一管理数据库、存储、通知器和访问权限。
- **合规与审计**：在自己的基础设施中保留备份历史、审计日志、加密密钥和通知记录。

## Databasus 托管依赖

- 一个能够容纳一个 Databasus 副本和一个 1Gi 持久卷的 Sealos 工作空间。
- 用于首个账户注册、初始化、工作区设置和备份管理的现代浏览器。
- 首次拉取 `databasus/databasus:v3.74.0` 镜像时需要访问 Docker Hub。
- Databasus Pod 到每个数据库和存储目标之间需要网络可达。
- 启用邮件或团队通知时需要 SMTP 中继、Webhook 或聊天集成。

### 部署依赖

- [Databasus 官网](https://databasus.com) - 产品介绍和功能文档
- [Databasus 安装指南](https://databasus.com/installation) - Docker、Compose、自动脚本和 Helm 方式
- [Databasus Helm Chart](https://github.com/databasus/databasus/blob/v3.74.0/deploy/helm/README.md) - 官方 Kubernetes 参数和存储模型
- [Databasus GitHub 仓库](https://github.com/databasus/databasus) - 源码、版本发布和问题跟踪
- [Databasus Docker 镜像](https://hub.docker.com/r/databasus/databasus) - 已发布容器标签
- [Databasus v3.74.0 发布页](https://github.com/databasus/databasus/releases/tag/v3.74.0) - 当前部署版本的发布说明
- [Databasus 账号与密码指南](https://github.com/databasus/databasus/blob/v3.74.0/README.md#-resetting-password) - 首个账户、密码重置和用户创建命令
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Databasus StatefulSet**：单副本运行 `databasus/databasus:v3.74.0`，容器端口为 `4005`，提供仪表盘、API、调度器和备份任务。
- **持久数据卷**：一个名为 `vn-databasusvn-data` 的 1Gi ReadWriteOnce 卷挂载到 `/databasus-data`，保存嵌入式 PostgreSQL 数据、主密钥、启用后的日志和本地备份文件。
- **Service**：ClusterIP 的 `80` 端口转发到命名 `http` 容器端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，客户端和代理缓冲区 64k，代理超时 300 秒，静态资源缓存 30 天。
- **App 入口**：打开 `/` 的 Databasus 仪表盘；全新实例显示首个账户注册表单。
- **健康探针**：启动、就绪和存活探针调用 `GET /api/v1/system/version`，该端点独立于数据库健康状态。
- **运行用户**：镜像入口以 root 启动、准备 `/databasus-data`，随后通过 `gosu` 以非 root 的 `databasus` 账号运行 Databasus 和嵌入式 PostgreSQL。

**配置：**

- **镜像**：`databasus/databasus:v3.74.0`
- **容器端口**：`4005`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **应用地址变量**：`DATABASUS_URL` 接收生成的 HTTPS 地址，用于链接和邮件消息。
- **生产模式**：`ENV_MODE=production` 启用镜像的生产运行默认值。
- **应用日志**：`LOG_FILE_IS_ENABLED=false` 把日志输出到 Pod；启用后会增加 `/databasus-data/databasus.log`。
- **遥测**：`IS_DISABLE_ANONYMOUS_TELEMETRY=true` 关闭匿名使用报告。
- **时区**：`TZ=Asia/Shanghai` 设置容器时区，用于调度和日志时间戳。
- **持久化**：嵌入式数据库、主密钥和本地备份文件共用 1Gi `/databasus-data` 卷。
- **健康检查**：启动探针允许 600 秒完成迁移和清理，就绪探针每 5 秒运行，存活探针每 10 秒运行。
- **首次启动**：Databasus 初始化嵌入式 PostgreSQL 数据库，提供注册表单，并把首个账户提升为实例管理员。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Databasus | 100m | 1 | 102Mi | 1024Mi | 1Gi |

一次实际部署达到 `1/1 Ready`，应用零重启。首个账户注册、四步初始化、主密钥下载、工作区创建和本地存储连接测试全部成功。内存使用在 Pod 替换后的约 89Mi 到仪表盘操作时的 124Mi 之间。删除 Pod 后，管理员会话、`Sealos QA Workspace` 和 `Sealos Local Storage` 继续保留；替换后的 Pod 恢复 Ready，重启计数仍为零。

## 为什么在 Sealos 上部署 Databasus？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供应用、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 Databasus StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **持久备份控制面**：嵌入式数据库、主密钥和本地备份文件在 Pod 重启和升级后继续保留。
- **公网 HTTPS**：在生成的 Sealos 域名上发布仪表盘，并自动管理证书。
- **资源可控**：在 Canvas 或 Sealos AI 对话中查看并调整 CPU、内存和存储。
- **Kubernetes 基础能力**：使用健康探针、声明式资源和持久存储运行备份平台。
- **按量扩容**：从实测的 1Gi 配置起步，在备份目标和保留周期增长时扩展存储。

## 部署指南

1. 打开 [Databasus 模板](https://sealos.io/products/app-store/databasus)，点击 **Deploy Now**。
2. 保留自动生成的应用名称和域名，并使用默认 1Gi 卷完成部署。
3. 等待 2-3 分钟，直到 StatefulSet、PersistentVolumeClaim、Service、Ingress 和 HTTPS 证书就绪。
4. 打开生成的 Databasus 地址。首次访问会显示注册表单，并提示该账户将成为实例管理员。
5. 填写姓名、邮箱和密码，完成四步初始化。下载主密钥并保存到 Databasus 服务器之外的安全位置。
6. 创建工作区，添加本地或兼容 S3 的存储目标，并测试连接。
7. 添加数据库，填写连接信息和凭据，选择调度与保留策略，然后执行首次备份。
8. 启用恢复验证，确认每次完成的备份都能成功恢复。

### 登录与访问

仪表盘入口为 `/`。全新实例打开注册表单，第一个在这里创建的账户成为实例管理员。后续访问显示登录表单，管理员可以在 **Users** 页面管理用户。

主密钥用于加密备份和 Databasus 自身备份。初始化时下载主密钥，并保存到独立的安全位置。同一个密钥保存在 `/databasus-data/secret.key`；丢失密钥会导致备份无法解密。

密码找回使用镜像内置 CLI。列出管理员账号：

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --list-admins
```

设置新密码：

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --new-password="NewSecurePassword123" --email="owner@example.com"
```

也可以通过命令行创建账号：

```bash
kubectl exec -n <namespace> databasus-<id>-0 -- /app/main --create-user --email="ops@example.com" --password="YourSecurePassword123" --role=admin
```

空实例上的第一个账号使用 `--role=admin`，并成为实例管理员。对同一个邮箱重复执行命令不会改变已有账号。

## 扩缩容

本模板运行一个 Databasus 副本，因为嵌入式 PostgreSQL 数据库、临时缓存、发布订阅状态和限流状态都保存在进程内。官方 Helm Chart 也基于同样原因只渲染一个应用副本。

在 Databasus StatefulSet 资源卡片中纵向调整资源。备份任务、恢复验证或大量并发数据库连接推高工作集时增加内存；压缩、加密或并行备份任务持续触发限流时增加 CPU。官方 Chart 从 500m CPU 和 1Gi 内存起步；本模板使用 1 CPU 和 1Gi 内存。

嵌入式数据库、主密钥备份和本地存储文件增长时扩展 1Gi 数据卷。生产环境的备份量较大时，连接兼容 S3 的对象存储、Azure Blob Storage、SFTP 或其他远程目标，并把本地存储用于临时文件。通过保留策略和单次备份或总存储上限控制增长。

## 故障排查

### 首次访问没有显示注册表单

Databasus 仅在实例没有用户时提升首个账户。已有账号时，根页面显示登录表单，注册流程遵循实例的注册策略。使用原管理员凭据，或在 **Users** 页面管理账号。全新实例请使用空数据卷部署。

### 管理员密码丢失

在 Databasus Pod 内执行 `/app/main --list-admins` 列出管理员账号，再执行 `/app/main --new-password` 设置新密码。CLI 写入 `/databasus-data` 的嵌入式数据库，因此修改在 Pod 替换后继续保留。

### Pod 启动持续数分钟

Databasus 在开放 `4005` 端口前执行数据库迁移和启动清理，启动探针允许 600 秒。检查 Pod 日志中的迁移错误、卷权限问题或 `/databasus-data` 空间不足。入口脚本以 root 准备数据卷，随后以 `databasus` 用户运行应用。

### 存储连接测试失败

本地存储需要 `/databasus-data` 有可用空间。S3、Azure Blob Storage、FTP 或 SFTP 需要确认端点、Bucket 或路径、区域、访问密钥、Secret、TLS 设置以及 Pod 到目标的网络可达性。Databasus 会加密保存的凭据，并在保存存储前测试目标。

### 数据库备份无法连接

确认 Databasus Pod 可以访问目标主机和端口，数据库接受配置的 SSL 模式，备份用户具备所需读取权限。PostgreSQL 物理备份或 WAL 备份还需要确认复制权限、WAL 设置和受支持的 PostgreSQL 版本范围。

### 备份过程中数据卷被写满

本地备份与 Databasus 数据库、主密钥共用 1Gi 卷。在持久卷卡片中扩展容量，降低保留数量，或把备份输出迁移到兼容 S3 的对象存储。主密钥需要独立于数据卷单独备份。

### 获取帮助

- [Databasus 安装指南](https://databasus.com/installation)
- [Databasus Helm Chart](https://github.com/databasus/databasus/blob/v3.74.0/deploy/helm/README.md)
- [Databasus GitHub Issues](https://github.com/databasus/databasus/issues)
- [Databasus Docker 镜像](https://hub.docker.com/r/databasus/databasus)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Databasus 使用 [Apache License 2.0](https://github.com/databasus/databasus/blob/v3.74.0/LICENSE) 授权。本模板是独立的部署定义，与 Databasus 项目不存在隶属或背书关系。本 Sealos 模板遵循 templates 仓库的许可证。
