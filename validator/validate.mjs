// Exercise the shipped host. Package parsing and installation belong to the host.
import { createRequire } from "node:module";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const report = { passed:false, stage:"setup", errors:[], warnings:[] };
const host = new URL("../dist/LingLong-Calc.html", import.meta.url);
let browser, timer;

// Observe the real init port without replacing the guest's onmessage handler.
function probe() {
  if (window === top) return;
  const state = window.__llProbe = { init:false, reply:false };
  addEventListener("message", event => {
    if (event.source !== parent || event.data?.type !== "init" || !event.ports[0]) return;
    state.init = true;
    const port = event.ports[0];
    const requestId = Number.MAX_SAFE_INTEGER;
    port.addEventListener("message", ({data}) => {
      if (data?.type === "result" && data.requestId === requestId)
        state.reply = !data.error && Object.hasOwn(data,"value");
    });
    port.start();
    port.postMessage({type:"get", key:"__validator_probe__", requestId});
  });
}

async function run() {
  if (process.argv.length !== 3) throw Error("Usage: node validator/validate.mjs <plugin.llcalc|plugin.zip>");
  const file = resolve(process.argv[2]);
  for (const path of [file,fileURLToPath(host)])
    if (!(await stat(path)).isFile()) throw Error("Not a file: "+path);
  const {chromium} = createRequire(import.meta.url)("playwright");
  browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined, timeout:15000});
  const context = await browser.newContext({
    locale:"zh-CN", reducedMotion:"reduce", offline:true, acceptDownloads:false
  });
  await context.addInitScript(probe);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", error => {
    if (report.errors.length<10) report.errors.push(error.message.slice(0,1000));
  });
  page.on("console", msg => {
    if (msg.type()==="error" && report.warnings.length<10) report.warnings.push(msg.text().slice(0,500));
  });
  await page.goto(host.href);
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"), page.locator('aside [data-do="choose"]').click()
  ]);
  report.stage = "import";
  await picker.setFiles(file);
  const failure = page.locator("dialog[open] > p:only-of-type").filter({hasNotText:"正在检查"});
  const confirm = page.locator('[data-do="confirmLocal"]');
  const installed = page.locator('[data-section="installed"] [data-do="openPackage"]');
  async function waitFor(target) {
    await target.or(failure).first().waitFor();
    if (await failure.isVisible()) throw Error(await failure.innerText());
  }
  await waitFor(confirm);
  report.stage = "install";
  await confirm.click();
  await waitFor(installed);
  report.stage = "launch";
  await installed.click();
  const frame = page.frameLocator("iframe");
  await frame.locator("body").waitFor({state:"attached"});
  report.stage = "bridge";
  const deadline = Date.now()+5000;
  while (!await frame.locator("body").evaluate(()=>window.__llProbe?.reply)) {
    if (Date.now()>deadline) throw Error("未收到宿主 init 或通信端口读请求未成功");
    await page.waitForTimeout(80);
  }
  report.stage = "startup";
  await page.waitForTimeout(1200);
  if (!await page.locator("iframe").isVisible()) throw Error("插件启动后已退出");
  const content = await frame.locator("body").evaluate(body =>
    !!body.innerText.trim() || [...body.querySelectorAll("*")].some(el =>
      el.getClientRects().length && getComputedStyle(el).visibility==="visible"));
  if (!content) throw Error("未检测到页面内容");
  if (!report.errors.length) {
    report.stage = "done";
    report.passed = true;
  }
}

try {
  await Promise.race([run(), new Promise((_,reject)=>{
    timer = setTimeout(()=>reject(Error("Validation timed out")),60000);
  })]);
} catch (error) {
  report.errors.push(error.message.slice(0,1500));
} finally {
  clearTimeout(timer);
  await browser?.close().catch(()=>{});
  report.passed = report.passed && !report.errors.length;
  process.exitCode = report.passed ? 0 : report.stage==="setup" ? 2 : 1;
  console.log(JSON.stringify(report));
}
