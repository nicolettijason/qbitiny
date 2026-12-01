# qbitiny

A simple and lightweight frontend for the qBittorrent Web UI.

> This project is a fork of [qbitwebber](https://github.com/ksuaning-au/qbitwebber) by [ksuaning-au](https://github.com/ksuaning-au).

Built with React, Vite and TypeScript.

## Features

- Torrent management
- RSS feeds
- Search
- Settings (simplified version compared to the official interface)
- Ability to add/remove and reorder columns
- Responsive design, mobile-friendly
- Light & dark mode

<img width="1892" height="548" alt="Torrent web view" src="https://github.com/user-attachments/assets/9ebd740c-ecf4-461b-8663-4a329401ea33" />
<img width="470" height="775" alt="Torrent mobile view" src="https://github.com/user-attachments/assets/365d95b7-b13c-4ffc-ae55-1c4ac95db502" />
<img width="880" height="842" alt="detail dialog view" src="https://github.com/user-attachments/assets/428112b5-c428-4381-95b3-1785d62f01f7" />

## Installation

Download the `qbitiny-vX.Y.Z.zip` archive from the [latest release](https://github.com/nicolettijason/qbitiny/releases/latest) and extract it, then in qBittorrent (Options → Web UI) enable "Use alternative Web UI" and set its path to the extracted `qbitiny` folder.

Alternatively, clone this repository, run `npm install && npm run build`, and point the alternative Web UI path to the generated `release/qbitiny` folder.

### Automatic updates (Docker)

Run [`qbitiny-updater`](updater/README.md) next to qBittorrent: it installs qbitiny in the folder you give it (`QBITINY_PATH`, required) and replaces it when a new release is published.

```bash
docker run -d --name qbitiny-updater --restart unless-stopped \
  -v /path/on/host/qbitiny:/qbitiny -e QBITINY_PATH=/qbitiny \
  ghcr.io/nicolettijason/qbitiny-updater:latest
```

## Development

In development, the Vite server proxies API requests under `/api` to the qBittorrent backend.

By default, the proxy target is set in `vite.config.ts`, under `server.proxy['/api'].target`.

Change this value to the full URL (including protocol and port) of your qBittorrent backend. Examples:

- Default local qBittorrent: `http://localhost:8080`
- Remote machine on the local network: `http://192.168.1.100:8080`

To start development mode:

```bash
npm install
npm run dev
```

## Demo mode

To run the app without a backend, for demonstration purposes:

```bash
npm run demo
npm run demo:build
```

## Production build

```bash
npm run build
```

## Disclaimer

This project is intentionally minimalistic, so some features may be missing.

Long-term maintenance is not guaranteed.

To be used only for downloading Linux distributions and nothing else. 😉

## Contributing

Issues and pull requests are welcome.
