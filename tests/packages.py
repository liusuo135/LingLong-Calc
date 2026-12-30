"""Exercise install, offline launch, failed and successful upgrades, and removal."""
import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/rebuild/market/"


def check(browser, width):
    mobile = width < 760
    page = browser.new_page(viewport={"width": width, "height": 840}, has_touch=mobile,
                            locale="en" if mobile else "zh-CN", reduced_motion="reduce")
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    version, corrupt, offline = "1.0.0", False, False
    entries = []
    wasm = bytes.fromhex("0061736d01000000")
    page.add_init_script("""if (window !== top) addEventListener('message',e=>{
      if(e.data?.type !== 'init') return;
      window.env = e.data;
      const port = e.ports[0];
      port.addEventListener('message',async ({data})=>{
        if(data.type==='environment') window.env = {...env,...data};
        if(data.requestId===7) window.wasmReady = !!await WebAssembly.compile(data.value);
        if(data.requestId===8) window.denied = data.error;
      });
      port.start();
      port.postMessage({type:'resource',key:'bin/test.wasm',requestId:7});
      port.postMessage({type:'capability',key:'network',requestId:8});
    })""")

    def respond(route):
        path = route.request.url[len(BASE):]
        if offline:
            return route.abort()
        data = wasm if path=="plugins/percent/bin/test.wasm" else (ROOT / "market" / path).read_bytes()
        if path.endswith("manifest.json"):
            data = json.dumps(dict(json.loads(data), version=version,
                resources={"bin/test.wasm":hashlib.sha256(wasm).hexdigest()})).encode()
        if path.endswith("index.html"):
            entries.append(path)
            if corrupt:
                data += b"!"
        route.fulfill(body=data, headers={"Access-Control-Allow-Origin": "*"})

    page.route(BASE+"**", respond)
    page.goto((ROOT / "dist/LingLong-Calc.html").as_uri())
    loc = page.locator

    def click(action, key="", parent=""):
        sel = f'[data-id="{key}"]' if key else ""
        target = loc(f'{parent} [data-do="{action}"]{sel}').filter(visible=True).first
        target.tap() if mobile else target.click()

    def market():
        if mobile:
            click("toggle", parent="header")
        click("market", parent="aside")

    def sizes():
        return loc(".products article, .products .tile, .productText").evaluate_all(
            "els=>els.map(e=>[e.offsetWidth,e.offsetHeight])")

    market()
    click("tab","browse")
    loc(".products article").first.wait_for()
    normal = sizes()
    click("multi")
    assert sizes() == normal, (normal, sizes())
    click("multi")
    click("tab","categories")
    click("multi")
    math = loc('.choice:has([data-id="math"]) input:enabled')
    math.check()
    click("tab","browse")
    if mobile:
        click("timeline","updated")
    assert loc('.products input:checked').count() == (1 if mobile else 2)
    click("tab","categories")
    assert math.is_checked()
    click("multi")
    for key in ["math", "math.arithmetic", "math.arithmetic.percentages"]:
        click("category", key, ".shelves")
    click("permissions")
    assert loc("dialog .permissionRow").count() == 18
    click("close")
    assert not entries
    click("install")
    loc(".products [data-do=openPackage]").wait_for()
    assert len(entries) == 1
    click("packageDetail")
    click("favorite",parent="dialog")
    click("favoriteNew")
    loc("#folderName").fill("11")
    assert loc("[data-do=saveFolder]").bounding_box()["y"] > loc("#folderName").bounding_box()["y"] + loc("#folderName").bounding_box()["height"]
    click("saveFolder")
    if mobile:
        click("toggle", parent="header")
    click("settings",parent="aside")
    click("panel","desk",parent="dialog")
    loc("#resume").check()
    click("close")
    click("openPackage",parent=".products")
    page.frame_locator("iframe").locator("output").wait_for()
    assert page.frame_locator("iframe").locator("output").inner_text() == "30"
    offline = True
    page.reload()
    page.frame_locator("iframe").locator("output").wait_for()
    assert loc("[data-section=favorites] [data-do=openPackage]").count() == 1
    assert loc("#rail .sheet").count() == 2
    frame = page.frames[-1]
    frame.wait_for_function("window.wasmReady && window.denied==='denied'")
    assert frame.evaluate("env.active && !!env.hostVersion && !env.declared.length && !env.nativeCapabilities.length")
    market()
    frame.wait_for_function("!env.active")
    click("tab", "local")
    click("openPackage", parent=".products")
    page.frame_locator("iframe").locator("output").wait_for()
    assert len(entries) == 1
    market()
    click("tab","local")
    click("packageDetail")
    for mode in ["pin","off"]:
        loc("#policy").select_option(mode)
        page.wait_for_selector("#policy:enabled")
        assert loc("#policy").input_value() == mode
    click("close")
    if not mobile:
        click("layout","grid")
    normal = sizes()
    click("multi")
    assert not loc('[data-status="disabled"]').count()
    click("toggleLocal")
    assert loc("#allPackages").is_checked()
    assert loc(".statusHead input").is_checked()
    assert sizes() == normal, (normal, sizes())

    click("bulk","disable")
    loc(".products [data-do=enable]").wait_for()
    assert not loc("iframe").count()
    assert loc(".statusGroup").first.get_attribute("data-status") == "disabled"
    assert loc(".disabledPackage .tile").evaluate("e=>getComputedStyle(e).filter")=="grayscale(1)"
    click("enable")
    offline, corrupt, version = False, True, "1.1.0"
    click("marketMenu")
    click("refresh",parent="dialog")
    click("tab","updates")
    click("install")
    click("queue")
    loc("#jobs [data-do=install]").wait_for()
    assert loc("[data-section=installed] [data-do=openPackage]").count() == 1
    corrupt = False
    click("install",parent="#jobs")
    click("tab","local")
    loc(".productText").get_by_text("v1.1.0",exact=False).wait_for()
    click("packageDetail")
    loc("#policy").select_option("pin")
    page.wait_for_selector("#policy:enabled")
    click("close")
    version = "1.2.0"
    click("marketMenu")
    click("refresh",parent="dialog")
    click("tab","updates")
    click("tab","local")
    click("packageDetail")
    assert loc("#policy").input_value() == "pin"
    assert not loc("dialog [data-do=install]").count()
    loc("#policy").select_option("on")
    loc(".productText").get_by_text("v1.2.0",exact=False).wait_for()
    click("close")
    click("packageDetail")
    assert loc("#policy").input_value() == "on"
    click("remove")
    click("confirmRemove")
    loc(".products").wait_for(state="detached")
    page.reload()
    market()
    click("tab","browse")
    loc(".products [data-do=install]").first.wait_for()
    assert not loc("[data-section=installed] [data-do=openPackage]").count()
    assert not errors, errors
    print("PASS packages", width)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for width in (1280, 360):
            check(b, width)
        b.close()
