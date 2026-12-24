# Deploy and Host GeoLibre on Sealos

GeoLibre is a browser-based, cloud-native GIS workspace for visualizing, exploring, analyzing, converting, and exporting geospatial data. This Sealos template runs the official GeoLibre container with nginx, the bundled Python conversion sidecar, HTTP Basic Auth, a 1Gi conversion workspace, a public HTTPS endpoint, and a measured resource profile.

![GeoLibre official website](https://raw.githubusercontent.com/labring-actions/templates/kb-0.9/template/geolibre/website-screenshot.webp)

## About Hosting GeoLibre

GeoLibre combines a React and TypeScript browser interface with MapLibre GL JS, deck.gl, DuckDB-WASM Spatial, Turf.js, planetary basemaps, 3D renderers, layer editing, attribute tables, spatial SQL, and cloud-native data readers. The web interface opens from any modern browser, so users can work with GeoJSON, GeoParquet, FlatGeobuf, PMTiles, COG, Zarr, STAC, ArcGIS, and WMS or XYZ services.

This template creates one GeoLibre StatefulSet, one ClusterIP Service, one 1Gi ReadWriteOnce volume at `/data`, one root HTTPS Ingress, and a Sealos App entry. The same container runs nginx on port `80` and an internal Python sidecar on `127.0.0.1:8765`; nginx exposes the sidecar through the same-origin `/sidecar` route. The 1Gi volume is the server-side conversion workspace and output location.

The deployment uses local project storage. Project files and browser-side edits stay in the user's browser profile, while `/data` holds files used by server-side conversion jobs. Project sharing, real-time collaboration, and GeoLens are disabled, giving each installation a self-contained browser GIS with one shared access credential.

## Common Use Cases

- **Web GIS workspace**: inspect vector, raster, tabular, point-cloud, and cloud-native spatial datasets from a browser.
- **Field and workshop access**: publish a consistent GIS workspace to laptops, tablets, classroom displays, and field devices.
- **Data conversion**: turn CSV, GeoJSON, Shapefile, GeoPackage, FlatGeobuf, PMTiles, and raster inputs into web-ready outputs.
- **Spatial analysis**: use layer tools, spatial SQL, terrain analysis, model building, and the GeoPandas or Whitebox sidecar engines.
- **Private data review**: place a shared Basic Auth gate in front of the app and keep server-side conversion files inside the namespace.
- **Project authoring**: build maps, style layers, review attributes, and export local project files for reuse or version control.

## Dependencies for GeoLibre Hosting

The template supplies the GeoLibre StatefulSet, nginx, the bundled Python conversion sidecar, Basic Auth configuration, the `/data` conversion workspace, Service, HTTPS Ingress, App entry, health probes, and the tested CPU and memory profile. A Sealos namespace needs capacity for one Pod, up to `2` CPU, `512Mi` memory, and `1Gi` persistent storage.

GeoLibre loads public basemaps and may request external geospatial services from the browser. Core map display, local file import, browser-side analysis, and the bundled conversion routes work without a database or an application account. Providers such as ArcGIS, Google Earth Engine, commercial STAC catalogs, or authenticated raster services require their own upstream credentials and network access.

### Deployment Dependencies

- [GeoLibre official website](https://geolibre.app/) - Product overview, live gallery, demos, user guide, and tutorials
- [GeoLibre getting-started guide](https://geolibre.app/getting-started/) - Browser, desktop, Docker, sidecar, authentication, and development instructions
- [GeoLibre self-hosting guide](https://geolibre.app/self-hosting/) - Private data deployment, container policy, authentication, and reverse-proxy guidance
- [GeoLibre GitHub repository](https://github.com/opengeos/GeoLibre) - Source code, documentation, releases, and issue tracker
- [Official Dockerfile](https://github.com/opengeos/GeoLibre/blob/main/Dockerfile) - Multi-stage web build, nginx, Python sidecar, runtime user, and health check
- [Official Docker Compose topology](https://github.com/opengeos/GeoLibre/blob/main/docker-compose.yml) - Web, API, collaboration, and PostgreSQL reference services
- [Published GeoLibre container](https://github.com/opengeos/GeoLibre/pkgs/container/geolibre) - Official GHCR image packages
- [GeoLibre user guide](https://geolibre.app/user-guide/interface/) - Interface, map controls, layer management, data import, and workflows
- [GeoLibre supported formats](https://geolibre.app/tutorials/supported-formats-en/) - Vector, raster, tabular, and cloud-native format reference
- [GeoLibre GitHub issues](https://github.com/opengeos/GeoLibre/issues) - Upstream support and known issues
- [Sealos documentation](https://sealos.io/docs) - Platform, networking, storage, and operations guides

## Implementation Details

**Architecture Components:**

- **GeoLibre StatefulSet**: one replica with one application container and one ReadWriteOnce volume mounted at `/data`.
- **Application container**: runs the GeoLibre web build behind nginx on port `80` and starts the bundled Python sidecar on `127.0.0.1:8765`.
- **nginx front end**: serves the static SPA, applies HTTP Basic Auth to the app and `/sidecar`, keeps `/healthz` unauthenticated for probes, and proxies same-origin conversion requests.
- **Python conversion sidecar**: reports conversion capabilities and executes file-based GeoParquet, FlatGeobuf, Shapefile, GeoPackage, PMTiles, COG, vector, raster, point-cloud, Whitebox, and SQL jobs inside `/data`.
- **GeoLibre browser runtime**: renders the map with MapLibre GL JS, runs browser-side DuckDB-WASM and WASM geometry operations, stores local projects in the browser profile, and reads supported remote data sources.
- **`vn-data` volume**: one 1Gi ReadWriteOnce claim on `openebs-lvmpv`; supplies writable conversion input and output paths under `/data`.
- **ClusterIP Service**: maps public Service port `80` to the named `http` container port.
- **Root Ingress**: publishes `https://<app_host>.<Sealos domain>` with TLS, a `32m` request-body limit, 64k proxy buffers, 300-second read and send timeouts, and 30-day static-asset caching.
- **Sealos App entry**: an `app.sealos.io/v1` link resource opens the generated HTTPS URL from Launchpad and Desktop.
- **Runtime security**: the Pod uses `RuntimeDefault` seccomp and `fsGroup: 1000`; the image runs as the unprivileged `geolibre` user with UID and GID `1000`.

**Configuration:**

- **Image**: `ghcr.io/opengeos/geolibre@sha256:cc7982c588fc9c278a15ebcb0f032f11129b1e9a9c5db1532c3781ad54e66913`
- **Ports**: container `80/tcp` is public; the Python sidecar listens on `127.0.0.1:8765` and is reachable through `/sidecar`.
- **Authentication inputs**: `auth_username` defaults to `admin`; `auth_password` is required. Both feed nginx HTTP Basic Auth and apply to the application and sidecar routes.
- **Credential constraints**: the username cannot contain a colon, newline, or leading hash character; the password cannot contain a newline or carriage return.
- **Public URL**: the Ingress and App entry use `https://<app_host>.<Sealos domain>` and the Sealos-managed TLS certificate.
- **Project storage**: `GEOLIBRE_PROJECT_STORAGE=local` keeps project files in browser storage; users should export project files from the app for backups and sharing.
- **Sharing and collaboration**: `GEOLIBRE_SHARE_URL=off` removes the hosted project-share entry, an empty `GEOLIBRE_COLLAB_URL` disables real-time collaboration, and `GEOLIBRE_GEOLENS_URL=off` disables GeoLens.
- **Conversion workspace**: `GEOLIBRE_CONVERSION_ROOTS=/data` confines sidecar reads and writes to the persistent volume.
- **Persistence**: `/data` uses one 1Gi ReadWriteOnce claim; `/var/lib/geolibre/.cache` stays in the container filesystem and is rebuilt after Pod replacement.
- **Health checks**: startup, readiness, and liveness probes call unauthenticated `GET /healthz` on the `http` port; the startup window is 150 seconds.
- **Timezone**: `TZ=Asia/Shanghai`.
- **Ingress limits**: request bodies are limited to `32m`; the edge uses 64k header and proxy buffers and 300-second upstream timeouts.

**Resource Allocation:**

| Component | CPU Request | CPU Limit | Memory Request | Memory Limit | Storage |
| --- | ---: | ---: | ---: | ---: | ---: |
| GeoLibre application container | 200m | 2 | 51Mi | 512Mi | 1Gi at `/data` |
| `vn-data` PVC | - | - | - | - | 1Gi |

Live Sealos validation required Basic Auth: the root URL returned HTTP 401 without credentials and HTTP 200 with the configured username and password, while `/healthz` returned `ok`. The browser loaded the OpenFreeMap basemap, imported and rendered a GeoJSON layer, opened its attributes, and read the deployment diagnostics with zero errors. A 20,000-row CSV produced 20,000 Hilbert-sorted GeoParquet features in about two seconds. CPU usage peaked near `62%` of the `2` CPU limit and CFS throttling remained at `5.2%`; memory settled near `70Mi`. The Pod stayed Ready with zero restarts through a final 60-second sample. A 250,000-row stress conversion OOM-killed the container at `128Mi`, so the template keeps `512Mi` for conversion headroom.

## Why Deploy GeoLibre on Sealos?

- **One-click web GIS**: create the GeoLibre interface, conversion sidecar, Basic Auth gate, persistent workspace, HTTPS route, and App entry from one template.
- **Private access control**: protect the UI and conversion API with a shared credential before traffic reaches the application.
- **Persistent conversion workspace**: keep sidecar inputs and generated outputs on a managed volume across Pod replacement.
- **Public HTTPS access**: open the workspace from a desktop, tablet, or field device through the Sealos certificate and domain.
- **Measured resources**: start with a profile tested through authentication, map rendering, GeoJSON import, attribute review, and CSV conversion.
- **Kubernetes operations**: inspect the Pod, logs, events, Service, Ingress, PVC, and resource cards from Canvas or the Sealos AI dialog.
- **Pay-as-you-go capacity**: adjust CPU and memory from the resource card and expand `/data` as conversion outputs grow.
- **Namespace isolation**: keep conversion files, Basic Auth configuration, and runtime state inside a dedicated namespace.

## Deployment Guide

1. Open the [GeoLibre template](https://sealos.io/products/app-store/geolibre) and click **Deploy Now**.
2. Keep the generated application name and public host.
3. Set the Basic Auth username and a strong password. Submit the deployment and expect the usual 2-3 minute startup.
4. Open Canvas after deployment and wait for the GeoLibre Pod to report `1/1 Running` and the `vn-data` PVC to report `Bound`.
5. Open `https://<app-host>`. The browser shows the Basic Auth prompt before loading GeoLibre.
6. Enter the username and password supplied during deployment.
7. Confirm `https://<app-host>/healthz` returns `ok`; this route intentionally works without Basic Auth.
8. Open **Diagnostics** in the app and confirm the deployment reports `0` errors.

## Access and First Login

The entry is `https://<app-host>`. GeoLibre uses one shared HTTP Basic Auth credential for the whole installation. The username comes from `auth_username` and defaults to `admin`; the password comes from `auth_password`. GeoLibre has no separate application login, user database, administrator account, or in-app password recovery page.

First login:

1. Open the public URL and wait for the browser's Basic Auth dialog.
2. Enter the exact username and password submitted in the Sealos deployment form.
3. After the app loads, open the layer panel and add a basemap or vector layer.
4. Import a GeoJSON file and open its attribute table to confirm read access and browser rendering.
5. Open **Diagnostics** and confirm the basemap, deployment policy, and sidecar checks report no errors.
6. Export a project file from the app to keep a backup of locally stored work.

To rotate the password, update `GEOLIBRE_AUTH_USER` and `GEOLIBRE_AUTH_PASSWORD` in the StatefulSet environment, then restart the Pod. Existing browsers will ask for the new credential on the next request.

## Using GeoLibre

- **Map workspace**: switch basemaps, pan, zoom, rotate, change projections, and combine multiple layers.
- **Add data**: import local vector or raster files, or add remote XYZ, WMS, GeoJSON, FlatGeobuf, PMTiles, COG, Zarr, STAC, and ArcGIS services.
- **Layer controls**: reorder layers, change styles, inspect metadata, zoom to extents, and manage visibility.
- **Attribute table**: inspect feature properties, filter rows, and review selected geometry.
- **Processing tools**: run browser-side vector operations, terrain analysis, spatial SQL, Whitebox workflows, and model-based tools.
- **Conversion tools**: send file-based conversion jobs to `/sidecar`; outputs are written under `/data`.
- **Projects**: save and open local project files through the browser interface; export project JSON for durable backup.
- **Embedding and sharing**: use local exports and embeds; the hosted Share and collaboration services are disabled in this template.

The `/data` volume is a server-side file workspace. Browser upload and download dialogs handle local files, while the sidecar requires absolute paths inside `/data`. Operators who need to pre-stage large datasets or retrieve generated outputs can copy files through `kubectl cp`:

```bash
kubectl cp ./dataset.parquet <namespace>/<app-name>-0:/data/dataset.parquet
kubectl cp <namespace>/<app-name>-0:/data/result.geoparquet ./result.geoparquet
```

## Scaling

The template runs one GeoLibre replica. The application uses one ReadWriteOnce volume at `/data`, stores projects in each browser profile, and runs conversion jobs inside a single sidecar process. Horizontal scaling requires shared project storage, a shared conversion workspace, external job coordination, and a load-balanced session model; that topology is outside this tested template.

Vertical scaling is available from the StatefulSet resource card. The validated profile uses a `200m` CPU request, a `2` CPU limit, a `51Mi` memory request, and a `512Mi` memory limit. Raise memory before large CSV, vector, raster, point-cloud, or PMTiles conversions; the `128Mi` candidate was OOM-killed by a 250,000-row CSV conversion. Raise CPU before many simultaneous users or large browser-side operations, and verify the startup probe window after changing resources.

The `/data` volume starts at 1Gi. Expand it from the PVC storage control as conversion inputs and outputs grow. Keep separate copies of important project files and conversion outputs outside the namespace, especially before upgrades or namespace migration.

## Troubleshooting

### The browser shows HTTP 401 for every request

The app and `/sidecar` use HTTP Basic Auth. Confirm the browser prompt uses the exact `auth_username` and `auth_password` values from the deployment. Check the container environment and logs:

```bash
kubectl get statefulset -n <namespace> <app-name> -o yaml | grep -A2 GEOLIBRE_AUTH
kubectl logs -n <namespace> <app-name>-0 --tail=100
```

The log should contain `HTTP Basic Auth enabled for user '<name>'`. `/healthz` stays public and can be used to separate an authentication failure from an application failure.

### Basemap tiles or remote layers stay blank

GeoLibre loads basemap and remote data requests from the browser. Confirm the user's network can reach the selected provider, the provider allows HTTPS or CORS from the public host, and browser extensions or corporate proxies preserve cross-origin requests. Open **Diagnostics** and check the browser network panel. A proxy that injects the GeoLibre Basic Auth header into every cross-origin image or tile request can break third-party basemaps; scope the credential to the GeoLibre origin or use the native browser auth prompt.

### A conversion job fails with a path or permission error

Sidecar paths must be absolute paths inside `/data`. Confirm the input exists, the output directory is writable, and files use UID or GID `1000`. The claim is mounted with `fsGroup: 1000` and `fsGroupChangePolicy: OnRootMismatch`:

```bash
kubectl exec -n <namespace> <app-name>-0 -- sh -c 'id; ls -lah /data'
kubectl logs -n <namespace> <app-name>-0 --tail=200
```

Copy or create files under `/data` and keep conversion roots at `/data` unless the StatefulSet also grants the same mounted paths through `GEOLIBRE_CONVERSION_ROOTS`.

### A large conversion is OOM-killed

Raise the GeoLibre memory limit to `1024Mi` or higher and restart the StatefulSet. The final `512Mi` profile completed a 20,000-row CSV conversion, while `128Mi` was killed by a 250,000-row stress test. Check the termination reason with:

```bash
kubectl get pod -n <namespace> <app-name>-0 -o jsonpath='{.status.containerStatuses[0].lastState}'
```

Use a smaller row group, split the input, or select a lower-memory conversion path when the dataset is much larger than the browser use case requires.

### Uploads return HTTP 413

The Sealos Ingress accepts request bodies up to `32m`. Raise `nginx.ingress.kubernetes.io/proxy-body-size` on the Ingress for larger browser uploads and keep application memory in step with the larger files. For very large datasets, copy files directly into `/data` and reference the absolute path from the conversion form.

### The page returns HTTP 502 or stays in startup

Check the Pod, PVC, events, and recent logs:

```bash
kubectl get pod,pvc -n <namespace> | grep <app-name>
kubectl describe pod -n <namespace> <app-name>-0
kubectl logs -n <namespace> <app-name>-0 --tail=200
```

Wait for the image pull, nginx start, and sidecar startup. The startup probe allows 150 seconds. A pending PVC, image pull failure, or evicted Pod requires resolving the underlying storage or scheduling event before restarting.

### Project files disappear after switching browsers

The template uses local project storage, so projects belong to the browser profile and device. Use **Export** in GeoLibre to keep project JSON or other supported exports. Clear browser site data only after exporting important projects.

### Getting Help

- [GeoLibre self-hosting guide](https://geolibre.app/self-hosting/)
- [GeoLibre getting-started guide](https://geolibre.app/getting-started/)
- [GeoLibre user guide](https://geolibre.app/user-guide/interface/)
- [GeoLibre supported formats](https://geolibre.app/tutorials/supported-formats-en/)
- [GeoLibre GitHub issues](https://github.com/opengeos/GeoLibre/issues)
- [Sealos documentation](https://sealos.io/docs)

## License

GeoLibre is licensed under the [MIT License](https://github.com/opengeos/GeoLibre/blob/main/LICENSE). Review the upstream license and third-party notices before modifying, distributing, or operating the application.
