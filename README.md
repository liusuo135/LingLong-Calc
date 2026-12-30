# 玲珑计算器 · LingLong Calc

**v0.2.0-alpha.3 · 界面预览**　[English](README.en.md)

本分支从 v0.1.12 提取界面和操作逻辑。下载 [LingLong-Calc.html](dist/LingLong-Calc.html) 后可以直接用浏览器打开。

- 基础计算器常驻，支持四则运算、百分比和正负切换。关闭弹窗后按 Enter 计算。每个标签独立运算，最近 50 条记录仅保留在当前页面内。
- 按 Ctrl / ⌘ + K 搜索分类与标签页或新建标签页。可切换、重命名、拖动排序和关闭。首页常驻。
- 收藏夹支持新建、嵌套、改名、同级排序和删除。设置可调整主题、语言、密度、启动动画和标签恢复。
- [插件市场](market/) 提供三级分类、平铺与树状浏览、关键词检索。首次查看分类时从 GitHub 加载目录及图标，之后优先显示本地缓存。支持安装、离线打开、批量管理以及升级。卸载保留插件数据。本地导入尚未开放。
- 使用独立的本地偏好设置。关闭页面后不保留数字输入。

## 开发

使用 Node.js 22 或更高版本，在仓库根目录运行以下命令。

```sh
node tools/build.mjs
node tests/audit.mjs
node tests/calculator.mjs
node tests/catalog.mjs
python tests/ui.py
python tests/packages.py
```

最后一项使用 Python Playwright 和 Chromium。可通过 CHROMIUM 环境变量指定浏览器路径。测试范围见 [QA](docs/QA.md)。

构建不需要下载包。发布 PWA 时使用独立的 HTTPS 路径并保留根目录、dist、图标、清单和 sw.js 的相对位置。首次缓存需要联网。

[GPL-3.0-only](LICENSE) · [商业授权](COMMERCIAL.md) · [来源说明](THIRD-PARTY-NOTICES.md)
