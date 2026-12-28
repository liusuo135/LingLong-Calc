"""Exercise a delayed download, duplicate paths and an oversized ranking offline."""
import hashlib,json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]/"dist"
feed=json.loads((root/"index.json").read_text())
packages={p.stem:p.read_bytes() for p in (root/"packages").glob("*.llcalc")}
entry=next(p for p in feed["items"] if p["id"]=="percent")
pkg=json.loads(packages["percent"])
pkg["paths"].append("数学/几何学/平面几何")
packages["percent"]=raw=json.dumps(pkg,ensure_ascii=False).encode()
entry.update(paths=pkg["paths"],size=len(raw),sha256=hashlib.sha256(raw).hexdigest())
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=b.new_page(locale="zh-CN",viewport=dict(width=1300,height=820),color_scheme="dark")
    p.set_default_timeout(5000)
    requests,held,errors=[],[],[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    headers={"Access-Control-Allow-Origin":"*"}
    def serve(r):
        if r.request.url.endswith("index.json"):
            r.fulfill(json=feed,headers=headers)
            return
        key=Path(r.request.url).stem
        requests.append(key)
        if len(requests)==1:held.append(r)
        else:r.fulfill(body=packages[key],headers=headers)
    p.route("https://raw.githubusercontent.com/**",serve)
    p.goto((root/"LingLong-Calc.html").as_uri())
    loc=p.locator
    def do(action,scope=""):
        loc(scope+" [data-do="+action+"]").first.click()
    do("market","aside")
    do("officialFeed")
    expect(loc("article")).to_have_count(4)
    do("multi")
    loc(".shelves input[aria-label=数学]").check()
    expect(loc(".batch")).to_contain_text("待安装 2")
    do("review")
    expect(loc("#review .job")).to_have_count(2)
    do("batch","dialog")
    expect(loc("#jobs .waiting")).to_have_count(1)
    expect(loc("#jobs .fetching")).to_have_count(1)
    do("cancelJob","dialog")
    expect(loc("#jobs .cancelled")).to_have_count(1)
    do("close","dialog")
    do("install","article")
    do("queue","header")
    expect(loc("#jobs .waiting")).to_have_count(1)
    assert len(requests)==1
    do("close","dialog")
    do("home","aside")
    held[0].fulfill(body=packages[requests[0]],headers=headers)
    expect(loc("aside .item")).to_have_count(2)
    expect(loc("output")).to_be_visible()
    assert len(set(requests))==len(requests)==2
    do("settings","aside")
    p.click('dialog nav [data-id=desk]')
    p.select_option("#grouping","3")
    do("close","dialog")
    expect(loc('aside [data-section="cat:数学/基础数学/百分比"]')).to_have_count(1)
    for i in range(12):
        key="extra-"+str(i)
        feed["items"].append(dict(entry,id=key,name="额外插件"+str(i)))
        feed["releases"][key]=dict(first="2026-12-28",updated="2026-12-28",order=10+i,updateOrder=30-i)
    do("market","aside")
    expect(loc("article")).to_have_count(16)
    do("queue","header")
    expect(loc("#jobs .done")).to_have_count(2)
    do("clearJobs")
    expect(loc("#jobs .job")).to_have_count(0)
    do("close","dialog")
    p.click('[data-do=tab][data-id=browse]')
    expect(loc(".ranks article")).to_have_count(20)
    for section,item in zip(["first","last"],["extra-11","extra-0"]):
        expect(getattr(loc(".ranks section"),section).locator(".product").first).to_have_attribute("data-id",item)
    p.fill("#filter","额外插件")
    expect(loc("article")).to_have_count(12)
    assert not errors,errors
    b.close()
    print("Queue, cancellation, duplicate paths, workspace and Top 10 passed")
