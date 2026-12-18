# 在 Sealos 上部署和托管 Hatchdoor

Hatchdoor 是自托管的 Markdown 知识库服务器，为笔记目录提供浏览器工作区，并通过内置 MCP 接口把同一批 Vault 暴露给 AI 智能体。本 Sealos 模板以官方固定版本 `v2.10.3` 镜像运行一个 StatefulSet，预载 Nomic 嵌入模型，为 Vault、缓存、状态和模型提供持久存储，并要求填写 `web_bearer_token` 输入。

![Hatchdoor 官方网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/hatchdoor/website-screenshot.webp)

## 关于托管 Hatchdoor

部署会创建一个单副本的 Hatchdoor StatefulSet、一个 `prepare-model` 初始化容器、一个保存模型预载脚本的 ConfigMap、四个 `1Gi` ReadWriteOnce 卷声明、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。Distroless 应用容器监听 `42824` 端口，提供网页界面和 HTTP API，并把持久 Markdown Vault 保存在 `/data/vault`。官方 Compose 文件是端口、路径、挂载和优雅关闭行为的运行时来源。

`prepare-model` 初始化容器是本模板托管方案的一部分。Hatchdoor 镜像不包含模型权重，而官方 `hf-mirror.com` CDN 返回的 308 重定向与镜像内 Hugging Face 客户端的 Range 请求不兼容。初始化容器从 `hf-mirror.com` 下载固定 revision 的五个 Nomic Embed Text v1.5 文件，逐个校验 SHA-256 摘要，并在应用启动前写入本地模型选择回执。冷卷首次预载约耗时 76 秒至 3 分钟；后续 Pod 复用缓存，模型加载约需 1.6 至 2.3 秒。因此 Pod 首次启动需要对 `hf-mirror.com` 的出站 HTTPS 访问。

2026-12-18 在 Sealos 上的线上验证确认 `/health`、`/ready` 和 `/` 返回 HTTP `200`，未携带 Bearer 令牌访问受保护 API 返回 HTTP `401`，携带正确令牌返回 `200`；同时验证了 Vault 创建、Markdown 笔记创建与读取、关键词搜索、语义搜索以及 Pod 重启后的数据持久化。浏览器检查覆盖解锁弹窗、Vault 树、笔记正文、搜索弹窗和设置页面。最终 `1 / 2048Mi` 档位在 65 秒采样窗口内记录到 `0.2738` 核 CPU 峰值、`859.82Mi` 内存峰值、零重启和零 OOM Kill。

## 常见使用场景

- **个人 Markdown 知识库**：在桌面或移动浏览器中浏览、搜索和编辑本地 Obsidian 风格 Vault。
- **团队共享文档库**：为小型可信团队提供一个 HTTPS Markdown 工作区，管理笔记、附件、反向链接和关系图。
- **AI 智能体知识访问**：把按 Vault 授权的 MCP 客户端连接到服务器进行搜索、阅读和受控写入。
- **研究与阅读笔记**：把关键词搜索和本地语义索引结合起来，管理持续增长的技术笔记。
- **自托管 Git 笔记**：以 Markdown 为事实来源，按 Vault 启用可选 Git 同步，并把 SQLite 作为可重建的读取模型。

## Hatchdoor 托管依赖

- 能够调度一个 StatefulSet 副本、主容器上限为 `1` CPU 与 `2048Mi` 内存的 Sealos 工作区。
- 来自 `openebs-backup` StorageClass 的四个 `1Gi` ReadWriteOnce 卷，分别挂载到 `/data/vault`、`/data/cache`、`/data/state` 和 `/models`。
- Pod 首次预载模型时需要访问 `hf-mirror.com` 的出站 HTTPS；镜像和模型哈希在模板中固定。
- 必填的 `web_bearer_token` 输入，至少 32 个字符，请按机密管理并只分享给预期用户。
- Sealos 提供的公网 HTTPS 主机名和通配符证书，用于 TLS 终止。
- 在容器中以 UID/GID `65532` 运行的服务账号，并拥有四个挂载卷的写权限。
- 用于网页界面的现代浏览器；如需智能体访问，可在部署后到设置中启用 MCP 并配置 MCP 客户端。
- 如需按 Vault 启用版本管理和双向同步，可选配置 Git 凭据或远程仓库；这些属于运行时 Vault 设置，不是模板输入。

### 部署依赖

- [Hatchdoor 官方网站](https://hatchdoor.battercloud.cc) - 公开只读演示、产品界面和使用参考。
- [Hatchdoor 官方文档](https://docs-hatchdoor.battercloud.cc) - 用户指南、配置参考、MCP 设置、Git 同步和故障排查。
- [Hatchdoor GitHub 仓库](https://github.com/BatterWorks/Hatchdoor) - 源码、版本历史、问题和项目文档。
- [Hatchdoor v2.10.3 README](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/README.md) - 功能概览、Docker 快速开始、配置、MCP 访问、安全说明和项目范围。
- [官方 Docker Compose 文件](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/docker-compose.yml) - 单服务拓扑、端口 `42824`、`/data/vault`、`/data/cache`、`/data/state` 和 `/models` 挂载、健康检查及优雅关闭约定。
- [官方 Dockerfile](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/Dockerfile) - 无 root 的 distroless 运行时、`nonroot` 用户、端口 `42824`、健康检查二进制和固定镜像构建约定。
- [Hatchdoor v2.10.3 发布说明](https://github.com/BatterWorks/Hatchdoor/releases/tag/v2.10.3) - 版本说明和版本历史。
- [Hatchdoor GitHub Issues](https://github.com/BatterWorks/Hatchdoor/issues) - 上游缺陷报告与支持请求。
- [AGPL-3.0 许可证](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/LICENSE) - 上游许可证条款。

## 实现细节

**架构组件：**

- **Template CR（`Template/hatchdoor`）**：定义中英文元数据、官方网站、GitHub 仓库、图标、截图、`tool` 和 `ai` 分类、生成的 `app_name` 与 `app_host`，以及必填的 `web_bearer_token` 输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，`revisionHistoryLimit: 1`，Launchpad 最小与最大副本注解固定为 `1`，保持稳定的 StatefulSet 身份，并包含一个以生成应用名命名的主容器。
- **模型预载 ConfigMap（`${{ defaults.app_name }}`）**：保存 `prepare-model` Shell 脚本，从 `https://hf-mirror.com` 下载固定 revision `e9b6763023c676ca8431644204f50c2b100d9aab` 的五个 Nomic Embed Text v1.5 文件，校验各自 SHA-256 摘要，并把 `{"selected":"nomic"}` 写入 `/models/selection.json`。
- **初始化容器（`prepare-model`）**：运行固定镜像 `public.ecr.aws/docker/library/alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659`，以 UID/GID `65532` 运行，挂载 ConfigMap 脚本和 `/models` 卷声明，并在主容器启动前预载固定 Nomic 模型。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定镜像 `docker.io/battermanz/hatchdoor:2.10.3@sha256:3d896064c64032ab79b0a64732b3894ab6705f67af8d6b2b08138c181647e110`，以 UID/GID `65532` 运行，监听 `42824/tcp`，并挂载全部四个持久卷声明。
- **持久卷声明（`vn-datavn-vault`、`vn-datavn-cache`、`vn-datavn-state`、`vn-models`）**：四个 `volumeClaimTemplates` 条目向 `openebs-backup` 请求 `1Gi` ReadWriteOnce，分别挂载到 `/data/vault`、`/data/cache`、`/data/state` 和 `/models`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 暴露 `80/tcp`，将流量转发到容器端口 `42824` 上的命名 `http` 端口。
- **根 Ingress（`${{ defaults.app_name }}`）**：通过受管 TLS 发布 `https://<app-host>.<Sealos 域名>`，启用 HTTPS 重定向、`32m` 请求体上限、`64k` Header 与代理缓冲、300 秒读写超时，以及对脚本、样式、GIF、JPEG 和 PNG 的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：将生成的 HTTPS 地址和 GitHub 托管的 `logo.svg` 链接到 Launchpad、Sealos Desktop 和 Canvas 应用卡片。
- **运行时资源清单**：一个 StatefulSet、一个主容器、一个初始化容器、一个 ConfigMap、四个 PVC、一个 Service、一个 Ingress 和一个 App 入口。模板不创建 Secret、Job、KubeBlocks 数据库、Redis 或 ObjectStorageBucket。

**配置：**

- **镜像与运行环境**：以标签和摘要固定 Hatchdoor 镜像，`imagePullPolicy: IfNotPresent`。设置 `HOST=0.0.0.0`、`PORT=42824`、`VAULT_PATH=/data/vault`、`HATCHDOOR_CACHE_DB=/data/cache/hatchdoor-cache.sqlite3`、`HF_ENDPOINT=https://hf-mirror.com`、`ORT_DISABLE_TELEMETRY=1` 和 `TZ=UTC`。
- **Bearer 令牌访问**：`web_bearer_token` 为必填项并注入为 `HATCHDOOR_WEB_BEARER_TOKEN`。Hatchdoor 在非回环地址绑定且缺少令牌时拒绝启动；请使用至少 32 个字符的长随机值。浏览器在解锁后保存令牌，并向受保护 HTTP API 发送 `Authorization: Bearer <token>`。
- **模型预载**：初始化容器把 `config.json`、`special_tokens_map.json`、`tokenizer.json`、`tokenizer_config.json` 和 `onnx/model.onnx` 下载到 `/models` 下对应的 Hugging Face 缓存路径，逐个验证 SHA-256 摘要，并写入 `/models/selection.json`。这样语义搜索可用，无需等待首次请求下载，固定模型也保存在持久存储中。
- **公开路由与端口**：Service 将端口 `80` 映射到容器端口 `42824`。`/` 提供网页界面，`/health` 用于存活和启动探针，`/ready` 用于就绪探针，`/api/settings` 返回运行时设置，`/api/v1/vaults`、笔记和搜索路由受 Bearer 令牌保护。未知路由返回 `404`，未授权 API 请求返回 `401`。
- **MCP 边界**：`HATCHDOOR_MCP_ENABLED=false` 让 MCP 端点默认保持关闭，`HATCHDOOR_DEMO_MODE=false` 让实例保持需要认证的模式。MCP 在设置中拥有独立 Bearer 令牌与读写开关；确认允许哪些智能体访问 Vault 后再启用。
- **持久化布局**：`/data/vault` 保存 Markdown Vault 事实来源；`/data/cache` 保存可丢弃的 SQLite 缓存，包括 `hatchdoor-cache.sqlite3`；`/data/state` 保存 Vault 身份与来源定义；`/models` 保存预载嵌入模型和选择回执。
- **健康探针**：启动和存活探针通过命名 `http` 端口调用 `GET /health`；就绪探针调用 `GET /ready`。启动探针每 5 秒执行一次，失败阈值为 `60`；就绪探针每 10 秒执行一次，阈值为 `6`；存活探针每 30 秒执行一次，阈值为 `3`。
- **安全上下文**：Pod 以非 root UID/GID `65532` 运行，`allowPrivilegeEscalation: false`，丢弃全部 Linux Capabilities，`seccompProfile: RuntimeDefault`，`automountServiceAccountToken: false`，并设置 `terminationGracePeriodSeconds: 180`。
- **运行时依赖**：Pod 首次预载模型时需要访问 `hf-mirror.com` 的出站 HTTPS。模型缓存后，语义搜索使用本地文件；MCP 和可选 Git 同步属于运行时设置，需要各自凭据和网络访问。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `prepare-model` 初始化容器 | 100m | 1 | 51Mi | 512Mi | 1Gi ReadWriteOnce，挂载到 `/models` |
| Hatchdoor 主容器 | 100m | 1 | 204Mi | 2048Mi | 各 1Gi，分别挂载到 `/data/vault`、`/data/cache`、`/data/state` 和 `/models` |

2026-12-18 在 Sealos 上的线上调优发现 `1 / 512Mi` 在冷启动加载模型时失败并进入 `CrashLoopBackOff`，`1 / 1024Mi` 一次通过而另一次冷启动被 OOMKilled（退出码 `137`）。最终 `1 / 2048Mi` 档位通过了冷启动、Vault 创建、笔记创建/读取/更新、关键词和语义搜索、设置、缺失路由检查、Pod 重启持久化，以及 65 秒稳定窗；期间 CPU 峰值 `0.2738` 核、内存峰值 `859.82Mi`、零重启、零 OOM Kill。初始化容器按 `100m / 51Mi` 请求和 `1 / 512Mi` 上限完成。

## 为什么在 Sealos 上部署 Hatchdoor？

Sealos 是构建在 Kubernetes 上的 AI 辅助云操作系统，为自托管 Markdown 知识库提供计算、存储、HTTPS 和运维层：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的单个模板创建 StatefulSet、模型预载初始化容器、四个持久卷声明、Service、TLS Ingress 和 App 入口。
- **托管 Kubernetes 基础能力**：使用 Sealos 管理 StatefulSet 滚动更新、PVC 绑定、Service 端点、Ingress TLS 和 Pod 恢复。
- **公网 HTTPS 访问**：获得带证书的主机名，用于浏览器界面和需要认证的 HTTP API。
- **持久化存储**：保持应用名不变时，Markdown Vault、可重建 SQLite 缓存、Vault 状态和固定嵌入模型可保存在受管卷上并在 Pod 替换后保留。
- **按量使用资源**：从实测的初始化容器 `100m / 51Mi` 请求和主容器 `100m / 204Mi` 请求起步，随着笔记和搜索负载增长提升 CPU、内存或存储。
- **Canvas 与 AI 对话**：在同一个工作区和资源卡片中查看 StatefulSet 状态、Pod、事件、日志、PVC、Service 端点与 Ingress 健康状态。

## 部署指南

1. 打开 [Hatchdoor 模板](https://sealos.io/products/app-store/hatchdoor) 并点击 **Deploy Now**。
2. 填写一个至少 32 个字符的长随机 `web_bearer_token`。保留自动生成的应用名和公网主机名，或者自行修改。
3. 提交部署。典型部署耗时 2-3 分钟；首次冷启动时，`prepare-model` 初始化容器下载并校验固定文件可能再耗时约 1 至 3 分钟。
4. 部署完成后打开 Canvas，在镜像拉取和卷绑定期间跟踪 StatefulSet、`prepare-model` 初始化容器、主 Pod、四个 `1Gi` PVC、Service、Ingress 和 App 资源。
5. 等待 Pod 显示 `1/1 Running` 且重启次数为零，四个 PVC 都显示 `Bound`。
6. 打开 App 卡片或自动生成的 `https://<app-host>.<Sealos 域名>/` 地址，在 **Access token required** 弹窗的 **Bearer token** 输入框中填入准确的 `web_bearer_token`，然后点击 **UNLOCK**。
7. 在 **Set up Hatchdoor** 中把 `/data/vault` 添加为本地 Vault，创建或打开一条 Markdown 笔记，运行关键词和语义搜索，并检查设置页面。查看 Pod 日志是否存在持续错误。
8. 在保存生产笔记前，为 `/data/vault` 和 `/data/state` 建立备份流程。

## 登录与访问

公网入口是 `https://<app-host>.<Sealos 域名>/`。本部署中的 Hatchdoor 没有用户名/密码账号体系、注册表单、默认管理员密码或邮箱密码找回功能，访问使用必填部署输入 `web_bearer_token`，并注入为 `HATCHDOOR_WEB_BEARER_TOKEN`。

1. 在浏览器中打开 `https://<app-host>.<Sealos 域名>/`。
2. 页面显示 **Access token required** 弹窗，其中有一个 **Bearer token** 输入框。粘贴部署时填写的准确 `web_bearer_token` 值。
3. 点击 **UNLOCK**。浏览器随后打开 Vault 工作区；缺少或错误令牌访问受保护 API 路由会返回 HTTP `401`，工作区保持锁定。
4. 解锁后打开 **Settings** 查看运行时设置，并可按需配置 MCP 访问。本模板默认关闭 MCP，MCP 拥有独立于网页令牌的 Bearer 令牌。
5. 如需轮换网页令牌，在部署输入中更新 `web_bearer_token` 或使用新值重新部署，再用新令牌解锁。由于没有账号找回流程，请把部署输入保存在密码管理器中；令牌遗失后需要以新值重新部署。

## 使用 Hatchdoor

### 首次引导工作区

解锁后，**Set up Hatchdoor** 会引导你把笔记目录添加为 Vault、按需连接智能体并尝试搜索。模板把可写的 Markdown Vault 根目录挂载到 `/data/vault`；请创建指向该路径的 Vault。全新安装默认没有任何 Vault，`/data/vault` 中的目录在你添加为 Vault 前不会成为 Vault。

### 笔记与搜索

网页界面提供 Vault 浏览器、实时 Markdown 编辑器、反向链接、出站链接、最近笔记、统计和关系图。关键词搜索基于 SQLite 读取模型，语义搜索使用预载的 Nomic Embed Text v1.5 模型。线上验证创建了标题为 `Final QA`、标记为 `cobalt lighthouse` 的笔记；关键词搜索对该笔记返回 `score: 1.0`，语义搜索返回 `score: 0.5868509`。API 只接受 `keyword` 或 `semantic` 作为搜索模式，不支持的 hybrid 模式会被拒绝。

### 健康与运行检查

```bash
curl -fsS https://<app-host>.<Sealos 域名>/health
curl -fsS https://<app-host>.<Sealos 域名>/ready
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/
curl -sS -o /dev/null -w '%{http_code}\n' https://<app-host>.<Sealos 域名>/api/settings
kubectl -n <namespace> get statefulset,pod,pvc,service,ingress
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

健康检查中 `/health`、`/ready`、`/` 和携带正确令牌的 API 请求返回 HTTP `200`。未携带 Bearer 令牌的请求返回 HTTP `401`，未知路由返回 HTTP `404`。正常的初始化容器日志会显示五个经过校验的模型文件，正常的主容器日志会显示从 `/models` 加载模型并在 `42824` 端口监听。

### MCP 访问

内置 MCP 端点默认关闭。如需智能体访问，打开 **Settings -> Agent access (MCP)**，启用它，生成独立 Bearer 令牌，并在信任智能体后再开启写访问。MCP 客户端连接 `/mcp`；本模板有意关闭 MCP，让公开部署只包含需要认证的网页界面和 HTTP API。

## 数据持久化与备份

四个 `1Gi` ReadWriteOnce 卷声明分别保存不同数据：

- `/data/vault` 保存 Markdown 笔记和附件，是事实来源。
- `/data/cache/hatchdoor-cache.sqlite3` 是用于浏览、反向链接、元数据、关键词搜索和关系图的可丢弃 SQLite 读取模型。删除后，Hatchdoor 会从 `/data/vault` 重建它。
- `/data/state` 保存权威的 Vault 身份和来源定义。升级时必须保留该卷；即使 Markdown 文件仍在，丢失它也会丢失 Vault 注册表。
- `/models` 保存固定 Nomic 嵌入模型文件和 `/models/selection.json`；保留它可以避免每次替换 Pod 时重新下载模型。

如需冷备份，将 StatefulSet 缩容到零或暂停写入，然后归档 `/data/vault` 和 `/data/state`；因为初始化容器可以恢复模型，备份 `/models` 属于可选项。如果 Pod 必须保持在线，请对缓存使用一致性 SQLite 备份，或者在还原 Vault 后让它重建。复用相同 `app_name` 会让 StatefulSet 重新连接现有卷声明；使用新 `app_name` 部署会创建空卷声明。删除任何卷声明前请先备份 `/data/vault` 和 `/data/state`。

## 扩缩容

本模板通过 `spec.replicas: 1` 和 matching Launchpad min/max annotations 有意将 Hatchdoor 固定为单副本。应用使用 ReadWriteOnce 卷声明和单个 SQLite 缓存数据库；多个 Pod 会争用相同卷声明与缓存。请保持单副本并采用纵向扩容，调整 CPU、内存或卷容量。

可使用 Sealos 资源卡片或 `kubectl set resources statefulset/<app-name>`，每次沿 Sealos 资源阶梯调整一档。实测基线为 `prepare-model` 的 `requests: cpu 100m, memory 51Mi` 和主容器的 `requests: cpu 100m, memory 204Mi`，上限分别为 `1 / 512Mi` 和 `1 / 2048Mi`。线上调优中低于 `2048Mi` 的内存导致冷启动失败，因此应对更大的模型、更多 Vault 或更大语义搜索先把内存提升到 `3Gi` 或 `4Gi`，再按需把 CPU 提升到 `2` 或更高，并重新执行 60 秒稳定性检查，确认零 OOM Kill、零重启和可接受延迟。Ingress 的读写超时为 300 秒，可支持较大请求。

## 故障排查

### 浏览器显示 Access token required 或 API 返回 HTTP 401

确认浏览器弹窗或 API 请求使用部署输入中的准确 `web_bearer_token`，并且客户端发送 `Authorization: Bearer <token>`。线上验证中，缺少令牌和使用错误令牌都返回 HTTP `401`，正确令牌访问 `/api/settings` 和 `/api/v1/vaults` 返回 HTTP `200`。检查 Pod 环境和日志：

```bash
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="HATCHDOOR_WEB_BEARER_TOKEN")].value}'
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
```

如果值缺失或错误，请更新部署输入并重新部署。Hatchdoor 在非回环地址绑定且没有 `HATCHDOOR_WEB_BEARER_TOKEN` 时拒绝启动；本模板始终从必填输入提供该值。轮换令牌时使用新的长随机值重新部署，然后重新解锁。本部署没有密码重置或账号找回流程。

### Pod 卡在 Init：模型下载或校验失败

`prepare-model` 初始化容器需要访问 `hf-mirror.com` 的出站 HTTPS。如果它卡住或退出，请查看初始化容器日志和 Pod 事件：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=200
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pvc
```

校验不匹配表示下载不完整或文件被改动；初始化容器会删除 `.part` 文件并失败退出，避免用错误权重启动应用。请确认集群出站访问、DNS 解析和 `/models` 卷声明剩余空间。线上验证中五个固定文件全部成功预载；首次成功后，后续 Pod 复用缓存文件并在数秒内启动。

### `/ready` 返回 HTTP 503 或语义搜索不可用

主容器仍在加载模型或 `/models` 中的选择无效时，`/ready` 会保持不可用。检查主容器日志、初始化容器日志和就绪探针：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c prepare-model --tail=100
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> get pod <pod-name>
```

确认 `/models/selection.json` 存在且五个模型文件完整。如果卷声明健康但缓存不完整，请重启 StatefulSet，让 `prepare-model` 重新校验并获取缺失文件。确认 Pod 至少使用实测的 `2048Mi` 内存上限；`512Mi` 上限使冷加载失败，`1024Mi` 在另一次冷启动中被 OOMKilled。

### Pod 被 OOMKilled、反复重启或 `/data` 无法写入

检查 Pod 和上次容器状态：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.status.containerStatuses[0].lastState}'
kubectl -n <namespace> get pvc,pv
```

主容器以 UID/GID `65532` 运行，并设置 `fsGroup: 65532` 和 `fsGroupChangePolicy: OnRootMismatch`。自定义安全上下文时请保留这些设置。如果 Pod 在模型加载或大型语义搜索中被 OOMKilled，请恢复实测的 `1 / 2048Mi` 档位，并视需要每次提升一档内存。如果 `/data` 写入失败，请确认四个卷声明都是 `Bound`，且 Pod 安全上下文仍赋予 UID `65532` 写权限。

### PVC 一直 Pending 或重新部署后 Vault 状态丢失

检查四个卷声明和 StorageClass：

```bash
kubectl -n <namespace> get pvc,pv
kubectl -n <namespace> describe pvc
```

确认 `openebs-backup` 存在，每个卷声明请求 `1Gi` ReadWriteOnce，并且四个卷声明全部为 `Bound`。StatefulSet 的卷声明名称由 `app_name` 生成；复用相同应用名和命名空间会重新连接已有数据。`/data/cache` 可丢弃并能从 `/data/vault` 重建，而 `/data/state` 保存 Vault 身份和来源定义，必须保留。删除卷声明会销毁其中的数据。

### 获取帮助

请查看 [Hatchdoor 官方文档](https://docs-hatchdoor.battercloud.cc)、[v2.10.3 README](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/README.md)、[官方网站](https://hatchdoor.battercloud.cc) 和 [GitHub Issues](https://github.com/BatterWorks/Hatchdoor/issues)。报告部署问题时，请提供模板名称、固定镜像摘要、Pod 状态、`prepare-model` 和主容器近期已脱敏日志、PVC 状态、失败的路由或搜索模式，以及准确的 HTTP 响应。

## 许可证

Hatchdoor 基于 [GNU Affero General Public License v3.0](https://github.com/BatterWorks/Hatchdoor/blob/v2.10.3/LICENSE) 发布。重新分发或生产运行本模板前，请审阅上游许可证、所连接 Git 远程仓库、MCP 客户端、模型提供方或备份服务的条款，以及 Markdown 笔记的隐私要求。
