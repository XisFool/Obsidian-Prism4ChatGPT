<div align="center">

# Obsidian-Prism4ChatGPT

Themes, ambient light, ripples, and pixel companions for ChatGPT on Windows.

![Release: preview](https://img.shields.io/badge/release-preview-blue) ![Version: 0.2.0-preview.11](https://img.shields.io/badge/version-0.2.0--preview.11-blue) ![Windows 11 x64](https://img.shields.io/badge/platform-Windows%2011%20x64-blue) [![GPL-3.0-only](https://img.shields.io/badge/license-GPL--3.0--only-green)](./LICENSE) [![Attribution: NOTICE](https://img.shields.io/badge/attribution-NOTICE-orange)](./NOTICE)

English (Current) | [简体中文](./docs/README.zh-CN.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/screenshots/hero-dark.png">
  <img src="./assets/screenshots/hero-light.png" alt="Codex workspace with a Prism background and pixel companions" width="100%">
</picture>

</div>

The light workspace image comes from an isolated preview.8 test; the dark workspace and Tavern images show the later interface.

> **Unofficial project.** Independently maintained; not affiliated with OpenAI, [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism), or [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH).

## Features and Preview

### Themes, Aurora, and Chat Background

Choose system, host colors, Deep Space Obsidian (深空黑曜), Warm Charcoal (暖炭玄岩), Daylight Crystal (白昼冷晶), or Warm White Album (暖白画册). The Tavern includes Full Optics (全效光学), Focused Reading (专注阅读), and Quiet Energy Saving (静谧节能) presets. Adjust ambient brightness, dark aurora style and glow range, and ripple spectrum.

![Deep Space Obsidian and Warm Charcoal chat backgrounds](./assets/screenshots/themes.png)

*Deep Space Obsidian (left) and Warm Charcoal (right), captured in a dark Codex workspace.*

### Click, Typing, and Cursor Ripples

Click empty chat space or type in the composer to trigger ripples; moving the pointer across empty chat space can create a subtle trail and local glow. Configure ripple strength and triggers, cursor effects, target frame rate (60 / 120 / 180 / native), and the option to ignore the system's reduced-motion setting. The static background can remain when reduced motion is enabled.

![Animated demonstration of chat ripples during a click, typing, and pointer movement](./assets/screenshots/ripples.webp)

### Tavern Stage and Pixel Companions

Choose companions using the characters, nameplates, or lineup presets in the Tavern. Selected companions appear along the top edge of the composer. The lineup is saved locally; select 全员休息 to hide them.

![Tavern character selection stage](./assets/screenshots/tavern-stage.png)

![Tavern appearance and ripple settings](./assets/screenshots/tavern-settings.png)

## Installation and Upgrades

### GitHub Releases Installer

There are currently no published releases. When a Windows x64 installer is available on [GitHub Releases](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases), download `Prism-for-ChatGPT-<version>-win-x64.exe` and its `.sha256` file. Until then, use the source build below or an existing local preview installer.

Before running an installer, compare its hash with the value in the accompanying checksum file:

```powershell
Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-<version>-win-x64.exe
Get-Content .\Prism-for-ChatGPT-<version>-win-x64.exe.sha256
```

Replace `<version>` with the actual version and confirm that the hash values match. Install the Microsoft Store version of ChatGPT and run the installer; an existing preview can be upgraded in place. Open **ChatGPT + Prism** from the Start menu. If ChatGPT is already open, Prism connects when possible. Otherwise it requests a normal quit and reopens ChatGPT automatically. Complete any quit confirmation that ChatGPT displays. In Codex, open **Explore** on the left, find **打开酒馆**, and optionally pin it to the sidebar. Open it to choose companions and switch between the stage and appearance settings.

### Building from Source

Requirements: PowerShell, the .NET 10 SDK, NSIS, and a working npm. The script downloads and verifies Node.js `24.23.0` x64 and bundles the runtime. Run from the repository root; the staging directory must not already exist:

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../.agent_reports/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-build'
```

Use `-Dotnet` or `-MakeNsis` to specify tool paths, or `-NodeArchive` for a local archive matching the pinned checksum. The script produces an installer and SHA-256 file and includes corresponding source in the installer. Follow the installation steps above with the resulting installer.

## Compatibility and Limitations

- Windows 11 x64 and Microsoft Store ChatGPT `26.1123.13983.0` were tested in Codex, including launcher, background, ordinary typing and click ripples, and companions. Store `26.1201.5006.0` was subsequently checked for Tavern entry, layout, and native settings; this does not establish full effects compatibility on that version. Other versions and Chat or Work modes remain unverified.
- **ChatGPT + Prism** starts the Store client and mounts the chat effects through a local loopback connection. The launcher must remain running. The ordinary ChatGPT shortcut can still open the Tavern but uses the native chat appearance.
- **Prism Tavern Preview** provides the stage and appearance settings as an MCP App; plugin details also expose native settings. Preferences are stored at `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`.
- If the Tavern saves settings but effects are absent, fully exit ChatGPT and restart with **ChatGPT + Prism**. Ripples after committing text with a Chinese input method have not been confirmed.
- The input-area vial and historical 0.1.x prototypes are outside this preview's documented feature set.

## Disable and Uninstall

To temporarily disable the effects, exit ChatGPT from the tray and reopen it using the ordinary **ChatGPT** shortcut. To uninstall, select **ChatGPT + Prism (Preview)** in Windows Installed apps, then exit and reopen ChatGPT. Preferences are retained. If an old **Prism Tavern** remains in the plugin list, remove it in plugin management; this Windows preview uses **Prism Tavern Preview**.

## Credits and License

This project draws on [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by RMvdesi and upstream contributors and [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH). It is distributed under GPL-3.0-only. See [LICENSE](./LICENSE), [NOTICE](./NOTICE), and [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
