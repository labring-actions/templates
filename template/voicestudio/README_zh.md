# 在 Sealos 上部署和托管 VoiceStudio

VoiceStudio 是自托管、本地优先的 AI 语音工作台，支持声音克隆、声音设计、转写、听写、视频配音和有声书旁白。本 Sealos 模板将固定版本的 CPU `0.6.2` 镜像作为单个 StatefulSet 运行，提供持久化应用数据、预加载的 AudioSeal 水印资源、公网 HTTPS 入口，以及必填的管理员 API 密钥。

![VoiceStudio 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/voicestudio/website-screenshot.webp)

## 托管说明

该部署创建单个单副本 VoiceStudio StatefulSet、一个 `cache-audioseal` 初始化容器、一个 ConfigMap、一个挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个 TLS Ingress 和一个 Sealos 应用入口。FastAPI 后端监听 `3900` 端口，并在同一来源下提供网页工作台、初始化向导、模型管理器、本地 API 和 OpenAI 兼容语音接口。官方 Docker Compose 文件是镜像、端口、数据目录、健康检查和服务器模式认证行为的运行时来源。

模板在上游容器入口之外增加了两项托管能力。必填的 `omni_api_key` 输入被注入为 `OMNIVOICE_API_KEY`，因此所有非回环浏览器会话和 API 调用都需要认证；`cache-audioseal` 初始化容器会在应用启动前下载并 SHA-256 校验 AudioSeal 生成器与检测器所需文件，并保存到 `/data/cache/audioseal`。官方 OmniVoice 模型（`k2-fsa/OmniVoice`）仍由应用内安装：首次部署会把约 `2.4GiB` 的模型权重下载到 `/models/huggingface`，用户必须在合成前阅读并接受其模型许可证。`/models` 属于容器可写层，因此替换 Pod 会清空模型缓存，需要在应用内重新安装。

Sealos 线上验证确认，Pod 在纯 CPU 的 `8` CPU / `8192Mi` 配置下进入 Ready 并响应 `/health`，API 密钥登录创建了仅 HTTP 可访问的浏览器会话，两步初始化完成模型条款确认并安装了 OmniVoice，声音克隆和声音设计均生成了有效的 24kHz 单声道 WAV 文件。下载结果与生成文件逐字节一致，AudioSeal 检测返回 `is_watermarked=true` 且置信度 `1.0`，项目和声音档案在替换 Pod 后保留，`/data` 数据持久化，而 `/models` 需要重新安装。

## 常见使用场景

- **本地声音克隆**：用一段短参考录音创建可复用声音档案，在不把音频上传到第三方服务的情况下合成新语音。
- **文本转语音设计**：通过性别、年龄、音高、风格和口音等描述，在不提供参考音频时生成语音。
- **有声书与长文本旁白**：使用工作台、章节、任务队列和本地模型，在自有基础设施上生成长篇语音内容。
- **视频配音与转写**：在同一个私有工作区中组合语音合成、转写、翻译引擎与时间线编辑。
- **听写与无障碍访问**：通过模板提供的 HTTPS 域名，在浏览器中使用听写和由浏览器管理的麦克风输入。
- **自动化与 Agent 集成**：调用受认证保护的本地 API，完成语音生成、水印检测、模型管理和项目工作流。

## VoiceStudio 部署依赖

- 可调度单个 StatefulSet 副本并满足已验证 `8` CPU、`8192Mi` 内存上限配置的 Sealos 工作区。
- 位于 `openebs-backup` StorageClass 上、挂载到 `/data` 的一个 `1Gi` ReadWriteOnce 卷；存放较大音频库或长时间输出时，需要扩容或清理已生成文件。
- 至少 `6Gi` 的临时存储余量，用于容器层、`/models/huggingface` 下约 `3.04GiB` 的 OmniVoice 缓存、临时下载文件和运行时文件。
- 首次启动、下载新模型以及 Pod 替换后重新创建 `/models` 时，需要出网访问 `hf-mirror.com` 的 HTTPS 能力。首次 AudioSeal 预加载约下载 `89MiB` 的校验文件。
- 部署时提供的必填 `omni_api_key` 机密，应使用不含空白字符的长随机值；建议使用 `python3 -c 'import secrets; print(secrets.token_urlsafe(32))'` 生成 43 位 URL 安全令牌。
- 用于工作台的现代浏览器。本地麦克风录音依赖浏览器权限和托管 HTTPS 入口；上传已有 WAV、MP3 或 M4A 文件无需麦克风。
- 可选的 `HF_TOKEN` 凭据，可在 **Settings → Credentials** 中配置，用于受访问限制的模型、更高的 Hugging Face 速率限制或可选说话人分离。本部署的默认 OmniVoice 模型无需令牌。
- 可选 GPU 加速不在本预构建模板中提供。模板固定使用 CPU 镜像；GPU 部署需要兼容的集群和官方 CUDA 或 ROCm 镜像版本。

### 部署相关链接

- [VoiceStudio 官网](https://voicestudio.sh)：产品介绍、版本与项目入口。
- [VoiceStudio 文档](https://github.com/debpalash/VoiceStudio/tree/v0.6.2/docs)：功能指南、引擎说明、API 参考、许可证与故障排查。
- [VoiceStudio GitHub 仓库](https://github.com/debpalash/VoiceStudio)：源码、问题反馈、发布历史与项目文档。
- [VoiceStudio Docker 安装指南](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/install/docker.md)：CPU、CUDA 和 ROCm 容器说明、环境变量及服务器模式认证要点。
- [官方 Docker Compose 文件](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/deploy/docker-compose.yml)：上游运行契约，包括 `3900` 端口、`OMNIVOICE_DATA_DIR`、`HF_HOME`、API 密钥与健康检查。
- [API 认证指南](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/api-auth.md)：管理员 API 密钥、Cookie 会话交换、Bearer 用法、速率限制和远程访问边界。
- [VoiceStudio v0.6.2 发布页](https://github.com/debpalash/VoiceStudio/releases/tag/v0.6.2)：与固定镜像对应的发布资产和版本历史。
- [OmniVoice 模型卡](https://huggingface.co/k2-fsa/OmniVoice)：模型架构、能力、许可证声明和上游条款。
- [VoiceStudio GitHub 问题反馈](https://github.com/debpalash/VoiceStudio/issues)：上游缺陷报告与支持请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/voicestudio`）**：定义 VoiceStudio 标题、官网、GitHub 仓库、中英文描述、图标、截图、README 链接、`ai` 和 `tool` 分类、自动生成的 `app_name` 与 `app_host` 默认值，以及必填字符串输入 `omni_api_key`。
- **StatefulSet（`${{ defaults.app_name }}`）**：固定运行单副本，设置 `revisionHistoryLimit: 1`，`serviceName` 与生成的应用名一致，Launchpad 最小和最大副本注解均固定为 `1`。Pod 设置 `automountServiceAccountToken: false`、`terminationGracePeriodSeconds: 30` 和 `seccompProfile: RuntimeDefault`。
- **初始化容器（`cache-audioseal`）**：在主容器前运行固定版本的 Alpine `3.23.3` 镜像，挂载同一个 `/data` 持久化卷并执行 ConfigMap 提供的 shell 脚本。它从 `hf-mirror.com` 下载 `generator_base.pth` 和 `detector_base.pth`，校验 SHA-256 摘要，对瞬时失败重试，复用有效缓存文件，并把两个检查点写入 `/data/cache/audioseal`。容器移除全部 Linux capabilities 并禁止提权。
- **VoiceStudio 主容器（`${{ defaults.app_name }}`）**：运行 `docker.io/palashdeb/omnivoice-studio:0.6.2@sha256:004e24632d7ecf18654f4dae8d773ee070a52868dc799cb856dc53744da395d5`，在名为 `http` 的 `3900/tcp` 端口提供 SPA、API 与 WebSocket 路由，并把 `vn-data` 卷挂载到 `/data`。容器使用镜像默认运行时用户，移除全部 Linux capabilities 并禁止提权。
- **ConfigMap（`${{ defaults.app_name }}`）**：以键 `vn-optvn-sealosvn-audiosealvn-initvn-sh` 保存 `cache-audioseal` 预加载脚本，并通过 `subPath` 以只读方式挂载到初始化容器的 `/opt/sealos/audioseal-init.sh`。
- **持久化卷声明（`vn-data`）**：`volumeClaimTemplates` 条目在 `openebs-backup` 上申请 `1Gi` `ReadWriteOnce` 卷，带有 Sealos 的 `path: /data` 和 `value: '1'` 注解，并同时挂载到两个容器的 `/data`。该卷保存 SQLite 数据库、声音档案、生成的 WAV 文件、设置、日志与 AudioSeal 缓存。
- **临时模型缓存（`/models/huggingface`）**：位于容器可写层，不挂载 PVC。它保存 OmniVoice 和可选模型的 Hugging Face 缓存；替换 Pod 会清空该目录，因此 Pod 重建后必须重新安装模型权重。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 在名为 `http` 的 `80/tcp` 端口接收请求并转发到容器 `3900/tcp`，带有匹配的 `app` 和 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：使用平台通配符 TLS Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求与代理缓冲区、300 秒代理读写超时，并对脚本、样式、GIF、JPEG 和 PNG 资源应用 30 天缓存规则。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：名为 `VoiceStudio` 的 `link` 类型 App 从 Launchpad、Sealos Desktop 和 Canvas 打开生成的 HTTPS 根地址；SPA 随后进入浏览器登录页。
- **运行资源清单**：一个 Template CR、一个 ConfigMap、一个包含初始化容器和主容器的 StatefulSet、一个 `1Gi` ReadWriteOnce PVC、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。模板不创建外部数据库、Redis、对象存储桶、Job、边车容器或 GPU 资源。

**配置：**

- **镜像与端口**：主容器固定为 `docker.io/palashdeb/omnivoice-studio:0.6.2@sha256:004e24632d7ecf18654f4dae8d773ee070a52868dc799cb856dc53744da395d5`，使用 `imagePullPolicy: IfNotPresent`。初始化容器固定为 `public.ecr.aws/docker/library/alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659`。VoiceStudio 监听 `3900/tcp`，Service 把 `80` 映射到该命名端口。
- **必填 API 密钥**：`omni_api_key` 为必填项，并注入为 `OMNIVOICE_API_KEY`。取值必须不含纯空白，并应使用高熵随机密钥。浏览器通过 `POST /api/auth/session` 一次性交换为不透明的 `ov_session` Cookie，API 客户端直接发送 `Authorization: Bearer <omni_api_key>`。
- **服务器模式与主机名**：`OMNIVOICE_SERVER_MODE=1` 启用无头服务器认证行为，`OMNIVOICE_ALLOWED_HOSTS=.${{ SEALOS_CLOUD_DOMAIN }}` 允许生成的 Ingress 主机名，`OMNIVOICE_ANALYTICS_DISABLED=1` 关闭可选产品分析，`TZ=Asia/Shanghai` 设置容器时区。
- **数据与模型路径**：`OMNIVOICE_DATA_DIR=/data`、`AUDIOSEAL_CACHE_DIR=/data/cache`、`HF_HOME=/models/huggingface`、`HF_ENDPOINT=https://hf-mirror.com`、`PYTHONPATH=/app/backend`、`PYTHONUNBUFFERED=1`。持久化卷只有 `1Gi`；默认 OmniVoice 缓存放在 `/data` 之外的 `/models/huggingface`。
- **AudioSeal 预加载**：初始化容器下载 `generator_base.pth`，其 SHA-256 为 `7a845b5fbe9364a63a3909d8ab3fe064d13a76ae4c2e983573e08c69b7b51748`；下载 `detector_base.pth`，其 SHA-256 为 `8a78e8a83584113523e161fc599fcab10fd0e94c04d2eb9d2fa1e9ec91ab69d9`。脚本最多线性退避重试六次，若无法把已校验检查点写入 `/data/cache/audioseal`，则阻止 Pod 启动。
- **公开路由与端口**：`/` 提供登录页和工作台 SPA。`/health` 返回版本为 `0.6.2` 的 JSON；`/setup/status`、`/setup/preflight`、`/models/install`、`/models/licenses/*`、`/projects`、`/profiles`、`/generate`、`/audio/<id>.wav`、`/watermark/detect`、`/watermark/status` 和 OpenAI 兼容路由除公开静态壳资源外均需要配置的凭据。未认证访问受保护接口返回 HTTP `401` 与 `{"detail":"API key required"}`；已认证访问未知路由返回 HTTP `404`。
- **健康探针**：启动探针与存活探针调用 `http` 端口上的 `GET /health`，就绪探针同样调用 `GET /health`。启动探针周期 5 秒、超时 5 秒、失败阈值 `120`（10 分钟）；就绪探针周期 10 秒、阈值 `3`；存活探针周期 30 秒、阈值 `3`。
- **安全上下文**：Pod 禁用 ServiceAccount token 自动挂载，启用 `RuntimeDefault` seccomp，两个容器均禁止提权并移除全部 Linux capabilities。Pod 使用镜像运行时用户，并依靠挂载的 `/data` 目录进行持久化写入。
- **首次启动行为**：初始化容器下载或复用 AudioSeal 检查点，后端启动并暴露登录页与初始化接口，用户首次登录后进入初始化向导。向导依次检查系统资源、选择模型包、记录隐私偏好并进入工作台。合成语音前必须阅读并接受 `k2-fsa/OmniVoice` 模型许可证，并完成模型安装。
- **重启行为**：Pod 替换后，`/data` 保留数据库、声音档案、输出、偏好设置与 AudioSeal 检查点。`/models` 属于临时层；热镜像 Pod 约 12 秒进入 Ready 后，`/setup/status` 报告缺少 OmniVoice 权重，重新安装模型后恢复生成能力。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `cache-audioseal` 初始化容器 | 50m | 500m | 25Mi | 256Mi | 共享挂载于 `/data` 的 1Gi ReadWriteOnce |
| VoiceStudio 主容器 | 800m | 8 | 819Mi | 8192Mi | 挂载于 `/data` 的 1Gi ReadWriteOnce；`/models` 的临时存储请求 1Gi、上限 6Gi |

2026-12-18 至 2026-12-19 的 Sealos 线上调优先测试 `2` CPU / `4096Mi`，峰值达到 `2.3827` 核、`4095.62Mi` 内存和 `41.78%` CFS 限流周期；随后测试 `4` CPU / `8192Mi`，峰值达到 `4.8774` 核、`4509.18Mi` 内存和 `19.74%` 限流，两档均超过 CPU 使用上限。最终 `8` CPU / `8192Mi` 配置在 `601.64` 秒、`263` 次采样内完成了模型安装、许可证接受、预热、克隆与声音设计合成、WAV 下载、水印检测、API 检查和浏览器检查。它记录到 CPU 峰值 `1.8013` 核（占上限 `22.5%`）、工作内存峰值 `4520.38Mi`（占上限 `55.2%`）、`5307` 个 CFS 周期中 `9` 个限流（`0.17%`），零 OOM、零重启并持续就绪。请求值按 Sealos 资源阶梯映射为 `800m` CPU 和 `819Mi` 内存。

## 为什么在 Sealos 上部署 VoiceStudio？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，为私有语音工作台提供算力、存储、网络和运维能力：

- **一键部署**：通过 [Sealos](https://sealos.io) 上的一个模板创建 StatefulSet、AudioSeal 初始化容器、持久化卷、Service、Ingress 和应用入口。
- **托管 Kubernetes 基础**：在托管 Kubernetes 资源上运行工作负载，并在 Canvas 中查看 StatefulSet 状态、Pod、PVC、事件、日志与 Service。
- **自动公网 HTTPS**：获得由证书管理的域名，用于浏览器工作台、Cookie 会话 API 和浏览器麦克风权限。
- **持久化应用数据**：把 SQLite 记录、克隆声音档案、项目状态、生成音频和 AudioSeal 检查点保存在独立卷上。
- **按量付费资源**：从实测的 `800m / 819Mi` 请求起步，并为纯 CPU 模型配置已验证的 `8` CPU 和 `8192Mi` 上限。
- **Canvas 与 AI 对话**：负载变化时可直接查看资源并交互式调整 CPU、内存或存储。

## 部署指南

1. 打开 [VoiceStudio 模板](https://sealos.io/products/app-store/voicestudio) 并点击 **Deploy Now**。
2. 填写不含空白字符的高强度随机 `omni_api_key`，确认自动生成的应用名与公网域名，并提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。首次拉取镜像和下载模型可能需要数分钟；在 Canvas 中查看 StatefulSet、`cache-audioseal` 初始化容器、Pod、`vn-data` PVC、Service、Ingress 和 App 资源。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零，`vn-data` PVC 显示 `Bound`。初始化容器会在应用启动前下载约 `89MiB` 的 AudioSeal 检查点。
5. 打开生成的 HTTPS 地址或应用卡片，在 **API 密钥** 输入框中填写准确的 `omni_api_key` 并点击 **连接**。
6. 按首次初始化向导依次完成：确认系统检查、打开 **模型包**、接受 OmniVoice 许可证条款、安装 `k2-fsa/OmniVoice`、选择隐私偏好并进入工作台。
7. 打开 **Settings → Models** 等待 `2.4GiB` 下载完成。确认 **VoiceStudio TTS (k2-fsa/OmniVoice)** 显示 **installed**，并确认 `/models/install/status` 没有正在执行的任务后再合成语音。
8. 创建一段干净的短参考录音并保存声音档案，分别生成声音克隆和声音设计音频，下载两个 WAV 文件，并确认 Pod 中存在 `/data/voices`、`/data/outputs` 和 `/data/omnivoice.db`。
9. 打开 Canvas 检查 StatefulSet 日志，确认没有持续错误、OOM 事件或重启循环。
10. 验证完成后删除未使用的测试声音、输出与部署。

## 登录与访问

公网入口为 `https://<app_host>.<Sealos 域名>/`。该服务器部署中的 VoiceStudio 不提供用户名/密码账号体系、自助注册、默认管理员密码或邮件找回密码功能。认证使用必填的部署输入 `omni_api_key`，并注入为 `OMNIVOICE_API_KEY`。

1. 在现代浏览器中打开公网 HTTPS 地址。SPA 在加载任何受保护数据前会显示远程后端 API 密钥表单。
2. 在 **API 密钥** 中粘贴准确的 `omni_api_key` 并点击 **连接**。浏览器只会向 `POST /api/auth/session` 提交一次，随后收到不透明的 `ov_session` Cookie，其属性包括 HttpOnly、Secure、SameSite=Strict、路径 `/` 和八小时有效期。主密钥不会保存在浏览器存储中。
3. 登录后，`GET /api/auth/whoami` 返回使用 `cookie` 传输方式的 `admin_session` 主体。凭据缺失或错误时，受保护路由返回 HTTP `401` 与 `{"detail":"API key required"}`，并拒绝 WebSocket 握手。
4. API 客户端可跳过浏览器交换流程，直接在 HTTPS 请求中发送 `Authorization: Bearer <omni_api_key>`，并可在 `/v1/audio/speech` 等受保护路由中使用同一凭据。
5. 轮换访问权限时，在部署输入中更新 `omni_api_key` 或使用新值重新部署。后端重启与密钥轮换会使已有会话失效。本部署没有账号找回流程；部署前请把 API 密钥保存在密码管理器中。

## 使用 VoiceStudio

### 首次初始化与模型安装

首次认证访问会进入四步向导：**系统检查**、**模型包**、**隐私**、**进入工作台**。系统检查会验证 Python、内存、可用空间、Hugging Face 缓存可写性、GPU 回退和到 `hf-mirror.com` 的出网能力。已验证的 CPU 主机报告 GPU 加速警告，这是 CPU 节点上的预期结果；`/models/huggingface` 预检通过，可用空间超过 `270GiB`。

在 **模型包** 中阅读 OmniVoice 许可证、接受准确披露并安装 `k2-fsa/OmniVoice`。已安装体积在 `/models/huggingface` 中约 `3.04GiB`，包含 `3,267,470,260` 字节的模型负载。安装后可通过 `POST /setup/warmup` 预热模型；线上验证中模型从 loading 变为 ready 约需 4 秒。模型管理器还提供可选 ASR、听写、说话人分离、翻译和 LLM 模型包，各自具有不同大小和许可条款。

### 声音克隆与声音设计

进入工作台后，打开 **Voice → Clone** 管理已保存声音，并上传或录制参考音频。保存的克隆会把参考 WAV 存入 `/data/voices`；在已验证的 CPU 配置下，使用该档案生成语音得到 `3.02` 秒、`145,004` 字节、24kHz 单声道 WAV，耗时 `23.06` 秒。下载的 `/audio/<id>.wav` 与生成文件的 SHA-256 摘要一致。

打开 **Voice → Design**，可在没有参考音频时按说话人属性设计声音。界面与 API 接受 `female, young adult, moderate pitch, american accent` 等属性，基础 OmniVoice 还支持 `whisper` 风格。一次声音设计生成得到 `3.13` 秒、`150,284` 字节 WAV，耗时 `15.34` 秒，下载文件同样与生成 WAV 逐字节一致。生成响应通过 `X-Audio-Id`、`X-Audio-Path`、`X-Audio-Duration`、`X-Gen-Time`、`X-Seed` 与 `X-OmniVoice-Routing` 头暴露元数据。

已保存声音、项目记录和输出在替换 Pod 后仍可使用。通过 `POST /projects` 提交带 JSON `state` 对象的项目，再用 `PATCH /projects/<id>` 重命名，两项变更都持久化在 `/data/omnivoice.db`。重新认证后，浏览器 **Projects**、**Voice profiles** 和 **History** 页面均加载到持久化记录。

### 音频水印

AudioSeal 默认启用（`invisible_enabled=true`、`audioseal_available=true`、`visible_audio_enabled=false`、`visible_video_enabled=true`）。每个生成的 WAV 都会经过水印处理。可通过 multipart `POST /watermark/detect` 校验文件，或查看 `GET /watermark/status`：

```bash
BASE=https://<app-host>.<Sealos domain>
TOKEN=<omni_api_key>

curl -sS "$BASE/watermark/status" \
  -H "Authorization: Bearer $TOKEN"

curl -sS -X POST "$BASE/watermark/detect" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@generated.wav;type=audio/wav"
```

线上验证中，克隆语音 WAV 和声音设计 WAV 均返回 `is_watermarked=true`、`confidence=1.0`、`is_omnivoice=true`、`source="VoiceStudio"` 以及解码后的 16 位消息。若缺少 `generator_base.pth` 或 `detector_base.pth`，或校验失败，初始化容器会在应用启动前停止，避免静默遗漏签名资产。

### API 访问

受保护 API 路由可直接通过托管 HTTPS 端点发送管理员 Bearer 令牌。健康检查路由为探针公开：

```bash
BASE=https://<app-host>.<Sealos domain>
TOKEN=<omni_api_key>

curl -fsS "$BASE/health"
curl -fsS "$BASE/setup/status" -H "Authorization: Bearer $TOKEN"
curl -fsS "$BASE/profiles" -H "Authorization: Bearer $TOKEN"
curl -fsS "$BASE/projects" -H "Authorization: Bearer $TOKEN"
```

使用已保存的克隆档案或声音设计描述，通过 multipart `POST /generate` 生成语音。生成的音频通过 `/audio/<audio-id>.wav` 下载：

```bash
curl -sS -X POST "$BASE/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -F "text=Hello from a self-hosted AI voice studio." \
  -F "profile_id=<voice-profile-id>" \
  -F "effect_preset=raw" \
  --output generated.wav

curl -sS -X POST "$BASE/generate" \
  -H "Authorization: Bearer $TOKEN" \
  -F "text=Designing a clear voice for a private workspace." \
  -F "instruct=female, young adult, moderate pitch, american accent" \
  -F "effect_preset=raw" \
  --output designed.wav
```

浏览器 Cookie 会话在调用工作台 API 时，需要在变更请求中携带精确同源的 `Origin` 与 `X-VoiceStudio-CSRF: 1` 请求头。直接 API 客户端应使用 Bearer 请求头，因为这种方式不需要浏览器 CORS 预检。

## 存储与持久化

`vn-data` 是挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷。它保存 `/data/omnivoice.db`、`/data/voices`、`/data/outputs`、`/data/prefs.json`、`/data/omnivoice.log` 与 `/data/cache/audioseal`。一次包含两个声音档案、三个生成 WAV 文件与项目元数据的验证运行使用了约 `90.9MiB` 卷空间，剩余 `866.6MiB`；仅 AudioSeal 文件就占用约 `89MiB`。

OmniVoice 权重保存在持久化卷之外的 `/models/huggingface`。该目录包含 `3.04GiB` 模型缓存，使用主容器的临时存储请求 `1Gi`、上限 `6Gi`。删除并重建 Pod 会清空 `/models`，并使 `/setup/status` 报告模型缺失；同时 `/data` 保留 SQLite 数据库、声音档案、生成输出和 AudioSeal 检查点。在 Model packs 页面重新安装 `k2-fsa/OmniVoice` 后，模型缓存与功能恢复。

把 `/data` 视为权威状态，把 `/models` 视为可替换缓存。进行冷备份时，可停止 StatefulSet 或把副本数缩到零，归档 `/data` 后重启；模型权重可以再次下载。需要扩大存储时，如果 StorageClass 支持卷扩容，则扩展 `vn-data`；或创建更大的卷，把 `/data` 内容复制过去，再以相同应用名启动 VoiceStudio。避免写满 `/data`；大型音频库应删除不需要的输出，或把生成音频另存到卷外。

## 扩缩容

本模板通过 `spec.replicas: 1` 和匹配的 Launchpad 最小/最大副本注解，把 VoiceStudio 固定为单副本。应用使用 ReadWriteOnce 卷和本地 SQLite 数据库，因此多个副本无法安全共享同一个 `/data` 卷或模型缓存。在保持单副本的前提下，可通过调整 CPU、内存或存储进行纵向扩缩容。

使用 Sealos 资源卡片或 `kubectl set resources statefulset/<app-name>`，每次只调整一个 Sealos 资源阶梯。已验证基线为请求 `800m / 819Mi`、上限 `8` CPU / `8192Mi`，模型层临时存储请求 `1Gi`、上限 `6Gi`。纯 CPU OmniVoice 推理受算力限制：`2` CPU / `4096Mi` 记录到 `41.78%` CFS 限流，`4` CPU / `8192Mi` 记录到 `19.74%`，`8` CPU / `8192Mi` 记录到 `0.17%` 且无 OOM。需要处理更大批次、更多语言或并发 API 请求时，每次提高一档 CPU 与内存，并重新执行冷启动、语音合成、日志检查、OOM 检查和 60 秒稳定性验证。

需要更高吞吐量时，应部署多个独立实例，避免向同一个 StatefulSet 增加副本；或迁移到具备 GPU 节点的集群，并使用官方 CUDA 或 ROCm 镜像。模板不提供水平自动扩缩容。Ingress 允许 300 秒代理读写超时以支持较长合成请求，Service 始终把 `80` 端口指向单个 ClusterIP 目标。

## 故障排查

### 浏览器退回 API 密钥页或 API 返回 HTTP 401

确认 **API 密钥** 输入值或 `Authorization: Bearer <key>` 与部署输入 `omni_api_key` 完全一致，包括大小写和标点符号。凭据缺失或错误会返回 HTTP `401` 与 `{"detail":"API key required"}`。浏览器会话在八小时后过期，后端重启或密钥轮换也会使其失效。Pod 替换后需要重新输入密钥。若密钥丢失，应更新部署输入并重新部署；本部署没有账号找回或密码重置流程。

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=200
kubectl -n <namespace> get pod <pod-name> -o jsonpath='{.spec.containers[0].env[?(@.name=="OMNIVOICE_API_KEY")].value}'
```

不要将主密钥粘贴到公开 issue 或工单中。使用新的随机值重新部署并让浏览器重新连接即可轮换密钥。

### Pod 重启后模型权重消失

`/models/huggingface` 是临时容器路径，替换 Pod 会删除 `3.04GiB` OmniVoice 缓存。持久化 `/data` 卷保留数据库、声音档案、输出与 AudioSeal 文件，但 `/setup/status` 会报告 `models_ready=false`，并把 `k2-fsa/OmniVoice` 列为缺失。此时应打开 **Model packs** 重新安装 OmniVoice，或调用 `POST /models/install` 并提交 `{"repo_id":"k2-fsa/OmniVoice"}`。

安装元数据写入后，`/setup/status` 可能在所有字节下载完成前就报告 `models_ready=true`。请持续查看 `GET /models/install/status`，直到 `jobs` 为空，并等待 Model packs 进度完成后再生成语音。中断的下载会在下一次安装中恢复或重试；同一个模型有任务运行时，不要重复启动第二次安装。

### 应用提示磁盘空间严重不足

当 `/data` 可用空间低于 `10GiB` 时，VoiceStudio 会显示警告。本模板的持久化卷为 `1Gi`，因此即使实际 `3.04GiB` 模型缓存位于 `/models` 且宿主机空间充足，存储页面仍会显示严重警告。预检检查的是 `/models/huggingface` 的下载容量，而 `/system/diagnose` 检查 `/data`。请为 `/data` 保留至少几百 MiB 空间，删除不需要的输出或声音档案，或在保存长音频与大音频库之前扩容。如果下载期间生成失败，应同时确认 `/models` 与 `/data` 均有可用空间。

### 生成缓慢、限流或被 OOMKilled

纯 CPU 神经 TTS 需要多个核心和数 GiB 内存。`2` CPU / `4096Mi` 档位超过 CPU 上限并对 `41.78%` 的 CFS 周期限流；`4` CPU / `8192Mi` 档位仍有 `19.74%` 限流。稳定合成应恢复 `8` CPU / `8192Mi`；若 Pod 在模型加载或长任务中 OOMKilled，优先提高内存。检查 Pod 事件与 cgroup 计数：

```bash
kubectl -n <namespace> describe pod <pod-name>
kubectl -n <namespace> top pod <pod-name>
kubectl -n <namespace> exec <pod-name> -c <app-name> -- sh -lc 'cat /sys/fs/cgroup/cpu.stat; cat /sys/fs/cgroup/memory.events'
```

模型首次加载后的第一次生成慢于热请求。线上验证中，纯 CPU 生成 3 秒克隆语音耗时 `23.06` 秒，生成 3 秒声音设计片段耗时 `15.34` 秒。可使用任务队列处理多次生成，避免在已测量的 `8` CPU 上限下强制提高并发。

### 远程诊断返回 HTTP 403

`GET /system/diagnose` 是主机诊断接口，只允许回环来源或直接管理员 API 密钥。浏览器 `ov_session` Cookie 会收到 HTTP `403 {"detail":"loopback origin or admin API key required"}`；在 `0.6.2` 中，浏览器界面改用 `GET /api/settings/diagnostics`，携带 `ov_session` Cookie 返回 HTTP `200`。主机级诊断仍应使用受信任终端中的 Bearer 密钥、通过 Canvas 查看日志，或直接查询 Pod。

### AudioSeal 水印不可用

检查初始化容器日志和两个检查点文件：

```bash
kubectl -n <namespace> logs statefulset/<app-name> -c cache-audioseal --tail=200
kubectl -n <namespace> exec <pod-name> -c <app-name> -- ls -l /data/cache/audioseal
```

初始化容器必须下载 `generator_base.pth` 和 `detector_base.pth` 并校验其 SHA-256 摘要。如果访问 `hf-mirror.com` 的出网受阻或 `/data` 已满，初始化容器会重试六次并阻止 Pod 启动。文件就绪后，确认 `/watermark/status` 返回 `audioseal_available=true` 与 `invisible_enabled=true`。若 AudioSeal 在运行时加载失败，应用仍可在无水印状态下继续运行，因此每次修改存储或升级后都应重新验证检测结果。

### Pod 日志提示找不到 Sortformer

全新 CPU 安装中周期性出现的 `services.diarization_runtime Sortformer model not found ... LocalEntryNotFoundError` 属于信息日志。Sortformer 是可选说话人分离模型，不属于必需的 OmniVoice TTS 模型包，对克隆合成、声音设计、下载和水印检测没有影响。只有需要说话人分离时，才应在 Model packs 中安装并接受受支持的说话人分离模型；否则可忽略这些信息日志，并确认实际请求没有持续产生 `ERROR` 或 `Traceback`。

### 获取帮助

- [VoiceStudio 文档](https://github.com/debpalash/VoiceStudio/tree/v0.6.2/docs)
- [VoiceStudio Docker 指南](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/docs/install/docker.md)
- [VoiceStudio GitHub 问题反馈](https://github.com/debpalash/VoiceStudio/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

VoiceStudio 应用代码采用 [GNU Affero 通用公共许可证第三版（仅限 AGPL-3.0）](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE)。内置的 `omnivoice` Python 包另行采用 [Apache License 2.0](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE-NOTICE.md)。下载的模型权重不受应用许可证覆盖。

默认 `k2-fsa/OmniVoice` 模型卡声明其预训练权重为非商业许可（`CC-BY-NC`，未指定版本），音频 tokenizer 还包含独立的 Higgs Audio 2 与 Meta Llama 3 条款。商业部署或再分发前，请查看 [OmniVoice 模型卡](https://huggingface.co/k2-fsa/OmniVoice)、[VoiceStudio 许可证说明](https://github.com/debpalash/VoiceStudio/blob/v0.6.2/LICENSE-NOTICE.md)以及应用内的模型许可证披露。每个可选模型均有各自的许可条款。本 Sealos 模板遵循 templates 仓库的许可证。
