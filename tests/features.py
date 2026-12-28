"""UI integration with local fixture packages and intercepted public JSON."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os,json

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=b.new_page(locale="en-US",viewport={"width":1250,"height":840})
    p.set_default_timeout(3500)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    loc,click=p.locator,p.click
    def do(key,parent=""):
        click(f"{parent} [data-do={key}]")
    def shot(key):
        if os.getenv("SHOTS"): p.screenshot(path="../"+key+".png",animations="disabled")
    def mock(r,data):
        r.fulfill(json=data,headers={"Access-Control-Allow-Origin":"*"})
    rules=json.loads((root/"sdk/prompts/v4.json").read_text())
    rules['revision']+=1
    p.route("**/sdk/prompts/v4.json",lambda r:mock(r,rules))
    fetched=[]
    def network(r):
        fetched.append(r.request.url)
        mock(r,{'rate':5})
    p.route("https://example.org/data",network)
    p.goto((root/"dist/LingLong-Calc.html").as_uri())
    expect(loc('html')).to_have_attribute('lang','en')
    do("settings","aside")
    do("close","dialog")
    p.keyboard.type("1+2")
    p.keyboard.press("Enter")
    expect(loc('output')).to_have_text("3")
    expect(loc('dialog')).not_to_be_visible()
    do("settings","aside")
    click("dialog nav [data-id=ai]")
    expect(loc('#revision')).to_contain_text('GitHub')
    p.fill('#goal','Compute area')
    assert 'Compute area' in loc('#preview').input_value()
    shot("ai")
    doc=json.loads((root/'sdk/example.json').read_text())
    doc['network']=dict(mode="required",purpose="公开数据",purposeEn="Public number",url="https://example.org/data",ttl=60,path=["rate"],field="side")
    p.fill('#draftJSON',json.dumps(doc))
    do("validatePlugin")
    do("installDraft")
    do("accept")
    expect(loc('article .globe.required')).to_have_count(1)

    click('[data-do=layout][data-id=grid]')
    expect(loc('.cards .globe.required')).to_have_count(1)
    click("article .globe")
    expect(loc("dialog")).to_contain_text("Public number")
    do("close","dialog")
    do("open","article")
    expect(loc("#issue")).to_contain_text("Fresh data required")
    do("requestData")
    assert not fetched
    do("allowData")
    expect(loc(".results")).to_contain_text("25 m²")
    assert fetched==["https://example.org/data"]
    do("settings","aside")
    p.select_option("#language","zh")
    do("close","dialog")
    expect(loc(".results")).to_contain_text("25 m²")
    do("market","aside")
    do("marketMenu")
    with p.expect_file_chooser() as event:
        do("choose","dialog")
    event.value.set_files([str(x) for x in (root/'plugins').glob("*.llcalc")])
    do("accept")
    click("article [data-do=open][data-id=pythagoras]")
    do("example")
    p.select_option('.fields [data-unit=a]','mm')
    expect(loc('[data-field=a]')).to_have_value("30")
    p.select_option('.edge [data-unit=b]','in')
    expect(loc('.fields [data-unit=b]')).to_have_value("in")
    expect(loc(".results")).to_contain_text("6 cm²")
    p.select_option('.results [data-unit=area]','mm²')
    expect(loc(".results")).to_contain_text("600 mm²")
    p.select_option('.edge [data-unit=b]','cm')
    expect(loc('[data-field=b]')).to_have_value("4")
    do("settings","aside")
    p.select_option("#language","en")
    do("close","dialog")
    expect(loc('h2').first).to_have_text("Pythagorean theorem")
    expect(loc(".results")).to_contain_text("600 mm²")
    p.set_viewport_size(dict(width=375,height=795))
    shot("units")
    for w in (320,375,430):
        p.set_viewport_size(dict(width=w,height=750))
        do("toggle","header")
        do("settings","aside")
        click(".mobilePrefs [data-id=ai]")
        assert loc(".prefs section").evaluate("s=>s.scrollWidth<=s.clientWidth+1")
        do("close","dialog")
    assert not errors,errors
    b.close()
    print("Keyboard, languages, SDK, network consent and units passed")
