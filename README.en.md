# LingLong Calc

🚧 **Work in progress. Please hold off on using it for real work.**

[简体中文](README.md) · [Open the app](https://liusuo135.github.io/LingLong-Calc/) · [Standard HTML](dist/LingLong-Calc.html)

Small Calculator. Calculate Everything.

LingLong Calc is a local-first calculator platform in a single HTML file. The basic calculator is built in. Plugin authors define the formulas, data and interactions. The host manages the workspace, rendering, permissions and installation.

## Try v0.1.12

Open the app or download the raw HTML file. No account is required. Connect to the GitHub catalog in the plugin market or import a local `.llcalc` file from the sidebar. The four catalog plugins are test samples. Installed offline plugins work without a connection.

Browser storage can be cleared. Export a backup from Settings before switching devices or clearing site data. The [user guide](docs/GUIDE.md) is in Chinese.

## Create a plugin

Give your AI the [SDK entry point](sdk/README.md) or the [offline SDK](dist/LingLong-SDK.zip) and describe what you need. Follow the [validation checklist](sdk/HANDOFF.md). Preview the result in Settings before installing. Publishing to the market is optional.

The current plugin format is UTF-8 JSON using API 3 and spec 2. The downloadable SDK is a ZIP file. ZIP plugins and separate data packages are still in design.

## Work on the host

Read the [maintainer instructions](AGENTS.md), [product principles](docs/VISION.md), [architecture](docs/ARCHITECTURE.md) and [roadmap](docs/ROADMAP.md). See the [build instructions](README.md#参与平台开发) for Node.js 22+ and Python 3. Edit source files and rebuild the distribution.

Project code is licensed under [GPL-3.0-only](LICENSE). See [commercial licensing](COMMERCIAL.md) and [third-party notices](THIRD-PARTY-NOTICES.md).

Designed by 玲珑工坊
