# 在 Sealos 上部署和托管 Chhoto URL

Chhoto URL 是一个使用 Rust 编写的轻量级自托管 URL 短链服务。本 Sealos 模板运行 Chhoto URL 7.11.12，包含持久化 SQLite 数据库、部署表单提供的管理员密码、点击统计、二维码、自定义短链和公网 HTTPS 地址。

![Chhoto URL 网站](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/chhoto-url/website-screenshot.webp)

## 关于 Chhoto URL 托管

Chhoto URL 把长链接转换为直接跳转的短链接，不显示中间提示页。界面支持自定义短链、链接过期、备注、过滤、点击统计、编辑和删除操作，以及二维码生成。认证使用单个管理员密码，每条短链也可以设置过期时间。

本模板以单个 StatefulSet 运行官方 `sintan1729/chhoto-url:7.11.12-alpine` 镜像。应用监听端口 `4567`，1Gi 持久卷挂载到 `/data`，保存 `urls.sqlite`、WAL 文件和自动备份。ClusterIP Service 在集群内发布应用，Sealos Ingress 提供公网 HTTPS 地址。

管理员密码来自 `CHHOTO_PASSWORD` 部署输入，默认值由系统生成。应用启用 WAL 模式，使用临时 `307` 跳转，生成形容词-名词组合短链，并允许在密码为空时启动。本模板要求填写密码并保持认证开启。

## 常见使用场景

- **个人链接管理**：为博客、作品集或文档站点维护品牌短链。
- **团队活动链接**：为发布会、邮件和社交媒体帖子创建易记链接。
- **限时分享链接**：为临时文件、活动页面或私有资源设置截止时间。
- **链接清单**：在同一张表中跟踪目标地址、备注、过期时间和点击量。
- **二维码分享**：直接在仪表盘中为任意短链生成二维码。

## Chhoto URL 托管依赖

模板包含 Chhoto URL StatefulSet、持久化 SQLite 卷、管理员密码输入、Service、HTTPS Ingress 和 Sealos 应用入口。Chhoto URL 使用内嵌 SQLite 数据库，无需外部数据库或缓存。

### 部署依赖

- [Chhoto URL 官网](https://chhoto.link) - 产品概览和公开演示
- [Chhoto URL 文档](https://github.com/SinTan1729/chhoto-url/blob/main/docs/INSTALLATION.md) - 配置和部署参考
- [Chhoto URL 仓库](https://github.com/SinTan1729/chhoto-url) - 源码和发布说明
- [Chhoto URL Docker 镜像](https://hub.docker.com/r/sintan1729/chhoto-url) - 本模板使用的官方容器镜像
- [Sealos 应用商店](https://sealos.io/products/app-store/chhoto-url) - 一键部署入口

## 实现细节

**架构组件：**

- **Chhoto URL StatefulSet**：单副本运行 `sintan1729/chhoto-url:7.11.12-alpine`，应用端口 `4567`，独立健康端口 `1729`。
- **管理员密码**：必填的 `CHHOTO_PASSWORD` 输入直接注入应用容器。
- **数据卷**：1Gi 持久卷挂载到 `/data`，保存 `urls.sqlite`、WAL 文件和自动备份。
- **Service**：ClusterIP 端口 `80` 转发到应用 HTTP 端口。
- **Ingress**：Sealos 托管 HTTPS 域名，支持 32Mi 请求体和 300 秒代理超时。
- **应用入口**：从 Sealos 桌面打开短链仪表盘。

**配置：**

- **镜像**：`sintan1729/chhoto-url:7.11.12-alpine`
- **应用端口**：`4567`
- **健康端口**：`1729`，在容器内绑定 `127.0.0.1`
- **公网地址**：通过 `CHHOTO_SITE_URL` 注入，用于剪贴板链接、生成的短链和二维码
- **数据库**：`/data/urls.sqlite`，启用 WAL 日志和完整 ACID 同步模式
- **跳转方式**：`CHHOTO_REDIRECT_METHOD=TEMPORARY` 返回 `307` 跳转
- **短链风格**：`CHHOTO_SLUG_STYLE=Pair` 并启用 `CHHOTO_TRY_LONGER_SLUG=True`
- **认证**：`CHHOTO_PASSWORD` 来自部署输入，`CHHOTO_EXIT_ON_NO_AUTH=True`
- **备份**：SQLite 自动备份写入 `/data/backups`
- **健康检查**：启动和就绪探针在容器内执行 `wget -qO- http://127.0.0.1:1729/healthz`
- **时区**：`Asia/Shanghai`

**资源分配：**

| 组件 | CPU 请求 | CPU 上限 | 内存请求 | 内存上限 | 存储 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chhoto URL | 50m | 500m | 12Mi | 128Mi | 1Gi |

该配置通过冷启动、密码登录、自定义短链创建、浏览器跳转、二维码渲染、点击统计、链接删除，以及替换 Pod 后数据持久化验证，重启次数为零。稳态用量约为 3m CPU 和 3Mi 内存。

## 为什么在 Sealos 上部署 Chhoto URL？

Sealos 是基于 Kubernetes 的 AI 辅助云操作系统，把部署、网络、存储和运维集中在一个界面。在 Sealos 上部署 Chhoto URL 可以获得：

- **一键部署**：无需手动拼装 StatefulSet、Service 和 Ingress。
- **自动 HTTPS**：获得托管公网域名和 TLS 证书。
- **持久化短链**：SQLite 数据库和自动备份保存在独立数据卷。
- **低基线成本**：以经过验证的 50m CPU 和 12Mi 内存请求运行服务。
- **Sealos 运维能力**：从 Canvas 或 Sealos AI 对话查看 StatefulSet、日志、存储和资源用量。
- **简单升级**：修改镜像标签并滚动更新 StatefulSet，数据卷保持挂载。

## 部署指南

1. 打开 [Chhoto URL 模板](https://sealos.io/products/app-store/chhoto-url) 并点击 **Deploy Now**。
2. 保留自动生成的应用名称和随机密码，或在 `CHHOTO_PASSWORD` 字段填写自己的管理员密码。
3. 等待部署完成，通常需要 2-3 分钟。使用 Canvas 跟踪 StatefulSet、Pod 和存储卷状态。
4. 打开公网地址，输入管理员密码并点击 **Login**。
5. 粘贴目标网址，可选填写自定义短链，然后点击 **Shorten!**。
6. 打开生成的短链确认跳转，再在 Active links 表中查看点击量。

## 使用 Chhoto URL

- 在 **Long URL** 字段输入长链接并点击 **Shorten!**，生成随机的形容词-名词组合短链。
- 在 **Short URL** 字段输入自定义短链。支持小写字母、数字、连字符和下划线。
- 展开 **More options**，在创建时设置过期时间或添加备注。
- 使用 Active links 表上方的过滤框，按短链、目标地址或备注搜索。
- 使用操作按钮复制短链、显示二维码、查看元数据、编辑目标地址或删除短链。
- 点击页眉的 **logout** 结束管理员会话。
- 在任意浏览器打开 `/<short-link>`，获得指向目标地址的 `307` 跳转。

## 管理员访问

部署表单会显示 `CHHOTO_PASSWORD` 的值，并默认提供一个随机密码。部署前请记录该值；Instance 清单的容器环境变量也会保留它。轮换密码时，在 Instance 中更新环境变量值并重启 Pod。

认证开启时，公网首页会显示登录对话框。Chhoto URL 使用单个管理员角色，不提供用户注册或邮件找回密码流程。首次登录后请把密码保存到密码管理器。

## 扩缩容

Chhoto URL 以单副本运行。SQLite 数据库使用 ReadWriteOnce 卷并对应单个写入者，多副本会产生互相独立的状态。面对更高流量，可以提高 Canvas 中的 CPU 和内存上限并保持单副本。1Gi 卷保存数据库和七份每日备份；当链接数量或备份增长接近上限时扩大数据卷。

## 故障排查

### Pod 一直处于 Pending

检查命名空间是否有 1Gi 可用存储。在 Canvas 中查看 Pod 事件，确认存储卷绑定和调度是否报错。

### 登录拒绝自动生成的密码

使用部署表单中显示的 `CHHOTO_PASSWORD` 值，或从 Instance 清单读取该值。环境变量变更后需要重启 Pod。

### 启动期间公网地址返回网关错误

应用会先初始化 SQLite 并创建第一份自动备份，然后开始监听。等待就绪探针通过后刷新页面。如果错误持续出现，检查 Pod 日志中的卷权限或数据库错误。

### 升级后短链返回 404

确认容器启动命令仍将 `CHHOTO_DB_URL` 设置为 `/data/urls.sqlite`，并确认 Pod 挂载了同一个 PersistentVolumeClaim。替换数据卷会创建空数据库，请先从 `/data/backups` 恢复备份再对外提供服务。

### 健康探针失败

Chhoto URL 将健康监听绑定到 `127.0.0.1:1729`，因此探针在容器内执行。确认镜像包含 `wget`，并保持端口 `1729` 启用。Alpine 镜像已包含所需工具。

### 获取帮助

- [Chhoto URL 安装文档](https://github.com/SinTan1729/chhoto-url/blob/main/docs/INSTALLATION.md)
- [Chhoto URL GitHub Issues](https://github.com/SinTan1729/chhoto-url/issues)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

Chhoto URL 基于 [MIT License](https://github.com/SinTan1729/chhoto-url/blob/main/LICENSE) 发布。本 Sealos 模板遵循 templates 仓库许可证。
