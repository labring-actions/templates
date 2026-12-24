# 在 Sealos 上部署和托管 MCPHub

MCPHub 是开源的 Model Context Protocol 网关与控制平面。它把 stdio、SSE、Streamable HTTP 和 OpenAPI 服务器统一到一个带认证的端点，并提供服务器管理、分组、Bearer 密钥、日志和健康监控的 Web 仪表盘。本 Sealos 模板运行 MCPHub 1.3.3，挂载 1Gi 持久卷并提供托管 HTTPS 访问。

![MCPHub 仪表盘与已连接的 MCP 服务器](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mcphub/website-screenshot.webp)

## 关于 MCPHub 托管

MCPHub 以一个 StatefulSet 运行，包含一个 Node.js 容器和一个短时 BusyBox 初始化任务。网关和仪表盘监听 `3000` 端口，配置保存在 `/app/data/mcp_settings.json`，并通过公网 HTTPS 域名暴露 `/mcp`、`/sse` 等 MCP 路由。初始化任务为非 root 运行时创建可写的 home 和包缓存目录。

容器镜像内置 Node.js 22、Python、uv/uvx、Git 和构建工具，使用 `npx` 或 `uvx` 的 stdio 服务器无需自定义镜像即可运行。首次启动会用部署时填写的密码创建 `admin` 账号，之后可在仪表盘中添加服务器、分组、用户和 Bearer 密钥。

实测中 Pod 零重启达到 Ready，冷启动的 `uvx mcp-server-fetch` 服务器约 21 秒连接成功，远程 Streamable HTTP 服务器暴露了 3 个工具，网关通过 `tools/list` 返回全部 4 个工具，工具调用返回了上游实时内容。删除 Pod 后两个服务器和 Bearer 密钥均保留。空闲资源占用约为 `49m` CPU 和 `229Mi` 内存。

## 常见使用场景

- **统一 MCP 网关**：一次连接多个 stdio 和远程 MCP 服务器，向所有客户端提供稳定端点。
- **团队 MCP 控制平面**：用分组、可见性和限定范围的 Bearer 密钥隔离不同项目的工具。
- **本地工具托管**：在集群内运行 `npx` 和 `uvx` MCP 服务器，并复用持久化包缓存。
- **远程服务器聚合**：把托管 Streamable HTTP 或 SSE 服务器与本地 stdio 工具合并到一个地址。
- **MCP 可观测性**：在一个仪表盘中查看请求活动、日志、连接健康和工具列表。

## MCPHub 托管依赖

- 一个至少具备 1Gi 内存和 1Gi 持久存储的 Sealos 工作空间。
- 访问 npm、PyPI 以及所连接远程 MCP 端点的出站网络。
- 用于访问网关的 MCP 兼容客户端，例如 Claude Code、Cursor、Cherry Studio 或 OpenWebUI。
- 调用第三方服务的上游服务器所需的 API Key。
- 默认文件模式无需外部数据库、Redis 或对象存储。

### 部署依赖

- [MCPHub 官网](https://www.mcphub.app/) - 项目介绍与在线演示
- [MCPHub 文档](https://docs.mcphub.app/) - 配置、服务器类型和客户端接入说明
- [MCPHub GitHub 仓库](https://github.com/samanhappy/mcphub) - 源码与版本发布
- [MCPHub Docker Hub 镜像](https://hub.docker.com/r/samanhappy/mcphub) - 本模板使用的官方镜像
- [Docker 部署指南](https://docs.mcphub.app/configuration/docker-setup) - 镜像变体和运行要求
- [Model Context Protocol](https://modelcontextprotocol.io/) - 协议规范与客户端生态
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **MCPHub StatefulSet**：单副本，运行网关、认证层、嵌入调度器和 React 仪表盘，监听 `3000` 端口。
- **prepare-data 初始化容器**：BusyBox 任务，每次启动前创建 `/app/data/home`、`/app/data/npm-cache` 和 `/app/data/uv-cache`。
- **数据卷**：1Gi 卷挂载到 `/app/data`，保存 `mcp_settings.json`、用户、Bearer 密钥、暂存文件和下载的运行时包。
- **Service**：ClusterIP 的 `80` 端口转发到 MCPHub HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，请求体上限 32Mi，关闭代理缓冲，使用 HTTP/1.1 上游连接，并为流式响应设置 300 秒代理超时。
- **App 入口**：打开仪表盘，未登录访客自动跳转到 `/login`。
- **MCP 端点**：`/mcp` 汇聚所有授权服务器，`/mcp/$smart` 使用智能路由，`/mcp/<server>` 对应单个服务器，`/sse` 兼容旧传输，`/<user>/mcp` 提供用户级路由。

**配置：**

- **镜像**：`samanhappy/mcphub:1.3.3`
- **HTTP 端口**：`3000`
- **Node 环境**：`NODE_ENV=production`
- **管理员用户名**：`admin`
- **管理员密码**：必填输入 `admin_password` 的值，在创建首个用户时生效
- **会话签名密钥**：自动生成的 64 位 `JWT_SECRET`，Pod 重启后保持不变
- **配置路径**：`/app/data/mcp_settings.json`
- **请求超时**：`DEFAULT_REQUEST_TIMEOUT=300000`，覆盖首次安装包和长时间工具调用
- **Home 与缓存**：`/app/data/home`、`/app/data/npm-cache`、`/app/data/uv-cache`
- **健康检查**：`GET /health`，用于启动、就绪和存活探针
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}/`
- **安全上下文**：以 UID `1000`、GID `1000` 运行，移除全部 Linux capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置
- **Ingress 请求体上限**：32Mi，并对 SSE 和 Streamable HTTP 响应关闭代理缓冲

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| MCPHub | 100m | 1 | 102Mi | 1024Mi | 1Gi |
| prepare-data（初始化） | 50m | 500m | 12Mi | 128Mi | - |

以上为实测配置。Pod 零重启达到 Ready，配置的管理员可以登录，一个 stdio 服务器和一个远程服务器连接成功，HTTPS 网关列出 4 个工具，工具调用返回上游内容，重启 Pod 后两个服务器和 Bearer 密钥均恢复。空闲资源占用约为 `49m` CPU 和 `229Mi` 内存；1Gi 内存限制为多个 stdio 运行时保留了余量。

## 为什么在 Sealos 上部署 MCPHub？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个界面提供 MCPHub 所需的计算、存储、网络和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、持久卷、Service、Ingress 和 App 入口。
- **稳定公网端点**：所有 MCP 客户端使用同一个 HTTPS 地址，并自动获得托管证书。
- **配置持久化**：服务器、用户和密钥保存在独立持久卷上，Pod 重启后仍然存在。
- **流式传输就绪**：Ingress 关闭缓冲并保持 HTTP/1.1 上游连接，适配 SSE 和 Streamable HTTP 会话。
- **资源可控**：随着 stdio 运行时增加，在资源卡片中调整 CPU 和内存。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 日志、事件和资源使用情况。

## 部署指南

1. 打开 [MCPHub 模板](https://sealos.io/products/app-store/mcphub)，点击 **Deploy Now**。
2. 为内置 `admin` 账号填写强密码。
3. 确认自动生成的应用名称，使用默认资源配置部署。
4. 等待 2-3 分钟，直到 Pod 就绪且 HTTPS 证书签发完成。
5. 打开 App 卡片，用 `admin` 登录并在首次登录后修改密码。

### 首次登录

MCPHub 首次启动使用用户名 `admin` 和 `admin_password` 输入值创建管理员。登录后打开用户菜单或 **Users** 页面修改密码。修改后的密码至少 8 位，并包含字母、数字和特殊字符。

`admin_password` 只在创建首个用户时生效，后续修改环境变量不会改变已有密码。密码丢失时，把 StatefulSet 缩容到零，备份并删除 `/app/data/mcp_settings.json`，再重新启动：MCPHub 会重建文件并用当前输入值创建 `admin` 账号。该操作会同时清除服务器、用户、分组和 Bearer 密钥，请保留备份用于恢复。

### 连接第一个服务器

在仪表盘点击 **Add** 并选择服务器类型：

- **STDIO**：运行 `npx -y @modelcontextprotocol/server-fetch` 或 `uvx mcp-server-fetch` 等命令。
- **Streamable HTTP**：填写远程端点，例如 `https://mcp.deepwiki.com/mcp`。
- **SSE**：填写旧版事件流端点。
- **OpenAPI**：指向 OpenAPI 文档，把其中的操作暴露为工具。

仪表盘会显示每个服务器处于连接中、在线、离线或禁用状态，并列出它暴露的工具、提示和资源。stdio 服务器首次启动会下载依赖到持久缓存，后续重启可以快速重连。

### 连接 MCP 客户端

在 **Settings** → **Bearer Keys** 创建 Bearer 密钥，然后让客户端连接公网网关：

```json
{
  "mcpServers": {
    "mcphub": {
      "type": "http",
      "url": "https://<your-app-host>.sealoshzh.site/mcp",
      "headers": {
        "Authorization": "Bearer mcphub_..."
      }
    }
  }
}
```

`/mcp` 汇聚密钥允许的服务器，`/mcp/<server>` 对应单个服务器，`/mcp/$smart` 使用智能路由。旧客户端可以使用 `/sse`。仪表盘还提供 `/api/tools/<server>/<tool>` 下的 OpenAPI 执行路由。

## 扩缩容

MCPHub 把配置保存在单个 JSON 文件中，卷访问模式为 ReadWriteOnce，因此本模板运行一个副本。多个 stdio 服务器同时启动或执行工具时，纵向提高 CPU 限制；大量 Node.js 或 Python 运行时保持连接时，提高内存限制。在 Deployment 资源卡片中调整资源配置，Pod 会用新值重启。

1Gi 卷同时保存配置和包缓存。旧包积累后清理 `/app/data/npm-cache` 和 `/app/data/uv-cache`，或在支持卷扩容的存储类上扩展 `vn-appvn-data` PVC。上游的数据库模式使用 PostgreSQL 支持多副本，但需要在本模板之外单独部署数据库。

## 故障排查

### STDIO 服务器一直显示连接中或首次运行时断开

`npx` 或 `uvx` 首次启动会下载依赖，耗时可能超过较短的客户端超时。本模板设置了 `DEFAULT_REQUEST_TIMEOUT=300000`；查看 Pod 日志中的 `Upstream server stderr` 行可以确认下载进度。确保 Pod 可以访问 npm 或 PyPI，等待安装完成后在仪表盘重新加载服务器。后续启动会复用 `/app/data/npm-cache` 和 `/app/data/uv-cache`。

### MCP 客户端返回 401 或工具列表为空

创建已启用的 Bearer 密钥，并通过 `Authorization: Bearer mcphub_...` 发送。Streamable HTTP 使用 `/mcp`，旧客户端才使用 `/sse`，同时确认密钥范围包含目标服务器或分组。密钥被限制在其他分组时，即使服务器状态正常也会返回空工具列表。

### SSE 会话长时间空闲后断开

Ingress 的代理读超时为 300 秒，客户端通过心跳维持 SSE 会话或在失败后重连。长时间交互优先使用 `/mcp` 的 Streamable HTTP 端点。代理缓冲已经关闭，若仍出现整段缓冲，需要检查模板之外的客户端或中间代理。

### 重新部署或删除 Instance 后配置消失

服务器、用户和密钥保存在 StatefulSet 卷上的 `/app/data/mcp_settings.json`。删除 Instance 会同时删除 PVC 及其内容。执行破坏性操作前备份该文件，并在部署存续期间保持卷绑定。

### 卷空间不足

包缓存、暂存文件和配置共享 1Gi 卷。缓存增长时清理 `/app/data/npm-cache` 和 `/app/data/uv-cache`，删除不再使用的暂存文件，然后重启 Pod。工作集超出容量时，在卷面板中扩容 `vn-appvn-data` PVC。

### Pod 因权限错误启动失败

容器以 UID `1000` 运行并设置 `fsGroup: 1000`，初始化任务负责准备可写子目录。查看 `kubectl logs <pod> -c prepare-data` 和主容器日志。卷属主不匹配或卷已满会阻止配置写入和 stdio 缓存更新。

### 获取帮助

- [MCPHub 文档](https://docs.mcphub.app/)
- [MCPHub GitHub Issues](https://github.com/samanhappy/mcphub/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

MCPHub 采用 [Apache License 2.0](https://github.com/samanhappy/mcphub/blob/main/LICENSE)。本模板是独立部署定义，与 MCPHub 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
