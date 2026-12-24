# 在 Sealos 上部署和托管 PdfCraft

PdfCraft 是用 Rust 编写的开源 PDF 工作台，支持阅读、页面组织、合并、拆分、表单、批注、OCR、保护与数字签名。本 Sealos 模板通过公网 HTTPS 地址提供官方 PdfCraft 0.23.2 Web 构建，每个文档都在访问者的浏览器中打开和处理。

![PdfCraft 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/pdfcraft/website-screenshot.webp)

## 关于 PdfCraft 托管

PdfCraft 在浏览器中提供桌面式 PDF 工作区。应用可以渲染复杂排版、竖排文字、彩色 emoji、渐变、软蒙版和透明度；调整页面顺序和旋转角度；填写和创建表单；添加批注和附件；使用 OCR 识别文字；并对文档进行数字签名。

本模板运行一个 NGINX Deployment，在 `8080` 端口提供官方 Web 构建，同时创建 ClusterIP Service、托管 HTTPS Ingress 和 Sealos App 入口。模板不创建数据库、对象存储桶、持久化卷、Secret 或用户账号。

PDF 文件从访问者的本地磁盘打开，并在浏览器标签页中处理。服务器只提供静态应用文件，不接收文档数据。保存和导出操作通过浏览器的下载或文件选择流程写入本地机器。

PdfCraft 没有服务端代码、账号系统或遥测。部署提供 WebAssembly 执行环境、WebGPU 或 WebGL2 GPU 渲染，以及剪贴板等安全上下文 API 所需的 HTTPS 来源。

## 常见使用场景

- **文档审阅**：阅读报告、合同、手册和扫描版 PDF，并使用线程批注和标注。
- **页面组织**：在多个文档之间重排、旋转、删除、拆分和合并页面。
- **表单流程**：填写交互式表单、创建表单字段，并导出填写完成的副本。
- **无纸化办公**：对敏感文档进行保密处理或保护，并添加数字签名。
- **文字提取**：在本地对扫描页面运行 OCR，识别模型由同一部署提供。
- **私密 PDF 工作台**：处理机密文件，无需上传到第三方服务。

## PdfCraft 托管依赖

模板包含 PdfCraft Deployment、容器内的 NGINX 静态服务器、ClusterIP Service、HTTPS Ingress 和 Sealos App 入口。PdfCraft 不依赖服务端数据库、缓存、对象存储、队列或凭据。浏览器提供 WebAssembly 执行、GPU 访问、本地文件访问、文件选择器和下载能力。

### 部署依赖

- [PdfCraft 官网](https://getartcraft.com/apps/pdfcraft) - 产品介绍、截图与下载
- [PdfCraft GitHub 仓库](https://github.com/storytold/pdfcraft) - 源代码、问题跟踪与开发文档
- [PdfCraft v0.23.2 发布](https://github.com/storytold/pdfcraft/releases/tag/v0.23.2) - 本模板使用的上游发布版本
- [PdfCraft Web 构建包](https://github.com/storytold/pdfcraft/releases/download/v0.23.2/pdfcraft-web-0.23.2.zip) - 官方 Web 构建及托管指南
- [可复现 Web 镜像构建](https://github.com/yangchuansheng/craft-web-images) - 公开构建配方与发布包校验值
- [PdfCraft 教程](https://getartcraft.com/tutorials) - 官方文档工具学习资料
- [PdfCraft 支持](https://getartcraft.com/support) - 官方支持入口

## 实现细节

**架构组件：**

- **PdfCraft Deployment**：单副本运行按摘要固定的 Web 镜像；NGINX 在 `8080` 端口提供编译后的 Rust/WebAssembly 构建。
- **NGINX 静态服务器**：从 `/usr/share/nginx/html` 提供 `index.html`、wasm-bindgen 胶水代码、主应用 Wasm 模块、OCR worker 文件、`snippets` 目录和 OCR `models` 目录；`/healthz` 返回 `ok`。
- **Service**：ClusterIP Service 的 `80` 端口转发到容器的 `http` 端口 `8080`。
- **Ingress**：托管 HTTPS 域名，配置 32Mi 请求体上限、64k 缓冲区、300 秒代理超时、TLS 重定向和静态资源 30 天缓存。
- **App 入口**：Sealos 桌面快捷方式打开自动生成的公网 HTTPS 地址。
- **无状态设计**：不使用 PersistentVolumeClaim、数据库、对象存储桶、ConfigMap 或 Secret；PDF 文档和编辑状态保留在浏览器中。

**配置：**

- **镜像**：`ghcr.io/yangchuansheng/craft-web-images@sha256:f82fc053e696c6ade9824972dc548174491dcfb9aa6579b5bdccda304966df0e`
- **镜像来源**：基于官方 `pdfcraft-web-0.23.2.zip` 发布包构建，SHA-256 为 `b5e754838b000e4ad1633cfe9f73b268a3a1dc905ffcfbfdbadd530c9358dedb`；构建配方公开。
- **容器端口**：`8080`
- **Service 端口**：`80`
- **公网地址**：`https://<app_host>.<Sealos 域名>`，来自 `defaults.app_host` 和 `SEALOS_CLOUD_DOMAIN`
- **健康检查**：对 `/healthz` 执行 HTTP 启动、就绪和存活探针；启动探针每两秒重试一次，最多 30 次，就绪探针每五秒检查一次，存活探针每十秒检查一次
- **运行时用户**：UID 和 GID 为 `101`，启用 `runAsNonRoot`、`RuntimeDefault` seccomp，禁止提权并移除全部 Linux capabilities
- **应用资源**：主 Wasm 模块约 116 MB，gzip 后约 42 MB；JavaScript 胶水代码约 187 KB，OCR worker 约 3 MB
- **OCR 模型**：`models/` 下约 12 MB，仅在执行 **Scan & OCR > Recognize Text** 时下载；每个识别 worker 需要约 600 MB 浏览器内存，空闲一分钟后关闭
- **响应头**：`Cross-Origin-Opener-Policy: same-origin`、`X-Content-Type-Options: nosniff`，`.wasm` 使用 `application/wasm`
- **缓存**：带哈希的 `.js` 和 `.wasm` 文件使用一年不可变缓存；`index.html` 和 `models/` 使用 `no-cache`
- **渲染后端**：安全上下文使用 WebGPU，WebGPU 不可用时自动回退到 WebGL2
- **持久化**：服务端无持久化；文档从本地磁盘读取并通过浏览器保存
- **凭据**：无；模板不创建登录、密码、API 密钥或引导账号
- **首次加载**：编辑器直接进入工作区，显示所有工具面板和打开操作

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| PdfCraft Deployment | 50m | 500m | 12Mi | 128Mi | 无 |

线上验证在约 11 秒内启动 Pod，加载三页 PDF，切换页面，打开页面组织器，旋转第 2 页，并调用保存页面操作。容器保持 Ready，重启次数为零。空闲资源稳定在约 `1m` CPU 和 `30Mi` 内存，首次传输 Wasm 时 NGINX 压缩响应，CPU 峰值接近 `119m`。

## 为什么在 Sealos 上部署 PdfCraft？

- **一键部署**：通过单个模板创建 Deployment、Service、HTTPS Ingress 和桌面入口。
- **托管 HTTPS**：获得公网 TLS 地址，无需维护证书或边缘代理。
- **私密文档流程**：PDF 文件和编辑操作保留在浏览器中，集群只提供静态文件。
- **低基础成本**：静态服务层使用实测的 50m CPU 和 12Mi 内存请求配置。
- **Kubernetes 运维**：通过 Canvas 或 Sealos AI 对话查看 Pod 状态、日志、网络和资源使用情况。
- **按量付费资源**：根据使用量在资源卡片中调整 CPU、内存和副本数。

## 部署指南

1. 打开 [PdfCraft 模板](https://sealos.io/products/app-store/pdfcraft)，点击 **Deploy Now**（立即部署）。
2. 保留自动生成的应用名和域名，或为公网地址设置易于识别的域名。
3. 启动部署。模板没有数据库、存储或凭据选项需要配置。
4. 等待 2-3 分钟，直到 Deployment、Service 和 Ingress 进入 Ready 状态。
5. 打开公网 HTTPS 地址。PdfCraft 直接进入工作区，无需登录。
6. 点击 **Open...**（打开），从本地磁盘选择 PDF 文件。
7. 使用左侧工具栏进行阅读、编辑、页面组织、批注、表单、OCR、保护和签名操作。
8. 选择 **File > Save** 或 **File > Export**（文件 > 保存或导出），通过浏览器写入结果。

## 访问 PdfCraft

公网入口为 `https://<app_host>.<Sealos 域名>`。PdfCraft 没有登录页面、默认账号或服务端用户数据。任何可以访问该地址的访问者都能打开工作台并处理本地文档。

请使用当前桌面版 Chrome、Edge、Firefox 或 Safari，启用 WebAssembly 和硬件加速。安全 HTTPS 来源下 WebGPU 提供默认渲染器；WebGPU 不可用时应用自动回退到 WebGL2，未启用 TLS 的普通 HTTP 访问也使用该回退路径。剪贴板工具同样需要 HTTPS 或 localhost。

首次页面加载会下载较大的 Wasm 模块，gzip 后约 42 MB，后续访问复用不可变浏览器缓存。OCR 在首次使用时下载模型。文档保留在标签页中，刷新页面会清除工作状态，关闭页面前请先保存或导出。

## 使用 PdfCraft

- **阅读与搜索**：打开 PDF、切换页面、缩放、搜索文字、选择并复制内容、跟随文档链接。
- **页面组织**：在多个文档之间重排、旋转、删除、插入、拆分、裁剪和合并页面。
- **内容编辑**：插入文字和图片、遮盖敏感区域、添加高亮和绘图、附加批注。
- **表单与图层**：填写现有 AcroForm 字段、创建新字段、处理可选内容图层和附件。
- **扫描与 OCR**：识别扫描页面的文字；模型由同一部署提供，worker 在本地运行。
- **保护与签名**：设置密码和权限、移除隐藏信息、使用证书添加数字签名。
- **保存与导出**：通过浏览器的文件选择器或下载流程写入更新后的文档。

## 扩缩容

模板固定单副本，并把 Sealos 最小和最大副本数设为 `1`。服务器是无状态的，增加副本即可并行提供静态构建，无需会话粘滞；单副本默认值用于保持最小基础开销。大量用户同时下载 Wasm 构建时，可以调高 `spec.replicas` 和 Sealos 副本注解。

在 PdfCraft Deployment 的资源卡片中提高 CPU 和内存即可纵向扩容。首次访问时压缩大型 Wasm 模块会产生短暂 CPU 峰值，空闲流量保持在约 1m CPU。模板不创建存储卷；文档大小上限取决于浏览器内存和本地磁盘，与集群存储无关。

## 故障排查

### 页面空白或一直加载

在公网域名打开 `/healthz`，确认返回 `ok`。检查 Deployment 日志中 `index.html`、`pdfcraft-web-*.js` 胶水代码、`pdfcraft-web-*_bg.wasm` 模块或 `snippets` 目录是否返回 `404`。容器必须包含完整的官方 Web 构建，`.wasm` 必须以 `application/wasm` 提供。

### WebGPU 不可用或画布保持黑色

WebGPU 不可用时 PdfCraft 自动回退到 WebGL2。启用浏览器硬件加速，更新显卡驱动，然后重试当前 Chrome 或 Edge 版本。软件渲染可以加载界面，性能会有所下降。

### 首次加载速度较慢

主 Wasm 模块约 116 MB，gzip 后约 42 MB。确认 Ingress 和容器都允许大响应，并已启用压缩。带哈希的资源使用不可变缓存，后续访问可以避免重复下载。Ingress 为代理读取保留 300 秒。

### OCR 提示模型下载失败

确认 `models/text-detection.onnx` 和 `models/text-recognition.onnx` 存在，并与 `ATTRIBUTION.toml` 中的校验值一致。浏览器首次使用会下载约 12 MB。每个识别 worker 需要约 600 MB 浏览器内存；关闭未使用的标签页，并在内存充足的机器上重试。

### 保存或导出没有打开文件选择器

在浏览器中允许该站点打开文件并保存下载。沙箱 iframe 需要 `allow-downloads` 和 `allow-same-origin`。完整文档流程还要求响应包含 `Cross-Origin-Opener-Policy: same-origin`。

### 公网地址返回 502 或 504

确认 Pod 处于 Ready 状态且启动探针通过。检查 Deployment 日志中的 NGINX 启动错误，确认 Service 已生成 Endpoints，并核对 Ingress 域名与 `defaults.app_host` 一致。新建 Ingress 需要短暂时间完成 TLS 和路由配置。

### 获取帮助

- [PdfCraft GitHub Issues](https://github.com/storytold/pdfcraft/issues)
- [PdfCraft 教程](https://getartcraft.com/tutorials)
- [PdfCraft 支持](https://getartcraft.com/support)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

PdfCraft 采用 [MIT 许可证](https://github.com/storytold/pdfcraft/blob/main/LICENSE-MIT) 或 [Apache License 2.0](https://github.com/storytold/pdfcraft/blob/main/LICENSE-APACHE) 双许可证，使用者可以任选其一。本 Sealos 模板遵循 templates 仓库许可证。
