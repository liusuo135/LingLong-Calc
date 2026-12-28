"""Run after node tools/build.mjs with Python Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os

root = Path(__file__).resolve().parents[1]
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/"
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p = browser.new_page(locale="zh-CN",viewport={"width": 1270, "height": 810})
    p.set_default_timeout(4000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    loc = p.locator

    def do(action, parent=""):
        loc(parent + " [data-do=" + action + "]").first.click()

    p.goto(url)
    p.wait_for_url("**/dist/LingLong-Calc.html?*")
    expect(loc("output")).to_have_text("0")
    p.wait_for_function("() => navigator.serviceWorker.controller != null")
    do("market", "aside")
    p.route("https://raw.githubusercontent.com/**",lambda r:r.fulfill(body=(root/"dist"/r.request.url.split("/dist/")[1]).read_bytes(),headers={"Access-Control-Allow-Origin":"*"}))
    do("officialFeed")
    expect(loc("article")).to_have_count(4)
    do("marketMenu")
    do("wizard")
    loc('[data-do=preset][data-id="3"]').click()
    loc('.batch input').check()
    do("batch")
    expect(loc(".wizardTree [data-do=open]")).to_have_count(4)
    do("tab")
    expect(loc("article [data-do=open]")).to_have_count(4)
    do("newGroup", "aside")
    p.fill("#folderName","常用计算")
    for key in ("percent","pythagoras"):
        loc(f'[data-member="{key}"]').check()
    do("up")
    do("saveFolder")
    do("openGroup","aside")
    expect(loc(".sheet")).to_have_count(3)
    expect(loc(".sheet.selected")).to_have_text("勾股定理")
    p.fill("[data-edge=a]", "3")
    p.fill("[data-field=b]", "4")
    do("openGroup","aside")
    expect(loc(".sheet")).to_have_count(3)
    expect(loc("[data-field=a]")).to_have_value("3")
    do("options","header")
    do("duplicate")
    expect(loc("[data-field=a]")).to_have_value("")
    p.fill("[data-field=a]", "9")
    do("options","header")
    p.fill("#newTitle","独立算例")
    do("rename")
    loc(".sheet").nth(1).locator(".tabname").click()
    expect(loc("[data-field=a]")).to_have_value("3")
    expect(loc(".edge-c .measure")).to_have_text("= 5")
    assert loc(".sheet").first.locator("[data-do=dismiss]").count() == 0
    do("groupMenu","aside")
    with p.expect_download() as pack:
        do("exportGroup")
    assert pack.value.suggested_filename.endswith(".llfolder")
    do("close","dialog")
    do("settings","aside")
    loc('dialog nav [data-id=desk]').click()
    loc("#resume").check()
    do("close","dialog")
    if os.getenv("SHOTS"):
        p.screenshot(path="../desk.png")
    p.set_viewport_size(dict(width=390,height=780))
    do("toggle","header")
    loc('aside [data-section^="group:"] summary span').click()
    if os.getenv("SHOTS"):
        p.screenshot(path="../phone.png")
    assert p.evaluate("""() => {
        const body=document.querySelector('#sideScroll'), foot=document.querySelector('.foot')
        return body.getBoundingClientRect().bottom <= foot.getBoundingClientRect().top &&
          foot.getBoundingClientRect().bottom <= innerHeight
    }""")
    do("toggle","aside")
    do("tabs")
    loc("dialog [data-do=switch]").last.click()
    expect(loc("[data-field=a]")).to_have_value("9")
    p.context.set_offline(True)
    p.wait_for_function("""async () => {
      const db = await new Promise(resolve => { const req=indexedDB.open("linglong-calc-1");
        req.onsuccess=()=>resolve(req.result) });
      const obj=await new Promise(resolve=>{const req=db.transaction("prefs").objectStore("prefs").get("linglong-calc-1");
        req.onsuccess=()=>resolve(req.result)});
      db.close(); return obj.session?.selected===3
    }""")
    p.goto(url)
    p.wait_for_url("**/dist/LingLong-Calc.html?*")
    expect(loc("#count")).to_have_text("4")
    expect(loc(".phoneTitle")).to_have_text("独立算例")
    expect(loc("[data-edge=a]")).to_have_value("9")
    do("toggle","header")
    do("groupMenu","aside")
    do("removeGroup")
    do("deleteGroup")
    expect(loc('aside [data-section=installed] [data-do=open]')).to_have_count(4)
    do("settings","aside")
    loc('.mobilePrefs [data-id=files]').click()
    with p.expect_file_chooser() as chooser:
        do("choose","dialog")
    chooser.value.set_files(dict(name="test.llfolder", mimeType="application/json",
                                buffer=pack.value.path().read_bytes()))
    do("confirmFolders")
    do("toggle","header")
    do("groupMenu","aside")
    do("startup","dialog")
    p.wait_for_function("""async () => {
      const db = await new Promise(resolve => { const req=indexedDB.open("linglong-calc-1");
        req.onsuccess=()=>resolve(req.result) });
      const obj=await new Promise(resolve=>{const req=db.transaction("prefs").objectStore("prefs").get("linglong-calc-1");
        req.onsuccess=()=>resolve(req.result)});
      db.close(); return !!obj.startFolder && !obj.session
    }""")
    p.reload()
    expect(loc("#count")).to_have_text("3")
    expect(loc(".phoneTitle")).to_have_text("勾股定理")
    expect(loc("[data-edge=a]")).to_have_value("")
    assert not errors, errors
    browser.close()
    server.shutdown()
    print("Workspace and offline PWA passed")
