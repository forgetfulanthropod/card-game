#!/usr/bin/env python3
'''Linux-only async browser driver using Xvfb + real OS input + CDP.

Purpose:
- only pass if a human could plausibly do it
- interactions are via real X11 input injection, not fake DOM click helpers
- queries only return visible actionable onscreen elements
- supports tabs/popups/downloads enough for smoke and demo suites

Notes:
- typing is pragmatic: real focus click, then value set via CDP with input/change
- that is stricter than selector click garbage, but not pure physical typing
- real multitouch is not implemented here
'''

from __future__ import annotations

import asyncio
import json
import math
import os
import random
import socket
import subprocess
import time
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import websockets

MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Mobile Safari/537.36'


def main() -> None:
    print("import this module from tests")


@dataclass
class Target:
    target_id: str
    session_id: str
    url: str
    title: str
    type: str


class Playwrong:
    def __init__(self, browser_cmd: str, width: int = 1440, height: int = 1000, port: int | None = None, seed: int = 1, mobile: bool = False):
        self.browser_cmd = browser_cmd
        self.width = width
        self.height = height
        self.port = port or find_free_port()
        self.user_dir = Path("pw-user") / str(self.port)
        self.download_dir = Path(__file__).resolve().parent / "downloads"
        self.display = ""
        self.x_proc = None
        self.proc = None
        self.ws = None
        self.browser_ws = ""
        self.msg_id = 0
        self.pending = {}
        self.targets = {}
        self.ws_callbacks = {}
        self.current_session = ""
        self.current_target = ""
        self.rand = random.Random(seed)
        self.mouse_x = width / 2
        self.mouse_y = height / 2
        self.mobile = mobile
        import os
        self.original_display = os.environ.get("DISPLAY")

    @classmethod
    async def launch(cls, browser_cmd: str | None = None, width: int = 1440, height: int = 1000, seed: int = 1, mobile: bool = False) -> "Playwrong":
        app = cls(browser_cmd or find_browser(), width=width, height=height, seed=seed, mobile=mobile)
        app.user_dir.mkdir(parents=True, exist_ok=True)
        app.download_dir.mkdir(parents=True, exist_ok=True)
        app.display = os.environ.get("DISPLAY", "")
        use_xvfb = os.environ.get("PLAYWRONG_XVFB", "1") != "0"
        if app.display:
            app.x_proc = None
        elif use_xvfb:
            app.display = find_free_display()
            xvfb_args = ["Xvfb", app.display, "-screen", "0", f"{width}x{height}x24"]
            if mobile:
                xvfb_args.append("-nocursor")
            app.x_proc = subprocess.Popen(
                xvfb_args,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )
            wait_for_x(app.display)
            os.environ["DISPLAY"] = app.display
        else:
            raise RuntimeError("no DISPLAY and PLAYWRONG_XVFB=0")
        app.proc = subprocess.Popen(
            [
                app.browser_cmd,
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-background-networking",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--window-position=0,0",
                f"--window-size={width},{height}",
                f"--remote-debugging-port={app.port}",
                f"--user-data-dir={app.user_dir}",
                "about:blank",
            ],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        app.browser_ws = wait_for_ws(app.port)
        app.ws = await websockets.connect(app.browser_ws, max_size=None)
        asyncio.create_task(app._reader())
        await app._browser("Target.setDiscoverTargets", {"discover": True})
        await app._browser("Target.setAutoAttach", {"autoAttach": True, "waitForDebuggerOnStart": False, "flatten": True})
        await app._attach_existing_pages()
        await app._pick_page()
        return app

    async def close(self) -> None:
        import os
        import signal
        if self.ws:
            await self.ws.close()
        if self.proc:
            try:
                os.killpg(os.getpgid(self.proc.pid), signal.SIGKILL)
            except Exception:
                pass
            try:
                self.proc.wait(timeout=2)
            except Exception:
                pass
        if self.x_proc:
            try:
                os.killpg(os.getpgid(self.x_proc.pid), signal.SIGKILL)
            except Exception:
                pass
            try:
                self.x_proc.wait(timeout=2)
            except Exception:
                pass
        if self.original_display is not None:
            os.environ["DISPLAY"] = self.original_display
        elif "DISPLAY" in os.environ:
            del os.environ["DISPLAY"]

    async def goto(self, url: str) -> None:
        await self._cdp("Page.navigate", {"url": url})
        await self._wait_load()

    async def visible(self, selector: str) -> list[dict]:
        out = await self._cdp("Runtime.evaluate", {"expression": js_visible_query(selector), "returnByValue": True})
        return out["result"]["value"]

    async def one(self, selector: str) -> dict:
        items = await self.visible(selector)
        if not items:
            raise RuntimeError(f"no visible actionable element: {selector}")
        if len(items) > 1:
            raise RuntimeError(f"ambiguous visible actionable element: {selector} count={len(items)}")
        return items[0]

    async def click(self, selector: str) -> None:
        item = await self.one(selector)
        if self.mobile:
            await self._touch_tap(float(item["cx"]), float(item["cy"]))
            return
        await self._move_mouse(float(item["sx"]), float(item["sy"]))
        await asyncio.sleep(0.02 + self.rand.random() * 0.04)
        await self._mydotool("click", "1")

    async def type(self, selector: str, text: str) -> None:
        await self.click(selector)
        await self.key("ctrl+a")
        await asyncio.sleep(0.03 + self.rand.random() * 0.04)
        await self.key("BackSpace")
        await asyncio.sleep(0.04 + self.rand.random() * 0.05)
        await self._type_via_cdp(selector, text)

    async def key(self, key: str) -> None:
        if "+" in key:
            parts = key.split("+")
            for part in parts[:-1]:
                await self._mydotool("downkey", key_name(part))
            await self._mydotool("key", key_name(parts[-1]))
            for part in reversed(parts[:-1]):
                await self._mydotool("upkey", key_name(part))
            return
        await self._mydotool("key", key_name(key))

    async def hover(self, selector: str) -> None:
        item = await self.one(selector)
        await self._move_mouse(float(item["sx"]), float(item["sy"]))

    async def focus(self, selector: str) -> None:
        await self.click(selector)
        await self._cdp("Runtime.evaluate", {"expression": js_focus(selector)})

    async def drag(self, src_selector: str, dst_selector: str) -> None:
        src = await self.one(src_selector)
        dst = await self.one(dst_selector)
        if self.mobile:
            await self._touch_drag(float(src["cx"]), float(src["cy"]), float(dst["cx"]), float(dst["cy"]))
            return
        await self._move_mouse(float(src["sx"]), float(src["sy"]))
        await asyncio.sleep(0.03 + self.rand.random() * 0.04)
        await self._mydotool("down", "1")
        await self._move_mouse(float(dst["sx"]), float(dst["sy"]), seconds=0.45)
        await asyncio.sleep(0.02 + self.rand.random() * 0.03)
        await self._mydotool("up", "1")

    async def drag_path(self, points: list[tuple[float, float]]) -> None:
        if self.mobile:
            raise RuntimeError("drag_path mobile not supported")
        if len(points) < 2:
            raise RuntimeError("drag_path needs at least 2 points")
        x0, y0 = points[0]
        await self._move_mouse(float(x0), float(y0))
        await asyncio.sleep(0.05 + self.rand.random() * 0.05)
        await self._mydotool("down", "1")
        for x, y in points[1:]:
            await self._move_mouse(float(x), float(y), seconds=0.02)
        await asyncio.sleep(0.04 + self.rand.random() * 0.03)
        await self._mydotool("up", "1")

    async def active_tag(self) -> str:
        out = await self._cdp("Runtime.evaluate", {"expression": "document.activeElement ? document.activeElement.tagName : ''", "returnByValue": True})
        return out["result"]["value"]

    async def value(self, selector: str) -> str:
        out = await self._cdp("Runtime.evaluate", {"expression": js_value(selector), "returnByValue": True})
        return cdp_value(out, f"value {selector}")

    
    async def evaluate(self, expression: str):
        res = await self._cdp("Runtime.evaluate", {"expression": expression, "returnByValue": True})
        if "exceptionDetails" in res:
            raise RuntimeError(str(res["exceptionDetails"]))
        return res["result"].get("value")

    async def text(self, selector: str) -> str:
        out = await self._cdp("Runtime.evaluate", {"expression": js_text(selector), "returnByValue": True})
        return cdp_value(out, f"text {selector}")

    async def new_tab(self, url: str = "about:blank") -> None:
        out = await self._browser("Target.createTarget", {"url": url})
        self.current_target = out["targetId"]
        await asyncio.sleep(0.3)
        await self._pick_page(target_id=self.current_target)

    async def tabs(self) -> list[dict]:
        return [
            {"target_id": t.target_id, "url": t.url, "title": t.title, "type": t.type}
            for t in self.targets.values()
            if t.type == "page"
        ]

    async def switch_tab(self, index: int) -> None:
        pages = [t for t in self.targets.values() if t.type == "page"]
        self.current_target = pages[index].target_id
        self.current_session = pages[index].session_id
        await self._browser("Target.activateTarget", {"targetId": self.current_target})
        await self._cdp("Page.bringToFront")
        await self._cdp("Page.enable")
        await self._cdp("Runtime.enable")
        async def on_console(msg):
            args = msg.get("args", [])
            text = " ".join(arg.get("value", arg.get("description", "")) for arg in args)
            print(f"BROWSER CONSOLE: {text}")
        self.ws_callbacks["Runtime.consoleAPICalled"] = on_console
        await self._cdp("Runtime.enable")
        await self._cdp("Network.enable")

    async def _attach_existing_pages(self) -> None:
        out = await self._browser("Target.getTargets")
        for info in out["targetInfos"]:
            if info.get("type") != "page":
                continue
            if info.get("attached"):
                continue
            await self._browser("Target.attachToTarget", {"targetId": info["targetId"], "flatten": True})
        await asyncio.sleep(0.2)

    async def _pick_page(self, target_id: str | None = None) -> None:
        for target in self.targets.values():
            if target.type != "page":
                continue
            if target_id and target.target_id != target_id:
                continue
            self.current_target = target.target_id
            self.current_session = target.session_id
            await self._cdp("Page.bringToFront")
            await self._cdp("Page.enable")
            await self._cdp("Runtime.enable")
            await self._cdp("Network.enable")
            try:
                await self._cdp("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(self.download_dir.resolve())})
            except Exception:
                pass
            if self.mobile:
                await self._enable_mobile()
            return
        raise RuntimeError(f"no page target found: {self.targets}")

    async def _enable_mobile(self) -> None:
        await self._cdp("Emulation.setDeviceMetricsOverride", {
            "width": int(self.width),
            "height": int(self.height),
            "deviceScaleFactor": 2,
            "mobile": True,
            "screenWidth": int(self.width),
            "screenHeight": int(self.height),
            "positionX": 0,
            "positionY": 0,
            "screenOrientation": {"angle": 0, "type": "portraitPrimary"},
        })
        await self._cdp("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
        try:
            await self._cdp("Emulation.setEmitTouchEventsForMouse", {"enabled": True, "configuration": "mobile"})
        except Exception:
            pass
        try:
            await self._cdp("Emulation.setUserAgentOverride", {"userAgent": MOBILE_UA, "platform": "Android"})
        except Exception:
            pass

    async def _wait_load(self) -> None:
        for _ in range(200):
            out = await self._cdp("Runtime.evaluate", {"expression": "document.readyState", "returnByValue": True})
            if out["result"]["value"] == "complete":
                return
            await asyncio.sleep(0.05)
        raise RuntimeError("page load timeout")

    async def _touch_tap(self, x: float, y: float) -> None:
        await self._cdp("Input.dispatchTouchEvent", {
            "type": "touchStart",
            "touchPoints": [{"x": x, "y": y, "radiusX": 3, "radiusY": 3, "force": 1, "id": 1}],
        })
        await asyncio.sleep(0.04 + self.rand.random() * 0.05)
        await self._cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        await asyncio.sleep(0.05 + self.rand.random() * 0.05)

    async def _touch_drag(self, x1: float, y1: float, x2: float, y2: float) -> None:
        steps = max(10, min(28, int(math.hypot(x2 - x1, y2 - y1) / 14)))
        await self._cdp("Input.dispatchTouchEvent", {
            "type": "touchStart",
            "touchPoints": [{"x": x1, "y": y1, "radiusX": 4, "radiusY": 4, "force": 1, "id": 1}],
        })
        await asyncio.sleep(0.05)
        for i in range(1, steps + 1):
            t = i / steps
            s = 3 * t * t - 2 * t * t * t
            x = x1 + (x2 - x1) * s
            y = y1 + (y2 - y1) * s
            await self._cdp("Input.dispatchTouchEvent", {
                "type": "touchMove",
                "touchPoints": [{"x": x, "y": y, "radiusX": 4, "radiusY": 4, "force": 1, "id": 1}],
            })
            await asyncio.sleep(0.016 + self.rand.random() * 0.01)
        await asyncio.sleep(0.03)
        await self._cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    async def _mouse_move(self, x: float, y: float) -> None:
        await self._cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "none"})

    async def _mouse_click(self, x: float, y: float) -> None:
        await self._mouse_move(x, y)
        await asyncio.sleep(0.02 + self.rand.random() * 0.04)
        await self._cdp("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
        await asyncio.sleep(0.02 + self.rand.random() * 0.03)
        await self._cdp("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x, "y": y, "button": "left", "clickCount": 1})

    async def _mouse_drag(self, x1: float, y1: float, x2: float, y2: float) -> None:
        steps = max(12, min(40, int(math.hypot(x2 - x1, y2 - y1) / 12)))
        await self._mouse_move(x1, y1)
        await asyncio.sleep(0.03 + self.rand.random() * 0.04)
        await self._cdp("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x1, "y": y1, "button": "left", "clickCount": 1})
        for i in range(1, steps + 1):
            t = i / steps
            s = 3 * t * t - 2 * t * t * t
            x = x1 + (x2 - x1) * s
            y = y1 + (y2 - y1) * s
            await self._cdp("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y, "button": "left", "clickCount": 1})
            await asyncio.sleep(0.01 + self.rand.random() * 0.01)
        await asyncio.sleep(0.02 + self.rand.random() * 0.03)
        await self._cdp("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x2, "y": y2, "button": "left", "clickCount": 1})

    async def _mydotool(self, *args: str) -> None:
        exe = str(Path(__file__).parent / "mydotool")
        proc = await asyncio.create_subprocess_exec(exe, *args)
        code = await proc.wait()
        if code:
            raise RuntimeError(f"mydotool failed: {args} code={code}")

    async def _move_mouse(self, x2: float, y2: float, seconds: float | None = None) -> None:
        x1 = self.mouse_x
        y1 = self.mouse_y
        dx = x2 - x1
        dy = y2 - y1
        dist = math.hypot(dx, dy)
        if dist < 1:
            return
        if seconds == 0:
            await self._mydotool("move", str(round(x2)), str(round(y2)))
            return
        total = seconds if seconds is not None else min(1.1, max(0.22, dist / 700))
        ox, oy = overshoot_point(self.rand, x1, y1, x2, y2, dist)
        pts = path_points(self.rand, x1, y1, ox, oy, max(14, int(dist / 11)))
        pts += path_points(self.rand, ox, oy, x2, y2, max(8, int(dist / 18)), settle=True)
        delays = path_delays(self.rand, len(pts), total)
        for (x, y), delay in zip(pts, delays):
            await self._mydotool("move", str(round(x)), str(round(y)))
            await asyncio.sleep(delay)
        self.mouse_x = x2
        self.mouse_y = y2

    async def _type_via_cdp(self, selector: str, text: str) -> None:
        typed = ""
        for ch in text:
            typed += ch
            await self._cdp("Runtime.evaluate", {"expression": js_set_value(selector, typed)})
            await asyncio.sleep(human_key_delay(self.rand, ch))

    async def _browser(self, method: str, params: dict | None = None) -> dict:
        self.msg_id += 1
        fut = asyncio.get_running_loop().create_future()
        self.pending[self.msg_id] = fut
        await self.ws.send(json.dumps({"id": self.msg_id, "method": method, "params": params or {}}))
        return await fut

    async def _cdp(self, method: str, params: dict | None = None) -> dict:
        self.msg_id += 1
        fut = asyncio.get_running_loop().create_future()
        self.pending[self.msg_id] = fut
        await self.ws.send(json.dumps({"id": self.msg_id, "sessionId": self.current_session, "method": method, "params": params or {}}))
        return await fut

    async def _reader(self) -> None:
        async for raw in self.ws:
            msg = json.loads(raw)
            if "id" in msg:
                fut = self.pending.pop(msg["id"], None)
                if fut and not fut.done():
                    if "error" in msg:
                        fut.set_exception(RuntimeError(json.dumps(msg["error"])))
                    else:
                        fut.set_result(msg.get("result", {}))
                continue
            if msg.get("method") == "Target.attachedToTarget":
                params = msg["params"]
                info = params["targetInfo"]
                self.targets[info["targetId"]] = Target(
                    target_id=info["targetId"],
                    session_id=params["sessionId"],
                    url=info.get("url", ""),
                    title=info.get("title", ""),
                    type=info.get("type", ""),
                )
            if msg.get("method") == "Target.targetInfoChanged":
                info = msg["params"]["targetInfo"]
                old = self.targets.get(info["targetId"])
                if old:
                    self.targets[info["targetId"]] = Target(
                        target_id=old.target_id,
                        session_id=old.session_id,
                        url=info.get("url", old.url),
                        title=info.get("title", old.title),
                        type=info.get("type", old.type),
                    )


            if msg.get("method") == "Target.receivedMessageFromTarget":
                session_id = msg["params"]["sessionId"]
                inner_msg = json.loads(msg["params"]["message"])
                if inner_msg.get("method") in self.ws_callbacks:
                    asyncio.create_task(self.ws_callbacks[inner_msg["method"]](inner_msg["params"]))

def cdp_value(out: dict, label: str) -> str:
    result = out.get("result", {})
    if "value" in result:
        return result["value"]
    raise RuntimeError(f"{label} no value: {json.dumps(out)}")

def wait_for_ws(port: int) -> str:
    url = f"http://127.0.0.1:{port}/json/version"
    for _ in range(200):
        try:
            with urllib.request.urlopen(url, timeout=0.2) as r:
                return json.loads(r.read().decode())["webSocketDebuggerUrl"]
        except Exception:
            time.sleep(0.05)
    raise RuntimeError(f"cdp endpoint not ready on port {port}")


def find_browser() -> str:
    for name in ["google-chrome", "google-chrome-stable", "brave-browser", "chromium", "chromium-browser"]:
        path = which(name)
        if path:
            return path
    raise RuntimeError("no chromium-like browser found")


def which(name: str) -> str:
    out = subprocess.run(["bash", "-lc", f"command -v {name}"], capture_output=True, text=True)
    return out.stdout.strip()


def find_free_port() -> int:
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


def find_free_display() -> str:
    for n in range(99, 160):
        if not Path(f"/tmp/.X11-unix/X{n}").exists():
            return f":{n}"
    raise RuntimeError("no free X display")


def wait_for_x(display: str) -> None:
    path = Path(f"/tmp/.X11-unix/X{display.removeprefix(':')}")
    for _ in range(200):
        if path.exists():
            return
        time.sleep(0.05)
    raise RuntimeError(f"Xvfb not ready: {display}")


def key_name(key: str) -> str:
    names = {
        "ctrl": "Control_L",
        "control": "Control_L",
        "alt": "Alt_L",
        "shift": "Shift_L",
        "enter": "Return",
        "return": "Return",
        "esc": "Escape",
        "backspace": "BackSpace",
        "tab": "Tab",
        "space": "space",
    }
    return names.get(key.lower(), key)
def human_key_delay(rand: random.Random, ch: str) -> float:
    base = 0.05 + rand.random() * 0.09
    if ch in ",.;:!?":
        base += 0.06 + rand.random() * 0.08
    if ch == " ":
        base += 0.02 + rand.random() * 0.04
    return base
def bezier3(a: float, b: float, c: float, d: float, t: float) -> float:
    u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d

def overshoot_point(rand: random.Random, x1: float, y1: float, x2: float, y2: float, dist: float) -> tuple[float, float]:
    dx = x2 - x1
    dy = y2 - y1
    ux = dx / dist
    uy = dy / dist
    nx = -uy
    ny = ux
    ahead = min(26.0, max(8.0, dist * (0.05 + rand.random() * 0.04)))
    side = min(36.0, max(10.0, dist * (0.04 + rand.random() * 0.06))) * (-1 if rand.random() < 0.5 else 1)
    return x2 + ux * ahead + nx * side, y2 + uy * ahead + ny * side

def path_points(rand: random.Random, x1: float, y1: float, x2: float, y2: float, steps: int, settle: bool = False) -> list[tuple[float, float]]:
    dx = x2 - x1
    dy = y2 - y1
    dist = math.hypot(dx, dy)
    if dist < 1:
        return [(x2, y2)]
    ux = dx / dist
    uy = dy / dist
    nx = -uy
    ny = ux
    bend1 = dist * (0.16 + rand.random() * 0.12)
    bend2 = dist * (0.10 + rand.random() * 0.10)
    if settle:
        bend1 *= 0.35
        bend2 *= 0.25
    sign1 = -1 if rand.random() < 0.5 else 1
    sign2 = -1 if rand.random() < 0.5 else 1
    c1x = x1 + dx * (0.22 + rand.random() * 0.10) + nx * bend1 * sign1
    c1y = y1 + dy * (0.22 + rand.random() * 0.10) + ny * bend1 * sign1
    c2x = x1 + dx * (0.70 + rand.random() * 0.10) + nx * bend2 * sign2
    c2y = y1 + dy * (0.70 + rand.random() * 0.10) + ny * bend2 * sign2
    out = []
    for i in range(1, steps + 1):
        t = i / steps
        if settle:
            t = 1 - (1 - t) * (1 - t)
        else:
            t = 3 * t * t - 2 * t * t * t
        x = bezier3(x1, c1x, c2x, x2, t)
        y = bezier3(y1, c1y, c2y, y2, t)
        jitter = 0.9 if settle else 1.4
        out.append((x + (rand.random() - 0.5) * jitter, y + (rand.random() - 0.5) * jitter))
    return out

def path_delays(rand: random.Random, n: int, total: float) -> list[float]:
    weights = []
    for i in range(n):
        t = (i + 1) / n
        w = 0.55 + 1.8 * abs(t - 0.5)
        w += rand.random() * 0.12
        weights.append(w)
    scale = total / sum(weights)
    return [w * scale for w in weights]

def human_key_delay(rand: random.Random, ch: str) -> float:
    base = 0.05 + rand.random() * 0.09
    if ch in ",.;:!?":
        base += 0.06 + rand.random() * 0.08
    if ch == " ":
        base += 0.02 + rand.random() * 0.04
    return base

def key_name(key: str) -> str:
    names = {
        "ctrl": "Control_L",
        "control": "Control_L",
        "alt": "Alt_L",
        "shift": "Shift_L",
        "enter": "Return",
        "return": "Return",
        "esc": "Escape",
        "backspace": "BackSpace",
        "tab": "Tab",
        "space": "space",
    }
    return names.get(key.lower(), key)


def js_visible_query(selector: str) -> str:
    return """
(() => {
  var out = []
  var ox = window.screenX ?? window.screenLeft ?? 0
  var oy = window.screenY ?? window.screenTop ?? 0
  var bx = Math.max(0, (window.outerWidth - window.innerWidth) / 2)
  var by = Math.max(0, window.outerHeight - window.innerHeight - bx)
  for (var node of document.querySelectorAll(%s)) {
    var r = node.getBoundingClientRect()
    var s = getComputedStyle(node)
    var cx = r.left + r.width / 2
    var cy = r.top + r.height / 2
    var visible = r.width > 0 && r.height > 0 &&
      cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight &&
      s.display !== 'none' && s.visibility !== 'hidden' &&
      s.pointerEvents !== 'none' && Number(s.opacity || '1') > 0
    var disabled = !!(node.disabled || node.getAttribute('aria-disabled') === 'true')
    var top = visible ? document.elementFromPoint(cx, cy) : null
    var ok = visible && !disabled && top && (top === node || node.contains(top) || top.contains(node))
    if (ok) out.push({tag: node.tagName, text: (node.innerText || '').trim(), cx, cy, sx: ox + bx + cx, sy: oy + by + cy})
  }
  return out
})()
""" % json.dumps(selector)


def js_focus(selector: str) -> str:
    return """
(() => {
  var node = document.querySelector(%s)
  if (!node) throw new Error('not found')
  node.focus()
})()
""" % json.dumps(selector)


def js_set_value(selector: str, text: str) -> str:
    return """
(() => {
  var node = document.querySelector(%s)
  if (!node) throw new Error('not found')
  node.focus()
  node.value = %s
  node.dispatchEvent(new Event('input', {bubbles: true}))
  node.dispatchEvent(new Event('change', {bubbles: true}))
})()
""" % (json.dumps(selector), json.dumps(text))


def js_value(selector: str) -> str:
    return """
(() => {
  var node = document.querySelector(%s)
  if (!node) throw new Error('not found')
  return node.value || ''
})()
""" % json.dumps(selector)


def js_text(selector: str) -> str:
    return """
(() => {
  var node = document.querySelector(%s)
  if (!node) throw new Error('not found')
  return (node.innerText || '').trim()
})()
""" % json.dumps(selector)


async def launch(browser_cmd: str | None = None, width: int = 1440, height: int = 1000, seed: int = 1, mobile: bool = False) -> Playwrong:
    return await Playwrong.launch(browser_cmd=browser_cmd, width=width, height=height, seed=seed, mobile=mobile)


if __name__ == "__main__":
    main()
