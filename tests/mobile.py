from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os

root = Path(__file__).resolve().parents[1] / "dist"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p = browser.new_page(locale="zh-CN",viewport=dict(width=375,height=690),is_mobile=True,has_touch=True)
    p.set_default_timeout(3000)
    errors = []
    p.on("pageerror", lambda err: errors.append(str(err)))
    p.route("https://raw.githubusercontent.com/**/index.json",
            lambda r: r.fulfill(body=(root/"index.json").read_bytes(),
                                headers={"Access-Control-Allow-Origin":"*"}))
    p.goto((root/"LingLong-Calc.html").as_uri())
    click = p.click
    def shot(name):
        if os.getenv("SHOTS"):
            p.screenshot(path="../"+name+".png")
    click("header [data-do=toggle]")
    click("aside [data-do=market]")
    shot("connect")
    click("[data-do=officialFeed]")
    expect(p.locator("article")).to_have_count(3)
    shot("shop")
    click("header [data-do=toggle]")
    click("aside [data-do=settings]")
    shot("settings")
    for width in (320,353,375,390,430):
        p.set_viewport_size(dict(width=width,height=690))
        assert p.locator(".previews button").evaluate_all("""buttons=>buttons.length===3 &&
            buttons.every(b=>b.scrollWidth<=b.clientWidth+1 &&
            b.lastElementChild.clientHeight<=24)""")
        assert p.locator(".prefs section").evaluate("s=>s.scrollWidth<=s.clientWidth")
    click(".previews [data-id=dark]")
    expect(p.locator("html")).to_have_attribute("data-theme", "dark")
    p.select_option("#density", "compact")
    expect(p.locator("html")).to_have_attribute("data-density", "compact")
    shot("dark")
    click(".previews [data-id=light]")
    p.select_option("#density", "normal")
    click(".mobilePrefs [data-id=plugins]")
    click("#auto")
    click(".backPref")
    click(".mobilePrefs [data-id=plugins]")
    expect(p.locator("#auto")).to_be_checked()
    shot("options")
    click("dialog [data-do=close]")
    click("[data-do=tab][data-id=categories]")
    shot("cat")
    click('[data-do=category][data-id=数学]')
    click('[data-do=category][data-id="数学/几何学"]')
    expect(p.locator("article")).to_have_count(1)
    assert not errors, errors
    browser.close()
    print("Mobile settings and market passed")
