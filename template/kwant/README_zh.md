# 在 Sealos 上部署和托管 kwant

kwant 是开源（AGPL-3.0）的自托管 AI 机器人团队，打包为单个 Rust 二进制文件并使用 SQLite，是 Grok Bot、Claude Duet 和 OpenAI Dots 的自托管替代方案。本 Sealos 模板运行 kwant 0.12.36，提供持久化数据卷和公网 HTTPS 地址。

![kwant 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/kwant/website-screenshot.webp)

## 关于 kwant 托管

kwant 让一组 AI 机器人运行在你自己的服务器上。机器人之间通过 @提及 交接任务，按计划执行定时任务，调用 MCP 工具，并在高风险步骤前请求你的批准。相互隔离的空间让工作账号和个人账号互不干扰。机器人可以使用本地 Ollama 模型或你已有的 AI 账号，当某个账号达到用量上限时，kwant 会自动切换到下一个账号。

本模板运行一个 StatefulSet，使用官方 `ghcr.io/alexsergivan/kwnt:0.12.36` 镜像。kwant 监听 `8799` 端口，挂载到 `/data` 的 2Gi 卷保存 SQLite 数据库、机器人、聊天记录和设置。ClusterIP Service 发布 `80` 端口，Sealos Ingress 通过 HTTPS 开放应用。

容器以 UID 和 GID `10001` 运行，数据卷对该用户组可写。健康检查使用 kwant 的 `/api/health` 接口。首次打开网页界面时，需要输入部署时填写的登录令牌。

## 常见使用场景

- **个人 AI 团队**：维护一小组记住你项目的机器人，让它们相互交接工作。
- **工作与个人空间**：用隔离的空间把公司 AI 账号和你自己的模型分开。
- **定时任务**：按计划运行每日摘要、监控和检查，无需一直开着笔记本。
- **本地模型**：让机器人使用你自己托管的 Ollama 服务，提示词留在自己的基础设施上。
- **审批关卡**：机器人准备好改动后，等待人工决定再执行有风险的步骤。

## kwant 托管依赖

模板包含 kwant StatefulSet、持久化数据卷、Service、HTTPS Ingress 和 Sealos App 入口。AI 服务账号、API Key、Telegram 机器人和 MCP 服务器是可选扩展，部署后在 kwant 内配置。

### 部署依赖

- [kwant 官网](https://kwant.si/) - 产品介绍和安装指南
- [kwant GitHub 仓库](https://github.com/alexsergivan/kwant) - 源码、发布版本和问题追踪
- [kwant 容器镜像](https://github.com/alexsergivan/kwant/pkgs/container/kwnt) - 本模板使用的镜像
- [kwant 安装文档](https://kwant.si/docs/install) - 自托管方式和环境变量

## 实现细节

**架构组件：**

- **kwant StatefulSet**：单副本运行 `ghcr.io/alexsergivan/kwnt:0.12.36`，监听 `8799` 端口。
- **数据卷**：2Gi 卷挂载到 `/data`，保存 SQLite 数据库、机器人、聊天记录和设置。
- **Service**：ClusterIP 的 `80` 端口转发到 kwant HTTP 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，代理超时 3600 秒以支持长连接。
- **App 入口**：从 Sealos 桌面直接打开 kwant。

**配置：**

- **镜像**：`ghcr.io/alexsergivan/kwnt:0.12.36`
- **容器端口**：`8799`
- **数据目录**：`/data`（`HOME` 为 `/data/home`）
- **登录令牌**：`KWNT_API_TOKEN`，来自部署时的输入
- **允许的来源**：`KWNT_ALLOWED_ORIGINS`，设置为生成的 HTTPS 地址
- **健康检查**：对 `/api/health` 执行 HTTP 启动、就绪和存活探针
- **用户**：以 UID 和 GID `10001` 运行

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| kwant | 50m | 500m | 64Mi | 512Mi | 2Gi |

## 为什么在 Sealos 上部署 kwant？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面中。在 Sealos 上部署 kwant 可以获得：

- **一键部署**：无需手写 StatefulSet 和 Ingress 资源即可启动 kwant。
- **自动 HTTPS**：获得托管公网域名和 TLS 证书。
- **持久化数据**：机器人、聊天记录和设置保存在独立数据卷。
- **常驻定时任务**：定时任务无需你的笔记本在线即可持续运行。
- **使用自己的账号**：可使用 API Key、已有 AI 账号或本地 Ollama 服务。
- **Sealos 运维**：在 Canvas 中查看 StatefulSet、日志和资源使用情况。

## 部署指南

1. 打开 [kwant 模板](https://sealos.io/products/app-store/kwant) 并点击 **立即部署**。
2. 输入至少 16 个字符的登录令牌，并妥善保存。
3. 检查生成的应用名称和域名，确认资源规格后开始部署。
4. 等待部署完成，通常需要 2-3 分钟。可在 Canvas 中查看 StatefulSet 和数据卷状态。
5. 打开公网地址，在登录页粘贴你的登录令牌。
6. 在 kwant 中添加 AI 账号或 API Key，开始第一次提问。

## 使用 kwant

- 在设置中添加 AI 账号：API Key、已有登录，或你自己的 OpenAI/Anthropic 兼容服务。
- 创建空间，把工作机器人和个人机器人分开。
- 用 `@名称` 提及机器人，把任务交给它。
- 添加定时任务，例如每日摘要。
- 连接 MCP 工具，并在高风险步骤执行前审阅审批请求。

## 扩缩容

请将 kwant 作为单副本运行。数据卷使用 ReadWriteOnce 访问模式，且 kwant 的状态保存在单个 SQLite 数据库中，多个副本无法共享状态。如果机器人处理较大的项目，可以在 Canvas 中提高 CPU 和内存上限、扩容数据卷，并定期对 `/data` 做集群外备份。

## 故障排查

### 登录页拒绝我的令牌

请使用部署时填写的完整令牌。可以在 Canvas 中查看 kwant StatefulSet 的 `KWNT_API_TOKEN` 环境变量。修改后请重启 Pod。

### 页面能打开但实时连接失败

确认 `KWNT_ALLOWED_ORIGINS` 与你打开的公网 HTTPS 地址一致。如果绑定了自定义域名，请把该值改为新地址并重启 Pod。

### Pod 一直处于 Pending

检查命名空间是否有 2Gi 可用存储，并在 Canvas 中查看 Pod 事件，确认是否存在数据卷绑定或调度错误。

### 机器人无法访问本地模型

确认 Ollama 或 OpenAI 兼容服务可以从集群访问，并在 kwant 的账号设置中填写其公网或集群内地址。

### 获取帮助

- [kwant 文档](https://kwant.si/docs/install)
- [kwant GitHub 问题](https://github.com/alexsergivan/kwant/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

kwant 使用 [AGPL-3.0 License](https://github.com/alexsergivan/kwant/blob/main/LICENSE) 许可证。本 Sealos 模板遵循 templates 仓库许可证。
