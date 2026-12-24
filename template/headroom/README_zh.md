# 在 Sealos 上部署和托管 Headroom

Headroom 是面向 OpenAI 兼容接口和 Anthropic 流量的上下文压缩代理。本 Sealos 模板运行 Headroom `0.45.0`，提供公网节省看板、受 Token 保护的 API 网关、Prometheus 指标和 1Gi 持久化工作区。

![Headroom 官网首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/headroom/website-screenshot.webp)

## 关于 Headroom 托管

Headroom 在 LLM 请求到达供应商之前压缩工具输出、日志、JSON、代码、RAG 结果和对话历史。代理降低输入 Token，保留结构化内容，并记录当前进程和持久化生命周期内的节省数据。

本模板运行一个 StatefulSet，包含两个容器。Headroom 容器监听 `8787`，负责压缩管线、API 代理、工作区和节省统计；`nginx-unprivileged` sidecar 监听 `8080`，发布 Dashboard 和统计页面，并为浏览器请求注入代理 Token。一个 Service 同时暴露两个容器，Ingress 使用生成的 HTTPS 域名发布看板。

必填输入 `proxy_token` 保护来自非 loopback 调用方的 `/v1` API 请求。Dashboard 页面和 Prometheus 指标端点可通过生成的域名访问。供应商凭据保留在每个客户端请求中，并透传到选定的上游。`/home/nonroot/.headroom` 下的 1Gi 工作区保存配置、缓存、日志和持久化节省总量，Pod 替换后继续使用。

## 常见使用场景

- **编码代理 Token 控制**：将 Codex、Claude Code、Cursor 或 OpenAI SDK 流量统一接入一个压缩网关。
- **运维日志压缩**：在发送给 LLM 之前压缩大型 JSON、日志、追踪和工具输出。
- **团队共享代理**：多个 API 客户端共用同一个 HTTPS 端点和一个代理 Token。
- **成本与用量可见性**：从 Dashboard 查看实时节省、持久化生命周期总量和 Prometheus 指标。
- **私有 AI 基础设施**：压缩在 Sealos 工作区内完成，供应商请求使用各客户端自己的凭据。

## Headroom 托管依赖

- 一个 Sealos 工作区，以及一个用于 Headroom 工作区的 1Gi ReadWriteOnce 持久卷。
- 拉取 Headroom 和 Nginx 镜像时需要访问 `ghcr.io`。
- 通过 `/v1/chat/completions`、`/v1/responses` 或 `/v1/messages` 调用 LLM 供应商时需要出站 HTTPS 访问。
- 支持自定义 HTTP Header 的 API 客户端，以及用于 Dashboard 的现代浏览器。
- 供应商透传请求需要在客户端提供供应商 API Key；本地 `/v1/compress` 端点使用代理 Token。

### 部署依赖

- [Headroom 官网](https://www.headroomlabs.ai/) - 产品介绍和托管服务
- [Headroom 代理文档](https://docs.headroomlabs.ai/docs/proxy) - 代理启动、API 端点、Token 行为和压缩模式
- [Headroom 安全模型](https://docs.headroomlabs.ai/docs/security-model) - 本地数据处理、遥测和网络行为
- [Headroom Docker 指南](https://docs.headroomlabs.ai/docs/docker-install) - 容器运行细节
- [Headroom GitHub 仓库](https://github.com/headroomlabs-ai/headroom) - 源码、问题和示例
- [Headroom v0.45.0 发布页](https://github.com/headroomlabs-ai/headroom/releases/tag/v0.45.0) - 当前部署镜像的发布说明
- [Headroom 故障排查](https://docs.headroomlabs.ai/docs/troubleshooting) - 启动、连接、延迟和节省诊断
- [Sealos 文档](https://sealos.io/docs) - 平台概念、存储、网络和运维

## 实现细节

**架构组件：**

- **Headroom StatefulSet**：单副本运行 Headroom 代理和 Nginx Dashboard sidecar，两个容器共享 Pod 网络命名空间。
- **Headroom 容器**：运行 `ghcr.io/headroomlabs-ai/headroom:0.45.0-nonroot`，以 UID/GID `1000` 运行，监听 `8787`，提供 `/health`、`/readyz`、`/v1`、`/stats` 和 `/metrics`。
- **Dashboard sidecar**：运行 `nginxinc/nginx-unprivileged:1.30.3-alpine-slim`，以 UID/GID `101` 运行，监听 `8080`，提供 `/dashboard` 和 `/stats`，并为浏览器请求添加代理 Token Header。
- **ConfigMap**：`${{ defaults.app_name }}` 使用 vn 命名保存 Nginx 配置，Pod 将其挂载到 `/etc/nginx/conf.d/default.conf`。
- **Service**：`${{ defaults.app_name }}` 的 `80` 端口指向 Headroom API，`8080` 端口指向 Dashboard sidecar。
- **Ingress**：生成的 HTTPS 域名将 `/` 路由到 Dashboard sidecar，将 `/dashboard`、`/stats`、`/metrics` 路由到 `8080`，将 `/health`、`/readyz`、`/v1` 路由到 `80`。
- **持久卷**：`vn-homevn-nonrootvn-headroom` 是 1Gi ReadWriteOnce 卷，挂载到 `/home/nonroot/.headroom`。
- **App 入口**：Sealos Dashboard 链接打开生成的公网 HTTPS 地址。
- **健康检查**：Headroom 在 `8787` 上使用 `/health` 作为启动、就绪和存活探针；sidecar 在 `8080` 上使用 TCP 就绪探针。
- **运行安全**：两个容器均以非 root 运行，启用 `RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`，并丢弃全部 Linux capabilities。

**配置：**

- **Headroom 镜像**：`ghcr.io/headroomlabs-ai/headroom:0.45.0-nonroot`
- **Sidecar 镜像**：`nginxinc/nginx-unprivileged:1.30.3-alpine-slim`
- **Headroom 端口**：`8787`，名称 `http`；Service 端口 `80`
- **Dashboard 端口**：`8080`，名称 `dashboard`；Service 端口 `8080`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **代理 Token**：必填输入 `proxy_token`，使用 `Authorization: Bearer <token>` 或 `X-Headroom-Proxy-Token: <token>`
- **工作区**：`/home/nonroot/.headroom`，配置位于 `/home/nonroot/.headroom/config`
- **本地遥测**：`HEADROOM_TELEMETRY=on` 启用进程内 Dashboard、统计和指标
- **匿名 Beacon**：`HEADROOM_BEACON=off` 关闭对外用量摘要
- **压缩引擎**：`HEADROOM_DISABLE_KOMPRESS=1` 使用结构化 SmartCrusher 压缩，保持 CPU 和内存配置可预测
- **远程压缩**：`HEADROOM_COMPRESS_ALLOW_REMOTE=1` 通过受 Token 保护的网关开放 `/v1/compress`
- **节省配置**：`HEADROOM_SAVINGS_PROFILE=balanced`
- **供应商访问**：`/v1/chat/completions`、`/v1/responses` 和 `/v1/messages` 将调用方的供应商凭据转发到上游
- **Dashboard 路由**：`/dashboard`、`/stats`、`/stats-lifetime`、`/metrics` 和根路径跳转
- **Ingress 限制**：32m 请求体，300 秒代理发送和读取超时
- **持久化**：工作区卷在 Pod 替换和模板升级后保留

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Headroom 代理 | 100m | 1 | 102Mi | 1024Mi | 共享 1Gi |
| Dashboard sidecar | 50m | 200m | 12Mi | 128Mi | 无 |
| 持久卷 | - | - | - | - | 1Gi |

最终测试部署达到 `2/2 Ready`，重启次数为零。结构化 JSON 请求从 `2884` 个 Token 压缩到 `2060` 个，节省 `824` 个 Token，压缩比为 `0.7142857`；`FATAL` 标记保留在输出中。Dashboard 记录节省 `824` 个 Token，约占输入量的 `28.6%`。空闲运行时，Headroom 容器约使用 `350-372Mi` 内存和 `5m` CPU；sidecar 约使用 `25-34Mi` 和 `1m`。

## 为什么在 Sealos 上部署 Headroom？

- **一键部署压缩网关**：同时创建代理、Dashboard、HTTPS 路由、Token 门禁和持久化工作区。
- **私有上下文处理**：压缩在工作区内完成，模板关闭匿名 Beacon。
- **供应商选择灵活**：使用客户端凭据连接 OpenAI 兼容接口、Anthropic、OpenRouter 或自托管上游。
- **持久化节省历史**：Pod 替换后继续保留生命周期总量和工作区状态。
- **运维可见性**：在 Sealos Canvas 中查看健康、日志、CPU、内存、存储和 Prometheus 指标。
- **资源可控**：从实测配置起步，在流量增长时调整 CPU、内存或存储。
- **按量扩容**：根据客户端数量和负载大小调整部署容量。

## 部署指南

1. 打开 [Headroom 模板](https://sealos.io/products/app-store/headroom)，点击 **Deploy Now**。
2. 为 `proxy_token` 输入一个足够长的随机值，使用字母、数字、点、下划线或连字符。
3. 保留自动生成的应用名称和域名，检查 1Gi 工作区卷，然后启动部署。
4. 等待 2-3 分钟，直到 StatefulSet、PVC、Service、Ingress 和 TLS 证书就绪。
5. 打开生成的地址，根路径会跳转到 `/dashboard`；同一域名下可使用 `/stats`、`/stats-lifetime`、`/metrics` 和 `/health`。
6. 将 OpenAI 兼容客户端的 Base URL 设置为 `https://<生成域名>/v1`，供应商密钥放在 `Authorization`，代理 Token 放在 `X-Headroom-Proxy-Token`。
7. 将 Anthropic 客户端的 Base URL 设置为 `https://<生成域名>`，供应商密钥放在 `x-api-key`，代理 Token 放在 `X-Headroom-Proxy-Token`。
8. 需要本地压缩且不调用供应商时，向 `POST /v1/compress` 发送带 `model` 和 `messages` 的请求，并携带代理 Token。

### 登录与访问

Dashboard 使用生成的 HTTPS 域名，入口为 `/dashboard`。Dashboard 和统计页面在该域名上公开访问；当部署元数据敏感时，请增加外部访问控制层。

来自 Pod 外部的每个 `/v1` API 请求都需要部署 Token。本地压缩端点接受 `Authorization: Bearer <proxy_token>` 或 `X-Headroom-Proxy-Token: <proxy_token>`。供应商透传请求将供应商凭据放在供应商标准 Header 中，将代理 Token 放在 `X-Headroom-Proxy-Token`，两类凭据保持独立。

轮换 Token 时，更新 StatefulSet 中的 `HEADROOM_PROXY_TOKEN` 和 `${{ defaults.app_name }}` ConfigMap 中的对应 Header 值，然后重启 StatefulSet。随后更新所有客户端的 Token。

## 使用 Headroom

Dashboard 显示当前请求数、缓存请求数、Token 节省、生命周期节省和最近供应商活动。`/stats` 返回供自动化使用的 JSON，`/stats-lifetime` 返回持久化计数器，`/metrics` 返回 Prometheus 文本。

压缩工具输出且不调用供应商：

```bash
curl https://<生成域名>/v1/compress \
  -H "Authorization: Bearer <proxy-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gpt-4o",
    "messages": [
      {
        "role": "tool",
        "content": "{\"status\":\"ok\",\"message\":\"repeated log line\"}"
      }
    ]
  }'
```

响应包含 `tokens_before`、`tokens_after`、`tokens_saved`、`compression_ratio` 和 `transforms_applied`。`model` 字段用于选择 Tokenizer 和上下文上限，请填写客户端实际调用的模型名称。

携带供应商密钥和代理 Token 转发 OpenAI 请求：

```bash
curl https://<生成域名>/v1/chat/completions \
  -H "Authorization: Bearer <provider-key>" \
  -H "X-Headroom-Proxy-Token: <proxy-token>" \
  -H "Content-Type: application/json" \
  -d '{"model":"gpt-4o","messages":[{"role":"user","content":"Summarize this log."}]}'
```

供应商流量需要 Pod 具备出站 HTTPS 访问。代理会转发供应商凭据，并将压缩结果记录到 Dashboard 和指标中。

## 扩缩容

本模板运行一个 StatefulSet 副本，因为工作区使用 ReadWriteOnce 卷，压缩管线保留进程内状态。支持的扩缩容路径是纵向调整：当压缩延迟或并发请求持续触发 CPU 限流时提高 Headroom 容器 CPU 限制；当大型负载、日志或缓存接近 `1024Mi` 时提高内存限制。

sidecar 保持在实测的 `200m` CPU 和 `128Mi` 内存配置内。仅当 Dashboard 流量或大型响应页面需要更多余量时提高其限制。日志、缓存和节省历史增长时，在 Sealos 资源卡片中扩容 1Gi 工作区卷。

运行多个应用副本需要共享工作区存储和共享压缩或会话状态。当前模板提供经过验证的单副本模型，使用一个 Service 和一个公网域名。

## 故障排查

### API 请求返回 401

确认请求包含 `Authorization: Bearer <proxy_token>` 或 `X-Headroom-Proxy-Token: <proxy_token>`。当客户端在 `Authorization` 中携带供应商密钥时，使用 `X-Headroom-Proxy-Token` 传递代理 Token。Token 轮换后，确认 StatefulSet 和 Nginx ConfigMap 中的值一致。

### Dashboard 返回 502 或 503

确认两个容器均为 Ready。sidecar 转发到 `127.0.0.1:8787`，Headroom 容器需要先通过 `/health`。在 Sealos Canvas 中检查 Headroom 启动日志、PVC 状态和 sidecar 就绪状态。

### 供应商请求返回 401 或 404

按供应商要求将密钥放在对应 Header 中，并将代理 Token 放在 `X-Headroom-Proxy-Token`。检查 Base URL：OpenAI 兼容客户端使用 `/v1`，Anthropic 客户端使用域名根路径。确认 Pod 可以通过 HTTPS 访问供应商 API。

### 压缩显示零节省

Headroom 默认保护用户消息，重点压缩工具、助手、JSON、日志、代码和结构化内容。发送真实的工具或 JSON 负载，并检查 `compression_ratio` 和 `transforms_applied`。Dashboard 记录代理处理过的请求；已经包含压缩内容的请求可以正常返回 `tokens_saved: 0`。

### 工作区存储占满

检查 `vn-homevn-nonrootvn-headroom` PVC 用量。在 Sealos 资源卡片中扩容卷，清理过期日志或缓存，并在替换 Pod 时保留工作区卷。

### 获取帮助

- [Headroom 代理文档](https://docs.headroomlabs.ai/docs/proxy)
- [Headroom 安全模型](https://docs.headroomlabs.ai/docs/security-model)
- [Headroom 故障排查](https://docs.headroomlabs.ai/docs/troubleshooting)
- [Headroom GitHub Issues](https://github.com/headroomlabs-ai/headroom/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Headroom 使用 [Apache License 2.0](https://github.com/headroomlabs-ai/headroom/blob/main/LICENSE) 授权。本模板是独立的 Sealos 部署定义，并遵循 templates 仓库的许可证。
