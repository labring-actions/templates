# Deploy and Host MiroTalk P2P on Sealos

MiroTalk P2P is a self-hosted WebRTC service for browser-based video calls with screen sharing, chat, whiteboard, recording controls, and file transfer. This template deploys a pinned MiroTalk P2P image as a single Deployment with an HTTPS endpoint on Sealos Cloud.

![MiroTalk P2P website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/mirotalk/website-screenshot.webp)

## About Hosting MiroTalk P2P

MiroTalk P2P creates direct peer-to-peer audio and video connections in the browser. The Node.js signaling server coordinates room membership, WebRTC offers and answers, screen sharing, chat, whiteboard state, and file transfer. Media travels between participants, while the server handles session negotiation and room signaling.

This template runs MiroTalk P2P on port `3000` with one Deployment, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. The container runs as a non-root user with all Linux capabilities dropped. The template generates independent secrets for JWT signing and API access on each deployment and configures a public STUN server for NAT traversal.

Rooms live in the signaling process memory. A Pod replacement ends active calls, and participants can create a fresh room from the public URL. For deployments where participants sit behind restrictive NAT or corporate firewalls, add a TURN service and enable it through the MiroTalk environment settings.

## Common Use Cases

- **Browser Video Meetings**: Start a room from a link without installing a desktop client or creating an account.
- **Screen Sharing and Presentations**: Share a screen or application window with remote participants.
- **Small Team Standups**: Run recurring one-to-one or group calls with chat, whiteboard, and file transfer in the same room.
- **Support Sessions**: Share a room link with a customer and use screen sharing to diagnose an issue.
- **Private Collaboration**: Keep signaling and room metadata on infrastructure you control.
- **API-Driven Room Creation**: Generate meeting and join URLs from automation through the MiroTalk REST API.

## Dependencies for MiroTalk P2P Hosting

The template includes one MiroTalk P2P Deployment, a ClusterIP Service, an HTTPS Ingress, and a Sealos App entry. Participants need a modern browser with WebRTC support. Public STUN access is configured by default; a TURN service is required for reliable media through restrictive networks.

### Deployment Dependencies

- [MiroTalk P2P official site](https://p2p.mirotalk.com) - Live product demonstration
- [MiroTalk P2P documentation](https://docs.mirotalk.com/sites/p2p/) - Configuration, deployment, and feature guides
- [MiroTalk P2P GitHub repository](https://github.com/miroslavpejic85/mirotalk) - Source code, issues, and release history
- [MiroTalk P2P container image](https://hub.docker.com/r/mirotalk/p2p) - Published image used by this template
- [MiroTalk API documentation](https://p2p.mirotalk.com/api/v1/docs/) - REST endpoints for meetings, join URLs, and stats
- [MiroTalk releases](https://github.com/miroslavpejic85/mirotalk/releases) - Version history and release assets

## Implementation Details

**Architecture Components:**

- **MiroTalk P2P Deployment**: One replica running `mirotalk/p2p` on port `3000`.
- **Signaling server**: Coordinates rooms, WebRTC negotiation, chat, whiteboard, and file transfer over Socket.IO.
- **Peer-to-peer media plane**: Sends audio, video, and screen-share streams directly between browsers.
- **Service**: ClusterIP port `80` forwards to the MiroTalk HTTP port.
- **Ingress**: Sealos-managed HTTPS host with a 32Mi request-body limit, 300-second proxy timeouts, larger request headers, and 30-day static-asset caching.
- **App entry**: Opens the MiroTalk landing page from the Sealos desktop.
- **Public STUN configuration**: Uses `stun:stun.l.google.com:19302` for NAT discovery.

**Configuration:**

- **Image**: `mirotalk/p2p` pinned by digest `sha256:fce85bf3437ece559c62bc87967ce7e3346682567aa7a778bca4d987b5254be2`
- **Web port**: `3000`
- **Service port**: `80`
- **Public host**: `HOST` contains the generated HTTPS URL for room links and API responses
- **Reverse proxy trust**: `TRUST_PROXY=true`
- **JWT signing key**: Generated as a 64-character deployment secret
- **API key secret**: Generated as a 32-character deployment secret
- **CORS origin**: Restricted to the generated HTTPS host
- **STUN**: Enabled with Google's public STUN server
- **TURN**: Disabled by default through `TURN_SERVER_ENABLED=false`
- **Survey**: Disabled through `SURVEY_ENABLED=false`
- **Runtime user**: Non-root UID/GID `1000` with `fsGroup: 1000`, `allowPrivilegeEscalation: false`, all capabilities dropped, and the `RuntimeDefault` seccomp profile
- **Persistence**: No volume; rooms and signaling state live in process memory
- **Health checks**: HTTP startup, readiness, and liveness probes against `/`

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| MiroTalk P2P | 50m | 500m | 51Mi | 512Mi | None |

The profile passed HTTPS page delivery, API authorization, meeting creation, WebSocket signaling, a room join page, and Pod replacement with zero restarts. Memory settled near 83Mi after browser and probe activity. The 512Mi limit provides ample room for active signaling and screen-sharing sessions; add a TURN service outside this container for media relay.

## Why Deploy MiroTalk P2P on Sealos?

Sealos is an AI-assisted cloud operating system built on Kubernetes that combines deployment, networking, and operations in one interface. Deploying MiroTalk P2P on Sealos gives you:

- **One-Click Deployment**: Launch a complete WebRTC signaling service without assembling a Deployment, Service, and Ingress.
- **Automatic HTTPS**: Receive a managed public hostname and TLS certificate for room links.
- **Direct Browser Access**: Invite participants through a URL with no client installation.
- **Managed Secrets**: Generate JWT and API secrets for each deployment.
- **Non-Root Runtime**: Run the signaling container as a non-root user with all capabilities dropped.
- **Kubernetes Operations**: Inspect Pods, logs, and resource usage from Canvas or the Sealos AI dialog.
- **Simple Lifecycle**: Update the image or resource profile from the Deployment resource card.

## Deployment Guide

1. Open the [MiroTalk P2P template](https://sealos.io/products/app-store/mirotalk) and click **Deploy Now**.
2. Review the generated deployment name and host, then start the deployment.
3. Wait for deployment to complete, typically in 2-3 minutes.
4. Open the public URL and select **Join Room** to create a room, or use **Customize Room** to set a room name and display name.
5. Share the room URL with participants. Each participant opens the link in a WebRTC-capable browser and grants camera and microphone access.
6. For automation, read `API_KEY_SECRET` from the Deployment environment and call `POST /api/v1/meeting` or `POST /api/v1/join` with that value in the `Authorization` header.

## Room Access and API

The landing page creates rooms on demand and places the room name in the URL. Room names, participant names, and call settings can be supplied through query parameters such as `room`, `name`, `audio`, `video`, `screen`, and `chat`. The `/join/<room>` route opens the same room directly.

The REST API lives under `/api/v1`. The interactive reference is available at `/api/v1/docs/`. API requests use the deployment's `API_KEY_SECRET` as the raw `Authorization` header value. `GET /api/v1/stats` returns active room and peer counts, `POST /api/v1/meeting` creates a meeting URL, and `POST /api/v1/join` creates a join URL. The `/api/v1/meetings` endpoint is disabled by the upstream default.

## Scaling

MiroTalk P2P keeps room membership and signaling state in one process, so this template runs one replica. Increase the CPU or memory limit from the Deployment resource card when a room hosts many participants or uses screen sharing and recording together.

The media plane runs directly between browsers. Capacity planning focuses on signaling CPU, participant bandwidth, and TURN relay capacity. For networks that block direct peer connections, deploy a TURN service and add its URL, username, and credential to the MiroTalk environment.

## Troubleshooting

### Participants join but see no video or hear no audio

Browser permissions and NAT traversal are the common causes. Confirm camera and microphone access, then verify outbound UDP access to the STUN server. Networks with symmetric NAT or strict firewalls need a TURN service; enable `TURN_SERVER_ENABLED=true` and provide the TURN URL and credentials.

### REST API returns 403 Unauthorized

Send the exact `API_KEY_SECRET` value as the `Authorization` header. This API uses the raw secret rather than a Bearer token. Read the value from the Deployment environment when constructing automation.

### An active room disappears after a Pod restart

Rooms and signaling state live in process memory. Create a new room after the Pod starts, then share the new URL with participants. Persistent room history requires an external application or database layer.

### File sharing fails on a large attachment

The Ingress limits request bodies to 32Mi. Compress the file or raise `nginx.ingress.kubernetes.io/proxy-body-size` on the Ingress when larger transfers are intentional.

### Getting Help

- [MiroTalk P2P documentation](https://docs.mirotalk.com/sites/p2p/)
- [MiroTalk P2P GitHub issues](https://github.com/miroslavpejic85/mirotalk/issues)
- [MiroTalk API reference](https://p2p.mirotalk.com/api/v1/docs/)

## License

MiroTalk P2P is licensed under the GNU Affero General Public License v3.0. The source repository includes the full license text and copyright notice.
