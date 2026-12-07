#!/usr/bin/env bash
# Runs one library service as a rootless podman container in the FOREGROUND, so PM2 supervises it:
#   pm2 start|stop|restart|logs library-backend   ==  container library-backend
# Same host paths, port (host network), .env and user as a bare `node app.js`: only isolation changes.
set -euo pipefail
SVC=${1:?service name}
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
MEM=768m; PIDS=512; EXTRA=(); ROLE_ENV=()
case "$SVC" in
  library-backend)
    IMAGE=localhost/library-node:1; WORKDIR=$REPO/backend; CMD=(node app.js)
    # FORCE_HTTP: plain HTTP behind the Cloudflare tunnel. FRONTEND_DIST: the API also serves the built site.
    ROLE_ENV=(-e TZ=Asia/Kolkata -e FORCE_HTTP=true -e FRONTEND_DIST="$REPO/frontend/dist"
              -e UV_BINARY=/usr/local/bin/uv -e NODE_OPTIONS=--max-old-space-size=512) ;;
  *) echo "unknown service: $SVC" >&2; exit 2 ;;
esac
[ -e /etc/timezone ] && EXTRA+=(-v /etc/timezone:/etc/timezone:ro)

# Memory/pid limits need cgroup controllers delegated to the user; without them podman would skip --memory.
LIMITS=()
CG="/sys/fs/cgroup/user.slice/user-$(id -u).slice/user@$(id -u).service/cgroup.controllers"
if [ -r "$CG" ] && grep -qw memory "$CG"; then LIMITS=(--memory "$MEM" --memory-swap "$MEM" --pids-limit "$PIDS")
else echo "[run.sh] cgroup memory controller not delegated; starting $SVC without memory limit" >&2; fi

# Whole checkout at its own path, read-write: the app writes generated reports and PDFs next to the code.
exec podman run --rm --replace --name "$SVC" \
  --network host --userns keep-id --user "$(id -u):$(id -g)" \
  --read-only --tmpfs /tmp:rw,nosuid,nodev,size=256m \
  --cap-drop all --security-opt no-new-privileges \
  --ulimit nofile=65536:65536 --log-driver k8s-file --log-opt max-size=5mb \
  -v /etc/localtime:/etc/localtime:ro \
  -v "$REPO:$REPO:rw" "${EXTRA[@]}" "${ROLE_ENV[@]}" "${LIMITS[@]}" \
  -w "$WORKDIR" "$IMAGE" "${CMD[@]}"
