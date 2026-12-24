# 在 Sealos 上部署和托管 Papra

Papra 是一款自托管文档归档系统，用于整理扫描件、发票、合同、手册和其他资料。它为私人文档库提供组织、标签、自定义属性、全文搜索、分享链接、API 密钥和管理后台。本 Sealos 模板运行 Papra 26.7.1，自动生成认证密钥并挂载 1Gi 持久卷。

![Papra 文档管理界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/papra/website-screenshot.webp)

## 关于 Papra 托管

Papra 以一个 StatefulSet 和单个 Node.js 容器运行。同一个进程在 `1221` 端口提供 Web 客户端、API 和定时维护任务。文档与元数据都保存在 `/app/app-data`：SQLite 存储用户、组织、标签、属性和文档记录，原始文件与缩略图保存在文档目录。

模板生成 96 字符的 `AUTH_SECRET`，并把 `APP_BASE_URL` 设置为公网 HTTPS 地址。首个注册账号获得管理员角色并创建第一个组织。模板保留开放注册，方便团队成员自行加入；完成初始设置后，可在管理后台管理用户和组织。

实测配置为 requests `200m` CPU、`25Mi` 内存，limits `2` CPU、`256Mi` 内存。`500m` 和 `1` CPU 限制下的 Node.js 冷启动都出现持续 CFS 限流；`2` CPU 将限流周期降到约 3%。注册、创建组织、上传文档、搜索、退出后重新登录和 Pod 重启均通过验证，运行内存约 `120Mi`，容器重启次数为零。

## 常见使用场景

- **个人文档库**：把税务资料、保险文件、说明书和收据放进一个可搜索的资料库。
- **小团队档案室**：按组织分隔个人与共享文档，并为成员分配访问权限。
- **发票管理**：上传 PDF 和扫描件，按供应商、年份打标签并填写自定义属性。
- **参考资料库**：保存研究论文和产品文档，使用全文搜索快速定位内容。
- **长期文件保存**：把原始文件保存在独立持久卷，Pod 重启和模板更新后仍可访问。

## Papra 托管依赖

- 一个至少具备 `256Mi` 内存和 `1Gi` 持久存储的 Sealos 工作空间。
- 用于访问 Papra Web 界面的现代浏览器。
- 首个管理员账号使用的电子邮箱和密码。
- 启用 SMTP、AI 内容提取或 Webhook 时，集群需要相应出口网络。
- 默认部署无需外部数据库、Redis 或对象存储。

### 部署依赖

- [Papra 官网](https://papra.app) - 项目主页和托管服务
- [Papra GitHub 仓库](https://github.com/papra-hq/papra) - 源码、版本发布和问题跟踪
- [Papra Docker 指南](https://docs.papra.app/self-hosting/using-docker) - 官方 rootless 镜像与存储说明
- [Papra Docker Compose 指南](https://docs.papra.app/self-hosting/using-docker-compose) - 完整配置参考
- [Papra 配置参考](https://docs.papra.app/self-hosting/configuration) - 认证、存储、SMTP 和功能开关
- [Papra 故障排查](https://docs.papra.app/resources/troubleshooting) - 存储权限与应用来源错误
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **Papra StatefulSet**：单副本，运行 Node.js Web 服务、API、后台任务 worker 和编译后的前端，监听 `1221` 端口。
- **应用持久卷**：1Gi 卷挂载到 `/app/app-data`，保存 SQLite 数据库、原始上传文件、缩略图和可选配置文件。
- **Service**：ClusterIP 的 `80` 端口转发到 Papra HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 300 秒。
- **App 入口**：打开登录页；全新安装会引导注册账号并创建第一个组织。
- **健康检查**：`GET /api/ping` 确认 HTTP 服务可以接收请求，每次探测都执行数据库查询会带来额外负担。

**配置：**

- **镜像**：`ghcr.io/papra-hq/papra:26.7.1-rootless`
- **HTTP 端口**：`1221`
- **持久化根目录**：`/app/app-data`
- **数据库**：`/app/app-data/db/db.sqlite`
- **文档存储**：`/app/app-data/documents`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **认证密钥**：自动生成 96 字符 `AUTH_SECRET`，用于会话签名
- **注册策略**：默认开放，首个用户成为管理员
- **邮件发送**：添加 SMTP 变量前，镜像使用 dry-run 驱动
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Papra | 200m | 2 | 25Mi | 256Mi | 1Gi |

以上为实测配置。Pod 达到 Ready 且重启次数为零；注册账号、创建组织、上传文档、搜索、退出后重新登录以及 Pod 重启均正常。`2` CPU 限制将冷启动限流周期降到 3%。运行内存稳定在 `120Mi` 左右，覆盖 SQLite 连接、文档索引和 Web 客户端。

## 为什么在 Sealos 上部署 Papra？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 Papra 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **私有文档存储**：SQLite 数据库和每个上传文件都保存在独立持久卷。
- **自动 HTTPS**：为上传、搜索和分享链接分配托管公网域名和 TLS 证书。
- **资源可控**：随着文档库增长，在资源卡片中调整 CPU 和内存。
- **数据持久**：Pod 重启和模板更新后文档库仍然保留。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件和资源使用情况。

## 部署指南

1. 打开 [Papra 模板](https://sealos.io/products/app-store/papra)，点击 **Deploy Now**。
2. 确认自动生成的应用名称并开始部署。
3. 等待 2-3 分钟，直到 Pod 就绪且 HTTPS 证书签发完成。
4. 打开 App 卡片并选择 **注册**。
5. 填写电子邮箱、显示名称和密码；首个账号成为管理员。
6. 命名第一个组织，然后从组织首页上传文档。

### 首次登录

Papra 没有独立安装向导，也没有预置密码。首个注册成功的账号获得管理员角色。请谨慎选择电子邮箱和密码，后续访问 `/login` 时使用同一组凭据。用户菜单提供账户设置、API 密钥、邀请、语言和主题入口。

管理页面 `/admin` 列出用户和组织。团队成员需要自行注册时保持注册开启；若实例只接受受邀用户，可在 Pod 环境变量中设置 `AUTH_IS_REGISTRATION_ENABLED=false` 并重启 Pod。

## 使用 Papra

组织首页显示文档总数、存储占用和最近导入文件。**上传文档**支持单个或多个文件，也可以直接拖放。每份文档可以设置名称、签发日期、备注、标签和自定义属性。**文档**视图支持筛选和跨正文的全文搜索。

分享链接可以单独发布选中文档，不会暴露组织中的其他文件。API 密钥允许脚本通过 Papra API 上传或读取文档。内置标签规则可以根据文件名或文档内容自动打标签。SMTP 和外部内容提取服务均为可选功能；默认部署在本地保存文件并建立搜索索引。

## 扩缩容

Papra 使用单个可写 SQLite 数据库和本地文档目录，因此模板固定运行一个副本。集中上传时提高 CPU 限制，索引超大型 PDF 时提高内存限制。文档库增长后扩容持久卷，调整存储前先创建卷快照。

横向扩容需要把 SQLite 替换为共享数据库驱动，并将原始文件迁移到共享对象存储。单写入、读请求较多的场景可以在静态资源前增加缓存，同时把所有上传请求发送到唯一的活动 Pod。Ingress 请求体上限为 32Mi，适合常见扫描文档；更大文件需要同步提高 Ingress 与上游代理限制。

## 故障排查

### 登录提示应用来源无效

Papra 会校验浏览器的 `Origin` 请求头。确认 `APP_BASE_URL` 与公网 HTTPS 地址完全一致，包括协议和主机名，然后重启 Pod。使用自定义域名时先更新这个变量。需要允许多个来源时，可通过 `TRUSTED_ORIGINS` 添加完整地址。

### Pod 日志出现 `app-data` 权限错误

rootless 镜像以非 root 用户运行，模板使用 UID `1000` 和 `fsGroup: 1000` 启动容器。卷所有权不兼容时，数据库目录无法创建。重新创建 StatefulSet，让卷声明模板应用预期属组，或在下次启动前修正目录所有权。

### 注册入口对陌生访客开放

首个账号会成为管理员，注册默认保持开启。部署完成后立即完成初始注册，在 `/admin` 检查用户，并设置 `AUTH_IS_REGISTRATION_ENABLED=false` 将后续账号限制为邀请加入。

### 密码重置没有发送邮件

官方镜像默认启用 dry-run 邮件驱动。需要密码重置邮件时，先在 Pod 中加入 `SMTP_*` 变量和可用的邮件中继。启用 SMTP 前，管理员可以在用户管理页面重置密码。

### 搜索找不到文档正文

Papra 会在本地索引支持的文本和 PDF 内容。确认文件已经上传完成，并检查文档详情页是否显示提取文本。加密文件、没有 OCR 的纯图片扫描件和压缩包需要外部内容提取服务，或者手动补充元数据。

### 上传返回 HTTP 413

Sealos Ingress 接受最大 32Mi 的请求体。在模板中调高 `nginx.ingress.kubernetes.io/proxy-body-size` 并重新部署，同时确认应用和上游代理使用一致的限制。超大文件上传还需要足够的内存余量。

### Pod 因 `OOMKilled` 重启

实测 `256Mi` 限制覆盖启动、注册、文档上传和搜索，运行内存约 `120Mi`。大体积 PDF、大量并发上传或可选 AI 提取会提高内存占用。请在资源卡片中提升到下一档内存，并在索引任务较多时保留 `2` CPU 限制。

### 获取帮助

- [Papra 文档](https://docs.papra.app)
- [Papra GitHub Issues](https://github.com/papra-hq/papra/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Papra 采用 [AGPL-3.0 许可证](https://github.com/papra-hq/papra/blob/main/LICENSE)。本模板是独立部署定义，与 Papra 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
