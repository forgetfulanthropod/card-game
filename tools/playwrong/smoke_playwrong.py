#!/usr/bin/env python3
'''Real smoke test for playwrong using local html and os-level input.'''

import asyncio
from pathlib import Path

from playwrong import launch


HTML = '''<!doctype html>
<meta charset="utf-8">
<title>smoke</title>
<style>
body { font-family: sans-serif; padding: 30px; }
#hidden { display: none; }
#cover {
  position: absolute;
  left: 20px;
  top: 20px;
  width: 220px;
  height: 40px;
  background: rgba(255,0,0,.4);
}
#under {
  position: absolute;
  left: 30px;
  top: 25px;
  width: 200px;
  height: 30px;
}
#name { margin-top: 100px; display: block; }
#go { margin-top: 10px; }
</style>
<button id="hidden" onclick="document.querySelector('#out').textContent='bad-hidden'">hidden</button>
<button id="under" onclick="document.querySelector('#out').textContent='bad-under'">under</button>
<div id="cover"></div>
<input id="name">
<button id="go" onclick="document.querySelector('#out').textContent=document.querySelector('#name').value">go</button>
<div id="out"></div>
'''
Path('smoke.html').write_text(HTML)

async def amain() -> None:
    print('launching')
    app = await launch(browser_cmd='google-chrome')
    print('goto')
    await app.goto('file://' + str(Path('smoke.html').resolve()))
    print('visible buttons')
    print(await app.visible('button'))
    print('hidden click')
    try:
        await app.click('#hidden')
    except Exception as e:
        print('hidden rejected', type(e).__name__, str(e))
    print('covered click')
    try:
        await app.click('#under')
    except Exception as e:
        print('covered rejected', type(e).__name__, str(e))
    print('type start')
    await app.type('#name', 'hello')
    print('type done')
    print('input value')
    print(await app.value('#name'))
    print('go click')
    print('active before go')
    print(await app.active_tag())
    print('go hover')
    await app.hover('#go')
    print('go focus')
    await app.focus('#go')
    print(await app.active_tag())
    print('go key')
    await app.key('Return')
    print('go click')
    await app.click('#go')
    print('read out')
    print('out=', await app.text('#out'))
    print('close')
    await app.close()

asyncio.run(amain())
