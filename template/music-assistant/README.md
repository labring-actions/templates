# Deploy and Host Music Assistant on Sealos

Music Assistant is an open-source music library manager that combines streaming providers, local media, radio, podcasts, and network players in one web interface. This Sealos template runs Music Assistant Server `2.10.14` with a persistent 1Gi data volume, public HTTPS access, health probes, and a built-in browser player.

![Music Assistant radio station](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/music-assistant/website-screenshot.webp)

## About Hosting Music Assistant

Music Assistant builds one library from the music services connected to it, then presents that library through a unified queue, search, browse, and player experience. The server manages provider authentication, metadata, artwork, radio stations, playback queues, DSP settings, and player registrations. It runs as a long-lived service because players and automations connect to it continuously.

This template runs one Music Assistant StatefulSet on port `8095` with a separate stream port `8097`. The Service publishes both ports inside the cluster, while the Ingress exposes the web interface over HTTPS. A 1Gi ReadWriteOnce volume mounts at `/data` and keeps the database, authentication records, provider configuration, player registrations, artwork, and cache across Pod replacements.

The visitor-facing experience is available from a normal desktop or mobile browser. The browser player can play radio and music without a separate speaker. Network-player protocols such as AirPlay, Chromecast, DLNA, and Sonos require network reachability and multicast discovery between Music Assistant and the players, so connect the workspace to the same network path as those devices when you plan to use them.

## Common Use Cases

- **Unified music library**: Combine streaming services, internet radio, podcasts, and a local collection in one searchable interface.
- **Whole-home audio control**: Group and control compatible network players from a single queue.
- **Internet radio hub**: Browse stations, save favorites, and stream radio through the browser or connected players.
- **Home automation audio**: Provide a persistent playback server for automations, announcements, and Home Assistant integrations.
- **Personal media workspace**: Keep listening history, provider settings, and player preferences in a private hosted instance.

## Dependencies for Music Assistant Hosting

- A Sealos workspace with 1Gi of persistent storage for the Music Assistant server.
- Network access to `ghcr.io` for the server image and to each external music or radio provider you enable.
- A modern browser with audio playback enabled for the built-in web player.
- Network reachability and multicast discovery between the workspace and local speakers when using AirPlay, Chromecast, DLNA, Sonos, or similar players.
- Source credentials for any subscription music provider that requires an account login.

### Deployment Dependencies

- [Music Assistant website](https://music-assistant.io/) - Product overview, documentation, and support resources
- [Music Assistant installation guide](https://music-assistant.io/installation/) - Container, networking, and first-start requirements
- [First-run authentication guide](https://music-assistant.io/first-run/) - Administrator setup and password recovery limits
- [Player support overview](https://music-assistant.io/player-support/) - Supported speakers and player protocols
- [Networking FAQ](https://music-assistant.io/faq/networking/) - Discovery, multicast, and player connectivity guidance
- [Music Assistant server repository](https://github.com/music-assistant/server) - Source code and development documentation
- [Music Assistant 2.10.14 release](https://github.com/music-assistant/server/releases/tag/2.10.14) - Release notes for the deployed version
- [Music Assistant support](https://github.com/music-assistant/support/issues) - Issue tracker and community support
- [Sealos documentation](https://sealos.io/docs) - Platform concepts, storage, networking, and operations

## Implementation Details

**Architecture Components:**

- **Music Assistant StatefulSet**: One server container runs `ghcr.io/music-assistant/server:2.10.14`, serves the web UI on port `8095`, and handles playback streams on port `8097`.
- **Persistent application volume**: A 1Gi ReadWriteOnce volume named `vn-data` mounts at `/data` and stores the database, authentication data, provider configuration, player state, artwork, and cache.
- **Service**: ClusterIP port `80` forwards HTTP traffic to `8095`; port `8097` publishes the stream server for cluster-network players and clients.
- **Ingress**: The root HTTPS Ingress routes the generated Sealos hostname to the web Service, allows 32 MB request bodies, and uses extended proxy timeouts for media workflows.
- **App entry**: A Sealos dashboard link opens the generated public HTTPS address.
- **Health probes**: Startup, readiness, and liveness probes request `/` on port `8095`, so the Pod becomes ready after the web server responds.
- **Runtime security**: The Pod runs as UID/GID `1000` with `runAsNonRoot`, `fsGroup`, `RuntimeDefault` seccomp, no privilege escalation, and all Linux capabilities dropped.

**Configuration:**

- **Image**: `ghcr.io/music-assistant/server:2.10.14`
- **Web port**: `8095`, named `http`; the public Ingress routes to this port through Service port `80`.
- **Stream port**: `8097`, named `stream`; the Service publishes it for players and clients that can reach the cluster network.
- **Persistent path**: `/data`, backed by a 1Gi ReadWriteOnce volume.
- **Time zone**: `Asia/Shanghai`
- **Log level**: `info`
- **Authentication**: First launch opens the administrator setup dialog. The chosen username and password are stored in the persistent data volume.
- **App URL**: The generated `app_host` and `SEALOS_CLOUD_DOMAIN` form the public HTTPS address used by the Ingress and App entry.
- **Initial content**: Music providers and players are added from Settings after the administrator account is created.
- **Local media**: This template does not mount an external media directory. Add streaming providers and radio services from the UI, or extend the workload with a media volume for local files.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| Music Assistant server | 200m | 2 | 204Mi | 2048Mi | 1Gi |

The final deployment reached `1/1` Ready with zero restarts. First-run administrator setup, provider loading, radio browsing, browser playback, logout and login, and a Pod restart all completed successfully. The administrator account, provider configuration, and Web player registration remained available after the restart, and the radio station resumed playback.

## Why Deploy Music Assistant on Sealos?

- **One-click media server**: Deploy the application, persistent volume, HTTPS route, and App entry from a single template.
- **Persistent library state**: Keep authentication, providers, player registrations, artwork, and settings across restarts.
- **Browser playback built in**: Start listening through the Web player without provisioning a separate speaker.
- **Kubernetes operations**: Inspect logs, health, CPU, memory, and storage from the Sealos Canvas.
- **Adjustable resources**: Start from the validated profile and raise CPU, memory, or storage as providers and libraries grow.
- **Pay-as-you-go capacity**: Match resources to the size of the music library and the number of active players.

## Deployment Guide

1. Open the [Music Assistant template](https://sealos.io/products/app-store/music-assistant) and click **Deploy Now**.
2. Keep the generated application name and hostname, review the CPU, memory, and 1Gi storage values, then start deployment.
3. Wait 2-3 minutes for the StatefulSet, persistent volume, Service, Ingress, and TLS certificate to become ready.
4. Open the generated HTTPS address. On a new installation, the first-run dialog asks you to create the administrator username and password.
5. Sign in and open **Settings > Music Sources** to add a provider, such as ABC Radio Network, Radio Browser, Spotify, or a supported local-library provider.
6. Open **Settings > Player Providers** and confirm **Web (Chrome on Mac)** or another browser player is available.
7. Browse to **Radio**, choose a station, and press the play control.
8. Select the Web player in the bottom player selector when the queue starts.
9. Reload the page and sign out and back in to confirm the administrator account works.
10. Restart the Pod from Sealos Canvas when you need to verify that providers, settings, and player registrations persist.

### Login and Access

The public URL opens the Music Assistant web interface. On first launch, create the administrator username and password in the setup dialog. Keep this password safe: upstream Music Assistant documentation states that the initial administrator password cannot be recovered.

Sign out from the account menu at the bottom of the sidebar. Sign in again with the same administrator credentials. For a disposable test installation, the upstream recovery path is to stop the server, remove `/data/auth.db`, and complete first-run setup again; back up the data volume before using that procedure.

## Using Music Assistant

Add music sources from **Settings > Music Sources**. Each provider has its own login or configuration flow, and provider credentials remain in the persistent data volume. After a provider syncs, use **Discover**, **Artists**, **Albums**, **Tracks**, **Playlists**, and **Radio** to browse the combined library.

Add network players from **Settings > Player Providers**. The built-in Web player appears in the player selector at the bottom right. Choose it before starting playback, then use the queue, volume, and now-playing controls at the bottom of the page.

## Scaling

The template runs one StatefulSet replica because the SQLite-backed data volume and player registrations share one ReadWriteOnce volume. Keep the single-replica model for browser playback, radio, and a private music library.

Raise the memory limit when the Pod approaches `2048Mi` during provider syncs, artwork processing, or audio analysis. Raise the CPU limit when library scans or concurrent streams produce sustained throttling. Expand the 1Gi volume from the Sealos resource card when the database, artwork cache, or provider media outgrows the current capacity.

Running multiple Music Assistant server replicas requires shared application state and a coordinated player discovery model. The current template keeps the tested single-replica profile and scales vertically instead.

## Troubleshooting

### A radio station does not play

Open the station page and check the selected player in the bottom-right control. Choose the Web player when no external speaker is available. Review the Music Assistant logs for provider authentication, stream connection, or upstream HTTP errors. Some stations and subscription providers also require outbound network access from the cluster.

### The Web player stays silent

Press the station or track play button, select **Web**, and confirm the browser tab is not muted. Test another station to separate a provider issue from a browser audio issue. The Ingress publishes the web interface on port `8095`; the stream port `8097` remains available through the cluster Service for clients with network access.

### Local AirPlay, Chromecast, or DLNA players are missing

Music Assistant discovers players with multicast and direct network access. Connect the Sealos workspace to the same network path as the speakers, then restart the server and rescan for players. AirPlay timing uses NTP when the non-root container cannot bind the privileged PTP ports. Browser playback remains available when speaker discovery is not possible.

### The Pod runs out of memory

Provider syncs, artwork processing, and audio analysis can push memory toward the `2048Mi` limit. Raise the memory limit from the Sealos resource card. Smart Fades and other audio-analysis features benefit from a larger memory profile.

### The administrator password is lost

Upstream Music Assistant documentation states that the initial password cannot be recovered. Back up the `/data` volume, stop the server, remove `/data/auth.db`, and complete first-run setup again. This resets authentication data; preserve the volume when the existing library and provider configuration should remain available.

### Getting Help

- [Music Assistant installation guide](https://music-assistant.io/installation/)
- [Music Assistant first-run guide](https://music-assistant.io/first-run/)
- [Music Assistant networking FAQ](https://music-assistant.io/faq/networking/)
- [Music Assistant support issues](https://github.com/music-assistant/support/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

Music Assistant Server is licensed under the [Apache License 2.0](https://github.com/music-assistant/server/blob/dev/LICENSE). This Sealos template is an independent deployment definition distributed under the templates repository license.
