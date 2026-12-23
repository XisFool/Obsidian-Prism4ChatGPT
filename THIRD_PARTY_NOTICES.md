# Third-Party Open Source Notices & Upstream Credits

> **Non-Affiliation & Trademark Disclaimer**
>
> **Obsidian-Prism4ChatGPT is an independent open-source project and is not affiliated with or endorsed by OpenAI, Google LLC, Obsidian Prism, or LumaTide (formerly Obsidian-Prism4DSH).**
> "OpenAI", "ChatGPT", "Codex", "Antigravity", and "Google" are trademarks or product names of their respective owners, referenced solely for descriptive compatibility purposes.

---

## 0. Downstream & Upstream License Summary

**Obsidian-Prism4ChatGPT** (<https://github.com/XisFool/Obsidian-Prism4ChatGPT>) is a Windows ChatGPT adaptation (`GPL-3.0-only`) modified during 2026-12 based on:

- **Obsidian Prism** (<https://github.com/RMvdesi/obsidian-prism>, `Copyright (C) 2026 RMvdesi`, `GPL-3.0-only`) — palettes, WebGL2 ripple core (`vendor/prism/ripple-core.js`), pixel mascot rig (`vendor/prism/dual-mascot-rig.js`), Tavern WebGL stage (`vendor/prism/octopath-stage-webgl.js`), composer rim highlight adaptation (`windows/renderer.mjs`), and visual accent adaptation (`windows/background.mjs`, adapted 2026-12-12).
- **LumaTide · 光汐 (formerly Obsidian-Prism4DSH)** (<https://github.com/Xintao-H/dsh-lumatide>, `GPL-3.0-only`) — adapted Tavern stage controller (`vendor/prism/panel-stage.mjs`), dark aurora adaptation reference (`windows/background.mjs`), and settings grouping reference.

Any derivative work or modified redistribution MUST remain open-source under **GPL-3.0** and preserve full attribution to **RMvdesi / Obsidian Prism**, **Xintao-H / LumaTide**, and the upstream MIT notices below. See [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE).

---

## 1. Upstream MIT Components Present or Inherited via Obsidian Prism

The following MIT-licensed upstream projects are credited and preserved from **Obsidian Prism** (`THIRD_PARTY_NOTICES.md`). **Scope note**: Antigravity-only modules (`vendor/pulse-dashboard/`, `vendor/effort-slider/`, `vendor/host-i18n/`) are **NOT** included in this repository's Windows ChatGPT build; their upstream notices are retained below for full provenance of inherited code and design references.

### 1.1 `0DNANCY/agy-claude-style` *(active foundation via Obsidian Prism)*
- **Repository**: <https://github.com/0DNANCY/agy-claude-style>
- **Copyright**: `Copyright (c) 2026 0DNANCY`
- **Original License**: MIT License
- **Scope**: Optical UI theme foundation, WebGL2 horizon glow & character matrix ripple field, pixel mascot rig foundation, and Tavern stage lineage. (This Windows repository bundles JS/TS assets using `esbuild` rather than the upstream bundler.)

### 1.2 `wp3171216237/dsh-TUI` (`assets/deepy`) *(active mascot reference in `vendor/prism/dual-mascot-rig.js`)*
- **Repository**: <https://github.com/wp3171216237/dsh-TUI>
- **Copyright**: `Copyright (c) 2026 chimney (@wp3171216237)`
- **Original License**: MIT License (compatible with `GPL-3.0-only`)
- **Contribution**: Visual silhouette, cobalt-blue + white-belly palette, and water-spout animation concept of the **Deepy** DeepSeek pixel whale mascot, adapted into the `16×10` zero-outline `PX=3` pixel grammar inside `vendor/prism/dual-mascot-rig.js`.

### 1.3 Upstream Obsidian Prism Modules Not Bundled Here *(retained for provenance)*
- **`ATtacK030130/antigrative-dashboard` (`v0.9.1`)** — <https://github.com/ATtacK030130/antigrative-dashboard>, `Copyright (c) 2026 AG Pulse contributors` (MIT License). Used in upstream Obsidian Prism for telemetry/quota dashboards; not bundled in Obsidian-Prism4ChatGPT.
- **`LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`** — <https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider>, `Copyright (c) 2026 月上寒 (LLYSH-HANNARI)` (MIT License). Used in upstream Obsidian Prism for reasoning effort sliders; not bundled in Obsidian-Prism4ChatGPT.
- **`yiheng8023/antigravity-chinese` (`v3.3.63`)** — <https://github.com/yiheng8023/antigravity-chinese>, `Copyright (c) 2026 Antigravity Chinese Localization Contributors` (MIT License). Used in upstream Obsidian Prism for Antigravity localization; not bundled in Obsidian-Prism4ChatGPT.

---

## 2. Upstream Design Inspiration Credits (via Obsidian Prism)

- **`Nwflower/dsh-claude-style`** (<https://github.com/Nwflower/dsh-claude-style>) — Minimalist typography, clean composer framing, and warm alabaster daylight palette inspiration.
- **`Microqian2th/dsh-codex-effort-slider`** (<https://github.com/Microqian2th/dsh-codex-effort-slider>) — Historical upstream motion reference.
- **`mobius/dsh-performance-slider`** (<https://github.com/mobius/dsh-performance-slider>) — Performance tier slider feedback inspiration.
- **`claudenoshujin/claude-web`** (by `lulu`, <https://github.com/claudenoshujin/claude-web>) — Mascot pile & micro-ecology interaction inspiration (clean-room implementation).

---

## 3. Bundled npm Dependencies & Runtimes (Windows Installer)

The Windows release installer also bundles third-party packages and runtimes whose complete license texts are shipped alongside the installed files:

- **npm dependencies** bundled into `plugins/prism/dist/server.cjs` and `tavern.html` (including `@modelcontextprotocol/ext-apps`, `@modelcontextprotocol/sdk`, `ajv`, `fast-uri`, `graceful-fs`, `proper-lockfile`, `signal-exit`, `zod`, `zod-to-json-schema`, etc.): full notices in `marketplace/plugins/prism/dist/npm-notices.txt` (generated from `plugins/prism/build.mjs`).
- **Node.js `24.23.0` x64 runtime**: full license text in `marketplace/plugins/prism/runtime/LICENSE`.
- **.NET 10 runtime** (self-contained `Prism.Windows.exe`): full notices in `dotnet-LICENSE.txt` and `dotnet-ThirdPartyNotices.txt`.

---

## 4. Preserved Upstream MIT License Text

```text
MIT License

Copyright (c) 2026 0DNANCY (agy-claude-style)
Copyright (c) 2026 AG Pulse contributors (antigrative-dashboard)
Copyright (c) 2026 月上寒 / LLYSH-HANNARI (antigravity-Codex-Claude-effort-slider)
Copyright (c) 2026 Antigravity Chinese Localization Contributors (yiheng8023/antigravity-chinese)
Copyright (c) 2026 chimney / @wp3171216237 (dsh-TUI / Deepy mascot reference)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
