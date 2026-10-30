#!/usr/bin/env bash
set -uo pipefail

cd "$(dirname "$0")/.."
what="${*:-all}"
for s in $what; do
  case "$s" in
    check|test|build|image|all) ;;
    *) echo "scripts/gate.sh: unknown step '$s'; one or more of check, test, build, image, all"; echo "GATE RED"; exit 1 ;;
  esac
done
wants() { [[ " $what " == *" all "* || " $what " == *" $1 "* ]]; }

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    if wants check || wants test || wants build; then
      tree=$(mktemp -d)
      trap 'rm -rf "$tree"' EXIT
      inside=""
      for s in check test build; do wants "$s" && inside="$inside $s"; done
      echo "=== windows:$inside of $(git rev-parse --short HEAD), what is committed, in a node:24 container"
      failed=0
      git archive HEAD | tar -x -C "$tree" || { echo "FAILED: archive"; echo "GATE RED"; exit 1; }
      MSYS_NO_PATHCONV=1 docker run --rm --cpus 4 --memory 4g -v "$(cygpath -w "$tree"):/w" -w /w node:24 bash scripts/gate.sh $inside || failed=1
      if wants image; then (cd "$tree" && bash scripts/gate.sh image) || failed=1; fi
      if [ "$failed" -ne 0 ]; then echo "GATE RED"; exit 1; else echo "GATE GREEN"; exit 0; fi
    fi
    ;;
esac

if [ ! -f frontend/package.json ]; then
  echo "=== frontend"
  echo "FAILED: frontend/package.json does not exist; there is no frontend to check, test or build"
  echo "GATE RED"
  exit 1
fi
cd frontend

failed=0
step() {
  local name="$1"; shift
  echo "=== $name"
  "$@"
  local rc=$?
  if [ "$rc" -ne 0 ]; then echo "FAILED: $name"; failed=1; fi
}
node_major() {
  local major
  major=$(node -p 'process.versions.node.split(".")[0]') || return 1
  [ "$major" -ge 24 ] || { echo "node $(node --version) is older than 24"; return 1; }
}

if wants check || wants test || wants build; then
  step "node 24 or newer" node_major
  step "install" npm ci
fi
if wants check; then
  step "sync" npx --no-install svelte-kit sync
  step "check" npx --no-install svelte-check --tsconfig ./tsconfig.json --fail-on-warnings
fi
if wants test; then step "test" npx --no-install vitest run; fi
if wants build; then step "build" npx --no-install vite build; fi
if wants image; then step "image" docker build -t windlet-ui:gate .; fi

if [ "$failed" -ne 0 ]; then echo "GATE RED"; exit 1; else echo "GATE GREEN"; fi
