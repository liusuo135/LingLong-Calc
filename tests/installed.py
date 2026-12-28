"""Installed management with a synthetic update, a pinned plugin and a local import."""
import hashlib,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
dist=root/"dist"
original=json.loads((dist/"index.json").read_text())
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width,lang in [(1280,"zh-CN"),(375,"zh-CN"),(320,"en-US")]:
        page=browser.new_page(viewport=dict(width=width,height=800),locale=lang,
                              color_scheme="dark" if width!=375 else "light")
        page.set_default_timeout(4000)
        errors,downloads=[],[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        feed=json.loads(json.dumps(original))
        packages={p.stem:p.read_bytes() for p in (dist/"packages").glob("*.llcalc")}
        def serve(r):
            headers={"Access-Control-Allow-Origin":"*"}
            if r.request.url.endswith("/index.json"):
                r.fulfill(json=feed,headers=headers)
            else:
                key=Path(r.request.url).stem
                downloads.append(key)
                r.fulfill(body=packages[key],headers=headers)
        page.route("https://raw.githubusercontent.com/**",serve)
        url=(dist/"LingLong-Calc.html").as_uri()
        page.goto(url)
        loc,click=page.locator,page.click
        def do(action,scope=""):
            click(scope+" [data-do="+action+"]")
        def market():
            if width<760:do("toggle","header")
            do("market","aside")
        def local():
            click('.shopTabs [data-id=local]')
        def select_all():
            do("multi")
            loc(".batch input").check()
        def action(op):
            return loc(f'#tray .management [data-id={op}]')
        def count(op,n):
            expect(action(op).locator('b')).to_have_text(str(n))
            assert action(op).is_enabled()==bool(n)
        def fits():
            assert loc("#page").evaluate("n=>n.scrollWidth<=n.clientWidth+1")
            assert loc(".management button").evaluate_all("a=>a.every(b=>b.scrollWidth<=b.clientWidth+1)")
        market()
        do("officialFeed")
        expect(loc("article")).to_have_count(4)
        select_all()
        do("batch")
        expect(loc("#jobs .done")).to_have_count(4)
        do("close","dialog")
        local()
        click('article [data-id=percent][data-do=detail]')
        page.select_option("#policy","3")
        do("close","dialog")
        click('article [data-id=pythagoras][data-do=detail]')
        do("disable","dialog")
        # Local-only packages must remain selectable even after losing the feed.
        with page.expect_file_chooser() as chooser:
            if width<760:do("toggle","header")
            do("choose","aside")
        assert not chooser.value.element.get_attribute("accept")
        chooser.value.set_files(str(root/"sdk/example.json"))
        do("accept","dialog")
        expect(loc('article')).to_have_count(5)
        expect(loc('.statusGroup').first).to_have_attribute('data-status','disabled')
        expect(loc('.statusGroup .tile.inactive')).to_have_count(1)
        click('[data-do=foldStatus][data-id=disabled]')
        expect(loc('article')).to_have_count(4)
        click('[data-do=foldStatus][data-id=disabled]')
        do("multi")
        loc('[data-status=disabled] .statusHead input').check()
        count("enable",1)
        count("disable",0)
        do("multi")
        for entry in feed["items"]:
            key=entry["id"]
            if key=="example-resistor":continue
            pkg=json.loads(packages[key])
            pkg['version']=entry['version']='1.5.0'
            packages[key]=raw=json.dumps(pkg,ensure_ascii=False).encode()
            entry.update(size=len(raw),sha256=hashlib.sha256(raw).hexdigest())
        feed["items"]=[x for x in feed["items"] if x["id"]!="example-resistor"]
        do("marketMenu")
        do("refresh","dialog")
        expect(loc("article [data-do=update]")).to_have_count(2)
        expect(loc(".shopTabs [data-id=updates]")).to_contain_text("2")
        downloads.clear()
        select_all()
        for op,n in dict(enable=1,disable=4,remove=5,update=2).items():count(op,n)
        fits()
        if os.getenv("SHOTS"):page.screenshot(path=f"../manage{width}.png")
        page.fill("#filter","pythagoras")
        expect(loc("article")).to_have_count(1)
        loc(".batch input").uncheck()
        count("remove",4)
        count("enable",0)
        loc(".batch input").check()
        page.fill("#filter","")
        do("review","#tray")
        expect(loc("#review .job")).to_have_count(5)
        do("close","dialog")
        if width>760:
            click('[data-do=layout][data-id=grid]')
            fits()
            expect(loc('.cards article input:checked')).to_have_count(5)
        action("update").click()
        expect(loc("#jobs .done")).to_have_count(4)
        expect(loc("#jobs")).to_contain_text("1.5.0")
        expect(loc("article [data-do=update]")).to_have_count(0)
        assert sorted(downloads)==["amazon-ads","pythagoras"]
        do("close","dialog")
        expect(loc('article [data-id=pythagoras][data-do=enable]')).to_have_count(1)
        page.context.set_offline(True)
        select_all()
        action("enable").click()
        expect(loc('article [data-do=open]')).to_have_count(5)
        click('article [data-id=percent][data-do=open]')
        market()
        local()
        select_all()
        action("disable").click()
        expect(loc('.localConfirm [data-target]')).to_have_count(5)
        do("confirmLocal","dialog")
        expect(loc("dialog")).not_to_be_visible()
        expect(loc("article [data-do=enable]")).to_have_count(5)
        expect(loc("#rail .sheet")).to_have_count(1)
        do("multi")
        click('article [data-id=example-square]')
        click('article [data-id=example-resistor]')
        page.fill("#filter","pythagoras")
        action("remove").click()
        expect(loc(".localConfirm [data-target]")).to_have_count(2)
        do("close",".localConfirm")
        count("remove",2)
        action("remove").click()
        do("confirmLocal","dialog")
        expect(loc("dialog")).not_to_be_visible()
        page.fill("#filter","")
        expect(loc("article")).to_have_count(3)
        page.reload()
        market()
        local()
        expect(loc("article [data-do=enable]")).to_have_count(3)
        select_all()
        count("enable",3)
        count("disable",0)
        count("update",0)
        action("remove").click()
        do("confirmLocal","dialog")
        expect(loc("dialog")).not_to_be_visible()
        expect(loc("article")).to_have_count(0)
        assert not errors,errors
        print("Installed management OK",width,flush=True)
        page.close()
    browser.close()
