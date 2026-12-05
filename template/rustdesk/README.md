# Deploy and Host RustDesk on Sealos

RustDesk Server provides self-hosted ID/rendezvous and relay services for the open-source RustDesk remote desktop client. This template runs RustDesk Server 1.1.16 with persistent key storage and public TCP access on Sealos.

![RustDesk website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/rustdesk/website-screenshot.webp)

## About Hosting RustDesk Server

The official S6 image runs `hbbs` and `hbbr` under one supervisor. `hbbs` handles ID registration, heartbeats, NAT testing, and rendezvous traffic. `hbbr` relays desktop sessions when a direct connection is unavailable.

This template runs the supervisor in one StatefulSet and publishes the RustDesk ports through a NodePort Service. Sealos exposes those ports through the regional TCP gateway shown as `tcp.<SEALOS_CLOUD_DOMAIN>`.

The server key pair and SQLite database live on a persistent volume at `/data`. The public key remains stable across Pod restarts, so connected clients keep the same server identity.

## Common Use Cases

- **Private Remote Support**: Route remote support sessions through infrastructure you control.
- **Team Device Management**: Give managed workstations and servers a shared self-hosted ID and relay service.
- **Encrypted Client Access**: Require clients to authenticate with the RustDesk server public key.
- **Isolated Test Networks**: Provide a dedicated relay for labs, demos, and temporary environments.
- **Self-Hosted Remote Desktop**: Replace third-party relay infrastructure for personal devices.

## Dependencies for RustDesk Server Hosting

The template includes the RustDesk Server StatefulSet, a NodePort Service for client traffic, persistent storage at `/data`, and a Sealos App link to the regional TCP gateway.

### Deployment Dependencies

- [RustDesk official site](https://rustdesk.com/) - Product overview and client downloads
- [RustDesk Server documentation](https://rustdesk.com/docs/en/self-host/rustdesk-server-oss/docker/) - Official Docker deployment and port reference
- [RustDesk Server repository](https://github.com/rustdesk/rustdesk-server) - Server source code and release notes
- [RustDesk Server S6 image](https://hub.docker.com/r/rustdesk/rustdesk-server-s6) - Container image used by this template
- [Sealos App Store](https://sealos.io/products/app-store/rustdesk) - One-click deployment entry

## Implementation Details

**Architecture Components:**

- **RustDesk Server StatefulSet**: One replica running `rustdesk/rustdesk-server-s6:1.1.16` with `hbbs` and `hbbr`.
- **NodePort Service**: Publishes `21115/TCP`, `21116/TCP`, `21116/UDP`, `21117/TCP`, `21118/TCP`, and `21119/TCP` through the Sealos TCP gateway.
- **Persistent volume**: A 256Mi volume mounted at `/data` for `id_ed25519`, `id_ed25519.pub`, and `db_v2.sqlite3`.
- **Sealos App entry**: Opens the regional TCP gateway host `tcp.<SEALOS_CLOUD_DOMAIN>` from Canvas.
- **Runtime database**: Embedded SQLite stores ID and peer metadata; the open-source server has no external database or object-storage dependency.

**Configuration:**

- **Image**: `rustdesk/rustdesk-server-s6:1.1.16`
- **Client ports**: `21115/TCP` for NAT testing, `21116/TCP` and `21116/UDP` for ID and rendezvous, `21117/TCP` for relay
- **Optional WebSocket ports**: `21118/TCP` for rendezvous and `21119/TCP` for relay
- **Public host**: `tcp.<SEALOS_CLOUD_DOMAIN>`, with one assigned NodePort per Service port
- **Encryption input**: `ENCRYPTED_ONLY=1` requires the public key; `ENCRYPTED_ONLY=0` allows keyless client connections for isolated tests
- **Persistent data**: `/data` on a 256Mi volume
- **Health checks**: The official `/usr/bin/healthcheck.sh` runs as startup, readiness, and liveness probes
- **Runtime user**: The S6 supervisor runs as root so it can initialize and protect the server key pair

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| RustDesk Server | 50m | 500m | 12Mi | 128Mi | 256Mi |

Live validation on Sealos completed a cold start, real RustDesk 1.5.3 client registration, TCP and UDP protocol checks, WebSocket upgrades, a 60-second stability window, and key persistence after a Pod restart with zero application restarts. Steady usage measured about 7m CPU and 7Mi memory.

## Why Deploy RustDesk Server on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, storage, and day-2 operations in one interface. Deploying RustDesk Server on Sealos gives you:

- **One-Click Deployment**: Launch the server without assembling StatefulSet, Service, and TCP gateway resources.
- **Persistent Server Identity**: Keep the key pair and SQLite metadata on a dedicated volume.
- **Regional TCP Access**: Reach RustDesk client ports through the Sealos gateway without exposing cluster nodes.
- **Validated Baseline**: Start with a tested 500m CPU and 128Mi memory profile for personal use.
- **Canvas Operations**: Inspect the StatefulSet, Service, logs, and storage from Canvas or the Sealos AI dialog.
- **Pay-as-You-Go Scaling**: Increase CPU and memory when relay traffic or concurrent sessions grow.

## Deployment Guide

1. Open the [RustDesk template](https://sealos.io/products/app-store/rustdesk) and click **Deploy Now**.
2. Keep `ENCRYPTED_ONLY=1` for public use, or set `ENCRYPTED_ONLY=0` for an isolated test deployment.
3. Wait for deployment to complete, typically in 2-3 minutes. Confirm that the StatefulSet Pod is Ready in Canvas.
4. Open the RustDesk Server Pod logs and copy the value after `Key:`. This is the server public key used by clients.
5. Open the Service resource and note the NodePort assigned to each port:
   - `heartbeat`: `21115/TCP`
   - `rendezvous-tcp` and `rendezvous-udp`: `21116`
   - `relay`: `21117/TCP`
   - `rendezvous-ws`: `21118/TCP`
   - `relay-ws`: `21119/TCP`
6. Open the RustDesk desktop or mobile app and go to **Settings → Network → ID/Relay Server**.
7. Enter the TCP gateway host and assigned NodePorts:
   - **ID Server**: `tcp.<SEALOS_CLOUD_DOMAIN>:<21116 NodePort>`
   - **Relay Server**: `tcp.<SEALOS_CLOUD_DOMAIN>:<21117 NodePort>`
   - **Key**: the public key copied from the Pod logs
8. Save the settings and wait for the client to show a ready status.

## Client Access and Login

RustDesk Server serves the desktop client protocol. Browser sign-in and account registration are absent from this open-source server, so there are no default web credentials to recover.

Each controlled device needs the RustDesk client configured with the same ID server, relay server, and public key. From a controlling device, enter the remote RustDesk ID in the connection field, click connect, and approve the session on the controlled device. A permanent password can be configured on each controlled device from **Settings → Security**.

Use `ENCRYPTED_ONLY=1` and a unique permanent password for every device exposed to the public network.

## Scaling

Run RustDesk Server as a single replica. `hbbs` and `hbbr` share the same key pair and SQLite database on a ReadWriteOnce volume, and the official open-source deployment uses one server identity. For more concurrent relays or higher bandwidth, raise the memory and CPU limits in Canvas while keeping one replica. Expand the `/data` volume when SQLite metadata or logs approach the storage limit, and keep regular volume backups before major upgrades.

## Troubleshooting

### The client stays offline after saving the server

Confirm the ID Server field includes the `21116` NodePort and uses `tcp.<SEALOS_CLOUD_DOMAIN>` as the host. Verify the Key matches the current Pod log and that `ENCRYPTED_ONLY` has the intended value.

### RustDesk reports a NAT test failure

Sealos assigns independent NodePorts, so the client cannot derive the `21115` NAT-test port by subtracting one from the ID port. Registration and relay continue to work when the ID and Relay Server fields include their explicit NodePorts. The NAT-test message is informational for this NodePort deployment.

### Remote sessions fail while ID registration succeeds

Set the Relay Server field to `tcp.<SEALOS_CLOUD_DOMAIN>:<21117 NodePort>`. Confirm the Service still publishes `relay` and that the public gateway reaches the assigned TCP port.

### The public key changes after redeployment

The key persists on the `/data` volume. Deleting the Instance or PVC creates a new server identity, so existing clients must be updated with the new key. Back up the volume before removing a deployment.

### The Pod stays Pending

Check that the namespace has 256Mi of available storage and review the PVC events in Canvas. Storage provisioning failures prevent the StatefulSet from starting.

### Getting Help

- [RustDesk Server documentation](https://rustdesk.com/docs/)
- [RustDesk Server GitHub issues](https://github.com/rustdesk/rustdesk-server/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

RustDesk Server is licensed under the [AGPL-3.0 License](https://github.com/rustdesk/rustdesk-server/blob/master/LICENCE). This Sealos template is distributed under the templates repository license.
