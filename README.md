# LingLong Calc · 玲珑计算器

**小小计算器，计算万物。**  
Small Calculator. Calculate Everything.

本地优先 · 单文件 HTML · 按需安装插件

## 试用 v0.1.0 开发预览

下载 [LingLong-Calc.html](dist/LingLong-Calc.html) 的原始文件，用桌面浏览器打开。首次启动不联网。首页为连续执行的传统计算器。侧栏进入插件中心，可选装百分比、勾股定理和广告分析。可用鼠标、数字键、回车、退格和 Esc。Ctrl / ⌘ + K 搜索插件。

- **标准版**在浏览器 IndexedDB 中保存插件、设置和本机计算历史。浏览器配置、文件位置或网站数据变化可能使数据不可用。不要把浏览器当作唯一备份。
- **便携版**从设置导出含插件的新 HTML，不读写 IndexedDB，不携带历史记录和市场地址。更改后请再次导出。分享前检查插件内容及授权。
- **磁盘备份**可导出 JSON、单独的 .llcalc 或通过支持文件夹授权的浏览器批量读写。文件夹为手动导入导出，不会自动同步。导入文件在本地处理。
- **市场**内置三个离线样板，未启用公网服务。设置可填可信 HTTPS 目录地址，服务器须允许跨域读取。同步下载完整小型目录，自动安装默认关闭。仅对同一来源的插件提供更新，不自动接管本地包和内置包。请自行核实来源，当前不验证发布者签名。

## 开发

Node.js 22+，无需运行时依赖。模块化源码位于 src，工具按固定顺序组合。修改源码后重新构建，不直接修改发行文件。

```sh
node --test tests/*.mjs
node tools/build.mjs
node tools/build.mjs --preview
```

[开发入口](AGENTS.md) · [产品规划](docs/V0.1.md) · [SDK](sdk/SPEC.md) · [插件交接单](sdk/HANDOFF.md) · [测试记录](docs/QA.md)

## 许可

项目自身代码按 [GPL-3.0-only](LICENSE) 提供。其他分发需求可另行洽谈 [商业授权](COMMERCIAL.md)。请保留 [来源与授权记录](THIRD-PARTY-NOTICES.md)。项目尚未公开发行。

Designed by 玲珑工坊

