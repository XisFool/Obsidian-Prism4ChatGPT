<div align="center">

# Obsidian-Prism4ChatGPT

为 Windows 版 ChatGPT 带来聊天背景、波纹和像素桌宠。

本项目基于 [RMvdesi 的 Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 与 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)，将其中部分视觉与交互体验适配到 ChatGPT。感谢原作者及上游贡献者。

![预览版](https://img.shields.io/badge/release-preview-blue) ![版本](https://img.shields.io/badge/version-0.2.0--preview.19-blue) ![Windows 11 x64](https://img.shields.io/badge/platform-Windows%2011%20x64-blue) [![GPL-3.0-only](https://img.shields.io/badge/license-GPL--3.0--only-green)](./LICENSE)

简体中文 | [English](./docs/README.en.md)

**[下载安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe)** · [发行说明与校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/screenshots/preview14/obsidian.webp">
  <img src="./assets/screenshots/preview14/crystal.webp" alt="白昼冷晶配色下带有 Prism 背景和输入框的 Codex 空白聊天页" width="100%">
</picture>

</div>

> 本项目独立维护，不是 OpenAI、Obsidian Prism 或 Obsidian Prism4DSH 的官方发行版。

## preview.19 更新

- **Codex 和 ChatGPT 共用快捷设置**，包括部分版本中的「ChatGPT 工作」模式。在主聊天页点击右上角棱镜或按 **Alt + Shift + P**。切换页面后，Prism 会跳过隐藏的标题栏，解决棱镜偶尔消失的问题。
- 在抽屉里切换两款深色或两款浅色配色时，**聊天背景会立即预览新配色**。酒馆保存后会通知聊天页刷新。深浅色互换时，Prism 会等 ChatGPT 同步明暗模式，减少闪色。

## 六档主题实拍

四款固定配色会同时切换 ChatGPT 的全局明暗。六张图取自同一尺寸的 Windows 版 Codex 空白聊天页，可以并排对照聊天底色、光晕和输入框。

| 深色 | 浅色 |
| --- | --- |
| **深空黑曜** · 冷调黑灰底色<br>![深空黑曜](./assets/screenshots/preview14/obsidian.webp) | **白昼冷晶** · 蓝灰色调的浅底<br>![白昼冷晶](./assets/screenshots/preview14/crystal.webp) |
| **暖炭玄岩** · 偏暖的炭黑底色<br>![暖炭玄岩](./assets/screenshots/preview14/warm.webp) | **暖白画册** · 米色调的暖白底<br>![暖白画册](./assets/screenshots/preview14/alabaster.webp) |

| 随宿主变化 | 使用宿主底色 |
| --- | --- |
| **随系统** · Prism 背景跟随 ChatGPT 当前明暗，图中宿主为深色<br>![随系统](./assets/screenshots/preview14/auto.webp) | **宿主原色** · 使用 ChatGPT 底色并恢复联动前的模式，图中恢复为深色<br>![宿主原色](./assets/screenshots/preview14/host.webp) |

在 Codex 或 ChatGPT 主聊天页按 **Alt + Shift + P**，打开「外观与波纹」即可试色。也可以从酒馆调整同一套设置。

### 全效光学场景

在酒馆的「外观与波纹 → 场景预设」选「全效光学」，再点击聊天空白处。下面两张图取自同一个空白 Codex 页面，展示 100% 氛围光下扩散的彩色波纹，以及深浅配色中的背景光。

| 深空黑曜 · 蓝绿极光和彩色字符波纹 | 白昼冷晶 · 蓝紫光晕和彩色字符波纹 |
| --- | --- |
| ![深空黑曜全效光学实拍](./assets/screenshots/preview14/full-optics-obsidian.webp) | ![白昼冷晶全效光学实拍](./assets/screenshots/preview14/full-optics-crystal.webp) |

## 与原项目的关系和功能范围

[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 是 RMvdesi 和贡献者为 Google Antigravity 开发的界面套件；[Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH) 将其适配到 DeepSeek Harness。本项目参考并复用上游部分代码和设计，适配了 Windows 版 ChatGPT 的 Codex 和 ChatGPT 模式，功能和安装方式与原项目不同。

以下对照以本项目 **0.2.0-preview.19** 的 Windows 安装包为准，仅列出与原项目 README 中 **v1.0.9-beta.10** 的主要差异。

| 功能 | 原项目 Obsidian Prism | 本预览版 |
| --- | --- | --- |
| 主题与背景 | 提供深浅主题和工作区界面效果 | 借鉴配色和氛围效果，应用于聊天背景；不覆盖原项目的完整工作区主题 |
| 光效与波纹 | 提供光学界面及动态效果 | 使用上游波纹核心，适配聊天区的点击、打字和光标效果 |
| 像素桌宠 | 提供输入区桌宠和角色动画 | 使用上游桌宠组件及经 Prism4DSH 适配的酒馆舞台，在酒馆选择阵容并显示在输入框上沿；交互细节不保证与原项目一致 |
| 上下文用量 | 提供输入区试管和用量详情 | **未包含**试管与用量详情 |
| 模型选择与推理强度 | 提供模型选择界面与推理强度控件 | **未包含**这些控件 |
| 其他工作区功能 | 包含思考与标题翻译、自定义图片或视频壁纸、侧边栏项目分区等 | **未包含**这些功能 |

本预览版通过本地启动器连接 ChatGPT 并加载聊天效果。Codex 和 ChatGPT 主聊天页的快捷设置与酒馆共用偏好。版权、上游署名及第三方许可详见 [NOTICE](./NOTICE)、[THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) 和 [LICENSE](./LICENSE)。

## 功能

- **聊天背景**：选择配色、氛围光和场景预设。
- **波纹效果**：点击空白区或打字时显示动态波纹，鼠标划过时另有轻掠尾迹与光斑；可调整强度、触发方式和帧率。
- **像素桌宠**：在酒馆选择伙伴和阵容，显示在输入框上沿。

![桌宠选角舞台](./assets/screenshots/tavern-stage.png)

## 安装

### 安装前检查

- Windows 11 x64。
- 已安装微软商店版 ChatGPT x64（包族 `OpenAI.Codex_2p2nqsd0c76g0`）。
- 需要确认时可在 PowerShell 运行 `Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, InstallLocation`。

### 安装步骤

1. [下载 Windows 安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe)。在发行页面请选择 `.exe` 安装包，不要选择源码压缩包。
2. 运行安装包，按提示完成安装。程序会自动注册酒馆插件并创建 **ChatGPT + Prism** 快捷方式，无需手动导入插件。可加 `/S` 静默安装，但静默模式不会显示任何失败提示，请检查安装器退出码和安装目录下的 `install-error.txt`。
3. 从开始菜单打开 **ChatGPT + Prism**，背景、波纹和桌宠会自动加载。如果 ChatGPT 已打开且没有调试端口，Prism 会请求它正常退出并重开，请先保存草稿。

默认安装位置为 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`。装到自定义目录时，安装器会沿用「已安装的应用」里记录的安装位置。升级前请保存草稿，等任务结束后退出 ChatGPT，再运行新安装包。升级会保留偏好。若提示「Codex 已注册另一份 Prism Local 市场」或「Codex 已启用来自另一安装目录的 Prism Tavern」，先在 ChatGPT 插件管理中移除旧的 Prism 插件或市场，再重跑安装包。

如需验证下载，请将 [SHA-256 校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256) 与安装包放在同一目录，在该目录运行以下 PowerShell 命令，核对两行哈希值是否一致。

```powershell
(Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe).Hash
Get-Content .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256
```

安装在注册插件阶段中止时，可查看安装目录下的 `install-error.txt`。对于执行失败的命令，文件记录步骤与退出码，不包含命令自身的错误输出；其他错误可能显示说明或错误代码。文件可能是上一次失败留下的，请先确认修改时间；安装器在更早阶段中止（例如提示 Prism 仍在运行）时不会更新它。处理办法见[常见问题](#常见问题)。

## 快速上手

1. 打开 **ChatGPT + Prism**，或在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**（见下文）。
2. 在 Codex 或 ChatGPT 主聊天页点击右上角棱镜，或按 **Alt + Shift + P**。要看完整动画舞台，可从 Codex 侧边栏「更多」（部分版本为「探索」）或插件详情页选择 **打开酒馆**。
3. 调整主题配色（随系统 / 宿主原色 / 深空黑曜 / 暖炭玄岩 / 白昼冷晶 / 暖白画册）、氛围光、波纹强度与触发方式（点击与打字 / 仅点击 / 仅打字）、光标微澜与光斑、桌宠阵容。改动会自动保存，抽屉与酒馆共用设置。

### Prism 抽屉

在「外观与波纹」调整配色和特效，在「桌宠」切换阵容。若标题栏空间不足，棱镜会隐藏，仍可用 **Alt + Shift + P** 打开抽屉。

拖动抽屉左沿调宽，双击恢复默认宽度。点击图钉可在宽窗口中并排显示聊天和抽屉。窗口变窄或右侧面板展开时，抽屉会覆盖聊天区。在抽屉内按 **Esc** 收起。

如果图标和快捷键都不可用，请先关闭弹窗，回到主聊天页并确认已通过 **ChatGPT + Prism** 启动。[查看 Windows 启动说明](./docs/windows-launch.md)

### 输入框彩边、桌宠反光和消息气泡

`0.2.0-preview.16` 修复了 Codex 和 ChatGPT 新会话中彩边露出直角的问题。输入框从单行展开为多行时，彩边会跟随圆角和尺寸变化。从 **ChatGPT + Prism** 打开 Codex，在酒馆开启聊天背景并把氛围光调到 35% 或更高。选择任一 Prism 配色可以同时体验消息气泡。

- 在输入框内沿边缘移动鼠标，彩虹高光会跟着移动，移出后淡去。高光靠近桌宠时，桌宠身上会映出相应的色调。
- 把鼠标移到自己已发送的消息上，观察气泡的描边和光泽。可以在同一条消息里照常选字、点链接。
- 普通 Codex 输入区的主宠和迷你小螃蟹共用输入框上沿作为脚底基准。可以在酒馆选择带小螃蟹的阵容，回到输入框对照。

### 酒馆主题与 ChatGPT 外观

从 `0.2.0-preview.14` 起，可在酒馆「外观与波纹」中联动 ChatGPT 的全局颜色模式。

- 选择**深空黑曜**或**暖炭玄岩**时，ChatGPT 切换到深色。
- 选择**白昼冷晶**或**暖白画册**时，ChatGPT 切换到浅色。
- 选择**宿主原色**时，聊天背景采用 ChatGPT 原有底色，颜色模式恢复到第一次联动前的设置，包括「系统」。连续切换配色或重启 Prism 后仍可恢复。
- 选择**随系统**时，Prism 背景跟随 ChatGPT 当前的明暗，ChatGPT 的颜色模式保持当前设置。

如果酒馆提示配色已保存但 ChatGPT 外观应用失败，请确认 Prism 已启用，然后重新点选配色。此联动已在微软商店版 ChatGPT `26.1201.5006.0` 的 Codex 模式中验证。

偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级和卸载都不会丢失。不需要调整时不必进入酒馆。

## 使用

- **使用原来的 ChatGPT 图标**：打开 ChatGPT，在 Codex 插件管理的 **Prism Tavern Preview** 详情页点击 **启用 Prism（必要时重启 ChatGPT）**。点击后握手只有几秒，期间请保持 ChatGPT 主窗口在前台；完全退出 ChatGPT 后再打开时需要重新启用。
- **关闭效果**：在插件详情页点击 **关闭 Prism 效果**，无需重启 ChatGPT。
- **卸载**：在 Windows「已安装的应用」中卸载 **ChatGPT + Prism (Preview)**，然后退出并重新打开 ChatGPT。用户偏好会保留。若卸载时提示 `Could not remove Prism Tavern or the launcher.`，卸载会中止；请查看安装目录下的 `install-error.txt` 并按[常见问题](#常见问题)排查，再重试。

## 常见问题

- 首次打开酒馆时若提示**「未能显示 打开酒馆」**，请点击 **重试**。如果只想调整配色或桌宠，可回到 Codex 或 ChatGPT 主聊天页按 **Alt + Shift + P**。
- **安装中止，`install-error.txt` 提示「plugin marketplace list 步骤失败（退出码 1）」**：安装器依赖的 `codex plugin marketplace list` 在你的 Codex 配置下返回了非 0，而安装器不会把这条命令自己的报错写进 `install-error.txt`。请用商店版内置的 `codex.exe` 手动运行一次 `plugin marketplace list --json` 看完整报错，并确认使用的 Codex 配置目录与安装时相同。如果报错指向某个已注册但不存在的插件市场目录，备份该目录下的 `config.toml`（默认路径为 `%USERPROFILE%\.codex\config.toml`；设置了绝对路径 `CODEX_HOME` 时使用该目录）后删除那一段失效注册，再重跑安装包。原因未确认前不要直接改配置文件。
- **酒馆设置能保存，但聊天区没有效果**：先在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**；ChatGPT 窗口被最小化或隐藏时不会绘制，请把窗口切到前台。仍不生效时，完全退出 ChatGPT，再从开始菜单打开 **ChatGPT + Prism**。
- **提示「检测到多个 ChatGPT 实例」或会话已在另一个窗口打开**：先保留能继续输入的窗口，等任务结束、保存草稿后，在多余的窗口按 Ctrl+Q 正常退出。若刚从旧版升级，请完全退出所有 ChatGPT 实例，再从 **ChatGPT + Prism** 打开。无需删除会话或锁文件。
- **提示「此次启用请求已过期」或「请在前台 ChatGPT 主窗口的插件详情页重新点击启用 Prism」**：握手只有几秒，期间 ChatGPT 主窗口必须保持前台且可见；点完不要切走窗口，在前台插件详情页重新点击即可。
- **提示 `Prism is still running. Close it and try again.`**：先完全退出 **ChatGPT + Prism**（确认任务管理器里没有 `Prism.Windows.exe` 进程），再重新运行安装包。
- **提示「ChatGPT 尚未退出」或「ChatGPT 已通过另一个入口重新打开」**：按提示完成客户端的退出确认，或回到 **ChatGPT + Prism** 入口重新打开。

## 给 AI 助手

仓库内的 [`skill/prism-chatgpt-setup/`](./skill/prism-chatgpt-setup/SKILL.md) 是一份 Agent Skill，说明如何把 Prism 安装进 ChatGPT、验证安装状态、排查故障并指导用户上手。AI 助手可以直接阅读该文件；需要自动加载时，把该目录复制到所用助手的 skills 目录（各工具位置不同，请按其文档确认）。

<a id="building-from-source"></a>

## 从源码构建

当前维护 Windows 启动器与酒馆。关于官方图标的启动限制、旧版代码和验证方法，请参阅[启动方式与架构说明](./docs/windows-launch.md)。

需要 PowerShell 7、.NET 10 SDK、NSIS 和 npm。从仓库根目录运行，暂存目录必须尚不存在：

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../ai_scratchpad/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-staging'
```

脚本会下载并校验 Node.js 运行时，生成安装包和 SHA-256 文件。可通过 `-Dotnet`、`-MakeNsis` 指定工具路径，或通过 `-NodeArchive` 使用符合固定校验值的本地压缩包。安装包属于临时产物，验证后请清理。

## 兼容性与许可

本版面向 Windows 11 x64 的微软商店版 ChatGPT。我们在 `26.1215.2850.0` 的隔离副本中验证了 Codex 和 ChatGPT 工作模式的快捷设置。两个模式都能通过右上角棱镜打开抽屉、读取六档配色、切换到桌宠页并收起抽屉。

输入框彩边、桌宠和气泡曾在 `26.1209.2770.0` 的 Codex 模式用源码构建验证。此前预览版也在 `26.1201.5006.0` 和 `26.1123.13983.0` 核对过启动器和聊天效果。在 `26.1209.4107.0` 上验证了 Codex 和 ChatGPT 模式中新会话与已有会话的输入框彩边。在 `26.1212.2500.0` 的隔离副本中验证了 preview.18 的 Codex 抽屉和 ChatGPT 聊天区底部的波纹。在 `26.1212.4238.0` 的隔离副本中安装 preview.18 后，确认显示「Windows 设置未完成」提示时，ChatGPT 的背景和点击波纹仍可覆盖聊天区底部。

本项目基于 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)，以 GPL-3.0-only 分发。版权、上游署名与第三方许可见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 和 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
