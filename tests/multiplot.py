"""Import a synthetic margin calculator. No catalog or remote calls required."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

root=Path(__file__).resolve().parents[1]
def fixture():
    data=json.loads((root/'plugins/percent.llcalc').read_text())
    data["id"]="test-plots"
    data["inputs"][0]["label"]="售价"
    data["inputs"][1]["label"]="成本"
    data["outputs"][0].update(label="利润率",expr=["-",0.89,["/","total","part"]])
    data["en"]["labels"]=["Price","Cost","Margin"]
    data["tests"]=[{"in":{"part":50,"total":21},"out":{"ratio":0.47}}]
    gauge=dict(kind="gauge",value="ratio",write="part",inverse=["/","total",["-",0.89,"ratio"]],max=1)
    drawing=dict(kind="drawing",width=300,height=170,layers=[
        dict(shape="polygon",args=[10,10,290,10,240,60,60,60],fill="#3085FA",edit="total"),
        dict(shape="rect",args=[60,66,0,30],fill="#13B870",bind=dict(field="ratio",index=2,scale=180,offset=0)),
        dict(shape="text",args=[10,130],text="利润率",en="Margin",field="ratio")])
    data["visual"]=dict(kind="group",items=[gauge,drawing,dict(gauge,kind="ring")])
    return data

def conditional():
    data=fixture()
    data['id']='test-switch'
    data['visual']=data['visual']['items'][1]
    data['inputs'][0].update(expr=["/","total",["-",0.89,["/","target",100]]],solveWhen="auto")
    data['inputs'][:0]=[dict(id='auto',label='切换',fixed='toggle',unit='',control=dict(kind='switch',initial=0)),
                        dict(id='target',label='目标',fixed='points',unit='',min=0,max=90,control=dict(kind='range',initial=19))]
    data['en']['labels'][:0]=['Auto','Target']
    del data['layout']
    return data

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for width,lang in [(390,'zh-CN'),(1280,'en-US')]:
            p=b.new_page(locale=lang,viewport=dict(width=width,height=800),is_mobile=width<760,has_touch=width<760)
            p.set_default_timeout(3500)
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(os.getenv("TEST_HOST") or (root/'dist/LingLong-Calc.html').as_uri())
            click,loc=p.click,p.locator
            if width<760:click("header [data-do=toggle]")
            with p.expect_file_chooser() as picked:
                click("aside [data-do=choose]")
            assert not picked.value.element.get_attribute("accept")
            picked.value.set_files([dict(name=d["id"]+".llcalc",mimeType="",buffer=json.dumps(d).encode())
                                    for d in [fixture(),conditional()]])
            click("dialog [data-do=accept]")
            click("article [data-do=open][data-id=test-plots]")
            click("[data-do=example]")
            expect(loc('#plotGroup [data-plot]')).to_have_count(3)
            expect(loc('[data-part=artboard] text')).to_contain_text('利润率' if width<760 else 'Margin')
            assert loc("#page").evaluate("n=>n.scrollWidth<=n.clientWidth+1")
            goals=loc("[data-part=goalValue]")
            goals.first.fill("33.48")
            expect(loc("#value-part")).to_have_value("37.82")
            expect(loc(".exactInput")).to_contain_text("37.824")
            expect(goals.last).to_have_value("33.48")
            expect(loc('[data-part=artboard] text')).to_contain_text("33.48")
            expect(loc('#issue')).to_be_empty()
            goals.last.fill("89")
            expect(loc("#value-part")).to_have_value("37.82")
            expect(loc('[data-part=targetHint]').last).to_contain_text("检查" if width<760 else "Check")
            goals.last.fill("19")
            expect(loc("#value-part")).to_have_value("30")
            expect(goals.first).to_have_value("19")
            click('#hidePlot')
            expect(loc('#plotGroup')).not_to_be_visible()
            click('#hidePlot')
            click('[data-part=artboard] polygon')
            expect(loc('#value-total')).to_be_focused()
            if width<760:click("header [data-do=toggle]")
            click("aside [data-do=market]")
            click(".shopTabs [data-id=local]")
            click("article [data-do=open][data-id=test-switch]")
            p.fill("#value-part","50")
            p.fill("#value-total","21")
            click("#control-auto")
            expect(loc("#value-part")).not_to_be_editable()
            expect(loc("#value-part")).to_have_attribute("placeholder","30")
            expect(loc('#issue')).to_be_empty()
            click("#control-auto")
            expect(loc("#value-part")).to_have_value("50")
            expect(loc(".results")).to_contain_text("47 %")
            assert not errors,errors
            print("Multi-plot, target round-trip and switch restore OK",width)
            p.close()
        b.close()
