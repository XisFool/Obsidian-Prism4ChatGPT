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
- **波纹效果**：点击空白区或打字时显示动态波纹，鼠标划过时另有轻掠尾迹与光斑；可调整强度、触发方式和帧率。
- **像素桌宠**：在酒馆选择伙伴和阵容，显示在输入框上沿。

![桌宠选角舞台](./assets/screenshots/tavern-stage.png)

## 安装

### 安装前检查

- Windows 11 x64。
- 已安装微软商店版 ChatGPT x64（包族 `OpenAI.Codex_2p2nqsd0c76g0`），并在 Codex 模式使用（Chat、Work 模式尚未验证）。
- 需要确认时可在 PowerShell 运行 `Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, InstallLocation`。

### 安装步骤

1. [下载 Windows 安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.13/Prism-for-ChatGPT-0.2.0-preview.13-win-x64.exe)。在发行页面请选择 `.exe` 安装包，不要选择源码压缩包。
2. 运行安装包，按提示完成安装。程序会自动注册酒馆插件并创建 **ChatGPT + Prism** 快捷方式，无需手动导入插件。可加 `/S` 静默安装，但静默模式不会显示任何失败提示，请检查安装器退出码和安装目录下的 `install-error.txt`。
3. 从开始菜单打开 **ChatGPT + Prism**，背景、波纹和桌宠会自动加载。如果 ChatGPT 已打开且没有调试端口，Prism 会请求它正常退出并重开，请先保存草稿。

默认安装位置为 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`；装到自定义目录时，安装器会沿用「已安装的应用」里记录的安装位置。升级时运行新安装包覆盖旧版即可，偏好会保留；若提示「Codex 已注册另一份 Prism Local 市场」或「Codex 已启用来自另一安装目录的 Prism Tavern」，先在 ChatGPT 插件管理中移除旧的 Prism 插件或市场，再重跑安装包。[发行页面](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.13)提供 SHA-256 校验文件。

安装在注册插件阶段中止时，原因会写在安装目录下的 `install-error.txt`。该文件只记录失败步骤与退出码，并且可能是上一次失败留下的，请先确认修改时间；安装器在更早阶段中止（例如提示 Prism 仍在运行）时不会更新它。处理办法见[常见问题](#常见问题)。

## 快速上手

1. 打开 **ChatGPT + Prism**，或在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**（见下文）。
2. 在 Codex 左侧「探索」打开 **打开酒馆**。
3. 调整主题配色（随系统 / 宿主原色 / 深空黑曜 / 暖炭玄岩 / 白昼冷晶 / 暖白画册）、氛围光、波纹强度与触发方式（点击与打字 / 仅点击 / 仅打字）、光标微澜与光斑、桌宠阵容；改动即自动保存并生效。

偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级和卸载都不会丢失。不需要调整时不必进入酒馆。

## 使用

- **使用原来的 ChatGPT 图标**：打开 ChatGPT，在 Codex 插件管理的 **Prism Tavern Preview** 详情页点击 **启用 Prism（必要时重启 ChatGPT）**。点击后握手只有几秒，期间请保持 ChatGPT 主窗口在前台；完全退出 ChatGPT 后再打开时需要重新启用。
- **关闭效果**：在插件详情页点击 **关闭 Prism 效果**，无需重启 ChatGPT。
- **卸载**：在 Windows「已安装的应用」中卸载 **ChatGPT + Prism (Preview)**，然后退出并重新打开 ChatGPT。用户偏好会保留。若卸载时提示 `Could not remove Prism Tavern or the launcher.`，卸载会中止并保留全部文件，请先按[常见问题](#常见问题)排查插件市场列表。

## 常见问题

- **安装中止，`install-error.txt` 提示「plugin marketplace list 步骤失败（退出码 1）」**：安装器依赖的 `codex plugin marketplace list` 在你的 Codex 配置下返回了非 0，而安装器不会把这条命令自己的报错写进 `install-error.txt`。请用商店版内置的 `codex.exe` 手动运行一次 `plugin marketplace list --json` 看完整报错；如果它指向某个已注册但不存在的插件市场目录，备份 `config.toml`（默认 `%USERPROFILE%\.codex`，设置过 `CODEX_HOME` 时以它为准）后删除那一段失效注册，再重跑安装包。原因未确认前不要直接改配置文件。
- **酒馆设置能保存，但聊天区没有效果**：先在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**；ChatGPT 窗口被最小化或隐藏时不会绘制，请把窗口切到前台。仍不生效时，完全退出 ChatGPT，再从开始菜单打开 **ChatGPT + Prism**。
- **提示「检测到多个 ChatGPT 实例」**：关闭多余的 ChatGPT 窗口或进程后重试。
- **提示「此次启用请求已过期」或「请在前台 ChatGPT 主窗口的插件详情页重新点击启用 Prism」**：握手只有几秒，期间 ChatGPT 主窗口必须保持前台且可见；点完不要切走窗口，在前台插件详情页重新点击即可。
- **提示 `Prism is still running. Close it and try again.`**：先完全退出 **ChatGPT + Prism**（确认任务管理器里没有 `Prism.Windows.exe` 进程），再重新运行安装包。
- **提示「ChatGPT 尚未退出」或「ChatGPT 已通过另一个入口重新打开」**：按提示完成客户端的退出确认，或回到 **ChatGPT + Prism** 入口重新打开。

## 给 AI 助手

仓库内的 [`skill/prism-chatgpt-setup/`](./skill/prism-chatgpt-setup/SKILL.md) 是一份 Agent Skill，说明如何把 Prism 安装进 ChatGPT、验证安装状态、排查故障并指导用户上手。AI 助手可以直接阅读该文件；需要自动加载时，把该目录复制到所用手助手的 skills 目录（各工具位置不同，请按其文档确认）。

<a id="building-from-source"></a>

## 从源码构建

需要 PowerShell 7、.NET 10 SDK、NSIS 和 npm。从仓库根目录运行，暂存目录必须尚不存在：

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../ai_scratchpad/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-staging'
```

脚本会下载并校验 Node.js 运行时，生成安装包和 SHA-256 文件。可通过 `-Dotnet`、`-MakeNsis` 指定工具路径，或通过 `-NodeArchive` 使用符合固定校验值的本地压缩包。安装包属于临时产物，验证后请清理。

## 兼容性与许可

本预览版已在 Windows 11 x64、微软商店版 ChatGPT `26.1123.13983.0` 和 `26.1201.5006.0` 的 Codex 环境中测试；其他版本及 Chat、Work 模式尚未验证。中文输入法上屏后的波纹尚未确认。

本项目基于 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)，以 GPL-3.0-only 分发。版权、上游署名与第三方许可见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 和 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
