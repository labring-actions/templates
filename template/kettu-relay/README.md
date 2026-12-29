# Kettu Relay

Deploy [kettu-relay](https://github.com/KettuAI/relay) on Sealos with one click.

`kettu-relay` is a lightweight Go end-to-end encrypted relay server for [Kettu](https://github.com/KettuAI/Kettu). It forwards encrypted Noise_IK / IKpsk1 traffic without being able to decrypt your sessions, code, or files.

## What This Template Configures

- Runs `ghcr.io/kettuai/relay:latest` behind Sealos's Nginx Ingress (`KETTU_RELAY_URL` + `KETTU_RELAY_LISTEN=:8798`).
- Includes a `fix-data-perms` initContainer to set `/data` ownership to `65532:65532` and mode `0700` as required by `kettu-relay`.
- Persists the access key, web client bundle, and state in a `1Gi` PVC mounted at `/data`.
- Configures `3600s` read/send timeouts and HTTP/1.1 on Ingress for long-lived WebSocket connections.
- Uses TCP port checks (`8798`) for startup, readiness, and liveness probes.

## After Deployment

### 1. Get Your Relay Link

Open the Pod terminal in Sealos (or use `kubectl`) and run:

```sh
kettu-relay link
```

It prints your relay link in the form:

```text
https://<your-domain>#key=krk_...
```

> Keep this link private. Anyone with it can sign a computer in to your relay. If it leaks, run `kettu-relay key reset` and update the link on your devices.

### 2. Connect Kettu

- **Desktop**: Go to **Settings › Remote Access › Relay › Your own relay**, paste the link, and click **Use this relay**.
- **Daemon**: Run `kettu relay use '<link>'` (or set `KETTU_RELAY_LINK`).

## Notes

- `KETTU_RELAY_TRUSTED_PROXIES` defaults to `0.0.0.0/0,::/0` so Ingress/Envoy and kubelet probes can reach the relay in proxy mode across Sealos clusters. Tighten it to your cluster's exact Ingress/gateway CIDR if needed.
- If you bind a custom domain in Sealos, update `KETTU_RELAY_URL` to match `https://<custom-domain>`.
