# 在 Sealos 上部署和托管 PhotoCraft

PhotoCraft 是用 Rust 编写的开源 GPU 图像编辑器，支持图层、蒙版、调整图层、图层样式、文字、矢量、画笔和 PSD 文档。本 Sealos 模板通过公网 HTTPS 地址提供官方 PhotoCraft 0.24.5 Web 构建，全部编辑操作都在访问者的浏览器中执行。

![PhotoCraft 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/photocraft/website-screenshot.webp)

## 关于 PhotoCraft 托管

PhotoCraft 在浏览器中提供桌面级编辑界面。图层、蒙版、调整图层、混合模式、选择工具、变换、滤镜、文字和 PSD 文档由 Rust 与 WebAssembly 应用处理，并使用 GPU 完成合成。

本模板运行一个 NGINX Deployment，在 `8080` 端口提供官方 Web 构建，同时创建 ClusterIP Service、托管 HTTPS Ingress 和 Sealos App 入口。模板不创建数据库、对象存储桶、持久化卷、Secret 或用户账号。

图片从访问者的本地磁盘打开，并在浏览器标签页中处理。服务器只提供静态应用文件。完成编辑后请在关闭标签页前导出图片，因为工作文档保存在浏览器会话中，服务器不保存项目数据。

PhotoCraft 使用 `wgpu` 合成器，可运行在 WebGPU 或 WebGL2 上。本模板使用 WebGL2 渲染器完成验证，在公网地址后追加 `?webgl` 即可选择该渲染器；浏览器关闭 WebGPU 时，这是可靠的选择。

## 常见使用场景

- **照片修饰**：组合图层、蒙版、调整图层和滤镜，完成人像、商品和风光图片的编辑。
- **PSD 查看与编辑**：打开分层 Photoshop 文档，检查图层结构，调整内容并导出合并后的图片。
- **营销图片制作**：为网页、社交媒体和文档调整尺寸、裁剪、添加文字并导出图片。
- **私密图片编辑**：在本地机器处理敏感照片，服务器仅托管编辑器静态文件。
- **培训与演示**：为一组用户提供共享 HTTPS 编辑器地址，无需安装客户端，也无需配置账号。

## PhotoCraft 托管依赖

模板包含 PhotoCraft Deployment、容器内的 NGINX 静态服务器、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。PhotoCraft 不依赖服务端数据库、缓存、对象存储、队列或凭据。浏览器提供 WebAssembly 执行、GPU 访问、本地文件选择和下载能力。

### 部署依赖

- [PhotoCraft 官网](https://getartcraft.com/apps/photocraft) - 产品介绍、截图与下载
- [PhotoCraft GitHub 仓库](https://github.com/storytold/photocraft) - 源代码、问题跟踪与开发文档
- [PhotoCraft v0.24.5 发布](https://github.com/storytold/photocraft/releases/tag/v0.24.5) - 本模板使用的上游发布版本
- [PhotoCraft Web 构建包](https://github.com/storytold/photocraft/releases/download/v0.24.5/photocraft-web-0.24.5.zip) - 镜像打包的官方 Web 构建
- [可复现 Web 镜像构建](https://github.com/yangchuansheng/craft-web-images) - 公开构建配方与发布包校验值
- [PhotoCraft 教程](https://getartcraft.com/tutorials) - 官方编辑器学习资料
- [PhotoCraft 支持](https://getartcraft.com/support) - 官方支持入口

## 实现细节

**架构组件：**

- **PhotoCraft Deployment**：单副本运行按摘要固定的 Web 镜像；NGINX 在 `8080` 端口提供编译后的 Rust/WebAssembly 构建。
- **NGINX 静态服务器**：从 `/usr/share/nginx/html` 提供 `index.html`、启动加载器、`app/photocraft-web.js`、`app/parts.txt`、分片 Wasm 文件和 `app/snippets` 目录，`/healthz` 返回 `ok`。
- **Service**：ClusterIP Service 的 `80` 端口转发到容器的 `http` 端口 `8080`。
- **Ingress**：托管 HTTPS 域名，配置 32Mi 请求体上限、64k 缓冲区、300 秒代理超时、TLS 重定向，以及 JavaScript、CSS 和图片资源的 30 天缓存。
- **App 入口**：Sealos 桌面快捷方式打开自动生成的公网 HTTPS 地址。
- **无状态设计**：不使用 PersistentVolumeClaim、数据库、对象存储桶、ConfigMap 或 Secret；图片文件和编辑历史保留在浏览器中。

**配置：**

- **镜像**：`ghcr.io/yangchuansheng/craft-web-images@sha256:7bf4734d178ad3eacc0cfc90d26a807517081c0d53148567ac1c5d23d3a1fdcc`
- **镜像来源**：基于官方 `photocraft-web-0.24.5.zip` 发布包构建，SHA-256 为 `0d776ca343391a2f2f634332ba0bdb4a82891a7b56e980ef2df6bc9d90025ec8`；构建配方公开。
- **容器端口**：`8080`
- **Service 端口**：`80`
- **公网地址**：`https://<app_host>.<Sealos 域名>`，来自 `defaults.app_host` 和 `SEALOS_CLOUD_DOMAIN`
- **健康检查**：对 `/healthz` 执行 HTTP 启动、就绪和存活探针；启动探针每两秒重试一次，最多 30 次，就绪探针每五秒检查一次，存活探针每十秒检查一次
- **运行时用户**：UID 和 GID 为 `101`，启用 `runAsNonRoot`、`RuntimeDefault` seccomp，禁止提权并移除全部 Linux capabilities
- **应用资源**：约 34 MB WebAssembly 载荷，分为 `part-aa` 和 `part-ab`，另有启动加载器和 `app/photocraft-web.js`
- **缓存**：NGINX 把 `.js`、`.wasm` 和分片文件标记为一年不可变缓存；Ingress 对常见静态扩展名缓存 30 天
- **渲染后端**：默认使用 WebGPU，通过 `?webgl` 查询参数选择 WebGL2
- **持久化**：服务端无持久化；图片从本地磁盘读取，导出文件下载到本地磁盘
- **凭据**：无；模板不创建登录、密码、API 密钥或引导账号
- **首次加载**：编辑器直接进入工作区，显示空画布和图片拖放区域

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| PhotoCraft Deployment | 50m | 500m | 12Mi | 128Mi | 无 |

线上验证在约 10 秒内启动 Pod，打开官方 256x256 徽标，缩放为 128x128，并导出 128x128 PNG。容器保持 Ready，重启次数为零，空闲资源稳定在约 `1m` CPU 和 `24-30Mi` 内存。

## 为什么在 Sealos 上部署 PhotoCraft？

- **一键部署**：通过单个模板创建 Deployment、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：获得公网 TLS 地址，无需维护证书或边缘代理。
- **私密编辑流程**：源图片和编辑操作保留在浏览器中，集群只提供静态文件。
- **低基础成本**：静态服务层使用实测的 50m CPU 和 12Mi 内存请求配置。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话查看 Pod 状态、日志、网络和资源使用情况。
- **按量付费资源**：根据使用量在资源卡片中调整 CPU、内存和副本数。

## 部署指南

1. 打开 [PhotoCraft 模板](https://sealos.io/products/app-store/photocraft)，点击 **Deploy Now**（立即部署）。
2. 保留自动生成的应用名和域名，或为公网地址设置易于识别的域名。
3. 启动部署。模板没有数据库、存储或凭据选项需要配置。
4. 等待 2-3 分钟，直到 Deployment、Service 和 Ingress 进入 Ready 状态。
5. 打开公网 HTTPS 地址。PhotoCraft 直接进入编辑器，无需登录。
6. 浏览器关闭 WebGPU 时，在地址后追加 `?webgl`，使用 WebGL2 渲染器。
7. 点击 **Open...**（打开），从本地磁盘选择 PNG、JPEG、WebP、TIFF 或 PSD 文件。
8. 使用图层、蒙版、调整、文字、矢量、画笔和滤镜工具编辑文档。
9. 选择 **File > Export > Quick Export as PNG**（文件 > 导出 > 快速导出为 PNG）下载结果。

## 访问 PhotoCraft

公网入口为 `https://<app_host>.<Sealos 域名>`。PhotoCraft 没有登录页面、默认账号或服务端用户数据。任何可以访问该地址的访问者都能打开编辑器并处理本地文件。

请使用当前桌面版 Chrome、Edge、Firefox 或 Safari，启用 WebAssembly 和硬件加速。WebGPU 提供默认渲染器；浏览器没有 WebGPU 时，在地址后追加 `?webgl` 使用 WebGL2。大型图片和复杂图层栈会占用更多客户端内存，独立 GPU 能提供更好的体验。

首次页面加载会下载约 34 MB WebAssembly 资源，后续访问复用不可变浏览器缓存。已加载文档保留在标签页中，刷新页面会清除工作状态。关闭或刷新页面前请先导出图片。

## 使用 PhotoCraft

- **打开与导入**：从本地磁盘打开栅格图片和分层 PSD 文档，也可以把文件拖到工作区。
- **图层与蒙版**：创建、重排、隐藏和混合图层；添加栅格蒙版和调整图层。
- **选择与变换**：使用选框、套索和魔棒工具，然后裁剪、缩放、旋转或变形选区。
- **滤镜与调整**：从图像和滤镜菜单应用曲线、色阶、颜色调整、模糊、锐化和其他滤镜。
- **文字与矢量**：添加可编辑文字和矢量形状，并应用图层样式。
- **导出**：使用快速导出生成 PNG，或通过导出菜单选择构建支持的其他格式。

## 扩缩容

模板固定单副本，并把 Sealos 最小和最大副本数设为 `1`。服务器是无状态的，增加副本即可并行提供静态构建，无需会话粘滞；单副本默认值用于保持最小基础开销。大量用户同时下载构建文件时，可以调高 `spec.replicas` 和 Sealos 副本注解。

在 PhotoCraft Deployment 的资源卡片中提高 CPU 和内存即可纵向扩容。容器在资源请求之间处于空闲状态，默认 50m CPU 和 12Mi 内存请求可覆盖小型团队。模板不创建存储卷；图片大小上限取决于浏览器内存和本地磁盘，与集群存储无关。

## 故障排查

### 页面一直停留在加载界面

在公网域名打开 `/healthz`，确认返回 `ok`。检查 Deployment 日志中 `app/parts.txt`、`app/photocraft-web.js` 或 `app/snippets` 是否返回 `404`。容器必须包含完整的官方 Web 构建；构建不完整会让编辑器停留在加载界面。替换镜像后对浏览器执行强制刷新。

### WebGPU 不可用或画布保持黑色

在公网地址后追加 `?webgl`，使用 WebGL2 渲染器。启用浏览器硬件加速，更新显卡驱动，然后重试当前 Chrome 或 Edge 版本。软件渲染可以加载界面，性能会有所下降。

### 首次加载速度较慢

首次访问会传输约 34 MB WebAssembly 资源。确认集群出站带宽正常，并且代理不会截断大响应。Ingress 为代理读取保留 300 秒，NGINX 对 `.wasm` 和分片文件使用不可变缓存，后续访问可以避免重复下载。

### 导出没有开始下载

在浏览器中允许该站点下载文件，然后重新执行 **File > Export > Quick Export as PNG**（文件 > 导出 > 快速导出为 PNG）。浏览器拦截自动下载或本地磁盘已满都会导致文件无法保存。检查浏览器下载列表中的完成或失败记录。

### 刷新后图片消失

PhotoCraft 把工作文档保存在浏览器标签页中，服务器不保存任何内容。刷新或关闭标签页前请导出当前图片。长时间编辑时保持标签页打开，并保存中间导出结果。

### 公网地址返回 502 或 504

确认 Pod 处于 Ready 状态且启动探针通过。检查 Deployment 日志中的 NGINX 启动错误，确认 Service 已生成 Endpoints，并核对 Ingress 域名与 `defaults.app_host` 一致。新建 Ingress 需要短暂时间完成 TLS 和路由配置。

### 获取帮助

- [PhotoCraft GitHub Issues](https://github.com/storytold/photocraft/issues)
- [PhotoCraft 教程](https://getartcraft.com/tutorials)
- [PhotoCraft 支持](https://getartcraft.com/support)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

PhotoCraft 采用 [MIT 许可证](https://github.com/storytold/photocraft/blob/main/LICENSE-MIT) 或 [Apache License 2.0](https://github.com/storytold/photocraft/blob/main/LICENSE-APACHE) 双许可证，使用者可以任选其一。本 Sealos 模板遵循 templates 仓库许可证。
