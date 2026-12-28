"""Isolated experiment. Only builds and opens its own fixtures, never user packages.
Install fflate@0.8.2 outside the repository. Set FFLATE to its umd/index.js.
Run with Python Playwright and installed chromium + webkit.
"""
import base64
import io
import json
import os
import tempfile
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

# Fixture-only loader. Only handles static quoted references of the tested types.
SHELL = r"""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; connect-src https:">
<script>LIBRARY</script>
<body><input type=file multiple><button disabled>Run</button><script>
let replies = 0;
document.querySelector('input').onchange=async event=>{
  const bytes=await Promise.all(Array.from(event.target.files,f=>f.arrayBuffer()));
  const launch=document.querySelector('button');
  launch.disabled=false;
  launch.onclick=()=>{
    for (const raw of bytes) {
      const files = fflate.unzipSync(new Uint8Array(raw));
      const read = k=>fflate.strFromU8(files[k]);
      const entry=JSON.parse(read('manifest.json')).entry;
      const base=new URL(entry,'https://fixture.invalid/');
      const mime={js:'text/javascript',css:'text/css',png:'image/png'};
      const page=read(entry).replace(/\b(src|href)="([^"]+)"/g,(_,attr,ref)=>{
        const resolved=new URL(ref,base);
        const path=resolved.pathname.slice(1);
        const type=mime[path.split('.').pop()];
        if(resolved.origin!==base.origin || !type || !Object.hasOwn(files,path))throw Error(ref);
        return attr+'="data:'+type+';base64,'+btoa(String.fromCharCode(...files[path]))+'"';
      });
      const frame = document.createElement('iframe');
      frame.sandbox='allow-scripts';
      frame.srcdoc = `<!doctype html><meta charset=utf-8>
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src data:; style-src data:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">` +
        page;
      frame.onload=()=>{
        const channel=new MessageChannel();
        channel.port1.onmessage=e=>{
          if(e.data==='ready'){replies++;document.body.dataset.ready='yes';channel.port1.postMessage('ack')}
          channel.port1.close();
        };
        frame.contentWindow.postMessage('init','*',[channel.port2]);
      };
      document.body.append(frame);
    }
  };
};
</script>"""
PAGE = '''<link rel=stylesheet href="../theme/a.css"><button>0</button>
<img src="../art/p.png"><script src="../code/b.js"></script>'''
PLAIN = """const button=document.querySelector('button');
button.onclick=()=>button.textContent=Number(button.textContent)+STEP;"""
BRIDGE = """
addEventListener('message',e=>{
  if(e.source!==parent || e.data!=='init' || e.ports.length!==1)return;
  const port=e.ports[0];
  port.onmessage=m=>{if(m.data==='ack')button.dataset.ack='yes'};
  port.postMessage('ready');
},{once:true});
"""
PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='

def package(i):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        entry=f'view/{i}.html'
        z.writestr('manifest.json',json.dumps(dict(id=str(i),entry=entry)))
        z.writestr(entry,PAGE.replace('../code/',f'../code{i}/'))
        z.writestr('theme/a.css',f'button{{color:rgb(1,2,{i})}}')
        z.writestr(f'code{i}/b.js',PLAIN.replace('STEP',str(i))+(BRIDGE if i==2 else ''))
        z.writestr('art/p.png',base64.b64decode(PNG))
    return buf.getvalue()

def run(browser, file, mobile):
    opts=dict(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True) if mobile else {}
    ctx=browser.new_context(offline=browser.browser_type.name=='chromium',**opts)
    requests=[]
    def block(route):
        requests.append(route.request.url)
        route.abort()
    ctx.route('http://**/*',block)
    ctx.route('https://**/*',block)
    p=ctx.new_page()
    p.set_default_timeout(4000)
    p.on('pageerror',lambda err:print('ERROR',err))
    p.goto(file.as_uri())
    p.set_input_files('input',[file.parent/f'{i}.llcalc' for i in (1,2)])
    p.wait_for_selector('button:enabled')
    ctx.set_offline(True)
    p.click('button')
    p.wait_for_selector('body[data-ready=yes]')
    assert len(p.frames)==3
    for i,f in enumerate(p.frames[1:],1):
        b=f.locator('button')
        if i==2:
            f.wait_for_selector('[data-ack=yes]')
        if mobile: b.tap()
        else: b.click()
        assert b.inner_text()==str(i)
        assert b.evaluate('e=>getComputedStyle(e).color')==f'rgb(1, 2, {i})'
        assert f.evaluate('document.images[0].naturalWidth')==1
        for expr in ['parent.document','parent.frames[1-%d].document'%(i-1),'localStorage.length']:
            assert f.evaluate('()=>{try{void '+expr+';return false}catch(e){return e.name==="SecurityError"}}'),expr
        assert f.evaluate("""async()=>{try{await fetch('https://probe.invalid/check');return false}catch{return true}}""")
    assert not requests,requests
    assert p.evaluate('replies')==1
    print(browser.browser_type.name,browser.version,'touch' if mobile else 'desktop','offline/zip/ui/isolation/channel OK')
    # Synthetic navigation only. Intercept requests, never contact a remote site.
    ctx.set_offline(False)
    p.evaluate("async()=>{try{await fetch('https://probe.invalid/control')}catch{}}")
    assert requests==['https://probe.invalid/control'],requests
    requests.clear()
    assert p.frames[1].evaluate("""async()=>{try{await fetch('https://probe.invalid/check');return false}catch{return true}}""")
    assert not requests,requests
    p.frames[1].evaluate("()=>{location.href='https://probe.invalid/navigation'}")
    p.wait_for_timeout(600)
    print('external navigation reached route:',requests)
    assert not requests,requests
    print('after navigation',p.frames[1].url)
    ctx.close()

with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    file=Path(tmp)/'probe.html'
    for i in (1,2):
        (file.parent/f'{i}.llcalc').write_bytes(package(i))
    file.write_text(SHELL
                    .replace('LIBRARY',Path(os.environ['FFLATE']).read_text()))
    for kind in (pw.chromium,pw.webkit):
        browser=kind.launch(executable_path=os.getenv(kind.name.upper(),kind.executable_path))
        for mobile in (False,True):
            run(browser,file,mobile)
        browser.close()
