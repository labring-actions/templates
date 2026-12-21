# 在 Sealos 上部署和托管 Chili3D

Chili3D 是一款开源、浏览器原生的 3D CAD 工作空间，将 AI 辅助、参数化和直接建模统一在同一个文档、视口与撤销栈中。本 Sealos 模板以固定摘要的 `0.8.0` 版本作为单个加固的静态 Web Deployment 运行，并自动生成公网 HTTPS 入口。

![Chili3D 官方首页](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/chili3d/website-screenshot.webp)

## 关于 Chili3D 托管

Chili3D 将 OpenCascade 几何内核编译为 WebAssembly，并使用 Three.js 渲染视口。由于全部建模计算都在用户浏览器中完成，Sealos 模板不需要应用数据库、缓存、后端 API 或持久卷。容器只通过非特权 Nginx 进程提供编译后的 Web 包、约 10.7 MB 的 OpenCascade WebAssembly 模块、插件和静态资源。

模板封装了上游标签 `0.8.0`、提交 `e35a8eecba803a463698f2e49a7404f25c607ba5` 的固定摘要构建。构建阶段执行官方 Dockerfile 的 `npm install && npm run build`，运行阶段使用 `nginxinc/nginx-unprivileged:1.29.8-alpine` 提供 `dist/`，因此 Pod 以 UID/GID `101` 运行并监听容器端口 `8080`。ClusterIP Service、根路径 TLS Ingress 与 Sealos App 入口共同发布 `https://<app-host>.<Sealos domain>`。

2026-12-22 的线上验证在启用 WebGL 的 Chromium 中加载了已部署应用，新建文档、创建立方体、重命名、将高度从 `402.57` 修改为 `600`、导出有效的 STEP 与 STL 文件，并把该 STEP 文件重新导入空白文档。最终干净部署在 `6.14` 秒内达到 Ready。浏览器建模与 40 次并发静态资源下载期间的 `97.33` 秒 cgroup 观测记录了 `0.0442` 核 CPU 峰值与 `34.32Mi` 内存峰值，CFS 节流为 `0/173`，OOM 次数与重启次数均为零。

应用将文档保存在浏览器本地 IndexedDB 中，而不是保存在 Sealos Pod 上。可选的 AI 助手使用用户提供的密钥，从浏览器直接调用 LLM 端点；官方 `v0.8.0` 页面还包含 Microsoft Clarity 分析脚本。本模板不会安装服务端 AI 中继或分析后端。

## 常见使用场景

- **个人参数化 CAD**：在浏览器中绘制受约束的 2D 草图、拉伸或旋转成实体、编辑尺寸，并保留可编辑的特征树。
- **直接建模与几何修复**：导入现有的 STEP、IGES、BREP 或 STL 形体，在无需特征历史的情况下进行重形、圆角、倒角、修剪、偏移、分割或布尔运算。
- **AI 辅助零件设计**：接入 Anthropic 或兼容 OpenAI 的模型，用自然语言描述尺寸、圆角、孔、布尔运算、材质、测量或导出操作。
- **课堂与工作坊工作台**：为任意支持 WebAssembly 和 WebGL 2 的现代浏览器提供免安装 CAD 工作空间。
- **私有自托管静态分发**：在自己的 Sealos 命名空间中分发固定且可审计的 Chili3D 版本，无需依赖公共演示站点。

## Chili3D 托管依赖

- 一个 Sealos 命名空间，可容纳单副本 Deployment、一个 Pod、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。已验证的起始规格为请求 `50m` CPU、`12Mi` 内存，限制为 `500m` CPU、`128Mi` 内存。
- 不需要持久卷、外部数据库、Redis、KubeBlocks Cluster、ObjectStorageBucket、Secret 或 ConfigMap。Web 容器是无状态的。
- 支持 JavaScript、WebAssembly、WebGL 2 和 IndexedDB 的现代桌面浏览器。线上浏览器验证使用启用了硬件加速 WebGL 的 Chromium。
- 没有必填部署输入。`app_name` 与 `app_host` 均默认为 `chili3d-${{ random(8) }}`。
- 使用 AI 助手时，用户浏览器需要可选的外网 HTTPS 访问，以连接 Anthropic、OpenAI Completions、OpenAI Responses 或兼容 OpenAI 的端点。Sealos Pod 不代理模型请求。
- AI 助手需要用户自行提供 LLM 服务商 API Key。密钥仅保存在浏览器当前会话中，不会写入集群或模板。
- 文档容量取决于浏览器配置。服务端不保留用户数据，本模板也没有可扩容的 PVC。

### 部署依赖

- [Chili3D 官方网站](https://chili3d.com/) — 托管产品演示、功能展示、视频与浏览器入口。
- [Chili3D GitHub 仓库](https://github.com/xiangechen/chili3d) — 源代码、软件包、Issue、讨论和贡献指南。
- [Chili3D v0.8.0 README](https://github.com/xiangechen/chili3d/blob/0.8.0/README.md) — 功能概览、架构、本地开发与 Docker 说明。
- [官方 Dockerfile](https://github.com/xiangechen/chili3d/blob/0.8.0/Dockerfile) — 两阶段 Node 构建与 Nginx 静态文件镜像。
- [官方 Docker Compose 文件](https://github.com/xiangechen/chili3d/blob/0.8.0/compose.yml) — 单服务构建并映射端口 `8080`。
- [v0.8.0 发布标签](https://github.com/xiangechen/chili3d/releases/tag/0.8.0) — 固定构建对应的上游源码与发布说明。
- [Chili3D 许可证](https://github.com/xiangechen/chili3d/blob/0.8.0/LICENSE) — GNU Affero 通用公共许可证 v3.0。
- [Chili3D GitHub Discussions](https://github.com/xiangechen/chili3d/discussions) — 社区问答、工作流和建模指导。
- [Chili3D GitHub Issues](https://github.com/xiangechen/chili3d/issues) — 上游缺陷报告与支持。
- [Sealos 文档](https://sealos.io/docs) — App Store、Canvas、Kubernetes、网络与资源操作指南。

## 实现细节

**架构组件：**

- **Template CR（`Template/chili3d`）**：声明 Chili3D 标题、`https://chili3d.com` 官网、`xiangechen/chili3d` 仓库、作者 `xiangechen`、中英文描述与 README 链接、SVG 图标、官网截图、`tool` 分类，以及自动生成的 `app_name` 与 `app_host` 默认值。
- **Deployment（`${{ defaults.app_name }}`）**：运行一个副本，并设置 `deploy.cloud.sealos.io/minReplicas: "1"`、`deploy.cloud.sealos.io/maxReplicas: "1"`、`revisionHistoryLimit: 1` 和 `terminationGracePeriodSeconds: 30`。禁用 ServiceAccount Token 挂载，以非 root UID/GID `101:101` 运行，设置 `fsGroup: 101`、`fsGroupChangePolicy: OnRootMismatch` 和 `RuntimeDefault` seccomp。
- **应用容器（`${{ defaults.app_name }}`）**：运行固定摘要的 Chili3D 镜像，设置 `allowPrivilegeEscalation: false` 并丢弃全部 Linux 能力。Nginx 监听命名容器端口 `http`（`8080`），提供编译后的 Web 应用与静态资源。容器没有持久挂载，Nginx 临时文件保留在临时可写层中。
- **ClusterIP Service（`${{ defaults.app_name }}`）**：暴露 TCP 端口 `80`（命名 `http`），并转发到命名容器端口 `http`（`8080`）。
- **根路径 TLS Ingress（`${{ defaults.app_name }}`）**：使用 TLS Secret `${{ SEALOS_CERT_SECRET_NAME }}` 发布 `https://<app_host>.<SEALOS_CLOUD_DOMAIN>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求头与客户端请求体缓冲、四组 128k 大请求头缓冲、300 秒代理读写超时，以及 JavaScript、CSS、GIF、JPEG、PNG 资源的 30 天缓存。
- **Sealos App 入口（`${{ defaults.app_name }}`）**：创建名为 `Chili3D` 的 `link` 类型 App，使用 `displayType: normal`、生成的 HTTPS 地址和模板图标。
- **运行时清单**：一个 Deployment、一个应用容器、一个 ClusterIP Service、一条 TLS Ingress 和一个 App 入口。模板不创建 StatefulSet、PVC、Secret、ConfigMap、Job、CronJob、边车容器、数据库集群、ObjectStorageBucket 或 HorizontalPodAutoscaler。

**配置：**

- **镜像与来源**：`ghcr.io/yangchuansheng/chili3d:0.8.0@sha256:f9c979f1eb1dd337ae3fd239bbf964805289014a2f754ae915f21d53fbfd3341`，`imagePullPolicy: IfNotPresent`。构建基于上游标签 `0.8.0`、提交 `e35a8eecba803a463698f2e49a7404f25c607ba5`，执行官方 Dockerfile 构建阶段，并把 `dist/` 放入 `nginxinc/nginx-unprivileged:1.29.8-alpine`。
- **生成名称**：`app_name` 与 `app_host` 均默认为 `chili3d-${{ random(8) }}`。Service、Ingress、Deployment 与 App 使用 `${{ defaults.app_name }}`，Ingress 主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。
- **运行时环境**：`TZ=Asia/Shanghai`。Pod 中不注入数据库、密码、Token 或 API Key。
- **端口与公开路由**：Nginx 监听容器端口 `8080`，Service 将端口 `80` 转发到 `8080`，TLS Ingress 发布根路径 `/`。已验证路径包括 `/`（HTTP `200`、`text/html`、`<title>Chili3D</title>`）、`/main.js`（`560,250` 字节）、`/index.css`、`/favicon.svg`、`/dbdfd306f73db9ae.wasm`（`10,678,493` 字节、`application/wasm`）、`/videos.json`，以及 `/plugins/` 下的内置插件清单与脚本。不存在的静态路径（例如 `/does-not-exist-qa.js`）返回正常的 Nginx HTTP `404`。
- **健康探针**：启动、就绪和存活探针均使用端口 `http` 上的 `GET /`。启动探针每 5 秒执行、超时 3 秒、失败阈值 12；就绪探针每 10 秒执行、超时 3 秒、阈值 3；存活探针每 30 秒执行、超时 3 秒、阈值 3。
- **Ingress 行为**：HTTP 请求会重定向至 HTTPS。Ingress 接受最高 `32m` 的请求体，使用 300 秒代理读写超时，设置 64k 代理与客户端请求体缓冲，并为 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg`、`.png` 文件添加 30 天公共缓存头。WebAssembly 文件以 `application/wasm` 提供。
- **浏览器存储与首次运行**：没有服务端登录、账户表、默认管理员或环境变量注入凭据。首页提供 **New Document** 与 **Open Document**；新建文档会直接进入浏览器 CAD 工作区。文档和最近项目列表保存在用户浏览器配置中对应部署来源的 IndexedDB 内，不存在于 Sealos PVC 或服务器文件系统。
- **语言与工作区控制**：界面提供英语、巴西葡萄牙语、俄语和简体中文，支持浅色、深色与跟随系统主题；提供 Chili3d、Revit、Blender、Creo、Solidworks 导航方案，以及转盘或轨迹球环绕模式。工作区包含 Basic、Parametric、Manager 与 Plugins 功能区。
- **AI 助手配置**：AI Assistant Settings 面板支持 Anthropic API、Completions API 和 Responses API 服务商，可配置 Base URL、模型、思考深度、上下文窗口和 API Key。请求由浏览器直接发送到所配置的端点。界面声明 API Key 不会写入浏览器存储，每次会话可重新输入。线上验证打开并检查了该设置面板，但未执行计费的真实 LLM 推理。
- **插件与本地桥接**：内置宏编辑器和 Rete.js 可视化编程插件从 `/plugins/` 加载。上游还支持通过 `?plugin=<url>` 加载运行时插件，以及通过 `?bridge=<port>` 连接可选的本地 MCP 桥接进程；Sealos 模板不提供桥接服务，也不依赖这两项功能。
- **分析说明**：上游 `v0.8.0` 的 `public/index.html` 会加载 Microsoft Clarity。若环境不允许统计分析，可从该文件移除 Clarity 脚本并重新构建镜像。
- **安全上下文**：Pod 与容器以非 root UID/GID `101:101` 运行，使用 `fsGroup: 101` 和 `OnRootMismatch`，启用 `RuntimeDefault` seccomp，禁止权限提升，丢弃全部 Linux 能力，并禁用 ServiceAccount Token 挂载。容器内不存在可写持久卷或集群凭据。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chili3D Nginx 容器（`${{ defaults.app_name }}`） | 50m | 500m | 12Mi | 128Mi | 无；无状态静态资源，文档保存在浏览器 IndexedDB |

2026-12-22 的资源调优使用全新的 `500m` CPU / `128Mi` 内存部署、浏览器建模操作以及 40 次并发静态资源下载。Pod 在 `6.14` 秒内达到 Ready，59 个采样、`97.33` 秒的 cgroup 窗口记录了 `0.0442` 核 CPU 峰值（`500m` 限制的 `8.84%`）、`34.32Mi` 内存峰值、`0/173` CFS 节流、零 OOM、零重启，并且全部采样均保持 Ready。请求采用最低阶梯档位 `50m` CPU / `12Mi` 内存，限制采用应用允许的最低档位 `500m` CPU / `128Mi` 内存。只有面向大量并发用户时，才需要把内存提升到 `256Mi` 或更高，并将 CPU 提升到 `1` 或以上；典型浏览器使用主要由客户端设备自身的 CPU 和 GPU 承担。

## 为什么在 Sealos 上部署 Chili3D？

- **一键部署 CAD 工作空间**：通过一份可审查的模板创建 Deployment、Service、TLS Ingress 和 App 卡片，并自动获得 HTTPS 地址。
- **零外部服务**：完整 Web 分发层无需数据库、Redis、对象存储桶或持久卷即可运行。
- **实测轻量基线**：从 Sealos 最低阶梯档位（`50m` / `12Mi` 请求与 `500m` / `128Mi` 限制）起步，浏览器与下载负载下峰值 CPU 使用率为 `8.84%`，内存峰值为 `34.32Mi`。
- **Kubernetes 基础能力**：以标准 Pod 运行，具备健康探针、非 root UID/GID `101`、能力丢弃和声明式配置。
- **Canvas 运维**：在 Sealos 控制台查看 Deployment、Pod、Service、Ingress、日志、事件和资源卡片。
- **上线即公网 HTTPS**：自动获得 TLS 主机名、HTTP 到 HTTPS 重定向与 App Store 卡片。
- **固定私有版本**：分发精确的 `0.8.0` 镜像摘要，需要在未来升级时，也可基于已验证的上游标签重新构建。
- **按量付费扩容**：在 Canvas 中调整副本数或 CPU、内存，同时把浏览器端 CAD 计算留在用户设备上。
- **开源可控**：在自有基础设施上运行 AGPL-3.0 应用，模型文档可随时导出为标准 CAD 文件。

## 部署指南

1. 打开 [Chili3D 模板](https://sealos.io/products/app-store/chili3d) 并点击 **Deploy Now**。
2. 保留或自定义自动生成的 `app_name` 与 `app_host`。没有必填输入，也没有数据库或存储选项。拉取固定镜像并通过探针通常需要 2-3 分钟。
3. 打开 Canvas，确认 Deployment 为 `1/1 Ready`、Pod 为 `Running` 且重启次数为零，Service、Ingress 与 App 入口均已创建。预期不会出现 PVC、Secret 或 ConfigMap。
4. 检查公网入口、静态资源包与容器日志：

```bash
BASE="https://<app-host>.<Sealos domain>"
curl -o /dev/null -w '%{http_code}\n' "$BASE/"
curl -sSI "$BASE/dbdfd306f73db9ae.wasm" | grep -i '^content-type'
kubectl -n <namespace> logs deployment/<app-name> --tail=100
```

预期结果为：`/` 返回 HTTP `200`，OpenCascade 模块的响应头为 `content-type: application/wasm`，Nginx 启动与访问日志保持干净。
5. 在支持 WebAssembly 和 WebGL 2 的现代浏览器中打开 App 卡片或 `https://<app-host>.<Sealos domain>/`。无需注册或登录。
6. 点击 **New Document**，在 Basic 功能区选择 **Box**，然后在视口中点击三个点创建实体。在 Items 树中选择该实体，并在 Properties 中修改尺寸，以确认直接编辑生效。
7. 打开 Import/Export 分组，选择 **Export**，选取 `.step` 或 `.stl` 并下载所选实体。再新建空白文档，选择 **Import** 导入刚才导出的 STEP 文件，验证往返流程。
8. 如需使用 AI 助手，打开 **AI Assistant → Settings**，选择 Anthropic、Completions 或 Responses，并填入自己的 Base URL、模型与 API Key。集群中不保存任何服务商密钥。
9. 刷新页面，确认最近项目列表反映当前浏览器中保存的文档。若需要在其他浏览器或设备继续工作，请导出为 STEP、IGES、BREP 或 STL 后再导入。
10. 使用结束后删除 Instance。由于模板没有 PVC 或外部存储，命名空间中不会遗留数据卷；导出文件与浏览器本地文档仍保留在您保存的位置。

## 访问与首次使用

公网入口为 `https://<app-host>.<Sealos domain>/`。Chili3D 没有服务端账户，没有默认用户名或密码，没有注册步骤，也没有密码找回流程。

1. 打开生成的 URL。首页显示 **New Document**、**Open Document**、语言、主题、3D 导航、环绕控制、最近项目以及社区视频。
2. 选择界面语言，并按需设置主题或导航方案。
3. 点击 **New Document** 进入 CAD 工作区。主 WebGL 画布与 OpenCascade WebAssembly 内核会在浏览器中加载；状态栏错误计数器应显示 `错误: 0`（英文界面为 `Errors: 0`）。
4. 使用 Basic 功能区创建几何体，或切换到 Parametric 使用草图和特征时间线。Items 树和 Properties 面板会显示当前模型。
5. 如需连接 LLM，打开 **AI Assistant → Settings**，选择服务商，填写端点、模型、思考深度、上下文窗口和 API Key，然后点击 **Save**。密钥来自您自己的服务商账户，仅保存在当前会话中，不会写入集群。
6. 由于账户数据完全位于浏览器本地，服务端没有密码重置能力。清理浏览器配置、使用无痕窗口、更换主机名或切换设备都会看不到此前保存的本地文档。重要模型请及时导出，并可在需要本地恢复时备份浏览器配置。

线上浏览器验证打开了首页、新建文档、绘制立方体、确认 WebGL 画布渲染，并完成属性编辑，全程未出现界面错误。由于没有可用的 LLM 凭据，未执行端到端模型推理测试。

## 使用 Chili3D

### 直接建模与参数化建模

**Basic** 功能区可创建直线、圆弧、矩形、立方体和拉伸，并执行移动、旋转、镜像、阵列、修剪、延伸、圆角、倒角、抽壳、缝合、简化、分解、布尔并集、差集与交集。**Parametric** 功能区提供草图、约束、尺寸、拉伸、旋转、放样、扫掠、加厚、筋、螺旋线、孔、分割、阵列和抽壳等特征建模能力。特征保留在 Items 树中并按顺序重放，修改上游尺寸会重建下游几何体。

**Properties** 面板显示所选形体的名称、变换矩阵、材质、形状类型、位置、长、宽和高。线上验证把立方体重命名为 `Sealos Cube`，并将高度从 `402.57` 改为 `600`，确认视口与属性模型同步更新。

### 导入、导出与文件格式

使用 Import/Export 分组中的 **Import** 加载 `.step`、`.stp`、`.iges`、`.igs`、`.brep` 和 `.stl` 文件。使用 **Export** 写出 `.step`、`.iges`、`.brep`、`.stl`、`.stl binary`、`.ply`、`.ply binary` 或 `.obj`。导出面板支持选择一个或多个模型，并可选择合并为单个文件。

线上验证把编辑后的立方体导出为 `Sealos Cube.step`（15.8 KB，ISO-10303-21 Open CASCADE 8.0 模型）和 `Sealos Cube.stl`（2.6 KB，12 个三角面）。随后将 STEP 文件导入全新文档，Items 树中出现 `sealos-cube.step` 及其子项 `Open CASCADE STEP translator 8.0 1`，且未产生错误。

### AI 助手

AI 助手与当前文档、选择集、特征树和撤销栈共享同一状态。其设置支持 Anthropic API、OpenAI Completions API 和 OpenAI Responses API。模型支持工具调用时，助手可以检查模型、创建或修改几何体、执行参数化或程序化操作、测量形体、修改材质、管理变量、调整视图并导出结果。

模型请求由浏览器直接发往所配置的服务商，因此服务商必须允许浏览器跨域访问，用户网络也必须能够出站访问 HTTPS。API Key 不会写入浏览器存储或 Kubernetes Secret。Sealos 验证期间未执行真实服务商请求；依赖 AI 工作流前，请先验证所选端点、模型名称和 API Key。

### 插件与工作区工具

内置 **Plugins** 功能区从 `/plugins/` 加载宏编辑器和可视化编程插件。工作区还包含动态工作平面、测量、曲线投影、创建组、镜像、截面、相机记忆、捕捉、追踪、主题切换和国际化。上游运行时插件可通过 `?plugin=<url>` 加载；若本地运行独立桥接进程，可通过 `?bridge=<port>` 启用可选 MCP 桥接。

## 文档、浏览器存储与备份

- **服务端状态**：Pod 不保存用户项目，也不挂载 PVC。重启或替换 Pod 不会迁移文档，因为文档从未离开浏览器 IndexedDB。
- **浏览器状态**：文档、撤销历史元数据、最近项目、设置和插件偏好保存在对应部署来源的浏览器配置中。只有使用相同主机名和相同浏览器配置时，才能看到此前保存的文档。
- **可移植备份**：将重要作品导出为 STEP、IGES、BREP 或 STL，并保存到自有文件系统或版本控制、对象存储备份中。这些格式也可用于其他 CAD 工具。
- **升级**：更新容器镜像会改变同一来源下提供的静态资源。已有的 IndexedDB 文档仍保留在浏览器中，但在采用新镜像版本前，应通过导出文件确认兼容性。
- **分析与 AI 数据**：官方 `v0.8.0` 包包含 Microsoft Clarity 脚本，AI 助手也会把提示发送给第三方服务商。请按隐私要求评估，必要时移除 Clarity 并重新构建，同时明确允许使用的模型服务商。
- **删除**：删除 Instance 会移除 Deployment、Pod、Service、Ingress 和 App 入口。服务端不会遗留需要备份的项目数据。

## 扩缩容

模板通过 `deploy.cloud.sealos.io/minReplicas: "1"` 与 `deploy.cloud.sealos.io/maxReplicas: "1"` 将 Deployment 固定为单个副本，并设置 `spec.replicas: 1`。容器是无状态静态文件服务器：每个副本提供相同的不可变 `dist/` 包，用户文档、AI 密钥和撤销栈都保存在浏览器中。对于个人或小团队工作空间，单副本已经足够，并在建模与并发下载负载下验证出 `0.0442` 核 CPU 峰值和 `34.32Mi` 内存峰值。

面向大量并发用户或更大的静态资源下载时，可通过 Canvas 提高 `spec.replicas`，或同步修改 Deployment 注解；Service 会在相同的 Pod 之间负载均衡，无需跨副本同步状态。请至少保留已验证的 `50m` / `12Mi` 请求和 `500m` / `128Mi` 限制。若并发下载或大量客户端造成 CPU、内存压力，应每次只调整一个维度到下一个 Sealos 阶梯档位，等待全新滚动更新，执行两个代表性操作，检查日志，并观察至少 60 秒，确认无 OOM、无重启、CPU 低于限制的 70%、CFS 节流低于 10%。

由于模板不创建 PVC，服务端不存在存储扩容路径。存储增长发生在各用户的浏览器配置中。要支持更大或更长期的项目，请定期导出 CAD 文件，确保客户端有足够浏览器存储空间，并在升级服务端镜像时保持相同来源。

## 故障排查

### 视口空白、WebAssembly 失败或 WebGL 报错

**症状：** 首页可以加载，但点击 **New Document** 后画布空白，浏览器控制台报告 WebAssembly 或 WebGL 错误，或状态栏出现错误计数。

**原因与修复：** Chili3D 需要 WebAssembly、WebGL 2 和 IndexedDB。请在最新桌面浏览器中启用硬件加速与 WebGL，打开 `chrome://gpu` 或浏览器对应的诊断页面，并禁用会阻止 WebAssembly 或 IndexedDB 的扩展。确认 WASM 资源以正确的内容类型提供：

```bash
curl -sSI "https://<app-host>.<Sealos domain>/dbdfd306f73db9ae.wasm" | grep -i '^content-type'
```

预期响应为 `application/wasm`。若该文件返回 `404`，请检查运行镜像摘要是否为 `0.8.0`，以及 Ingress 的 `/` 路径是否正确指向端口 `80` 的 Service。

### Pod 未就绪或公网地址返回 502

**症状：** Deployment 持续低于 `1/1`，Pod 显示 `ImagePullBackOff`，或公网地址返回 `502`、`503`。

**原因与修复：** 确认 GHCR 镜像摘要可拉取，且 Pod 可以访问镜像仓库。检查滚动状态、事件、探针与 Nginx 启动日志：

```bash
kubectl -n <namespace> get deployment,pod,svc,ingress | grep <app-name>
kubectl -n <namespace> describe pod -l app=<app-name>
kubectl -n <namespace> logs deployment/<app-name> --tail=200
```

容器以 UID/GID `101` 监听 `8080`；除非同步调整 Nginx 配置，否则不要覆盖容器启动命令或端口。若滚动更新出现 OOMKilled 或 CPU 节流，请恢复已验证的 `500m` / `128Mi` 档位，或每次只提高一个维度。

### 大文件导入或导出触发 HTTP 413

**症状：** 导入较大的 STEP 或网格文件失败，浏览器出现网关错误，或 Ingress 日志包含 `413 Request Entity Too Large`。

**原因与修复：** 模板设置 `nginx.ingress.kubernetes.io/proxy-body-size: 32m`。请缩减模型或拆分、合并组件，或在确实需要更大文件时提高 Ingress 的该注解，然后在新标签页重试。Ingress 还设置了 `300` 秒代理超时；超大模型转换应分块进行。导出面板只导出已选模型，点击确认按钮前请确保至少选中一个模型。

### AI 助手无响应、鉴权失败或 CORS 错误

**症状：** 在 AI 面板点击发送无反应，界面显示 API 错误，或浏览器控制台出现 `401`、`403`、`404`、`CORS` 或网络超时。

**原因与修复：** 打开 **AI Assistant → Settings**，核对服务商、Base URL、模型、思考深度、上下文窗口与 API Key。模型名称必须在所选端点中存在，密钥必须对该服务商有效，且浏览器必须允许跨域访问该端点。应从用户浏览器而非 Pod 测试连通性：

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://api.anthropic.com/
```

Sealos Pod 不代理模型流量，因此集群网络策略无法修复浏览器 CORS 或服务商错误。若会话过期，请移除并重新输入密钥；密钥按要求仅保存在当前会话。

### 更换设备、浏览器或主机名后文档消失

**症状：** 首页不再显示此前创建的文档，或新浏览器中的最近项目列表为空。

**原因与修复：** 文档保存在当前浏览器配置中对应精确来源的 IndexedDB 内。另一台设备、另一个浏览器、无痕窗口、清理站点数据或更改主机名都会访问不同的 IndexedDB 存储。请回到原来的浏览器配置与来源，或导入此前导出的 STEP、IGES、BREP、STL 文件。为确保可移植性，请在每次建模后导出重要作品。

### 更新镜像后界面仍显示旧版本

**症状：** Pod 已运行新镜像，但浏览器仍显示旧界面，或静态资源缺失。

**原因与修复：** Ingress 会缓存 `.js`、`.css`、`.gif`、`.jpg`、`.jpeg`、`.png` 响应 30 天。请强制刷新或清除站点缓存文件后重新打开 App 卡片。确认新 Pod 的镜像摘要，并检查浏览器是否仍在使用此前部署遗留的 Service Worker 或缓存包：

```bash
kubectl -n <namespace> get pod -l app=<app-name> -o jsonpath='{range .items[*].spec.containers[*]}{.image}{"\n"}{end}'
```

### Nginx 日志显示缺失资源 404

**症状：** `kubectl logs` 中出现 `open() ... failed (2: No such file or directory)` 以及针对某路径的 HTTP `404`。

**原因与修复：** 请求静态包中不存在的资源时，Nginx 返回正常的 `404`。线上验证使用 `/does-not-exist-qa.js` 验证了该行为，属于预期结果。请确认缺失路径是否应属于 `v0.8.0` 的 `dist/` 包，并确认 `/main.js` 与 `/dbdfd306f73db9ae.wasm` 返回 `200`。若实际界面资源持续出现 404，通常意味着缓存了过期的 HTML 页面，或反向代理重写配置异常。

更多上游帮助请参阅 [Chili3D README](https://github.com/xiangechen/chili3d/blob/0.8.0/README.md)、[GitHub Issues](https://github.com/xiangechen/chili3d/issues)、[Discussions](https://github.com/xiangechen/chili3d/discussions) 和 [Sealos 文档](https://sealos.io/docs)。

## 许可证

Chili3D 采用 [GNU Affero 通用公共许可证 v3.0](https://github.com/xiangechen/chili3d/blob/0.8.0/LICENSE)。`cpp/` 下的 C++ WebAssembly 模块采用 LGPL-3.0。非特权 Nginx 基础镜像采用 Apache-2.0。本 Sealos 模板遵循 `labring-actions/templates` 仓库的许可证；集成的第三方组件保留各自许可证。
