# 在 Sealos 上部署和托管 SolidCraft

SolidCraft 是一款面向浏览器、桌面端和脚本自动化的开源参数化 3D CAD 应用。本 Sealos 模板以单副本静态 Nginx Deployment 提供官方 `solidcraft-web` 0.67.1 构建，通过托管 HTTPS Ingress 发布，并把设计文件保存在每位访客的浏览器中。

![SolidCraft 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/solidcraft/website-screenshot.webp)

## 关于 SolidCraft 托管

SolidCraft 编译为 WebAssembly 并完全在访客浏览器中运行。固定镜像 `ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2` 使用非特权 Nginx 在 `8080` 端口提供 `/srv/solidcraft/` 下的静态应用。ConfigMap 提供顶层 Nginx 进程配置，Deployment 运行一个加固容器，ClusterIP Service 与 TLS Ingress 发布生成的 HTTPS 主机名。

所有 CAD 计算、文件处理和持久化都在浏览器本地完成。用户通过应用保存的设计写入与源绑定的 OPFS 文件系统，本地导出通过浏览器常规下载流程保存。Pod 不需要后端 API、数据库、缓存、对象存储桶、账号系统、初始化 Job 或持久化卷。

2026-12-19 的 Sealos 线上验证确认 `/` 与 `/build.json` 返回 HTTP 200，WebAssembly 载荷支持 HTTP 206 字节范围响应，缺失资源返回 HTTP 404。浏览器创建了 `40 × 30 × 15 mm` 长方体，实体检查结果为封闭实体、6 个平面、12 条边、8 个顶点、体积 `18000 mm³`；保存到 `/opfs/solidcraft-final-qa.sc` 后刷新页面，文件以相同几何体和包围盒重新打开。首次远程浏览器加载传输约 `101.5 MB` WebAssembly，解码约 `259.6 MB`，耗时约 `205` 秒；后续访问复用浏览器缓存和服务工作线程。

## 常见使用场景

- **机械零件设计**：通过受约束草图、拉伸、旋转、扫掠、放样、圆角、抽壳、孔、螺纹和阵列创建可编辑零件。
- **钣金与加工**：创建法兰、卷边、切口与折弯扣除，展开平面图并导出 DXF 供切割使用。
- **产品装配**：通过关节、齿轮和凸轮组合零件，执行运动学分析、干涉检查，并生成爆炸视图和物料清单。
- **工程图与渲染**：生成带尺寸和零件序号的视图，或使用材质、棚拍灯光与 HDR 环境渲染产品图像。
- **教学与快速评审**：分享网址后，学生或评审者可在支持本地浏览器存储的现代浏览器中直接打开示例或设计。
- **自动化与插件工作流**：通过浏览器命令 API、桌面端 MCP 服务、CLI 或沙箱化 WebAssembly 插件驱动同一套命令引擎。

## SolidCraft 部署依赖

- 可调度单个已验证容器的 Sealos 工作区，配置 `1` CPU 与 `128Mi` 内存上限，以及 `100m` CPU 与 `12Mi` 内存请求。
- 支持 WebAssembly、WebGL2 或 WebGPU，以及源私有文件存储的现代浏览器。
- 公网 HTTPS 入口，使浏览器把站点视为安全上下文并开放 OPFS 存储；Sealos Ingress 提供托管主机名和 TLS 证书。
- 足够的浏览器缓存和本地磁盘空间，以承载约 `101.5 MB` 首次传输与 `259.6 MB` 解码后的 WebAssembly 载荷，并在浏览器配置目录中保留保存设计和导出的空间。
- 访客浏览器可访问生成的 HTTPS 主机名，以完成首次静态资源下载和后续服务工作线程更新。运行中的容器无需出网能力。
- 无需外部数据库、Redis、对象存储、消息队列或持久化卷。模板只创建无状态静态 Web 工作负载。

### 部署相关链接

- [SolidCraft 官网](https://solidcraft.io/)：产品介绍、下载入口与浏览器体验地址。
- [SolidCraft 文档](https://docs.solidcraft.io/)：用户指南、功能参考、脚本、文件格式与自托管说明。
- [SolidCraft GitHub 仓库](https://github.com/tangency-labs/solidcraft)：源码、命令参考、插件运行时与问题追踪。
- [Docker 自托管指南](https://docs.solidcraft.io/guide/getting-started.html#self-hosting-with-docker)：官方容器与反向代理说明。
- [官方 Dockerfile](https://github.com/tangency-labs/solidcraft/blob/main/packaging/docker/Dockerfile)：静态站点构建与非特权 Nginx 运行定义。
- [官方 Docker Compose 文件](https://github.com/tangency-labs/solidcraft/blob/main/packaging/docker/compose.yaml)：上游容器契约，包含 `8080` 端口、只读运行与能力移除。
- [SolidCraft Web 容器镜像](https://github.com/tangency-labs/solidcraft/pkgs/container/solidcraft-web)：模板使用的已发布 `solidcraft-web` 镜像。
- [SolidCraft v0.67.1 发布页](https://github.com/tangency-labs/solidcraft/releases/tag/v0.67.1)：与固定镜像摘要对应的版本。
- [SolidCraft 支持与问题反馈](https://github.com/tangency-labs/solidcraft/issues)：上游缺陷报告与功能请求。

## 实现细节

**架构组件：**

- **Template CR（`Template/solidcraft`）**：定义 SolidCraft 标题、官网、GitHub 仓库、中英文描述、图标、官网截图、README 链接，以及自动生成的 `app_name` 与 `app_host` 默认值。
- **Deployment（`${{ defaults.app_name }}`）**：固定运行单副本，设置 `revisionHistoryLimit: 1`，Launchpad 最小和最大副本数均固定为 `1`。Pod 禁用 ServiceAccount token 挂载，以 UID/GID `101:101` 和 `fsGroup: 101` 运行，启用 `fsGroupChangePolicy: OnRootMismatch` 与 `RuntimeDefault` seccomp。
- **SolidCraft 容器（`${{ defaults.app_name }}`）**：运行固定镜像 `ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2`，启用 `readOnlyRootFilesystem: true`、`allowPrivilegeEscalation: false` 并移除全部 Linux capabilities。它在名为 `http` 的 `8080/tcp` 端口提供静态 WASM 应用。
- **ConfigMap（`${{ defaults.app_name }}`）**：以键 `vn-etcvn-nginxvn-nginxvn-conf` 保存顶层 Nginx 配置，只读挂载到 `/etc/nginx/nginx.conf`。配置设置单个工作进程，把日志输出到 stdout 与 stderr，把 pid 和临时目录放到 `/dev/shm`，并包含镜像中的 `/etc/nginx/conf.d/*.conf`。
- **应用 Service（`${{ defaults.app_name }}`）**：ClusterIP Service 以名为 `http` 的 `80/tcp` 端口暴露服务并转发到容器 `8080/tcp`，带有匹配的 `app` 与 `cloud.sealos.io/app-deploy-manager` 标签。
- **根路径 Ingress（`${{ defaults.app_name }}`）**：使用托管通配符 TLS Secret 发布 `https://<app_host>.<Sealos 域名>`，启用 HTTP 到 HTTPS 重定向、`32m` 请求体上限、64k 请求头与代理缓冲区、300 秒代理读写超时，并对 JS、CSS、GIF、JPEG 和 PNG 响应应用 30 天缓存规则。
- **Sealos 应用入口（`${{ defaults.app_name }}`）**：名为 `SolidCraft` 的 `link` 类型 App 从 Launchpad、Sealos Desktop 和 Canvas 打开生成的 HTTPS 根地址。
- **运行资源清单**：一个 Template CR、一个 ConfigMap、一个包含单个容器的 Deployment、一个 ClusterIP Service、一个 TLS Ingress 和一个 App 入口。模板不创建初始化容器、边车容器、Job、PVC、数据库、缓存、对象存储桶、Secret 输入或额外公网 Service。

**配置：**

- **镜像与端口**：`ghcr.io/tangency-labs/solidcraft-web:0.67.1@sha256:7af6b6e701895ad362471331f7315fd7193ed29d73a8f30372c3897728870fb2`，使用 `imagePullPolicy: IfNotPresent`。Nginx 监听容器端口 `8080/tcp`；Service 向 Ingress 暴露 `80/tcp`。
- **公网主机与 TLS**：Ingress 主机为 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，使用 `secretName: ${{ SEALOS_CERT_SECRET_NAME }}`。App 入口指向 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。默认 `app_host` 使用 `solidcraft-${{ random(8) }}`。
- **静态内容与缓存**：镜像以 `try_files $uri $uri/ =404` 提供 `/srv/solidcraft/`，对应用资源启用 gzip，对应用壳设置重新验证，对带内容哈希的资源设置一年不可变缓存。Ingress 对匹配的 JS、CSS、GIF、JPEG 和 PNG 路径追加 30 天公共缓存策略。
- **请求处理**：Ingress 允许最大 `32m` 请求体，使用 64k 请求与代理缓冲区，启用 TLS 重定向，并设置 300 秒代理读写超时。
- **Nginx 运行配置**：ConfigMap 使用 `worker_processes 1`，把访问日志和错误日志输出到 stdout 或 stderr，设置 `pid /dev/shm/nginx.pid`，并将 proxy、client-body、FastCGI、uWSGI 和 SCGI 临时路径指向 `/dev/shm`。`NGINX_ENTRYPOINT_QUIET_LOGS=1` 让只读文件系统启动保持安静。
- **安全上下文**：Pod 以 UID/GID `101:101` 非 root 运行，启用 `RuntimeDefault` seccomp，不挂载 ServiceAccount token，禁止提权，使用只读根文件系统，并移除全部 capabilities。
- **健康探针**：启动探针与就绪探针每 5 秒调用命名端口 `http` 上的 `GET /`，超时 5 秒，失败阈值分别为 `30` 与 `3`。存活探针每 20 秒调用 `GET /`，超时 5 秒，失败阈值 `3`。
- **输入与凭据**：模板除自动生成的 `app_name` 和 `app_host` 默认值外不暴露运行时输入，也不定义 Secret 或凭据值。应用没有登录层。
- **持久化与浏览器行为**：服务器不挂载 PVC 或卷。SolidCraft 中保存的设计位于访客的原生私有 OPFS 存储，作用域绑定到生成的 HTTPS 主机名和浏览器配置文件。客户端导出可保存到本地文件。
- **时区与首次启动**：未设置 `TZ` 变量；容器内 Nginx 访问日志使用 UTC 时间戳。容器从镜像内置静态站点直接启动，不需要引导下载或 Job，镜像就绪后即可提供 `/`，全部应用状态都保存在 Pod 之外。

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| SolidCraft Web 容器 | 100m | 1 | 12Mi | 128Mi | 无；只读根文件系统的静态镜像 |

2026-12-19 的 Sealos 线上调优首先在 `87.81` 秒内测试 `500m` CPU 上限与 `128Mi` 内存。采样峰值为 `0.2374` 核 CPU 与 `8.07Mi` 工作内存，CFS 限流为 `17/41` 个周期（`41.46%`），超过 `10%` 验收上限。把 CPU 上限提高到 `1` 后限流消失，内存保持 `128Mi`。`1` CPU / `128Mi` 的首次 `71.76` 秒采样记录 CPU 峰值 `0.1572` 核、内存峰值 `11.96Mi`、CFS 限流 `0/46` 个周期，零 OOM、零重启并持续就绪。

浏览器与保存/重开检查完成后的最终 `69.16` 秒稳定性运行在 `1` CPU / `128Mi` 下采集 20 个样本。它记录 CPU 峰值 `0.0093` 核、内存峰值 `7.95Mi`、CFS 限流 `0/52` 个周期（`0%`）、零 OOM、零重启、所有样本均 Ready、采样错误为零。容器日志只包含正常静态资源响应与健康探针。请求值采用 Sealos 资源阶梯的 `100m` CPU 与 `12Mi` 内存，验证后的上限为 `1` CPU 与 `128Mi` 内存。

## 为什么在 Sealos 上部署 SolidCraft？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，在一个工作流中提供发布 SolidCraft 所需的计算、网络与运维能力：

- **一键部署**：通过一个模板启动固定静态 Web 镜像、ConfigMap、Service、TLS Ingress 和应用入口。
- **托管 Kubernetes 基础**：在托管 Kubernetes 资源上运行工作负载，并从 Sealos Canvas 查看 Deployment 状态、Pod、Service、事件与日志。
- **自动公网 HTTPS**：无需配置独立 Ingress 控制器即可获得带证书的主机名，满足浏览器 OPFS 保存与服务工作线程需求。
- **浏览器侧持久化设计**：CAD 文件保存在每位用户的源私有浏览器存储中，可跨 Pod 重启和镜像升级保留，无需维护服务端数据库或 PVC。
- **按量付费资源**：从实测的 `100m / 12Mi` 请求配置起步，并随流量变化在资源卡片上调整 CPU 或内存。
- **Canvas、AI 对话与资源卡片**：在一个控制台中查看无状态资源集合、阅读日志并交互式调整容器规格。

## 部署指南

1. 打开 [SolidCraft 模板](https://sealos.io/products/app-store/solidcraft) 并点击 **Deploy Now**。
2. 确认自动生成的应用名与公网主机，保持默认值并提交部署。
3. 镜像可用时，典型部署会在 2-3 分钟内完成。在 Canvas 中查看 Deployment、Pod、ConfigMap、Service、Ingress 与 App 资源。
4. 等待 Pod 显示 `1/1 Running` 且重启次数为零。容器以 UID/GID `101:101` 运行并使用只读根文件系统，不需要初始化 Job 或 PVC。
5. 打开生成的 HTTPS 地址或 SolidCraft 应用卡片。首次加载会下载并解码 WebAssembly 应用；网络较慢时请预留约三到四分钟等待编辑器出现。
6. 新建设计、绘制矩形草图、约束尺寸、拉伸为实体，并检查质量属性。线上验证创建了 `40 × 30 × 15 mm` 长方体，体积 `18000 mm³`，包含 6 个平面、12 条边和 8 个顶点。
7. 使用 **File → Save** 或 **Save As** 把设计保存到浏览器存储。刷新页面，重新打开已保存设计，并确认体积、包围盒与时间线保持一致。
8. 在测试浏览器存储清理或变更主机名之前，先把备份副本导出到本地计算机，格式可选 `.sc`、STEP、STL 或 3MF。
9. 查看 Pod 日志，确认 `/` 与 `/build.json` 持续返回 `200`，随后删除临时设计和未使用的测试部署。

## 访问与浏览器存储

公网入口为 `https://<app_host>.<Sealos 域名>/`。SolidCraft 没有用户名/密码账号体系、自助注册流程、默认管理员密码、API 密钥或密码找回路径。任何能够访问该主机名的用户都可使用编辑器，服务器不保存用户设计。

1. 打开生成的 HTTPS 地址或点击 SolidCraft 应用卡片。静态应用直接加载，不显示登录页。
2. 创建或编辑设计。浏览器保存使用与源绑定的 OPFS 存储，作用域取决于精确的协议、主机名和浏览器配置文件。
3. 线上验证中，保存到 `/opfs/solidcraft-final-qa.sc` 并刷新页面后，文件以 `solidcraft-final-qa`、`dirty=false`、`18000 mm³` 体积和相同包围盒重新打开。
4. 使用 **File → Save As** 与导出命令把持久备份保存到本地存储。清理站点数据、使用隐私窗口、切换浏览器或设备、或者变更主机名都会创建不同的存储作用域，先前保存在浏览器中的设计将不可见。
5. 保持托管 HTTPS 证书有效。OPFS 需要安全上下文；局域网或远程主机上的明文 HTTP 不提供相同的浏览器存储能力。

## 使用 SolidCraft

### 创建并检查参数化零件

以毫米或英寸新建设计，选择草图平面，并绘制带尺寸与几何约束的几何图形。完成草图后添加拉伸、旋转、扫掠、放样、圆角、抽壳、孔或阵列特征。每个操作都保留在可编辑时间线中，修改尺寸或命名参数会重建依赖特征。

浏览器构建还支持官方文档所述的装配、钣金、2D 工程图、渲染与导入导出流程。使用功能区中的 **Tools** 与 **Inspect** 可以检查实体有效性、面与边数量、包围盒、体积、表面积以及干涉结果。

### 保存、重开与导出设计

应用把新设计保存为 `.sc` 容器，继续支持旧版 `.solidcraft` 文件，并支持普通 JSON 导入。浏览器保存留在当前 HTTPS 源的 OPFS 中。本地导出和下载可在不同机器之间迁移设计，或保留独立备份。

官方格式覆盖 STEP、IGES、3MF、STL、OBJ、glTF 与 OpenUSD 导入导出，FreeCAD 与 Rhino 导入，面向机器人的 URDF 输出，DXF 钣金展开图，以及 PDF、SVG、PNG 或 DXF 格式的 2D 工程图导出。重要生产设计应保存到持久化本地文件夹，并把浏览器存储作为工作缓存使用。

### 浏览器命令 API

Web 应用启动后，`window.solidcraft` 暴露与桌面控制通道、MCP 服务相同的命令引擎。例如，下面的浏览器控制台片段会创建实体并读取测量几何体：

```js
await solidcraft.execute("solid.box", {
  length: 40,
  width: 30,
  height: 15,
  body_name: "QA Box"
});
const geometry = await solidcraft.inspect({ measure: true });
```

已验证调用返回封闭实体，包含 6 个平面、12 条边、8 个顶点和 `18000 mm³` 体积。调用运行在当前浏览器标签页内，并使用浏览器的虚拟文件系统与 OPFS 文件权限。

## 扩缩容

本模板通过 `spec.replicas: 1` 以及 Launchpad 最小和最大副本注解 `1` 把 Deployment 固定为单副本。工作负载完全无状态：Nginx 只提供不可变静态资源，服务器不保存任何数据。单副本默认值保持最小资源占用，并与模板的资源卡片流程一致。增加额外副本需要修改或替换 Deployment 副本限制；由于所有副本提供相同静态镜像且不保存服务端状态，只要浏览器继续使用同一 HTTPS 源，同一主机名后端的多个副本即可兼容运行。

可在 Canvas 的资源卡片中调整容量。已验证配置使用 `100m` CPU 与 `12Mi` 内存请求，以及 `1` CPU 与 `128Mi` 内存上限。`500m` CPU 档位在验证期间产生 `41.46%` CFS 限流，因此应保留至少 `1` CPU 上限来承载较大的 WebAssembly 下载与并发请求。对于更高静态并发，可在 Nginx 工作缓冲区增长时优先提高内存，再提高 CPU，并在新的 60 秒窗口中观察 CFS 限流计数、Pod 重启、就绪状态与日志。

这里没有需要扩容的 PVC 或对象存储桶。设计存储随每位访客的浏览器 OPFS 配额与本地导出目标增长。在客户端导出并删除旧设计即可管理容量，并在升级过程中保持浏览器源数据完整，让已有设计继续可见。

## 故障排查

### 首次加载长时间停留在加载界面

WebAssembly 模块体积较大。线上远程浏览器验证中，首次加载传输约 `101.5 MB`、解码约 `259.6 MB`，耗时约 `205` 秒。确认 `GET /` 返回 HTTP 200 且 Pod 已 Ready，然后等待首次传输完成。再次访问会利用浏览器缓存与服务工作线程，加载速度会更快。

```bash
kubectl get pod,svc,ingress -n <namespace> | grep <app-name>
kubectl logs -n <namespace> <pod-name> -c <app-name> --tail=200
curl -I https://<app-host>.<Sealos domain>/
```

### 清理站点数据或更换主机后设计消失

浏览器保存位于绑定精确 HTTPS 源的 OPFS 中。清理站点数据、在隐私窗口浏览、切换浏览器或计算机、或者用不同主机名重新部署，都会隐藏先前保存在浏览器中的文件。请返回原主机名与浏览器配置文件，或从本地 `.sc`、STEP、STL、3MF 或 JSON 导出恢复。

### 浏览器保存或导出失败

确认访问地址使用 HTTPS 且浏览器允许站点存储。隐私浏览、严格存储拦截、浏览器配置目录已满或文件系统访问权限被禁用，都可能阻止本地或 OPFS 写入。释放磁盘空间、允许站点存储、刷新页面，并使用本地导出或下载流程保存设计。

### Pod 持续未就绪或不断重启

先检查 Pod 事件与容器日志。容器不需要数据库或初始化容器，因此启动问题通常来自镜像拉取失败、ConfigMap 挂载无效，或运行环境移除了可写的 `/dev/shm`。确认 Pod 使用 UID/GID `101:101`、`/etc/nginx/nginx.conf` 来自模板 ConfigMap，并且存在 `NGINX_ENTRYPOINT_QUIET_LOGS=1`。

```bash
kubectl describe pod -n <namespace> <pod-name>
kubectl logs -n <namespace> <pod-name> -c <app-name> --previous
```

### 缺失资源返回 HTTP 404 或仍显示旧版本

Nginx 站点使用 `try_files $uri $uri/ =404`，真正缺失的带哈希文件会返回 HTTP 404。确认请求路径与当前 `build.json` 一致，且部署使用预期镜像摘要。应用壳需要重新验证，带哈希资源带不可变缓存头；升级后刷新一次页面，让服务工作线程更新缓存构建。

### 官方支持

- [SolidCraft 文档](https://docs.solidcraft.io/)
- [SolidCraft GitHub 问题](https://github.com/tangency-labs/solidcraft/issues)
- [SolidCraft 发布页](https://github.com/tangency-labs/solidcraft/releases)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

SolidCraft 采用 [MIT 许可证](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-MIT) 或 [Apache License 2.0](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-APACHE)，可任选其一。品牌与图标艺术资源另受 [LICENSE-BRAND](https://github.com/tangency-labs/solidcraft/blob/main/LICENSE-BRAND) 约束，第三方组件声明列于 [ATTRIBUTION.md](https://github.com/tangency-labs/solidcraft/blob/main/ATTRIBUTION.md) 和 [THIRD-PARTY-LICENSES.txt](https://github.com/tangency-labs/solidcraft/blob/main/THIRD-PARTY-LICENSES.txt)。本 Sealos 模板遵循 templates 仓库许可证。
