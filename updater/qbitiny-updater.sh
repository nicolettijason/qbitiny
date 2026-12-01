#!/bin/sh
# qbitiny-updater: keeps a qbitiny Web UI folder in sync with the GitHub
# releases. Run it next to qBittorrent with the Web UI folder mounted, and
# tell it the exact path of that folder with QBITINY_PATH.
set -u

REPO="${GITHUB_REPO:-nicolettijason/qbitiny}"
VERSION="${QBITINY_VERSION:-latest}"
INTERVAL="${CHECK_INTERVAL:-21600}"
API="${GITHUB_API_URL:-https://api.github.com}"
TARGET="${QBITINY_PATH:-}"
FORCE="${FORCE:-false}"
MARKER=".qbitiny-version"

log() { printf '%s [qbitiny-updater] %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$*"; }
die() { log "ERROR: $*"; exit 1; }

# --- Configuration checks: refuse to start rather than write in the wrong place.

check_config() {
	if [ -z "$TARGET" ]; then
		die "QBITINY_PATH is required. Set it to the exact path, inside this container,
  of the folder qBittorrent's \"Use alternative WebUI\" option points to
  (the \"qbitiny\" folder, which contains public/). Example:
    -v /mnt/tank/apps/qbittorrent/qbitiny:/qbitiny -e QBITINY_PATH=/qbitiny"
	fi
	case "$TARGET" in
		/*) ;;
		*) die "QBITINY_PATH must be an absolute path, got \"$TARGET\"." ;;
	esac
	# Drop trailing slashes ("/qbitiny/" -> "/qbitiny").
	while [ "${TARGET%/}" != "$TARGET" ] && [ "$TARGET" != "/" ]; do
		TARGET="${TARGET%/}"
	done
	case "$TARGET" in
		/ | /bin | /boot | /dev | /etc | /home | /lib | /lib64 | /proc | /root | /run | /sbin | /sys | /tmp | /usr | /var | /usr/* | /etc/* | /proc/* | /sys/* | /dev/*)
			die "QBITINY_PATH=\"$TARGET\" is a system folder. Mount your Web UI folder (e.g. at /qbitiny) and point QBITINY_PATH to it." ;;
	esac
	case "$INTERVAL" in
		'' | *[!0-9]*) die "CHECK_INTERVAL must be a number of seconds (0 = check once and exit), got \"$INTERVAL\"." ;;
	esac

	parent=$(dirname "$TARGET")
	[ -d "$parent" ] || die "\"$parent\" does not exist in the container: is the volume mounted?"

	# A non-empty folder without public/ nor our marker is probably not the
	# Web UI folder: never replace its content by mistake.
	if [ -d "$TARGET" ] && [ -n "$(ls -A "$TARGET" 2>/dev/null)" ] &&
		[ ! -d "$TARGET/public" ] && [ ! -f "$TARGET/$MARKER" ] && [ "$FORCE" != "true" ]; then
		die "\"$TARGET\" is not empty and does not look like a qbitiny folder (no public/ inside).
  Point QBITINY_PATH to the folder qBittorrent uses as alternative Web UI,
  or set FORCE=true to use this folder anyway."
	fi

	mkdir -p "$TARGET" || die "cannot create \"$TARGET\"."
	if ! touch "$TARGET/.write-test" 2>/dev/null; then
		die "\"$TARGET\" is not writable by this container (check the volume permissions or PUID/PGID)."
	fi
	rm -f "$TARGET/.write-test"
	# Leftovers of an interrupted update.
	rm -rf "$TARGET"/.update.*
}

# --- One check: returns non-zero on errors (the loop retries later).

api_get() {
	if [ -n "${GITHUB_TOKEN:-}" ]; then
		curl -fsSL -H "Accept: application/vnd.github+json" -H "Authorization: Bearer $GITHUB_TOKEN" "$1"
	else
		curl -fsSL -H "Accept: application/vnd.github+json" "$1"
	fi
}

check_once() {
	if [ "$VERSION" = "latest" ]; then
		url="$API/repos/$REPO/releases/latest"
	else
		url="$API/repos/$REPO/releases/tags/$VERSION"
	fi
	if ! release=$(api_get "$url"); then
		log "could not read $url"
		return 1
	fi
	tag=$(printf '%s' "$release" | jq -r '.tag_name // empty')
	[ -n "$tag" ] || { log "no release found at $url"; return 1; }
	asset=$(printf '%s' "$release" | jq -r --arg name "qbitiny-$tag.zip" \
		'.assets[] | select(.name == $name) | .browser_download_url' | head -n 1)
	[ -n "$asset" ] || { log "release $tag has no qbitiny-$tag.zip (still building?)"; return 1; }

	installed=$(cat "$TARGET/$MARKER" 2>/dev/null || true)
	if [ "$installed" = "$tag" ]; then
		log "qbitiny $tag is up to date in $TARGET"
		return 0
	fi
	log "installing qbitiny $tag in $TARGET (installed: ${installed:-none})"
	install_release "$tag" "$asset"
}

install_release() {
	tag="$1"
	asset="$2"
	# Work inside the target: same filesystem, so the swap is a rename.
	work=$(mktemp -d "$TARGET/.update.XXXXXX") || { log "cannot create a temp folder in $TARGET"; return 1; }

	if ! curl -fsSL -o "$work/release.zip" "$asset"; then
		log "download failed: $asset"
		rm -rf "$work"
		return 1
	fi
	if ! unzip -tq "$work/release.zip" >/dev/null 2>&1 || ! unzip -q "$work/release.zip" -d "$work/new"; then
		log "the archive of $tag is not a valid zip"
		rm -rf "$work"
		return 1
	fi
	src="$work/new/qbitiny"
	if [ ! -f "$src/public/index.html" ]; then
		log "the archive of $tag has no qbitiny/public/index.html"
		rm -rf "$work"
		return 1
	fi
	if [ -n "${PUID:-}" ] && [ -n "${PGID:-}" ]; then
		chown -R "$PUID:$PGID" "$src"
	fi

	# Swap each top-level entry (public/…): old one aside, new one in place.
	# A failed move puts the old entry back, so the UI is never left half done.
	for entry in "$src"/* "$src"/.[!.]*; do
		[ -e "$entry" ] || continue
		name=$(basename "$entry")
		if [ -e "$TARGET/$name" ] && ! mv "$TARGET/$name" "$work/old-$name"; then
			log "cannot move the current $name aside"
			rm -rf "$work"
			return 1
		fi
		if ! mv "$entry" "$TARGET/$name"; then
			[ -e "$work/old-$name" ] && mv "$work/old-$name" "$TARGET/$name"
			log "cannot install $name; the previous version was kept"
			rm -rf "$work"
			return 1
		fi
	done

	printf '%s\n' "$tag" >"$TARGET/$MARKER"
	if [ -n "${PUID:-}" ] && [ -n "${PGID:-}" ]; then
		chown "$PUID:$PGID" "$TARGET/$MARKER"
	fi
	rm -rf "$work"
	log "qbitiny $tag installed. Reload the Web UI in your browser to use it."
}

# --- Main loop

trap 'log "stopping"; exit 0' INT TERM

check_config
log "watching ${REPO} (${VERSION}) for ${TARGET}, every ${INTERVAL}s"
while :; do
	check_once
	status=$?
	if [ "$INTERVAL" -eq 0 ]; then
		exit "$status"
	fi
	# Background sleep + wait so that a stop signal is handled at once.
	sleep "$INTERVAL" &
	wait $!
done
