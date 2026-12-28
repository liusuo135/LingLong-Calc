"""Exercise API 2 through the user-facing importer, including the SDK drawing."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os

root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=browser.new_page(locale="zh-CN",viewport={"width":1280,"height":960})
    p.set_default_timeout(3500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.route("https://**/*",lambda r:r.abort())
    p.goto((root/"dist/LingLong-Calc.html").as_uri())
    click,loc=p.click,p.locator
    def do(key,parent=""):
        click(f"{parent} [data-do={key}]")
    def shot(name):
        if os.getenv("SHOTS"): p.screenshot(path="../"+name+".png",animations="disabled")
    def load(package=None):
        do("settings","aside")
        click("dialog nav [data-id=ai]")
        if package:
            p.fill("#draftJSON",(root/"plugins"/(package+".llcalc")).read_text())
            do("validatePlugin")
        else:
            p.fill("#draftJSON",(root/"plugins/example-resistor.llcalc").read_text())
            do("validatePlugin")
        do("installDraft")
        do("accept")
        id=package or "example-resistor"
        click("article [data-do=open][data-id="+id+"]")
        do("example")
    def narrow():
        p.set_viewport_size({"width":320,"height":800})
        assert p.evaluate('''[document.documentElement,document.querySelector(".box"),document.querySelector(".wrap")].every(e=>e.scrollWidth<=e.clientWidth+1)''')
    def wide():
        p.set_viewport_size({"width":1280,"height":960})
    load()
    expect(loc(".results")).to_contain_text("470 Ω")
    shot("bands")
    loc("#artboard svg rect").first.click()
    expect(loc("#value-a")).to_have_value("5")
    expect(loc(".results")).to_contain_text("570 Ω")
    loc(".swatches").last.locator("button").nth(2).click()
    expect(loc(".results")).to_contain_text("520 Ω")
    loc("select[data-unit=r]").select_option("kΩ")
    expect(loc("#artboard svg")).to_contain_text("0.52 kΩ")
    narrow()
    shot("narrow")
    click("#hidePlot")
    expect(loc("#artboard")).not_to_be_visible()
    p.fill("#value-a","2")
    click("#hidePlot")
    expect(loc("#artboard svg")).to_contain_text("0.22 kΩ")
    wide()
    load("amazon-ads")
    expect(loc("#reading")).to_have_text("20 %")
    shot("acos")
    p.fill("#goalValue","35")
    expect(loc("#value-cost")).to_have_value("175")
    expect(loc("#threshold")).to_contain_text("已超过")
    click("#book summary")
    def paste(text):
        loc('[data-cell="cost"]').first.evaluate('''(el,text)=>{
          const data=new DataTransfer();
          data.setData("text/plain",text);
          el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
        }''',text)
    paste("20\t100\t300\r\n90\t900\t1200")
    expect(loc("tfoot [data-result=acos]")).to_have_text("11")
    expect(loc("tfoot [data-result=profit]")).to_have_text("190")
    click("tr [data-pick='1']")
    expect(loc("#reading")).to_have_text("10 %")
    p.fill("#goalValue","20")
    expect(loc("tbody tr:last-child [data-cell=cost]")).to_have_value("180")
    p.fill("#value-margin","25")
    expect(loc("tfoot [data-result=profit]")).to_have_text("50")
    paste("35\tinvalid")
    expect(loc("#bookStatus")).not_to_be_empty()
    expect(loc("tfoot [data-result=profit]")).to_have_text("50")
    click("#cols")
    click("[data-column=roas]")
    expect(loc("[data-result=roas]")).to_have_count(0)
    click("#addRow")
    expect(loc("tbody tr")).to_have_count(3)
    click("[data-remove='2']")
    expect(loc("tbody tr")).to_have_count(2)
    narrow()
    loc("#book").scroll_into_view_if_needed()
    shot("sheet")
    wide()
    load("percent")
    expect(loc("#reading")).to_have_text("25 %")
    loc(".scale").click(position={"x":137,"y":205})
    expect(loc("#value-part")).to_have_value("50")
    p.select_option("[data-unit=ratio]","×")
    p.fill("#goalValue","0.7")
    expect(loc("#value-part")).to_have_value("70")
    p.fill("#value-total","0")
    p.fill("#goalValue","0.5")
    expect(loc("#value-part")).to_have_value("70")
    assert not errors,errors
    browser.close()
    print("Interactive drawing, charts, units and worksheet passed")
