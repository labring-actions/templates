# 在 Sealos 上部署和托管 Tome

Tome 是自托管电子书库服务器，提供阅读统计、KOReader 同步、OPDS 访问，以及支持 EPUB、PDF、CBZ 和 CBR 的浏览器阅读器。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 Tome 3.4.0，提供三块持久卷和 HTTPS 访问入口。

![Tome 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tome/website-screenshot.webp)

## 关于托管 Tome

Tome 把 SQLite 数据库、封面缓存和生成的签名密钥保存在 `/data`，电子书库位于 `/books`，`/bindery` 用作新文件收件箱。FastAPI 服务把 React Web 界面、阅读器、元数据工具、OPDS 源和阅读会话 API 集中在一个进程中。

本模板在端口 `8080` 上运行官方 `ghcr.io/bndct-devops/tome:3.4.0` 镜像，使用 UID 和 GID `1000`。模板创建一个 StatefulSet、三块 1Gi ReadWriteOnce 卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。首次访问会进入设置向导并创建管理员账号。

公网地址通过 `TOME_PUBLIC_URL` 注入，KOReader 配对和生成的链接都会使用 Sealos HTTPS 域名。Tome 首次启动时在 `/data` 创建 `secret.key`，Pod 替换后继续复用该密钥，从而保留会话和签名链接。

## 常见使用场景

- **个人电子书库**：把 EPUB、PDF、漫画和日漫文件整理到统一的浏览器书库。
- **KOReader 同步**：记录阅读会话，并在 KOReader 设备与网页阅读器之间同步阅读位置。
- **阅读分析**：跟踪连续阅读天数、阅读时长、目标、日历、系列进度和年度总结。
- **家庭共享书库**：通过书库、角色和用户可见性管理家庭成员。
- **OPDS 与移动访问**：使用兼容的电子阅读器或移动应用浏览和下载书籍。
- **元数据整理**：对比 Hardcover、Google Books 和 OpenLibrary 的元数据，再编辑封面和详情。

## Tome 托管依赖

模板包含 Tome 应用、SQLite 存储、电子书库卷、Bindery 收件箱、Service、Ingress 和 App 入口。该部署使用本地持久化存储，无需 PostgreSQL、Redis 或外部对象存储。

### 部署依赖

- [Tome 官网](https://tome.bndct.sh/) - 产品介绍、截图和安装指南
- [Tome 文档](https://tome.bndct.sh/docs) - 阅读器、书库、同步和管理指南
- [Tome GitHub 仓库](https://github.com/bndct-devops/tome) - 源代码、问题跟踪和版本说明
- [容器镜像包](https://github.com/bndct-devops/tome/pkgs/container/tome) - 已发布镜像标签和平台
- [Tome 版本发布](https://github.com/bndct-devops/tome/releases) - 版本历史和升级说明
- [KOReader](https://koreader.rocks/) - TomeSync 支持的电子阅读器应用

## 实现细节

**架构组件：**

- **Tome StatefulSet**：一个副本，运行 `ghcr.io/bndct-devops/tome:3.4.0`，容器端口为 `8080`。
- **数据卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 SQLite、封面、缩略图和生成的 JWT 签名密钥。
- **书库卷**：1Gi ReadWriteOnce 卷挂载到 `/books`，保存导入的电子书文件。
- **Bindery 卷**：1Gi ReadWriteOnce 卷挂载到 `/bindery`，接收可选自动导入的文件。
- **Service**：ClusterIP 端口 `80` 转发到 Tome HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 `32m` 上传上限、更大的请求头、300 秒代理超时和静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 Tome 书库。

**配置：**

- **镜像**：`ghcr.io/bndct-devops/tome:3.4.0`
- **Web 端口**：`8080`
- **Service 端口**：`80`
- **公网来源**：`TOME_PUBLIC_URL` 使用生成的 Sealos HTTPS 域名
- **运行身份**：UID 和 GID `1000`，并设置 `fsGroupChangePolicy: OnRootMismatch`
- **数据库**：SQLite，路径为 `/data/tome.db`
- **上传上限**：`TOME_MAX_UPLOAD_MB=32`，与 Ingress 请求体上限保持一致
- **签名密钥**：首次启动在 `/data/secret.key` 生成，并在 Pod 替换后保留
- **网络服务**：`TOME_TELEMETRY=false`、`TOME_UPDATE_CHECK=false`
- **健康检查**：对 `/api/health` 执行 HTTP 启动、就绪和存活探针
- **时区**：`Asia/Shanghai`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 临时存储 | 持久存储 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Tome | 50m | 500m | 25Mi | 256Mi | 1Gi / 2Gi | 3 × 1Gi |

线上验证覆盖首次管理员创建、EPUB 上传与元数据获取、标题搜索、书籍详情页和内置阅读器。后续两次 Pod 替换都保留了管理员会话和已上传书籍，主容器重启次数为零。运行内存保持在 `91Mi` 到 `122Mi`；冷启动并重新加载书库时 CPU 采样达到 `258m`，稳定后约为 `28m`。

## 为什么在 Sealos 上部署 Tome？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 Tome 可以获得：

- **一键部署**：把 StatefulSet、三块持久卷、Service、Ingress 和 App 入口作为一套应用启动。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖书库与阅读器。
- **持久化书库存储**：把数据库、封面、书库和 Bindery 收件箱保存在专用持久卷中。
- **浏览器访问**：从笔记本、平板和其他可信设备阅读与管理书库。
- **KOReader 集成**：使用稳定的公网地址完成设备配对和阅读位置同步。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **可控扩展**：通过 StatefulSet 资源卡扩展书库容量，或调整 CPU 和内存。

## 部署指南

1. 打开 [Tome 模板](https://sealos.io/products/app-store/tome) 并点击 **Deploy Now**。
2. 保留自动生成的应用名和域名，确认部署。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，使用用户名、邮箱、密码和密码确认完成首次设置。
5. 进入 **All books**，点击 **Upload**，选择 EPUB、PDF、CBZ 或 CBR 文件。
6. 确认书籍显示封面和元数据，再打开内置阅读器检查内容。

## 登录与访问

Tome 使用首次设置向导，通过 `/setup` 创建的第一个账号获得管理员角色。模板不生成也不保存部署期密码。请使用强密码，并确保管理员邮箱由你控制。

后续访问使用普通登录页或 **Quick Connect** 验证码流程。管理员可以创建其他用户、分配角色，并把可见性限制到指定书库。登录后的公网入口具备完整书库权限，请把 Sealos 命名空间访问权限限制给可信运维人员。

KOReader 访问码在登录后的 Tome 设置页查看。访问码具备书库和阅读会话权限，请按管理员凭据保护。`/api/health` 是公开端点，用于健康检查。

## 扩缩容

Tome 使用一个 StatefulSet，因为 SQLite 和书库目录依赖 ReadWriteOnce 卷。多个浏览器和电子阅读器可以共享同一个副本。不同团队适合使用独立 Tome 实例和独立卷。

扫描大型书库、批量导入文件或同时服务多个读者时，可以在 StatefulSet 资源卡中增加 CPU 或内存。只有在分配额外 CPU 和内存后才把 `TOME_SCAN_WORKERS` 调整到 `1` 以上；每个扫描工作进程可能使用约 60-80Mi。存储类支持在线扩容时，可以通过 Sealos 存储界面扩展三块卷，并在调整容量前完成备份。

第二副本需要共享写入存储和协调的 SQLite 访问，因此本模板采用纵向扩容；独立书库应创建独立实例。

## 故障排查

### 公网地址显示设置向导

Tome 没有管理员账号时会显示 `/setup`。完成一次首次设置即可。如果数据卷变化后又出现设置页，请确认 `/data` 仍挂载原来的 Bound 卷。

### 上传返回 HTTP 413

Ingress 和应用都使用 `32m` 上限。同时提高 `TOME_MAX_UPLOAD_MB` 和 Ingress 的 `proxy-body-size`，然后重启 StatefulSet。单独提高 `TOME_MAX_UPLOAD_MB` 仍会被代理拦截。

### 更新后已上传书籍消失

确认 StatefulSet 仍把 `vn-books` 挂载到 `/books`，并确认对应 PVC 仍为 Bound。删除 Instance 或其卷会移除书库。重建应用前请备份三块卷。

### 扫描或写入文件时出现权限错误

模板以 UID 和 GID `1000` 运行 Tome。保持 `runAsUser`、`runAsGroup` 和 `fsGroup` 值一致，并让存储类为新卷应用组所有权。

### 重启后用户需要重新登录

Tome 使用 `/data/secret.key` 签署会话。该文件缺失时，Tome 会生成新密钥并让现有会话失效。接受新登录前，确认 `/data` 卷已 Bound 且保持持久化。

### 元数据搜索返回配额或网络错误

Tome 会联系 Hardcover、Google Books 和 OpenLibrary 获取元数据。检查集群出网访问，并在上游服务要求账号配额时配置 `TOME_HARDCOVER_TOKEN` 或 `TOME_GOOGLE_BOOKS_KEY`。

### 获取帮助

- [Tome 文档](https://tome.bndct.sh/docs)
- [Tome GitHub 问题](https://github.com/bndct-devops/tome/issues)
- [Tome 讨论区](https://github.com/bndct-devops/tome/discussions)

## 许可证

Tome 使用 GNU Affero General Public License v3.0。源代码仓库包含完整许可证文本和第三方声明。
