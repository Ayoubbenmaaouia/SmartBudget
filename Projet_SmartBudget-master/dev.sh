#!/usr/bin/env bash
# Run the whole SmartBudget stack: Postgres + FastAPI (Docker) and the Expo dev server.
#
# Usage: ./dev.sh [options] [-- extra expo args]
#   -c, --clear   clear the Metro cache (expo start -c)
#   --tunnel      use an Expo tunnel for Metro (the API still needs the LAN or its own tunnel)
#   --keep        leave the backend running when you quit Expo (default: stop it)
#   -h, --help    show this help
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

API_PORT=8000
EXPO_ARGS=()
KEEP_BACKEND=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    -c|--clear) EXPO_ARGS+=("-c") ;;
    --tunnel)   EXPO_ARGS+=("--tunnel") ;;
    --keep)     KEEP_BACKEND=true ;;
    -h|--help)  sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    --)         shift; EXPO_ARGS+=("$@"); break ;;
    *)          echo "Unknown option: $1 (see ./dev.sh --help)"; exit 1 ;;
  esac
  shift
done

info() { printf '\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m✖ %s\033[0m\n' "$*" >&2; exit 1; }

# --- prerequisites ---------------------------------------------------------
command -v docker >/dev/null || fail "Docker is not installed."
docker info >/dev/null 2>&1 || fail "Docker daemon is not running (try: sudo systemctl start docker)."
command -v npm >/dev/null || fail "Node/npm is not installed."

[[ -f .env ]] || { cp .env.example .env; info "Created .env from .env.example"; }

# --- backend ---------------------------------------------------------------
info "Starting backend (Postgres + API)…"
docker compose up -d --build

info "Waiting for the API on :$API_PORT…"
for _ in $(seq 1 60); do
  if health="$(curl -fsS -m 2 "http://localhost:$API_PORT/health" 2>/dev/null)"; then
    break
  fi
  sleep 1
done
[[ -n "${health:-}" ]] || { docker compose logs --tail 30 api; fail "API did not start (logs above)."; }
[[ "$health" == *'"database":"ok"'* ]] || fail "API is up but the database is unreachable: $health"
ok "API ready  →  http://localhost:$API_PORT/docs"
ok "Database UI  →  http://localhost:8080  (PostgreSQL · server db · smartbudget/smartbudget)"

LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
[[ -n "$LAN_IP" ]] && ok "iPhone will call  →  http://$LAN_IP:$API_PORT"

stop_backend() {
  if [[ "$KEEP_BACKEND" == false ]]; then
    echo
    info "Stopping backend (data is kept; use 'docker compose down -v' to wipe it)…"
    docker compose stop
  else
    echo
    ok "Backend left running (stop it with: docker compose stop)"
  fi
}
trap stop_backend EXIT

# --- mobile ----------------------------------------------------------------
cd "$ROOT/mobile"
if [[ ! -d node_modules || package.json -nt node_modules ]]; then
  info "Installing mobile dependencies…"
  npm install
fi

info "Starting Expo — scan the QR code with the iPhone camera (Ctrl+C to quit)"
npx expo start "${EXPO_ARGS[@]}"
