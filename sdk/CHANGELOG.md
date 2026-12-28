# LingLong Calc SDK

## 0.1.9 · API 3 · spec 2 · r4

新增有界迭代、条件和数学表达式，开放嵌套布局、控件、动态单位、矢量坐标、图上锚点和文件意向声明。分类最多三级。单一提示词指向 SDK，离线工具支持合并和验算。旧包可作为表单读取，旧 diagram 无专用渲染。新包升级需提高版本、移除 diagram 并声明 visual。

## 0.1.8 · API 2 · spec 2 · 提示词 r3

- 首次开放声明式绘图、目标反算、行计算和输出结算。[可用能力与规划](capabilities.json) 分开列出。尚未支持的能力不得写入插件。
- 新开发先读 [规范](SPEC.md)、[设计](DESIGN.md) 和 [交接单](HANDOFF.md)。从 [圆环](interactive.json) 或 [电阻](resistor.json) 复制最小工程。三角形及 [旧模板](example.json) 作为 API 1 兼容样本。
- 旧包不自动改写。升级需把 api 提升到 2，保留 spec 2，去掉 diagram，提供 visual、版本更新和回归算例。旧宿主继续使用 v2 提示词，新宿主同步 v3。
- 维护者每次发版核对组件与限制、Schema、规范、样板、双语提示词和版本说明。修改 API 实现时更新适用条目及提示词 revision，运行 node tools/sdk-check.mjs --record 并检查 lock.json 差异。普通构建只检查，不改锁。外部插件作者无需修改 SDK。
