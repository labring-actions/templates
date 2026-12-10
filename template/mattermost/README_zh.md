# 在 Sealos 上部署和托管 Mattermost

Mattermost 是自托管的团队协作平台，提供频道、线程、私信、文件共享、搜索和集成能力。本 Sealos 模板运行官方 Mattermost Team Edition 容器，配套 KubeBlocks PostgreSQL 16.4、五个持久卷，并可选使用私有 Sealos 对象存储桶保存附件。

![Mattermost 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mattermost/website-screenshot.webp)

## 关于 Mattermost 托管

Mattermost 将团队聊天、线程会话、私信、文件共享、搜索、Playbooks 和集成能力集中到一个由你运营的工作区。新实例上创建的第一个账号会成为系统管理员，因此首次注册同时完成工作区设置、用户管理和 System Console 的控制权建立。

本模板运行一个 StatefulSet，Mattermost 应用监听 `8065` 端口。KubeBlocks PostgreSQL 16.4 集群保存用户、团队、频道、消息、偏好和配置。五个 1Gi 卷分别保存配置文件、上传数据、日志、服务端插件和客户端插件，使这些数据独立于容器生命周期。`wait-for-postgres` 初始化容器会等待 `mattermost` 数据库就绪后再启动应用。

默认部署将附件保存在 `/mattermost/data` 卷。部署时设置 `enable_s3_storage=true` 会创建私有 Sealos `ObjectStorageBucket`，Mattermost 通过 S3 兼容端点写入附件，PostgreSQL 继续保存消息元数据。公网 HTTPS Ingress 接受最大 32MiB 的请求体，Mattermost 单文件上限为 30MiB。

## 常见使用场景

- **团队聊天**：用公开频道、私有频道、线程和提及组织项目、部门和事件响应。
- **私有协作**：将消息历史、文件和用户账号保存在组织自有的基础设施上。
- **事件与运维房间**：通过可搜索的频道历史协调告警、运行手册和事后复盘。
- **开发工作流**：通过传入和传出集成连接 GitHub、GitLab、Jira 以及 Webhook 自动化。
- **文件共享**：将文档、截图和日志上传到本地持久卷或私有对象存储桶。
- **自托管工作区评估**：在扩大团队规模前，用托管 PostgreSQL 和 HTTPS 验证 Mattermost Team Edition。

## Mattermost 托管依赖

模板创建 Mattermost StatefulSet、`wait-for-postgres` 初始化容器、PostgreSQL 初始化 Job、带 1Gi 数据卷的 KubeBlocks PostgreSQL 16.4 集群、用于本地文件存储的 ConfigMap、五个应用卷、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。S3 分支用私有 `ObjectStorageBucket` 替代本地 ConfigMap，并通过 Sealos 管理的 Secret 注入端点和凭据。

### 部署依赖

- [Mattermost 官方网站](https://mattermost.com/) - 产品概览、版本和部署方式
- [官方 Docker 安装指南](https://docs.mattermost.com/install/install-docker.html) - 官方容器拓扑、配置和升级说明
- [Mattermost GitHub 仓库](https://github.com/mattermost/mattermost) - 源代码、版本发布和问题跟踪
- [官方 Mattermost Docker 仓库](https://github.com/mattermost/docker) - 本次转换参考的 Compose 文件和环境变量模板
- [Mattermost Team Edition 镜像](https://hub.docker.com/r/mattermost/mattermost-team-edition) - 模板使用的官方容器镜像
- [Mattermost 配置项参考](https://docs.mattermost.com/configure/configuration-settings.html) - 团队、文件、邮件和数据库环境变量说明
- [Mattermost 社区论坛](https://forum.mattermost.com/) - 社区支持和运维经验

## 实现细节

**架构组件：**

- **Mattermost StatefulSet**：一个副本，运行镜像摘要固定的 `mattermost/mattermost-team-edition:11.7.16`，容器端口为 `8065`。
- **`wait-for-postgres` 初始化容器**：使用 `postgres:16.4-alpine3.20` 等待生成的凭据可以查询 `mattermost` 数据库。
- **PostgreSQL 初始化 Job**：在应用启动前幂等创建 `mattermost` 数据库。
- **KubeBlocks PostgreSQL 集群**：一个 `postgresql-16.4.0` 副本，带 1Gi 数据卷和自动生成的连接 Secret。
- **本地存储 ConfigMap**：关闭对象存储时设置 `MM_FILESETTINGS_DRIVERNAME=local` 和 `MM_FILESETTINGS_DIRECTORY=/mattermost/data`。
- **ObjectStorageBucket**：可选私有 Sealos 桶；应用从生成的 Secret 读取桶名、端点、访问密钥和秘密密钥。
- **配置卷**：`/mattermost/config` 上的 1Gi 卷，用于在 Pod 重建后保留 `config.json`。
- **数据卷**：`/mattermost/data` 上的 1Gi 卷，用于本地附件和生成文件。
- **日志卷**：`/mattermost/logs` 上的 1Gi 卷。
- **插件卷**：`/mattermost/plugins` 和 `/mattermost/client/plugins` 上各一个 1Gi 卷。
- **Service 与 Ingress**：ClusterIP Service 将 `80` 端口转发到命名 `http` 端口；HTTPS Ingress 发布生成的域名，启用 TLS 跳转、32MiB 请求体、64KiB 头缓冲和 300 秒代理超时。
- **Sealos App 入口**：桌面快捷方式，打开生成的公网 HTTPS 地址。
- **PostgreSQL 访问资源**：KubeBlocks 集群使用的 ServiceAccount、Role 和 RoleBinding。

**配置：**

- **镜像**：`mattermost/mattermost-team-edition:11.7.16@sha256:b463d9b3ff2a0905d801d49a5b5c654ec57c45b3dac3f212e00c8dfd12bed207`
- **容器端口**：`8065`；Service 监听 `80`，转发到命名 `http` 端口
- **公网地址**：`MM_SERVICESETTINGS_SITEURL` 使用 `https://<app_host>.<Sealos 域名>`，与 Ingress 域名和 App 入口一致
- **开放注册**：`MM_TEAMSETTINGS_ENABLEOPENSERVER=true`，用户可以从公网地址创建账号并加入开放团队
- **首个账号**：第一个注册用户获得 `system_admin` 角色，并在引导流程中创建第一个团队
- **数据库**：`MM_SQLSETTINGS_DRIVERNAME=postgres`；主机、端口、用户名和密码来自 KubeBlocks 连接 Secret；数据库名为 `mattermost`
- **默认文件存储**：本地驱动将附件保存到 `/mattermost/data`
- **可选 S3 输入**：`enable_s3_storage` 默认 `'false'`；设为 `true` 时创建私有桶并设置 `MM_FILESETTINGS_DRIVERNAME=amazons3`
- **S3 设置**：桶名、访问密钥、秘密密钥、端点、区域 `us-east-1`、启用 SSL、关闭服务端加密
- **上传限制**：`MM_FILESETTINGS_MAXFILESIZE=31457280`（30MiB），Ingress 请求体上限为 `32m`
- **邮件通知**：`MM_EMAILSETTINGS_SENDEMAILNOTIFICATIONS=false`；模板未配置 SMTP
- **时区**：`TZ=Asia/Shanghai`
- **持久化路径**：`/mattermost/config`、`/mattermost/data`、`/mattermost/logs`、`/mattermost/plugins`、`/mattermost/client/plugins`，各使用一个 1Gi ReadWriteOnce 卷
- **健康检查**：启动、就绪和存活探针请求 `/api/v4/system/ping`；启动探针允许 120 次、每 5 秒一次
- **运行时安全**：UID 和 GID 为 `2000`，非 root 运行，`fsGroup` 使用 `OnRootMismatch`，`RuntimeDefault` seccomp，禁止提权，丢弃全部 Linux capabilities
- **首次启动**：PostgreSQL 启动后由初始化 Job 创建数据库，`wait-for-postgres` 确认连通，Mattermost 执行数据库迁移后开始提供服务

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mattermost StatefulSet | 100m | 1 | 51Mi | 512Mi | 五个 1Gi 卷，共 5Gi |
| `wait-for-postgres` 初始化容器 | 50m | 500m | 12Mi | 128Mi | 无 |
| PostgreSQL 初始化 Job | 50m | 500m | 12Mi | 128Mi | 仅数据库 |
| KubeBlocks PostgreSQL | 50m | 500m | 51Mi | 512Mi | 1Gi 数据 |

线上验证覆盖了 Sealos 上的本地存储和 S3 存储实例。本地实例完成了首用户注册、团队引导、频道创建、40 条消息、1MiB 和 5MiB 附件上传、搜索以及 Pod 重建，会话、消息和附件均保留。应用空闲时约使用 `317-337Mi` 内存和 `4m` CPU，在验证负载下 CPU 达到 `71m`，始终低于 `512Mi` 上限且零重启。S3 实例报告 `FileSettings.DriverName=amazons3`，附件写入私有桶，匿名访问对象返回 HTTP `403`，Pod 重建后附件仍可下载。

## 为什么在 Sealos 上部署 Mattermost？

- **一键部署完整栈**：用一个模板创建应用、PostgreSQL、五个卷、Service、Ingress 和桌面入口。
- **托管 HTTPS**：无需维护证书流程即可将 Mattermost 发布到公网 TLS 域名。
- **协作数据持久化**：消息、用户、团队、配置、日志和插件在 Pod 重建后继续保留。
- **附件存储灵活**：使用本地数据卷进行紧凑部署，或启用私有 Sealos 对象存储桶。
- **运维可见性**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、数据库健康、卷和资源卡。
- **Kubernetes 基础能力**：以声明式资源、健康探针和命名空间级访问控制运行 Mattermost。
- **按需扩容**：从实测资源规格起步，随着工作区增长提高 CPU、内存或存储。

## 部署指南

1. 打开 [Mattermost 模板](https://sealos.io/products/app-store/mattermost)，点击 **Deploy Now**。
2. 保留生成的应用名称和域名。通过 `enable_s3_storage` 选择附件使用本地卷还是私有 Sealos 桶。
3. 提交部署。首次部署通常需要 2-3 分钟；首次镜像拉取和 PostgreSQL 初始化可能多花几分钟。
4. 等待 StatefulSet、PostgreSQL 集群和初始化 Job 就绪，然后打开公网 HTTPS 地址。
5. 在落地页选择 **View in Browser**。
6. 选择 **Create your account**，输入邮箱、用户名和密码，接受条款并提交。第一个账号会成为系统管理员。
7. 输入组织名称，跳过或选择集成，然后点击 **Finish setup**。
8. 打开 **Town Square** 或创建频道，发送消息、上传文件并执行搜索，确认工作区可用。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>`。新实例会打开 Mattermost 落地页；选择 **View in Browser** 进入注册或登录页面。实例上创建的第一个账号获得 `system_admin` 角色。模板不提供默认邮箱或密码。

注册后完成引导流程：组织名称、可选工具集成和邀请步骤。第一个团队会根据组织名称自动创建。从产品菜单或欢迎清单打开 **System Console**，管理用户、团队、认证、文件存储和服务器设置。

开放注册保持启用，后续用户可以从公网地址创建账号并加入开放团队。实例需要私有化时，在 **System Console > Authentication > Signup** 中关闭开放注册或改为仅邀请。

模板未配置 SMTP，因此邮件邀请和邮件密码重置不可用。系统管理员可以使用个人访问令牌通过 Mattermost API 重置密码：

```bash
curl -X PUT "https://<app_host>.<Sealos 域名>/api/v4/users/<user_id>/password" \
  -H "Authorization: Bearer <personal_access_token>" \
  -H "Content-Type: application/json" \
  -d '{"new_password":"<new_password>"}'
```

以系统管理员身份登录后，在 **Profile > Security > Personal Access Tokens** 创建个人访问令牌。该重置接口已在线上模板验证：管理员修改了另一个用户的密码，该用户随后使用新密码成功登录。

## 使用 Mattermost

**Town Square** 是每个团队成员默认加入的频道。使用 **Add Channels** 创建公开或私有频道，打开消息线程进行回复可以保持主频道整洁。私信从 **Invite Members** 或 **Direct Messages** 区域开始。

消息编辑器支持附件、表情、提及和格式化文本。上传文件遵循配置的存储驱动：本地模式写入 `/mattermost/data`，S3 模式写入私有桶。搜索覆盖频道历史，并支持 `from:`、`in:`、`before:` 等修饰符。

Mattermost 自带预打包插件。产品菜单中可能出现 **Boards** 和 **Playbooks**；Playbooks 需要 Professional 或 Enterprise 许可证，Team Edition 会在日志中记录许可证警告。AI 插件可能记录图标格式警告和缺少 `ffmpeg` 的提示；聊天、频道、文件和搜索仍可正常使用。

## 扩缩容

本模板运行一个 Mattermost 副本，因为应用卷为 ReadWriteOnce，且内置插件目录位于 Pod 本地。团队规模增长时，通过 StatefulSet 资源设置提高 CPU 和内存；附件或日志占用空间增加时，扩大数据卷。

Mattermost 水平扩容需要共享数据库、共享文件存储（例如 S3）、共享插件存储和负载均衡的 WebSocket 配置。S3 分支消除了附件对本地数据卷的依赖，但模板仍固定一个副本。多副本部署属于独立的架构变更，提高 `replicas` 前需要验证会话亲和性、WebSocket 路由、插件分发和数据库连接上限。

## 故障排查

### Pod 因 `ephemeral-storage` 被驱逐

Mattermost 在解包插件和处理上传时会写入临时文件。临时存储请求较小的 Pod 即使持久卷仍有空间也可能被驱逐。模板请求 `1Gi`、限制 `2Gi` 临时存储；预计出现大文件上传或大量插件时，保持或提高这些值。

### Pod 停留在 `Init:0/1`

`wait-for-postgres` 初始化容器会等待 KubeBlocks PostgreSQL 集群和 `mattermost` 数据库。检查集群和初始化 Job：

```bash
kubectl get cluster <app_name>-pg -n <namespace>
kubectl get job <app_name>-pg-init -n <namespace>
kubectl logs <app_name>-0 -c wait-for-postgres -n <namespace>
```

首次部署可能需要几分钟拉取镜像和初始化 PostgreSQL。Job 失败时查看其日志，并确认连接 Secret 已创建。

### 第一个账号不是系统管理员

空数据库上创建的第一个账号会成为 `system_admin`。如果实例上已存在更早的账号，后续注册用户会获得普通用户角色。使用原始管理员登录，在 **System Console > User Management** 中分配所需角色；原始管理员不可用时，用空数据库重建实例。

### S3 模式下附件上传失败

确认 `ObjectStorageBucket` 已就绪，应用 Pod 已通过环境变量挂载 `object-storage-key` 和桶专属 Secret。S3 分支应在 **System Console > Environment > File Storage** 中显示 `MM_FILESETTINGS_DRIVERNAME=amazons3` 和生成的桶名。匿名直接访问对象应返回 HTTP `403`；访问文件应使用 Mattermost 文件接口或签名 URL。

### 邮件邀请和密码重置邮件未送达

模板关闭邮件通知且未包含 SMTP 设置。按照官方配置参考为 Mattermost 容器添加 SMTP 主机、端口、用户名、密码和发件地址，然后启用邮件通知。没有 SMTP 时，使用邀请链接邀请用户，并通过管理员 API 重置密码。

### 日志出现插件警告

Playbooks 需要 Professional 或 Enterprise 许可证，内置 AI 插件可能记录图标格式警告或缺少 `ffmpeg` 的提示。这些消息不会停止服务器。确认 `/api/v4/system/ping` 返回 HTTP `200`，并验证频道、消息、上传和搜索正常后，再将插件警告视为部署故障。

### 获取帮助

- [Mattermost 文档](https://docs.mattermost.com/) - 安装、配置和管理指南
- [Mattermost GitHub Issues](https://github.com/mattermost/mattermost/issues) - 缺陷报告和版本相关问题
- [Mattermost 社区论坛](https://forum.mattermost.com/) - 社区故障排查和部署经验

## 许可证

Mattermost Team Edition 采用 GNU Affero General Public License v3.0 发布。企业功能及部分预打包插件需要商业 Mattermost 许可证。完整条款见 [Mattermost 许可证](https://github.com/mattermost/mattermost/blob/master/LICENSE.txt)。
