<div align="center">

# Obsidian-Prism4ChatGPT

为 Windows 版 ChatGPT 带来主题、氛围光、波纹和像素桌宠。

![发行状态：预览](https://img.shields.io/badge/release-preview-blue) ![版本：0.2.0-preview.13](https://img.shields.io/badge/version-0.2.0--preview.13-blue) ![Windows 11 x64](https://img.shields.io/badge/platform-Windows%2011%20x64-blue) [![GPL-3.0-only](https://img.shields.io/badge/license-GPL--3.0--only-green)](../LICENSE) [![署名：NOTICE](https://img.shields.io/badge/attribution-NOTICE-orange)](../NOTICE)

[English](../README.md) | 简体中文 (当前)

**[下载 Windows 安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe)** · [发行说明与校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.13)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/screenshots/hero-dark.png">
  <img src="../assets/screenshots/hero-light.png" alt="Codex 工作区，显示 Prism 背景和像素桌宠" width="100%">
</picture>

</div>

浅色工作区图片来自隔离环境中的 preview.8 测试；深色工作区和酒馆图片展示后续界面。

> **非官方项目。** 本项目独立维护，与 OpenAI、[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH) 无隶属关系。

## 核心功能与预览

### 配色、极光与聊天背景

酒馆提供随系统、宿主原色、深空黑曜、暖炭玄岩、白昼冷晶、暖白画册主题，以及全效光学、专注阅读、静谧节能场景预设。可调整氛围光亮度、深色极光风格与光晕范围，以及波纹光谱色调。

![深空黑曜与暖炭玄岩聊天背景对比](../assets/screenshots/themes.png)

*深色 Codex 工作区中的深空黑曜（左）与暖炭玄岩（右）。*

### 点击、打字与光标波纹

点击聊天空白区或在输入框打字可触发波纹；光标掠过聊天空白区时可产生微澜和局部光斑。可调整波纹强度、触发方式、光标效果、目标帧率（60 / 120 / 180 / 原生），以及是否忽略系统减弱动画。启用减少动态效果时，静态背景仍可显示。

![点击、打字和移动光标触发聊天区波纹的动态演示](../assets/screenshots/ripples.webp)

### 酒馆选角舞台与像素桌宠

在选角舞台点击角色、名牌或阵容预设，选择显示在输入框上沿的伙伴。阵容保存在本机；选择「全员休息」可隐藏桌宠。

![酒馆选角舞台](../assets/screenshots/tavern-stage.png)

![酒馆外观与波纹设置](../assets/screenshots/tavern-settings.png)

## 安装与升级

### GitHub Releases 安装包

预览版支持 Windows 11 x64，需要微软商店版 ChatGPT。如果已经安装 ChatGPT，只需安装一次 Prism：

1. [下载安装程序](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe)。在[发行页面](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.13)下载时，请选择 `.exe` 安装包，而不是源码压缩包。
2. 双击运行安装程序，按提示完成安装。安装程序会自动注册 **Prism Tavern Preview** 插件，并在开始菜单创建 **ChatGPT + Prism** 快捷方式，无需手动导入插件。
3. 从开始菜单打开 **ChatGPT + Prism**，背景、波纹和已选择的桌宠会自动加载。如果 ChatGPT 已经打开，Prism 会优先尝试连接；若提示需要正常退出并重开，请在 ChatGPT 中完成退出确认。

升级时运行新安装程序覆盖旧预览版即可，偏好会保留。需要校验下载文件时，可同时下载 [SHA-256 校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe.sha256)，在文件所在目录打开 PowerShell，运行以下命令并确认两个值一致：

```powershell
Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe
Get-Content .\Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe.sha256
```

### 从源码构建

需要 PowerShell 7、.NET 10 SDK、NSIS 和可用的 npm。脚本会下载并校验 Node.js `24.23.0` x64，并将运行环境打包。以下命令从仓库根目录执行；暂存目录必须尚不存在：

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../.agent_reports/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-build'
```

可用 `-Dotnet`、`-MakeNsis` 指定工具路径，或用 `-NodeArchive` 指定符合固定校验值的本地压缩包。脚本生成安装程序和 SHA-256 校验文件，安装包内包含对应源码。使用生成的安装包按上述步骤安装。

## 启动和使用

平时直接从开始菜单打开 **ChatGPT + Prism** 即可，背景、波纹和桌宠会自动加载。在 Codex 左侧「探索」打开 **打开酒馆**，可选择配色、调整光效，并进入选角舞台选择桌宠或阵容预设；不需要调整时，无需进入酒馆。

如果想继续使用原来的 ChatGPT 图标，打开后也可以在 Codex 插件管理中进入 **Prism Tavern Preview** 详情页，点击 **启用 Prism（必要时重启 ChatGPT）**。

使用原图标时，**每次完全退出 ChatGPT 后重新打开，想用 Prism 就再启用一次**。同一次运行期间，切换会话或从托盘恢复窗口会沿用已经启用的状态。偏好和桌宠阵容保存在本机，下次启用时会继续使用。Prism 按需运行，ChatGPT 完全退出后随之结束。

要关闭当前窗口的效果，在 **Prism Tavern Preview** 插件详情页点击 **关闭 Prism 效果**，无需重启 ChatGPT；需要恢复时再次启用 Prism。

## 兼容性与限制

- 已在 Windows 11 x64、微软商店版 ChatGPT `26.1123.13983.0` 的 Codex 环境验证启动器、背景、普通打字与点击波纹和桌宠。在 Store `26.1201.5006.0` 的 Codex 中，已实测从原图标启动、在插件详情页按需启用、自动重开、挂载背景与波纹层和桌宠，以及完全退出后的进程和监听清理。其他版本及 Chat、Work 模式尚未验证。
- **Prism Tavern Preview** 通过 MCP App 提供舞台与外观设置，插件详情页也提供原生设置。偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`。
- 如果酒馆可以保存设置但聊天区没有效果，请按[启动和使用](#启动和使用)为当前窗口启用 Prism。若仍无效果，请完全退出 ChatGPT，再通过 **ChatGPT + Prism** 重新启动。中文输入法上屏后的波纹尚未确认。
- 输入区试管及历史 0.1.x 原型不属于本预览的功能介绍范围。

## 停用与卸载

临时停用时，在插件详情页点击 **关闭 Prism 效果**。卸载时，在 Windows「已安装的应用」中选择 **ChatGPT + Prism (Preview)**，然后退出并重新打开 ChatGPT；用户偏好会保留。如果插件列表中仍有旧版 **Prism Tavern**，可在插件管理中卸载；Windows 预览版使用 **Prism Tavern Preview**。

## 来源与许可

本项目基于 RMvdesi 与上游贡献者的 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH) 的相关素材和实现，以 GPL-3.0-only 分发。详见 [LICENSE](../LICENSE)、[NOTICE](../NOTICE) 和 [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)。
