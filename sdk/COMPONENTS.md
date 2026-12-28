# 组件与布局

可选顶层 layout 是一棵树。叶子直接写输入字段 ID、@results、@visual、@table。所有输入与结果区各出现一次，有图时必须包含图形，有表时必须包含表格。不能重复或遗漏。最多 96 节点，根深度 0，最大深度 6。未声明 layout 使用自动布局。

容器对象使用 kind、children 数组、可选 title 与 en（中英文标题各 1 至 180 字符，需成对）。stack 纵向，row 换行横排，grid 自适应网格，split 宽屏分栏，group 参数组，card 卡片，fold 可折叠且需标题。tabs 和 steps 的直接子节点必须带标题。note 和 warning 只需双语标题，禁止 children。重复行用 table，绘图用 visual。宿主负责统一样式与窄屏换行。

## 输入 control

默认数字框。显式 control 只用于非百分比 fixed 输入，不与输入反求、网络目标、表的逐行列、图上编辑目标混用。定义 kind 并按需添加以下属性。

| kind | 值与选项 |
|---|---|
| number、stepper、range | 数值，可选正 step。range 必须有输入 min 和 max |
| select、search、radio、segments | 单选下拉、可搜索下拉、按钮单选、分段选择。值为从 0 开始的选项序号 |
| multi | 位掩码，选项 i 对应 2 的 i 次方，最多 20 项 |
| switch | 关 0、开 1 |
| date、time | 公历 UTC 1970-01-01 起整数日数、午夜起整数秒数 |
| color | RGB 整数 0 至 16777215 |
| text | 当前标签的本地备注，最多 256 字符，不进入表达式、联网或备份 |

选择类 options 数组每项含 label、en，均非空且至多 60 字符。最多 100 项。可选 when 表达式决定选项可用性。选择类和 switch 可用 remember 为 true 记忆本插件偏好。需要明确初始值时声明 initial，测试输入显式提供数值，校验器不模拟 UI 初始化。

visible、enabled、initial、lower、upper 均为受限表达式。只引用声明顺序更早的输入。隐藏和禁用时视为缺值，恢复时保留原输入。上下限与原始 min/max 取交集。字段首次自动赋值可跟随上游变化，用户编辑优先。输入和输出都可用 unitFrom 指向单选字段，要求 unit 为空且声明 fixed。它只同步显示符号，不换算金额，汇率转换由插件显式声明。

多图使用 visual.kind 为 group，布局树保留一个 @visual，内部 items 和 layout 见 [多图与反推](SPEC.md)。输入反推优先用仪表 inverse，需要切换模式时才声明 solveWhen。布局标题、注释以及警告的 title 和 en 各自上限 180，长文分段。
