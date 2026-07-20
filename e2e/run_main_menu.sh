#!/usr/bin/env bash
# Run playwrong main-menu e2e against card-game (http://127.0.0.1:3456 by default).
# Usage:
#   bash e2e/run_main_menu.sh
#   CARD_GAME_E2E_URL=http://127.0.0.1:3456 bash e2e/run_main_menu.sh
# Optionally starts `bash run dev` if HTTP is not ready (START_DEV=1, default on).

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export CARD_GAME_E2E_URL="${CARD_GAME_E2E_URL:-http://127.0.0.1:3456}"
export PYTHONPATH="${ROOT}/tools/playwrong${PYTHONPATH:+:$PYTHONPATH}"
START_DEV="${START_DEV:-1}"
DEV_PID=""
SCRATCH_DIR="${SCRATCH:-${ROOT}/e2e/.run-logs}"
mkdir -p "${SCRATCH_DIR}"
DEV_LOG="${SCRATCH_DIR}/card-game-e2e-dev.log"
PY="${ROOT}/e2e/.venv/bin/python"
if [[ ! -x "${PY}" ]]; then
  PY=python3
fi

cleanup() {
  if [[ -n "${DEV_PID}" ]] && kill -0 "${DEV_PID}" 2>/dev/null; then
    kill "${DEV_PID}" 2>/dev/null || true
    wait "${DEV_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT

http_ok() {
  curl -sf -o /dev/null --max-time 2 "${CARD_GAME_E2E_URL}/" || return 1
}

if ! http_ok; then
  if [[ "${START_DEV}" == "1" ]]; then
    echo "starting dev server for ${CARD_GAME_E2E_URL} ..."
    bash run dev >"${DEV_LOG}" 2>&1 &
    DEV_PID=$!
    for i in $(seq 1 180); do
      if http_ok; then
        echo "dev ready"
        break
      fi
      sleep 1
      if ! kill -0 "${DEV_PID}" 2>/dev/null; then
        echo "dev process exited early; see ${DEV_LOG}" >&2
        tail -40 "${DEV_LOG}" >&2 || true
        exit 1
      fi
    done
    if ! http_ok; then
      echo "dev never became ready" >&2
      exit 1
    fi
  else
    echo "server not up at ${CARD_GAME_E2E_URL} (set START_DEV=1 or start bash run dev)" >&2
    exit 1
  fi
else
  echo "reusing existing server at ${CARD_GAME_E2E_URL}"
fi

exec "${PY}" "${ROOT}/e2e/test_main_menu.py"
