# 在 Sealos 上部署 SolidPing

SolidPing 是一款自托管的可用性监控工具：检查网站、API、服务器和证书，创建事件、发送告警并发布公开状态页。本模板以单个 StatefulSet 部署 SolidPing 0.69.2，使用持久卷保存 SQLite 数据库，并提供 HTTPS 地址和健康检查探针。

![SolidPing 控制台](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/solidping/website-screenshot.webp)

## 简介

SolidPing 是一个 Go 进程，同时提供控制台（`/d`）、公开状态页（`/s`）、REST API（`/api`）并执行检查。它监听 `4000` 端口，`/api/mgmt/health` 用于 Kubernetes 探针。数据保存在 `/data` 下的 SQLite 中，使用 1Gi 持久卷。

管理员账号在首次启动时根据模板表单中填写的邮箱和密码创建，首次登录时 SolidPing 会要求修改密码。

## 常见用途

- **网站与 API 监控**：基于状态码、响应内容和响应时间的 HTTP 检查。
- **基础设施检查**：TCP 端口、ping、DNS 记录、TLS 证书到期、SMTP 和数据库。
- **定时任务与备份**：心跳检查，任务停止上报时发出告警。
- **公开状态页**：向用户展示服务状态。
- **事件与值班**：将故障归并为事件并升级告警。

## 部署步骤

1. 打开 SolidPing 模板，点击 **Deploy Now**。
2. 填写管理员邮箱和初始密码。
3. 等待 Pod 就绪并签发 HTTPS 证书。
4. 打开应用卡片，用填写的邮箱和密码登录，并按提示设置新密码。
5. 在控制台创建第一个检查。

## 配置说明

- 镜像：`ghcr.io/fclairamb/solidping:0.69.2`，以 UID `65532` 运行，移除全部 Linux capabilities。
- `SP_BASE_URL` 设置为 Sealos 生成的域名。
- Pod 设置了 `net.ipv4.ping_group_range` sysctl，非 root 进程无需 `NET_RAW` 即可执行 ping 检查。
- 资源：CPU 50m / 500m，内存 64Mi / 512Mi，存储 1Gi。
- 更多设置见[配置文档](https://solidping.io/docs/configuration)。

## 扩展

SQLite 只支持单写入者，请保持一个副本，按检查数量增加 CPU 和内存。如需多副本，SolidPing 也支持 PostgreSQL（`SP_DB_URL`）。

## 帮助

- [SolidPing 文档](https://solidping.io/docs)
- [SolidPing GitHub](https://github.com/fclairamb/solidping)
- [Sealos 文档](https://sealos.io/docs)

## 许可证

SolidPing 采用 [AGPL-3.0](https://github.com/fclairamb/solidping/blob/main/LICENSE) 许可证发布。
