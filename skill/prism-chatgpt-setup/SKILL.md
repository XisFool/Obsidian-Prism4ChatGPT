---
name: prism-chatgpt-setup
description: 在 Windows 上把 Obsidian-Prism（Prism for ChatGPT）安装进微软商店版 ChatGPT 客户端，并指导用户上手聊天背景、波纹与像素桌宠。适用于用户要求安装、启用、关闭、升级或卸载 Prism，验证安装状态，排查安装器中止（install-error.txt、plugin marketplace list 退出码非 0、Prism is still running），或需要向用户讲解酒馆设置与启用流程的场景。
---

# Prism for ChatGPT（Windows）安装与上手

## 概览

Prism 是独立的 Windows 伴随程序，通过 ChatGPT 进程的回环 CDP 端口向聊天区注入背景、波纹和像素桌宠；它同时以本地插件市场 `prism-windows-preview` 注册酒馆插件 `prism@prism-windows-preview`（MCP 服务 `prism_windows_preview`）。本 Skill 说明如何装进 ChatGPT、如何让用户上手、以及常见故障的处理。

## 0. 不确定时先问用户

以下信息不要靠猜，先确认再动手：

- 确认当前版本。自 preview.19 起，Codex 和 ChatGPT（含 ChatGPT Work）主聊天页都支持右上角棱镜和 **Alt + Shift + P**。preview.18 仅在 Codex 模式支持快捷设置。
- ChatGPT 是否已打开、是否有未保存草稿——Prism 可能请求它正常退出并重开。
- 是否设置过 `CODEX_HOME`——它决定配置与验证要读哪个目录。
- 安装位置是否自定义过——先读注册表，不要假设默认目录。
- 是否允许修改 Codex 配置——清理失效市场注册属于改用户配置，必须先征得同意。
- 是否接受静默安装——静默模式不显示任何失败提示。
- 目标是「装已发布版本」还是「装最新源码构建」——**不要把未发布的构建装给用户**。

## 1. 前提检查

用 PowerShell 核对：

```powershell
Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, PackageFamilyName, InstallLocation
Get-ItemPropertyValue -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PrismChatGPTWindows' -Name InstallLocation -ErrorAction SilentlyContinue
```

需要满足：Windows 11 x64；商店版 ChatGPT x64 已安装（包族 `OpenAI.Codex_2p2nqsd0c76g0`）。

安装目录默认是 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`；装到自定义目录时以注册表 `InstallLocation` 为准，后文所有路径都按实际安装目录替换。

## 2. 安装

1. 从项目 README 的发行页下载 `.exe` 安装包，不要用源码压缩包。
2. 运行安装包（可加 `/S` 静默）。若安装目录已有 `Prism.Windows.exe`，安装器先运行 `--stop`；接着复制程序与 `marketplace/`、写 `Uninstall.exe`、执行 `Prism.Windows.exe --install`，成功后写 HKCU 卸载项。**静默安装不会显示失败提示**，务必检查安装器退出码；失败时查看安装目录下的 `install-error.txt` 和修改时间。
3. `--install` 会调用商店版内置 `<InstallLocation>\app\resources\codex.exe`，执行 `plugin marketplace add` 与 `plugin add`，校验插件缓存中的 `dist/server.cjs` SHA-256、通过 `mcp list --json` 核对 MCP 服务、运行 `--initialize-preferences`，并创建开始菜单快捷方式 **ChatGPT + Prism**。
4. 安装中止时查看安装目录下的 `install-error.txt`。命令失败时文件记录步骤与退出码，不包含底层命令的 stderr；其他失败可能显示说明或错误代码。文件可能是上一次失败留下的，先看修改时间；在调用 `--install` 前中止时不会更新该文件。

旧版独立浮层和 Native 安装入口已退役。请用 README 链接的 Windows 发行包。注册的本地市场如果指向已删除的目录，可能导致 `codex plugin marketplace list` 返回非 0，影响安装或卸载。

## 3. 启动与启用

- **推荐**：从开始菜单打开 **ChatGPT + Prism**。若当前 ChatGPT 进程没有调试端口，Prism 会请求它正常退出（Ctrl+Q）并携带 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` 通过官方 `ActivateApplication` 重开——先提醒用户保存草稿。
- **备选**：打开 ChatGPT → Codex 插件管理 → **Prism Tavern Preview** 详情页 → **启用 Prism（必要时重启 ChatGPT）**。点击后整个握手只有几秒，期间 ChatGPT 主窗口必须保持前台且可见；完全退出 ChatGPT 后需要重新启用。
- **关闭效果**：同一详情页点 **关闭 Prism 效果**，立即停止，无需重启 ChatGPT。

## 4. 告诉用户如何快速上手

1. 打开 **ChatGPT + Prism**，或在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**。
2. 在 Codex 或 ChatGPT 主聊天页点击右上角棱镜或按 **Alt + Shift + P** 打开抽屉。要看完整舞台，在侧边栏「更多」（部分版本为「探索」）或插件详情页选择 **打开酒馆**。若提示「未能显示 打开酒馆」，点击 **重试**。
3. 调整场景预设（全效光学 / 专注阅读 / 静谧节能）、主题配色（随系统 / 宿主原色 / 深空黑曜 / 暖炭玄岩 / 白昼冷晶 / 暖白画册）、波纹光谱色调（随主题 / 钴蓝 / 虹彩 / 琥珀 / 单色）、聊天背景开关、氛围光亮度（关闭 / 35% / 70% / 100%）、深色极光风格（极夜琉纱 / 幽邃光晕）与光晕范围（窄 / 标准 / 宽）、波纹强度与触发方式（点击与打字 / 仅点击 / 仅打字）、光标微澜与光斑、显示输入卡桌宠、减少动态效果、忽略系统减弱动画、目标帧率（60 / 120 / 180 / 原生）以及桌宠阵容。改动会自动保存，酒馆与抽屉底栏均会显示保存状态。

从 `0.2.0-preview.14` 起，酒馆「外观与波纹」支持全局明暗联动（首次在 `26.1201.5006.0` Codex 模式验证）；`preview.19` 已在 `26.1215.2850.0` 隔离副本验证 Codex 与 ChatGPT 工作模式的抽屉、六档配色与桌宠页。介绍配色与恢复行为时，参阅 [六档配色与宿主明暗联动](../../README.md#01--六档配色与宿主明暗联动) 和 [兼容性验证](../../README.md#兼容性验证)。安装包见 [preview.19 预发行页](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19)。

偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级和卸载都不会丢。

## 5. 只读验证与故障排查

验证已完成的安装：从安装记录读取绑定的 `CodexHome`，在同一 PowerShell 进程中临时设置 `CODEX_HOME`，执行三条列表查询，最后恢复原值。这样即使当前环境与安装时不同，也能查询安装实际使用的配置。列表输出可能包含其他插件和本地路径，分享前先检查并隐藏无关信息。

```powershell
$package = Get-AppxPackage -Name OpenAI.Codex
if (!$package) { throw '未找到商店版 ChatGPT' }
$codex = Join-Path $package.InstallLocation 'app\resources\codex.exe'
if (!(Test-Path -LiteralPath $codex -PathType Leaf)) { throw '未找到商店版 ChatGPT 内置的 codex.exe' }
$install = Get-ItemPropertyValue -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\PrismChatGPTWindows' -Name InstallLocation -ErrorAction Stop
$record = Join-Path $install 'prism-install.json'
if (!(Test-Path -LiteralPath $record -PathType Leaf)) { throw '未找到 Prism 安装记录，请先检查安装是否完成' }
$codexHome = (Get-Content -LiteralPath $record -Raw | ConvertFrom-Json).CodexHome
if (!$codexHome -or $codexHome -notmatch '^(?:[A-Za-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)') { throw '安装记录中没有绝对路径形式的 Codex 配置目录' }
$previousCodexHome = $env:CODEX_HOME
try {
    $env:CODEX_HOME = $codexHome
    "安装绑定的 CODEX_HOME = $codexHome"
    & $codex plugin marketplace list --json; "exit=$LASTEXITCODE"
    & $codex plugin list --marketplace prism-windows-preview --json; "exit=$LASTEXITCODE"
    & $codex mcp list --json; "exit=$LASTEXITCODE"
}
finally { $env:CODEX_HOME = $previousCodexHome }
```

三条都应 `exit=0`；第一条应出现 `prism-windows-preview`，第二条的 `installed` 数组应有 `prism@prism-windows-preview` 且 `installed`/`enabled` 为真，第三条应有 `prism_windows_preview` 且 `enabled` 为真。任一查询失败时，根据对应 stderr 排查，不能以其他查询成功推断安装正常。若安装未完成、注册表项或安装记录不存在，改为确认安装时使用的配置目录后手动查询，不要假定使用默认目录。直接用 `&` 调用即可；不要改成 `ProcessStartInfo` + 重定向却不读管道（输出超过管道缓冲会卡死），也不要用 `ArgumentList`（Windows PowerShell 5.1 没有）。

常见故障：

- **`install-error.txt` 写「Prism 的 plugin marketplace list 步骤失败（退出码 1）。」**：安装器只记录步骤名与退出码，根因要看这条命令自己的 stderr。已知的一种原因是 `CODEX_HOME\config.toml` 里 `[marketplaces.<名称>]` 指向已删除的目录，stderr 形如 `failed to load marketplace(s): ... marketplace root does not contain a supported manifest`；但不要预设就是这个原因，先按上面的命令手动跑一次读完整报错。确认指向某个不存在的市场目录后，**先问用户**是否允许备份并修改 `config.toml`，再删除那一段注册，然后复跑确认 `exit=0`。不要读取或输出 `auth.json`、`.sandbox-secrets` 等凭据。拿不到 stderr 或原因仍不明时，如实告诉用户「根因未查明」。
- **酒馆能保存但聊天区没效果**：Prism 未启用；或 ChatGPT 窗口被最小化/隐藏（`document.hidden` 时渲染器不绘制）。让用户把窗口切到前台并保持可见。
- **酒馆提示「配色已保存。应用 ChatGPT 外观失败，请重试。」或「配色已保存。请确认 Prism 已启用，然后重新点选配色以应用 ChatGPT 外观。」**：确认 Prism 已启用且主窗口可见，然后让用户重新点选配色。
- **「检测到多个 ChatGPT 实例」**：关闭多余的 ChatGPT 窗口或进程后重试。
- **「此次启用请求已过期」/「请在前台 ChatGPT 主窗口的插件详情页重新点击启用 Prism」/「Prism 启用请求已取消或过期。」/「Windows 已收到启动请求，但 Prism 未及时接手。请重试。」**：握手只有几秒，在前台插件详情页重新点击即可。
- **右上角棱镜隐藏或 `Alt + Shift + P` 无响应**：标题栏空间不足时会隐藏棱镜，仍可按 `Alt + Shift + P` 呼出抽屉；若快捷键无效，关掉弹窗回到 Codex/ChatGPT 主聊天页，并确认已通过 **ChatGPT + Prism** 启动。
- **「ChatGPT 尚未退出」或「ChatGPT 已通过另一个入口启动。需要时请在新窗口再次启用 Prism。」**：完成客户端退出确认，或回到 **ChatGPT + Prism** 入口重新打开。
- **`Prism is still running. Close it and try again.`**：安装器已经先跑过 `--stop` 仍失败，请用户完全退出 **ChatGPT + Prism**（确认没有 `Prism.Windows.exe` 进程）后重跑安装包。
- **升级时提示「Codex 已注册另一份 Prism Local 市场」或「Codex 已启用来自另一安装目录的 Prism Tavern」**：先在 ChatGPT 插件管理中移除旧的 Prism 插件/市场，再重跑安装包。
- **卸载时提示 `Could not remove Prism Tavern or the launcher. See <InstallDir>\install-error.txt.`**：卸载已中止，具体原因不一定是插件市场列表。先查看安装目录下 `install-error.txt` 的内容与时间；如果提示市场列表失败，按第一条排查，再重新卸载。清理过程可能在中止前已经完成部分操作。

## 6. 安装器不可用时（仅限明确要求的高级用户）

仅当用户明确说明安装器无法运行、且已同意下列风险时才考虑。本节会替换已安装的程序文件，并可能让 ChatGPT 正常退出并重开；**未发布的构建不要装给用户**。

1. 先问用户：是否接受替换 `Prism.Windows.exe` 与 `Prism-Windows-Source.zip`？草稿是否已保存？
2. 用 `Get-FileHash -Algorithm SHA256` 校验新文件；该命令可用于 Windows PowerShell 5.1 和 PowerShell 7。
3. 运行 `Prism.Windows.exe --stop` 释放文件。
4. 复制到同目录临时名，用 `[IO.File]::Replace($tmp, $dest, $bak, $true)` 做同卷原子替换：备份参数必须是非空路径（传 `$null` 会报路径错误，具体文字因运行时而异），目标文件必须已存在；PowerShell 5.1 的 `File.Move` 没有覆盖重载。
5. 替换后核对哈希；确认 ChatGPT 主进程已持有回环 CDP 监听后再无参数启动 Prism，避免触发客户端退出重开。
6. 失败时用 `$bak` 回滚并告知用户。

只换 exe 不会升级插件或运行时；此外，`DockPreferences.cs` 会直接启动安装目录（而非 Codex 插件缓存）下的 `marketplace/plugins/prism/dist/server.cjs`，单换 exe 可能造成内嵌渲染器与 `server.cjs` 版本失步。若目标版本还包含 `marketplace/` 的更新，应使用该版本的完整安装包。安装器会校验插件缓存中的 `dist/server.cjs` 与安装包一致。保留偏好文件。

## 7. 卸载

在 Windows「已安装的应用」卸载 **ChatGPT + Prism (Preview)**（内部执行 `--uninstall`，移除市场、插件、快捷方式及安装记录 `prism-install.json` / 隔离模式 `prism-windows-install.json`），然后退出并重新打开 ChatGPT。用户偏好保留。

## 约束

- 用 PowerShell 执行命令；只读排查优先。任何会改动用户状态的动作（运行安装包、编辑 Codex 配置、替换程序文件、启动或退出 ChatGPT）都要先说明影响并取得同意。
- 临时文件放系统临时目录，验证后立即清理；不要把安装包或大二进制留在项目目录里。
- 不要读取或输出 `auth.json`、`.sandbox-secrets`、证书等凭据。
- 从源码构建见项目 README 的「从源码构建」，本 Skill 不覆盖。

## 资源

无捆绑脚本或参考文件。事实来源：`windows/Program.cs`、`windows/PluginSetup.cs`、`windows/installer.nsi`、`windows/PluginEnable.cs`、`windows/WindowsClient.cs`、`windows/RendererBridge.cs`、`windows/DockPreferences.cs`、`windows/HostAppearance.cs`、`windows/Prism.Windows.csproj`、`windows/mcp.json`、`windows/dock.mjs`、`windows/dock-view.mjs`、`windows/renderer.mjs`、`windows/host-appearance.mjs`、`native/LocalHost.cs`、`native/CdpTransport.cs`、`shared/settings.cjs`、`shared/preference-path.cjs`、`plugins/prism/server/index.mjs`、`plugins/prism/server/enable-windows.mjs`、`plugins/prism/server/preferences.mjs`、`plugins/prism/ui/preferences-ui.mjs`、`plugins/prism/ui/tavern.html`、`scripts/Build-WindowsRelease.ps1`。
