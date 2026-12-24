# 在 Sealos 上部署和托管 Espial

Espial 是自托管书签服务器，支持多用户账户、标签、全文搜索、笔记、浏览器和 Pinboard 导入，以及 JSON API。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 Espial 0.0.42，提供 SQLite 数据卷、幂等管理员初始化和 HTTPS 访问入口。

![Espial 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/espial/website-screenshot.webp)

## 关于托管 Espial

Espial 把书签、用户、标签、笔记和搜索索引保存在 `/app/data` 下的单个 SQLite 数据库。Web 应用提供书签列表、标签视图、私有和公开筛选、全文搜索、Bookmarklet、账户设置以及导入导出页面。

本模板在端口 `3000` 上运行 `jonschoning/espial:0.0.42`，包含一个 StatefulSet、一个 1Gi 数据卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。初始化容器运行官方 `migration` 二进制，建库或迁移数据库，并在账户缺失时创建初始管理员。

管理员用户名和密码来自 `admin_username` 与 `admin_password` 部署输入，密码默认生成 16 字符。初始化步骤仅在账户缺失时创建；之后在 Espial 内修改的密码保留在数据库中，忘记密码时可以通过文档中的 CLI 命令重置。

## 常见使用场景

- **个人书签库**：在一个私有服务器上收集、标记、搜索和注释链接。
- **研究资料集**：为持续进行的项目保存阅读列表、私有笔记和主题标签。
- **团队书签中心**：在一个实例上托管多个账户，为每个人提供独立书签集合。
- **浏览器迁移**：通过设置页面或 CLI 导入 Pinboard、Firefox 和 Netscape 书签文件。
- **自动化收藏**：创建 API Key，从脚本、快捷指令或其他应用提交 URL。
- **公开与私有列表**：把书签标记为私有或公开，与他人分享精选页面。

## Espial 托管依赖

模板包含一个 Espial StatefulSet、一个 1Gi 持久卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。用户、书签、标签和笔记在部署后创建。

### 部署依赖

- [Espial GitHub 仓库](https://github.com/jonschoning/espial) - 源代码、CLI 参考、API 文档和版本历史
- [Espial Docker 部署](https://github.com/jonschoning/espial-docker) - 官方 Compose 部署和数据卷说明
- [Espial API 文档](https://github.com/jonschoning/espial#api) - `/api/add` 与 `/api/addBulk` 请求格式和 API Key 认证
- [Espial 容器镜像](https://hub.docker.com/r/jonschoning/espial) - 已发布服务器镜像和标签
- [Espial 版本发布](https://github.com/jonschoning/espial/releases) - 版本历史和发布资产
- [Espial 演示站](https://espdemo.ae8.org/u:demo) - 使用 `demo` 账户的公开演示

## 实现细节

**架构组件：**

- **Espial StatefulSet**：一个副本，运行 `jonschoning/espial:0.0.42`，容器端口为 `3000`。
- **管理员初始化容器**：运行官方 `migration` 二进制，应用数据库迁移，检查配置账户，并在账户缺失时创建。
- **SQLite 数据卷**：1Gi ReadWriteOnce 卷挂载到 `/app/data`，保存 `espial.sqlite3`、用户、书签、标签、笔记和 API Key 哈希。
- **Espial Web 服务器**：提供书签界面、账户设置、导入导出和 JSON API。
- **Service**：ClusterIP 端口 `80` 转发到 Espial HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 Espial 书签列表。

**配置：**

- **镜像**：`jonschoning/espial:0.0.42`
- **Web 端口**：`3000`
- **Service 端口**：`80`
- **数据库**：通过 `SQLITE_DATABASE` 设置为 `/app/data/espial.sqlite3`
- **管理员输入**：`admin_username` 默认为 `admin`；`admin_password` 默认生成 16 字符
- **初始化行为**：每次启动执行 `migration createdb` 应用数据库迁移；仅在账户缺失时执行 `migration createuser`
- **客户端地址来源**：`IP_FROM_HEADER=true`，使用 Sealos Ingress 设置的转发头
- **会话密钥**：`CLIENT_SESSION_KEY` 在每次部署时生成，用于加密浏览器会话 Cookie
- **归档后端**：`ARCHIVE_BACKEND=disabled`
- **日志**：`SHOULD_LOG_ALL=false`
- **时区**：`Asia/Shanghai`
- **运行用户**：UID 和 GID 为 `65532`，配置 `allowPrivilegeEscalation: false`、丢弃全部 Linux 能力，并使用 `RuntimeDefault` seccomp 配置
- **健康检查**：针对 `/` 的 HTTP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Espial | 100m | 1 | 102Mi | 1024Mi | 1Gi 数据卷 |
| 管理员初始化容器 | 50m | 500m | 25Mi | 256Mi | 共享数据卷 |

该配置通过管理员登录、API Key 创建、`POST /api/add` 返回 HTTP 201、书签在 Web 列表呈现，以及两次 Pod 替换后迁移结果和书签保持。两次初始化均完成，主容器重启次数为零。运行时资源稳定在约 `26m` CPU 和 `27-51Mi` 内存，远低于 1024Mi 上限。

## 为什么在 Sealos 上部署 Espial？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 Espial 可以获得：

- **一键部署**：直接启动完整的书签服务器，StatefulSet、Service、Ingress、数据卷和 App 入口已配置完成。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖书签界面与 API。
- **持久化 SQLite 存储**：把用户、书签、标签和笔记保存在持久卷中，Pod 替换后继续可用。
- **托管管理员初始化**：通过部署输入创建首个账户，同时保留后续在应用内修改的密码。
- **API 访问**：生成 API Key，通过 `/api/add` 和 `/api/addBulk` 从脚本保存书签。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **简洁更新流程**：通过更新的镜像标签重建，SQLite 数据卷保持不变。

## 部署指南

1. 打开 [Espial 模板](https://sealos.io/products/app-store/espial) 并点击 **Deploy Now**。
2. 保留自动生成的 `admin_password`，或替换为强值，并确认 `admin_username`。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，使用配置的管理员凭据登录。
5. 使用 **add url** 保存书签，然后添加标签、笔记以及私有或公开设置。
6. 打开 **settings** 创建 API Key、导入浏览器书签或修改账户密码。

## 登录与访问

Espial 在 `/auth/login` 提供用户名和密码表单。登录成功后创建加密会话 Cookie，书签列表位于 `/u:<username>`。会话密钥在 Deployment 生命周期内保持固定，因此 Pod 替换后浏览器会话继续有效。

管理员输入用于初始化首个账户。其他账户可以通过终端和官方 CLI 创建：

```bash
kubectl -n <namespace> exec <pod> -- /app/migration createuser \
  --userName alice --userPassword '<strong-password>'
```

该命令同时具备 upsert 行为，可以重置已有账户密码。API Key 可以从 **settings** 创建，或运行 `migration createapikey --userName <name>`。调用 `POST /api/add` 或 `POST /api/addBulk` 时使用 `Authorization: ApiKey <key>`。

管理员账户可以通过 Web 界面和数据卷管理所有用户的书签。请把命名空间访问权限限制给可信运维人员，并以同等标准保护数据卷快照。

## 扩缩容

Espial 使用一个 StatefulSet，SQLite 需要单个写入方，数据库位于一个 ReadWriteOnce 卷。该实例可以从单个副本支持多个用户账户和较大的书签集合。

全文搜索、导入或并发用户使进程超过当前配置时，可以在 StatefulSet 资源卡中提高 CPU 或内存。数据卷初始容量为 1Gi。存储类支持在线扩容时，可以通过 Sealos 存储界面扩展，并在调整容量前备份 `espial.sqlite3`。

备份时可以在卷快照期间暂停写入，或使用 CLI 导出命令生成可移植书签文件。恢复时在 Pod 停止期间替换 SQLite 文件，然后启动 StatefulSet 并确认初始化容器完成。

## 故障排查

### 初始化容器提示 `no such table: user`

Espial 需要先完成建表，再创建账户。模板先执行 `migration createdb`，然后检查账户。旧版本模板只执行 `createuser` 时，请使用当前模板 revision 重建 Pod。

### 重新部署后配置的密码失效

初始化容器仅在账户缺失时创建，之后修改的密码保留在 SQLite。需要重置已有账户时，使用 CLI 的 `createuser` 命令；也可以删除账户并重启 Pod，让部署输入重新创建账户。

### 书签没有归档副本

模板设置 `ARCHIVE_BACKEND=disabled`。需要归档时，按照上游文档配置 ArchiveBox 或 Wayback Machine 后端、服务地址和凭据，然后重启 Pod。

### 重新部署后所有浏览器退出登录

`CLIENT_SESSION_KEY` 用于加密会话 Cookie，并在每次部署时生成。新值会让已有会话失效，重新登录即可；用户、书签和 API Key 保留在 SQLite 数据库中。

### 重启后公网地址返回 502

初始化容器会在主容器启动前应用数据库迁移。请等待 Pod 达到 `1/1 Ready`，确认 PVC 保持 Bound；初始化时间较长时查看初始化容器日志。

### 大书签库搜索变慢

SQLite 搜索性能取决于 CPU 和存储延迟。可以提高 CPU 上限、把数据卷放在更快的存储上，并在集合规模很大时归档或导出较早的书签。

### 获取帮助

- [Espial Docker 部署](https://github.com/jonschoning/espial-docker)
- [Espial API 文档](https://github.com/jonschoning/espial#api)
- [Espial GitHub 问题](https://github.com/jonschoning/espial/issues)

## 许可证

Espial 使用 GNU Affero General Public License v3.0。源代码仓库包含完整许可证文本。将修改版作为网络服务运行时，需要履行 AGPL 对修改版源代码提供的义务。
