# Prism ChatGPT for Windows

## 当前预览版

`0.2.0-preview.7` 在酒馆增加「聊天背景与波纹」。可以分别设置聊天背景、氛围光亮度、深色光晕范围、波纹强度和波纹触发方式。关闭波纹会保留底色、光晕和静态字符底纹。[原版设置](https://github.com/RMvdesi/obsidian-prism/blob/bf64fdc9ced2e485b60816e334601a565e1e144b/settings-panel.js#L2434-L2447) · [Prism4DSH 设置](https://github.com/Xintao-H/Obsidian-Prism4DSH/blob/31fd0c32fc27850f976156ef1481777994c82ff5/src/panel.js#L156-L167)

本地交付文件见 [preview.7 安装包](../.agent_reports/prism-windows-preview7-20261204/installer/Prism-for-ChatGPT-0.2.0-preview.7-win-x64.exe)、[SHA-256](../.agent_reports/prism-windows-preview7-20261204/installer/Prism-for-ChatGPT-0.2.0-preview.7-win-x64.exe.sha256) 和 [验收记录](../.agent_reports/prism-windows-preview7-20261204/verification.md)。

升级沿用旧版背景开关。新增选项默认是 100% 氛围光、标准光晕范围、标准波纹、点击与打字，视觉效果与升级前一致。

### 商店版舞台

商店版 `26.1123.13983.0` 的插件详情页给酒馆分配 420 CSS 像素，舞台实测约 403 × 227 CSS 像素。Windows 酒馆已声明侧边栏全局入口和全屏显示模式。在本机的 Codex 与 ChatGPT 模式下，侧边栏均未出现酒馆入口，全局深链也未打开酒馆。[官方入口说明](https://developers.openai.com/plugins/build/extensions#sidebar-apps) · [实测记录](../.agent_reports/prism-windows-preview6-20261204/verification.md#舞台与入口)

模拟宿主放宽到 620 CSS 像素时，舞台达到约 595 × 335 CSS 像素。[模拟宿主尺寸](../.agent_reports/prism-windows-preview6-20261204/evidence/fixture-layout.json)

## 安装与使用

1. 安装微软商店版 ChatGPT，再运行 `Prism-for-ChatGPT-0.2.0-preview.7-win-x64.exe`。安装器会注册酒馆插件并随包提供运行环境。
2. 如果 ChatGPT 已运行，在「文件」菜单选择「退出 ChatGPT」，再从开始菜单打开 **ChatGPT + Prism**。默认在聊天内容区点击空白处或在输入框打字时会触发波纹。
3. 在客户端进入 **插件 → Prism Tavern Preview → 打开酒馆**。如果舞台已收起，点 **进入选角舞台**，再点角色名牌。回到聊天页，选中的桌宠会出现在输入框上沿，阵容会跨重启保留。空阵容时桌宠隐藏。

如果酒馆能保存主题，聊天页却同时缺少底纹、波纹和已上场的桌宠，可在任务管理器检查 `Prism.Windows.exe`。酒馆通过插件独立运行，聊天区的主题和波纹需要 **ChatGPT + Prism** 启动器持续运行。按第 2 步启动后，后续切换酒馆主题即可实时更新聊天区。

插件详情页提供「聊天背景」「显示输入卡桌宠」和「减少动态效果」三个快捷开关。打开酒馆并点「返回设置」可调整更多选项。系统或酒馆开启减少动态效果时，静态背景仍可显示。酒馆主题会同步到聊天背景。随系统时，聊天背景按 ChatGPT 的深浅外观选深空黑曜或白昼冷晶。手动选主题时，聊天背景保留该主题色调，并把底色明度适配到 ChatGPT 的正文颜色。[主题与波纹核对表](../.agent_reports/prism-chatgpt-windows-fidelity-20261203.md)

## 启动器与酒馆插件

- **ChatGPT + Prism** 启动正式商店客户端，通过本机回环连接挂载波纹和输入卡桌宠。绘制层读取当前用户的预览版偏好。
- **Prism Tavern Preview** 通过 ChatGPT 的 MCP App 接口在插件详情页打开酒馆。随包注册的本地 MCP 服务保存选角和开关，偏好位于 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`。[插件详情页设置接口](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#structured-settings)
- 旧版 **Prism Tavern** 使用独立的 `prism@prism-windows` 注册和 `%LOCALAPPDATA%\PrismChatGPT\preferences.json`。Windows 预览版使用 `prism@prism-windows-preview`。

## 停用与卸载

临时停用时，从托盘退出 ChatGPT，再用原来的 **ChatGPT** 入口打开。卸载时，在 Windows 的「已安装的应用」中选择 **ChatGPT + Prism (Preview)**，再退出并重新打开 ChatGPT。卸载后保留用户偏好。

## 构建与验证

源码和 Git 历史位于 `prism-chatgpt-windows`。本地安装包和验收记录位于源码仓库同级的 `.agent_reports/`，构建暂存目录位于同级的 `ai_scratchpad/`。

构建使用 PowerShell、.NET 10 SDK 和 NSIS。构建机在初始化 npm 依赖时需要可用的 `npm`，安装包内固定携带校验过的 Node.js `24.23.0` x64。以下示例从仓库根目录执行，暂存目录需是新目录。

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../.agent_reports/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-build'
```

可以用 `-Dotnet` 和 `-MakeNsis` 指定可执行文件路径，用 `-NodeArchive` 指定校验匹配的本地 Node.js 压缩包。脚本产出 EXE 和 SHA-256，包内包含对应源码。

## 历史版本与原型

### 原生单包试管原型

该原型包含输入区试管、酒馆、选角、桌宠和持久设置，使用 `./scripts/Build-NativeRelease.ps1 -Destination <输出目录> -Staging <尚不存在的暂存目录> -Dotnet <dotnet.exe> -MakeNsis <makensis.exe>` 构建。环境需要 Node.js 22 或更新版本、.NET 10 SDK 和 NSIS，安装后的运行时随包提供。

### 历史试管预览 0.1.0

`Prism-for-ChatGPT-0.1.0-win-x64.exe` 是面向 Store 版 ChatGPT `26.1123.12889.0` 的独立安装包。安装后，完全退出 ChatGPT，再从开始菜单打开 **Prism for ChatGPT**。包内后台随该次启动运行，试管显示在 Codex 原生输入区。卸载 **Prism for ChatGPT** 后，完全退出 ChatGPT 再按平时方式打开，结束该次启动开启的本机调试监听。

该版本的验收使用同版本隔离副本和本地模型。正式订阅与客户端升级兼容性待验证。

### 旧版酒馆与桌宠 0.1.2

Prism 酒馆是 ChatGPT 桌面插件。选中的像素伙伴由独立 Windows 伴随程序绘制在输入卡上沿。插件与伴随程序共享当前用户的 `%LOCALAPPDATA%\PrismChatGPT\preferences.json`。

#### 0.1.2 安装与使用

1. 在 Windows 11 x64 安装 ChatGPT 统一桌面版，并让 `node --version` 在 PowerShell 返回 Node.js 22 或更新版本。
2. 运行 `Prism-ChatGPT-0.1.2-win-x64.exe`。安装完成后，从 Windows 开始菜单打开 **Prism ChatGPT**。托盘图标提供暂停和退出。
3. 将 `Prism-Plugin-0.1.2.zip` 解压到固定位置，在 PowerShell 运行其中的 `Open-Prism-Plugin.ps1`。在桌面打开的详情页点击「安装插件」。
4. 在带有本地执行器的 Codex 或 Work 会话中打开 **Prism Tavern**。也可以在 PowerShell 运行下方命令打开酒馆入口。选角色或点下方名牌，保存后回到输入框查看阵容。

```powershell
Start-Process -FilePath 'codex://plugins/prism@prism-windows/app/open_prism_tavern' -WindowStyle Normal
```

在酒馆点「返回设置」可调整主题、减少动态效果和输入框浮层。改完后点「打开桌宠选角舞台」返回酒馆。浮层保留桌宠自己的颜色，并随当前窗口的物理屏幕坐标调整位置。设置中的「启动浮层」要求伴随程序安装在默认位置。Windows 的托盘隐藏菜单中也能找到 Prism。

安装程序按当前用户安装。首次运行时，Windows 可能显示「未知发布者」。

#### 0.1.2 回退

在 ChatGPT 的插件管理页面禁用或卸载 **Prism Tavern**，从托盘退出 **Prism ChatGPT**。需要卸载伴随程序时，在 Windows 的「已安装的应用」中选择 **Prism ChatGPT**。偏好文件可留作下次安装时恢复阵容。

#### 0.1.2 构建与验证

构建需要 Node.js 22 或更新版本、.NET 10 SDK 和 PowerShell。源码目录在 `plugins/prism`、`companion`、`shared` 和 `vendor/prism`。在仓库根目录运行：

```powershell
./scripts/Build-Release.ps1 -Destination 'D:/Temp/Prism-Release'
```

脚本构建 MCP 插件及自包含的 UI Automation 定位器，运行偏好并发、错误配置恢复和浮层定位测试，然后构建 Windows x64 安装程序。开发阶段可以在 `companion/desktop` 执行 `npm start`。已编译的 `PrismLocator.exe --once` 可输出前台输入卡的物理坐标和 DPI。

## 上游与许可

酒馆与桌宠源自 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)。完整对应源码、GPL-3.0-only 许可、第三方声明与构建入口随发行文件提供。酒馆背景使用上游程序化素材。
