# 在 Sealos 上部署和托管 RustXNG

RustXNG 是使用 Rust 编写的自托管元搜索与网页内容提取服务。它聚合多个独立搜索提供方的结果，提供浏览器搜索界面和结构化 HTTP API，并可把公开网页抓取为包含元数据、链接和提取记录的 Markdown。本 Sealos 模板运行一个无状态的 RustXNG 0.41.0 副本，通过生成的公网 HTTPS 地址提供服务，运行时配置由 ConfigMap 提供。

![RustXNG 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustxng/website-screenshot.webp)

## 关于 RustXNG 托管

模板创建一个 Deployment、一个 ConfigMap、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos App 入口。RustXNG 监听端口 `29483`，在 `/` 提供浏览器界面，在相同服务中提供 JSON、CSV、RSS 和 HTML 搜索结果、网页提取路由以及运行状态接口。服务不需要数据库、本地索引、持久卷、sidecar 或 init 容器。

镜像内置的 `standard` profile 默认包含 35 个无需 API Key 的搜索源。模板启用每客户端 30 次/60 秒的请求限流，并把分页上限设为第 `20` 页。Sealos 线上验证通过界面和 JSON API 获得了 MDN 等公开网页结果，使用 `/scrape` 成功提取公开页面，并通过 `/readyz` 确认全部 35 个已配置引擎可用。

访问方式为匿名访问。公网 Ingress 直接暴露服务，因此仅允许内部团队使用时应增加认证代理或网络白名单。RustXNG 仍需要出站 HTTPS 访问已启用的搜索提供方，以及用户通过提取路由请求的公开网页。

## 常见使用场景

- **私有网页搜索**：为小团队提供一个自托管搜索入口，在一个 HTTPS 地址后聚合多个公开提供方的结果。
- **资料检索与参考发现**：搜索技术文档、比较来源，并把选中的公开页面提取为保留结构的 Markdown。
- **Agent 与工作流集成**：从自动化脚本或内部工具调用 JSON 搜索和抓取 API，无需另行部署搜索栈。
- **公开页面内容提取**：把已知的公开文章或文档页面转换为 Markdown、元数据、链接和结构化记录。
- **独立工具部署**：在独立 Sealos 工作区运行轻量搜索网关，同时通过 Kubernetes ConfigMap 管理配置。

## RustXNG 托管依赖

- 一个能够为单个副本调度 `500m` CPU 和 `128Mi` 内存上限的 Sealos 工作区。
- Pod 到已启用搜索提供方以及内容提取目标公开页面的出站 HTTPS 访问能力。
- 浏览器和 API 客户端使用的公网 HTTPS 主机名。Sealos 自动生成 Ingress 主机名和证书。
- 用于网页界面的现代浏览器，或能够调用 `/search`、`/scrape`、`/readyz` 和 `/stats` 的 HTTP 客户端。
- 使用上游文档所述搜索 profile 和响应格式时，需要兼容 RustXNG 的客户端。
- 模板包含应用服务器及配置。模板不创建数据库、Redis 缓存、消息代理、对象存储桶、队列或持久卷。

### 部署依赖

- [RustXNG GitHub 仓库](https://github.com/sahenjp/RustXNG) - 应用源码、发布版本、Issue 和产品文档。
- [RustXNG README](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/README.md) - 快速开始、HTTP API、搜索 profile、配置与运维说明。
- [RustXNG Dockerfile](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/Dockerfile) - 官方容器构建和运行时基线。
- [RustXNG 内容 API 参考](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/CONTENT-API.md) - scrape、crawl、map、extract 与输出约定。
- [RustXNG 提供方文档](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/PROVIDERS.md) - 支持的提供方集合及各来源条件。
- [RustXNG Issue](https://github.com/sahenjp/RustXNG/issues) - 上游缺陷报告与支持。

## 实现细节

**架构组件：**

- **Template CR（`Template/rustxng`）**：定义标题、官方仓库和网站地址、英文及本地化描述、README 引用、图标、截图、生成的 `app_name` 和生成的 `app_host`。
- **RustXNG Deployment（`${{ defaults.app_name }}`）**：运行一个副本，设置 `revisionHistoryLimit: 1`，并把 Launchpad 最小和最大副本数固定为 `1`。Pod 禁用 ServiceAccount Token 挂载，启用 `RuntimeDefault` seccomp，以 UID/GID `10001` 运行，禁止提权，并移除全部 Linux capabilities。
- **RustXNG 容器（`${{ defaults.app_name }}`）**：运行固定版本的 RustXNG 0.41.0 镜像，监听命名端口 `http` 的 `29483/tcp`，提供浏览器界面与 HTTP API，并从 `/app/settings.toml` 读取运行设置。
- **配置 ConfigMap（`${{ defaults.app_name }}`）**：通过数据键 `vn-appvn-settingsvn-toml` 提供挂载的 `settings.toml` 文件，启用请求限流，把窗口设为 `60` 秒、每客户端上限设为 `30`，并把搜索分页上限设为第 `20` 页。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 以 `http` 暴露 `80/tcp`，并把流量转发至容器端口 `29483/tcp`。
- **根 Ingress（`${{ defaults.app_name }}`）**：使用托管 TLS 发布生成的公网主机名，启用 HTTP 到 HTTPS 重定向、32Mi 请求体、64k 请求和代理缓冲区、300 秒代理读写超时，并为常见脚本、样式和图片资源设置 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：在 Launchpad 和 Sealos Desktop 中打开生成的 HTTPS 根地址。
- **运行时资源清单**：渲染后的模板包含一个 Deployment、一个 ConfigMap、一个 Service、一个 Ingress 和一个 App 入口。模板不包含 StatefulSet、PVC、init 容器、Job、CronJob、sidecar、数据库、Redis、对象存储桶或 MCP HTTP 服务。

**配置：**

- **镜像和端口**：`ghcr.io/sahenjp/rustxng@sha256:f1782a8392e969b09192123084e89cec9e10603b3173564b169ce53b49986f6c`，版本 `0.41.0`，`imagePullPolicy: IfNotPresent`。服务器监听 `29483/tcp`。
- **搜索 profile**：镜像以内置 `standard` profile 启动，其中包含 35 个无需 API Key 的提供方条目。线上验证中 `/readyz` 返回 `"ready":true` 和 `"engines":35`。
- **请求限流**：`/app/settings.toml` 设置 `limiter = true`、`limiter_window = 60` 和 `limiter_max = 30`，因此公网服务按上游限流器识别的客户端身份允许每分钟 30 次请求。
- **搜索分页**：`/app/settings.toml` 设置 `max_page = 20`，用于限制可接受的结果页码。
- **HTTP MCP**：上游 HTTP MCP 传输保持关闭，因为未设置 `mcp.http` 且其默认值为 false。浏览器界面以及 `/search`、`/scrape`、`/crawl`、`/map`、`/extract`、`/healthz`、`/readyz`、`/stats` 和 `/metrics` 路由保持可用。
- **持久化**：RustXNG 在本模板中为无状态运行。模板没有 PVC，也没有本地搜索索引；唯一挂载的文件是位于 `/app/settings.toml` 的只读 ConfigMap。
- **健康探针**：启动探针和存活探针调用 `GET /healthz`，就绪探针调用 `GET /readyz`。启动探针每 5 秒执行一次，超时 3 秒，失败阈值 `24`；就绪探针每 10 秒执行一次，失败阈值 `3`；存活探针每 20 秒执行一次，失败阈值 `3`。
- **运行身份与安全**：Pod 以非 root UID/GID `10001` 运行，启用 `RuntimeDefault` seccomp，禁止提权，移除全部 capabilities，并且不挂载 ServiceAccount Token。
- **时区与存储行为**：`TZ=Asia/Shanghai`。应用不会把状态写入容器文件系统或持久卷。
- **首次启动行为**：Deployment 挂载生成的 ConfigMap，在端口 `29483` 启动 RustXNG，并在已配置提供方初始化后进入可搜索状态。应用不需要管理员账号、密码、数据库迁移或设置向导。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| RustXNG 应用 | 50m | 500m | 12Mi | 128Mi | 无 |

2026-12-17 的 Sealos 线上验证使用最终配置完成了浏览器搜索、JSON 搜索、`/scrape`、`/stats`、`/healthz` 和 `/readyz` 检查。64 秒采样记录到 CPU 峰值 `0.0380` 核、cgroup 内存 `4.3-6.2MiB`、`1/173` 个 CFS 限流周期（`0.58%`）、0 次 OOM、0 次重启，并持续保持 Ready。个别可选上游提供方出现超时时，Pod 日志仍无错误。

## 为什么在 Sealos 上部署 RustXNG？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为自托管 RustXNG 实例提供计算、HTTPS、运维和工作区能力：

- **一键部署**：通过一个模板创建 Deployment、运行配置 ConfigMap、Service、TLS Ingress 和 App 入口。
- **托管公网 HTTPS**：使用生成的证书和主机名发布浏览器界面与 API。
- **Kubernetes 运维**：在 Canvas 中检查 Pod 状态、日志、事件、资源使用和发布状态。
- **按需使用资源**：从经过验证的 `500m` CPU 和 `128Mi` 内存上限开始，在并发增加时逐级扩容。
- **以 Kubernetes 对象保存配置**：可在生成的 ConfigMap 中查看并版本化请求限制、分页和后续运行设置。
- **Canvas 与 AI 对话框**：在同一个 Sealos 工作区查看部署健康状态并获取运维建议。

## 部署指南

1. 打开 [RustXNG 模板](https://sealos.io/products/app-store/rustxng) 并点击 **Deploy Now**。
2. 保留生成的应用名称和公网主机名，然后提交部署。模板会自动提供经过验证的 ConfigMap 设置。
3. 典型部署在 2-3 分钟内完成。首次拉取镜像可能更久；部署后打开 Canvas 查看 Deployment、ConfigMap、Service、Ingress 和 App 入口。
4. 等待 RustXNG Pod 显示 `1/1 Running` 且重启次数为 0。
5. 打开 App 卡片或生成的 HTTPS 地址，搜索 `Rust language official documentation`，确认界面显示排序结果和提供方状态。
6. 执行 `curl --fail https://<app-host>.<Sealos domain>/readyz` 检查就绪状态。响应应返回 `ready: true` 和 `engines: 35`。
7. 分别调用 JSON 搜索和 scrape 请求确认 API，然后检查 `/stats` 与 Pod 日志。
8. 清理测试请求或客户端白名单，并在验证后删除不用的部署。模板没有需要清理的持久卷。

## 匿名访问

访问入口为 `https://<app-host>.<Sealos domain>/`。RustXNG 不包含账号、角色、密码或首位用户设置流程。任何能够访问公网主机名的访客都可以使用浏览器界面和 API。

模板启用上游限流器，窗口为 `60` 秒，每客户端上限为 `30` 次请求。超过该窗口预算后，服务会在限流窗口重置前返回 HTTP `429`。需要私有访问时，把公网主机名放在认证代理或白名单之后，并协调 API 客户端遵守配置的请求预算。

模板不创建用户账号，因此没有密码恢复路径。需要调整访问策略时，可在现有 Ingress 前增加身份感知代理，或使用更严格的网络及限流设置部署自定义模板。

## 使用 RustXNG

`/` 的浏览器界面提供搜索框、提供方选择、查询选项、格式化结果和运行信息。线上验证搜索显示了来自 MDN 及其他来源的真实公开结果，个别提供方偶尔会报告超时。

同一搜索后端也可通过 `/search` 调用：

```bash
curl --fail --get 'https://<app-host>.<Sealos domain>/search' \
  --data-urlencode 'q=Rust language official documentation' \
  --data 'format=json' \
  --data 'max_results=5'
```

`format` 参数接受 JSON、CSV、RSS 和 HTML。支持的搜索选项包括 `language`、`engines`、`include_domains`、`exclude_domains`、`time_range`、`include_raw_content=1` 和 `accept_language`。实际影响结果的能力取决于提供方是否支持对应过滤器。

`/scrape` 接收一个公开 URL，并返回保留结构的 Markdown、页面元数据、链接和提取记录：

```bash
curl --fail --get 'https://<app-host>.<Sealos domain>/scrape' \
  --data-urlencode 'url=https://doc.rust-lang.org/book/'
```

上游服务还提供 `/crawl`、`/map` 和 `/extract`，用于有边界的站点发现和结构化提取。这些路由执行公开地址检查并遵守 `robots.txt`，适用于公开网页内容，并会拒绝解析到私有或回环地址的目标。

以下运行接口无需认证：

- `GET /healthz` 确认进程能够响应。
- `GET /readyz` 报告已配置引擎及搜索服务是否就绪。
- `GET /stats` 报告运行时统计。
- `GET /metrics` 为监控客户端暴露运行时指标。

RustXNG 还可通过 stdio 提供只读 MCP 工具。本 Sealos 模板关闭 HTTP MCP 传输，因此客户端使用上述浏览器界面和 HTTP API。需要通过 HTTP 暴露 MCP 时，可创建自定义部署，设置 `mcp.http = true`、强随机 `mcp.auth_token`，并审阅主机限制。

## 数据与无状态运行

本模板没有持久可写目录。搜索请求、页面抓取、提供方状态和统计信息由内存处理或按需重新计算。替换 Pod 后，生成的公网主机名、ConfigMap 设置和公开路由保持不变，内存统计和缓存会重新开始。

模板未配置本地索引。`standard` profile 向已启用的外部提供方发送查询，而 `/scrape`、`/crawl`、`/map` 和 `/extract` 仅抓取通过上游公开地址与 robots 检查的目标。运行配置保存在 Kubernetes ConfigMap 中，并在重新创建部署时自动复现。

应用数据无需备份。需要复现部署时，应导出生成的 ConfigMap 或把配置保存在 Git 中；自定义部署如果增加计费提供方，应把外部凭据保存在独立的密钥管理系统中。

## 扩缩容

本模板同时通过 `spec.replicas` 和 Launchpad 最小、最大副本注解把 Deployment 固定为一个副本。请求限流器和内存运行统计属于进程内状态，模板提供单一且配置一致的搜索入口。

可通过 Deployment 资源卡进行纵向扩容。每次按一个 Sealos 资源档位提高 CPU 或内存，执行新的滚动发布，然后重复浏览器搜索、JSON 搜索、scrape、`/readyz` 检查和 60 秒稳定性采样，并检查 CPU 限流、内存峰值、OOM、重启和日志。验证配置使用 `50m` CPU、`12Mi` 内存请求以及 `500m` CPU、`128Mi` 内存上限。并发搜索、较大 scrape 响应或提供方扇出增加时，先提高上限。

横向扩展需要自定义部署设计，因为每个副本拥有独立的进程内限流器、统计和提供方状态。当前模板保持一个副本，不提供共享限流或共享缓存。不同团队或工作负载需要独立限额时，可部署独立实例。

本模板不分配 PVC，也未启用本地索引，因此不会产生存储增长。本地索引工作负载需要另行创建带明确持久卷和检索流程的自定义部署。

## 故障排查

### 页面可用，但部分提供方显示超时

`standard` profile 会查询 35 个外部提供方，单个提供方可能超时，同时其他来源仍能返回有效结果。验证期间，即使 `mwmbl`、`wiby`、`wikidata` 和 `wikipedia` 等提供方出现孤立超时，`/readyz` 仍报告 `ready: true` 且全部 35 个来源已配置。

重试查询，选择更多提供方，并检查：

```bash
kubectl logs -n <namespace> <rustxng-pod> --tail=300
kubectl get pod -n <namespace> <rustxng-pod>
```

确认集群 DNS 和到受影响提供方域名的出站 HTTPS 访问。`/healthz` 与 `/readyz` 持续成功时，提供方侧超时无需重启 Pod。

### 搜索返回 HTTP 429

模板限制每个客户端在 `60` 秒窗口内发起 `30` 次请求。批处理任务和多个浏览器标签页会快速消耗同一预算。应等待限流窗口重置，使用退避策略重试，并在调用应用中聚合或缓存重复查询。

需要主动调整工作负载时，编辑生成的 ConfigMap，调整 `limiter_max` 和 `limiter_window`，并重启 Deployment 让新的 `/app/settings.toml` 生效。降低保护强度前，重新运行常规搜索和稳定性检查。

### Pod 变慢、被限流或发生 OOM

检查容器状态、CPU 限流、内存、事件和日志：

```bash
kubectl describe pod -n <namespace> <rustxng-pod>
kubectl top pod -n <namespace> <rustxng-pod>
kubectl logs -n <namespace> <rustxng-pod> --tail=300
```

将内存或 CPU 上限提高一个 Sealos 档位，执行新的滚动发布，并重复浏览器搜索、JSON 搜索、scrape 和 60 秒稳定性采样。模板中的 `500m` CPU 和 `128Mi` 内存上限通过低负载验证，OOM 和重启次数均为 0。请求与上限应根据实际并发和响应大小调整。

### ConfigMap 修改后没有效果

RustXNG 在进程启动时读取 `/app/settings.toml`。修改 ConfigMap 后，应触发新的 Deployment 滚动发布并确认替换 Pod 已 Ready，然后通过 `/readyz`、`/stats` 和受控搜索或 scrape 请求验证生效行为。仅更新 ConfigMap 不会修改运行进程已加载的文件。

### scrape 或 URL 请求被拒绝

RustXNG 仅允许公开网页目标，并在重定向过程中执行相同目标检查。它遵守 `robots.txt`，拒绝回环和私有网络地址，也可能在公开页面阻止自动访问时失败。应在外部浏览器测试目标 URL，确认提供方或站点允许自动访问，并检查 Pod 日志中的上游错误类别。

更多信息请参阅 [RustXNG 内容 API 参考](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/CONTENT-API.md)、[提供方文档](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/docs/PROVIDERS.md) 和 [RustXNG Issue](https://github.com/sahenjp/RustXNG/issues)。

## 许可证

RustXNG 采用 [AGPL-3.0-or-later](https://github.com/sahenjp/RustXNG/blob/170d74f7bb07051b403ca5dbc2f61696b2925fbb/LICENSE) 许可证。项目基于 SearXNG 的设计和引擎行为构建，并在 notice 和许可证文件中保留上游归属信息。软件许可证不授予收集、再分发或复用外部搜索提供方数据的权限。启用模板默认 profile 之外的来源前，应核对各提供方条款。
