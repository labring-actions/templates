# 在 Sealos 上部署和托管 mStream

mStream 是自托管个人音乐流媒体服务器，提供浏览器播放器、播放列表、媒体库扫描、上传、转码和官方移动应用。本 Sealos 模板运行 mStream 6.35.0，预置管理员账号，挂载独立配置卷和音乐卷，并提供托管 HTTPS。

![mStream 专辑列表与 Web 播放器](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mstream/website-screenshot.webp)

## 关于 mStream 托管

mStream 在一个 StatefulSet 中以单个 LinuxServer.io S6 容器运行，监听 `3000` 端口。镜像包含 Node.js 服务、Web 应用、扫描器和媒体 API。小型初始化容器负责写入首次启动的管理员配置，mStream 在 Pod 启动时把该配置导入 SQLite。

模板创建两个 1Gi 持久卷。`/config` 保存数据库、专辑封面、波形缓存、日志和运行状态，`/music` 保存音乐库。Pod 被替换后两个卷继续挂载，因此账号、媒体库元数据、上传文件和播放状态都能保留。

公网访问使用 Sealos 管理的 HTTPS 域名。Ingress 接受最大 32Mi 的上传，关闭请求缓冲，并为长传输和播放请求提供 300 秒代理时间。必填输入 `admin_password` 仅在 `/config/config.json` 缺失时写入管理员账号。

## 常见使用场景

- **个人音乐云**：通过浏览器或官方 mStream 移动应用串流私有音乐收藏。
- **家庭媒体服务器**：把音乐文件集中保存在持久云存储，并在多台设备间访问。
- **分类聆听**：按艺术家、专辑、流派或最近活动浏览，创建播放列表并收藏曲目。
- **家庭共享媒体库**：在管理面板中创建其他用户，并为他们分配同一音乐目录的访问权限。
- **远程播放**：借助转码和 HTTP Range 支持，在网络条件变化时继续浏览器与移动端播放。

## mStream 托管依赖

- 一个至少具备 1Gi 可用内存的 Sealos 工作空间。
- 两个 1Gi 持久卷，分别保存配置和音乐。
- 部署时提供的强管理员密码。
- 用于 Web 播放器和管理面板的现代浏览器。
- 首次拉取镜像时需要访问 `lscr.io`。
- 可选：用于移动播放的官方 Android 或 iOS 应用。

### 部署依赖

- [mStream 官网](https://mstream.io) - 产品介绍、服务端下载和在线演示
- [mStream 在线演示](https://demo.mstream.io) - 可直接在浏览器中体验的演示环境
- [mStream GitHub 仓库](https://github.com/IrosTheBeggar/mStream) - 源码与版本发布
- [mStream 安装指南](https://github.com/IrosTheBeggar/mStream/blob/master/docs/install.md) - 二进制、Docker 和源码安装说明
- [mStream JSON 配置参考](https://github.com/IrosTheBeggar/mStream/blob/master/docs/json_config.md) - 用户、目录、扫描、存储和转码配置
- [mStream OpenAPI 参考](https://github.com/IrosTheBeggar/mStream/blob/master/docs/openapi.yaml) - 认证、媒体库、管理和媒体端点
- [LinuxServer.io mStream 镜像](https://github.com/linuxserver/docker-mstream) - 容器文档与环境变量
- [官方 mStream 移动客户端](https://github.com/IrosTheBeggar/mstream_music) - Android 和 iOS 应用源码
- [Sealos 文档](https://sealos.io/docs) - 平台概念与操作说明

## 实现细节

**架构组件：**

- **mStream StatefulSet**：单副本运行 mStream 6.35.0 服务、扫描器、API、管理面板和 Web 播放器，监听 `3000` 端口。
- **seed-config 初始化容器**：在空的配置卷上创建 `/config/config.json`，写入管理员账号、媒体库映射、生成的 JWT 密钥、上传权限和扫描默认值。
- **配置卷**：1Gi ReadWriteOnce 卷挂载到 `/config`，保存 `config.json`、`/config/db/mstream.db`、专辑封面、日志、波形缓存和运行状态。
- **音乐卷**：1Gi ReadWriteOnce 卷挂载到 `/music`，以 `library` 虚拟路径提供给 mStream。
- **Service**：ClusterIP 的 `80` 端口转发到 StatefulSet Pod 的命名 `http` 端口。
- **Ingress**：Sealos 管理的 HTTPS 域名，请求体上限 32Mi，关闭请求缓冲，扩大请求头缓冲区，并设置 300 秒代理超时。
- **App 入口**：打开 `/` Web 播放器；访客登录后才能访问媒体库。
- **管理面板**：位于 `/admin`，用于管理用户、媒体库目录、扫描设置和密码。
- **持久数据库**：初始 JSON 配置导入后，SQLite 保存用户和媒体库元数据。
- **健康检查**：HTTP `GET /` 驱动启动、就绪和存活探针。

**配置：**

- **镜像**：`lscr.io/linuxserver/mstream:6.35.0`
- **容器端口**：`3000`
- **公网地址**：`https://${{ defaults.app_host }}.${{ SEALOS_CLOUD_DOMAIN }}`
- **管理员用户名**：`admin`
- **初始密码**：必填输入 `admin_password` 由 `seed-config` 读取，并使用随机盐和 15,000 次 PBKDF2-SHA512 迭代进行哈希。
- **JWT 密钥**：`defaults.secret_key` 生成稳定的 64 字符密钥，使会话在 Pod 重启后仍然有效。
- **媒体库路径**：`/music` 注册为 `library` 虚拟路径，管理员拥有上传和创建目录权限。
- **扫描计划**：启动扫描在 3 秒后开始，每 1.5 小时执行一次周期扫描，文件之间保留暂停以抑制 CPU 峰值。
- **上传**：管理员已启用上传；Ingress 接受最大 32Mi 请求体，并关闭请求缓冲。
- **运行用户**：LinuxServer.io 使用 `PUID=1000`、`PGID=1000` 和 Pod `fsGroup: 1000`；初始化容器以 UID 和 GID `1000` 运行。
- **时区**：`TZ=Asia/Shanghai`
- **存储**：`vn-config` 挂载到 `/config`，`vn-music` 挂载到 `/music`，各 1Gi。
- **安全**：初始化容器移除全部 capabilities，禁用权限提升，并启用 `RuntimeDefault` seccomp 配置。
- **首次启动**：初始化容器写入 `/config/config.json`，mStream 随后把 JSON 配置迁移到 `/config/db/mstream.db`。

**资源分配：**

| 组件 | CPU 请求 | CPU 限制 | 内存请求 | 内存限制 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| mStream | 200m | 2 | 102Mi | 1024Mi | 1Gi 配置 + 1Gi 音乐 |
| seed-config（初始化） | 50m | 500m | 25Mi | 256Mi | - |

1 CPU 限制的实测扫描在 610 个 CFS 周期中有 119 个限流周期，累计 `7,839,436us` 限流时间。最终 2 CPU 模板完成三首曲目的上传与扫描，在 376 个周期中有 15 个限流周期，累计 `889,032us`。Pod 重建后的首次登录、专辑查询和 Range 请求产生 `274m` CPU、`90Mi` 内存的 `kubectl top` 采样，cgroup 当前内存为 175Mi。专辑数据和三个音乐文件的哈希与重启前一致，应用零重启。

## 为什么在 Sealos 上部署 mStream？

Sealos 是构建在 Kubernetes 之上的 AI 辅助云操作系统，用一个部署流程提供 mStream 所需的计算、存储、HTTPS 入口和运维能力：

- **一键部署**：通过一个模板创建 StatefulSet、两个持久卷、Service、Ingress 和 App 入口。
- **托管 HTTPS**：用稳定域名和自动管理的证书发布播放器与管理面板。
- **持久音乐库**：上传文件和数据库状态保存在独立卷上，Pod 重启后继续可用。
- **弹性容量**：随着扫描任务和并发播放增长，在资源卡片中调整 CPU 与内存。
- **运维可见**：在 Canvas 或 Sealos AI 对话中查看 Pod 健康状态、日志、事件、存储和资源指标。
- **按量使用资源**：从小配置起步，在收藏或听众增长时增加容量。

## 部署指南

1. 打开 [mStream 模板](https://sealos.io/products/app-store/mstream)，点击 **Deploy Now**。
2. 填写强管理员密码。
3. 保留自动生成的应用名称和默认 1Gi 卷。
4. 部署并等待 2-3 分钟，直到 Pod、健康检查和 HTTPS 证书就绪。
5. 打开 App 卡片，以 `admin` 登录并上传首批曲目。

### 访问与初始设置

打开公网地址，使用用户名 `admin` 和 `admin_password` 提供的密码登录。密码错误会返回 HTTP `401`；密码正确会创建会话并进入音乐库。管理员账号拥有 `library` 路径访问权限，并可在 `/admin` 管理用户、目录、扫描和设置。

种子密码在 `/config` 尚无配置时生效。mStream 首次启动会把该值导入 `/config/db/mstream.db`。后续修改密码时，打开 **Admin Panel**，选择对应用户并设置新密码。使用不同的 `admin_password` 重新部署不会覆盖已有配置卷。

管理员密码遗失且没有其他管理员账号时，先备份音乐卷，再删除实例和两个卷，并用新密码重新部署。这样会创建全新的配置数据库，后续部署行为保持可预测。

### 上传与整理音乐

在播放器中打开 **File Explorer**，选择 `library` 目录，使用上传控件添加音频文件。上传文件会写入音乐卷上的 `/music`。种子配置已为管理员启用上传和目录创建。

服务就绪几秒后会开始首次扫描。周期扫描每 1.5 小时运行一次，更新专辑、艺术家、流派、播放列表、专辑封面和波形数据。大批量导入后可在管理面板触发扫描，再刷新浏览器以更新媒体库视图。

Web 播放器支持专辑、艺术家、流派、最近曲目、播放列表、收藏、搜索和持久播放队列。媒体请求使用 HTTP Range 响应，因此浏览器可以在曲目中跳转。官方移动应用连接同一公网地址和账号。

### 播放音乐与使用移动应用

在播放器中选择专辑或曲目，使用底部控制栏播放、暂停、切换、调节音量、随机或循环。**Now Playing** 面板显示当前曲目、专辑、艺术家和收藏状态。播放通过托管 HTTPS 路由进行，并提供用于跳转的 Range 请求。

从 Google Play 或 App Store 安装官方 mStream 应用，添加 Sealos 公网地址，并使用同一账号登录。移动设备保存的服务器地址指向当前公网域名，保持该域名稳定可以让已有客户端继续连接。

## 扩缩容

本模板保持一个副本，因为 mStream 使用 ReadWriteOnce 配置卷、内嵌 SQLite、进程内扫描器和本地音乐目录。建议从实测的 2 CPU 和 1Gi 内存限制起步。首次扫描或元数据更新持续限流时提高 CPU；媒体库较大、专辑封面生成或并发听众增加时提高内存。

在负载或资源卡片中应用资源变更，Pod 会用新限制重启，两个卷继续挂载。默认部署为 `/config` 提供 1Gi，为 `/music` 提供 1Gi，总计 2Gi。收藏增长时扩展 `vn-music`；专辑封面、波形预览、日志、SQLite 数据和转码状态接近容量时扩展 `vn-config`。

横向扩容需要共享存储，并协调多个副本访问同一 mStream 数据库和媒体目录。本模板保持单写入副本，使上传、扫描和媒体库元数据保持一致。

## 故障排查

### 管理员密码被拒绝

确认用户名为 `admin`，密码与创建 `/config` 时使用的部署输入一致。修改 `admin_password` 对已有数据库无效。使用原账号登录并在 **Admin Panel** 修改密码；原凭据不可用时，在新卷上重新部署实例。

### 上传的音乐没有出现

确认文件位于 `/music`，并检查 **File Explorer** 中的 `library` 目录指向该挂载。查看 `/config/logs` 中的扫描日志，在管理面板手动触发扫描并刷新媒体库。复制到 `/music` 之外的文件保存在容器文件系统中，Pod 被替换后会消失。

### 大文件上传返回 HTTP 413

Ingress 接受最大 32Mi 的请求体。确认文件及中间代理都低于该限制。需要导入更大文件时，可以拆分上传、通过受支持的存储流程把媒体复制到音乐卷，或同时提高 Ingress 请求体上限和实际上传需求。

### 音乐卷或配置卷写满

默认部署为音乐提供 1Gi，为配置提供 1Gi。在 Sealos 中检查卷使用量，删除不再使用的上传文件，并在达到容量前扩展对应卷。配置卷还会因专辑封面、波形缓存、日志、SQLite 表和临时转码数据而增长。

### 首次启动耗时较长

首次启动会把种子 JSON 配置导入 SQLite，并执行多个版本的数据库迁移。观察容器日志中的扫描和迁移信息。启动探针允许 300 秒；已有媒体库很大时，服务就绪后可能仍需要手动扫描。

### 扫描缓慢或 Pod 持续限流

在资源卡片中对比扫描期间的 CPU 限流和内存指标。实测 2 CPU 配置明显降低了冷启动扫描限流。大批量导入时提高 CPU 限制，元数据和波形负载较大时提高内存，并把批量导入安排在活跃收听之外。

### 播放中断或跳转失败

打开公网 HTTPS 地址并重试曲目。Ingress 支持 300 秒代理超时、关闭请求缓冲，并为跳转提供 Range 响应。某个文件失败时查看 mStream 日志，并确认浏览器或移动应用能直达 Sealos 域名，中间代理不会改写 Range 请求。

### 管理面板或 API 无法访问

mStream 在 `/admin` 提供管理界面，并复用播放器的账号会话。确认 Pod 处于 Ready，检查 Ingress 主机和生成的公网地址。模板设置 `adminAccess.mode: all`，管理员可以从远程执行管理操作；敏感部署应使用强密码，并按需增加网络限制。

### 获取帮助

- [mStream 文档](https://github.com/IrosTheBeggar/mStream/tree/master/docs)
- [mStream GitHub Issues](https://github.com/IrosTheBeggar/mStream/issues)
- [LinuxServer.io mStream 支持](https://github.com/linuxserver/docker-mstream/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

mStream 采用 [GNU General Public License v3.0](https://github.com/IrosTheBeggar/mStream/blob/master/LICENSE)。本模板是独立部署定义，与 mStream 项目无隶属关系，也未获得其背书。本 Sealos 模板遵循 templates 仓库许可证。
