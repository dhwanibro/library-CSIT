#!/usr/bin/env bash
# Build the runtime image (rootless podman, as the app user):  bash ops/containers/build-images.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
NODE_VERSION=$(node -p 'process.versions.node')          # same Node as the host
CTX=$(mktemp -d); trap 'rm -rf "$CTX"' EXIT
curl -fsSL -o "$CTX/node.tar.xz"    "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-x64.tar.xz"
curl -fsSL -o "$CTX/SHASUMS256.txt" "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
cp "$HERE/Containerfile.node" "$CTX/"
podman build -t localhost/library-node:1 --build-arg NODE_VERSION="$NODE_VERSION" -f "$CTX/Containerfile.node" "$CTX"
podman image ls --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep library-node
