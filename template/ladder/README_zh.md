# 在 Sealos 上部署和托管 Ladder

Ladder 是一个自托管 HTTP 代理，用于在自有或获得授权测试的网站上验证付费墙、爬虫行为、请求头和内容分发规则。本 Sealos 模板运行 Ladder 0.0.23，启用 Basic Authentication 并加载远程规则集。

![Ladder 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/ladder/website-screenshot.webp)

## 托管 Ladder 简介

Ladder 是一个 Go HTTP 代理，提供简洁的浏览器表单和 REST 风格端点。它会抓取目标 URL，应用可选的请求与响应修改，然后返回处理后的页面。规则可以删除或改写请求头、注入代码、调整 URL，并按域名加载 YAML 规则。

本模板运行一个无状态 Deployment，监听 `8080` 端口。ClusterIP Service、HTTPS Ingress 和 Sealos 应用入口通过托管的公网域名提供代理能力。Deployment 不挂载持久卷，规则和应用状态来自镜像以及配置的远程规则集。

Basic Authentication 保护公网代理。部署输入以 `username:password` 格式设置 `USERPASS`，生成的默认密码会显示在模板输入中。所有公网实例都应保持认证开启。

## 常见使用场景

- **付费墙质量验证**：在自有网站上比较浏览器和爬虫 User-Agent 下的付费墙行为。
- **爬虫诊断**：在爬虫集成测试中比较渲染 HTML、请求头和不同客户端响应。
- **请求头研究**：检查网站对 User-Agent、Referer 和转发地址变化的响应。
- **内容分发测试**：验证不同客户端配置下的 CDN、缓存、CORS 和安全响应头行为。
- **规则集开发**：应用域名级响应规则，并在可重复的代理环境中验证输出。

## 托管 Ladder 的依赖

模板包含一个 Ladder Deployment、ClusterIP Service、HTTPS Ingress、应用入口，以及启动时对默认 Ladder 规则集的下载。客户端需要浏览器和 Basic Authentication 凭据。

### 部署依赖

- [Ladder GitHub 仓库](https://github.com/everywall/ladder) - 产品文档和源代码
- [Ladder Docker 指南](https://github.com/everywall/ladder#docker) - 官方容器启动方式
- [Ladder Docker Compose](https://github.com/everywall/ladder/blob/main/docker-compose.yaml) - 参考 Compose 拓扑
- [Ladder 规则集仓库](https://github.com/everywall/ladder-rules) - 启动时使用的默认域名规则
- [Ladder 容器镜像](https://github.com/everywall/ladder/pkgs/container/ladder) - 发布的 GHCR 镜像
- [Ladder Helm Chart](https://github.com/everywall/ladder/tree/main/helm-chart) - Kubernetes 参考部署

## 实现细节

**架构组件：**

- **Ladder Deployment**：单个无状态副本运行 `ghcr.io/everywall/ladder:v0.0.23`，监听 `8080` 端口。
- **规则引擎**：启动时加载远程 YAML 规则集，并应用匹配的请求与响应修改。
- **Basic Authentication**：通过 `USERPASS` 部署输入保护所有代理路径。
- **Service**：ClusterIP `80` 端口转发到 Ladder HTTP 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时和 30 天静态资源缓存。
- **应用入口**：从 Sealos 桌面打开 Ladder 代理表单。
- **无持久卷**：Deployment 不保留本地状态，替换实例无需迁移数据卷。

**配置：**

- **镜像**：`ghcr.io/everywall/ladder:v0.0.23`
- **Web 端口**：`8080`
- **Service 端口**：`80`
- **Basic Authentication**：必填输入 `basic_auth_credentials`，格式为 `username:password`
- **规则集**：`RULESET=https://raw.githubusercontent.com/everywall/ladder-rules/main/ruleset.yaml`
- **URL 日志**：通过 `LOG_URLS=false` 关闭
- **规则集暴露**：通过 `EXPOSE_RULESET=false` 关闭；`/ruleset` 返回 HTTP 403 `Rules Disabled`
- **域名限制**：`ALLOWED_DOMAINS` 保持为空，公网访问边界由认证保护
- **运行用户**：非 root UID/GID `65532`，移除全部 Linux 能力
- **持久化**：无 PVC 的无状态 Deployment
- **健康检查**：对 `8080` 端口发起 TCP 启动、就绪和存活探针

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ladder | 50m | 500m | 25Mi | 256Mi | 无 |

该配置通过部署和零重启验证，覆盖未认证 HTTP 401、认证后表单访问、代理 `https://example.com`、`/api/` JSON 响应和 `/raw/` HTML 获取。运行资源稳定在约 1m CPU 和 5-6Mi 内存。

## 为什么在 Sealos 上部署 Ladder

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将部署、网络、存储和运维整合在一个界面中。在 Sealos 上部署 Ladder 可以获得：

- **一键部署**：无需手工组装 Deployment、Service、Ingress 和认证层。
- **自动 HTTPS**：为代理表单和 API 路由提供托管域名和 TLS 证书。
- **访问控制**：从首个请求开始要求 Basic Authentication，并通过部署输入轮换凭据。
- **托管运行时**：Go 代理运行在具备健康探针和滚动替换处理的 Kubernetes 基础上。
- **无状态运维**：替换或扩容 Deployment 时无需迁移本地数据。
- **Sealos 运维能力**：通过 Canvas 或 Sealos AI 对话查看 Pod、日志、流量行为和资源使用。

## 部署指南

1. 打开 [Ladder 模板](https://sealos.io/products/app-store/ladder)，点击 **Deploy Now**。
2. 检查 Basic Authentication 凭据，使用 `username:password` 格式，并设置自己控制的密码。
3. 等待部署完成，通常需要 2-3 分钟。容器会在启动期间下载默认规则集。
4. 打开公网地址，在浏览器认证提示中输入 Basic Authentication 凭据。
5. 在 Ladder 表单中输入测试 URL，或将 URL 直接追加到代理域名后。
6. 使用 `/api/` 和 `/raw/` 路由获取结构化响应或原始 HTML。

## 登录与访问

公网地址会显示 realm 为 `Restricted` 的浏览器 Basic Authentication 提示。使用 `basic_auth_credentials` 中的用户名和密码；模板默认生成 `admin:<随机密码>`。

修改密码时，更新应用输入并滚动重启 Deployment。删除或修改输入后，需要完成同一轮发布才能让新凭据生效。表单、直接代理 URL、API 和原始端点的所有公网代理路由都使用这组凭据。

## 使用 Ladder

- **代理表单**：输入完整 URL 并提交表单，浏览代理后的页面。
- **直接路由**：打开 `https://<public-host>/https://www.example.com`，通过路径代理 URL。
- **API 路由**：调用 `https://<public-host>/api/https://www.example.com`，获取包含正文、请求头和响应头的 JSON 响应。
- **原始路由**：调用 `https://<public-host>/raw/https://www.example.com`，获取未包装的响应正文。
- **规则集**：容器启动时加载 `RULESET`。可以替换为自有 YAML 规则集，实现域名级请求头、URL 改写、代码注入或 FlareSolverr 路由。
- **目标限制**：添加 `ALLOWED_DOMAINS` 限制代理接受的目标。公网部署应保持 Basic Authentication 开启。

## 合规使用

Ladder 面向合法测试、研究和质量保证。请在自有或获得明确测试授权的网站上使用，并遵守目标网站条款和适用法律。许多网站会应用速率限制、机器人检测或访问控制，Ladder 无法改变这些机制。使用代表性 URL 测试，并在得出结论前检查原始响应。

## 扩缩容

模板默认运行一个无状态副本。并发代理请求增长时可以提高副本数；Deployment 不保存会话或本地数据，每个副本都可以处理任意请求。在 Sealos 资源视图中调整 CPU 和内存，并在大页面或高并发测试期间观察内存使用。

公网代理没有需要扩容的持久存储。规则和访问限制来自环境变量与远程规则集，多副本部署时应保持一致配置。

## 故障排查

### 浏览器反复要求输入用户名和密码

使用 `username:password` 格式输入凭据，并移除多余空格。确认部署输入与运行 Pod 的环境变量一致，修改凭据后重启 Deployment。

### Pod 处于 Ready，但代理请求失败

检查启动日志中的规则集下载错误。使用默认规则集时，允许访问 `raw.githubusercontent.com` 的 HTTPS 出口；也可以将 `RULESET` 切换为可访问的自定义地址。

### 目标页面返回 HTTP 403、挑战页或不完整内容

目标网站可能拒绝所选 User-Agent 或自动化流量。可以尝试 `/raw/` 和 `/api/` 路由检查响应，与普通浏览器请求比较，并且只测试获得授权的网站。高级机器人防护可能独立于 Ladder 阻断代理。

### `/ruleset` 返回 HTTP 403

模板设置 `EXPOSE_RULESET=false`，因此返回 `Rules Disabled`。私有代理应保持该值；其他可信 Ladder 实例需要共享规则集时再开启暴露。

### 公网流量访问了未授权目标

将 `ALLOWED_DOMAINS` 设置为测试计划使用的域名，并轮换 Basic Authentication 密码。域名限制和认证共同构成公网访问边界。

### 大页面或慢上游超时

Ingress 为代理读写配置了 300 秒超时。慢速授权目标可以继续提高相关注解，大响应带来内存压力时可以提高 Ladder 内存上限。

### 获取帮助

- [Ladder 文档](https://github.com/everywall/ladder)
- [Ladder 规则集仓库](https://github.com/everywall/ladder-rules)
- [Ladder GitHub Issues](https://github.com/everywall/ladder/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Ladder 基于 [GNU General Public License v3.0](https://github.com/everywall/ladder/blob/main/LICENSE)发布。本 Sealos 模板遵循 templates 仓库的许可证。
