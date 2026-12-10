#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
DEV_PORT="${DEV_PORT:-8084}"
DEV_SITE_URL="http://localhost:${DEV_PORT}"
DEV_SOURCEMAPS="${DEV_SOURCEMAPS:-true}"
DEV_PLAYBOOK="${DEV_PLAYBOOK:-playbook.yml}"
DEV_PAGEFIND="${DEV_PAGEFIND:-false}"
NGINX_HELPER="$ROOT_DIR/scripts/nginx-dev.sh"
LIVE_RELOAD_TOKEN_PATH="$ROOT_DIR/build/site/_dev/reload.txt"
DEV_GENERATED_PLAYBOOK="$ROOT_DIR/.antora-playbook.dev.yml"

# Optional project filter from CLI args (`bb dev busker`) or DEV_PROJECTS env var.
PROJECT_ARGS=()
if [ "$#" -gt 0 ]; then
  PROJECT_ARGS=("$@")
elif [ -n "${DEV_PROJECTS:-}" ]; then
  IFS=',' read -r -a PROJECT_ARGS <<< "$DEV_PROJECTS"
fi

if [ -x "$ROOT_DIR/node_modules/.bin/antora" ]; then
  ANTORA_BIN=("$ROOT_DIR/node_modules/.bin/antora")
elif command -v antora >/dev/null 2>&1; then
  ANTORA_BIN=("antora")
else
  ANTORA_BIN=("npx" "--yes" "antora")
fi

WATCH_PATHS=(ui/src components)
INOTIFY_EXCLUDE_REGEX='(home-project-catalog|recent)\.adoc$'
HASH_EXCLUDE_PATHS=(
  'components/home/modules/ROOT/partials/home-project-catalog.adoc'
  'components/home/modules/ROOT/pages/recent.adoc'
)

prepare_dev_playbook() {
  local base_playbook
  base_playbook="$(bash "$ROOT_DIR/scripts/prepare-antora-playbook.sh" "$DEV_PLAYBOOK")"
  local projects_csv=""
  if [ "${#PROJECT_ARGS[@]}" -gt 0 ]; then
    projects_csv="$(IFS=','; echo "${PROJECT_ARGS[*]}")"
  fi
  local cmd=(node "$ROOT_DIR/scripts/make-dev-playbook.mjs" --in "$base_playbook" --out "$DEV_GENERATED_PLAYBOOK")
  if [ -n "$projects_csv" ]; then
    cmd+=(--projects "$projects_csv")
  fi
  "${cmd[@]}"
}

while IFS= read -r watch_dir; do
  if [ -n "$watch_dir" ] && [ -d "$watch_dir" ]; then
    WATCH_PATHS+=("$watch_dir")
  fi
done < <(prepare_dev_playbook)

REWRITE_CONF="$ROOT_DIR/build/site/.etc/nginx/rewrite.conf"
LAST_REWRITE_HASH=""

rewrite_conf_hash() {
  if [ -f "$REWRITE_CONF" ]; then
    md5sum "$REWRITE_CONF" | awk '{print $1}'
  else
    echo ""
  fi
}

prepare_live_reload() {
  mkdir -p "$ROOT_DIR/build/site/_dev"
  node "$ROOT_DIR/scripts/inject-dev-live-reload.mjs" "$ROOT_DIR/build/site"
}

signal_live_reload() {
  date +%s%N > "$LIVE_RELOAD_TOKEN_PATH"
}

cleanup() {
  echo ""
  echo "Shutting down..."
  "$NGINX_HELPER" stop "$DEV_PORT" >/dev/null 2>&1 || true
  if [ -n "${WATCH_PID:-}" ]; then
    kill "$WATCH_PID" 2>/dev/null || true
  fi
  exit
}
trap cleanup INT TERM

rebuild() {
  local need_gen_home="${1:-false}"
  local need_ui="${2:-false}"
  local start_ms end_ms elapsed_ms new_rewrite_hash
  start_ms="$(date +%s%3N)"

  echo "--- Rebuilding (home=${need_gen_home}, ui=${need_ui}) ---"

  if [ "$need_gen_home" = "true" ]; then
    bb scripts/gen_home.clj
  fi

  if [ "$need_ui" = "true" ]; then
    (cd ui && SOURCEMAPS="$DEV_SOURCEMAPS" node scripts/build-ui.mjs bundle)
  fi

  "${ANTORA_BIN[@]}" --stacktrace --url "$DEV_SITE_URL" "$DEV_GENERATED_PLAYBOOK"
  node scripts/highlight-arborium.mjs --site-dir build/site

  if [ "$DEV_PAGEFIND" = "true" ]; then
    pagefind --site build/site
  fi

  prepare_live_reload

  new_rewrite_hash="$(rewrite_conf_hash)"
  if [ "$new_rewrite_hash" != "$LAST_REWRITE_HASH" ]; then
    "$NGINX_HELPER" reload "$DEV_PORT"
    LAST_REWRITE_HASH="$new_rewrite_hash"
  fi

  signal_live_reload
  end_ms="$(date +%s%3N)"
  elapsed_ms=$((end_ms - start_ms))
  echo "--- Rebuild complete (${elapsed_ms}ms) ---"
}

rebuild_or_continue() {
  if ! rebuild "$1" "$2"; then
    echo "--- Rebuild failed; watching for further changes ---"
  fi
}

# --- Initial build ---
if [ "${#PROJECT_ARGS[@]}" -gt 0 ]; then
  echo "Running initial dev build (projects: ${PROJECT_ARGS[*]})..."
else
  echo "Running initial dev build (all projects; tip: pass project name e.g. 'bb dev busker' for faster rebuilds)..."
fi

bb scripts/gen_home.clj
(cd ui && SOURCEMAPS="$DEV_SOURCEMAPS" node scripts/build-ui.mjs bundle)
"${ANTORA_BIN[@]}" --stacktrace --clean --url "$DEV_SITE_URL" "$DEV_GENERATED_PLAYBOOK"
node scripts/highlight-arborium.mjs --site-dir build/site
pagefind --site build/site
prepare_live_reload
LAST_REWRITE_HASH="$(rewrite_conf_hash)"

# --- Start local nginx server ---
echo ""
echo "Starting dev server at $DEV_SITE_URL ..."
"$NGINX_HELPER" start "$DEV_PORT"
signal_live_reload

# --- Watch source paths and rebuild on changes ---
echo "Watching ${#WATCH_PATHS[@]} path(s): ${WATCH_PATHS[*]}"
echo ""

if command -v inotifywait &>/dev/null; then
  while true; do
    changed_file="$(inotifywait -r -q -e modify,create,delete,move \
      --exclude "$INOTIFY_EXCLUDE_REGEX" \
      --format '%w%f' \
      "${WATCH_PATHS[@]}" \
      2>/dev/null || true)"
    [ -n "$changed_file" ] || continue

    need_gen_home="false"
    need_ui="false"
    if [[ "$changed_file" == *manifest.edn ]]; then
      need_gen_home="true"
    fi
    if [[ "$changed_file" == ui/src/* || "$changed_file" == "$ROOT_DIR/ui/src/"* ]]; then
      need_ui="true"
    fi

    # Drain burst saves briefly before rebuilding.
    sleep 0.15
    rebuild_or_continue "$need_gen_home" "$need_ui"
  done &
  WATCH_PID=$!
else
  echo "(tip: install inotify-tools for instant change detection)"
  LAST_HASH=""
  while true; do
    HASH=$(find "${WATCH_PATHS[@]}" -type f ! -path "${HASH_EXCLUDE_PATHS[0]}" ! -path "${HASH_EXCLUDE_PATHS[1]}" -exec stat -c '%Y %n' {} + 2>/dev/null | sort | md5sum)
    if [ "$HASH" != "$LAST_HASH" ] && [ -n "$LAST_HASH" ]; then
      rebuild_or_continue "true" "true"
    fi
    LAST_HASH="$HASH"
    sleep 2
  done &
  WATCH_PID=$!
fi

wait
