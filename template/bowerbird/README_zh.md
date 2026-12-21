# 在 Sealos 上部署和托管 Bowerbird

Bowerbird 是一个自托管的本地优先研究笔记本，面向 PDF、文档、网页、视频、录音与粘贴文本。它在自有基础设施上提取并索引来源，逐条对照原文校验引用，将 SQLite FTS5 关键词检索与 EmbeddingGemma 语义检索结合，并允许选择任意受支持的 LLM 提供商生成带引用的回答、报告与学习资料。

![Bowerbird GitHub 仓库概览](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/bowerbird/website-screenshot.webp)

## 关于 Bowerbird 托管

本 Sealos 模板将固定版本的 `ghcr.io/jolovicdev/bowerbird:0.2.1@sha256:0a3e322916ef2fc8ef2db804797d872996ea2faf52bc5c97f41af7bb567b9129` 镜像部署为一个加固的单副本 StatefulSet。运行在 `7477` 端口的 Rust 服务在同一源站提供打包好的 SvelteKit 网页应用、JSON API 与 SSE 回答流。挂载到 `/data` 的 `1Gi` ReadWriteOnce 卷保存笔记本、来源文件、笔记、会话、设置、SQLite 索引以及首次使用时下载的模型。

必填的 `bowerbird_token` 输入保护整个部署。该令牌同时是浏览器登录密码与 API Bearer 令牌；服务监听非回环地址，因此令牌必须至少包含 16 个字符。浏览器成功登录后会获得有效期 30 天的 HTTP-only、`SameSite=Strict`、`Secure` Cookie。模板不需要用户名、公开注册、外部数据库、缓存、消息队列、对象存储桶或初始化容器。

2026-12-21 的线上验证覆盖了登录、创建笔记本、来源导入、关键词检索、打开带引用的原文片段、创建并自动保存笔记、Settings 页面、笔记本 ZIP 导出、API 鉴权以及 Pod 替换后的持久化。测试集群无法访问 `huggingface.co`，因此在校验 SHA-256 后将六个固定版本的 EmbeddingGemma 文件预置到模型目录，完成了 ONNX 嵌入、混合检索与资源调优。没有模型访问时，关键词检索与所有非 LLM 笔记本流程仍可正常使用。

## 常见使用场景

- **私有研究笔记本**：将 PDF、书籍、报告、网页、讲座录音与笔记保存在集群内可检索的资料库中。
- **带引用的问答**：使用任意受支持的 LLM 提供商提问，并核对每个已校验引用对应的原文片段。
- **混合知识检索**：通过 FTS5 BM25 查找精确词，通过 EmbeddingGemma 向量查找语义相关段落，并按倒数排名融合，无需调用对话模型。
- **学习资料与报告**：配置模型提供商后，将选定来源转换为可导出 Anki 的闪卡、测验、思维导图、对比表、幻灯片、信息图、音频概览、学习指南、简报、时间线或常见问题。
- **可移植的纯文件笔记本**：每个笔记本都是普通文件夹，包含 Markdown 笔记、原始来源、JSONL 会话、TOML 元数据与可重建的 SQLite 索引，并可作为 ZIP 归档导出。

## Bowerbird 托管依赖

- 一个具备一个 StatefulSet、一个容器与一个 `1Gi` ReadWriteOnce 卷容量的 Sealos 命名空间。经过验证的资源档位使用 `200m` CPU 与 `102Mi` 内存请求，以及 `2` CPU 与 `1024Mi` 内存上限。
- 一个由 Sealos 通配符证书支撑的自动生成公网 HTTPS 主机名。根路径 TLS Ingress 通过 `https://<app-host>.<Sealos 域名>` 暴露网页应用与 API。
- 一个至少包含 16 个字符的必填 `bowerbird_token` 输入值。请像密码一样妥善保存；它可以完整读写所有笔记本。
- 一个现代浏览器。浏览器登录有效期为 30 天；API 客户端可发送相同的令牌作为 `Authorization: Bearer <token>`。
- 需要自动首次下载 EmbeddingGemma（约 200 MB）用于语义检索、下载 OCR 模型用于扫描版 PDF 或下载本地语音模型时，需要出站 HTTPS 访问 `huggingface.co`。在可访问 GitHub 的网络中，内置 Worker 还会在首次使用时从 GitHub Releases 下载 OCR 资源。
- 添加网页链接或字幕时需要出站 HTTPS 访问来源网站与 YouTube。由于模板未启用 `--allow-private-links`，Bowerbird 默认拒绝指向私有与回环地址的链接。
- 使用回答、概览、报告、学习资料或网络研究时，需要一个 LLM 提供商密钥或可访问的 OpenAI 兼容模型服务。默认对话模型为 `deepseek-flash`；本地来源导入、关键词检索、语义检索、笔记与 ZIP 导出无需 LLM 密钥。
- 使用 **Add sources** 对话框中的 **Find sources on the web** 时，按需具备对 DuckDuckGo、SearXNG、Brave、Tavily 或 Exa 的出站访问。

不需要外部 PostgreSQL、MySQL、MongoDB、Redis、Kafka、对象存储、SMTP 或消息代理。

### 部署依赖

- [Bowerbird GitHub 仓库](https://github.com/jolovicdev/bowerbird) — 官方项目主页、源码、发布历史与问题跟踪；Bowerbird 没有单独的产品官网。
- [Bowerbird v0.2.1 源码树](https://github.com/jolovicdev/bowerbird/tree/v0.2.1) — 与提交 `b11862031f3ae88233aadb03c5b40bba006d8ec0` 对应的固定上游版本。
- [Bowerbird 上游 README](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md) — 产品概览、功能指南、隐私模型、数据布局与本地开发说明。
- [Docker 运行指南](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md#run-with-docker) — 使用 `127.0.0.1:7477`、`BOWERBIRD_TOKEN` 与 `/data` 卷的官方单容器部署方式。
- [官方 Dockerfile](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/Dockerfile) — 构建 Node.js 前端、Rust 服务与适用于 `amd64` 和 `arm64` 的 Debian 运行时的多阶段文件。
- [Bowerbird 容器镜像](https://github.com/jolovicdev/bowerbird/pkgs/container/bowerbird) — 发布的 GHCR 镜像标签与摘要。
- [Bowerbird 发布版本](https://github.com/jolovicdev/bowerbird/releases) — 版本发布说明与受支持的桌面和服务端分发。
- [架构文档](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/ARCHITECTURE.md) — 笔记本存储、提取、索引、检索、引用与服务端设计。
- [第三方声明](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/THIRD_PARTY_NOTICES.md) — PDFium、ONNX Runtime、whisper.cpp、字体、模型许可证与 Gemma 条款。
- [MIT 许可证](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/LICENSE) — 完整上游开源许可证文本。
- [Bowerbird Issues](https://github.com/jolovicdev/bowerbird/issues) — 上游支持、问题报告与功能请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/bowerbird`）**：声明 `Bowerbird` 标题、GitHub 项目地址、作者 `Dušan Jolović`、双语描述、模板 Logo、GitHub 截图、双语 README 链接、`ai` 与 `tool` 分类、使用 `bowerbird-${{ random(8) }}` 的 `app_name` 与 `app_host` 默认值，以及必填的 `bowerbird_token` 密码输入。
- **StatefulSet（`${{ defaults.app_name }}`）**：运行一个副本，通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 与 `serviceName: ${{ defaults.app_name }}` 固定形态。它不包含初始化容器，并使用 UID/GID `1000:1000` 与 `fsGroup: 1000`。
- **应用容器（`${{ defaults.app_name }}`）**：通过 `tini` 启动 `/app/bowerbird-server --addr 0.0.0.0:7477 --ui /app/ui`。镜像内置 Rust 服务、构建后的 SvelteKit 静态界面、PDFium、ONNX Runtime、whisper.cpp 与许可证资源。它在 `/` 提供界面，在 `/api/*` 提供 JSON 接口，在 `/api/notebooks/{slug}/ask` 提供 SSE 流式回答。
- **持久卷声明（`vn-data-${{ defaults.app_name }}-0`）**：在 `openebs-backup` 上创建 `1Gi` ReadWriteOnce 卷并挂载到 `/data`。由于根文件系统只读，它保存 `/data/notebooks` 下的笔记本、`/data/settings.toml` 设置、`/data/bowerbird/models` 模型，并通过 `TMPDIR=/data` 接收临时文件。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露端口 `80` 并转发到命名容器端口 `http`（`7477`）。
- **TLS Ingress（`${{ defaults.app_name }}`）**：将 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>` 上的前缀 `/` 路由到 Service 端口 `80`，使用 `${{ SEALOS_CERT_SECRET_NAME }}`，将 HTTP 重定向到 HTTPS，声明标准的 `32m` `proxy-body-size` 注解，关闭代理与请求缓冲以支持 SSE 流式输出，设置 300 秒代理读写超时，并缓存 JS、CSS、GIF、JPEG 与 PNG 资源 30 天。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Bowerbird` 的 `link` App，使用 `displayType: normal`、生成的 HTTPS 地址与模板 Logo，供 Launchpad、Desktop 与 Canvas 使用。
- **运行时清单**：一个 StatefulSet、一个应用容器、一个 `1Gi` ReadWriteOnce 卷、一个 ClusterIP Service、一个根路径 TLS Ingress 与一个 App 入口。模板不包含独立数据库、缓存、ObjectStorageBucket、初始化容器、Job、CronJob、HPA、ConfigMap 或自定义 Secret 资源。

**配置：**

- **固定镜像**：容器使用 `ghcr.io/jolovicdev/bowerbird:0.2.1@sha256:0a3e322916ef2fc8ef2db804797d872996ea2faf52bc5c97f41af7bb567b9129`，构建自上游标签 `v0.2.1`、提交 `b11862031f3ae88233aadb03c5b40bba006d8ec0`。上游为 `amd64` 与 `arm64` 发布 Linux 镜像。
- **生成名称与公网源站**：`app_name` 与 `app_host` 默认使用 `bowerbird-${{ random(8) }}`。Ingress 主机、TLS 主机与 App URL 都使用 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`。
- **HTTP 端口与公开路由**：容器监听 `0.0.0.0:7477`，Service 将 `80` 映射到 `7477`。浏览器应用位于 `/`，Settings 位于 `/settings`，每个笔记本位于 `/n/<slug>`。JSON API 位于 `/api` 下，包括 `/api/login`、`/api/notebooks`、`/api/notebooks/<slug>/sources/*`、`/api/notebooks/<slug>/search`、`/api/notebooks/<slug>/notes`、`/api/notebooks/<slug>/export` 与 `/api/settings`。
- **健康探针**：启动、就绪与存活探针都调用命名端口 `http` 上的 HTTP `GET /`。启动探针每 5 秒检查一次，超时 3 秒、失败阈值 60；就绪探针每 10 秒检查一次，超时 3 秒、阈值 6；存活探针每 30 秒检查一次，超时 3 秒、阈值 3。
- **必填认证输入**：`bowerbird_token` 是必填密码输入，映射到 `BOWERBIRD_TOKEN`。当令牌少于 16 个字符时，服务拒绝在非回环地址启动。该令牌同时是网页登录密码与 API Bearer 令牌。
- **登录会话**：使用 `{"password":"<bowerbird_token>"}` 调用 `POST /api/login` 返回 HTTP `204`，并设置 `bowerbird_session`，其属性为 `Path=/api`、`Max-Age=2592000`、`HttpOnly`、`SameSite=Strict`，在 HTTPS Ingress 后附带 `Secure`。Cookie 保存的是 SHA-256 派生会话值，因此更换令牌会使所有现有浏览器会话立即失效。
- **API 鉴权**：除 `/api/login` 外，所有 `/api/*` 请求都需要 `bowerbird_session` Cookie 或 `Authorization: Bearer <bowerbird_token>`。凭据缺失或错误返回 HTTP `401`；登录端点会串行处理尝试，并对错误密码延迟一秒响应。
- **持久化路径与环境变量**：`BOWERBIRD_HOME=/data/notebooks`、`BOWERBIRD_CONFIG=/data/settings.toml`、`XDG_DATA_HOME=/data`、`HOME=/data` 与 `TMPDIR=/data` 在根文件系统保持只读的同时，将所有可写状态放到 `1Gi` 卷上。
- **笔记本布局**：每个笔记本是 `/data/notebooks/<slug>` 下的普通文件夹，包含 `notebook.toml`、`sources/`、`notes/<id>.md`、`chats/<id>.jsonl`、`studio/<id>.json`、`guide.json` 与 `.bowerbird/index.sqlite`。SQLite 索引属于缓存，在缺失或版本不一致时重建；原始来源与笔记始终为可移植文件。
- **检索与嵌入流水线**：来源提取生成段落并写入 SQLite FTS5 与 BM25 索引。后台 Worker 加载 EmbeddingGemma，按每批八个计算归一化向量，并存入同一 SQLite 索引。检索按加权倒数排名融合关键词与向量排序，无需调用 LLM。
- **本地模型下载**：EmbeddingGemma 4-bit（约 200 MB，含 193 MB 权重文件）在首次添加来源时从固定 Hugging Face 修订版本下载到 `/data/bowerbird/models/embeddinggemma`，并对照记录的 SHA-256 校验。OCR 模型在首次处理扫描版 PDF 时下载到同一模型目录：拉丁文约 12 MB，其他每种文字再增加 8 至 16 MB。Whisper 转录与 Kokoro 语音模型在首次使用录音或音频概览时下载。自动下载按上游文档要求具备到 Hugging Face 或 GitHub 的出站 HTTPS 访问。
- **LLM 与检索设置**：默认对话模型为 `deepseek-flash`。Settings 接受任意 `genai` 支持的提供商、带前缀的模型名（例如 `groq::model-name`）、可选辅助模型、思考等级、可复用配置档，以及 Ollama、LM Studio 或 llama.cpp 等 OpenAI 兼容服务。提供商密钥与设置保存在 `/data/settings.toml`；上游也识别 `DEEPSEEK_API_KEY` 等环境变量。网络检索可选 DuckDuckGo、SearXNG、Brave、Tavily 与 Exa，OCR 可选拉丁、西里尔、中日英、韩、阿拉伯、天城文、希腊、泰、泰米尔与泰卢固文字。
- **来源导入与限制**：上游接受 PDF、Word（`.docx`）、EPUB、Markdown、纯文本、网页、YouTube 字幕、音视频录音（包括 MP3、M4A、WAV、MP4、MOV 与 MKV）、文件夹与 ZIP 归档。应用单请求接受最多 200 MB，超出后会返回 HTTP `413`。模板声明必需的 `32m` `nginx.ingress.kubernetes.io/proxy-body-size` 注解；在会执行该注解的集群上，如需在单次请求中导入大于 32 MB 的文件，请提高该值（例如设为 `210m` 以覆盖 200 MB 应用上限）。扫描版 PDF 在模型可用后使用本地 PP-OCRv5，录音使用本地 Whisper。
- **运行时安全**：Pod 设置 `automountServiceAccountToken: false`、`terminationGracePeriodSeconds: 30`、非 root UID/GID `1000`、`fsGroup: 1000`、`fsGroupChangePolicy: OnRootMismatch`、`RuntimeDefault` seccomp、`allowPrivilegeEscalation: false`、删除全部 Linux 能力，并启用 `readOnlyRootFilesystem: true`。
- **首次启动行为**：服务启动时笔记本库为空并显示登录页。模板不预置任何笔记本、用户、API 密钥或模型。部署时提供的令牌是首次访问界面或 API 成功的必要凭据。
- **时区**：模板未设置自定义时区变量；容器使用 UTC，日志时间戳采用 UTC。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Bowerbird 容器（`${{ defaults.app_name }}`） | 200m | 2 | 102Mi | 1024Mi | `openebs-backup` 上的一个 `1Gi` ReadWriteOnce 卷，挂载到 `/data` |

2026-12-21 的线上调优在全新 StatefulSet 滚动更新后使用容器 cgroup 指标 `/sys/fs/cgroup/cpu.stat`、`memory.current` 与 `memory.events`。初始 `500m / 256Mi` 档位在加载 EmbeddingGemma 时因 `OOMKilled`（退出码 `137`）崩溃；下一档 `500m / 512Mi` 也在内存峰值 `511.51Mi` 时被 `OOMKilled`，重启次数为 `2`。`500m / 1024Mi` 档位完成了 10 个分块的冷启动与语义索引，但 CPU 峰值达到 `0.5065` 核（`101.3%`），并记录 `57/265` 个被节流的 CFS 周期（`21.51%`），同时超出两项 CPU 验收线。`1` CPU / `1024Mi` 档位峰值达到 `1.0174` 核（`101.7%`），节流 `10/245` 周期（`4.08%`）。最终 `2` CPU / `1024Mi` 档位在全新滚动更新后经过 105.06 秒记录 64 个样本：CPU 峰值 `1.1783` 核（`58.92%`），CFS 节流保持 `0/242` 周期（`0.0%`），内存峰值 `943.71Mi`，Pod 零 OOM、零重启、持续就绪，登录、创建笔记本、10 分块嵌入、语义检索、笔记创建与 ZIP 导出全部成功。

## 为什么在 Sealos 上部署 Bowerbird？

- **一键部署**：通过一个可审查的 Sealos 模板创建 StatefulSet、持久卷、Service、TLS Ingress 与 App 入口。
- **本地优先的私有数据**：笔记本、原始文件、笔记、会话、搜索索引、API 密钥与模型都留在自有集群的持久卷中。
- **无需 LLM 的混合检索**：SQLite FTS5 关键词检索与 EmbeddingGemma 向量检索在 Pod 内运行，外部对话模型用于研究检索时可选。
- **提供商灵活性**：可选择 DeepSeek、OpenAI、Anthropic、Gemini、Groq、OpenRouter、Ollama 或其他兼容服务，并在 Settings 或单个笔记本中切换配置档。
- **已校验引用**：回答会引用原文片段，Bowerbird 在展示前逐条对照被引段落校验每个引用。
- **可移植笔记本**：每个笔记本都是普通文件夹加可重建的 SQLite 缓存，界面可导出包含来源、笔记、元数据与 BibTeX 引用的 ZIP 归档。
- **公网 HTTPS 访问**：获得自动生成的 TLS 主机名、HTTP 到 HTTPS 自动重定向、标准的 `32m` Ingress 请求体注解，以及针对流式回答关闭的代理缓冲。
- **Kubernetes 原生运维**：在 Canvas 中查看 StatefulSet、Pod、Service、Ingress 与 PVC，并通过原生 Kubernetes 控制调整资源。
- **经过实测的资源基线**：从已验证的 `200m / 102Mi` 请求与 `2` CPU / `1024Mi` 上限开始，EmbeddingGemma 冷启动 CPU 峰值低于 70%，且零 CFS 节流、零 OOM。
- **按量扩缩容**：笔记本、OCR、转录或模型用量增长时，通过 Canvas 资源卡片提高 CPU 或内存。
- **Canvas、AI 对话框与资源卡片**：在同一工作区查看拓扑、日志、事件与资源健康，并直接完成针对性调整。
- **开源可控**：在自有基础设施上运行 MIT 许可的研究笔记本，同时自主掌控文件与密钥。

## 部署指南

1. 打开 [Bowerbird 模板](https://sealos.io/products/app-store/bowerbird) 并点击 **Deploy Now**。
2. 保留生成的 `app_name` 与 `app_host` 值，或按需自定义。输入至少 16 个字符的强 `bowerbird_token` 并妥善保存；令牌过短会导致部署无法启动。拉取固定镜像、绑定 `1Gi` 卷并通过全部探针通常需要 2-3 分钟。
3. 部署后打开 Canvas，确认 StatefulSet 为 `1/1 Ready`，Bowerbird Pod 为 `Running` 且零重启，`vn-data-<app-name>-0` PVC 为 `Bound`，并确认 Service、Ingress 与 App 入口已创建。
4. 检查启动日志并确认公网入口响应：

```bash
kubectl -n <namespace> get statefulset,pod,svc,ingress,pvc | grep <app-name>
kubectl -n <namespace> logs statefulset/<app-name> -c <app-name> --tail=120
curl -fsSI "https://<app-host>.<Sealos 域名>/"
```

服务日志会先输出 `Listening on 0.0.0.0:7477 without TLS. Anyone who can reach it and has the token can read your notebooks.`，随后输出 `Bowerbird is running at http://0.0.0.0:7477/. Sign in with BOWERBIRD_TOKEN.`。根路径返回登录 HTML 页面。

5. 在浏览器打开 `https://<app-host>.<Sealos 域名>/`。在 **Sign in** 页面输入准确的 `bowerbird_token` 值并点击 **Sign in**。系统没有用户名或默认账号，浏览器会保持 30 天安全会话。
6. 点击 **New notebook**，输入名称并点击 **Create**。笔记本会在 `/n/<slug>` 打开，Contents 侧栏初始为空。
7. 点击 **+ Add a source**。选择本地文件或文件夹控件，打开 **Paste text** 填写标题与正文，添加一个或多个网页/YouTube 链接，或在配置检索后端后使用 **Find sources on the web**。线上验证添加了一条带标题的粘贴文本来源，它以来源 `A` 出现并生成 4 个索引分块。
8. 等待关键词索引完成。提取结束后 Contents 面板会立即显示来源及其分块数量。EmbeddingGemma 可用时，状态行会显示搜索模型下载与向量进度，全部段落索引完成后消失。
9. 点击 **Search** 或按下 `Ctrl+K`，输入查询并检查段落、笔记与会话中的结果。线上验证搜索了 `Kubernetes persistent storage`，返回来源 `A` 的两个匹配段落，并打开了第一条带高亮的原文片段。
10. 可选点击 **+ New note**，输入标题与 Markdown 正文，确认显示 **Saved** 状态。线上验证创建了 `Verification Summary`；笔记本、来源与笔记在多次 Pod 替换后仍然存在。
11. 导出当前笔记本时点击 **Export > ZIP**。线上验证下载的 `sealos-verification.zip` 包含 `notebook.toml`、`sources/`、`notes/` 与 `references.bib`。**Export > BibTeX** 单独下载参考文献。
12. 启用 LLM 回答时，打开 **Settings**，保留 `deepseek-flash` 或输入其他模型/提供商，粘贴提供商 API 密钥或设置可访问的 **Your own server** 地址，然后点击 **Test model and key**。可选辅助模型、思考等级、已保存配置档、网络检索后端与 OCR 文字也在同一页面配置。
13. 新安装如需语义检索，请允许 HTTPS 访问 `huggingface.co`，让首次添加来源时将固定版本的 EmbeddingGemma 文件下载到 `/data/bowerbird/models/embeddinggemma`。如果网络封锁 Hugging Face，请参考故障排查章节；关键词检索与笔记仍可正常使用。
14. 删除 Instance 前，请将每个笔记本导出为 ZIP 归档，并复制 `/data` 中需要的文件。删除 Instance 会移除 StatefulSet、Pod、Service、Ingress、App 以及派生 PVC。

## 使用 Bowerbird

### 登录与访问

Bowerbird 使用部署级单一令牌，无需用户账号。必填的 `bowerbird_token` 输入提供唯一凭据；它必须至少包含 16 个字符，并由所有可访问该部署的用户共享。

1. 打开 `https://<app-host>.<Sealos 域名>/`。未认证浏览器会看到 **Sign in · Bowerbird** 页面与单个 **Password** 输入框。
2. 准确输入 `bowerbird_token` 值并点击 **Sign in**。服务使用常量时间比较校验密码，返回 HTTP `204`，并设置有效期 30 天的 `bowerbird_session` Cookie，其属性为 `Path=/api`、`HttpOnly`、`SameSite=Strict`，在 HTTPS Ingress 后附带 `Secure`。
3. 浏览器随后跳转到笔记本库。系统没有用户名、邮箱地址、注册流程或默认凭据。
4. API 客户端可使用 Cookie 或 Bearer 请求头：

```bash
curl -fsS "https://<app-host>.<Sealos 域名>/api/notebooks" \
  -H "Authorization: Bearer <bowerbird_token>"
```

缺少有效凭据的请求返回 HTTP `401` 与 `Missing or wrong access token.`。系统不提供密码重置邮件。轮换或找回凭据时，将 `BOWERBIRD_TOKEN` 修改为新的至少 16 个字符的值并重启 Pod；所有现存 30 天浏览器会话会立即失效。清除浏览器站点数据可移除该浏览器的 Cookie。由于令牌可完整访问所有笔记本，请勿在截图、日志、聊天消息或公开仓库中暴露它。

### 笔记本、来源与搜索

资料库页面列出 `/data/notebooks` 下的每个笔记本文件夹。**New notebook** 会创建文件夹并打开 `/n/<slug>`，侧栏显示来源、学习工具与笔记，主区域显示来源阅读器、搜索面板或笔记编辑器。

- **添加来源**：将文件拖到页面，或使用 **Add a source** 添加本地文件、文件夹、粘贴文本、单个链接、批量链接或网络研究。上游支持 PDF、Word、EPUB、Markdown、纯文本、网页、YouTube 字幕、音视频与 ZIP 归档。应用单请求接受最多 200 MB 上传。模板声明标准的 `32m` `proxy-body-size` 注解；如果所在集群的 Ingress 会执行该注解且需要导入大于 32 MB 的单个文件，请提高该值（例如设为 `210m`）。
- **提取与索引**：Bowerbird 将原始文件保存在 `sources/`，按页面边界与标题树提取文本，在章节边界切分段落，并构建 SQLite FTS5 索引。扫描版 PDF 与录音在本地模型就绪后于后台使用 OCR 或 Whisper 处理。
- **关键词与语义搜索**：索引完成后即可获得 FTS5 BM25 结果。EmbeddingGemma 就绪后，后台向量按加权倒数排名与关键词排序融合。搜索面板可检索段落、笔记与会话，无需调用语言模型，并可切换是否包含已关闭的来源。
- **来源控制**：每个来源显示字母标识（如 `A`）、标题、分块数量与启用/停用开关。可以重命名或移除来源；移除后会更新笔记本的 `notebook.toml` 与索引。来源标识由内容哈希派生，因此重复添加相同内容会被去重。
- **引用与笔记**：回答使用 `A12` 这类标签引用段落；Bowerbird 对照被引来源校验每个引用，并标记未确认内容。使用 **+ New note** 编辑支持标题、列表、粗体、斜体与引用的 Markdown。笔记自动保存，可被检索，也可作为来源再次添加。
- **笔记本导出**：**Export > ZIP** 生成包含 `notebook.toml`、原始来源、Markdown 笔记与 `references.bib` 的可移植归档。**Export > BibTeX** 单独下载参考文献。

### 学习资料、报告与网络研究

侧栏在来源与笔记旁提供学习与报告工具。这些依赖模型的流程需要先在 Settings 中配置可用的 LLM。

- **学习集**：闪卡（可选导出 Anki）、测验、思维导图、对比表、幻灯片（PPTX）、信息图与音频概览。
- **报告**：学习指南、简报、时间线、常见问题或自定义报告，以带校验引用的形式写入笔记。
- **网络研究**：**Find sources on the web** 将研究查询发送到已配置后端（DuckDuckGo、SearXNG、Brave、Tavily 或 Exa），并把选中的结果添加为来源。
- **设置**：默认回答模型为 `deepseek-flash`。输入提供商 API 密钥或自托管 OpenAI 兼容服务，可选设置用于查询翻译、Deep search 大纲与网络研究的辅助模型，选择思考等级并保存可复用配置档。**Test model and key** 会发送一条短消息。

没有 LLM 密钥时，Bowerbird 会显示 `Couldn't write an overview. No API key for DeepSeek. Add one in Settings.`，同时仍支持来源导入、关键词检索、笔记、语义索引与导出。在另一台电脑上使用 Ollama 时，在 **Your own server** 下填写可访问的地址，并以 `OLLAMA_HOST=0.0.0.0` 暴露；容器内的 `localhost` 指向 Bowerbird Pod 自身。

### 持久化与数据布局

所有持久化状态都位于挂载到 `/data` 的 `1Gi` `vn-data` 卷：

- `/data/notebooks/<slug>/notebook.toml`：笔记本标题、回答风格与带字母标识的有序来源。
- `/data/notebooks/<slug>/sources/`：上传或抓取的原始文件、OCR 文本、转录与提取的资源。
- `/data/notebooks/<slug>/notes/<id>.md`：Markdown 笔记。
- `/data/notebooks/<slug>/chats/<id>.jsonl`：带引用的已保存会话。
- `/data/notebooks/<slug>/studio/<id>.json`：闪卡、测验与其他生成的学习集。
- `/data/notebooks/<slug>/guide.json`：生成的概览与建议问题。
- `/data/notebooks/<slug>/.bowerbird/index.sqlite`：FTS5 索引与段落向量，在缺失或版本不同时重建。
- `/data/settings.toml`：对话模型、提供商密钥、辅助模型、配置档、网络检索后端与 OCR 文字。
- `/data/bowerbird/models/`：下载的 EmbeddingGemma、OCR、转录与语音模型。

线上验证确认笔记本、粘贴来源与 `Verification Summary` 笔记在同一持久卷上的多次 Pod 替换后仍然存在。复制笔记本文件夹即可备份其来源、笔记、会话与元数据；索引缓存可自行重建。使用 **Export > ZIP** 获得可移植笔记本归档；需要包含设置与已下载模型的完整实例备份时，请对整个 `/data` 卷做快照。

## 扩缩容

StatefulSet 通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 有意固定为单副本。笔记本文件夹、包含向量的嵌入式 SQLite 索引与 ReadWriteOnce `/data` 卷都属于单个 Pod 本地；运行多副本需要共享存储锁、共享会话与索引协调，超出本模板范围。模板不包含 HorizontalPodAutoscaler。

可通过 Canvas 资源卡片或直接编辑 StatefulSet 资源进行纵向扩容，每次只调整一个维度并等待替换 Pod。经过验证的起始配置为：

- **CPU**：请求 `200m`，上限 `2`。
- **内存**：请求 `102Mi`，上限 `1024Mi`。

启用 EmbeddingGemma 语义检索时请至少保留 `1024Mi` 内存；`256Mi` 与 `512Mi` 在模型加载期间都产生了真实 `OOMKilled` 重启。语义索引或并发用户场景请保留 `2` CPU；`500m` 与 `1` CPU 在嵌入工作负载下超出了 70% 峰值 CPU 验收线。调整资源后，请重新验证登录、触发嵌入的来源添加、搜索、笔记保存、零 OOM、零就绪抖动，并至少采样 60 秒确认 CPU 峰值低于上限的 70%、CFS 节流低于 10%。

初始 `1Gi` 卷保存笔记本以及约 209 MB 的 EmbeddingGemma 模型，并为个人低负载资料库留出余量。添加大型 PDF、长录音、OCR 文字或语音模型时请扩展 PVC；如果 `openebs-backup` 支持在线扩展，更新声明后重启 Pod 即可。如果存储类无法原地扩展，请备份 `/data`，以更大容量重建声明，恢复文件并让 StatefulSet 指向新卷。

## 故障排查

### 首次添加来源时 Pod 出现 OOMKilled

**症状：** 添加第一个来源后 Pod 重启，`kubectl describe pod` 显示 `OOMKilled`、退出码 `137`，或在 ONNX Runtime 加载 EmbeddingGemma 时重启次数增加。

**原因与修复：** 初始 `256Mi` 与 `512Mi` 档位过小，不足以容纳量化后的 300M 参数嵌入模型与 ONNX Runtime 工作集。将内存上限提高到 `1024Mi`，并使用 `2` CPU 与 `200m / 102Mi` 请求。检查当前 cgroup 用量与 OOM 事件：

```bash
kubectl -n <namespace> exec <app-name>-0 -- sh -c \
  'cat /sys/fs/cgroup/memory.current; cat /sys/fs/cgroup/memory.events; cat /sys/fs/cgroup/cpu.stat'
```

### 语义搜索不可用或模型下载失败

**症状：** Sources 下方界面报告 `Search by meaning is off: Couldn't download onnx/model_q4.onnx: error sending request for url (https://huggingface.co/...)` 或 `Search by meaning is off: ... The search model failed to load.`，关键词搜索仍可工作。

**原因与修复：** Bowerbird v0.2.1 在首次添加来源时从 `huggingface.co` 下载固定版本的 EmbeddingGemma 计算图、外部权重、分词器与配置文件，并校验 SHA-256。请确认命名空间可解析并可通过 HTTPS 访问 `huggingface.co` 及其 CDN。在网络封锁 Hugging Face 的环境中，将提交 `5090578d9565bb06545b4552f76e6bc2c93e4a66` 对应的六个上游文件按精确相对路径与哈希预置到 `/data/bowerbird/models/embeddinggemma`，然后重启 Pod 或重新打开笔记本以触发后台 Worker 重试。文件为 `onnx/model_q4.onnx`、`onnx/model_q4.onnx_data`、`tokenizer.json`、`config.json`、`special_tokens_map.json` 与 `tokenizer_config.json`。模型在卷上占用约 209 MB。

### 概览、回答、报告或学习资料提示缺少 API 密钥

**症状：** 笔记本显示 `Couldn't write an overview. No API key for DeepSeek. Add one in Settings.`，或提问时返回提供商错误。

**原因与修复：** 来源导入、本地搜索、笔记与导出不调用 LLM，而概览、回答、报告、学习集与网络研究需要 LLM。打开 **Settings**，选择受支持的模型，粘贴对应提供商密钥，或在 **Your own server** 下配置可访问的 OpenAI 兼容服务。点击 **Test model and key** 确认连通性。在另一台机器上使用 Ollama 时，使用 `OLLAMA_HOST=0.0.0.0` 绑定，并填写 Pod 可访问的地址。

### 登录失败或现有会话失效

**症状：** `/api/login` 返回 HTTP `401`，Pod 以退出码 `2` 退出，或所有浏览器都需要重新登录。

**原因与修复：** 唯一凭据是 `bowerbird_token`。服务绑定 `0.0.0.0:7477` 时拒绝少于 16 个字符的令牌；请提供合规的值。确认浏览器或 API 使用准确的令牌且没有尾随空白。修改 `BOWERBIRD_TOKEN` 会改变派生的会话哈希并使所有现有 Cookie 立即失效，请使用新值重新登录。如果浏览器持续发送过期会话，请清除该主机的旧 Cookie。

### 上传失败或持久卷写满

**症状：** 文件上传返回错误，页面卡住，或 Pod 日志报告 `/data` 空间不足。

**原因与修复：** 上游限制单次上传请求为 200 MB，超出后会返回 HTTP `413`。模板声明必需的 `32m` `nginx.ingress.kubernetes.io/proxy-body-size` 注解；如果所在集群的 Ingress 会执行该注解且大文件返回 HTTP `413`，请提高该注解（例如设为 `210m` 以覆盖 200 MB 应用上限），或拆分文件后导入。`1Gi` 卷由笔记本、原始文件、OCR 与转录输出、SQLite 索引、设置与模型共享，仅 EmbeddingGemma 缓存就约占用 209 MB。删除不用的笔记本或扩展 PVC，并使用 `kubectl -n <namespace> exec <app-name>-0 -- df -h /data` 检查剩余空间。

### Pod 无法启动、站点不可达或私有链接被拒绝

**症状：** Pod 处于 `CrashLoopBackOff`，生成的 HTTPS 地址返回网关错误，或添加私有地址 URL 失败。

**原因与修复：** 首先检查 `kubectl -n <namespace> describe pod <app-name>-0` 以及日志中的令牌校验错误、镜像拉取错误或 PVC 绑定失败。确认 `bowerbird_token` 至少包含 16 个字符、`1Gi` PVC 为 `Bound`，且 Service 选中了 Pod。由于模板未传入 `--allow-private-links`，Bowerbird 会有意拒绝回环、私有与链路本地地址链接；请直接上传本地文件，或通过公网 HTTPS 地址暴露目标。更多帮助请查阅 [Bowerbird 仓库](https://github.com/jolovicdev/bowerbird)、[上游 README](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/README.md) 与 [问题跟踪](https://github.com/jolovicdev/bowerbird/issues)。

## 许可证

Bowerbird 采用 [MIT 许可证](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/LICENSE) 发布。镜像打包了 PDFium、ONNX Runtime、whisper.cpp、Literata 以及开源 Rust 和 npm 依赖等第三方组件；镜像中的 [THIRD_PARTY_NOTICES.md](https://github.com/jolovicdev/bowerbird/blob/v0.2.1/THIRD_PARTY_NOTICES.md) 文件与 `licenses/` 目录列出其条款。运行时下载的 EmbeddingGemma 模型文件受这些声明中引用的 Gemma 使用条款约束。
