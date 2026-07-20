playwrong

What this is

playwrong is a Linux-only browser test wrapper aimed at one simple rule:

    a test should only pass if a person could actually do the thing

The current prototype launches a real Chromium-family browser in Xvfb, uses a small X11 input helper for mouse and keyboard actions, and uses CDP for browser control and DOM inspection.

It is meant to catch problems like:

- controls that disappear while the pointer moves toward them
- hover UI that vanishes if the mouse path is not perfect
- validation that breaks if typing happens too fast
- hidden, covered, disabled, or offscreen targets that normal automation would still "click"

What it currently does

- launches google-chrome or brave-browser
- works headful inside Xvfb
- moves the mouse with a smoother curved path
- adds delays so recorded runs are watchable
- only returns visible actionable elements
- rejects hidden, covered, disabled, and offscreen targets
- supports basic:
  - click
  - hover
  - focus
  - drag
  - keyboard shortcut presses
  - simple typing
  - tab switching
  - popup handling
  - downloads
- can record mp4 videos if ffmpeg is installed

What it does not currently do

- real multitouch
- honest physical per-character typing for all layouts
- network/request/response logging in a finished form
- websocket event capture in a finished form
- polished API design
- cleanup of every rough edge in the code

Important honesty note

Typing is currently mixed:

- focus is obtained by a real pointer action
- text entry is currently set through CDP one character at a time with delays

That is useful for exposing "too fast" validation problems, but it is not yet the same as real keydown/keyup/input timing from the OS for every character.

If your app has bugs tied to exact physical keyboard behavior, the next step is to improve mydotool.c so real typed characters work reliably for your keyboard layout.

Files

playwrong.py
    Main Python wrapper.

mydotool.c
    Small X11 XTest-based input helper.

run_varieties.py
    End-to-end demo suite.

smoke_playwrong.py
    Smaller local smoke test.

demoserver/server.js
    Local demo server with desktop and mobile routes.

Generated directories

pw-user/
    Browser profile data. This grows.

downloads/
    Files downloaded during runs.

videos/
    Recorded mp4 videos if ffmpeg is installed.

demoserver/node_modules/
    Demo server dependencies.

Current demo routes

Desktop:
- /desktop-form
- /desktop-drag
- /desktop-popup
- /desktop-download
- /desktop-ws

Mobile:
- /mobile-tap
- /mobile-fetch
- /mobile-twofinger

The two-finger mobile page is intentionally impossible for the current prototype. That is on purpose. The test is supposed to prove that the current tool cannot fake a real multitouch action.

Basic usage

1. Smoke test

    python3 -u smoke_playwrong.py

This runs a small local file-based test and prints results.

2. Full demo suite

    python3 -u run_varieties.py

This starts the local demo server, runs desktop and mobile flows, and records videos if ffmpeg exists.

3. Slower runs for more watchable videos

    PLAYWRONG_PAUSE=2.0 python3 -u run_varieties.py

The default pause is shorter. Increasing it makes videos easier to inspect.

4. Check recorded videos

    ls -lh videos
    ffprobe videos/chrome-desktop.mp4

5. Demo server only

    cd demoserver
    node server.js

Then open:

    http://127.0.0.1:3131/

Current verified behavior

The current suite verifies these pass cases:

- desktop form
- desktop drag
- desktop popup/tab
- desktop download
- desktop websocket
- mobile tap
- mobile fetch

The current suite verifies these fail cases:

- hidden target
- covered target
- offscreen target
- disabled target
- mobile two-finger-required flow

Browsers

Currently verified:
- google-chrome
- brave-browser

If chromium is installed, the suite will try it too.

Examples from Python

Minimal launch and navigation:

    import asyncio
    from playwrong import launch

    async def main():
        app = await launch(browser_cmd='google-chrome')
        await app.goto('http://127.0.0.1:3131/desktop-form')
        print(await app.visible('button'))
        await app.close()

    asyncio.run(main())

Type into a field and activate a button:

    import asyncio
    from playwrong import launch

    async def main():
        app = await launch(browser_cmd='google-chrome')
        await app.goto('http://127.0.0.1:3131/desktop-form')
        await app.type('#name', 'hello')
        await app.focus('#go')
        await app.key('Return')
        print(await app.text('#out'))
        await app.close()

    asyncio.run(main())

Drag an item:

    import asyncio
    from playwrong import launch

    async def main():
        app = await launch(browser_cmd='google-chrome')
        await app.goto('http://127.0.0.1:3131/desktop-drag')
        await app.drag('#src', '#dst')
        print(await app.text('#out'))
        await app.close()

    asyncio.run(main())

Check that an action is rejected:

    import asyncio
    from playwrong import launch

    async def main():
        app = await launch(browser_cmd='google-chrome')
        await app.goto('http://127.0.0.1:3131/desktop-form')
        try:
            await app.click('#hidden')
        except RuntimeError as e:
            print('rejected', e)
        await app.close()

    asyncio.run(main())

How element filtering works

When you ask for a selector, playwrong only accepts an element if all of these are true:

- it has nonzero size
- its center point is inside the viewport
- display is not none
- visibility is not hidden
- pointer-events is not none
- opacity is not zero
- it is not disabled
- elementFromPoint at the action point resolves to that element or something inside it

That means the wrapper tries to answer this question:

    could a user actually reach and act on this thing right now?

Why this exists

Normal browser automation is very good at clicking things a person cannot really use.
That is useful for some testing, but it is bad at exposing certain classes of UI failure.

This project is for the opposite case:
the test should be strict enough that fake success is harder.

Known rough edges

- playwrong.py and run_varieties.py have accumulated some duplicate helper definitions from quick edits
- typing is not fully physical
- X11 only
- no real touch injection
- no finished event log format yet
- browser profile directories pile up under pw-user/

Likely next work

- clean duplicate helper definitions
- add request/response/websocket logs per run
- save JSON logs next to each video
- add screenshot checkpoints
- improve real keyboard typing in mydotool.c
- add uinput/evdev-based touch for honest multitouch on Linux

Practical cleanup

If you keep using this, pw-user/ and downloads/ will keep growing.
That is normal for the current prototype.
