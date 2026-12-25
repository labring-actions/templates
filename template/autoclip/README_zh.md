# 在 Sealos 上部署和托管 AutoClip

AutoClip 是一款开源 AI 视频切片工具，可将播客、访谈、课程和直播长视频自动剪辑为可发布的短视频，并生成字幕、封面与发布文案。此 Sealos 模板部署 AutoClip v1.8.2，内置 SQLite 持久化、Token 鉴权公网 HTTPS 访问与自动来源白名单保护。

![AutoClip 官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/autoclip/website-screenshot.webp)

## 关于托管 AutoClip

AutoClip 在 `8000` 端口统一提供 Web UI 与 FastAPI 后端，单容器内置视频导入、AI 精彩片段筛选、字幕样式渲染、封面制作与基于 SQLite 的持久批量任务队列，无需额外维护 Redis 或 Celery 服务。

本模板运行一个单副本 StatefulSet，使用由上游 `v1.8.2` 标签自动构建的多架构镜像 `ghcr.io/yangchuansheng/autoclip:v1.8.2`。模板挂载三块 1Gi ReadWriteOnce 持久卷，分别持久化 `/app/data`（SQLite 数据库、项目数据、导出成片与运行时缓存）、`/app/logs` 与 `/app/uploads`。容器以非 root 用户 `autoclip`（`UID/GID 999`）运行，启用 `RuntimeDefault` seccomp 并移除全部 Linux Capabilities，同时自动配置 `AUTOCLIP_API_TOKEN`、`AUTOCLIP_ALLOWED_ORIGINS` 与 `AUTOCLIP_ALLOWED_HOSTS` 保障公网 HTTPS 访问安全。

## 常见使用场景

- **播客与访谈切片**：将长视频自动拆条为适配抖音、小红书、TikTok、Reels 与 YouTube Shorts 的竖屏短视频。
- **课程与演讲精华提取**：自动定位核心知识点片段，配齐双语字幕与主题封面卡。
- **直播回放批量二创**：通过内置持久批量队列依次处理多个回放链接或本地素材并导出成片。
- **团队自托管剪辑工作台**：部署受 Token 保护的云端 Web 服务，自由接入阿里云百炼、DeepSeek、OpenAI、Gemini 等模型 API Key，零平台订阅费。

## AutoClip 托管依赖

本模板自包含 AutoClip StatefulSet（镜像内置 `ffmpeg`、`yt-dlp`、FastAPI 与 SQLite）、三块持久卷声明模板、Service、HTTPS Ingress 与 Sealos App 入口，无需外部数据库依赖。部署完成后可在 Web 设置页配置大模型 API Key（如阿里云百炼、DeepSeek、OpenAI 或 Gemini）以执行 AI 精彩片段分析。

### 部署依赖

- [AutoClip 官网](https://autoclip.tv/) - 产品介绍、效果展示与风格库
- [AutoClip GitHub 仓库](https://github.com/zhouxiaoka/autoclip) - 上游源代码与版本发布记录
- [AutoClip Docker 部署文档](https://github.com/zhouxiaoka/autoclip/blob/v1.8.2/docs/DOCKER.md) - 自托管环境变量、安全模型与目录说明
- [AutoClip 多架构镜像构建仓](https://github.com/yangchuansheng/autoclip-docker) - 随上游 Release 自动同步构建的 GHCR 镜像仓库

## 实现细节

**架构组件：**

- **AutoClip StatefulSet**：单副本运行 `ghcr.io/yangchuansheng/autoclip:v1.8.2@sha256:233f7d26290c8bc91a6504690379e592cd340cbd6dbd30810490d0cd8fe828a2`，监听 `8000` 端口（`./docker-entrypoint.sh` -> `python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000`），同时提供构建好的前端 Web UI 与 `/api/v1/*` 接口。
- **数据卷（`vn-appvn-data`）**：1Gi ReadWriteOnce 持久卷挂载至 `/app/data`，保存 `autoclip.db`、项目信息、成片输出与运行时缓存。
- **日志卷（`vn-appvn-logs`）**：1Gi ReadWriteOnce 持久卷挂载至 `/app/logs`，保存后端运行日志。
- **上传卷（`vn-appvn-uploads`）**：1Gi ReadWriteOnce 持久卷挂载至 `/app/uploads`，保存上传的原始视频素材。
- **Service**：ClusterIP Service，将 `8000` 端口转发到容器 `http`（`8000`）端口。
- **Ingress**：Sealos 托管的 HTTPS 域名，配置不限请求体上限（`proxy-body-size: '0'`）以支持整文件视频上传，读写超时均为 `600` 秒。
- **App 入口**：从 Sealos 桌面一键打开 AutoClip。

**配置：**

- **镜像**：`ghcr.io/yangchuansheng/autoclip:v1.8.2@sha256:233f7d26290c8bc91a6504690379e592cd340cbd6dbd30810490d0cd8fe828a2`（支持 `linux/amd64` 与 `linux/arm64`）
- **容器端口**：`8000`（`http`）
- **运行环境**：`ENVIRONMENT=production`、`DEBUG=false`、`LOG_LEVEL=INFO`、`TZ=Asia/Shanghai`、`AUTOCLIP_DATA_DIR=/app/data`
- **来源与 Host 校验**：自动注入 `AUTOCLIP_ALLOWED_ORIGINS=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}` 与 `AUTOCLIP_ALLOWED_HOSTS=${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **API 鉴权令牌**：自动生成 24 位随机密钥 `AUTOCLIP_API_TOKEN`（`defaults.api_token`）
- **持久化**：`/app/data`、`/app/logs`、`/app/uploads` 分别挂载 1Gi ReadWriteOnce 持久卷
- **健康探针**：对 `/api/v1/health/` 配置启动、就绪与存活 HTTP 探针，并附带公网 `Host` 请求头以满足 AutoClip 防 DNS Rebinding 校验
- **运行用户**：非 root 用户 `UID 999` / `GID 999`（`autoclip`），配合 `fsGroup: 999` 与 `fsGroupChangePolicy: OnRootMismatch`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| AutoClip | 200m | 2 | 204Mi | 2048Mi | 3 x 1Gi |

在 Sealos Cloud 线上实测通过了冷启动、未授权 `401` 拦截、浏览器 `#autoclip_api_token` 解锁、设置页与项目页切换、鉴权 API 探测（`200`）、真实 1080p 转 9:16 竖屏 FFmpeg 转码（20 秒完成，`memory.events max=0, oom=0`）以及 60 秒稳定性观察，Pod 重启次数为 0；空闲稳态内存约 132Mi，而 `512Mi` 与 `1024Mi` 在 1080p `libx264` 转码时均触发 OOMKill（`exit 137`）。

## 为什么在 Sealos 上部署 AutoClip？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，将容器部署、公网访问、持久化存储与运维统一在同一界面。在 Sealos 上部署 AutoClip 可获得：

- **一键部署**：无需克隆源码或本机编译 Docker 镜像，直接启动完整 Web 界面与剪辑后端。
- **按量计费**：批量视频转码时按需升配 CPU 与内存，闲置时保持低基线成本。
- **自动 HTTPS 与来源防护**：自动签发 TLS 证书并预填 `AUTOCLIP_ALLOWED_ORIGINS` 与 `AUTOCLIP_ALLOWED_HOSTS`。
- **持久化素材存储**：SQLite 项目数据、上传素材与输出成片保存在独立持久卷中，重启不丢失。
- **Canvas 与 AI 对话运维**：在 Sealos Canvas 资源卡片或 AI 对话中随时查看 `AUTOCLIP_API_TOKEN`、实时日志并调整资源与磁盘容量。

## 部署指南

1. 打开 [AutoClip 模板](https://sealos.cn/products/app-store/autoclip)，点击 **立即部署**（Deploy Now）。
2. 确认自动生成的应用名称、公网域名与默认资源规格（`2` 核 CPU / `2048Mi` 内存、三块 `1Gi` 卷），开始部署。若需上传数百 MB 或 GB 级长视频录像，部署后请在 Sealos Canvas 存储面板提前将 `/app/uploads` 与 `/app/data` 扩容至 `10Gi-20Gi`。
3. 等待 2-3 分钟完成部署，随后在 Sealos Canvas 中查看 StatefulSet 状态与环境变量。
4. 在 Sealos Canvas 应用详情的环境变量列表中获取自动生成的 `AUTOCLIP_API_TOKEN`，再打开公网 HTTPS 地址。

## 登录与访问

AutoClip 在公网环境下通过 `AUTOCLIP_API_TOKEN` 保护全部非健康检查 `/api/*` 接口（无需单独注册账号或用户名）：

1. 打开 **Sealos Canvas** 中该 AutoClip 应用的 **环境变量** 面板，复制系统自动生成的 `AUTOCLIP_API_TOKEN`。
2. 任选以下一种方式解锁 Web 界面：
   - **弹窗输入**：直接访问 `https://<app_host>.<domain>`，在浏览器弹出的输入框（`Enter AUTOCLIP_API_TOKEN to unlock Settings:`）中粘贴 `AUTOCLIP_API_TOKEN`。
   - **一键哈希链接**：直接打开 `https://<app_host>.<domain>/#autoclip_api_token=<AUTOCLIP_API_TOKEN>`，前端会自动写入 `sessionStorage` 并清除地址栏里的令牌片段。
3. 通过脚本或客户端调用 API 时，在请求头附带 `X-AutoClip-Token: <AUTOCLIP_API_TOKEN>` 或 `Authorization: Bearer <AUTOCLIP_API_TOKEN>`。
4. 解锁后进入页面右上角 **设置** -> **服务商与模型**，填入并测试你的大模型 API Key（阿里云百炼、DeepSeek、OpenAI、Gemini 等）。
5. **令牌轮换与找回**：如需更换令牌，在 Sealos Canvas 修改 `AUTOCLIP_API_TOKEN` 环境变量并重启 StatefulSet 即可生效。

## 扩缩容

由于 SQLite 数据库（`/app/data/autoclip.db`）和三块 `ReadWriteOnce` 持久卷（`/app/data`、`/app/logs`、`/app/uploads`）属于单写本地资源，AutoClip 需保持 `1` 个副本运行。处理较长 1080p/4K 视频 FFmpeg 转码或启用本地 Whisper 语音转写时，建议在 Sealos Canvas 资源卡片中将规格纵向提升至 `2-4` 核 CPU 与 `2048Mi-4096Mi` 内存，并按素材体积在存储面板扩容 `/app/data` 与 `/app/uploads` 持久卷。

## 故障排查

### 页面反复弹出令牌输入框或接口返回 HTTP 401 / 403

核对 Sealos Canvas 中当前的 `AUTOCLIP_API_TOKEN`，并确认浏览器访问的 HTTPS 域名与 `AUTOCLIP_ALLOWED_ORIGINS`、`AUTOCLIP_ALLOWED_HOSTS` 一致。更换令牌后可清空浏览器 `sessionStorage` 或通过 `#autoclip_api_token=<token>` 重新进入。

### 绑定自定义域名后接口返回 HTTP 400 / 403

AutoClip 默认将 `AUTOCLIP_ALLOWED_HOSTS` 与 `AUTOCLIP_ALLOWED_ORIGINS` 绑定到 Sealos 生成的公网域名。绑定自定义域名后，请在 Sealos Canvas 中将自定义主机名以逗号追加到 `AUTOCLIP_ALLOWED_HOSTS`，并将 `https://<自定义域名>` 追加到 `AUTOCLIP_ALLOWED_ORIGINS`，随后重启 StatefulSet。

### 本地上传视频失败或磁盘空间不足

模板 Ingress 已放开请求体大小限制（`proxy-body-size: '0'`）并将超时提升至 `600` 秒，但按 Sealos 应用商店模板规范，每块持久卷初始为 `1Gi`。上传长视频前请先在 Sealos Canvas 将 `/app/uploads` 与 `/app/data` 扩容（例如 `10Gi-20Gi`），弱网超大文件可进一步调高 Ingress 超时。

### 点击生成成片报错或未产出片段

进入 Web **设置** 页检查已选模型服务商的 API Key、模型名与连通性测试是否通过。

### 获取帮助

- [AutoClip 常见问题](https://github.com/zhouxiaoka/autoclip/blob/v1.8.2/docs/FAQ.md)
- [AutoClip GitHub Issues](https://github.com/zhouxiaoka/autoclip/issues)

## 许可证

本 Sealos 模板遵循模板仓库许可证发布。上游 AutoClip 采用 MIT 许可证开源。
