# 在 Sealos 上部署和托管 MiroTalk P2P

MiroTalk P2P 是自托管的浏览器 WebRTC 视频会议服务，支持屏幕共享、聊天、白板、录制控制和文件传输。本模板在 Sealos Cloud 上以单个 Deployment 部署固定摘要的 MiroTalk P2P 镜像，并提供 HTTPS 访问入口。

![MiroTalk P2P 官网](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mirotalk/website-screenshot.webp)

## 关于托管 MiroTalk P2P

MiroTalk P2P 在浏览器之间建立点对点音视频连接。Node.js 信令服务器负责房间成员、WebRTC Offer 与 Answer、屏幕共享、聊天、白板状态和文件传输。媒体流在参与者之间直接传输，服务器负责会话协商和房间信令。

本模板在端口 `3000` 上运行 MiroTalk P2P，包含一个 Deployment、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。容器以非 root 用户运行，并丢弃全部 Linux 能力。模板在每次部署时生成独立的 JWT 签名密钥和 API 访问密钥，并配置公网 STUN 服务器完成 NAT 探测。

房间保存在信令进程内存中。Pod 替换会结束正在进行的通话，参与者可以从公网地址创建新房间。参与方位于严格 NAT 或企业防火墙之后时，请部署 TURN 服务并通过 MiroTalk 环境变量启用。

## 常见使用场景

- **浏览器视频会议**：通过链接直接加入房间，无需安装桌面客户端或创建账号。
- **屏幕共享与演示**：向远程参与者共享屏幕或应用窗口。
- **小型团队站会**：在一对一或小组通话中使用聊天、白板和文件传输。
- **远程支持**：把房间链接发给客户，通过屏幕共享定位问题。
- **私有协作**：把信令和房间元数据保存在自有基础设施中。
- **API 创建房间**：通过 MiroTalk REST API 从自动化流程生成会议地址和加入地址。

## MiroTalk P2P 托管依赖

模板包含一个 MiroTalk P2P Deployment、一个 ClusterIP Service、一个 HTTPS Ingress 和一个 Sealos App 入口。参与者需要支持 WebRTC 的现代浏览器。模板默认配置公网 STUN；受限网络中的稳定媒体传输需要 TURN 服务。

### 部署依赖

- [MiroTalk P2P 官网](https://p2p.mirotalk.com) - 在线产品演示
- [MiroTalk P2P 文档](https://docs.mirotalk.com/sites/p2p/) - 配置、部署和功能指南
- [MiroTalk P2P GitHub 仓库](https://github.com/miroslavpejic85/mirotalk) - 源代码、问题跟踪和版本历史
- [MiroTalk P2P 容器镜像](https://hub.docker.com/r/mirotalk/p2p) - 本模板使用的已发布镜像
- [MiroTalk API 文档](https://p2p.mirotalk.com/api/v1/docs/) - 会议、加入地址和统计接口
- [MiroTalk 版本发布](https://github.com/miroslavpejic85/mirotalk/releases) - 版本历史和发布资产

## 实现细节

**架构组件：**

- **MiroTalk P2P Deployment**：一个副本，运行 `mirotalk/p2p`，容器端口为 `3000`。
- **信令服务器**：通过 Socket.IO 协调房间、WebRTC 协商、聊天、白板和文件传输。
- **点对点媒体平面**：在浏览器之间直接传输音频、视频和屏幕共享流。
- **Service**：ClusterIP 端口 `80` 转发到 MiroTalk HTTP 端口。
- **Ingress**：由 Sealos 管理的 HTTPS 域名，配置 32Mi 请求体上限、300 秒代理超时、更大的请求头和 30 天静态资源缓存。
- **App 入口**：从 Sealos 桌面打开 MiroTalk 落地页。
- **公网 STUN 配置**：使用 `stun:stun.l.google.com:19302` 完成 NAT 探测。

**配置：**

- **镜像**：`mirotalk/p2p`，固定摘要 `sha256:fce85bf3437ece559c62bc87967ce7e3346682567aa7a778bca4d987b5254be2`
- **Web 端口**：`3000`
- **Service 端口**：`80`
- **公网主机**：`HOST` 包含生成的 HTTPS 地址，用于房间链接和 API 响应
- **反向代理信任**：`TRUST_PROXY=true`
- **JWT 签名密钥**：生成 64 字符部署密钥
- **API 密钥**：生成 32 字符部署密钥
- **CORS 来源**：限制为生成的 HTTPS 主机
- **STUN**：启用 Google 公网 STUN 服务器
- **TURN**：默认通过 `TURN_SERVER_ENABLED=false` 关闭
- **问卷**：通过 `SURVEY_ENABLED=false` 关闭
- **运行用户**：非 root UID/GID `1000`，配置 `fsGroup: 1000`、`allowPrivilegeEscalation: false`、丢弃全部能力，并使用 `RuntimeDefault` seccomp 配置
- **持久化**：不使用数据卷；房间和信令状态保存在进程内存
- **健康检查**：HTTP 启动、就绪和存活探针访问 `/`

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| MiroTalk P2P | 50m | 500m | 51Mi | 512Mi | 无 |

该配置通过 HTTPS 页面访问、API 授权、会议创建、WebSocket 信令、房间加入页和 Pod 替换验证，重启次数为零。浏览器和探针活动后内存稳定在约 83Mi。512Mi 上限为信令和屏幕共享会话保留了充足余量；受限网络中的媒体中继通过独立 TURN 服务完成。

## 为什么在 Sealos 上部署 MiroTalk P2P？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，把部署、网络、存储和运维集中在同一界面。在 Sealos 上部署 MiroTalk P2P 可以获得：

- **一键部署**：直接启动完整的 WebRTC 信令服务，省去组装 Deployment、Service 和 Ingress 的步骤。
- **自动 HTTPS**：获得由平台管理的公网域名和 TLS 证书，用于房间链接。
- **浏览器直接访问**：参与者通过 URL 加入，无需安装客户端。
- **托管密钥**：每次部署自动生成 JWT 和 API 密钥。
- **非 Root 运行**：信令容器以非 root 用户运行，并丢弃全部能力。
- **Kubernetes 运维能力**：在 Canvas 或 Sealos AI 对话框中查看 Pod、日志和资源用量。
- **简洁生命周期**：通过 Deployment 资源卡更新镜像或资源规格。

## 部署指南

1. 打开 [MiroTalk P2P 模板](https://sealos.io/products/app-store/mirotalk) 并点击 **Deploy Now**。
2. 检查生成的部署名称和公网主机，然后开始部署。
3. 等待部署完成，通常需要 2-3 分钟。
4. 打开公网地址，点击 **Join Room** 创建房间，或通过 **Customize Room** 设置房间名和显示名。
5. 把房间地址分享给参与者。参与者在支持 WebRTC 的浏览器中打开链接，并授权摄像头和麦克风。
6. 自动化场景可以从 Deployment 环境读取 `API_KEY_SECRET`，把它放入 `Authorization` 头后调用 `POST /api/v1/meeting` 或 `POST /api/v1/join`。

## 房间访问与 API

落地页按需创建房间，并把房间名写入 URL。房间名、参与者名称和通话设置可以通过 `room`、`name`、`audio`、`video`、`screen`、`chat` 等查询参数传入。`/join/<room>` 路由直接打开指定房间。

REST API 位于 `/api/v1` 下，交互式参考位于 `/api/v1/docs/`。API 请求把部署的 `API_KEY_SECRET` 作为 `Authorization` 头的原始值。`GET /api/v1/stats` 返回活动房间和参与者数量，`POST /api/v1/meeting` 创建会议地址，`POST /api/v1/join` 创建加入地址。`/api/v1/meetings` 端点遵循上游默认配置保持关闭。

## 扩缩容

MiroTalk P2P 在单个进程中保存房间成员和信令状态，因此本模板运行一个副本。房间参与人数较多，或屏幕共享与录制同时使用时，可以在 Deployment 资源卡中提高 CPU 或内存限制。

媒体平面在浏览器之间直接运行。容量规划关注信令 CPU、参与者带宽和 TURN 中继容量。网络阻止点对点连接时，请部署 TURN 服务，并把其地址、用户名和凭据加入 MiroTalk 环境。

## 故障排查

### 参与者加入后没有画面或声音

常见原因是浏览器权限和 NAT 穿透。请确认摄像头与麦克风权限，并检查到 STUN 服务器的出站 UDP 访问。对称 NAT 或严格防火墙环境需要 TURN 服务；设置 `TURN_SERVER_ENABLED=true` 并提供 TURN 地址和凭据。

### REST API 返回 403 Unauthorized

请把 `API_KEY_SECRET` 的原始值放入 `Authorization` 头。该 API 使用原始密钥，Bearer Token 格式不适用。构造自动化请求时从 Deployment 环境读取该值。

### Pod 重启后活动房间消失

房间和信令状态保存在进程内存。Pod 启动后创建新房间，并把新地址分享给参与者。房间历史持久化需要额外应用或数据库层。

### 大附件文件传输失败

Ingress 把请求体限制为 32Mi。请压缩文件，或在需要更大传输量时提高 Ingress 的 `nginx.ingress.kubernetes.io/proxy-body-size`。

### 获取帮助

- [MiroTalk P2P 文档](https://docs.mirotalk.com/sites/p2p/)
- [MiroTalk P2P GitHub 问题](https://github.com/miroslavpejic85/mirotalk/issues)
- [MiroTalk API 参考](https://p2p.mirotalk.com/api/v1/docs/)

## 许可证

MiroTalk P2P 使用 GNU Affero General Public License v3.0。源代码仓库包含完整许可证文本和版权声明。
