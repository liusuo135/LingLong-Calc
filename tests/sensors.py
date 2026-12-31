"""Offline sensor contract checks. Only Chromium fake media and simulated sensors."""
import io
import json
import os
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().parents[1] / "dist/LingLong-Calc.html"
KEYS = "accelerometer gyroscope magnetometer light barometer location camera microphone".split()
GUEST = """<button onclick="send('microphone')">Probe</button><script>
let port, seq=0, log=[], keys=[];
addEventListener("message",e=>{
  if (e.source!==parent || e.data.type!=="init") return;
  keys=e.data.capabilities;
  port=e.ports[0];
  port.onmessage=({data:m})=>{
    if (m.value?.samples) m.value=[m.value.sampleRate,m.value.samples.length];
    if (m.value?.rgba) m.value=[m.value.width,m.value.height,m.value.rgba.length];
    log.push(m);
  };
});
function send(key,action="start") {
  port.postMessage({type:"capability",key,requestId:++seq,value:{action}});
  return seq;
}
</script>"""


def package():
    data = io.BytesIO()
    title = dict(zh="测试", en="Test")
    with ZipFile(data, "w") as z:
        z.writestr("manifest.json", json.dumps(dict(id="test.sensors", version="1.0.0",
            name=title, description=title, author="Test", category="instruments.acoustics.noise-meter",
            platforms=["desktop"], capabilities=KEYS)))
        z.writestr("index.html", GUEST)
    return dict(name="test.llcalc", mimeType="application/octet-stream", buffer=data.getvalue())


def check(browser):
    p = browser.new_page(geolocation={"latitude":22,"longitude":114}, permissions=["geolocation"],
                         locale="zh-CN", reduced_motion="reduce")
    p.set_default_timeout(7000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    url = "http://localhost:8911/"
    p.route("**/*", lambda r: r.fulfill(content_type="text/html", body=HTML.read_text())
            if r.request.url == url else r.abort())
    p.goto(url)
    p.evaluate("""() => {
      window.stops=0;
      for (const k of ["Accelerometer","Gyroscope","Magnetometer","AmbientLightSensor","Barometer"]) {
        window[k]=class extends EventTarget {
          start(){
            Object.assign(this,{x:1,y:2,z:3,illuminance:123,pressure:1013});
            this.dispatchEvent(new Event("reading"));
          }
          stop(){window.stops++}
        };
      }
    }""")
    with p.expect_file_chooser() as pick:
        p.locator('aside [data-do=choose]').click()
    pick.value.set_files(package())
    p.locator('[data-do=confirmLocal]').click()
    p.locator('[data-section=installed] [data-do=openPackage]').click()
    p.frame_locator("iframe").locator("button").wait_for()
    f = p.frames[-1]
    for _ in range(100):
        if f.evaluate("!!port"):
            break
        p.wait_for_timeout(30)
    assert set(f.evaluate("keys")) == set(KEYS)
    assert "allow-same-origin" not in p.locator("iframe").get_attribute("sandbox")

    def event(i, kind="result"):
        for _ in range(100):
            msg = f.evaluate("([i,t])=>log.find(m=>m.requestId===i && m.type===t)", [i,kind])
            if msg:
                return msg
            p.wait_for_timeout(50)
        raise AssertionError((i,kind,f.evaluate("log.slice(-3)")))

    def send(k, action="start"):
        return f.evaluate("a=>send(...a)", [k, action])

    def allow():
        p.locator("dialog[open] .primary").click()

    assert event(send("nfc"))["error"] == "denied"
    i = send("camera")
    p.locator("dialog[open] .soft").click()
    assert event(i)["error"] == "denied"
    # Retry from inside the sandbox. Never focus a dialog button before Escape.
    probe = f.locator("button")
    modal = p.locator("dialog[open]")
    for cycle in range(50):
        for escape in (False, True):
            probe.click()
            modal.wait_for()
            i = f.evaluate("seq")
            if escape:
                p.keyboard.press("Escape")
            else:
                modal.locator(".soft").click()
            assert event(i).get("error") == "denied", cycle
            assert not modal.count()
            assert p.evaluate("document.activeElement.tagName") == "IFRAME", cycle
            assert f.evaluate("log.filter(m=>m.requestId===seq).length") == 1
        i = send("light")
        allow()
        assert event(i,"sensor")["value"]["illuminance"] == 123
        assert event(send("light","stop"))["value"]
        assert event(i,"sensorEnd")["reason"] == "stopped"
    print("PASS 50 deny/retry/Escape/allow/stop cycles")
    # A system permission prompt can outlive a cancelled session.
    p.evaluate("""()=>{
      const m=navigator.mediaDevices, original=m.getUserMedia.bind(m);
      m.getUserMedia=()=>new Promise(resolve=>{
        window.late=()=>{m.getUserMedia=original;resolve({getTracks:()=>[{stop(){window.lateStopped=true}}]})};
      });
    }""")
    i = send("camera")
    allow()
    assert event(send("camera","stop"))["value"]
    assert event(i)["error"] == "stopped"
    p.evaluate("()=>window.late()")
    assert p.evaluate("()=>window.lateStopped")
    for k in KEYS:
        i = send(k)
        allow()
        assert event(i).get("value") is True, (k,event(i))
        data = event(i,"sensor")["value"]
        if k == "microphone":
            assert data[0] > 0 and data[1] == 2048
        elif k == "camera":
            assert 0 < max(data[:2]) <= 640 and data[2] == data[0]*data[1]*4
        elif k == "location":
            assert data["latitude"] == 22 and data["longitude"] == 114
        elif k == "light":
            assert data["illuminance"] == 123
        elif k == "barometer":
            assert data["pressure"] == 1013
        else:
            assert data == dict(x=1,y=2,z=3)
        assert event(send(k))["error"] == "busy"
        if k == "microphone":
            p.locator('#rail [data-id="0"][data-do=switch]').click()
            assert event(i,"sensorEnd")["reason"] == "inactive"
            assert event(send(k))["error"] == "inactive"
        else:
            if k == "camera":
                p.locator(".sensorStop").click()
            else:
                assert event(send(k,"stop"))["value"]
            assert event(i,"sensorEnd")["reason"] == "stopped"
        if k == "gyroscope":
            p.evaluate("""() => { window.Gyroscope=undefined;
                DeviceMotionEvent.requestPermission=async()=>"denied"; }""")
            j = send(k)
            allow()
            assert event(j)["error"] == "denied"
            p.evaluate("() => { DeviceMotionEvent.requestPermission=async()=>'granted'; }")
            j = send(k)
            allow()
            p.evaluate("""dispatchEvent(new DeviceMotionEvent("devicemotion",
                {rotationRate:{beta:180,gamma:90,alpha:0}}))""")
            assert abs(event(j,"sensor")["value"]["x"] - 3.141593) < 1e-6
            assert event(send(k,"stop"))["value"]
        print("PASS",k,data)
    assert p.evaluate("stops") == 55 and not errors, errors
    p.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
            args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        check(b)
        b.close()
