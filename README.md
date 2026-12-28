# LingLong Calc · 玲珑计算器

🚧 **还没写好，在努力蹬呢，先别用！**

**小小计算器，计算万物。**  
Small Calculator. Calculate Everything.

本地优先 · 单文件 HTML · 按需安装插件

[English](README.en.md) · [在线打开](https://liusuo135.github.io/LingLong-Calc/) · [标准版 HTML](dist/LingLong-Calc.html) · [使用指南](docs/GUIDE.md)

玲珑计算器内置基础计算器。其他计算器由插件提供，作者可以自行设计计算逻辑和交互图形。平台负责工作区、统一呈现、权限和插件管理。

## 试用 v0.1.12

1. 打开在线版，或下载标准版 HTML 原始文件后双击打开。无需注册。
2. 在侧栏打开「插件市场」，连接 GitHub 市场并选择插件。已有 `.llcalc` 文件可直接点「本地导入」。市场中的四个插件仅用于验证平台能力。
3. 已安装的离线插件可断网使用。数据保存在本机浏览器，清理网站数据或更换设备前请先到「设置 → 数据管理」导出备份。

## 用 AI 开发插件

从市场分类进入「用 AI 开发插件」，把提示词和需求发给 AI。也可以直接提供 [SDK 入口](sdk/README.md) 或 [离线 SDK](dist/LingLong-SDK.zip)。在「设置 → AI 开发」校验、预览后再安装。无需上架即可本地使用。

当前插件是 API 3、spec 2 的 JSON 文件。SDK 下载包是 ZIP。插件和扩展数据的双 ZIP 格式仍在设计中。

## 参与平台开发

先读[开发约定](AGENTS.md)，再按顺序查看[产品方向](docs/VISION.md)、[架构决策](docs/ARCHITECTURE.md)和[开发路线](docs/ROADMAP.md)。历次实测见[验收记录](docs/QA.md)。

PWA 自托管时，从项目根目录通过 HTTPS 或 localhost 提供服务，保留 dist 路径和根目录下的清单、图标及 sw.js。

Node.js 22+ 和 Python 3（打包 SDK），无需运行时依赖。模块化源码位于 src，工具按固定顺序组合。修改源码后重新构建，不直接修改发行文件。新增插件或提高包版本时，构建会自动维护 market/releases.json，请将这个文件和产物一起提交。

```sh
node tools/sdk-check.mjs
node --test tests/*.mjs
node tools/audit.mjs
node tools/build.mjs
# 在本机访问 http://127.0.0.1:8080/
python3 -m http.server 8080 --bind 127.0.0.1
```

## 许可

项目自身代码按 [GPL-3.0-only](LICENSE) 提供。其他分发需求可另行洽谈 [商业授权](COMMERCIAL.md)。请保留 [来源与授权记录](THIRD-PARTY-NOTICES.md)。

Designed by 玲珑工坊
