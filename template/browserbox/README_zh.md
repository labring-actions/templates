# 在 Sealos 上部署和托管 BrowserBox

BrowserBox 是一款商业远程浏览器隔离软件，在容器内运行 Chromium，并通过 HTTPS 将渲染画面、音频、文档预览与 DevTools 串流到本地浏览器。本模板以单副本持久化、自带许可证（BYOL）方式在 Sealos Cloud 上部署 BrowserBox `21.1.10`。

![BrowserBox 隔离浏览器界面](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/browserbox/website-screenshot.webp)

## 关于托管 BrowserBox

BrowserBox 将不受信任的网页浏览、扩展、下载与 DevTools 隔离在远程 Pod 中执行，避免终端设备直接接触外部网页代码。容器内部 Nginx 监听端口 `8080`，按四个独立的 HTTPS 来源域名（`main`、`audio`、`docs`、`devtools`）分发流量，使文档预览与远程调试和主界面保持隔离。

BrowserBox 属于商业 BYOL 软件，并非无限制的开源免费镜像。部署前需从 [BrowserBox](https://browserbox.io/go/cat-sealos?to=truenas) 获取商业许可证密钥或 7 天评估密钥，并在阅读 DOSAYGO 条款与 BrowserBox 许可证后将 `accept_agreement` 显式设为 `"true"`；若保持 `"false"`，容器会以退出码 `2` 安全退出。

本模板会创建保存许可证密钥与可选登录令牌的 Secret、挂载 `/home/bbuser` 持久卷（默认 `10Gi`）的单副本 StatefulSet、ClusterIP Service、对应四个来源域名的 HTTPS Ingress 以及 Sealos App 桌面入口。

## 常见使用场景

- **企业隔离浏览**：让团队在远程容器中打开外部站点与未知链接，避免第三方脚本或下载文件直接落到办公终端。
- **高风险文档预览**：在隔离的 `docs` 子域名中查看 PDF 与邮件附件，无需在本地打开文件。
- **远程 DevTools 调试**：在浏览器标签页中直接连接隔离会话的 Chromium DevTools 进行排障。
- **持久化浏览器配置**：借助 `/home/bbuser` 持久卷跨 Pod 重启保留书签、扩展与会话状态。

## BrowserBox 托管依赖

BrowserBox 容器镜像自带运行所需的完整组件，无需额外数据库。Pod 至少需要 4 GiB 内存以稳定运行 Chromium、四个支持 WebSocket 的 Sealos HTTPS Ingress 域名，以及有效的商业或 7 天评估许可证密钥。

### 部署依赖

- [BrowserBox 官方网站](https://browserbox.io) - 产品说明、商业授权与 7 天评估申请
- [BrowserBox GitHub 仓库](https://github.com/BrowserBox/BrowserBox) - 公开仓库、发行说明与文档
- [BrowserBox 许可证](https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md) - 商业软件许可条款
- [DOSAYGO 服务条款](https://dosaygo.com/terms.txt) - 启用 `accept_agreement="true"` 前需阅读并同意的条款
- [Sealos 文档](https://sealos.io/docs) - Kubernetes、存储与 Ingress 配置指南

## 实现细节

**架构组件：**

- **许可证 Secret**：保存 `license.key`（只读挂载至 `/run/browserbox-secrets/license.key`）以及可选的 `login-token`（注入 `LOGIN_TOKEN`）。
- **BrowserBox StatefulSet**：单副本运行 `ghcr.io/browserbox/browserbox:21.1.10@sha256:dea4940c2262fd9700903d8d89407ecd088e765731684e4943333a637f883084`，配置 `PORT=8080`、`BBX_TLS_MODE=external` 与 `BBX_SUDOLESS=true`。
- **初始化容器（`seed-home`）**：在空持久卷首次挂载时复制 `/home/bbuser` 初始目录（含 `/home/bbuser/.config/dosaygo/bbpro/chai` 文档预览资源）并设置 `1000:1000` 属主。
- **持久卷（`vn-homevn-bbuser`）**：`ReadWriteOnce` 持久卷（默认 `10Gi`），挂载至 `/home/bbuser` 以持久化配置文件与首次生成的 `login.link`。
- **Service 与四路 Ingress**：ClusterIP `8080` 端口配合四个单级子域名 HTTPS Ingress（`main`、`-audio`、`-docs`、`-devtools`），配置 `3600s` WebSocket 超时与 `100m` 上传限制。
- **Sealos App 入口**：从 Sealos 桌面直接打开主浏览器入口。

**配置：**

- **镜像与摘要**：`ghcr.io/browserbox/browserbox:21.1.10@sha256:dea4940c2262fd9700903d8d89407ecd088e765731684e4943333a637f883084`，拉取策略为 `IfNotPresent`。
- **端口与 TLS**：内部 Nginx 监听 `8080`（`BBX_TLS_MODE=external`），由 Sealos Ingress 为 `BBX_SERVICE_HOSTS` 中的四个域名终结 TLS。
- **无 sudo 与容器 `/dev/shm` 模式**：`BBX_SUDOLESS=true` 跳过特权优先级调整；模板不配置 `emptyDir`，BrowserBox 在容器环境下自动启用 `--disable-dev-shm-usage`。
- **商业 BYOL 输入项**：`license_key`（必填）、`accept_agreement`（默认 `"false"`，阅读条款后改为 `"true"`）、`login_token`（可选 32-128 位十六进制令牌）、`volume_size`（默认 `"10"` GiB）。
- **健康探针**：启动、就绪与存活探针均通过 `runuser -u bbuser -- /usr/local/bin/bbx-container-health` 执行，避免无 Host 头的 HTTP 探针收到 `421`。
- **服务账号**：`automountServiceAccountToken` 设为 `false`，优雅终止宽限期为 `300s`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| BrowserBox | 500m | 2000m | 2Gi | 4Gi | 10Gi（可调） |
| seed-home 初始化容器 | 100m | 500m | 128Mi | 256Mi | 与 BrowserBox 共享 |

上表对应 `index.yaml` 中为 Chromium 负载配置的 StatefulSet 资源请求与上限（建议内存上限不少于 4 GiB）。

## 为什么在 Sealos 上部署 BrowserBox？

Sealos 是构建在 Kubernetes 之上的 AI 云操作系统，将应用部署、Ingress 路由、持久存储与日常运维集成在一个界面中。在 Sealos 上部署 BrowserBox 可以获得：

- **一键部署**：从应用商店直接创建完整模板，无需手工编写多域名 Ingress 与 Secret 清单。
- **托管通配符 HTTPS**：自动为 `main`、`audio`、`docs`、`devtools` 四个来源分配公网域名与 TLS 证书。
- **持久化会话目录**：在受管 Kubernetes 存储卷中保留浏览器配置、文档查看器资源与登录链接。
- **按量计费与资源卡片**：按实际资源规格计费，可直接在 Canvas 资源卡片中调整 CPU 与内存配额。
- **Canvas 可视化运维与 AI 对话框**：在 Canvas 中集中查看 Pod、Secret、PVC、Ingress 与容器日志，或通过 AI 对话框调整配置。

## 部署指南

1. 打开 Sealos 应用商店中的 [BrowserBox 模板](https://sealos.io/products/app-store/browserbox) 并点击 **Deploy Now**（立即部署）。
2. 填写商业或 7 天评估 `license_key`，阅读 DOSAYGO 条款与 BrowserBox 许可证后将 `accept_agreement` 设为 `true`，按需设置 `login_token` 或 `volume_size` 并提交。
3. 等待约 2-3 分钟完成镜像拉取、`seed-home` 初始化与健康检查；资源就绪后 Sealos 会自动打开 Canvas。
4. 若未预先填写 `login_token`，在 Canvas 终端中执行 `cat /home/bbuser/.config/dosaygo/bbpro/login.link` 获取首次登录链接，随后将其输出的完整 URL 粘贴到浏览器地址栏中打开。

## 登录与访问

BrowserBox 使用 `LOGIN_TOKEN` 控制会话访问。

- **未填写 `login_token` 时**：首次启动后，`bbx setup` 会自动生成随机十六进制令牌，并将完整登录 URL 写入 `/home/bbuser/.config/dosaygo/bbpro/login.link`，可在 Canvas 终端中读取。
- **已填写 `login_token` 时**：打开 App 入口 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 并附加 `?token=<your-login-token>` 参数即可进入会话。
- **轮换凭据**：更新模板 Secret（`${{ defaults.app_name }}`）中的 `login-token` 并重启 StatefulSet Pod 即可生效。

## 扩缩容

BrowserBox 以单副本 StatefulSet（`minReplicas: 1`、`maxReplicas: 1`）运行，并绑定挂载在 `/home/bbuser` 的 `ReadWriteOnce` 持久卷，不支持多副本横向共享同一用户目录。

若同时打开较多标签页导致负载升高，请在 Sealos Canvas 中通过 StatefulSet 资源卡片纵向提升 CPU 与内存上限（内存保持不低于 `4Gi`）。如需扩大下载或配置文件空间，可在部署前调高 `volume_size`，或在支持扩容的存储类上扩展 `vn-homevn-bbuser` PVC。

## 故障排查

### 启动时容器以退出码 2 退出

BrowserBox 要求用户显式同意条款后才能运行。当 `accept_agreement` 仍为 `"false"` 时，`BBX_TEST_AGREEMENT=false` 会使容器以退出码 `2` 退出。

请阅读 https://dosaygo.com/terms.txt 与 https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md，在 Canvas 中将 StatefulSet 环境变量 `BBX_TEST_AGREEMENT` 修改为 `"true"` 并重启 Pod。

### 许可证校验或地区合规筛查失败

在 Sealos Canvas 中查看容器日志。确认 `${{ defaults.app_name }}` Secret 中的 `license.key` 为 https://browserbox.io/go/cat-sealos?to=truenas 提供的有效 8 组字符密钥且不含多余换行或空格；同时需注意商业许可证校验受出口与合规筛查限制，请使用受支持的全球区域集群（如 `os.sealos.io`）。

### Pod 反复重启且日志出现 `could not build server_names_hash`（BrowserBox 21.1.2 及更早版本）

BrowserBox 21.1.2 及更早版本在主机名超过 46 个字符时，内部 Nginx 无法启动。本模板使用 21.1.10，不会因主机名过长而停止。若您把镜像改回 21.1.2 或更早版本，请改用 21.1.10 及以后的版本，或使用更短的集群域名。

### 页面返回 HTTP 421 或音频/文档子页面无法加载

BrowserBox 内部 Nginx 会拒绝未列入 `BBX_SERVICE_HOSTS` 的 `Host` 请求头并返回 HTTP `421`。请确认四个 Ingress（主入口、`-audio`、`-docs`、`-devtools`）均已创建、指向 `8080` 端口且配置了有效的 TLS 证书。

### 获取帮助

- [BrowserBox 官网与评估申请](https://browserbox.io/go/cat-sealos?to=truenas)
- [BrowserBox GitHub 问题跟踪](https://github.com/BrowserBox/BrowserBox/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

BrowserBox（`ghcr.io/browserbox/browserbox:21.1.10`）为商业软件，受 [BrowserBox 许可证](https://github.com/BrowserBox/BrowserBox/blob/main/LICENSE.md) 与 [DOSAYGO 条款](https://dosaygo.com/terms.txt) 约束，运行容器需要有效商业或 7 天评估密钥。本 Sealos 模板文件（`index.yaml` 与说明文档）遵循模板仓库许可证发布。
