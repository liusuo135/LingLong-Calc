# LingLong Calc 开发入口

先读 [首版计划](docs/V0.1.md)，再按任务读取相关模块。当前 src 模块以同名 .mjs 文件为准。UI 样式在 src/style.css，交互入口在 src/main.mjs，图形在 src/plugin.mjs 与 src/visual.mjs，明细在 src/sheet.mjs。下表为职责划分。核对现有源码和 Git 差异再修改，不覆盖其他人的工作。

| 目录 | 维护范围 |
|---|---|
| src/calculator、src/ui | 传统计算器、侧栏、搜索、主题、移动布局 |
| src/engine、src/visual、src/sheet | 受限公式解释器、校验、通用表单、图形交互 |
| src/market、src/storage | 安装、更新、索引、本地保存和迁移 |
| sdk | 协议、Schema、组件和图标清单、模板、样板、预览和验证工具 |
| plugins | 官方声明式插件，外部 AI 仅维护任务指定的插件 |
| market | 分类和套餐定义、自动生成的索引 |
| tools、tests、.github/workflows | 构建、测试、打包、持续集成 |

核心团队负责所有界面、组件、计算引擎、首批样板、SDK、发布与审核。源码按职责拆分，构建输出单文件 LingLong-Calc.html。禁止直接改构建产物。保持离线可用，不引入运行时 CDN。不得执行插件脚本或将计算内容写入搜索索引、遥测及网络请求。

每次修改记录范围、验证命令、实际结果与未验证项。每次发版核对 SDK 能力清单、规范、Schema、样板、双语提示词、兼容性和测试，按 sdk/CHANGELOG.md 更新审查记录。只读取相关文件，避免反复展开生成的大文件。

## 外部 AI 工作入口

阅读 [插件交接单](sdk/HANDOFF.md)。仅处理明确指派的插件目录。不得修改核心、市场索引、SDK、基准测试和工作流。不得自行发布或修改仓库权限。缺少前置工具时列出缺项，不能声称已通过验收。

