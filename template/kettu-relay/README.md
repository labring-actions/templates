# Kettu Relay

Deploy [kettu-relay](https://github.com/KettuAI/relay) on Sealos with one click.

`kettu-relay` is a lightweight Go end-to-end encrypted relay server for [Kettu](https://github.com/KettuAI/Kettu). It forwards encrypted Noise_IK / IKpsk1 traffic without being able to decrypt your sessions, code, or files.

## What This Template Configures

- Runs `ghcr.io/kettuai/relay:0.1.10` behind Sealos's Ingress (`KETTU_RELAY_URL` + `KETTU_RELAY_LISTEN=:8798`).
- Includes a `fix-data-perms` initContainer to set `/data` ownership to `65532:65532` and mode `0700` as required by `kettu-relay`.
- Persists the access key, web client bundle, and E2EE sync store (default quota `2 GiB`) in a `3Gi` PVC mounted at `/data`.
- Configures `3600s` read/send timeouts and HTTP/1.1 on Ingress for long-lived WebSocket connections.
- Uses TCP port checks (`8798`) for readiness and liveness probes.

## After Deployment

### 1. Get Your Relay Link

On first startup, `kettu-relay` prints the full relay link once to stdout.

- **Sealos UI**: Open the Pod's **Logs** tab on first boot and copy the printed link.
- **`kubectl` (including after restarts, when logs mask the key)**:
  ```sh
  kubectl exec statefulset/<app-name> -- /usr/local/bin/kettu-relay link
  ```

> Note: `ghcr.io/kettuai/relay` is built `FROM scratch` without `/bin/sh` or `/bin/bash`, so interactive Pod shell terminals in the Sealos UI are unavailable.

The link looks like:

```text
https://<your-domain>#key=krk_...
```

> Keep this link private. Anyone with it can sign a computer in to your relay. If it leaks, run `kubectl exec statefulset/<app-name> -- /usr/local/bin/kettu-relay key reset` and update the link on your devices.

### 2. Connect Kettu

- **Desktop**: Go to **Settings › Remote Access › Relay › Your own relay**, paste the link, and click **Use this relay**.
- **Daemon**: Run `kettu relay use '<link>'` (or set `KETTU_RELAY_LINK`).

## Notes

- `KETTU_RELAY_TRUSTED_PROXIES` defaults to private and cluster CIDRs (`10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,100.64.0.0/10,127.0.0.0/8,fc00::/7,::1/128`) so Ingress/Envoy pods can reach the relay in proxy mode while preserving per-client `X-Forwarded-For` rate limiting. Tighten it to your cluster's exact Ingress/gateway CIDR if needed.
- If you bind a custom domain in Sealos, update `KETTU_RELAY_URL` to match `https://<custom-domain>`.
