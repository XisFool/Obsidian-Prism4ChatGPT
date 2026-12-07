<div align="center">

# Obsidian-Prism4ChatGPT

为 Windows 版 ChatGPT 带来聊天背景、波纹和像素桌宠。

![预览版](https://img.shields.io/badge/release-preview-blue) ![版本](https://img.shields.io/badge/version-0.2.0--preview.13-blue) ![Windows 11 x64](https://img.shields.io/badge/platform-Windows%2011%20x64-blue) [![GPL-3.0-only](https://img.shields.io/badge/license-GPL--3.0--only-green)](./LICENSE)

简体中文 | [English](./docs/README.en.md)

**[下载安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe)** · [发行说明与校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.13)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/screenshots/hero-dark.png">
  <img src="./assets/screenshots/hero-light.png" alt="带有 Prism 背景和桌宠的 Codex 工作区" width="100%">
</picture>

</div>

> 本项目独立维护，与 OpenAI、[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH) 无隶属关系。

## 功能

- **聊天背景**：选择配色、氛围光和场景预设。
- **波纹效果**：点击、打字或移动光标时显示动态效果，可调整强度和帧率。
- **像素桌宠**：在酒馆选择伙伴和阵容，显示在输入框上沿。

![桌宠选角舞台](./assets/screenshots/tavern-stage.png)

## 安装

### 安装前检查

- Windows 11 x64。
- 已安装微软商店版 ChatGPT x64，并在 Codex 模式使用（Chat、Work 模式尚未验证）。
- 需要确认时可在 PowerShell 运行 `Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, InstallLocation`。

### 安装步骤

1. [下载 Windows 安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe)。在发行页面请选择 `.exe` 安装包，不要选择源码压缩包。
2. 运行安装包，按提示完成安装（可加 `/S` 静默安装）。程序会自动注册酒馆插件并创建 **ChatGPT + Prism** 快捷方式，无需手动导入插件。
3. 从开始菜单打开 **ChatGPT + Prism**，背景、波纹和桌宠会自动加载。如果 ChatGPT 已打开且没有调试端口，Prism 会请求它正常退出并重开，请先保存草稿。

安装位置为 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`。升级时运行新安装包覆盖旧版即可，偏好会保留。[发行页面](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.13)提供 SHA-256 校验文件。

如果安装中止，原因会写在 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows\install-error.txt`，处理办法见[常见问题](#常见问题)。

## 快速上手

1. 打开 **ChatGPT + Prism**，或在插件详情页点击 **启用 Prism**（见下文）。
2. 在 Codex 左侧「探索」打开 **打开酒馆**。
3. 选择主题、氛围光、波纹强度与触发方式、桌宠阵容，保存后立即生效。

偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级和卸载都不会丢失。

## 使用

- **调整外观与桌宠**：在 Codex 左侧「探索」打开 **打开酒馆**，选择主题、效果和桌宠阵容。不需要调整时，无需进入酒馆。
- **使用原来的 ChatGPT 图标**：打开 ChatGPT，在 Codex 插件管理的 **Prism Tavern Preview** 详情页点击 **启用 Prism**。完全退出 ChatGPT 后再打开时，需要重新启用。
- **关闭效果**：在插件详情页点击 **关闭 Prism 效果**，无需重启 ChatGPT。
- **卸载**：在 Windows「已安装的应用」中卸载 **ChatGPT + Prism (Preview)**，然后退出并重新打开 ChatGPT。用户偏好会保留。

## 常见问题

- **安装中止，提示「plugin marketplace list 步骤失败（退出码 1）」**：Codex 配置 `~/.codex/config.toml` 中留有指向已删除目录的 `[marketplaces.<名称>]` 注册。备份该文件后删除失效的那一段，再重新运行安装包。
- **酒馆设置能保存，但聊天区没有效果**：先在插件详情页点击 **启用 Prism**；ChatGPT 窗口被最小化或隐藏时不会绘制，请把窗口切到前台。仍不生效时，完全退出 ChatGPT，再从开始菜单打开 **ChatGPT + Prism**。
- **提示「检测到多个 ChatGPT 实例」**：关闭多余的 ChatGPT 窗口或进程后重试。
- **提示「此次启用请求已过期」**：启用请求 8 秒内有效，请在前台 ChatGPT 的插件详情页重新点击。
- **安装时提示 `Prism is still running. Close it and try again.`**：先退出 **ChatGPT + Prism**，或运行 `"%LOCALAPPDATA%\Programs\PrismChatGPTWindows\Prism.Windows.exe" --stop`。

## 给 AI 助手

仓库内的 [`skill/prism-chatgpt-setup/`](./skill/prism-chatgpt-setup/SKILL.md) 是一份 Agent Skill，说明如何把 Prism 安装进 ChatGPT、验证安装状态、排查故障并指导用户上手。AI 助手可以直接阅读该文件；需要自动加载时，把该目录复制到项目的 `.qoder/skills/` 或用户级 skills 目录。

<a id="building-from-source"></a>

## 从源码构建

需要 PowerShell 7、.NET 10 SDK、NSIS 和 npm。从仓库根目录运行，暂存目录必须尚不存在：

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../.agent_reports/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-build'
```

脚本会下载并校验 Node.js 运行时，生成安装包和 SHA-256 文件。可通过 `-Dotnet`、`-MakeNsis` 指定工具路径，或通过 `-NodeArchive` 使用符合固定校验值的本地压缩包。

## 兼容性与许可

本预览版已在 Windows 11 x64、微软商店版 ChatGPT `26.1123.13983.0` 和 `26.1201.5006.0` 的 Codex 环境中测试；其他版本及 Chat、Work 模式尚未验证。中文输入法上屏后的波纹尚未确认。

本项目基于 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)，以 GPL-3.0-only 分发。版权、上游署名与第三方许可见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 和 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
