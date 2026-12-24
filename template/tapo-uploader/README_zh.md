# 在 Sealos 上部署和托管 tapo-uploader

`tapo-uploader` 是一款自托管多用户摄像头录像 Web 应用，基于 RTSP、ONVIF 与 `ffmpeg -c copy` 实现移动侦测录像，并支持本地磁盘、YouTube、OneDrive、WebDAV 与 rclone 存储。本 Sealos 模板以多用户 Web 模式部署摘要固定的 `ghcr.io/luigiellebalotta/tapo-uploader:sha-4b45466` 镜像，内置持久化 SQLite、幂等 Fernet 密钥初始化、自动生成管理员密码与 HTTPS 访问。

![tapo-uploader 英文官网截图](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/tapo-uploader/website-screenshot.webp)

## 关于 tapo-uploader 托管

部署会创建一个单副本 StatefulSet，包含幂等生成并保护 `/data/.fernet_key`（`0600` 权限）的 `init-key` initContainer、将密钥加载为 `ENCRYPTION_KEY` 的 ConfigMap 启动脚本（`/opt/tapo/start.sh`），以及监听 TCP `8080` 的 `python -u -m tapo_web run`（Waitress WSGI）服务。挂载于 `/data` 的 `1Gi` `openebs-backup` ReadWriteOnce 卷保存 `tapo.db`、`.fernet_key` 与 `/data/videos`（`STORAGE=local`，`STORAGE_ALLOWED=local,webdav,youtube,onedrive`）。ClusterIP Service 将 `80` 端口转发至 `8080`，HTTPS Ingress 暴露网页界面，App 卡片提供一键访问入口。

Sealos 线上实测将资源从 `500m/256Mi`（冷启动 `59.9MiB`，限流 `11/48 = 22.9%`）调优至 `1` CPU / `128Mi`。在 `1` CPU / `128Mi` 档位下冷启动内存 `48.3MiB`（`50,610,176` 字节）、限流 `0/21`（`0.00%`），稳定运行 60 秒后为 `48.4MiB`（`50,786,304` 字节）、限流 `0/47`（`0.00%`），`/` 与未认证 `/admin` 均返回 `302` 跳转 `/login`，使用 `admin` 登录成功打开首页、**RECORDINGS**（`/storage`）、**ADMIN**（`/admin`）与 **Add a camera**（`/cameras/new`），Pod 重建后 `.fernet_key` 与 `tapo.db` 完整保留。

## 常见使用场景

- **移动侦测录像归档**：连接可达的 Tapo 摄像头（RTSP/ONVIF），免重编码保留触发前 30 秒与触发后 5 分钟画面。
- **多用户自托管控制台**：在单个 HTTPS 界面内管理多个用户账号、摄像头、配额与存储目标。
- **灵活存储后端**：默认保存至 `/data/videos`，也可按需切换至 YouTube、OneDrive、Nextcloud/WebDAV 或 rclone。
- **免订阅云录像替代**：无需购买官方云存储套餐或刷写摄像头固件，数据保存在自有存储中。

## tapo-uploader 托管依赖

- 一个可调度单副本 StatefulSet（限额 `1` CPU / `128Mi` 内存、`512Mi` 临时存储）并提供 `1Gi` `openebs-backup` ReadWriteOnce 卷的 Sealos 工作空间。
- 集群需能够访问目标摄像头（通过 VPN/DDNS/端口转发的 RTSP 与 ONVIF）或所选云存储 API（YouTube、OneDrive、WebDAV、rclone）。

### 部署依赖

- [tapo-uploader 官方网站](https://luigiellebalotta.github.io/tapo-uploader/) - 产品介绍、架构说明与配置指南。
- [tapo-uploader GitHub 仓库](https://github.com/LuigiElleBalotta/tapo-uploader) - 源码、发行版本与容器构建文件。
- [tapo-uploader Dockerfile](https://github.com/LuigiElleBalotta/tapo-uploader/blob/main/Dockerfile) - 包含 `ffmpeg`、`tzdata` 与 `rclone` 的 Python `3.12-slim` 镜像。

## 实现细节

### 架构组件

- **ConfigMap（`${{ defaults.app_name }}`）**：提供 `/opt/tapo/start.sh`（键名 `vn-optvn-tapovn-startvn-sh`），负责确保 `/data/videos` 存在、导出 `ENCRYPTION_KEY` 并执行 `python -u -m tapo_web run`。
- **Init 容器（`init-key`）**：复用同一摘要固定镜像，仅在缺失时生成 `/data/.fernet_key`（`Vault.generate_key()`，`0600` 权限），确保重启不破坏库内加密数据。
- **StatefulSet（`${{ defaults.app_name }}`）**：单副本运行 Waitress WSGI 并监听 `8080`，启用 `MULTIUSER=1`、`LOCAL_LOGIN=true`、`TRUSTED_PROXY_HOPS=1`。
- **持久化卷（`openebs-backup`，`ReadWriteOnce`）**：一块 `1Gi` 存储卷（`vn-data`）挂载于 `/data`，存放 `.fernet_key`、`tapo.db` 与 `/data/videos`。
- **Service（`${{ defaults.app_name }}`）**：ClusterIP 服务将 `80` 端口转发至容器 `8080` 端口（`http`）。
- **Ingress（`${{ defaults.app_name }}`）**：托管 TLS HTTPS 入口 `${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`，配置 `32m` 请求体上限与 `300s` 超时。
- **App（`${{ defaults.app_name }}`）**：Sealos 桌面卡片，打开 `https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`。

### 配置

- **镜像**：`ghcr.io/luigiellebalotta/tapo-uploader:sha-4b45466@sha256:a5488aed6ab579b632e1cfdac7ed9331358c68554c772ae39fe97475f1e1a730`。
- **自动生成凭据**：`defaults` 自动生成 64 位 `secret_key`（`SECRET_KEY`）和 24 位 `admin_password`（`ADMIN_PASSWORD`），默认管理员用户名为 `ADMIN_USERNAME=admin`。
- **运行环境变量**：`DATA_DIR=/data`、`HOST=0.0.0.0`、`PORT=8080`、`MULTIUSER=1`、`LOCAL_LOGIN=true`、`TRUSTED_PROXY_HOPS=1`、`PUBLIC_URL=https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`、`TZ=Asia/Shanghai`、`PYTHONUNBUFFERED=1`。
- **存储默认值**：`STORAGE=local`、`STORAGE_LOCAL_ROOT=/data/videos`、`STORAGE_ALLOWED=local,webdav,youtube,onedrive`。
- **加密密钥生命周期**：`init-key` 仅在首次启动时写入 `/data/.fernet_key`；删除或替换该文件会导致库内既有摄像头密码与令牌无法解密。
- **健康探针**：启动（`5s/5s/24`）、就绪（`10s/5s/3`）和存活（`30s/5s/3`）探针均检测 `http` 端口上的 GET `/`（返回 `302` 跳转至 `/login`）。

### 资源分配

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | --- | --- | --- | --- | --- |
| tapo-uploader（`${{ defaults.app_name }}`） | `100m` | `1` | `12Mi` | `128Mi` | `1Gi` `/data`（`openebs-backup`），临时存储 `128Mi/512Mi` |
| 初始化（`init-key`） | `50m` | `500m` | `25Mi` | `256Mi` | 共享 `1Gi` `/data` |

Sealos 线上实测在 `1` CPU / `128Mi` 档位下冷启动内存 `48.3MiB`、CFS 限流 `0/21`（`0.00%`），稳定运行 60 秒后为 `48.4MiB`、限流 `0/47`（`0.00%`）（对比 `500m/256Mi` 冷启动限流达 `22.9%`），零 OOM、零重启。

## 为什么在 Sealos 上部署 tapo-uploader？

- **一键部署**：通过单个 [Sealos](https://sealos.io) 模板完成 Fernet 密钥初始化、SQLite 持久化、管理员凭据生成与 HTTPS 配置。
- **Kubernetes 底座**：通过 `init-key` 解耦密钥初始化，并配置 `TRUSTED_PROXY_HOPS=1` 适配反向代理。
- **按需计费资源**：基础请求仅 `100m` CPU 与 `12Mi` 内存，同时提供 `1` CPU / `128Mi` 弹性上限保障启动流畅。
- **持久化存储**：`.fernet_key`、`tapo.db` 与本地录像文件均保存在 `/data`，Pod 重启后数据完整保留。

## 部署指南

1. 打开 [tapo-uploader 模板页](https://sealos.io/products/app-store/tapo-uploader) 并点击 **Deploy Now**（立即部署）。
2. 确认自动生成的应用名称与公网域名并提交部署。`SECRET_KEY` 与 `ADMIN_PASSWORD` 均自动生成。
3. 镜像拉取完成后，通常 2-3 分钟即可完成部署。等待 StatefulSet 变为 `1/1 Running`（`0` 次重启）且 `vn-data` 为 `Bound`。
4. 在 Sealos 画布应用环境变量中查看自动生成的 `ADMIN_PASSWORD`。
5. 打开生成的公网 HTTPS 地址（自动跳转 `/login`），使用用户名 `admin` 与该 `ADMIN_PASSWORD` 登录。
6. 登录后可浏览 **RECORDINGS**（`/storage`）、**ADMIN**（`/admin`），或点击 **Add a camera**（`/cameras/new`）接入摄像头与存储。

## 登录与访问

`tapo-uploader` 启用了本地多用户登录（`LOCAL_LOGIN=true`、`MULTIUSER=1`），首次启动根据 `ADMIN_USERNAME`（`admin`）与自动生成的 `ADMIN_PASSWORD` 初始化管理员账号。未认证访问 `/` 与 `/admin` 均返回 HTTP `302` 重定向至 `/login`。

1. 打开 `https://<app_host>.<Sealos domain>/`。
2. 输入用户名 `admin` 和 Sealos 环境变量中的 `ADMIN_PASSWORD`，点击 **Sign in**。
3. 在 **ADMIN**（`/admin`）页面可管理额外账号与空间配额。
4. 如需重置或补建管理员，可在容器终端中执行 `python -m tapo_web create-admin`。

## 使用 tapo-uploader

### 摄像头、录像与存储

登录后首页会展示摄像头状态、服务器本地录像及 **RECORDINGS**（`/storage`）、**ADMIN**（`/admin`）导航。默认 `1Gi` 卷下界面会显示低磁盘提示（`0.93 GB free`），实际接入摄像头本地录像前建议将 `/data` 扩容，或切换至 YouTube、OneDrive、WebDAV 存储。

## 存储与持久化

全部持久状态保存在挂载于 `/data` 的 `1Gi` `openebs-backup` ReadWriteOnce 卷中，涵盖 `.fernet_key`（`0600`、44 字节）、`tapo.db` 与 `/data/videos`。实测 Pod 重建后，`.fernet_key` 与 `tapo.db` 保留原创建时间戳，`/login` 恢复 HTTP `200`。

## 扩缩容

`tapo-uploader` 使用嵌入式 SQLite（`/data/tapo.db`）和本地录像目录，依赖单块 `ReadWriteOnce` 卷，因此本模板固定为单副本（`minReplicas: 1`、`maxReplicas: 1`）。

如需接入多路摄像头或长期保留本地录像：

- 在 Sealos 画布中将 `/data` 扩容至 `1Gi` 以上（例如 `10Gi` 以上），消除 `0.93 GB free` 提醒并增加录像留存空间。
- 若并发运行多路 `ffmpeg` 拉流任务，可沿 Sealos 资源阶梯上调 CPU 与内存上限。

## 故障排查

### 界面提示磁盘空间不足（`The server's disk is almost full (0.93 GB free)`）

默认 `1Gi` 存储卷低于本地剩余空间告警阈值。请在 Sealos 中扩容 `/data`，或改用 WebDAV、YouTube、OneDrive 存放录像。

### 恢复或修改 `/data` 后报 `VaultError: cannot decrypt`

请确保 `/data/.fernet_key` 仍为 `init-key` 首次生成的文件。移除该文件会重新生成密钥，导致 `tapo.db` 中已加密的摄像头密码与令牌无法解密。

### 获取帮助

- [tapo-uploader 官方文档](https://luigiellebalotta.github.io/tapo-uploader/)
- [tapo-uploader GitHub Issues](https://github.com/LuigiElleBalotta/tapo-uploader/issues)
- [Sealos 官方文档](https://sealos.io/docs)

## 许可证

`tapo-uploader` 基于 [MIT 许可证](https://github.com/LuigiElleBalotta/tapo-uploader/blob/main/LICENSE) 发布。
