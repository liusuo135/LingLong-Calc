# LingLong Calc · rebuild

本分支维护界面与原生基础计算器。开发前阅读 README.md 与 docs/QA.md，核对当前分支和差异。分类体系与插件运行方式待单独讨论，不要填入模拟条目或沿用旧数据结构。

修改 src 下的源码。tools/build.mjs 按固定顺序合并脚本和样式，生成 dist/LingLong-Calc.html 与 sw.js。保持单文件离线运行，避免外部依赖。不得读写其他版本存档。

运行 node tools/build.mjs、node tests/audit.mjs 和 python tests/ui.py，记录验证结果与未验证项。同步提交生成物。未经明确要求不发布或修改 main。
