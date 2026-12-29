# Kettu Relay

在 Sealos 上一键部署 [kettu-relay](https://github.com/KettuAI/relay) 自建中继服务。

`kettu-relay` 是 [Kettu](https://github.com/KettuAI/Kettu) 的轻量级 Go 端到端加密中继服务，仅原样转发 Noise_IK / IKpsk1 密文，无需 Kettu 账号即可互联你的电脑、手机与浏览器。

## 模板说明

- 以反向代理模式运行 `ghcr.io/kettuai/relay:latest`（设置 `KETTU_RELAY_URL` 与 `KETTU_RELAY_LISTEN=:8798`），由 Sealos Nginx Ingress 提供 HTTPS。
- 内置 `fix-data-perms` `initContainer`，启动前自动将 `/data` 属主和权限设为 `65532:65532` 与 `0700`，避免非 root 容器启动报错。
- 使用 `1Gi` PVC 持久化 `/data`（保存访问密钥、网页端静态文件等）。
- Ingress 配置了 `3600s` 读写超时与 HTTP/1.1，适配 WebSocket 长连接。
- 使用 TCP 端口探测（`8798`）作为启动、就绪与存活探针。

## 部署后使用

### 1. 获取中继链接

在 Sealos 中通过终端 / `kubectl exec` 执行：

```sh
kettu-relay link
```

或在本地使用 `kubectl`：

```sh
kubectl exec -it statefulset/<app-name> -- kettu-relay link
```

输出格式如下：

```text
https://<你的域名>#key=krk_...
```

> 请妥善保管此链接。如果泄露，执行 `kettu-relay key reset` 重置访问密钥，再将新链接填入各设备。

### 2. 接入 Kettu

- **桌面端**：打开 **设置 › 远程访问 › 中继 › 自己的中继**，启用后粘贴链接并点击 **使用这个中继**。
- **无头 daemon**：执行 `kettu relay use '<链接>'`（或设置环境变量 `KETTU_RELAY_LINK`）。

## 注意事项

- `KETTU_RELAY_TRUSTED_PROXIES` 默认设为 `0.0.0.0/0,::/0`，确保不同 Sealos 集群的 Ingress / Envoy 网关与 kubelet 探针均可访问代理模式下的中继。如知道集群精确的网关 CIDR，可在部署时收紧该值。
- 如果在 Sealos 中绑定了自定义域名，请同步将环境变量 `KETTU_RELAY_URL` 改为 `https://<你的自定义域名>`。
