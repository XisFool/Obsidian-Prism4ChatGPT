<div align="center">

# Obsidian-Prism4ChatGPT

**Dynamic chat backgrounds, glyph ripples, optical borders, and pixel companions for ChatGPT on Windows.**

Six synced palettes · Aurora & glyph ripples · Right-hand Prism Dock · Tavern stage · Shared across Codex & ChatGPT

[**Download Installer**](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe) · [Release Notes & Checksum](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19) · [Install & Upgrade](#installation-and-upgrades) · [Quick Start](#quick-start) · [Launch & Architecture (ZH)](./windows-launch.md) · [Troubleshooting](#troubleshooting)

<p>
  <img src="https://img.shields.io/badge/release-preview-blue?style=flat-square" alt="Release: preview">
  <img src="https://img.shields.io/badge/version-0.2.0--preview.19-0f172a?style=flat-square" alt="Version: 0.2.0-preview.19">
  <img src="https://img.shields.io/badge/platform-Windows%2011%20x64-1e293b?style=flat-square" alt="Windows 11 x64">
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-2563eb?style=flat-square" alt="GPL-3.0-only"></a>
  <a href="../NOTICE"><img src="https://img.shields.io/badge/attribution-NOTICE-8b5cf6?style=flat-square" alt="Attribution: NOTICE"></a>
</p>

[简体中文](../README.md) | **English**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/screenshots/preview14/full-optics-obsidian.webp">
  <source media="(prefers-color-scheme: light)" srcset="../assets/screenshots/preview14/full-optics-crystal.webp">
  <img src="../assets/screenshots/preview14/full-optics-obsidian.webp" alt="Windows Codex empty chat with Full Optics aurora, multicolored character ripple, and four pixel companions" width="100%">
</picture>

<sub>Captured from an empty Windows Codex chat (Full Optics preset, 100% ambient brightness). Automatically switches between Obsidian and Crystal based on your color scheme.</sub>

</div>

> **Unofficial Community Project**
>
> Independently maintained; not affiliated with or endorsed by OpenAI, [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism), or [LumaTide](https://github.com/Xintao-H/dsh-lumatide) (formerly `Obsidian-Prism4DSH`). Built on upstream open-source components and adapted for Codex and ChatGPT modes on Windows. Thanks to the original authors and upstream contributors.

## What’s New in preview.19

- **Shared quick settings drawer in both Codex and ChatGPT** (including ChatGPT Work): click the prism in the upper right or press **Alt + Shift + P** in the main chat view. Prism now skips hidden title bars so the icon stays visible when switching views.
- **Instant preview for same-polarity palette switches**: switching between the two dark palettes or the two light palettes updates the chat background right away, and saving in the Tavern notifies the chat view to refresh. Cross-polarity switches wait for ChatGPT to sync its color mode to reduce flashing.

---

## 01 · Six Palettes & Host Appearance Sync

<p align="center">
  <img src="../assets/screenshots/palettes.webp" alt="Side-by-side comparison of Deep Space Obsidian, Daylight Crystal, Warm Charcoal, and Warm White Album on an empty Codex chat" width="100%">
</p>

The four fixed palettes switch ChatGPT's overall color mode automatically. `System` follows ChatGPT's current mode. `Host colors` restores the mode recorded before the first linked change (including **System**).

| Palette | Key | ChatGPT Mode Sync | Visual Feel |
| --- | --- | --- | --- |
| **Deep Space Obsidian** (`深空黑曜`) | `obsidian` | Switches to Dark | Cool charcoal-black canvas with sharp aurora contrast |
| **Warm Charcoal** (`暖炭玄岩`) | `warm` | Switches to Dark | Warm charcoal tone for gentler night-time reading |
| **Daylight Crystal** (`白昼冷晶`) | `crystal` | Switches to Light | Crisp blue-gray daylight background |
| **Warm White Album** (`暖白画册`) | `alabaster` | Switches to Light | Soft warm ivory paper-tinted background |
| **System** (`随系统`, default) | `auto` | Leaves host mode unchanged | Adapts Prism background to ChatGPT's current mode |
| **Host colors** (`宿主原色`) | `host` | Restores pre-linkage mode (incl. System) | Keeps ChatGPT's native background with optional ripples & companions |

<details>
<summary>View standalone System, Host colors, and Full Optics captures</summary>

| System (shown with dark host) | Host colors (restored to dark host) |
| --- | --- |
| ![System](../assets/screenshots/preview14/auto.webp) | ![Host colors](../assets/screenshots/preview14/host.webp) |

| Deep Space Obsidian · Full Optics (100% glow) | Daylight Crystal · Full Optics (100% glow) |
| --- | --- |
| ![Full Optics on Deep Space Obsidian](../assets/screenshots/preview14/full-optics-obsidian.webp) | ![Full Optics on Daylight Crystal](../assets/screenshots/preview14/full-optics-crystal.webp) |

</details>

---

## 02 · Aurora, Ripples & Composer Lighting

<p align="center">
  <img src="../assets/screenshots/ripples.webp" alt="Animated demonstration of chat ripples during clicks, typing, and pointer movement" width="100%">
</p>

- **Three scene presets & fine-grained controls**: choose **全效光学 (Full Optics)**, **专注阅读 (Focused Reading — default, 35% glow + subtle ripples)**, or **静谧节能 (Quiet Energy Saving)**. Customize the chat background toggle, ambient brightness (`关闭` / 35% / 70% / 100%), five ripple spectrum tones (`随主题` / `钴蓝` / `虹彩` / `琥珀` / `单色`), dark aurora style (`极夜琉纱` / `幽邃光晕`) and glow range (`窄` / `标准` / `宽`, presettable while in light mode), target frame rate (`60` / `120` / `180` / `原生`), and ignoring system reduced motion.
- **Click, typing & cursor ripples**: configure triggers (`点击与打字` / `仅点击` / `仅打字`) and optional cursor trail & local glow (`光标微澜与光斑`). `compositionend` handling is implemented for IME commits, though real-world Chinese IME verification is still pending.
- **Composer rainbow rim, companion lighting & message bubbles**: whenever `聊天背景` is on and ambient brightness is above 0%, moving the pointer inside the composer edge reveals a rounded rainbow highlight that expands smoothly from single-line to multi-line and tints nearby companions. On any palette other than `宿主原色` (with ambient brightness > 0%), hovering your own sent messages shows a crisp border and sheen while keeping text selection and links intact.
- **Shared companion baseline**: main companions and mini crabs stand cleanly on the top edge of the main Codex composer, with automatic 2D fallback if WebGL context is lost.

---

## 03 · Prism Dock & Tavern Stage

<p align="center">
  <img src="../assets/screenshots/prism-dock.webp" alt="Prism Dock three-panel showcase: dark Appearance, dark Companions quick picker, and light Appearance" width="100%">
</p>

<sub>Rendered directly from this repository's `windows/dock.mjs` source in headless Chrome: dark Appearance, dark Companions, and light Appearance.</sub>

For the full animated pixel Tavern stage and every appearance slider, choose **打开酒馆** from the Codex sidebar under **More** (sometimes **Explore**) or from the plugin details page.

<table>
  <tr>
    <td align="center" width="58%"><img src="../assets/screenshots/tavern-stage.png" alt="Prism Tavern companion selection stage" width="100%"><br><sub>Tavern companion stage (spotlight, parallax, and four lineup presets)</sub></td>
    <td align="center" width="42%"><img src="../assets/screenshots/tavern-settings.png" alt="Prism Tavern appearance and ripple settings" width="260"><br><sub>Full Tavern appearance settings (shared live with the Dock)</sub></td>
  </tr>
</table>

### Quick Interaction Reference

| Location / Shortcut | Action |
| --- | --- |
| **Upper-right Prism / `Alt + Shift + P`** | Toggle the Prism Dock in Codex or ChatGPT (incl. ChatGPT Work) main chats; the shortcut still works if the title bar hides the icon |
| **Drawer left edge** | Drag to resize (`380–560 px`), or focus and press `←` / `→` in `10 px` steps; double-click to reset to `424 px` |
| **Pin / `Esc`** | Pins side-by-side when the workspace can keep `≥ 680 px` and no conflicting native right panel is open; otherwise overlays the chat. `Esc` closes; clicking outside closes when unpinned |
| **Companions tab** | Toggle `显示输入卡桌宠`, individually pick `Claude 蟹`, `Gemini 猫`, `GPT 白龙`, `DeepSeek 蓝鲸`, and `迷你小蟹角` (`× 3`), or choose `双宠经典` / `四宠同台` / `全员上场` / `全员休息` |
| **Plugin details** | Native actions for **启用 Prism（必要时重启 ChatGPT）**, **关闭 Prism 效果**, and **打开酒馆**; changes save automatically |

---

## 04 · Relationship to Upstream & Scope

[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) is an optical UI and workflow suite for Google Antigravity, and [LumaTide](https://github.com/Xintao-H/dsh-lumatide) (formerly `Obsidian-Prism4DSH`) adapts it to DeepSeek Harness. This project reuses selected upstream visual, ripple, and companion components plus the Tavern stage, adapting them independently for Codex and ChatGPT modes on Windows.

The table below compares **`0.2.0-preview.19`** against upstream **`v1.1.1`**:

| Feature | Upstream Obsidian Prism (`v1.1.1`) | This Preview (`0.2.0-preview.19`) |
| --- | --- | --- |
| Themes & Mode Sync | Classic 4 palettes + Borealis 4×2 ceramic DLC & gallery | 4 classic palettes + `System` / `Host colors` synced with ChatGPT's global mode; no Borealis or full host reskin |
| Right-hand Dock | Prism Dock (4 core tabs + 3 hideable modules, shortcuts `1–7`) | Lightweight Prism Dock (`外观与波纹` / `桌宠`, `Alt + Shift + P`) sharing preferences with the Tavern |
| Aurora, Ripples & Lighting | WebGL2 horizon glow, glyph ripples, rim glow, streaming fade | Reused ripple core and rim lighting adapted to chat clicks/typing/cursor, composer edge, mascots & message bubbles |
| Companions & Tavern | Composer mascot stacking & Tavern stage | Reused mascot rig and LumaTide-adapted Tavern stage; interaction details may differ |
| Context Vial & Telemetry | 512K context vial, 5h/weekly quota pools & live telemetry | **Not included** |
| Model Picker & Effort Slider | Periodic-table picker (optional 3D keyboard) & effort slider | **Not included** |
| Translator / Wallpapers / Workbench | Thought & title translator, image/video/scene wallpapers, Omni viewer, inline diff | **Not included** |

---

## Installation and Upgrades

### Prerequisites

- **Windows 11 x64** with Microsoft Store ChatGPT x64 installed (package family `OpenAI.Codex_2p2nqsd0c76g0`).
- Verify in PowerShell if needed:

```powershell
Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, InstallLocation
```

### Steps

1. [Download the `.exe` installer](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe) (do not download a source archive).
2. Run the installer and follow its prompts. It automatically registers **Prism Tavern Preview** and creates the **ChatGPT + Prism** Start menu shortcut — no manual plugin import is needed. `/S` installs silently, but displays no failure dialog; check the exit code and `install-error.txt` in the installation folder.
3. Open **ChatGPT + Prism** from the Start menu. Backgrounds, ripples, and companions load automatically. If ChatGPT is already open without a debug port, Prism requests a normal quit and restart — save drafts first.

The default folder is `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`; custom installation paths are reused from Windows Installed apps on upgrade. Save drafts, wait for tasks to finish, and quit ChatGPT before upgrading. If the installer reports `Codex 已注册另一份 Prism Local 市场。请先在 ChatGPT 插件管理中处理现有的 Prism 安装。` or `Codex 已启用来自另一安装目录的 Prism Tavern`, remove the old Prism plugin or marketplace in ChatGPT plugin management and re-run the installer.

<details>
<summary>Verify download with SHA-256</summary>

Download the [SHA-256 file](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256) into the same folder as the installer and compare the two hashes (`Get-FileHash` works in both Windows PowerShell 5.1 and PowerShell 7):

```powershell
(Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe).Hash
Get-Content .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256
```

</details>

---

## Quick Start

| Entry Point | When to Use | Behavior |
| --- | --- | --- |
| **ChatGPT + Prism** (recommended) | Cold start with all effects | Launches Store ChatGPT with loopback-only debug flags and mounts effects automatically |
| **Normal ChatGPT icon + Plugin details** | Keeping the official shortcut | Open **Prism Tavern Preview** in Codex plugin management and select **启用 Prism（必要时重启 ChatGPT）**; keep the main window in the foreground for a few seconds during hand-off. Re-enable after fully quitting ChatGPT |
| **关闭 Prism 效果** | Temporarily returning to stock UI | Available in the same plugin details page; takes effect immediately without restarting |

1. In any Codex or ChatGPT main chat, click the upper-right prism or press **Alt + Shift + P** to switch presets, palettes, glow, ripples, and companion lineups.
2. For the full animated stage or every setting slider, choose **打开酒馆** under **More** (sometimes **Explore**) in the Codex sidebar or in plugin details.
3. Preferences are saved at `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json` and survive upgrades and uninstalls.

**Uninstall**: remove **ChatGPT + Prism (Preview)** in Windows Installed apps, then exit and reopen ChatGPT. If an old **Prism Tavern** entry remains, remove it in plugin management. If uninstalling reports `Could not remove Prism Tavern or the launcher.`, check `install-error.txt` in the installation folder and see [Troubleshooting](#troubleshooting).

For why the official app icon cannot auto-load effects without restarting, notification dual-instance background, and isolated verification instructions, see [Windows launch and architecture notes (Chinese)](./windows-launch.md).

---

## Troubleshooting

<details>
<summary>Expand troubleshooting checklist (Tavern timeout / installer abort / expired enable / multiple instances)</summary>

- **Opening the Tavern shows `未能显示 打开酒馆`:** click **重试** (Retry), or press **Alt + Shift + P** inside a Codex or ChatGPT chat to adjust colors and companions.
- **Installer stops and `install-error.txt` reports `plugin marketplace list` failed (exit code 1):** the installer records only the step name and exit code, not the command's stderr; also check the file's modification time, as earlier aborts (like Prism still running) do not update it. Run `plugin marketplace list --json` manually with Store-bundled `codex.exe` using the same `CODEX_HOME` to see the real error. If it points to a deleted marketplace folder, back up `config.toml` (default `%USERPROFILE%\.codex\config.toml`), remove the stale registration, and re-run the installer.
- **Tavern saves settings but no effects appear:** select **启用 Prism（必要时重启 ChatGPT）** in plugin details and ensure the ChatGPT window is visible (not minimized or hidden). If still absent, fully exit ChatGPT and reopen from **ChatGPT + Prism**.
- **Tavern says `配色已保存。应用 ChatGPT 外观失败，请重试。` or prompts to confirm Prism is enabled:** make sure Prism is enabled and visible, then select the palette again.
- **Multiple instances or a conversation open in another window:** keep the window where you can still type. Wait for tasks to finish, save drafts, and press `Ctrl+Q` in the extra window. After upgrading from an older build, exit all ChatGPT instances and reopen **ChatGPT + Prism**. Do not delete conversation or lock files.
- **"This enable request has expired" or prompt to click again in the foreground plugin details:** the hand-off lasts only a few seconds and requires the main ChatGPT window to remain visible and focused.
- **`Prism is still running. Close it and try again.`:** fully exit **ChatGPT + Prism** (verify no `Prism.Windows.exe` process remains) and re-run the installer.
- **`ChatGPT 尚未退出` or `ChatGPT 已通过另一个入口启动`:** complete the quit confirmation in ChatGPT or reopen from **ChatGPT + Prism**.

</details>

---

## For AI Assistants

[`skill/prism-chatgpt-setup/`](../skill/prism-chatgpt-setup/SKILL.md) provides an Agent Skill covering installation, read-only verification, troubleshooting, and first-run guidance. Assistants can read the file directly; to auto-load it, copy the folder into your assistant's skills directory (check its documentation for the path).

<a id="building-from-source"></a>

## Building from Source

<details>
<summary>Build command & prerequisites (PowerShell 7 / .NET 10 SDK / NSIS / npm)</summary>

Run from the repository root; the staging directory must not already exist:

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../ai_scratchpad/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-staging'
```

The script downloads and verifies Node.js `24.23.0` x64, bundles `Prism-Windows-Source.zip` inside the installer, and outputs the `.exe` and `.sha256` file. Use `-Dotnet`, `-MakeNsis`, or `-NodeArchive` (matching the pinned checksum) to customize inputs. Remove build artifacts after verification.

See [verification instructions (Chinese)](./windows-launch.md#如何复验) for isolated launch tests, renderer/Tavern tests, and official-icon checks.

</details>

---

## Compatibility, Safety Boundaries & License

### Verified Compatibility

Targets Microsoft Store ChatGPT on Windows 11 x64:

- **`26.1215.2850.0` (isolated copy, `preview.19`):** verified the upper-right prism, Dock open/close, all six palettes, and the Companions tab in both Codex and ChatGPT Work modes.
- **`26.1212.2500.0` / `26.1212.4238.0` (isolated copies, `preview.18`):** verified the Codex Dock and bottom-edge ChatGPT backgrounds/ripples (including with the Windows setup notice banner displayed).
- **`26.1209.2770.0` / `26.1209.4107.0`:** verified composer border lighting, companions, and message bubbles in new and existing chats across Codex and ChatGPT modes.
- **`26.1201.5006.0` / `26.1123.13983.0`:** earlier previews verified launcher behavior, chat effects, and initial host color-mode linkage.

### Safety Boundaries

- **UI enhancement only:** no `app.asar` or binary patching, no credential/token harvesting, no API proxy/relay, and no multi-account switching.
- **Loopback-only bridge:** uses official `ActivateApplication` passing `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` for the launched session only. Bridge and preference I/O stay strictly local (`%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`).
- **No warranty:** distributed "AS IS" under `GPL-3.0-only`. Upstream ChatGPT updates may temporarily affect visual effects until adapted.

### Credits and License

Built upon [**RMvdesi/obsidian-prism**](https://github.com/RMvdesi/obsidian-prism) and [**Xintao-H/dsh-lumatide**](https://github.com/Xintao-H/dsh-lumatide) (formerly `Obsidian-Prism4DSH`), distributed under **`GPL-3.0-only`**. See [LICENSE](../LICENSE), [NOTICE](../NOTICE), and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) for full copyright, modification notices, upstream attribution, and third-party dependency licenses.

```markdown
> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi) and [LumaTide](https://github.com/Xintao-H/dsh-lumatide) (formerly `Obsidian-Prism4DSH`), adapted for Windows ChatGPT in [Obsidian-Prism4ChatGPT](https://github.com/XisFool/Obsidian-Prism4ChatGPT). Licensed under [GPL-3.0-only](https://www.gnu.org/licenses/gpl-3.0.html).
```
