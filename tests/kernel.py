"""Independent synthetic controls, cache refresh, preference and offline tests."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
catalog=json.loads((root/'dist/index.json').read_text())
d=json.loads((root/'sdk/example.json').read_text())
def field(id,kind,**control):
    return dict(id=id,label=id,unit="",fixed="test",control=dict(kind=kind,**control))
opts=[dict(label=n,en=n) for n in ("EUR","JPY")]
fields=[field("currency","select",options=opts,remember=True,initial=0),field("tax","switch",initial=0),
        dict(field("amount","range",initial=40,upper=100),min=0,max=100,unitFrom="currency"),
        field("rate","stepper",visible="tax",initial=2)]
for k in ["radio","segments","search","multi","text","time","date","color"]:
    fields.append(field("test"+k,k,**(dict(options=opts) if k in ["radio","segments","search","multi"] else {})))
d.update(api=3,id="test-platform",inputs=fields,visual=dict(kind="none",reason="control QA"),
    outputs=[dict(id="result",label="result",unit="",fixed="test",unitFrom="currency",expr=["if","tax",["+","amount","rate"],"amount"])],
    tests=[{"in":dict(currency=0,amount=40,tax=0),"out":dict(result=40)}],
    layout=dict(kind="stack",children=[dict(kind="grid",children=[f["id"] for f in fields[:4]]),"@results",
      dict(kind="fold",title="More",en="More",children=[f["id"] for f in fields[4:]])]))
d['en']['labels']=[f['id'] for f in fields]+['Result']
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=b.new_page(locale="en-US",viewport={"width":1280,"height":840})
    p.set_default_timeout(3000)
    errors=[];calls=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def serve(r):
        if r.request.url.endswith('/index.json'):
            calls.append(r.request.url)
            r.fulfill(json=catalog,headers={"Access-Control-Allow-Origin":"*"})
        else:r.abort()
    p.route('https://raw.githubusercontent.com/**',serve)
    p.goto((root/'dist/LingLong-Calc.html').as_uri())
    loc,click=p.locator,p.click
    def action(k,scope=""):click(scope+" [data-do="+k+"]")
    action("market","aside")
    assert not calls
    action("officialFeed")
    expect(loc("article")).to_have_count(4)
    catalog['registry']['groups']['工程']['children']['电子']['children']['新分类']={"id":"new.qa","en":"Future","icon":"business"}
    action("home","aside");action("market","aside")
    click('[data-id=工程][data-do=category]')
    click('[data-id="工程/电子"]')
    expect(loc('[data-id="工程/电子/新分类"]')).to_be_visible()
    assert len(calls)==2
    catalog['registry']['icons']['business']='bad'
    action("market","aside")
    p.wait_for_timeout(200)
    p.fill("#filter","Future")
    expect(loc('[data-id="工程/电子/新分类"]')).to_be_visible()
    action("settings","aside");click("dialog nav [data-id=ai]")
    assert "github.com" in loc("#preview").input_value() and "example-resistor" not in loc("#preview").input_value()
    p.fill("#draftJSON",json.dumps(d));action("validatePlugin");action("installDraft");action("accept")
    action("open","article")
    expect(loc(".results")).to_contain_text("40 EUR")
    expect(loc("#value-rate")).not_to_be_visible()
    p.select_option("#control-currency","1")
    click("#control-tax")
    expect(loc(".results")).to_contain_text("42 JPY")
    p.fill("#value-rate","6")
    expect(loc(".results")).to_contain_text("46 JPY")
    click(".ll-fold summary")
    p.fill("#control-testdate","2026-12-28")
    p.fill("#control-testtime","12:13:14")
    p.fill("#control-testtext","private note")
    p.set_viewport_size({"width":320,"height":800})
    assert loc(".box").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    before=len(calls)
    with p.expect_response("**/index.json"):
        p.reload()
    assert len(calls)==before+1
    with p.expect_response("**/index.json"):
        p.evaluate("window.dispatchEvent(new Event('online'))")
    click("header [data-do=toggle]")
    click("aside [data-id=test-platform]:visible")
    expect(loc(".results")).to_contain_text("40 JPY")
    assert not errors,errors
    print('Registry refresh, controls, linked units, fold and local preferences passed')
    b.close()
