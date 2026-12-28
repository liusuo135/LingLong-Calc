# LingLong Calc 开发入口

## 每次开发前必读

即使换了对话、模型或开发者，也必须先按顺序读取以下三份文档，再核对最新主线、工作区差异和相关源码。

1. [VISION.md](docs/VISION.md) 确认平台与插件作者的职责。
2. [ARCHITECTURE.md](docs/ARCHITECTURE.md) 区分已上线能力、待实现决策和历史记录。
3. [ROADMAP.md](docs/ROADMAP.md) 确认当前交接点和本轮验收条件。

用户举出的业务案例默认用于理解通用能力。未经明确委托，不开发具体业务插件。遵循当前用户指令，若方向发生变化，同步修订相应文档。历史计划不能覆盖新决策。实际可交付能力须核对 SDK、源码和测试。

## 代码入口

| 入口 | 维护范围 |
|---|---|
| src/main.mjs、calculator.mjs、ui.mjs、workspace.mjs、folders.mjs | 入口、基础计算器、导航、标签页与收藏夹 |
| src/engine.mjs、plugin.mjs、layout.mjs、visual.mjs、sheet.mjs | 受限解释器、验证、表单、布局、图形与明细 |
| src/market.mjs、registry.mjs、queue.mjs、storage.mjs | 市场、分类、安装队列与本地存储 |
| src/index.html、src 下的 CSS、settings.mjs、locale.mjs、pwa.mjs、worker.js | 界面、设置、语言、安装与缓存 |
| [sdk](sdk/README.md) | 已发布协议、能力表、Schema、提示词、校验器与测试样本 |
| plugins、market/releases.json | 验证样本源码与发布时间记录。分类和图标源在 sdk |
| tools、tests | 构建、打包、文档审计、SDK 一致性检查与回归测试 |
| docs、docs/archive | 当前文档与历史资料。历史场景用于评估，不能当作需求单 |

根目录 index.html、清单和图标用于部署。dist 和根目录 sw.js 由构建生成，必须保留在线路径。不要清理旧版仍会读取的提示词或测试引用的样本。

核心团队负责宿主交互、通用组件、受控运行时、安全、SDK、市场和验证样本。专业算法、插件内容和扩展清单由作者维护。源码按职责拆分，构建输出单文件 LingLong-Calc.html。禁止直接改构建产物。保持离线可用，不引入运行时 CDN。现行 v0.1.12 不执行插件脚本。新方向只允许在隔离的插件环境运行，禁止在宿主上下文执行。不得将计算内容写入搜索索引、遥测及网络请求。试验样本不构成技术栈要求。

在 [QA](docs/QA.md) 中记录每次修改的范围、验证命令、实际结果与未验证项。每次发版核对 SDK 能力清单、规范、Schema、验证样本、双语提示词、兼容性和测试，按 sdk/CHANGELOG.md 更新审查记录。只读取相关文件，避免反复展开生成的大文件。

## 外部 AI 工作入口

阅读 [插件交接单](sdk/HANDOFF.md)。仅处理明确指派的插件目录。不得修改核心、市场索引、SDK、基准测试和工作流。不得自行发布或修改仓库权限。缺少前置工具时列出缺项，不能声称已通过验收。
