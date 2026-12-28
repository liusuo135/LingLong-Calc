"""Run after node tools/build.mjs with Python Playwright and Chromium."""
import os
import json
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = (Path(__file__).resolve().parents[1] / 'dist/LingLong-Calc.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(locale="zh-CN",viewport=dict(width=1280, height=820), color_scheme="dark")
    page.set_default_timeout(2500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    market = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/main/dist/"
    dist = Path(__file__).resolve().parents[1] / 'dist'
    fetched = []

    def fixture(route):
        name = route.request.url.removeprefix(market)
        assert name in ("index.json", "packages/pythagoras.llcalc")
        fetched.append(name)
        route.fulfill(body=(dist / name).read_bytes(), headers={"Access-Control-Allow-Origin": "*"})
    page.route(market + "**", fixture)
    el = page.locator
    click = page.click
    def theme(mode):
        expect(el('html')).to_have_attribute('data-theme', mode)
    def fits():
        assert page.eval_on_selector('#page', 'p => p.scrollWidth <= p.clientWidth')
    page.goto(url)
    theme('dark')
    page.emulate_media(color_scheme="light")
    theme("light")
    click('aside [data-id=dark]')
    theme("dark")
    page.evaluate("""async () => { const db = await new Promise(resolve => { const r = indexedDB.open("linglong-calc-1"+location.pathname); r.onsuccess=()=>resolve(r.result) }); await new Promise(resolve => {db.transaction("prefs").oncomplete=resolve}); db.close(); }""")
    page.reload()
    theme("dark")
    click('.nav[data-do=settings]')
    click('dialog [data-id=system]')
    theme("light")
    click('[data-do=close]')
    click('.nav[data-do=market]')
    assert not fetched
    click('[data-do=officialFeed]')
    expect(el('article')).to_have_count(3)
    assert fetched == ["index.json"]
    click('[data-id="数学"]')
    expect(el('article')).to_have_count(2)
    click('[data-do=tab][data-id=categories]')
    click('[data-id="数学"]')
    click('[data-id="数学/几何学"]')
    click('[data-id="数学/几何学/平面几何"]')
    expect(el('article')).to_have_count(1)
    click('[data-do=marketMenu]')
    click('[data-do=wizard]')
    click('[data-do=preset][data-id="3"]')
    el('#listing [aria-label=百分比计算]').check()
    assert el('#listing [aria-label=数学]').evaluate('n => n.indeterminate')
    page.fill('#filter','勾股')
    expect(el('.batch')).to_contain_text('含隐藏 1')
    expect(el('#listing details')).to_have_count(3)
    click('[data-do=tab][data-id=browse]')
    click('[data-do=layout][data-id=grid]')
    click('[data-do=install][data-id=pythagoras]')
    click('article [data-do=open]')
    assert fetched == ["index.json", "packages/pythagoras.llcalc"]
    page.unroute(market + "**")
    page.context.set_offline(True)
    a,b,c = [el('[data-edge='+i+']') for i in 'abc']
    a.fill('3')
    page.fill('[data-field=b]', '4')
    expect(el('[data-field=a]')).to_have_value('3')
    expect(b).to_have_value('4')
    expect(c).to_have_value('')
    expect(el('.edge-c .measure')).to_have_text('= 5')
    expect(el('.results')).to_contain_text('6 cm²')
    c.fill('6')
    expect(el('#issue')).to_contain_text('矛盾')
    a.fill('')
    expect(el('.edge-a .measure')).to_have_text('≈ 4.47')
    expect(el('.results')).to_contain_text('≈ 4.472136 cm')
    el('.results summary').first.click()
    expect(el('.results')).to_contain_text('4.47213595499958')
    for width in (320, 375, 1024, 1280):
        page.set_viewport_size(dict(width=width, height=810))
        fits()
        assert el('.edge-a').evaluate('n => n.scrollWidth <= n.clientWidth')
    a.fill('3')
    b.fill('')
    c.fill('5')
    expect(el('.edge-b .measure')).to_have_text('= 4')
    click('[data-do=reset]')
    a.press_sequentially("1.25")
    expect(el('[data-field=a]')).to_have_value('1.25')
    click('[data-do=example]')
    for w in (1024, 768, 415, 390, 375, 320):
        page.set_viewport_size(dict(width=w, height=840))
        fits()
    page.emulate_media(color_scheme="dark")
    theme('dark')
    page.evaluate("""async () => { const db = await new Promise(resolve => { const r = indexedDB.open("linglong-calc-1"+location.pathname); r.onsuccess=()=>resolve(r.result) }); await new Promise(resolve => {db.transaction("prefs").oncomplete=resolve}); db.close(); }""")
    page.reload()
    click('header [data-do=toggle]')
    click('aside [data-section=installed] [data-id=pythagoras]')
    expect(a).to_have_value('')
    click('header [data-do=toggle]')
    click('.nav[data-do=market]')
    fits()
    click('[data-do=tab][data-id=categories]')
    fits()
    page.set_viewport_size(dict(width=1280, height=820))
    click('.nav[data-do=settings]')
    click('dialog nav [data-id=files]')
    with page.expect_download() as backup:
        click('[data-do=backup]')
    data = json.loads(backup.value.path().read_text())
    assert data["theme"] == "system" and "history" not in data
    with page.expect_download() as portable:
        click('[data-do=portable]')
    click('dialog nav [data-id=look]')
    click('dialog [data-id=light]')
    theme("light")
    click('dialog nav [data-id=files]')
    with page.expect_file_chooser() as picker:
        click('dialog [data-do=choose]')
    picker.value.set_files(dict(name="backup.json", mimeType="application/json",
                                buffer=json.dumps(data).encode()))
    click('[data-do=accept]')
    theme("dark")
    with TemporaryDirectory() as tmp:
        copy = Path(tmp) / 'portable.html'
        portable.value.save_as(copy)
        page.goto(copy.as_uri())
        theme('dark')
        page.emulate_media(color_scheme='light')
        theme('light')
        click('aside [data-section=installed] [data-id=pythagoras]')
        a.fill("3")
        b.fill("4")
        expect(el('.edge-c .measure')).to_have_text('= 5')
    assert not errors, errors
    browser.close()
    print('Standard UI checks passed')
