"""Exercise install, offline launch, failed and successful upgrades, and removal."""
import base64
import hashlib
import io
import zipfile
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/rebuild/market/"


# In-memory test catalog, independent of published plugins.
ICON = "M4 12L12 4L20 12L12 20Z"
ENTRY = b"""<html data-theme="light"><script>
window.firstTheme=document.documentElement.dataset.theme;
addEventListener("message",e=>{
  if(e.data?.type==="init") requestAnimationFrame(()=>{
    document.body.style.background=e.data.theme==="dark"?"#141719":"#f6f7f9";
  });
});
</script><body style="background:white"><output>ready</output>"""
META = dict(id="fixture", icon=ICON, category="math.arithmetic.percentages",
            name={"zh":"测试工具","en":"Test tool"}, author="Tests",
            description={"zh":"安装测试","en":"Installation test"},
            platforms=["desktop","mobile"], version="1.0.0")
INDEX = dict(items=[dict(id=META["id"], category=META["category"],
                         manifest="plugins/fixture/manifest.json", entry="plugins/fixture/index.html",
                         first="2026-12-30", updated="2026-12-30")])


def check(browser, width):
    mobile = width < 760
    page = browser.new_page(viewport={"width": width, "height": 840}, has_touch=mobile,
                            locale="en" if mobile else "zh-CN", reduced_motion="reduce")
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    version, corrupt, offline = "1.0.0", False, False
    entries = []
    wasm = bytes.fromhex("0061736d01000000")
    page.add_init_script("""if (window !== top) addEventListener('message',e=>{
      if(e.data?.type !== 'init') return;
      window.env = e.data;
      const port = e.ports[0];
      port.addEventListener('message',async ({data})=>{
        if(data.type==='environment') window.env = {...env,...data};
        if(data.requestId===7) window.wasmReady = !!await WebAssembly.compile(data.value);
        if(data.requestId===8) window.denied = data.error;
      });
      port.start();
      port.postMessage({type:'resource',key:'bin/test.wasm',requestId:7});
      port.postMessage({type:'capability',key:'network',requestId:8});
    })""")

    labels = json.loads((ROOT / "market/capabilities.json").read_text())
    caps = [k for k,v in labels.items() if v["group"] == "capability"]
    files = {"index.json": json.dumps(INDEX).encode(), "plugins/fixture/index.html": ENTRY,
             "plugins/fixture/bin/test.wasm": wasm}

    def respond(route):
        path = route.request.url[len(BASE):]
        if offline:
            return route.abort()
        if path == "plugins/fixture/manifest.json":
            data = json.dumps(dict(META, version=version, capabilities=caps, permissionDemo=True,
                sha256=hashlib.sha256(ENTRY).hexdigest(),
                resources={"bin/test.wasm":hashlib.sha256(wasm).hexdigest()})).encode()
        else:
            data = files[path] if path in files else (ROOT / "market" / path).read_bytes()
        if path.endswith("index.html"):
            entries.append(path)
            if corrupt:
                data += b"!"
        route.fulfill(body=data, headers={"Access-Control-Allow-Origin": "*"})

    page.route(BASE+"**", respond)
    page.goto((ROOT / "dist/LingLong-Calc.html").as_uri())
    loc = page.locator

    def click(action, key="", parent=""):
        sel = f'[data-id="{key}"]' if key else ""
        target = loc(f'{parent} [data-do="{action}"]{sel}').filter(visible=True).first
        target.tap() if mobile else target.click()

    def market():
        if mobile:
            click("toggle", parent="header")
        click("market", parent="aside")

    def sizes():
        return loc(".products article, .products .tile, .productText").evaluate_all(
            "els=>els.map(e=>[e.offsetWidth,e.offsetHeight])")

    market()
    click("tab","browse")
    loc(".products article").first.wait_for()
    assert loc(".products .tile path").first.get_attribute("d") == ICON
    click("filterOptions")
    loc("#filterOptions").wait_for()
    assert loc(".filterGrid label").count() == len(labels)
    assert loc('.filterGrid label:has(input[value="speaker"])').inner_text() == ("Audio playback" if mobile else "声音播放")
    for key in ("desktop", "mobile", "microphone", "speaker"):
        loc(f'.filterGrid input[value="{key}"]').check()
    click("applyOptions")
    assert loc(".filterButton b").inner_text() == "4"
    assert loc(".products article").count()
    click("filterOptions")
    click("clearOptions")
    click("filterOptions")
    loc('#filterOptions input[value=":offline"]').check()
    click("applyOptions")
    assert not loc(".products article").count()
    click("clearOptions")
    normal = sizes()
    click("multi")
    assert sizes() == normal, (normal, sizes())
    click("multi")
    click("tab","categories")
    click("multi")
    math = loc('.choice:has([data-id="math"]) input:enabled')
    math.check()
    click("tab","browse")
    if mobile:
        click("timeline","updated")
    assert loc('.products input:checked').count() == (1 if mobile else 2)
    click("tab","categories")
    assert math.is_checked()
    click("multi")
    for key in ["math", "math.arithmetic", "math.arithmetic.percentages"]:
        click("category", key, ".shelves")
    click("permissions")
    assert loc("dialog .permissionRow").count() == len(caps)
    click("close")
    assert not entries
    click("install")
    loc(".products [data-do=openPackage]").wait_for()
    assert len(entries) == 1
    click("packageDetail")
    click("favorite",parent="dialog")
    click("favoriteNew")
    loc("#folderName").fill("11")
    assert loc("[data-do=saveFolder]").bounding_box()["y"] > loc("#folderName").bounding_box()["y"] + loc("#folderName").bounding_box()["height"]
    click("saveFolder")
    if mobile:
        click("toggle", parent="header")
    click("settings",parent="aside")
    click("panel","desk",parent="dialog")
    loc("#resume").check()
    click("close")
    page.emulate_media(color_scheme="dark" if mobile else "light")
    page.evaluate("""() => new MutationObserver(()=>{
      const frame=document.querySelector('iframe');
      if(frame && !window.bootStyle) window.bootStyle=[frame.style.opacity,getComputedStyle(frame).backgroundColor];
    }).observe(document.body,{childList:true,subtree:true})""")
    click("openPackage",parent=".products")
    page.frame_locator("iframe").locator("output").wait_for()
    page.wait_for_selector("iframe:not([style*='opacity'])")
    bg = "rgb(20, 23, 25)" if mobile else "rgb(246, 247, 249)"
    assert page.evaluate("bootStyle") == ["0",bg]
    assert page.frames[-1].evaluate("[firstTheme,getComputedStyle(document.body).backgroundColor]") == ["dark" if mobile else "light",bg]
    assert page.frame_locator("iframe").locator("output").inner_text() == "ready"
    result = page.frame_locator("iframe").locator("output")
    page.emulate_media(reduced_motion="no-preference")
    assert result.evaluate("""el=>{
      const show = window.LingLong.numberFlow;
      show(el,999);
      const ones = el.firstElementChild.children[2];
      for (const v of ["1,000.00",999,-1,"1,234.5","-10.05",100,"-258.78"]) {
        show(el,v);
        const index = String(v).split(".")[0].length-1;
        if(el.firstElementChild.children[index]!==ones || el.textContent!==String(v)) return false;
      }
      for (const v of [999,"1,000.00",999,-1,100,"-258.78"]) {
        show(el,v);
        if (el.textContent!==String(v) || el.querySelector('i[data-glyph="-"]')) return false;
      }
      return el.getAnimations({subtree:true}).length>0;
    }""")
    page.wait_for_timeout(350)
    assert result.inner_text() == "-258.78" and not result.locator("i").count()
    assert result.evaluate("""async el=>{
      const show = window.LingLong.numberFlow;
      show(el,"40.01");
      show(el,"40.02");
      show(el,"40.03");
      const digit = el.querySelector(".ll-number-flow > span");
      for(let i=0;i<40;i++){
        const v=(40+i/100).toFixed(2);
        show(el,v);
        if(el.textContent!==v || digit!==el.querySelector(".ll-number-flow > span")) return false;
        if([...el.querySelectorAll(".ll-number-flow > span")].some(n=>+getComputedStyle(n).opacity<.95)) return false;
        await new Promise(requestAnimationFrame);
      }
      return el.getAnimations({subtree:true}).length<=5 && !el.querySelector("i");
    }""")
    page.emulate_media(reduced_motion="reduce")
    assert result.evaluate("""el=>{
      window.LingLong.numberFlow(el,"1.00");
      return el.textContent==="1.00" && !el.getAnimations({subtree:true}).length;
    }""")
    # A fixed currency prefix and percent suffix must remain outside the scroller.
    assert result.evaluate("""async el=>{
      const row=document.createElement("div");
      row.style.cssText="display:flex;width:220px;font:48px monospace;align-items:baseline";
      row.innerHTML='<span style="flex:none;font-size:20px">$</span><span></span><span style="flex:none;font-size:20px">%</span>';
      el.after(row);
      const box=row.children[1], value="-112,920.00", show=window.LingLong.numberFlow;
      const settle=()=>new Promise(r=>setTimeout(r,160));
      const size=()=>parseFloat(getComputedStyle(box.firstChild).fontSize);
      const fits=()=>row.scrollWidth<=row.clientWidth+1 && box.textContent===value &&
        box.scrollWidth<=box.clientWidth+1;
      show(box,value);
      await settle();
      if(!fits() || size()>=48) throw Error("fit at 220px");
      row.style.width="90px";
      await settle();
      box.scrollLeft=10000;
      if(size()!==14 || !box.scrollLeft || box.textContent!==value || row.scrollWidth>90)
        throw Error("scroll fallback");
      row.style.width="500px";
      await settle();
      if(!fits() || size()!==48 || box.scrollLeft) throw Error("restore on resize");
      row.style.width="210px";
      await settle();
      show(box,"-1");
      await settle();
      const restored=size()===48 && box.textContent==="-1";
      row.remove();
      return restored;
    }""")
    offline = True
    page.reload()
    page.frame_locator("iframe").locator("output").wait_for()
    assert loc("[data-section=favorites] [data-do=openPackage]").count() == 1
    assert loc("#rail .sheet").count() == 2
    for selector in ("[data-section=favorites] [data-do=openPackage]", "[data-section=installed] [data-do=openPackage]", "#rail .sheet.selected .tabname"):
        assert loc(selector+" svg path").first.get_attribute("d") == ICON
    frame = page.frames[-1]
    # Avoid Playwright's injected eval inside the CSP-restricted sandbox.
    def wait_guest(expression):
        for _ in range(100):
            if frame.evaluate(expression):
                return
            page.wait_for_timeout(50)
        raise AssertionError(expression)
    wait_guest("window.wasmReady && window.denied==='denied'")
    assert frame.evaluate("env.active && !!env.hostVersion && !env.declared.length && !env.nativeCapabilities.length")
    market()
    wait_guest("!env.active")
    click("tab", "local")
    assert loc(".originTag.market").count() == 1
    click("filterOptions")
    loc("#installSource").select_option("local")
    click("applyOptions")
    assert not loc(".products article").count()
    click("clearOptions")
    assert loc(".originTag.market").count() == 1
    click("openPackage", parent=".products")
    page.frame_locator("iframe").locator("output").wait_for()
    assert len(entries) == 1
    market()
    click("tab","local")
    click("packageDetail")
    for mode in ["pin","off"]:
        loc("#policy").select_option(mode)
        page.wait_for_selector("#policy:enabled")
        assert loc("#policy").input_value() == mode
    click("close")
    if not mobile:
        click("layout","grid")
    normal = sizes()
    click("multi")
    assert not loc('[data-status="disabled"]').count()
    click("toggleLocal")
    assert loc("#allPackages").is_checked()
    assert loc(".statusHead input").is_checked()
    assert sizes() == normal, (normal, sizes())

    click("bulk","disable")
    loc(".products [data-do=enable]").wait_for()
    assert not loc("iframe").count()
    assert loc(".statusGroup").first.get_attribute("data-status") == "disabled"
    assert not loc("[data-section=favorites] [data-do=openPackage] svg.catArt").count()
    assert loc(".disabledPackage .tile").evaluate("e=>getComputedStyle(e).filter")=="grayscale(1)"
    click("enable")
    offline, corrupt, version = False, True, "1.1.0"
    click("marketMenu")
    click("refresh",parent="dialog")
    click("tab","updates")
    click("install")
    click("queue")
    loc("#jobs [data-do=install]").wait_for()
    assert loc("[data-section=installed] [data-do=openPackage]").count() == 1
    corrupt = False
    click("install",parent="#jobs")
    click("tab","local")
    loc(".productText").get_by_text("v1.1.0",exact=False).wait_for()
    click("packageDetail")
    loc("#policy").select_option("pin")
    page.wait_for_selector("#policy:enabled")
    click("close")
    version = "1.2.0"
    click("marketMenu")
    click("refresh",parent="dialog")
    click("tab","updates")
    click("tab","local")
    click("packageDetail")
    assert loc("#policy").input_value() == "pin"
    assert not loc("dialog [data-do=install]").count()
    loc("#policy").select_option("on")
    loc(".productText").get_by_text("v1.2.0",exact=False).wait_for()
    click("close")
    click("packageDetail")
    assert loc("#policy").input_value() == "on"
    assert loc("[data-section=favorites] [data-do=openPackage]").count() == 1
    click("remove")
    click("confirmRemove")
    loc(".products").wait_for(state="detached")
    page.reload()
    market()
    click("tab","browse")
    loc(".products [data-do=install]").first.wait_for()
    assert not loc("[data-section=installed] [data-do=openPackage]").count()
    assert not loc("[data-section=favorites] [data-do=openPackage]").count()
    library = page.evaluate("""() => JSON.parse(localStorage.getItem(
        Object.keys(localStorage).find(key => key.endsWith(':favorites'))))""")
    assert not library["favorites"] and library["folders"][0]["name"] == "11"
    assert not errors, errors
    print("PASS packages", width)
    page.close()


def local_archive(ext, version='1.0.0', bad=None):
    d = io.BytesIO()
    m = dict(META, id='local-test', version=version, capabilities=['network','speaker'])
    if version == '1.0.0':
        m['icon'] = 'M1 1"><script>'
    else:
        m['icon'] = ICON
    if bad == 'category':
        m['category'] = 'math'
    with zipfile.ZipFile(d, 'w', zipfile.ZIP_DEFLATED if ext == 'llcalc' else zipfile.ZIP_STORED) as z:
        z.writestr('manifest.json', json.dumps(m))
        z.writestr('index.html', ENTRY)
        z.writestr('test/data.txt', 'hello')
        if bad == 'path':
            z.writestr('../escape', 'x')
    data = d.getvalue()
    if bad == 'crc':
        data = data.replace(b'hello', b'HELLO')
    return dict(name='sample.' + ext, mimeType='application/octet-stream', buffer=data)

def wrapped(package, multiple=False):
    d = io.BytesIO()
    with zipfile.ZipFile(d, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('下载/插件.LLCALC', package['buffer'])
        z.writestr('下载/._插件.LLCALC', b'metadata')
        z.writestr('notes.txt', b'notes')
        if multiple:
            z.writestr('second.llcalc', package['buffer'])
    return dict(name='download.zip', mimeType='application/zip', buffer=d.getvalue())


def check_local(browser, mobile):
    p = browser.new_page(viewport=dict(width=390 if mobile else 1280, height=844), locale='zh-CN', has_touch=mobile, reduced_motion='reduce')
    p.set_default_timeout(12000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('https://**', lambda r: r.abort())
    p.goto((ROOT / 'dist/LingLong-Calc.html').as_uri())

    def click(sel):
        l = p.locator(sel).first
        l.tap() if mobile else l.click()

    def choose(f):
        if mobile:
            click('header [data-do=toggle]')
        with p.expect_file_chooser() as picked:
            click('aside [data-do=choose]')
        picked.value.set_files(f)
        p.locator('dialog[open]').filter(has_not_text='正在检查').wait_for()
    target = p.locator(".localDrop")
    assert target.locator(".dropHint").is_visible() == (not mobile)
    if not mobile:
        batch = [b"bad", wrapped(local_archive("llcalc"))["buffer"]]
        transfer = p.evaluate_handle("""files=>{
          const d=new DataTransfer();
          files.forEach((f,i)=>d.items.add(new File(
            [Uint8Array.from(atob(f),c=>c.charCodeAt(0))],i+".zip")));
          return d;
        }""", [base64.b64encode(data).decode() for data in batch])
        target.dispatch_event("dragover", {"dataTransfer":transfer})
        assert target.locator(".dropReady").is_visible()
        target.dispatch_event("drop", {"dataTransfer":transfer})
        assert not target.locator(".dropReady").is_visible()
        click("dialog .soft[data-do=close]")
        p.locator('[data-do=confirmLocal]').wait_for()
        click("dialog .soft[data-do=close]")
        p.locator("dialog").wait_for(state="hidden")

    if mobile:
        # Same file on consecutive attempts. Simulate no change event and
        # a file list populated only after the page has regained focus.
        sample = base64.b64encode(wrapped(local_archive("llcalc"))["buffer"]).decode()
        for mode in ("input", "late", "both"):
            click('header [data-do=toggle]')
            with p.expect_file_chooser() as picked:
                click('aside [data-do=choose]')
            picked.value.element.evaluate("""(el,[mode,data])=>{
              if(!el.isConnected) throw Error("detached picker");
              const dt=new DataTransfer();
              dt.items.add(new File([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],"same.zip"));
              if(mode==="late"){
                window.dispatchEvent(new Event("focus"));
                setTimeout(()=>{el.files=dt.files},250);
              } else {
                el.files=dt.files;
                el.dispatchEvent(new Event("input"));
                if(mode==="both") el.dispatchEvent(new Event("change"));
              }
            }""",[mode,sample])
            p.locator('[data-do=confirmLocal]').wait_for()
            assert not p.locator('body > input[type=file]').count()
            click('dialog .soft[data-do=close]')
            p.locator("dialog").wait_for(state="hidden")
        print("PASS mobile picker input-only, late files, duplicate events")
    for bad in ['category', 'path', 'crc']:
        choose(local_archive('zip', bad=bad))
        assert not p.locator('[data-do=confirmLocal]').count()
        click('dialog [data-do=close]')
    good = local_archive('llcalc')
    for f in [wrapped(good, True), wrapped(wrapped(good)), wrapped(local_archive('llcalc', bad='path'))]:
        choose(f)
        assert not p.locator('[data-do=confirmLocal]').count()
        click('dialog [data-do=close]')
    for ext, v in [('llcalc', '1.0.0'), ('zip', '1.1.0'), ('wrapped', '1.2.0')]:
        choose(wrapped(local_archive('llcalc', v)) if ext == 'wrapped' else local_archive(ext, v))
        assert "声音播放" in p.locator("dialog[open]").inner_text()
        click('[data-do=confirmLocal]')
        p.wait_for_selector('dialog', state='hidden')
        p.wait_for_selector('[data-section=installed] .nav', state='attached')
        p.reload()
        if mobile:
            click('header [data-do=toggle]')
        d = p.locator('[data-section=installed] .nav svg path').first.get_attribute('d')
        svg = p.locator('[data-section=installed] .nav svg').first
        assert svg.evaluate("el => el.classList.contains('catArt') && el.style.color") == "rgb(39, 116, 220)"
        assert d == (ICON if v != '1.0.0' else json.loads((ROOT / 'market/icons.json').read_text())['percent'])
        click('[data-section=installed] .nav')
        p.frame_locator('iframe').locator('output').wait_for()
        assert p.frame_locator('iframe').locator('output').inner_text() == 'ready'
    if mobile:
        click('header [data-do=toggle]')
    click('aside [data-do=market]')
    click('[data-do=tab][data-id=local]')
    assert p.locator(".originTag.local").inner_text() == "本地导入"
    click('[data-do=filterOptions]')
    p.locator("#installSource").select_option("market")
    click('[data-do=applyOptions]')
    assert not p.locator(".originTag").count()
    click('[data-do=clearOptions]')
    assert p.locator(".originTag.local").count() == 1
    choose(local_archive('zip'))
    assert not p.locator('[data-do=confirmLocal]').count()
    assert not errors, errors
    if not mobile:
        click('dialog [data-do=close]')
        def backup_panel():
            click('aside [data-do=settings]')
            click('dialog [data-id=backup]:visible')
        backup_panel()
        click('.backupMenu summary')
        click('#allBackup')
        with p.expect_download() as download:
            click('[data-do=exportData]')
        path = download.value.path()
        with zipfile.ZipFile(path) as z:
            assert not z.testzip()
            assert 'plugins/local-test.llcalc' in z.namelist()
            assert 'tabs' not in json.loads(z.read('Preferences.llprefs'))['data']
            assert 'Favorites.llfav' in z.namelist() and 'LingLong-Calc.html' in z.namelist()
        click('#erasePlugins')
        click('[data-do=resetData]')
        with p.expect_navigation():
            click('[data-do=confirmReset]')
        backup_panel()
        with p.expect_file_chooser() as picker:
            click('[data-do=importData]')
        picker.value.set_files(path)
        with p.expect_navigation():
            click('[data-do=applyBackup]')
        d = p.locator('[data-section=installed] .nav svg path').first.get_attribute('d')
        assert d == ICON
        click('[data-section=installed] .nav')
        p.frame_locator('iframe').locator('output').wait_for()
        assert not errors, errors
    print('PASS local', mobile)
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for width in (1280, 360):
            check(b, width)
            check_local(b, width < 760)
        b.close()
