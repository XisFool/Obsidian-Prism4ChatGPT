<div align="center">

# Obsidian-Prism4ChatGPT

Themes, ambient light, ripples, and pixel companions for ChatGPT on Windows.

![Release: preview](https://img.shields.io/badge/release-preview-blue) ![Version: 0.2.0-preview.19](https://img.shields.io/badge/version-0.2.0--preview.19-blue) ![Windows 11 x64](https://img.shields.io/badge/platform-Windows%2011%20x64-blue) [![GPL-3.0-only](https://img.shields.io/badge/license-GPL--3.0--only-green)](../LICENSE) [![Attribution: NOTICE](https://img.shields.io/badge/attribution-NOTICE-orange)](../NOTICE)

[简体中文](../README.md) | English (Current)

**[Download the Windows installer](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe)** · [Release notes and checksum](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/screenshots/preview14/obsidian.webp">
  <img src="../assets/screenshots/preview14/crystal.webp" alt="New Codex chat with the Daylight Crystal background and composer" width="100%">
</picture>

</div>

> **Unofficial project.** Independently maintained; not affiliated with OpenAI, [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism), or [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH).

## What’s new in preview.19

- **Quick settings now work in both Codex and ChatGPT**, including ChatGPT Work. In the main chat window, click the prism in the upper right or press **Alt + Shift + P**. Prism now skips hidden title bars so the icon stays on the active page.
- The drawer **previews a palette immediately** when you switch between two dark palettes or two light ones. Saving in the Tavern now triggers a refresh in the chat. When switching between light and dark, Prism waits for ChatGPT to change modes to keep text readable during the transition.

## Six Theme Previews

Each fixed palette also switches ChatGPT's overall color mode. The six screenshots show the same empty Codex chat on Windows at the same size. Compare the background, ambient glow, and composer side by side.

| Dark | Light |
| --- | --- |
| **Deep Space Obsidian** · Cool charcoal-black background<br>![Deep Space Obsidian](../assets/screenshots/preview14/obsidian.webp) | **Daylight Crystal** · Light blue-gray background<br>![Daylight Crystal](../assets/screenshots/preview14/crystal.webp) |
| **Warm Charcoal** · Warm charcoal-black background<br>![Warm Charcoal](../assets/screenshots/preview14/warm.webp) | **Warm White Album** · Warm ivory background<br>![Warm White Album](../assets/screenshots/preview14/alabaster.webp) |

| Follows ChatGPT | Uses ChatGPT's background |
| --- | --- |
| **System (随系统)** · Matches ChatGPT's current appearance, shown in dark mode<br>![System (随系统)](../assets/screenshots/preview14/auto.webp) | **Host colors (宿主原色)** · Uses ChatGPT's background and restores the mode before the first linked change, shown in dark mode<br>![Host colors (宿主原色)](../assets/screenshots/preview14/host.webp) |

To try a palette, press **Alt + Shift + P** in a Codex or ChatGPT chat and choose **外观与波纹** (Appearance and ripples). The Tavern shares these settings.

### Full Optics in Action

Choose **全效光学 (Full Optics)** under **外观与波纹 → 场景预设** in the Tavern, then click an empty spot in the chat. Both screenshots show a ripple spreading across the same empty Codex page with ambient light set to 100%.

| Deep Space Obsidian · Blue-green aurora and a multicolored character ripple | Daylight Crystal · Blue-violet glow and a multicolored character ripple |
| --- | --- |
| ![Full Optics on Deep Space Obsidian](../assets/screenshots/preview14/full-optics-obsidian.webp) | ![Full Optics on Daylight Crystal](../assets/screenshots/preview14/full-optics-crystal.webp) |

## Features and Preview

### Themes, Aurora, and Chat Background

Choose system, host colors, Deep Space Obsidian (深空黑曜), Warm Charcoal (暖炭玄岩), Daylight Crystal (白昼冷晶), or Warm White Album (暖白画册). The Tavern includes Full Optics (全效光学), Focused Reading (专注阅读), and Quiet Energy Saving (静谧节能) presets. Adjust ambient brightness, dark aurora style and glow range, and ripple spectrum.

### Click, Typing, and Cursor Ripples

Click empty chat space or type in the composer to trigger ripples; moving the pointer across empty chat space can create a subtle trail and local glow. Configure ripple strength and triggers, cursor effects, target frame rate (60 / 120 / 180 / native), and the option to ignore the system's reduced-motion setting. The static background can remain when reduced motion is enabled.

![Animated demonstration of chat ripples during a click, typing, and pointer movement](../assets/screenshots/ripples.webp)

### Tavern Stage and Pixel Companions

Choose companions using the characters, nameplates, or lineup presets in the Tavern. Selected companions appear along the top edge of the composer. The lineup is saved locally; select 全员休息 to hide them.

![Tavern character selection stage](../assets/screenshots/tavern-stage.png)

![Tavern appearance and ripple settings](../assets/screenshots/tavern-settings.png)

## Installation and Upgrades

### GitHub Releases Installer

This preview supports Windows 11 x64 and requires the Microsoft Store version of ChatGPT x64.

To check your installation in PowerShell, run `Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, InstallLocation`. The package family is `OpenAI.Codex_2p2nqsd0c76g0`.

1. [Download the installer](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe) from the [preview release](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19). Choose the `.exe` file under **Assets**.
2. Run the installer and follow its prompts. It automatically registers **Prism Tavern Preview** and adds **ChatGPT + Prism** to the Start menu; there is no separate plugin import. `/S` installs silently, but a silent run shows no failure message — check the installer exit code and `install-error.txt` in the installation folder.
3. Open **ChatGPT + Prism** from the Start menu. The background, ripples and selected companions load automatically. If ChatGPT is already open, Prism connects when possible; if it requests a normal quit and restart, complete any confirmation in ChatGPT.

The default installation folder is `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`; if you installed to a custom folder, the installer reuses the location recorded in Windows Installed apps. When installation stops while registering the plugin, check `install-error.txt` in that folder. For failed commands it records the step and exit code, but not the command's own error output; other failures may report an explanation or error code. The file may be left over from an earlier failure — check its modification time first; an installer that aborts earlier (for example while Prism is still running) does not update it. See [Troubleshooting](#troubleshooting).

Before upgrading, save your drafts, wait for running tasks to finish, and quit ChatGPT. Run the new installer over the existing preview to keep your preferences. If it reports that Codex already has another Prism Local marketplace or a Prism Tavern from another installation folder, remove the old Prism plugin or marketplace in ChatGPT plugin management and run the installer again. To verify the download, also download the [SHA-256 file](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256) to the same folder as the installer. Run these PowerShell commands there and compare the hashes.

```powershell
(Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe).Hash
Get-Content .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256
```

`Get-FileHash` is available in Windows PowerShell 5.1 as well as PowerShell 7.

## Quick Start

1. Open **ChatGPT + Prism**, or select **启用 Prism（必要时重启 ChatGPT）** in the plugin details (see below).
2. In the main chat window of Codex or ChatGPT, click the prism in the upper right or press **Alt + Shift + P**. For the full animated stage, choose **打开酒馆** in the plugin details or under **More** (sometimes **Explore**) in the Codex sidebar.
3. Adjust the theme (system / host colors / Deep Space Obsidian / Warm Charcoal / Daylight Crystal / Warm White Album), ambient brightness, ripple strength and trigger (click and typing / click only / typing only), cursor trail and glow, and the companion lineup. The drawer and Tavern share your settings and save changes automatically.

### Prism Dock

Choose **外观与波纹** (Appearance and ripples) for colors and effects or **桌宠** (Companions) to change the lineup. If the title bar has no room for the icon, press **Alt + Shift + P** to open the drawer.

Drag the left edge to resize the drawer or double-click it to reset the width. Pin the drawer for a side-by-side view in wide windows. It overlays the chat when space is tight or the native right panel is open. Press **Esc** inside the drawer to close it.

If neither the icon nor the shortcut works, close any open dialog, return to the main chat, and check that you launched **ChatGPT + Prism**.

### Composer highlights, companion lighting and message bubbles

Version `0.2.0-preview.16` fixed square corners on the colored border in new Codex and ChatGPT chats. The border follows the composer as it expands from one line to multiple lines. Open Codex with **ChatGPT + Prism**, enable the chat background in the Tavern, and set ambient brightness to 35% or higher. Choose a Prism palette to see the message bubble styling as well.

See the [Windows launch and architecture notes (Chinese)](./windows-launch.md) for the limits of the official app icon, the status of the older builds and the verification steps.

- Move the pointer along the inside edge of the composer. The rainbow highlight follows the pointer and fades when it leaves. Nearby companions pick up its color.
- Hover over one of your sent messages to see its highlighted border and sheen. Text selection and links work as usual.
- In the main Codex composer, the larger companions and mini crabs stand on the same top edge. Choose a lineup with mini crabs in the Tavern and return to the composer to see them together.

### Tavern Themes and ChatGPT Appearance

Starting with `0.2.0-preview.14`, you can change ChatGPT's overall color mode from **外观与波纹** in the Tavern.

- Choose **Deep Space Obsidian** or **Warm Charcoal** to switch ChatGPT to dark mode.
- Choose **Daylight Crystal** or **Warm White Album** to switch ChatGPT to light mode.
- Choose **Host colors (宿主原色)** to use ChatGPT's background and restore its color mode from before the first linked selection, including **System**. The original setting is retained through further theme changes and Prism restarts.
- Choose **System (随系统)** to adapt the Prism background to ChatGPT's current appearance. ChatGPT's color mode stays as it is.

If the Tavern reports that the palette was saved but ChatGPT's appearance could not be applied, make sure Prism is enabled and select the palette again. The linkage was verified in Codex mode with Microsoft Store ChatGPT `26.1201.5006.0`.

Preferences are stored at `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json` and survive upgrades and uninstalls. You do not need to open the Tavern if you keep the defaults.

## Building from Source

Requirements: PowerShell 7, the .NET 10 SDK, NSIS, and a working npm. The script downloads and verifies Node.js `24.23.0` x64 and bundles the runtime. Run from the repository root; the staging directory must not already exist:

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../ai_scratchpad/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-staging'
```

Use `-Dotnet` or `-MakeNsis` to specify tool paths, or `-NodeArchive` for a local archive matching the pinned checksum. The script produces an installer and SHA-256 file and includes corresponding source in the installer. The installer is a temporary artifact; clean it up after verification. Follow the installation steps above with the resulting installer.

## Starting and Using Prism

- **Start with effects enabled:** open **ChatGPT + Prism** from the Start menu after installing Prism.
- **Appearance and companions** — Open **打开酒馆** from the Codex sidebar or plugin details, choose a theme and effects, then enter the stage to select companions or a lineup preset. Settings and lineup are stored locally.
- **Enable from the normal ChatGPT shortcut:** open ChatGPT, then in Codex plugin management open **Prism Tavern Preview** and select **启用 Prism（必要时重启 ChatGPT）**. Prism connects to an available window or requests a normal quit and restart if needed; complete any ChatGPT quit confirmation. The hand-off takes only a few seconds, so keep the main ChatGPT window in the foreground while it runs.
- **Turn off the current effects:** in the **Prism Tavern Preview** plugin details, select **关闭 Prism 效果**. This does not require restarting ChatGPT; enable Prism again to restore the effects.

When using the normal ChatGPT shortcut, enable Prism again after fully quitting and reopening ChatGPT. Switching conversations or restoring a window from the tray during the same run retains the enabled state.

## Compatibility and Limitations

- We tested quick settings in Codex and ChatGPT Work in an isolated copy of Microsoft Store ChatGPT `26.1215.2850.0`. In both modes, the prism opened the drawer, all six palette options loaded, and we could switch to the companions tab and close the drawer.
- The composer lighting, companions and message bubbles were tested in a source build with Microsoft Store ChatGPT `26.1209.2770.0` in Codex mode on Windows 11 x64. Earlier previews were tested on `26.1201.5006.0` and `26.1123.13983.0`. On `26.1209.4107.0`, we verified the composer border in new and existing chats in both Codex and ChatGPT modes. We verified the preview.18 drawer in Codex and ripples along the bottom of a ChatGPT conversation in an isolated copy of `26.1212.2500.0`. After installing preview.18 in an isolated copy of `26.1212.4238.0`, we confirmed that the background and click ripples reach the bottom of the ChatGPT conversation even with the Windows setup notice above the composer.
- Prism mounts chat effects through a local loopback connection while its launcher is running.
- **Prism Tavern Preview** provides the stage and appearance settings as an MCP App; plugin details also expose native settings. Preferences are stored at `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`.
- If the Tavern saves settings but effects are absent, enable Prism as described above. If needed, fully exit ChatGPT and restart with **ChatGPT + Prism**. Ripples after committing text with a Chinese input method have not been confirmed.
- The input-area vial and historical 0.1.x prototypes are outside this preview's documented feature set.

## Disable and Uninstall

To temporarily disable the effects, use **关闭 Prism 效果** in the plugin details. To uninstall, select **ChatGPT + Prism (Preview)** in Windows Installed apps, then exit and reopen ChatGPT. Preferences are retained. If an old **Prism Tavern** remains in the plugin list, remove it in plugin management; this Windows preview uses **Prism Tavern Preview**. If uninstalling reports `Could not remove Prism Tavern or the launcher.`, the uninstaller aborts; check `install-error.txt` in the installation folder and see [Troubleshooting](#troubleshooting) before trying again.

## Troubleshooting

- If opening the Tavern from the sidebar shows **未能显示 打开酒馆**, click **重试** (Retry). You can also return to a Codex or ChatGPT chat and press **Alt + Shift + P** to change colors or companions.
- **Installation stops and `install-error.txt` reports that the `plugin marketplace list` step failed (exit code 1):** the `codex plugin marketplace list` command the installer depends on returned non-zero under your Codex configuration, and the installer does not record that command's own error. Run `plugin marketplace list --json` once with the Store-bundled `codex.exe` and read the full error; make sure it uses the same Codex configuration directory as the installation. If it points at a registered marketplace folder that no longer exists, back up `config.toml` in that directory (by default `%USERPROFILE%\.codex\config.toml`, or under `CODEX_HOME` when it is an absolute path), delete that stale registration, and run the installer again. Do not edit the configuration before the cause is confirmed.
- **The Tavern saves settings but no effects appear:** select **启用 Prism（必要时重启 ChatGPT）** in the plugin details; effects are not painted while the ChatGPT window is minimized or hidden, so bring it to the foreground. If that does not help, fully exit ChatGPT and reopen it with **ChatGPT + Prism**.
- **Multiple instances or a conversation open in another app** — Keep the window where you can still type. Once tasks finish, save your drafts and press Ctrl+Q in the extra instance. After upgrading from an older build, quit all ChatGPT instances and reopen **ChatGPT + Prism**. Leave conversation data and lock files intact.
- **"This enable request has expired", or a prompt to click again in the foreground ChatGPT plugin details:** the hand-off takes only a few seconds and the main ChatGPT window must stay in the foreground and visible; click again without switching away.
- **`Prism is still running. Close it and try again.`:** fully exit **ChatGPT + Prism** (confirm that no `Prism.Windows.exe` process remains), then run the installer again.
- **"ChatGPT has not exited yet", or "ChatGPT was reopened through another entry point":** complete the quit confirmation in ChatGPT, or reopen it from the **ChatGPT + Prism** entry point.

## For AI Assistants

[`skill/prism-chatgpt-setup/`](../skill/prism-chatgpt-setup/SKILL.md) in this repository is an Agent Skill describing how to install Prism into ChatGPT, verify the installation, troubleshoot failures, and walk a user through the first steps. An assistant can read that file directly; to load it automatically, copy the folder into the skills directory of the assistant you use (the location differs between tools — check its documentation).

## Credits and License

This project draws on [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by RMvdesi and upstream contributors and [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH). It is distributed under GPL-3.0-only. See [LICENSE](../LICENSE), [NOTICE](../NOTICE), and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
