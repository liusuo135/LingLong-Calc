"""Check brand motion, dismissal, persistence and accessibility."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os

url=(Path(__file__).resolve().parents[1]/"dist/LingLong-Calc.html").as_uri()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    p=b.new_page(locale="zh-CN",color_scheme="dark",viewport=dict(width=390,height=844))
    p.goto(url)
    intro=p.locator("#calcIntro")
    expect(intro.locator("i")).to_have_count(9)
    expect(intro).to_contain_text("小小计算器，计算万物。")
    expect(intro).to_have_count(0,timeout=2200)
    p.reload()
    expect(intro).to_be_visible()
    p.keyboard.press("7")
    expect(intro).to_have_count(0)
    expect(p.locator("output")).to_have_text("7")
    p.click("header [data-do=toggle]")
    p.click("aside [data-do=settings]")
    p.uncheck("#startupMotion")
    p.click("dialog [data-do=close]")
    p.reload()
    expect(p.locator("output")).to_be_visible()
    expect(intro).to_have_count(0)
    q=b.new_page(reduced_motion="reduce")
    q.goto(url)
    expect(q.locator("output")).to_be_visible()
    expect(q.locator("#calcIntro")).to_have_count(0)
    b.close()
    print("Startup checks passed")
