#!/usr/bin/env python3
'''Main-menu e2e — qpwo/playwrong (visible-only / human-plausible clicks).

Loads `/`, asserts TopMenu primary modes (Daily | Worlds | PVP | Marketplace)
are visible under playwrong visibility rules, clicks Daily, asserts page stays live.
'''

from __future__ import annotations

import asyncio
import os
import sys

from helpers import (
    BASE_URL,
    body_text_len,
    click_testid,
    playwrong_on_path,
    wait_body_alive,
    wait_for_testid_actionable,
    wait_http,
)

playwrong_on_path()
from playwrong import launch  # noqa: E402


MENU_TESTIDS = (
    'main-menu-daily',
    'main-menu-worlds',
    'main-menu-pvp',
    'main-menu-marketplace',
)


async def amain() -> None:
    print(f'playwrong main-menu: BASE_URL={BASE_URL}')
    wait_http(BASE_URL, timeout_s=float(os.environ.get('E2E_HTTP_TIMEOUT', '90')))

    app = await launch(width=1280, height=900)
    try:
        await app.goto(BASE_URL)
        await wait_body_alive(app, min_len=30, timeout_s=45)

        # Require main menu container + each primary mode control via playwrong.visible
        await wait_for_testid_actionable(app, 'main-menu', timeout_s=45)
        print('main-menu container visible')

        for tid in MENU_TESTIDS:
            await wait_for_testid_actionable(app, tid, timeout_s=30)
            items = await app.visible(f'[data-testid="{tid}"]')
            assert len(items) >= 1, f'{tid} must be visible and actionable under playwrong'
            print(f'visible actionable: {tid} (n={len(items)})')

        # Hidden / missing should not match
        ghost = await app.visible('[data-testid="should-not-exist-main-menu"]')
        assert ghost == [], 'missing testids should not match'

        # Primary mode click: Daily (auto-starts run without character selection)
        print('clicking main-menu-daily')
        await click_testid(app, 'main-menu-daily')
        await asyncio.sleep(2.0)
        await wait_body_alive(app, min_len=50, timeout_s=30)
        n = await body_text_len(app)
        assert n >= 50, f'after Daily click body too empty (len={n})'
        print(f'post-click survival: body content length={n}')
        print('PASS main-menu: modes visible, Daily click completed without crash')
    finally:
        await app.close()


def main() -> int:
    try:
        asyncio.run(amain())
        return 0
    except Exception as exc:
        print(f'FAIL main-menu: {exc}', file=sys.stderr)
        import traceback

        traceback.print_exc()
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
