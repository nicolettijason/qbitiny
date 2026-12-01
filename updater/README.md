# qbitiny-updater

A small container that keeps qbitiny up to date. Run it next to qBittorrent, with the qbitiny folder mounted. It checks the GitHub releases and replaces the Web UI files when a new version is out. qBittorrent itself is never restarted: reload the page to get the new version.

Image: `ghcr.io/nicolettijason/qbitiny-updater:latest` (amd64 and arm64).

## The path it needs

`QBITINY_PATH` is required: the **exact path, inside the updater container**, of the folder qBittorrent's "Use alternative WebUI" option points to. That is the `qbitiny` folder, the one that contains `public/`.

Both containers mount the **same host folder**, each at its own path:

```
host:        /mnt/tank/apps/qbitiny           (contains public/)
qBittorrent: /qbitiny   → Options → Web UI → alternative Web UI path = /qbitiny
updater:     /qbitiny   → QBITINY_PATH=/qbitiny
```

To avoid writing in the wrong place, the updater refuses to start when:

- `QBITINY_PATH` is missing, relative, or a system folder (`/`, `/etc`, `/usr`…);
- its parent folder does not exist (the volume is probably not mounted);
- the folder is not empty and contains neither `public/` nor a previous update marker (set `FORCE=true` to use it anyway);
- the folder is not writable.

An empty or missing folder is fine: the first run installs qbitiny there.

## Settings

| Variable | Default | |
| --- | --- | --- |
| `QBITINY_PATH` | *(required)* | Web UI folder, see above. |
| `QBITINY_VERSION` | `latest` | `latest`, or a tag to pin a version (`v1.7.0`). |
| `CHECK_INTERVAL` | `21600` | Seconds between checks (6 h). `0` = check once and exit. |
| `PUID` / `PGID` | *(unset)* | Owner given to the installed files, e.g. `568` / `568` for TrueNAS apps. |
| `GITHUB_TOKEN` | *(unset)* | Only if you hit GitHub's anonymous API limit (60 requests/hour). |
| `GITHUB_REPO` | `nicolettijason/qbitiny` | Repository to follow (forks). |

The installed version is written to `.qbitiny-version` in the folder. Each update downloads `qbitiny-<tag>.zip`, checks it, extracts it next to the current files and swaps `public/` with two renames, so qBittorrent never serves a half-copied UI. If anything fails, the previous version stays in place and the updater tries again at the next check.

## Docker Compose

```yaml
services:
  qbittorrent:
    image: lscr.io/linuxserver/qbittorrent:latest
    volumes:
      - /mnt/tank/apps/qbittorrent/config:/config
      - /mnt/tank/apps/qbitiny:/qbitiny
      # …downloads, ports, etc.

  qbitiny-updater:
    image: ghcr.io/nicolettijason/qbitiny-updater:latest
    restart: unless-stopped
    environment:
      QBITINY_PATH: /qbitiny
      PUID: "568"
      PGID: "568"
    volumes:
      - /mnt/tank/apps/qbitiny:/qbitiny
```

Then in qBittorrent: **Options → Web UI → Use alternative WebUI**, path `/qbitiny`.

## TrueNAS SCALE

1. Create a dataset or folder for the UI, e.g. `/mnt/tank/apps/qbitiny`.
2. In the qBittorrent app, add a host path storage: host `/mnt/tank/apps/qbitiny`, mount path `/qbitiny`. Set the alternative Web UI path to `/qbitiny`.
3. **Apps → Discover Apps → Custom App** (or *Install via YAML*) with the updater service of the Compose example above, using the same host path.

The first run installs the latest release, then it checks every 6 hours.

## One-off run

```bash
docker run --rm \
  -v /mnt/tank/apps/qbitiny:/qbitiny \
  -e QBITINY_PATH=/qbitiny -e CHECK_INTERVAL=0 \
  ghcr.io/nicolettijason/qbitiny-updater:latest
```

## Development

The image is built by `.github/workflows/updater-image.yml`: pull requests only build it, pushes to `main` publish `:latest` and `:sha-<commit>`. To test the script without Docker, point it to a fake API with `GITHUB_API_URL` and run it with `CHECK_INTERVAL=0`.
