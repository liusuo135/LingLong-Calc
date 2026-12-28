"""Run against the single-file build, without contacting external services."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
table = json.loads((root / "sdk/categories.json").read_text())
expected = {a + "/" + b for a,v in table.items() for b in v["children"]}
catalog = json.loads((root / "dist/index.json").read_text())
rules = json.loads((root / "sdk/prompts/v4.json").read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for locale, width in [("zh-CN",375),("en-US",320),("zh-CN",1250)]:
        p = browser.new_page(locale=locale, viewport=dict(width=width,height=760),
                             color_scheme="dark" if width==320 else "light")
        errors,requests=[],[]
        p.set_default_timeout(3500)
        p.on('pageerror',lambda e:errors.append(str(e)))
        def intercept(route):
            requests.append(route.request.url)
            route.fulfill(json=rules if 'prompts' in requests[-1] else catalog,
                          headers={"Access-Control-Allow-Origin":"*"})
        p.route("https://raw.githubusercontent.com/**",intercept)
        p.goto((root/'dist/LingLong-Calc.html').as_uri())
        loc,click=p.locator,p.click
        def category(path):
            click(f'[data-do=category][data-id="{path}"]')
        def shot(label):
            if os.getenv("SHOTS"):
                p.screenshot(path=f"../{label}{width}.png",animations="disabled")
        def fits():
            assert loc("#page").evaluate("s=>s.scrollWidth<=s.clientWidth+1")
            assert loc("#categories button span").evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=e.parentElement.getBoundingClientRect().right+1)")
        if width<760: click('header [data-do=toggle]')
        click('aside [data-do=market]')
        expect(loc(".shopTabs button").first).to_have_attribute("data-id","categories")
        assert loc('.shelves button').count()==len(table)
        assert all(x.startswith("0 ") for x in loc(".shelves small").all_text_contents())
        assert not requests
        fits()
        shot("grid")
        click('[data-do=layout][data-id=list]')
        paths=loc('.subcats button').evaluate_all("els=>els.map(e=>e.dataset.id)")
        assert len(paths)==len(expected) and set(paths)==expected
        fits()
        shot("list")
        category("其他/自定义")
        category("")
        assert loc("#page").evaluate("e=>e.scrollTop>0")
        p.fill("#filter","微积分" if locale=="en-US" else "calculus")
        expect(loc('.categoryRows button')).to_have_count(1)
        category("数学/微积分")
        expect(loc('#filter')).to_have_value("")
        expect(loc('.zeroCategory')).to_be_visible()
        assert not requests
        shot("empty")
        click('[data-do=categoryDraft]')
        assert '数学/微积分' in loc('#goal').input_value()
        assert '数学/微积分' in loc('#preview').input_value()
        click('dialog [data-do=close]')
        category("数学")
        expect(loc(".categoryRows button")).to_have_count(len(table["数学"]["children"]))
        category("")
        click('[data-do=layout][data-id=grid]')
        click('[data-do=officialFeed]')
        expect(loc("article")).to_have_count(4)
        click('[data-do=tab][data-id=browse]')
        expect(loc(".chips button")).to_have_count(4)
        click('[data-do=tab][data-id=categories]')
        expect(loc('.shelves [data-id=数学] small')).to_contain_text("2 ")
        expect(loc('.shelves [data-id=商业] small')).to_contain_text("1 ")
        category("物理")
        category("物理/力学")
        expect(loc('.zeroCategory')).to_be_visible()
        expect(loc('article')).to_have_count(0)
        category("")
        p.fill("#filter","ACOS")
        expect(loc('article')).to_have_count(1)
        expect(loc('.shelves')).to_have_count(0)
        p.fill("#filter","")
        category("数学")
        category("数学/几何学")
        category("数学/几何学/平面几何")
        expect(loc("article")).to_have_count(1)
        if width<760: click('header [data-do=toggle]')
        click('aside [data-do=search]')
        p.fill("#global","ACOS")
        expect(loc("#matches .line")).to_have_count(1)
        assert not errors,errors
        p.close()
    browser.close()
    print("Full categories, empty paths, AI handoff, search and market counts passed")
