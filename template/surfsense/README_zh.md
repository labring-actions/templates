# 在 Sealos 上部署和托管 SurfSense

SurfSense 是面向机密文档的开源私有 AI 工作区。本 Sealos 模板以单 StatefulSet 运行官方 SurfSense v2.4.0 容器，提供密码保护、持久化存储、HTTPS 访问、来源索引、引用问答和 Studio 文档生成。

![SurfSense 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/surfsense/website-screenshot.webp)

## 关于 SurfSense 托管

SurfSense 将私有文档库、NotebookLM 式研究、引用溯源答案和文档生成集中在同一个浏览器工作区。它支持 PDF、Word、Excel、PowerPoint、Markdown、HTML、图片、电子书和音频来源，适合团队在自己的基础设施中检索和转换机密资料。

本模板遵循官方单容器 Docker 架构。容器在回环接口上管理 FastAPI API、后台 Worker、本地模型运行时、Web 应用和 Caddy。Caddy 是 Pod 网络上唯一的监听进程，负责校验工作区密码、从同源提供前端和 API，并把 `/api/*` 转发到内部 API。

全部应用状态保存在挂载到 `/data` 的 1Gi PersistentVolumeClaim 中。该卷保存密码哈希、SQLite 数据库、文档索引、向量、聊天、产物、模型配置和运行时下载数据。部署输入会在公开地址被分享前创建密码。

## 常见使用场景

- **机密文档研究**：上传内部报告、合同、制度和研究材料，然后通过带可点击引用的问答获取答案。
- **私有知识工作区**：把文档、索引、聊天历史和生成产物保存在自己的 Sealos 命名空间中。
- **文档转换**：生成 Markdown 摘要，并使用 Studio 中可用的写作、表格、幻灯片、PDF、思维导图、记忆卡片、测验、播客和图像工作流。
- **团队研究助手**：连接 OpenAI 兼容模型端点，在受信设备之间共享一个受密码保护的研究工作区。
- **隔离或受监管环境**：在可控基础设施上运行应用，并选择符合数据策略的模型提供商。
- **NotebookLM 替代方案**：在自托管产品中组合来源问答、引用、笔记和生成文档。

## SurfSense 托管依赖

本模板提供 SurfSense 应用镜像、密码保护的 Caddy 入口、API 与 Worker 管理、持久化存储、健康探针、ClusterIP Service、HTTPS Ingress、自动生成的公网主机名和 Sealos App 入口。一个命名空间需要容纳一个 StatefulSet Pod、一个初始化容器、`1` CPU 与 `2048Mi` 内存的声明上限，以及 1Gi 持久化存储。

SurfSense 可以使用本地模型或 OpenAI 兼容的远程端点。模板不内置模型权重或提供商凭据。初始化时可保留内置 BGE Small 嵌入模型，然后选择本地模型或配置 vLLM、LM Studio、OpenRouter 等 OpenAI 兼容 API。

公网入口需要浏览器访问，任何配置的远程模型端点都需要从 Pod 内可达。本模板不需要外部数据库、Redis、对象存储或消息队列。

### 部署依赖

- [SurfSense 官网](https://www.surfsense.com) - 产品介绍、下载入口和功能说明
- [SurfSense 文档](https://www.surfsense.com/docs) - 用户指南、来源设置、模型配置和高级工作流
- [Docker 架构指南](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker.md) - 官方单容器拓扑、数据布局、Sidecar、端口和运行时行为
- [Docker 访问指南](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker-access.md) - 密码归属、会话、主机白名单和恢复行为
- [官方 Docker Compose 文件](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docker/surfsense/docker-compose.yml) - 本模板采用的镜像、端口、环境变量、卷和重启契约
- [SurfSense 源码仓库](https://github.com/MODSetter/SurfSense) - 源码、发布版本、Issue 和贡献指南
- [SurfSense v2.4.0 发布版本](https://github.com/MODSetter/SurfSense/releases/tag/v2.4.0) - 本模板使用的上游版本
- [SurfSense 容器包](https://github.com/MODSetter/SurfSense/pkgs/container/surfsense) - 已发布的容器标签和摘要
- [SurfSense GitHub Issue](https://github.com/MODSetter/SurfSense/issues) - 上游缺陷报告和技术支持
- [Sealos 文档](https://sealos.io/docs) - 平台、存储、网络和运维指南

## 实现细节

**架构组件：**

- **SurfSense StatefulSet**：一个副本运行官方组合镜像。主容器管理 FastAPI API、文档摄取与插件 Worker、Studio Worker、llama.cpp 和音频运行时、构建后的前端以及 Caddy。
- **`prepare-caddy` 初始化容器**：把 `/usr/local/bin/caddy` 复制到 `/data/bin/caddy`。复制后的二进制不再保留镜像文件能力位，因此主容器可以丢弃全部 Linux capabilities。Pod sysctl 允许非特权进程绑定容器端口 `80`。
- **持久化数据卷**：一个 1Gi ReadWriteOnce 声明挂载到 `/data`，保存 `access.json`、`surfsense.db`、`huey.db`、文档索引与向量、上传来源、聊天、Studio 产物、提供商设置、插件、本地模型和运行时数据。
- **Caddy 访问网关**：对每个请求校验密码、提供 SPA、开放 `/api/health`、把 `/api/*` 代理到回环 API，并拒绝浏览器访问 `/api/internal/*`。
- **应用 Service**：ClusterIP Service 发布端口 `80/tcp`，转发到容器的 `http` 端口 `80/tcp`。
- **根 Ingress**：通过 `/` 发布 `https://<app_host>.<Sealos domain>`，启用 TLS、`32m` 请求体上限、64k 请求头和代理缓冲、300 秒流式超时以及静态资源 30 天缓存。
- **Sealos App 入口**：一个 `app.sealos.io/v1` 链接从 Launchpad 和 Desktop 打开自动生成的 HTTPS 地址。
- **安全上下文**：Pod 以 UID 和 GID `1000` 运行，启用 `fsGroup: 1000`、`RuntimeDefault` seccomp，禁用提权、丢弃全部 capabilities，并关闭 ServiceAccount Token 挂载。

**配置：**

- **应用镜像**：`ghcr.io/modsetter/surfsense:2.4.0@sha256:8e8686e27f40d6b606044451938cb7f961a9c7f628ce45e30ec71c58d8c093ef`。
- **生成默认值**：`app_name` 与 `app_host` 使用 `surfsense-<random>`。
- **必填输入**：`surfsense_password` 设置唯一的工作区密码，长度至少八个字符。SurfSense 在每次启动时应用该密码，并把密码来源记录为安装配置。
- **公网地址**：`SURFSENSE_ALLOWED_HOSTS` 包含生成的主机名，Ingress 与 App 入口使用 `https://<app_host>.<Sealos domain>`。
- **端口与路由**：Caddy 监听容器端口 `80/tcp`；API、Worker 和模型运行时留在 Pod 回环端口。
- **认证模型**：一个密码保护整个工作区。该 Docker 构建不创建多个应用账号。
- **密码变更**：部署输入拥有密码，更新 `SURFSENSE_PASSWORD` 并重启工作负载即可替换。官方 Docker 访问指南记录了这种由安装配置拥有的密码流程。
- **持久化**：`/data` 是 1Gi ReadWriteOnce 卷，包含 SQLite 数据库、索引、上传文件、聊天消息、生成产物和模型设置；已验证内容能够在 Pod 替换后保留。
- **模型配置**：初始化支持本地模型和 OpenAI 兼容服务器。实测流程连接远程 OpenAI 兼容基础 URL、加载模型目录、执行对话测试并选择模型。
- **嵌入配置**：镜像内置 BGE Small English，可直接使用。初始化页面也可下载多语言嵌入模型。
- **运行时设置**：主容器注入 `TZ=Asia/Shanghai`、`SURFSENSE_LOCAL_CADDY=/data/bin/caddy` 和生成的主机允许值。
- **健康探针**：启动、就绪和存活探针请求端口 `http` 上的 `/api/health`，并带上生成的主机头。启动探针为受管运行时提供五分钟初始化窗口。
- **Ingress 行为**：接受最大 `32m` 的请求体，关闭代理缓冲以支持流式响应，读写超时为 300 秒。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| SurfSense 容器 | 100m | 1 | 204Mi | 2048Mi | `/data` 1Gi |
| `prepare-caddy` 初始化容器 | 50m | 500m | 51Mi | 512Mi | 共享 `/data` 声明 |

Sealos 线上验证覆盖冷启动、密码登录、初始化、真实远程模型对话测试、Markdown 上传与索引、引用问答和 60 秒稳定性窗口。最终档位保持 Ready，CPU 峰值 394m，工作集内存 500Mi，重启次数为零。`1024Mi` 试验在聊天开始时被 OOMKilled，因此 `2048Mi` 是实测内存下限。删除 Pod 并等待新 Pod 后，登录、上传来源、聊天线程和答案仍然保留。

## 为什么在 Sealos 上部署 SurfSense？

- **一键创建私有工作区**：从一个模板创建 StatefulSet、Caddy 网关、持久化卷、Service、HTTPS Ingress 和 App 入口。
- **密码保护的公网访问**：直接获得 Sealos 管理的域名和证书，无需额外维护反向代理。
- **持久化文档状态**：把 SQLite 数据库、索引、来源、聊天和生成产物保存在独立命名空间卷中。
- **经过实测的资源档位**：当前 CPU 和内存值经过初始化、模型验证、索引、聊天和 Pod 替换测试。
- **Kubernetes 运维能力**：通过 Canvas 或 Sealos AI 对话框检查 StatefulSet、初始化日志、Pod、Service、Ingress 和 PVC。
- **资源卡与按量使用**：文档规模或并发增长时，可以调整垂直资源配置。
- **数据自主权**：把机密文件和索引保存在自己的基础设施中，并选择经过批准的模型端点。
- **便于升级的持久化**：替换镜像或 Pod 时保留 `/data`。

## 部署指南

1. 打开 [SurfSense 模板](https://sealos.io/products/app-store/surfsense) 并点击 **Deploy Now**。
2. 保留生成的应用程序名称和主机名，输入至少八个字符的工作区密码并提交部署。
3. 典型部署时间约 2-3 分钟；首次拉取镜像可能更久。可在 Canvas 中观察 StatefulSet、初始化容器、Pod、Service、Ingress 和 PVC。
4. 等待 SurfSense Pod 显示 `1/1 Running`。
5. 打开 `https://<app-host>`，使用第 2 步设置的密码登录。
6. 点击 **开始设置**，选择本地模型或连接 OpenAI 兼容服务器。
7. 使用远程服务器时，填写基础 URL 和 API Key，执行内置对话测试并选择测试通过的模型。
8. 保留 BGE Small English 作为嵌入模型，或下载其他受支持的嵌入模型，然后点击 **完成**。
9. 上传文档，选中它作为来源，提出问题并打开引用，确认工作区可用。

## 访问与首次登录

公网入口为 `https://<app-host>`。模板通过必填输入 `surfsense_password` 预置 `SURFSENSE_PASSWORD`，因此首位访问者到达前实例已经受密码保护。系统没有默认用户名或默认密码。

首次登录：

1. 打开 `https://<app-host>`。
2. 输入部署时设置的密码。
3. 等待工作区完成启动。
4. 点击 **开始设置**。
5. 使用 OpenAI 兼容端点时选择 **使用服务器**，或下载本地模型。
6. 输入提供商要求的基础 URL，需要时包含 `/v1`，并填写 API Key。
7. 执行模型对话测试，选择该模型并继续。
8. 保留内置 BGE Small 嵌入模型，或下载多语言替代模型。
9. 点击 **完成** 进入 **My Workspace**。

密码以哈希形式保存在 `/data/access.json`。部署环境拥有该密码，修改工作负载上的 `SURFSENSE_PASSWORD` 并重启 Pod 即可替换。之后移除该变量会把密码所有权转交给应用，此时可在 **设置 → 访问** 中修改。请备份 `/data`，其中保存密码状态、文档、索引、会话和聊天。

## 使用 SurfSense

- **工作区**：使用 **My Workspace** 管理默认文档集合，在项目来源需要隔离时创建更多工作区。
- **来源**：上传文件或文件夹，等待索引完成，然后选择本次对话需要使用的来源。
- **聊天**：在基础问答模式中提出基于来源的问题，查看引用片段，并继续追问。
- **Studio**：生成 Markdown 文档，并使用其他可用的文档、幻灯片、表格、PDF、思维导图、记忆卡片、测验、播客、图像和漫画工作流。
- **插件与任务**：连接受支持的插件，在任务区域运行较长的 Studio 或研究工作。
- **设置**：在设置面板管理模型、网络外发、外观、语言、插件和访问控制。

已验证流程上传 Markdown 简报、完成索引、询问项目代号并收到带引用的预期答案、打开引用片段、生成 Markdown 摘要，并在替换 Pod 后确认线程和来源仍然存在。

## 扩缩容

本模板运行一个 StatefulSet 副本。SurfSense 使用 SQLite 保存文档和聊天，通过 Huey 队列执行后台工作，把本地文件保存在 `/data`，并在受管进程之间使用内存事件传递。请保持单副本，直到上游提供受支持的共享数据库和队列拓扑。

可以在 SurfSense 工作负载资源卡中调整垂直配置。实测档位使用 `100m` CPU 请求、`1` CPU 限制、`204Mi` 内存请求和 `2048Mi` 内存限制。索引较大文档集合或服务多个并发用户前提高内存，运行更重的 Studio 任务时提高 CPU。替换 Pod 时保留 `/data`。

卷初始容量为 1Gi，保存数据库、索引、来源、产物和模型设置。文档库增长时扩展或配置更大存储。默认卷适合文档工作区；本地模型下载前需要额外空间，实测 Qwen3 0.6B 下载需要 1.5GB 可用空间。使用默认 1Gi 卷时建议连接远程 OpenAI 兼容端点。

## 故障排查

### Pod 已就绪，但页面持续返回登录框

确认浏览器使用完全一致的生成 HTTPS 主机名，并检查 `SURFSENSE_ALLOWED_HOSTS` 是否匹配该主机名。查看访问服务和 Caddy 日志中的 401、403 或主机拒绝响应：

```bash
kubectl get pod,statefulset,svc,ingress,pvc -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'access|host|401|403'
kubectl exec -n <namespace> <app-name>-0 -- cat /data/access.json
```

同一客户端一分钟内连续五次输入错误密码后会触发限流。忘记密码时，在工作负载上设置新的 `SURFSENSE_PASSWORD` 并重启 Pod。密码所有权和会话行为的权威说明见官方 Docker 访问指南。

### 初始化容器失败，或 Caddy 因权限错误退出

`prepare-caddy` 初始化容器需要可写的 `/data` 声明，以及足够空间复制 Caddy 二进制。主容器需要保留非特权端口 sysctl 和丢弃 capabilities 的安全上下文：

```bash
kubectl logs -n <namespace> <app-name>-0 -c prepare-caddy --tail=80
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A12 'securityContext:'
kubectl exec -n <namespace> <app-name>-0 -- ls -l /data/bin/caddy
```

如果 `/data/bin/caddy` 不存在，确认 PVC 已 Bound 后重新创建 Pod。初始化镜像和主镜像应保持相同的 SurfSense 版本，以确保复制的二进制与 Caddy 配置匹配。

### 无法添加远程模型，或聊天测试失败

使用提供 `/models` 和 `/chat/completions` 的 OpenAI 兼容基础 URL；提供商要求时包含 `/v1`。确认 API Key 有效，并检查 Pod 是否能访问该端点：

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=150 | grep -i -E 'connection|model|provider|401|403'
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'curl -sS -o /dev/null -w "%{http_code}\\n" https://<provider-host>/v1/models'
```

提供商位于私有网络时，在 **设置 → 网络** 中允许其主机，并确认命名空间具有外发连接。模型出现在目录中后仍需通过聊天测试才能选择。

### 文档索引一直等待，或上传失败

检查摄取 Worker 日志、文档状态和 `/data` 剩余空间：

```bash
kubectl logs -n <namespace> <app-name>-0 --tail=200 | grep -i -E 'worker-ingest|ingest|document'
kubectl exec -n <namespace> <app-name>-0 -- df -h /data
kubectl get pvc -n <namespace> | grep <app-name>
```

大文件和本地模型下载共用同一个声明。删除未使用的来源或配置更大卷后重试上传。文件上传成功时索引可能仍在后台运行，等待文档状态变为 `ready` 后再发送来源范围问题。

### 聊天或索引期间 Pod 被 OOMKilled

实测 `1024Mi` 档位在聊天开始时被 OOMKilled，`2048Mi` 通过冷启动、初始化、模型验证、索引、聊天和稳定性窗口。把内存限制提高到至少 `2048Mi`，交互使用时保持 `1` CPU 或更高：

```bash
kubectl top pod -n <namespace> <app-name>-0 --containers
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='restarts={.status.containerStatuses[0].restartCount} last={.status.containerStatuses[0].lastState.terminated.reason}{"\n"}'
```

### 获取帮助

- [SurfSense 文档](https://www.surfsense.com/docs)
- [Docker 架构指南](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker.md)
- [Docker 访问指南](https://github.com/MODSetter/SurfSense/blob/v2.4.0/docs/architecture/docker-access.md)
- [SurfSense GitHub Issue](https://github.com/MODSetter/SurfSense/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

SurfSense 使用 [Apache License 2.0](https://github.com/MODSetter/SurfSense/blob/v2.4.0/LICENSE) 许可证。分发或运营该工作区前，请核对上游许可证以及第三方模型和服务条款。
