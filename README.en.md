# LingLong Calc

**v0.2.0-alpha.3 · UI preview**　[简体中文](README.md)

Open [LingLong-Calc.html](dist/LingLong-Calc.html) locally. This branch preserves the v0.1.12 interface. The built-in calculator supports arithmetic, percentages and sign changes. Press Enter to calculate after closing a dialog. History lasts for the current page session.

Try tabs, folders, appearance and language settings. The marketplace loads its category tree and SVG paths from GitHub on first use and caches them locally. Search includes device keywords. Install plugins from the marketplace, open them offline, and manage updates in batches. Uninstalling preserves plugin data. Local import is unavailable. Preferences use separate local storage. Numeric inputs are never persisted.

Run `node tools/build.mjs` and `node tests/audit.mjs` with Node.js 22+. For browser checks run `python tests/ui.py` with Playwright and Chromium installed. Deploy the root, dist, icons, manifest and service worker together under a separate HTTPS path for offline caching.

[GPL-3.0-only](LICENSE) · [Commercial licensing](COMMERCIAL.md)
