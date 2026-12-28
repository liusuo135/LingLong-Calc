"""Integration test for the standard build and a temporary HTTP marketplace."""
import hashlib
import json
import os
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from playwright.sync_api import expect, sync_playwright

requests = []


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        requests.append(self.path)
        super().do_GET()

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()


def exercise(pw, root, base):
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(locale="zh-CN",)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(3500)
    el, click = page.locator, page.click
    page.goto(base + "LingLong-Calc.html")
    click(".nav[data-do=market]")
    assert "/index.json" not in requests
    click(".nav[data-do=settings]")
    click("dialog nav [data-id=plugins]")
    click("[data-do=source]")
    page.fill("#feed",base+"index.json")
    click("[data-do=saveSettings]")
    expect(el("article")).to_have_count(4)
    assert requests.count("/index.json") == 1
    assert not any("/packages/" in r for r in requests)
    click('[data-do=install][data-id=pythagoras]')
    expect(el('article [data-do=open]')).to_have_count(1)
    assert [r for r in requests if '/packages/' in r] == ['/packages/pythagoras.llcalc']
    click('[data-do=tab][data-id=local]')
    expect(el('article [data-do=update]')).to_have_count(0)
    pkg = root / 'packages/pythagoras.llcalc'
    index = root / "index.json"
    catalog = json.loads(index.read_text())
    entry = next(p for p in catalog["items"] if p["id"] == "pythagoras")

    def upgrade(version):
        data = json.loads(pkg.read_text())
        data['version'] = entry['version'] = version
        raw = json.dumps(data, ensure_ascii=False).encode()
        entry.update(size=len(raw), sha256=hashlib.sha256(raw).hexdigest())
        pkg.write_bytes(raw)
        index.write_text(json.dumps(catalog))
        click('[data-do=marketMenu]')
        click('[data-do=refresh]')
        expect(el("article")).to_contain_text(version)
        return raw

    catalog["items"].append(dict(entry, id="future", api=99))
    raw = upgrade("1.3.0")
    expect(el('article [data-do=open]')).to_have_count(1)
    pkg.write_bytes(raw[:-1] + b' ')
    click("article [data-do=update]")
    click("header [data-do=queue]")
    expect(el("dialog")).to_contain_text("校验失败")
    click("[data-do=close]")
    expect(el("article")).to_contain_text("1.2.0")
    pkg.write_bytes(raw)
    click("header [data-do=queue]")
    click("[data-do=retryJob]")
    expect(el("#jobs .done")).to_have_count(1)
    click("[data-do=close]")
    expect(el("article")).to_contain_text("v1.3.0")
    click('article [data-do=detail]')
    click('[data-do=rollback]')
    expect(el("article")).to_contain_text("已锁定")
    expect(el("article")).to_contain_text("1.2.0")
    expect(el('article [data-do=update]')).to_have_count(0)
    click('article [data-do=detail]')
    page.select_option('#policy', '1')
    click('[data-do=close]')
    click('[data-do=tab][data-id=updates]')
    click('[data-do=all]')
    expect(el('article')).to_have_count(0)
    click('[data-do=tab][data-id=local]')
    expect(el("article")).to_contain_text("v1.3.0")
    upgrade("1.4.0")
    expect(el("article")).to_contain_text("v1.4.0")
    page.context.set_offline(True)
    click("article [data-do=open]")
    click("[data-do=example]")
    expect(el(".results")).to_contain_text("6 cm²")
    page.context.set_offline(False)
    page.goto((root / "LingLong-Calc.html").as_uri())
    click(".nav[data-do=settings]")
    click("dialog nav [data-id=plugins]")
    click("[data-do=source]")
    page.fill("#feed", base + "index.json")
    with page.expect_response(base + "index.json"):
        click('[data-do=saveSettings]')
    click(".nav[data-do=market]")
    expect(el('article').filter(has_text="不兼容")).to_have_count(1)
    expect(el('article').filter(has_text="不兼容").locator('input, [data-do=install]')).to_have_count(0)
    click('[data-do=install][data-id=percent]')
    expect(el('article [data-do=open]')).to_have_count(1)
    page.context.set_offline(True)
    page.reload()
    click('aside [data-id=percent]')
    click('[data-do=example]')
    expect(el('.results')).to_contain_text('25 %')
    assert not errors, errors
    browser.close()


with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    shutil.copytree(Path(__file__).resolve().parents[1] / 'dist', root, dirs_exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=tmp)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            exercise(pw, root, f'http://127.0.0.1:{server.server_port}/')
        finally:
            server.shutdown()
print('Marketplace integration passed')
