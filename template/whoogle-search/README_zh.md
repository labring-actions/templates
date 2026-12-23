# 在 Sealos 上部署和托管 Whoogle Search

Whoogle Search 是自托管、无广告、注重隐私的元搜索引擎，无需客户端 JavaScript，并支持可选的 HTTP Basic Auth 访问保护。本 Sealos 模板以无状态 Deployment 形式运行固定版本 `1.2.4` 的 GHCR 镜像，由平台自动提供公网 HTTPS。

![Whoogle Search 网页界面截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/whoogle-search/website-screenshot.webp)

## 托管说明

本部署创建单个单副本 Deployment（运行 `ghcr.io/benbusby/whoogle-search:1.2.4`）、一个 ClusterIP Service、一个 TLS Ingress 与一个 Sealos 应用入口。模板通过 `WHOOGLE_TOR_SERVICE=0` 关闭内置 Tor 进程，使容器在非 root 与零额外 capability 条件下稳定运行，同时设置 `HTTPS_ONLY=1` 匹配平台托管的 TLS 域名。

Sealos 线上实测确认：Pod 在 24 秒内零重启就绪，`/healthz` 返回 HTTP `200`，`/` 返回 HTTP `200`，未知路径返回 HTTP `404`，英文搜索首页与 **Configuration** 设置面板在浏览器中正常渲染，响应头启用了 HSTS 与严格 CSP 策略。

## 常见使用场景

- **私人无追踪搜索**：避免第三方 Cookie、追踪器、广告与 AMP 跳转。
- **团队内部搜索门户**：通过可选的 `whoogle_user` 与 `whoogle_pass` 输入项启用 HTTP Basic Auth 保护。
- **轻量无 JS 浏览**：在纯文本、移动端与高隐私配置浏览器中直接可用。
- **自定义隐私前端偏好**：在网页中配置国家/地区、界面语言、安全搜索与屏蔽站点列表。

## Whoogle Search 部署依赖

- 可调度单个无状态 Deployment（上限 `1` CPU / `128Mi`）的 Sealos 工作区。
- 集群访问上游搜索引擎的出网 HTTPS 能力（受限网络下可通过 `WHOOGLE_PROXY_TYPE` 与 `WHOOGLE_PROXY_LOC` 配置 HTTP/SOCKS 代理）。

### 部署相关链接

- [Whoogle Search GitHub 仓库](https://github.com/benbusby/whoogle-search)：源码、文档与环境变量说明。
- [Whoogle Search v1.2.4 Compose 文件](https://github.com/benbusby/whoogle-search/blob/v1.2.4/docker-compose.yml)：上游容器运行契约。
- [Whoogle Search GitHub 问题反馈](https://github.com/benbusby/whoogle-search/issues)：上游缺陷报告与排查。

## 实现细节

**架构组件：**

- **Template CR（`Template/whoogle-search`）**：定义元数据、图标、截图、README 链接、`tool` 分类、自动生成的 `app_name` 与 `app_host`，以及可选的 `whoogle_user` / `whoogle_pass` Basic Auth 输入项。
- **Deployment（`${{ defaults.app_name }}`）**：单副本无状态工作负载，运行 `ghcr.io/benbusby/whoogle-search:1.2.4@sha256:6ae072238642b7e5860c8fa7f68cf06be797eb4e2278fc41d17d3b5e8a051eea`，设置 `allowPrivilegeEscalation: false` 与 `capabilities.drop: [ALL]`。
- **Service 与 Ingress**：ClusterIP Service 将 `80/tcp` 映射到容器 `5000/tcp`，根路径 TLS Ingress 启用 HTTPS 重定向与 300 秒代理超时。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：从 Launchpad 与 Canvas 打开 `https://<app_host>.<Sealos 域名>`。

**配置：**

- **镜像与端口**：`ghcr.io/benbusby/whoogle-search:1.2.4@sha256:6ae072238642b7e5860c8fa7f68cf06be797eb4e2278fc41d17d3b5e8a051eea`，监听 `5000/tcp`（`EXPOSE_PORT=5000`）。
- **运行开关**：`WHOOGLE_TOR_SERVICE=0`（跳过本地 Tor 守护进程）与 `HTTPS_ONLY=1`。
- **可选认证**：`whoogle_user` 与 `whoogle_pass` 映射到 `WHOOGLE_USER` 与 `WHOOGLE_PASS`，默认留空开放访问。
- **健康探针**：启动探针（`5s`）、就绪探针（`10s`）与存活探针（`30s`）请求 `http` 端口的 `GET /healthz`。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Whoogle Search Deployment | 100m | 1 | 12Mi | 128Mi | 无状态 |

Sealos 线上调优初始使用 `500m / 256Mi`，启动与请求期间出现 `40/95` 个限流 CFS 周期。调整至 `1` CPU / `128Mi`（请求 `100m / 12Mi`）后，冷启动限流降至 `3/34` 个周期（累计 `15ms`），内存占用 `54.8MiB`（`57421824` 字节），零 OOM、零重启。

## 为什么在 Sealos 上部署 Whoogle Search？

- **一键部署**：在 [Sealos](https://sealos.io) 通过单个模板发布带托管 TLS 的 Whoogle Search。
- **非特权加固运行**：移除全部 Linux capabilities 并禁止提权。
- **零数据库负担**：无状态 Deployment 占用极低、启动迅速。
- **内置 Basic Auth 输入项**：部署时直接填写用户名和密码即可保护私有实例。
- **按量付费弹性扩容**：从 `100m / 12Mi` 请求起步，需要时在 Canvas 中直接调整。

## 部署指南

1. 打开 [Whoogle Search 模板](https://sealos.io/products/app-store/whoogle-search) 并点击 **Deploy Now**。
2. 可选填写 `whoogle_user` 与 `whoogle_pass` 开启 HTTP Basic Auth，或留空以开放访问。
3. 确认自动生成的应用名与公网域名并提交部署。
4. 典型部署耗时约 2-3 分钟（镜像缓存命中后通常 30 秒内完成）。等待 Deployment 进入 `1/1 Running` 且重启次数为 `0`。
5. 从 Canvas 打开生成的 HTTPS 地址或应用卡片。
6. 确认 `/healthz` 返回 HTTP `200`，展开 **Configuration +** 按需调整语言、主题或国家/地区偏好。
7. 验证完成后及时清理不再使用的测试部署。

## 登录与访问

默认情况下（`whoogle_user` 与 `whoogle_pass` 留空），打开域名即可直接使用搜索首页。

如需密码保护，在部署时同时填写 `whoogle_user` 与 `whoogle_pass`（或在 Canvas 中更新 `WHOOGLE_USER` 与 `WHOOGLE_PASS`），浏览器访问任意路径时将弹出 HTTP Basic Auth 登录框。修改环境变量并等待滚动更新即可轮换凭据。

## 使用 Whoogle Search

在搜索框输入关键词，或点击 **Configuration +** 设置 **Country**、**Time Period**、**Interface Language**、**Search Language**、**Near**、**Block**、**Block by Title**、安全搜索及深浅主题。偏好通过签名 Cookie（`__Secure-session`、`HttpOnly`、`Secure`、`SameSite=Lax`）保存在浏览器会话中。

## 存储与持久化

Whoogle Search 完全无状态，不挂载持久化卷。用户偏好保存在客户端签名 Cookie（`__Secure-session`）中，替换或重部署 Pod 无需数据迁移。

## 扩缩容

本模板将 Whoogle Search 固定为单副本（`minReplicas: 1`、`maxReplicas: 1`），适合个人与小团队使用。并发查询上升时，请按 Sealos 资源阶梯逐档增加 CPU 与内存。如需多副本高可用，建议配合 `WHOOGLE_CONFIG_DISABLE=1` 与统一的会话密钥使用。

## 故障排查

### Bang 生成线程日志报 `httpx.ConnectError: [Errno 101] Network unreachable`

启动时后台线程 `gen_bangs_json` 会尝试拉取 DuckDuckGo bang 规则。若集群无法直连 DuckDuckGo 或上游搜索引擎，该线程会打印非致命的 `httpx.ConnectError`，首页与设置面板仍可正常打开。如需通过代理访问上游搜索，请在 Canvas 中配置 `WHOOGLE_PROXY_TYPE`（`http`、`https`、`socks4` 或 `socks5`）与 `WHOOGLE_PROXY_LOC`（`host:port`），以及可选的 `WHOOGLE_PROXY_USER` 与 `WHOOGLE_PROXY_PASS`。

### Tor 不可用

模板默认设置 `WHOOGLE_TOR_SERVICE=0` 以保持非特权运行。如需代理出网，请改用 `WHOOGLE_PROXY_TYPE` 与 `WHOOGLE_PROXY_LOC` 配置外部 HTTP/SOCKS 代理。

### 获取帮助

- [Whoogle Search GitHub 仓库](https://github.com/benbusby/whoogle-search)
- [Whoogle Search GitHub 问题反馈](https://github.com/benbusby/whoogle-search/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Whoogle Search 采用 MIT 许可证，详见 [Whoogle Search GitHub 仓库](https://github.com/benbusby/whoogle-search)。本 Sealos 模板遵循 templates 仓库的许可证。
