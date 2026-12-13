# 在 Sealos 上部署和托管 Crucix

Crucix 是一个自托管情报终端，并行查询 29 个开源数据源，把卫星火点、冲突事件、市场、航运咽喉、辐射读数、轨道活动和新闻聚合到一个实时仪表盘。本 Sealos 模板运行官方 Crucix 2.0 镜像，提供持久化扫描历史、公网 HTTPS 入口、SSE 实时更新和实测资源规格。

![Crucix 情报仪表盘](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/crucix/website-screenshot.webp)

## 关于 Crucix 托管

Crucix 由 Node.js Express 服务、进程内情报扫描、带 WebGL 地球的浏览器仪表盘和本地记忆存储组成。服务并行查询全部已配置数据源，把原始结果保存到 `/app/runs/latest.json`，合成仪表盘数据，比较上一轮扫描的变化，再通过 Server-Sent Events 推送给所有在线浏览器。

本模板创建 1 个 Crucix StatefulSet、1 个挂载到 `/app/runs` 的 1Gi ReadWriteOnce 卷、1 个 ClusterIP Service、1 个根路径 HTTPS Ingress 和 1 个 Sealos App 入口。持久卷保存扫描结果、热/冷记忆文件和告警历史，Pod 重建后仍可继续使用。服务监听 `3117` 端口，Ingress 通过自动生成的 `*.sealoshzh.site` 域名和 TLS 对外提供访问。

上游仪表盘没有账户系统。任何能访问公网 URL 的访客都可以查看情报数据、切换区域、修改视觉模式并打开信号说明。数据敏感时请保持路由私有，在 Ingress 前增加访问控制，或在分析结束后删除部署。

## 常见使用场景

- **OSINT 监控**：在一个工作区跟踪冲突事件、军事活动、热异常、航运咽喉和核设施读数。
- **市场与宏观研究**：把股票、加密资产、能源、金属、利率、通胀和就业指标与地缘信号结合。
- **新闻与研究支持**：查看带时间戳和变化对比的地理定位新闻、RSS 标题和社交情报流。
- **应急态势感知**：跟踪卫星火点、辐射读数、健康告警和互联网中断信号。
- **个人情报归档**：把扫描历史和热/冷记忆保存在 Sealos 持久存储中，便于后续比较。

## Crucix 托管依赖

模板提供 Crucix StatefulSet、1 个持久卷、Service、HTTPS Ingress、App 入口、健康探针和受限安全上下文。你需要一个 Sealos 命名空间，配额覆盖 1 个 Pod、`500m` CPU、`1024Mi` 内存和 `1Gi` 持久存储。

Crucix 需要访问公共数据提供商的出站 HTTPS。核心数据源包括市场行情、卫星跟踪、辐射监测、天气、冲突数据和新闻源。部分可选数据源需要免费 API Key，可选 LLM 层需要对应提供商凭证。

### 部署依赖

- [Crucix GitHub 仓库](https://github.com/calesthio/Crucix) - 源码、架构说明、数据源目录和运行指南
- [Crucix 官方网站](https://www.crucix.live/) - 产品官网和在线演示参考
- [Crucix Dockerfile](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/Dockerfile) - 已发布容器使用的 Node.js 22 镜像构建文件
- [Crucix Docker Compose 文件](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/docker-compose.yml) - 端口、环境文件和 `/app/runs` 卷定义
- [Crucix 环境变量模板](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/.env.example) - 数据源、LLM、Telegram 和 Discord 变量
- [Crucix 容器包](https://github.com/users/calesthio/packages/container/package/crucix) - 项目发布的 GHCR 镜像
- [Crucix API Key 指南](https://github.com/calesthio/Crucix#api-keys-setup) - 可选数据提供商的注册入口
- [Crucix GitHub Issues](https://github.com/calesthio/Crucix/issues) - 上游支持和已知问题
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **Crucix StatefulSet**：1 个副本，包含 1 个应用容器和 1 个 ReadWriteOnce 卷。
- **Express 应用容器**：运行 `node server.mjs`，提供仪表盘、JSON 与语言 API，并通过 `/events` 推送实时更新。
- **情报扫描引擎**：使用 `Promise.allSettled` 并行查询 29 个数据源，容忍单源失败，并在 `meta` 中记录成功数量。
- **合成与变化引擎**：把原始响应转换成仪表盘模型，与热记忆比较，输出新增、升级和降级信号。
- **`vn-appvn-runs` 卷**：挂载到 `/app/runs` 的 1Gi 卷，保存 `latest.json`、`memory/hot.json`、冷快照、告警状态和重启后使用的本地缓存。
- **Service**：ClusterIP Service 把 `80` 端口映射到名为 `http` 的容器端口 `3117`。
- **根路径 Ingress**：通过 TLS 发布 `https://<app_host>.<Sealos 域名>`，配置 `32m` 请求体上限、64k 代理缓冲区、300 秒读写超时、事件流代理缓冲关闭和静态资源 30 天缓存。
- **Sealos App 入口**：`app.sealos.io/v1` 链接资源，可从 Sealos Desktop 和 Launchpad 打开生成 URL。
- **安全上下文**：Pod 使用 `RuntimeDefault` seccomp，以 UID/GID `1000` 和 `fsGroup: 1000` 运行，禁用权限提升，删除全部 capability，并关闭服务账号令牌挂载。

**配置：**

- **镜像**：`ghcr.io/calesthio/crucix@sha256:67c5244b6acf216708882b93581038356e99adf76b6d98f0de4b13cfee201a17`
- **启动命令**：使用镜像默认的 `node server.mjs`，无需 shell 包装或迁移步骤。
- **端口**：容器 `3117`、Service `80/tcp`，公网 HTTPS 通过根路径 Ingress 提供。
- **公网 URL**：`https://<app_host>.<Sealos 域名>`；`PUBLIC_URL` 为可选项，仅影响部分通知命令打印的仪表盘链接。
- **模板输入**：无。模板默认启用无需 Key 的核心数据源，并关闭 LLM、Telegram 和 Discord 集成。
- **刷新间隔**：`REFRESH_INTERVAL_MINUTES=15`；服务绑定后立即执行首轮扫描，之后每 15 分钟执行一轮。
- **时区**：`TZ=Asia/Shanghai`。
- **持久化**：`/app/runs` 使用 `openebs-backup` 上的 1Gi ReadWriteOnce 卷，Pod 重建后扫描历史仍保留。
- **可选数据 Key**：在 Sealos 工作负载中添加 `FRED_API_KEY`、`FIRMS_MAP_KEY`、`EIA_API_KEY`、`AISSTREAM_API_KEY`、`ACLED_EMAIL`、`ACLED_PASSWORD` 或 `CLOUDFLARE_API_TOKEN` 环境变量，然后重启 Pod。
- **可选 LLM 层**：设置 `LLM_PROVIDER` 和 `LLM_API_KEY`，支持 Anthropic、OpenAI、Gemini、OpenRouter、MiniMax、Mistral、Grok 和 Ollama。
- **可选通知**：设置 `TELEGRAM_BOT_TOKEN` 与 `TELEGRAM_CHAT_ID`，或 Discord Bot 与 Webhook 变量，即可启用告警投递。
- **健康检查**：启动、就绪和存活探针请求 `3117` 端口的 `/api/health`；接口在首轮扫描完成前即可响应。
- **认证**：上游仪表盘没有登录、初始化向导、默认账号或密码找回流程。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Crucix 容器 | 50m | 500m | 102Mi | 1024Mi | `/app/runs` 1Gi |
| `vn-appvn-runs` PVC | - | - | - | - | 1Gi |

Sealos 线上验证覆盖全新 29 源扫描、带现有 `latest.json` 的重启、仪表盘交互和 60 秒代表性窗口。冷启动扫描约 30 秒完成，后续扫描返回 29 个数据源中的 28 个和 50 条新闻。`128Mi`、`256Mi` 和 `512Mi` 内存上限均在冷启动或重启扫描中触发 OOMKilled；`1024Mi` 完成扫描且零重启。通过档位在 60 秒采样中峰值 `412.5Mi`、CPU 平均 `4.9m`，`500m` 限制下 CFS 节流周期占比 `1.28%`。

## 为什么在 Sealos 上部署 Crucix？

- **一键创建情报栈**：用 1 个模板创建仪表盘、扫描引擎、持久记忆、HTTPS 路由和 App 入口。
- **持久化本地历史**：在托管卷中保存扫描快照和变化记忆，Pod 重建后继续使用。
- **公网 HTTPS 访问**：通过 Sealos 自动证书和域名，从桌面或移动浏览器访问。
- **实测资源规格**：采用覆盖重启路径和完整并行扫描的验证档位。
- **Kubernetes 运维**：在 Canvas 或 Sealos AI 对话中查看 Pod、日志、事件、卷和资源卡片。
- **按量使用容量**：从 StatefulSet 资源卡片调整 CPU 与内存，从卷控制项扩展存储。
- **命名空间隔离**：把情报历史和凭证放在独立命名空间中。

## 部署指南

1. 打开 [Crucix 模板](https://sealos.io/products/app-store/crucix)，点击 **Deploy Now**。
2. 保留自动生成的应用名和公网 host，模板无需额外输入。
3. 提交部署。典型部署在 2-3 分钟内完成；部署后打开 Canvas 观察 StatefulSet、持久卷声明、Service、Ingress 和 Pod。
4. 等待 Crucix Pod 显示 `1/1 Running`，并确认 `vn-appvn-runs` 卷声明显示 `Bound`。
5. 打开 `https://<app-host>`。
6. 等待 30-60 秒完成首轮情报扫描，加载页会在数据就绪后切换到仪表盘。
7. 确认 `https://<app-host>/api/health` 返回 `status: ok` 和非空 `lastSweep`。
8. 在工作负载中添加可选 API Key 或 LLM 配置，然后重启 Pod。

## 访问与首次登录

入口为 `https://<app-host>`。Crucix 没有用户名、密码、默认管理员账号或注册流程，任何能访问该 URL 的访客都会直接看到仪表盘。

首次使用：

1. 打开公网 URL，等待加载页结束。
2. 确认顶部状态栏显示扫描耗时和数据源数量。
3. 选择 **EUROPE**、**ASIA PACIFIC** 等区域，让地球或地图移动到对应区域。
4. 客户端 GPU 性能有限时，把 **VISUALS FULL** 切换为 **VISUALS LITE**。
5. 使用 **GLOBE MODE** 在 3D 地球和平面地图之间切换。
6. 打开 **What Signals Mean** 查看信号含义说明。
7. 查看传感器网格、跨源信号、风险仪表、核设施监测、太空监测、新闻滚动条和 OSINT 信息流。

请把公网 URL 视为敏感资源。验证期间该应用没有内置访问控制，测试路由可直接打开。

## 使用 Crucix

- **传感器网格**：查看空中活动、热异常、SDR 覆盖、航运咽喉、核设施、冲突事件、健康告警、世界新闻、OSINT 帖子和太空活动。
- **区域筛选**：把地图和汇总数量聚焦到全球、美洲、欧洲、中东、亚太或非洲。
- **跨源信号**：查看带严重程度和来源上下文的关联发现。
- **风险仪表**：查看 VIX、高收益利差、美元指数、失业金申请、按揭利率、M2 供应和国债。
- **核设施监测**：比较 Safecast 与 EPA RadNet 的辐射读数。
- **太空监测**：查看近期轨道物体、军用卫星、Starlink、OneWeb 和 ISS 跟踪。
- **实时更新**：浏览器连接 `/events`，每轮扫描完成后收到新的仪表盘数据。
- **JSON 访问**：通过 `/api/data` 读取最新合成模型，通过 `/api/health` 读取扫描状态，通过 `/api/locales` 读取当前和支持的语言。

验证实例的 `/api/locales` 返回 `{"current":"en","supported":[{"code":"en","name":"English"},{"code":"fr","name":"French"}]}`。仪表盘显示英文内容，并在浏览器中完成区域、视觉模式、信号说明和投影切换交互。

## 扩缩容

模板运行 1 个 Crucix 副本。进程内扫描状态、热/冷记忆文件和 1 个 ReadWriteOnce 卷都按单一写入者设计。多副本会重复出站扫描、争用同一组记忆文件，并增加数据提供商的限流压力。水平扩展需要外部调度器、共享协调和共享数据库，这套拓扑不在当前测试范围内。

纵向扩缩容可在 StatefulSet 资源卡片中完成。验证档位使用 `50m` CPU 请求、`500m` CPU 限制、`102Mi` 内存请求和 `1024Mi` 内存限制。重启路径建议保留至少 `1024Mi` 内存；启用更多可选数据源或保留较长本地历史时，应提前提高内存限制。

`/app/runs` 卷初始为 1Gi。扫描历史、冷记忆和告警记录增长后，可从 StatefulSet 卷控制项扩展。大版本升级或迁移命名空间前，请先备份 `/app/runs`。

## 故障排查

### Pod 以退出码 137 重启

扫描过程超过容器内存限制。把内存限制提高到 `1024Mi` 或更高，然后重启 Pod。验证中 `128Mi`、`256Mi` 和 `512Mi` 均触发 OOMKilled；`1024Mi` 在存在 `latest.json` 的重启路径中完成扫描。

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState.terminated.reason}'
```

### 页面停留在加载界面

首轮扫描通常需要 30-60 秒。检查扫描进度和数据源数量：

```bash
curl https://<app-host>/api/health
kubectl logs -n <namespace> <app-name>-0 -c <app-name> --tail=200
```

等待 `sweepInProgress: false` 和非空 `lastSweep`。Pod 重启期间出现 `503` 属于正常现象，新容器绑定 `3117` 端口后恢复。

### 多个新闻或 OSINT 数据源缺失

数据提供商不可达时，Crucix 会继续返回其他数据源的结果。在 HZH 验证集群中，RSS 端点出现超时，仍有 29 个数据源中的 28 个返回数据。先确认命名空间具备出站 HTTPS 访问，再查看日志中的源级超时或限流信息。

```bash
kubectl logs -n <namespace> <app-name>-0 -c <app-name> | grep -E 'RSS fetch failed|Sweep complete'
```

### 可选 API Key 没有生效

Crucix 在进程启动时读取环境变量。把 Key 添加到 StatefulSet 环境变量，重启 Pod，并确认下一轮扫描日志报告了对应数据源。`.env.example` 参考文件列出了完整变量名。

### 日志出现 `xdg-open` 警告

容器绑定端口后尝试打开本地浏览器。镜像没有桌面会话，因此只会记录一次 `xdg-open: not found`，随后继续提供仪表盘。该消息属于提示信息。

### 获取帮助

- [Crucix 使用指南](https://github.com/calesthio/Crucix#readme)
- [Crucix API Key 配置](https://github.com/calesthio/Crucix#api-keys-setup)
- [Crucix GitHub Issues](https://github.com/calesthio/Crucix/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Crucix 使用 [GNU Affero General Public License v3.0](https://github.com/calesthio/Crucix/blob/3db7068817e0c815df353fa0f19657c85142789d/LICENSE) 许可证。修改、分发或运营该应用前，请阅读上游许可证。
