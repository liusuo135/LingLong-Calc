# LingLong Calc SDK 0.1.12 · API 3

[开发入口](README.md) · [控件](COMPONENTS.md) · [公式](LOGIC.md) · [图层](DESIGN.md) · [权限](SECURITY.md)

顶层必填 api（3）、spec（2）、id、version、name、author、license、description、changes、icon、paths、tags、en、network、inputs、outputs、visual 和 tests。可选 table、layout、files。未知属性拒绝，禁止 diagram。id 匹配 ^[a-z][a-z0-9.-]{1,60}$，version 为三段数字，每段 1 至 5 位。字段 id 匹配 ^[a-z][a-z0-9_]{0,30}$。输入输出均需 id、label、unit、units 或 fixed，输出必有 expr。icon 选 percent、triangle、chart、cube、bolt、calc、circle、coin。

## 文件与标识

UTF-8 纯 JSON，单包至多 65536 字节。文件名须等于 id 加 .llcalc。使用 [Schema](schema.json) 获得编辑器提示，最终以 src/engine.mjs 的 validate 和实际业务验收为准。版本为三段数字，只支持稳定版。新插件使用 api 3。作者、许可、更新说明都要真实，不得虚构来源或假定外部素材许可。说明新增资料来源并交维护者核对。

paths 是一个或多个一级/二级/三级文字路径，必须从官方注册表中选择完整三级，不允许新增路径或第四层。每一段使用分类表中的中文名称，英文界面也使用中文路径。多条路径按同一插件 ID 去重，第一条用于工作区分组。tags 放别名及搜索词。搜索也会覆盖字段标签。展示约束见 [DESIGN](DESIGN.md)。

## 运算规则

- inputs 有 1–24 个，outputs 最多 40 个。变量名不得重复。unit 为展示单位，普通无量纲用空串。按字段声明换算。min、max 含边界，输入按基准数值校验。digits 是显示最大小数位，默认 6，允许 0–10。
- 表达式是数字、变量名或前缀数组。例如 `["/", "cost", "sales"]`。输入反求支持二元 + - * /，一元 sqrt、abs。输出另见 LOGIC.md。最多 14 层。输出按顺序计算，可以引用输入及之前的输出，禁止向后引用。缺参数返回空白占位，除零或非有限值提示错误。公式不可直接联网。
- 未指定 solveWhen 时，输入项 expr 用于反求一项，须引用其他所有输入。只支持缺一个量的反求。填满时验证一致性。百分比输入不参与作为反求目标。非唯一解的业务不要自行选根。
- tests 提供 1–30 组，首组为用户可填入的正常例题。in 输入基准值，out 对照内部值（30% 输入 30，期望 0.3）。误差限为 1e-8 × max(1, |期望|)。预期错误写 error 为 true。至少给出正常、边界和非法情形。自测通过不能证明业务正确。

## 统一显示与交互

兼容 API 1。输入、推算、单位、示例、错误状态、结果和管理操作由主程序提供。图形推算值最多两位小数，普通结果遵循字段 digits，舍入时标 ≈ 并可在结果区展开查看 JavaScript 数值。极小或极大数使用科学计数法。所有格式化只影响展示，不参与运算。

## 市场索引格式 2

- 构建命令生成 `{"format":2,"items":[…],"registry":{…},"releases":{…}}`，最多 500 项，响应上限 4 MB。每项保留 id、version、api、name、author、paths、tags、description、icon、changes、license，增加 labels（输入输出标签）、size（UTF-8 字节数）、sha256（64 位小写十六进制）。只发布构建输出，避免换行或转码破坏校验。
- 首次构建插件时，平台将初次上架日期与顺序写到 market/releases.json。改变包版本只修改更新日期与更新顺序。日期按 UTC+8，旧条目缺少 updateOrder 时沿用 order。不接受插件自报排名。
- 包地址固定为索引同级的 `packages/<id>.llcalc`。不接受目录中自定义下载地址或重定向。先更新包，再更新索引。安装前核对长度、散列、全部元数据、协议及算例。不兼容 API 仅展示。旧 JSON 数组目录按整包模式读取。
- 宿主按 ID 管理启用、禁用、更新和卸载。禁用保留设置，更新不改变启用状态。卸载清除本机设置及回退版本。插件不得声明生命周期脚本，也不能管理其他插件。
- 更新须保持索引地址与 ID 不变、提升版本号，填写 changes。锁定版本不参与更新。失败保留现有安装，回退后会自动锁定。对外分发需另行审批，HTTPS 站点应允许无凭据 GET，跨域时配置 CORS。不要把用户输入或计算结果写入目录。

## v0.1.6 新包规范 spec 2

- 新增字段同步维护 schema、文档、能力表和[通用提示词](prompts/v4.json)。主程序进入 AI 开发时最多每天成功同步一次，也可手动检查。版本不符或结构异常保留旧值。
- 按 [分类表](categories.json) 选用标准中文三级路径。en 必填 name、description、tags、changes、labels，最后一项按 inputs 后 outputs 顺序逐字段对应。中文保留原字段。旧版无 spec 的包继续可用，按原文显示。
- 每个字段自行覆盖专业领域常用单位。unit 为基准，另外给出 units 数组或非空 fixed 原因，两者互斥。每个备选单位包含不重复的 unit、正数 scale、可选 offset。基准值 = 显示值 × scale + offset。基准为 cm 时，mm 的 scale 为 0.1，in 为 2.54。面积系数需平方。基准为百分比时按百分点换算，之后才执行原有百分比规则。业务相关的变化率在公式里传入，不把动态汇率写作静态比例。测试常用单位、逆向转换、零值、边界及混合输入。校验器只能检查结构，覆盖范围和业务口径仍须审核。
- network 默认为显式声明的 `{"mode":"offline"}`。联网示意为 `{"mode":"optional","purpose":"读取参考汇率","purposeEn":"Read reference rate","url":"https://example.org/data.json","path":["rates","CNY"],"field":"rate","ttl":3600}`。示例地址无实际数据。field 指向已声明的数字输入，响应数值使用该输入的基准单位。必需联网使用 required。地址固定且公开，必须允许浏览器跨域读取，不得携带密钥或动态参数。只支持 GET，最多 128 KiB、12 秒超时、1–86400 秒有效期。每次用户确认后才发请求，不能后台定位或上传输入。必需联网时过期或失败且无有效值不得显示结果。
- 索引同时携带 spec、en、network 供安装前查看。升级到新目录须先更新宿主。旧包以原 API 读取，插件更新按同源与版本规则进行。

## 交互协议

选择 `api: 3` 与 `spec: 2`。明细和图形与表单共用字段 ID，使用同一套公式。每包一个顶层 visual，允许用 group 组合多幅图。优先提供对理解或操作有用的互动。不能合理绘图时用 `{"kind":"none","reason":"说明具体原因"}`。所有交互都要有无需图形的数字输入路径。旧 diagram 仅保留表单。能力状态以 [清单](capabilities.json) 的 supported 为准。

### 多图与反推（宿主 0.1.12 起）

- visual.kind 为 group 时，items 放 2–4 个完整 drawing、gauge 或 ring，可以同种。禁止嵌套及 none。layout 可为 stack（默认纵排）或 grid（宽度允许时并排）。布局树只引用一次 @visual。单图至多 96 层，合计至多 192 层，所有图合计最多 12 个 pins，每字段只允许一个锚点。总表达式预算和包体上限不变。
- 多图共用字段、结果、单位和当前明细行。常规双向计算直接使用仪表 inverse，手填后可拖动或输入目标，成功后替换 write 的值，失败保留原值。显示舍入不影响计算，点开完整数值可核对。百分比目标框填 35 表示 35%，max 和 inverse 使用内部比值 0.35。
- 仅在确实需要显式切换模式时，为普通数字输入声明 expr 和 solveWhen。后者是更早的 switch 输入 ID。开关为 1 时该输入只读，忽略暂存手填值，按 expr 派生。关闭即恢复手填值且跳过此表达式。允许引用至少一个其他输入，不可自引用。缺参保持空白。全包仅允许这一项输入带 expr，目标不得是百分比、控件、联网字段、表格列、调色板或仪表写入目标。旧式反求保持一致性校验。
- 校验消息中的数组下标从 0 开始。布局 title 和 en 各限 180 个 UTF-16 代码单元，图层 text 与 en 各限 80。

### 仪表与比例

```json
{"kind":"gauge","value":"acos","write":"cost","inverse":["*","acos","sales"],"max":1,"threshold":"limit"}
```

kind 可用 gauge 或 ring。value 选输出，write 选可编辑输入，inverse 必须使用目标 value，只能再引用其他输入，不能引用 write 或其他输出。max 为正数且不超过 1000000。可选 threshold 引用同基准单位字段。拖动按量程千分之一取点，也可精确填写目标。目标范围 0 至 max，百分比 100% 写 1。超过量程仍显示真实读数。反算后正向复核失败、缺值、超限时保留原输入。

### 自定义代码绘图

```json
{"kind":"drawing","width":360,"height":160,"layers":[
  {"shape":"rect","args":[10,60,0,30,6],"fill":"#139768","bind":{"field":"ratio","index":2,"scale":320,"offset":0},"edit":"part"},
  {"shape":"text","args":[10,120],"field":"ratio"}
]}
```

width、height 各 32 至 10000。按顺序渲染 1 至 96 层。数值坐标、偏移、缩放绝对值至多 10000。超出画布裁剪。所有图元均由宿主创建，禁止图片、原始 SVG、HTML、URL、外部依赖、CSS 及脚本。

| shape | args | 附加字段 |
|---|---|---|
| rect | x,y,宽,高,可选圆角 | 负尺寸按 0 |
| circle | cx,cy,r | 负半径按 0 |
| line | x1,y1,x2,y2 | 设置 stroke |
| path | 空数组 | path 为 M 开头的 SVG 路径数据，限 MLHVCSQTAZ 及小写、十进制数字、点、逗号、正负号和空格，至多 1001 字符 |
| text | x,y | text 中文字面量与可选 en 英文各最多 80 字符，或仅 field 字段 ID，允许文字与字段组合，按当前显示单位输出 |

- fill 和 stroke 仅允许 #rrggbb、currentColor、none。默认无填充无线条，文字默认 currentColor。weight 线宽 0 至 64。
- 每层可用一个 bind，以内部值 × scale + offset 替换 args[index]，索引从 0 开始。缺字段值时隐藏该层。不能拼接路径、属性名或脚本。
- edit 指向可编辑输入，点按或键盘激活定位到表单。带 palette 时循环数值并展示带数字的调色板。palette 是 2 至 32 个颜色，输入为非百分比整数，min 0、max 颜色数减一。
- 权限、安装、报错等界面一律由宿主提供。不得让图形仿冒提示或遮盖表单。联网目标不允许作为 edit、write 或明细输入列。

### 明细与汇总

可选 `"table":{"columns":["cost","sales","total"],"results":["acos","profit"],"sum":["profit"]}`。三组 ID 各至多 12 项且组内唯一。columns 为非百分比输入，results 为输出，都不能为空。sum 是 results 的子集，可为空。其他输入共用。表格按表头的基准单位显示，表单可切显示单位。当前行与表单、图同步。用户可增加、删除行及显隐结果列。首个可见结果用于多行对比，条长表示绝对值，负值变色并显示符号。

从 Excel 粘贴按制表符与换行分隔的纯数字，最多 200 行、100000 字符，按起始单元格覆盖，空白清除，不执行公式。全空行不计，零计入。非空行缺某项则该列合计为空。sum 逐行结算后相加，其他输出用输入合计和共享参数按公式顺序重算，可引用已汇总结果。不要把单行上限、不可相加的输入或无意义的比率用作合计。多行编辑仅在开启恢复时随工作区写入本机，同版本恢复。

### 数值与结算

API 3 输出四则运算以有限的十进制输入转为 BigInt 分数，分子、分母运算上限 512 字符。用户输入、字面量解析、单位换算、旧式输入反求、平方根与显示边界仍受 JavaScript Number 精度限制。超过范围显示错误。不能据此保证任意精度。

输出可用 `"settle":{"digits":2,"mode":"halfUp"}` 在公式内部值上结算，影响后续引用。digits 为 0 至 8，最小单位整数绝对值不得超过 9007199254740991。halfUp 半值远离零，halfEven 半值取偶，floor 向下，ceil 向上，trunc 向零。字段外层 digits 仅影响显示。宿主测试函数 splitAmount 均摊时把余数按顺序分给前几行，尚未作为插件运算符开放。
