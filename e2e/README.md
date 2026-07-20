# Playwrong main-menu e2e (qpwo/playwrong)

Browser tests that load the real main menu and only interact with **visible** controls via [playwrong](https://github.com/qpwo/playwrong) (Xvfb + Chromium + visibility-gated clicks).

## Setup

```bash
python3 -m venv e2e/.venv
e2e/.venv/bin/pip install -r e2e/requirements.txt
# tools/playwrong is a symlink (or copy) of qpwo/playwrong
```

## Run

With app already on `http://127.0.0.1:3456` (default `bash run dev`):

```bash
pnpm run test:e2e:playwrong
# or
START_DEV=0 CARD_GAME_E2E_URL=http://127.0.0.1:3456 bash e2e/run_main_menu.sh
```

`run_main_menu.sh` starts `bash run dev` if HTTP is down (`START_DEV=1`, default).

## Selectors

TopMenu buttons expose `data-testid`:

| testid | label |
|--------|--------|
| `main-menu` | menu container |
| `main-menu-daily` | Daily |
| `main-menu-worlds` | Worlds |
| `main-menu-pvp` | PVP |
| `main-menu-marketplace` | Marketplace |

Suite: `e2e/test_main_menu.py` (imports `from playwrong import launch`).
