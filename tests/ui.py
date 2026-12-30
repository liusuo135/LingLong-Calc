"""Run after node tools/build.mjs with Playwright and Chromium installed."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().parents[1] / "dist/LingLong-Calc.html"


def exercise(browser, width, height, locale, scheme):
    mobile = width <= 760
    zh = locale.startswith("zh")
    page = browser.new_page(viewport={"width": width, "height": height}, locale=locale,
                            color_scheme=scheme, reduced_motion="reduce", has_touch=mobile)
    page.set_default_timeout(3000)
    errors, network = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("request", lambda req: network.append(req.url) if req.url.startswith("http") else None)
    source = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/rebuild/market/"
    files = ("categories.json", "icons.json", "capabilities.json", "plugins/demo.json")
    for filename in files:
        page.route(source + filename, lambda route, request, file=filename: route.fulfill(
            path=HTML.parents[1] / "market" / file, content_type="application/json",
            headers={"Access-Control-Allow-Origin": "*"}))
    page.goto(HTML.as_uri())
    loc = page.locator

    def click(action, key=None, parent=""):
        suffix = f'[data-id="{key}"]' if key is not None else ""
        item = loc(f'{parent} [data-do="{action}"]{suffix}').filter(visible=True).first
        if mobile:
            item.tap()
        else:
            item.click()

    def side(action):
        if mobile:
            click("toggle", parent="header")
        click(action, parent="aside")

    def fits():
        assert page.evaluate('''() => ["body","main","#page","dialog[open]",".shopTabs",".tools"].every(s=>{
          const el=document.querySelector(s);return !el||el.scrollWidth<=el.clientWidth+1;
        })'''), (width, page.url)

    assert loc(".keys button").count() == 20
    assert loc("html").get_attribute("data-theme") == scheme
    assert loc("html").get_attribute("lang") == ("zh-CN" if zh else "en")
    assert loc("[data-do=choose]").is_disabled()
    fits()
    click("key", "1")
    click("key", "+")
    click("key", "2")
    click("key", "=")
    assert loc("output").text_content() == "3"
    for action in ("settings", "market", "history", "search", "tabs"):
        page.keyboard.press("Escape")
        page.keyboard.type("12+7")
        if action == "market":
            side("market")
            side("home")
        elif action == "settings":
            side("settings")
            click("close", parent="dialog")
        else:
            if action == "search":
                page.keyboard.press("Control+k")
            else:
                click(action)
            page.keyboard.press("Escape")
        page.keyboard.press("Enter")
        assert not loc("dialog[open]").count(), action
        assert loc("output").text_content() == "19", action
        page.keyboard.press("NumpadEnter")
        assert loc("output").text_content() == "26", action
    click("key", "AC")
    click("key", "4")
    click("back")
    assert loc("output").text_content() == "0"
    page.keyboard.press("Control+k")
    click("newTab")
    click("tabs")
    click("options", "1")
    loc("#newTitle").fill("test <1>")
    loc("#newTitle").press("Enter")
    assert loc(".selected .tabname").text_content() == "test <1>"
    click("tabs")
    click("dismiss", "1", "dialog")
    assert loc("#count").text_content() == "1"
    side("newGroup")
    loc("#folderName").fill("A <b>")
    click("saveFolder")
    click("groupMenu")
    click("child")
    loc("#folderName").fill("B")
    click("saveFolder")
    assert loc("#sideScroll details details").count() == 2
    click("groupMenu")
    click("removeGroup")
    click("deleteGroup")
    assert not loc("#sideScroll details details").count()
    if mobile:
        click("toggle", parent="aside")
    side("market")
    loc(".shelves").wait_for()
    assert loc(".shelves button").count() == 35
    fits()
    click("category", "instruments")
    click("category", "instruments.orientation")
    click("category", "instruments.orientation.compass")
    assert loc(".leaf h3").text_content() == ("方位指示" if zh else "Compass")
    click("category", "", ".crumbs")
    page.keyboard.press("Control+k")
    loc("#global").fill("指南针")
    click("category", "instruments.orientation.compass", "dialog")
    assert loc(".leaf").count() == 1
    click("category", "", ".crumbs")
    click("queue")
    click("close")
    click("marketMenu")
    click("refresh", parent="dialog")
    click("layout", "list")
    assert loc(".view.on").get_attribute("data-id") == "list"
    click("expand", "instruments")
    click("expand", "instruments.orientation")
    click("category", "instruments.orientation.compass")
    click("category", "", ".crumbs")
    loc("#filter").fill("麦克风")
    assert loc(".categoryRows button").count() >= 4
    loc("#filter").fill("")
    for key in ("browse", "local", "updates", "categories"):
        click("tab", key, ".shopTabs")
        if key == "browse":
            badges = loc(".capBadge")
            badges.first.wait_for()
            assert badges.count() == 20
            for i in range(20):
                badge = badges.nth(i)
                if mobile:
                    badge.tap()
                else:
                    badge.hover()
                tip = loc(".capTip")
                assert tip.is_visible(), i
                assert tip.text_content() == badge.get_attribute("aria-label")
                rect = tip.bounding_box()
                assert 0 <= rect["x"] <= width - rect["width"] + 1
                assert 0 <= rect["y"] <= height - rect["height"] + 1
            assert badges.first.get_attribute("aria-label").startswith("电脑" if zh else "Desktop")
            assert badges.nth(1).get_attribute("aria-label").startswith("手机" if zh else "Mobile")
            badges.first.focus()
            assert loc(".capTip").is_visible()
            page.keyboard.press("Escape")
            assert not loc(".capTip").is_visible()
            fits()
        loc("#filter").fill("x <y>")
        click("multi")
        assert loc("#filter").input_value() == "x <y>"
        assert loc("#tray button:enabled").count() == 0
        if key != "categories":
            assert loc("#categories").inner_html() == ""
        else:
            assert loc(".categoryRows button").count() == 0
        fits()
        click("multi")
    side("settings")
    click("theme", "dark", "dialog")
    assert loc("html").get_attribute("data-theme") == "dark"
    loc("#density").select_option("compact")
    loc("#language").select_option("en" if zh else "zh")
    for key in ("desk", "plugins", "app", "about"):
        click("panel", key)
        fits()
        click("panel", "look")
    click("close")
    page.reload()
    assert loc("html").get_attribute("data-density") == "compact"
    assert loc("html").get_attribute("lang") == ("en" if zh else "zh-CN")
    assert not errors, errors
    assert set(network) == {source+f for f in files}, network
    print("PASS", width, height, locale, scheme)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for case in [(1366, 900, "zh-CN", "light"), (990, 720, "en", "dark"),
                     (390, 844, "zh-CN", "dark"), (320, 640, "en", "light")]:
            exercise(browser, *case)
        browser.close()
