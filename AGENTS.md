# LingLong Calc · rebuild

本分支维护界面与原生基础计算器。开发前阅读 README.md 与 docs/QA.md，核对当前分支和差异。分类和图标在 market/，校验用 node tests/catalog.mjs。插件格式与运行方式待讨论，不填入模拟插件。

修改 src 下的源码。tools/build.mjs 按固定顺序合并脚本和样式，生成 dist/LingLong-Calc.html 与 sw.js。保持单文件离线运行，避免外部依赖。不得读写其他版本存档。

运行 node tools/build.mjs、node tests/audit.mjs 和 python tests/ui.py，记录验证结果与未验证项。同步提交生成物。

允许自动将重构版预览文件同步到 main 分支的 rebuild/ 目录。未经明确授权，不得修改 main 分支的正式版或该目录以外的任何文件，也不得发布正式版本。
