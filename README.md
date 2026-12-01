# qbitiny

A lightweight alternative Web UI for qBittorrent, made to feel as good on a phone as on a desktop.

qbitiny replaces qBittorrent's built-in web interface with a fast, focused one. It is a folder of static files: point qBittorrent's "alternative Web UI" setting at it and you are done. No server, no database, nothing else to run.

> qbitiny started as a fork of [qbitwebber](https://github.com/ksuaning-au/qbitwebber) by [ksuaning-au](https://github.com/ksuaning-au).

![Torrent list in dark mode, with two torrents selected and the right-click menu open](docs/screenshots/desktop-dark.png)

![Torrent details in light mode: live speeds and ETA, totals, and the torrent's details](docs/screenshots/desktop-light-detail.png)

![Three phone screens: the torrent list, a torrent's details and the "More" menu](docs/screenshots/mobile.png)

## Features

**Torrent list**
- Live speeds in the header, with a one-minute graph of the global download and upload.
- Search, sort, and filter by state, category or tracker; save your sort and filters as the default.
- Choose, hide and reorder the columns.
- Select like in a file manager (click, Ctrl/Cmd+click, Shift+click), right-click for actions, and use keyboard shortcuts (press `?` to see them).
- Progress bars coloured by state: downloading, seeding, completed, paused, stalled, error.
- Every deletion asks first, and says how much data the files take.

**Torrent details**
- Live download and upload speeds, ETA, totals and ratio.
- Files with per-file priorities, trackers, and peers with their country flags.
- Copy the hash or the magnet link in one click.

**Adding torrents**
- Magnet links, torrent URLs, info hashes and `.torrent` files, several at once.
- Paste a magnet link or drop `.torrent` files anywhere in the app.
- Pick a category, a save path, and whether to start right away.

**Everything else**
- RSS feeds, search plugins and logs.
- Settings for downloads, queueing, speed limits, connection and Web UI authentication, with a warning before you leave unsaved changes.
- Light, dark or system theme.
- English and French. Sizes follow the language: KB, MB in English, Ko, Mo in French.
- A mobile layout with a bottom tab bar. Tabs and torrents have their own URL, so the Back button works as expected.
- Keyboard and screen reader friendly.

## Installation

qbitiny is built for qBittorrent 5.

1. Download `qbitiny-vX.Y.Z.zip` from the [latest release](https://github.com/nicolettijason/qbitiny/releases/latest) and extract it.
2. In qBittorrent, open **Options → Web UI**, enable **Use alternative WebUI**, and set its path to the extracted `qbitiny` folder (the one that contains `public/`).
3. Reload the Web UI page.

To build it yourself instead, clone this repository, run `npm install && npm run build`, and point the alternative Web UI path to the generated `release/qbitiny` folder.

The version you run is shown at the bottom of the sidebar, with a small button to check for a new release.

### Automatic updates (Docker)

Run [`qbitiny-updater`](updater/README.md) next to qBittorrent. It installs qbitiny in the folder you give it (`QBITINY_PATH`, required) and replaces it when a new release is published.

```bash
docker run -d --name qbitiny-updater --restart unless-stopped \
  -v /path/on/host/qbitiny:/qbitiny -e QBITINY_PATH=/qbitiny \
  ghcr.io/nicolettijason/qbitiny-updater:latest
```

See [`updater/README.md`](updater/README.md) for Docker Compose and TrueNAS SCALE.

## Development

qbitiny is built with React, TypeScript, Vite, Tailwind CSS and shadcn/ui.

```bash
npm install
npm run dev
```

The dev server proxies API requests under `/api` to a qBittorrent instance. Set its address in `vite.config.ts`, under `server.proxy['/api'].target`, with protocol and port, for example `http://localhost:8080` or `http://192.168.1.100:8080`.

### Demo mode

To run the app with sample data and no qBittorrent at all (that is how the screenshots above were taken):

```bash
npm run demo        # dev server
npm run demo:build  # static build
```

### Production build

```bash
npm run build       # output in release/qbitiny
```

## Disclaimer

qbitiny covers what most people use every day, not every option of the official interface. Long-term maintenance is not guaranteed.

To be used only for downloading Linux distributions and nothing else. 😉

## Contributing

Issues and pull requests are welcome.
