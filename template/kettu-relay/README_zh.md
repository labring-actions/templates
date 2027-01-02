# Kettu Relay

在 Sealos 上一键部署 [kettu-relay](https://github.com/KettuAI/relay) 自建中继服务。

`kettu-relay` 是 [Kettu](https://github.com/KettuAI/Kettu) 的轻量级 Go 端到端加密中继服务，仅原样转发 Noise_IK / IKpsk1 密文，无需 Kettu 账号即可互联你的电脑、手机与浏览器。

## 模板说明

- 以反向代理模式运行 `ghcr.io/kettuai/relay:0.1.10`（设置 `KETTU_RELAY_URL` 与 `KETTU_RELAY_LISTEN=:8798`），由 Sealos Ingress 提供 HTTPS。
- 内置 `fix-data-perms` `initContainer`，启动前自动将 `/data` 属主和权限设为 `65532:65532` 与 `0700`，避免非 root 容器启动报错。
- 使用 `3Gi` PVC 持久化 `/data`（保存访问密钥、网页端静态文件以及默认配额 `2 GiB` 的 E2EE 同步数据）。
- Ingress 配置了 `3600s` 读写超时与 HTTP/1.1，适配 WebSocket 长连接。
- 使用 TCP 端口探测（`8798`）作为就绪与存活探针。

## 部署后使用

### 1. 获取中继链接

`kettu-relay` **首次启动**时会在标准输出中打印一次完整的中继链接：

- **Sealos 控制台**：在 Pod 的 **日志（Logs）** 中直接复制首次启动打印的链接。
- **使用 `kubectl`（后续重启后日志会打码密钥，需用此命令查看）**：
  ```sh
  kubectl exec statefulset/<app-name> -- /usr/local/bin/kettu-relay link
  ```

> 注意：`ghcr.io/kettuai/relay` 基于 `FROM scratch` 构建，镜像内不包含 `/bin/sh` 或 `/bin/bash`，因此无法通过 Sealos 控制台的 Pod 交互式终端打开 shell。

输出格式如下：

```text
https://<你的域名>#key=krk_...
```

> 请妥善保管此链接。如果泄露，执行 `kubectl exec statefulset/<app-name> -- /usr/local/bin/kettu-relay key reset` 重置访问密钥，再将新链接填入各设备。

### 2. 接入 Kettu

- **桌面端**：打开 **设置 › 远程访问 › 中继 › 自己的中继**，启用后粘贴链接并点击 **使用这个中继**。
- **无头 daemon**：执行 `kettu relay use '<链接>'`（或设置环境变量 `KETTU_RELAY_LINK`）。

## 注意事项

- `KETTU_RELAY_TRUSTED_PROXIES` 默认设为私有与集群网段（`10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,100.64.0.0/10,127.0.0.0/8,fc00::/7,::1/128`），保证不同 Sealos 集群的 Ingress / Envoy 网关可访问代理模式下的中继，同时保留基于 `X-Forwarded-For` 的单客户端限流。如知道集群精确的网关 CIDR，可在部署时收紧该值。
- 如果在 Sealos 中绑定了自定义域名，请同步将环境变量 `KETTU_RELAY_URL` 改为 `https://<你的自定义域名>`。
