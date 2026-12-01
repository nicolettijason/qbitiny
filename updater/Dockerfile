# qbitiny-updater: small sidecar that keeps a qbitiny Web UI folder up to
# date with the GitHub releases. See updater/README.md.
FROM alpine:3.22

RUN apk add --no-cache ca-certificates curl jq unzip

COPY qbitiny-updater.sh /usr/local/bin/qbitiny-updater
RUN chmod 755 /usr/local/bin/qbitiny-updater

LABEL org.opencontainers.image.title="qbitiny-updater" \
      org.opencontainers.image.description="Keeps the qbitiny Web UI for qBittorrent up to date" \
      org.opencontainers.image.source="https://github.com/nicolettijason/qbitiny"

ENTRYPOINT ["/usr/local/bin/qbitiny-updater"]
