# 在 Sealos 上部署和托管 ZenNotes

ZenNotes 是自托管的键盘优先 Markdown 笔记应用，提供 Vim 操作、任务、标签、图表、全文搜索、每日笔记、CSV 数据库和 MCP 集成。本模板在 Sealos Cloud 上以单个 StatefulSet 部署 ZenNotes 2.97.0，提供持久化 vault 卷、独立配置卷和 HTTPS 访问入口。

![ZenNotes 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/zennotes/website-screenshot.webp)

## 关于托管 ZenNotes

ZenNotes 把每条笔记保存为 vault 目录中的普通 Markdown 文件。浏览器客户端连接 Go 服务器，由服务器读写 vault、保存服务配置和会话状态，并通过 HTTPS 提供 Web 应用。

本模板在端口 `7878` 上运行 `adibhanna/zennotes:2.97.0` 镜像，包含一个 StatefulSet、两个 1Gi 卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。Vault 挂载到 `/workspace`，`/data/server.json` 和持久化会话保存在数据卷。`auth_token` 输入用于保护工作区。

部署设置 `ZENNOTES_BEHIND_TLS=1`，会话 Cookie 带有 `Secure` 标记，服务器同时输出 HSTS。`ZENNOTES_PERSIST_SESSIONS=1` 让已登录会话在 Pod 替换后继续有效。`/api/healthz`、`/api/version` 和 `/api/session` 是公开端点，vault、笔记和写入端点需要已认证会话。

## 常见使用场景

- **个人知识库**：把笔记、每日记录、任务和参考资料集中到一个可搜索的 Markdown vault。
- **Vim 风格写作**：使用 Vim 操作、Leader 键流程、命令面板和分栏预览快速记录。
- **纯文件管理**：直接从持久化工作区卷读取、备份和版本化笔记。
- **技术文档**：在 Markdown 中渲染 Mermaid、TikZ、JSXGraph、KaTeX 数学公式、Callout、脚注和 Wiki 链接。
- **任务与每日笔记流程**：在侧边栏查看开放任务、快速记录，并打开每日或每周笔记。
- **远程访问**：通过公网 HTTPS 入口，从笔记本、平板和其他浏览器访问同一个 vault。

## ZenNotes 托管依赖

模板包含一个 ZenNotes StatefulSet、两个 1Gi 持久卷、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。Vault、服务配置和笔记在部署后创建。

### 部署依赖

- [ZenNotes 官网](https://zennotes.org) - 产品介绍和下载入口
- [ZenNotes GitHub 仓库](https://github.com/ZenNotes/zennotes) - 源代码、问题跟踪和版本历史
- [Docker 自托管指南](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/self-host-with-docker.md) - Vault 挂载、认证和权限说明
- [安全自托管指南](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/secure-self-hosting.md) - TLS、可信代理、浏览根目录和令牌处理
- [ZenNotes 服务器仓库](https://github.com/ZenNotes/znserver) - Go 服务器源码和 API 行为
- [ZenNotes 容器镜像](https://hub.docker.com/r/adibhanna/zennotes) - 已发布镜像和标签
- [ZenNotes 版本发布](https://github.com/ZenNotes/zennotes/releases) - 桌面端和服务器版本历史

## 实现细节

**架构组件：**

- **ZenNotes StatefulSet**：一个副本，运行 `adibhanna/zennotes:2.97.0`，容器端口为 `7878`。
- **Vault 卷**：1Gi ReadWriteOnce 卷挂载到 `/workspace`，以普通文件保存笔记、文件夹、资源和 CSV 数据库。
- **数据卷**：1Gi ReadWriteOnce 卷挂载到 `/data`，保存 `server.json`、持久化浏览器会话和服务端配置。
- **ZenNotes Go 服务器**：提供浏览器应用、带认证的 vault API、笔记读取和写入端点。
- **Service**：ClusterIP 端口 `80` 转发到 ZenNotes HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 ZenNotes 工作区。

**配置：**

- **镜像**：`adibhanna/zennotes:2.97.0`
- **Web 端口**：`7878`
- **Service 端口**：`80`
- **绑定地址**：通过 `ZENNOTES_BIND` 设置为 `0.0.0.0:7878`
- **认证**：必填输入 `auth_token`，默认生成 32 字符，并通过 `ZENNOTES_AUTH_TOKEN` 传入
- **配置路径**：`/data/server.json`
- **默认 Vault**：通过 `ZENNOTES_DEFAULT_VAULT_PATH` 设置为 `/workspace`
- **浏览根目录**：通过 `ZENNOTES_BROWSE_ROOTS` 限制为 `/workspace`
- **允许来源**：通过 `ZENNOTES_ALLOWED_ORIGINS` 设置为 `https://<app_host>.<cloud_domain>`
- **会话持久化**：通过 `ZENNOTES_PERSIST_SESSIONS=1` 开启
- **TLS 处理**：通过 `ZENNOTES_BEHIND_TLS=1` 开启，Cookie 标记为 `Secure` 并输出 HSTS
- **时区**：`Asia/Shanghai`
- **运行用户**：UID 和 GID 为 `65532`，配置 `allowPrivilegeEscalation: false`、丢弃全部 Linux 能力，并使用 `RuntimeDefault` seccomp 配置
- **健康检查**：HTTP 端口上的 TCP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ZenNotes | 50m | 500m | 25Mi | 256Mi | 2Gi（vault 和数据卷） |

该配置通过令牌登录、Vault 选择、Markdown 笔记创建、笔记读回、Pod 替换后会话与笔记保持、重启次数为零。空闲资源稳定在约 `1m` CPU 和 `4Mi` 内存。Go 服务器根据 256Mi 容器上限设置软内存限制；面对超大 vault、密集全文索引或大量并发标签页时，可以提高内存上限。

## 为什么在 Sealos 上部署 ZenNotes？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 ZenNotes 可以获得：

- **一键部署**：直接启动完整的笔记服务器，StatefulSet、Service、Ingress、数据卷和 App 入口已配置完成。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，覆盖整个工作区。
- **持久化 Vault 存储**：把 Markdown 笔记和配置保存在专用持久卷中，Pod 替换后继续可用。
- **托管访问令牌**：通过部署输入生成工作区令牌，并在 StatefulSet 环境中轮换。
- **浏览器工作区**：从任意带现代浏览器的设备访问同一个 vault。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志、存储和资源用量。
- **简洁更新流程**：通过更新的镜像标签重建，vault 和数据卷保持不变。

## 部署指南

1. 打开 [ZenNotes 模板](https://sealos.io/products/app-store/zennotes) 并点击 **Deploy Now**。
2. 保留自动生成的 `auth_token`，或替换为强值并记录首次登录凭据。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，在服务器认证对话框中输入访问令牌。
5. 选择 `/workspace` vault，或确认默认选择，然后创建或打开笔记。
6. 在 ZenNotes 设置中配置每日笔记、任务、主题和可选 MCP 访问。

## 登录与访问

ZenNotes Web 客户端首次需要输入服务器认证令牌。服务器验证令牌后创建带 `HttpOnly` 和 `Secure` 标记的会话 Cookie，后续请求使用该 Cookie。`ZENNOTES_PERSIST_SESSIONS=1` 把会话保存在 `/data` 卷，因此 Pod 替换后浏览器保持登录状态。

该令牌允许读写 vault 和服务器配置。请把它视为管理员凭据，并把 Sealos 命名空间访问权限限制给可信运维人员。更换令牌或重建实例后需要重新登录。

公开端点包括 `/api/healthz`、`/api/version` 和 `/api/session`。需要认证的端点包括 `/api/vault`、`/api/notes`、`/api/notes/read` 和 `/api/notes/write`。浏览器客户端通过同一个 HTTPS 主机使用 API 和 WebSocket 传输。

## 扩缩容

ZenNotes 使用一个 StatefulSet，自托管模型面向单一所有者，服务器状态位于一个 RWO 数据卷，vault 目录由单个写入方维护。多个浏览器和设备可以共享同一个实例。

索引大型 vault、渲染大量图表或保持多个标签页同时打开时，可以在 StatefulSet 资源卡中提高 CPU 或内存。Vault 卷和数据卷初始容量均为 1Gi。存储类支持在线扩容时，可以通过 Sealos 存储界面扩展，并在调整容量前完成备份。

更大规模或多用户场景可以为每个用户运行独立 ZenNotes 实例，配置独立 vault，并让每个实例使用自己的 HTTPS 域名。

## 故障排查

### 登录对话框提示令牌无效

请确认输入值与 StatefulSet 环境中的 `ZENNOTES_AUTH_TOKEN` 一致。轮换令牌后，刷新页面并输入新值。部署输入值代表当前令牌。

### 应用提示来源或 CORS 错误

`ZENNOTES_ALLOWED_ORIGINS` 必须与公网 HTTPS 来源完全一致，包括协议和主机名。模板根据 `defaults.app_host` 和 `SEALOS_CLOUD_DOMAIN` 生成该值。使用自定义域名时，需要同时更新该值和 Ingress 主机。

### Vault 提示权限错误

ZenNotes 以 UID 和 GID `65532` 运行，并以严格权限写入笔记。模板为两个卷配置 `fsGroup: 65532` 和 `OnRootMismatch`，由 Kubernetes 调整持久卷所有权。请确认两个 PVC 均为 Bound，且 Pod 使用提供的安全上下文启动。

### 重启后浏览器会话失效

请确认 `/data` 已挂载且可写，并确认 `ZENNOTES_PERSIST_SESSIONS` 保持为 `1`。更换令牌、使用新卷重建实例或清除浏览器 Cookie 后，需要重新登录。

### 重启后公网地址返回 502

Pod 替换后，Ingress 需要几秒观察新的就绪端点。请确认 Pod 达到 `1/1 Ready`，两个 PVC 保持 Bound，且启动探针完成。服务器随后继续使用已有的 vault 和配置。

### 获取帮助

- [Docker 自托管指南](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/self-host-with-docker.md)
- [安全自托管指南](https://github.com/ZenNotes/zennotes/blob/main/docs/how-to/secure-self-hosting.md)
- [ZenNotes GitHub 问题](https://github.com/ZenNotes/zennotes/issues)

## 许可证

ZenNotes 使用 MIT License。源代码仓库包含完整许可证文本和版权声明。
