import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="no-preference")
    page.goto((Path(__file__).resolve().parents[1] / "dist/LingLong-Calc.html").as_uri())
    out = page.locator("output")
    for value, expected in [("99","100"),("999","1,000")]:
        page.keyboard.press("Escape")
        page.keyboard.type(value)
        page.wait_for_timeout(300)
        page.keyboard.type("0")
        assert out.text_content() == ("990" if value=="99" else "9,990")
        assert out.locator("i").count()
        page.keyboard.press("Backspace")
        assert out.text_content() == value and out.locator("i").count()
        page.keyboard.type("+1=")
        assert out.text_content() == expected
        page.keyboard.type("-1=")
        assert out.text_content() == value
    page.keyboard.press("Escape")
    page.keyboard.type("1.00")
    assert out.text_content()=="1.00"
    page.keyboard.press("Escape")
    page.keyboard.type("12345678901234")
    page.wait_for_timeout(350)
    assert not out.locator("i").count()
    assert out.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.emulate_media(reduced_motion="reduce")
    page.keyboard.press("Backspace")
    assert not out.evaluate("el=>el.getAnimations({subtree:true}).length")
    print("PASS motion")
    browser.close()
