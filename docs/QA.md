# 原生 Web 插件最小验证 · 第二阶段

**结论：基础路径可行，iPhone 真机和完整安全边界未验收。** [重构提案](ROADMAP.md)待负责人确认。测试为隔离原型，未改线上 v0.1.12、市场、生产 SDK 或构建产物。

## 实测结果

[复现脚本](../tests/web_probe.py)在临时目录生成一个 HTML 和两个独立的 ZIP 格式 .llcalc，浏览器通过文件选择器读入。两个包各含根清单、不同入口、脚本、样式和一张本地图片。只用自生成样本，禁止用这个原型加载未知文件。所有实现选择限于实验。

环境为 Linux Playwright 1.62.0，Chromium 149.0.7827.0 与 WebKit 26.5，各跑桌面和 390 × 844 触控视口，共四组。

| 目标 | 结果与边界 |
|---|---|
| 单 HTML、离线、iPhone | Chromium 从离线打开本地文件到运行通过。WebKit 启动和选包时拦截全部 HTTP(S)，无请求，读取本地字节后开启模拟断网，解压、运行和触控通过。无真机，未验证 iOS 文件选择、Safari 与主屏幕安装。 |
| 多文件包 | 四组均按清单读取入口，解析相对路径，验证两份样式、脚本和图片实际生效。仅覆盖样本中的静态引用，未证明任意资源路径、动态加载或所有资源类型可用。 |
| 自主运行 | 两个独立实例对同一操作分别显示 1 和 2。宿主只传递资源，差异来自各自包内逻辑，测试断言在宿主外。 |
| 隔离与最小通信 | 访问宿主和相邻插件文档、读取本地存储均抛出 SecurityError。模拟断网及恢复网络条件下，测试的外部读取均被拦截。独立消息端口完成一次请求和应答，无宿主权限。 |
| SDK 可选 | 第一个包没有宿主调用或消息监听，仍正常运行。第二个仅参加通信试验。未引入 SDK 模块或新发布接口。 |

## 限制和选择

- WebKit 在模拟断网时打开只有标题的本地 HTML 也报内部错误，提前断网还会导致本地文件读取失败。因此将读入与执行分开。不能据此判断真机行为。建议以真实 iPhone 在飞行模式下从主屏幕重开、选择文件、加载和触控作为独立验收。只有模拟环境时保留未验证标记。
- 仅允许脚本的沙箱加子页连接限制仍需约束导航。对照试验中父页 frame-src 为 'self' 时，WebKit 两组均有外部跳转到达测试拦截器。改为 'none' 后内嵌文档仍能运行，四组均未观察到该跳转请求。Chromium 切到错误页，WebKit 保持内嵌文档。每组先用宿主请求验证拦截器，所有测试地址均在本地中止。建议保留严格策略并验证失败恢复。不能据此承诺绝对断网、资源硬隔离或生产级授权安全。
- 单 HTML 内联映射静态引用能离线运行，但不等于真实站点的完整文件寻址。可继续验证包内资源解析，代价是更多兼容测试。依赖站点服务可简化寻址，却无法保证独立本地文件运行，本轮不采用。试验未决定生产加载器，也未对插件目录或技术栈加限制。

## 复现

在仓库外准备 Python Playwright 与对应浏览器，另在临时目录安装 fflate 0.8.2。ZIP 库仅供试验，在生成 HTML 时内嵌。测试完成后自动移除临时页面和样本。

```sh
npm install --prefix /tmp/ll-deps --ignore-scripts --no-audit --no-fund fflate@0.8.2
FFLATE=/tmp/ll-deps/node_modules/fflate/umd/index.js python tests/web_probe.py
```

可用 CHROMIUM、WEBKIT 指定浏览器可执行文件。本轮使用 CHROMIUM=/tmp/chromium。对照试验在脚本副本中仅将父页 frame-src 改为 'self' 并记录导航请求，取消该处无请求断言。另运行 node tools/sdk-check.mjs、node tools/audit.mjs、node --test tests/*.mjs（36 项通过）、相对链接检查和 git diff --cached --check。

# 历史 · 已被原生 Web 方案替代的双包评审稿

对照 v0.1.12 的构建、导入、校验、安装与快照代码，记录待确认方案及后续验收条件。仅修改 docs。node tools/sdk-check.mjs、node tools/audit.mjs、Markdown 相对链接检查和 git diff --cached --check 通过。未实现或测试 ZIP 运行、资源上限、迁移及设备权限。当前 SDK 校验结果仅适用于已发布协议。

# 仓库整理 · v0.1.12 基线

首页拆出使用指南，增加英文入口，更新维护职责。早期架构、首版计划、能力矩阵和候选场景迁至 docs/archive，审计工具随迁。未改协议、运行时、市场或下载路径。

- node tools/sdk-check.mjs 与 node tools/audit.mjs 通过，覆盖 22 个一级、113 个二级分类和 452 个候选场景。
- node tools/build.mjs 后 dist、sw.js 和 market/releases.json 无差异。node --test tests/*.mjs 通过 36 项。
- 检查 Markdown 相对链接与 git diff --cached --check。未复测外部网址、浏览器或真机。双 ZIP 未实现。

# v0.1.13 前期设计交接（仅文档）

新增产品方向与开发路线，更新架构、开发入口和历史资料指引。git diff --cached --check、文档相对链接检查、node tools/audit.mjs 和 node tools/sdk-check.mjs 通过。应用、SDK 和市场包未改动。双 ZIP 功能尚未实现，未进行运行时验收。

# v0.1.12 本地导入、市场与 SDK r7

- 启动动画延长至 3 秒，验证第 2 秒标语完全可见。沿用工坊九宫格轨迹，保留本机开关，不改插件接口。运行 tests/startup.py、mobile.py、workspace.py 验证跳过、减少动态效果、设置持久化及离线重载。未测 iPhone 实机。
- 数据管理增加文件方向图标、四项格式与用途说明及恢复覆盖提示。运行 tests/ui.py 和 tests/mobile.py，检查 320、390 和 1280 像素视口。
- 侧栏本地导入改用文件与向内箭头图标。重新构建并运行 tests/multiplot.py，确认手机和桌面视口均可打开选择器并导入。
- 侧栏直接选文件，选择后在本机校验并确认。市场固定导航和搜索，保留页内状态，禁用组置顶。已连接时刷新目录，安装仍遵循原有策略。
- 新增组合图、双语图层和条件反求。测试插件使用动态矢量图和两个独立仪表，检查正反算、无解保护、完整精度和显式切换后的手填值恢复。四个市场包未改动。
- 运行 node tools/sdk-check.mjs --record、node tools/build.mjs、node tools/audit.mjs、node --test tests/*.mjs，36 项通过。四个市场包及 tests/multiplot.py 的两份模拟包通过 Draft 2020-12 Schema 与 node sdk/check.mjs 校验。
- Linux Chromium + Playwright 运行 tests 下 ui、market、workspace、mobile、features、categories、interactive、kernel、install_queue、installed、multiplot 共 11 组。覆盖移动视口和桌面、离线重载、启动和恢复联网请求、分组多选、分类状态恢复及无 MIME 类型 .llcalc 的确认导入。
- 尚未在 iPhone 实机验证 iOS 文件选择器、Safari 与主屏幕 PWA。没有第三方利润插件原包，使用独立测试数据验证通用行为。

# v0.1.11 已安装插件管理

- 补上已安装页的多选、批量升级、启用、禁用和卸载。按可执行数量显示操作，合并侧栏、更新页与已安装页的升级计数规则。搜索支持插件 ID。升级遵守来源及版本锁定约束，卸载前核对清单。
- node tools/sdk-check.mjs、node tools/build.mjs、node tools/audit.mjs、node --test tests/*.mjs 通过，共 33 项。四个实包通过 JSON Schema 和解压后 SDK 校验，插件包、分类和市场索引未变。
- Linux Chromium + Playwright 运行 tests 下 ui、market、workspace、mobile、features、categories、interactive、kernel、install_queue、installed 十组通过。新增测试覆盖 1280 / 375 / 320 像素、混合启用状态、锁定版本、模拟可用更新、离线与下架插件、搜索隐藏项、关闭标签提示、撤销确认和重载后状态。
- 未做真实 iPhone 和其他浏览器测试。队列刷新后仍不会自动续传。

# v0.1.10 标准版

- 三级路径强制校验、22 / 113 / 137 级别计数、分类与 AI 提示词联动、跨视图选择、安装更新队列、探索双榜、工作区三级分组。SDK r5，百分比验证包 1.2.1 仅调整分类和版本信息。
- node tools/sdk-check.mjs、node tools/build.mjs、node tools/audit.mjs 和 node --test tests/*.mjs 通过，共 33 项单元测试。四个插件通过 Draft 2020-12 Schema 校验与解压后的 SDK 独立校验。
- Linux Chromium + Playwright 运行 tests 下 ui、mobile、market、workspace、features、categories、interactive、kernel、install_queue 九组通过。覆盖 320 / 375 / 1250 像素分类界面、中英文、明暗主题、空与非空分类、上级路径补齐与选取。模拟多路径、16 项双榜、延迟下载、取消等待、切出市场、失败重试、离线恢复与旧数据校验。
- 未做真实 iPhone、读屏软件和极限容量测试。队列只在当前网页内运行。三级词表为首批覆盖，仍可按领域扩充。

# v0.1.9 标准版

- 主线更新 SDK、受限语言、布局、控件、通用图层和市场。四个验证包统一迁移到 1.2.0，无新增专业算法。API 1 的旧图形包可继续填表，更新并重开后使用声明式图层。
- node tools/sdk-check.mjs、node tools/build.mjs、node tools/audit.mjs 通过。node --test tests/*.mjs 通过 33 项。Python jsonschema Draft202012Validator 校验四个插件均通过。在临时目录解压 SDK，把每个插件分成两份 JSON，再执行 node sdk/check.mjs --pack 和独立校验，共通过 14 个插件算例。
- Python Playwright + Linux Chromium 运行 tests 下的 ui、mobile、market、workspace、features、categories、interactive、kernel 共八组通过。覆盖键盘、表单、声明式图形、明细、单位、动态范围、条件显示、切换币种、离线缓存、市场目录刷新和恶意图标回退。模拟旧版 Pages 站点安装并收藏插件，再切换新版同地址、通过 Raw 索引更新，收藏保留，图形可用。
- 未做真机 iOS、完整读屏、外部 AI 盲测和极限负载测试。资源控制以静态校验和执行规模限制为主。未实现 Excel 文件读写。尚未系统梳理全领域三级分类。

# v0.1.8 市场验证追加

色环电阻验证版上架工程/电子，保留 SDK 样板 ID。主程序和其他三个插件未变。node tools/build.mjs、node tools/audit.mjs、node --test tests/*.mjs 及以下七组 Chromium 测试通过，未验证真机 iOS。

# v0.1.8 标准版

- API 2 增加自定义矢量图层、反算、明细、公式结算和 SDK 构建检查。广告分析与百分比计算升级为 1.1.0。勾股定理保留 1.0.1，电阻仅在 SDK 演示。
- node tools/sdk-check.mjs、node tools/build.mjs、node tools/audit.mjs 通过。node --test tests/*.mjs 通过 29 项。Python jsonschema Draft202012Validator 校验三个官方包和三个 SDK 示例均通过。
- Python Playwright 和 Linux Chromium 运行 tests 目录下 ui.py、mobile.py、market.py、workspace.py、features.py、categories.py、interactive.py 均通过。新覆盖 320px 及桌面绘图、色板、单位、隐藏与恢复、反算回写、粘贴失败不改数据、汇总、增删行及选择结果列。
- 临时副本测试从 v0.1.7 升级，保留收藏和已安装的广告分析。旧版示例仍返回 50 USD，更新到 1.1.0 后重开显示 ACOS 20%。未在真机 iOS、辅助读屏或真实 Excel 客户端测试，粘贴使用模拟 TSV 剪贴板事件。

# v0.1.7 标准版

- 市场支持完整分类、列表总览、中英文搜索、空分类进入 AI 开发和返回时恢复滚动位置。修复全局搜索匹配到插件时局部参数遮蔽翻译函数的问题。插件接口、市场包和安装数据不变。
- `node tools/build.mjs` 构建成功。运行 `node tools/audit.mjs` 对照注册表核验 22 个一级、113 个二级分类和 452 个候选场景，21 项能力的场景数与覆盖分类数一致。场景表是需求分析，未逐项编写插件。
- `node --test tests/*.mjs` 通过 23 项。使用 Python Playwright 和 Linux Chromium 149 运行 tests 下的 ui.py、mobile.py、workspace.py、market.py、features.py 和 categories.py，六组通过。新覆盖 320px 英文深色、375px 中文手机、1250px 中文桌面，含未连接源、跨语言查找空分类、目录计数、AI 路径、三级导航及全局搜索。使用本地包和模拟目录，未测试真机 iOS。

# v0.1.6 标准版

- 修复设置残留焦点，增加语言、SVG 分类、字段单位、联网声明和 AI 开发。API 1 旧包可读。三个官方插件更新到 1.0.1。
- `node tools/build.mjs` 成功，`node --test tests/*.mjs` 22 项通过。使用 Python jsonschema 校验 sdk/example.json 和三个官方插件，均通过。
- Linux Chromium 149、Python Playwright 下，`python tests/ui.py`、`python tests/mobile.py`、`python tests/market.py`、`python tests/workspace.py` 和 `python tests/features.py` 均通过。覆盖中英切换、320–430px 窄屏、回车计算、提示词更新、样板校验和导入、列表与网格联网标识、确认前零请求、受限数值读取、混合单位、图形和结果、更新与回退、收藏夹和断网启动。
- 临时目录使用 v0.1.5 构建文件安装并收藏勾股定理，再覆盖为 v0.1.6。同一浏览器保留收藏和旧包，原例题可用，市场发现 1.0.1，更新重开后 3 cm 切换为 30 mm。
- 联网行为使用拦截的 HTTPS JSON 响应，未对真实天气或汇率服务验收。尚未验证真机 iOS、系统字体放大和浏览器间迁移。

# v0.1.5 标准版

- 重做设置和插件市场。手机设置使用全屏分组和等宽主题预览。探索、分类、已安装、更新各自独立。树形多选保留在安装向导和批量更新中。插件 API 和存储格式保持兼容。
- `node tools/build.mjs` 成功，`node --test tests/*.mjs` 18 项通过。Linux Chromium 和 Playwright 下 `python tests/ui.py`、`python tests/market.py`、`python tests/workspace.py`、`python tests/mobile.py` 均通过。自定义浏览器路径可通过 CHROMIUM 指定。
- 在 320、353、375、390、430 像素宽度验证主题选择文案不换行、设置主体没有横向溢出。另测深浅主题、紧凑模式、更新开关、分类下钻、批量安装、同源更新、校验失败、回退锁定、工作区恢复和 PWA 离线重开。
- 使用本地 HTTP 市场与模拟目录响应。尚未验证 iPhone 真机 Safari 和主屏幕独立窗口中的安全区、软键盘及系统字体放大。

# v0.1.4 标准版

- 侧栏分区、收藏夹、标签页、启动选项和主屏幕应用。保留 API 1，旧收藏和安装信息可继续使用。构建根据页面、图标、清单和工作线程生成缓存版本。
- `node tools/build.mjs` 成功。`node --test tests/*.mjs` 18 项通过。Linux Chromium 149 执行 `python tests/ui.py`、`python tests/market.py`、`python tests/workspace.py` 全部通过。测试依赖 Python Playwright，CHROMIUM 可指定可执行文件。
- 在本地 HTTP 站点检查批量打开、复用、独立改名和输入、390px 抽屉底部不重叠、工作区恢复、收藏夹导出再导入、启动组和断网重开。另在临时副本修改页面标识后重新构建，验证缓存升级后断网读取新版。
- 未测试真机 iOS 的主屏幕安装、系统存储清理及不同浏览器之间的数据迁移。主屏幕支持需启用服务工作线程，直接打开下载的 HTML 时不会注册。

# v0.1.3 标准版

- 只构建标准版，移除内嵌插件的独立发行文件和构建分支。导出个人便携文件和已装插件断网使用的功能保留。
- `node tools/build.mjs` 成功，`node --test tests/*.mjs` 18 项通过。
- Linux Chromium 149 中 `python tests/ui.py` 通过。使用本地构建文件模拟 GitHub 原始文件响应，验证首页不访问目录、点击连接后拉取索引、仅下载所选插件、断网重开以及备份恢复。此项不代表公网已连通。
- `python tests/market.py` 通过。回环服务验证自建市场、更新、损坏包拒绝和回退。未测真机 Safari。

# v0.1.2 开发预览验收记录

修改了数值显示、插件卡片、市场下载和构建。插件 API 1 保持兼容，新增市场索引格式 2。

- `node --test tests/*.mjs` 通过 18 项。执行 `node tools/build.mjs` 及 --offline、--preview 两个变体均成功。
- `python tests/ui.py` 离线版通过。验证 b=4、c=6 时图上 a ≈ 4.47、详细值 ≈ 4.472136、展开数值和 320 至 1280 像素布局，复测双向输入、主题、备份与便携版。
- `python tests/market.py` 标准版通过。使用临时回环 HTTP 服务，验证首次访问零市场请求、仅同步索引、单包下载、损坏包拒绝、重试、回退锁定、全部更新、自动更新、API 不兼容、file 协议跨域安装及离线重开。测试版本只在临时目录修改。
- 浏览器测试使用 Linux、Python Playwright 和 Chromium 149，可通过 CHROMIUM 指定可执行文件。尚未验证公网托管、作者签名、真机软键盘和 Safari。未更改私有仓库可见性。

# v0.1.1 开发预览验收记录

本次改动覆盖三种外观、分类导航及三角形双向输入。插件协议与存储格式不变。

- `node --test tests/*.mjs` 通过 15 项。执行 `node tools/build.mjs` 和 `node tools/build.mjs --preview` 成功，三个内置插件通过校验。
- `python tests/ui.py` 通过。测试环境为 Linux、Python Playwright 和 Chromium 149，可设置 CHROMIUM 指向浏览器可执行文件。直接离线打开构建文件，验证系统主题动态切换、固定主题重开、三级分类、隐藏选择、树状半选、安装重开、表单与图中混合输入、反求、冲突、小数、备份恢复与便携文件重开。
- 检查勾股页面在 320、375、390、415、768、1024 像素宽下无页面横向滚动，市场在 320 像素下检查平铺与树状。窄屏由浏览器模拟，未验证真机软键盘和 Safari。未联调公网目录。

# v0.1.0 开发预览验收记录

## 已验证

- 执行 `node --test tests/*.mjs`，15 项通过。包括连续运算、加减百分比、精度、除零、重复等号、三个插件的独立基准、拒绝错误表达式及版本比较。
- 执行 `node tools/build.mjs` 和 `node tools/build.mjs --preview`，三个样板通过内置验证。
- 开发过程中以本机 HTTP 预览在 Chrome 检查首页、批量安装 3 项、勾股定理 3/4/5 和面积 6。通过窄屏框架检查 375、390、415 像素布局和深色主题。修复树状目录缺少末端插件和窄屏筛选框宽度。
- jsdom 与 fake-indexeddb 模拟测试覆盖重新启动、树状叶节点、损坏包拒绝、同源更新、锁定、回退、本地包导入、便携版重新载入且排除历史和市场配置。更新使用本机测试目录，未连接生产服务。

## 首版范围及后续验收

- 尚未在真机 iOS、Android、Safari 或多个 file:// 环境验证。浏览器授权目录、跨设备恢复和下载对话框需独立实机测试。
- 内置目录随文件分发。未部署正式市场、签名、增量下载、主程序自更新和持续集成。插件目录校验为整批拒绝，尚无逐项重试。导入未提供来源真实性保证。
- 反求支持一个缺失量、单一解；当前只有三角形图形，不含通用单位换算和符号运算。按插件收藏，未细分到单项结果。基础运算为浮点数并限制有效数字，不作会计核算。
- 交给外部开发者前先试做一个普通表单，核对来源和公式。分类注册表、更多组件、标准截图及远程市场尚待补全。

