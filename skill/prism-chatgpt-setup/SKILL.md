---
name: prism-chatgpt-setup
description: 在 Windows 上把 Obsidian-Prism（Prism for ChatGPT）安装进微软商店版 ChatGPT 客户端，并指导用户快速上手背景、波纹与像素桌宠。适用于用户要求安装/启用/升级/卸载 Prism、排查安装器失败（install-error.txt、plugin marketplace list 退出码 1）、验证安装状态，或需要向用户讲解酒馆设置与启用流程的场景。
---

# Prism for ChatGPT（Windows）安装与上手

## 概览

Prism 是独立的 Windows 伴随程序，通过 ChatGPT 进程的回环 CDP 端口向聊天区注入背景、波纹和像素桌宠；它同时以本地插件市场 `prism-windows-preview` 注册一个酒馆插件（`prism@prism-windows-preview`，MCP 服务 `prism_windows_preview`）。本 Skill 说明如何装进 ChatGPT、如何让用户上手、以及常见故障的处理。

## 1. 前提检查

用 PowerShell 核对，不要假设：

```powershell
Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, InstallLocation
Test-Path "$env:LOCALAPPDATA\Programs\PrismChatGPTWindows\Prism.Windows.exe"
```

必须满足：Windows 11 x64；商店版 ChatGPT x64 已安装（包族 `OpenAI.Codex_*_x64__2p2nqsd0c76g0`）；用户在 Codex 模式使用（Chat、Work 模式未验证）。

## 2. 安装

1. 从项目 README 的发行页下载 `.exe` 安装包，不要用源码压缩包。
2. 运行安装包（可加 `/S` 静默）。它会依次：`Prism.Windows.exe --stop` → 复制程序与 `marketplace/` 到 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows` → 写 `Uninstall.exe` → 执行 `Prism.Windows.exe --install` → 写 HKCU 卸载项。
3. `--install` 会调用商店版内置 `<InstallLocation>\app\resources\codex.exe`，注册本地市场、插件与 MCP 服务，并创建开始菜单快捷方式 **ChatGPT + Prism**。
4. 失败时读取 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows\install-error.txt`，按第 5 节排查。

不要用 `scripts/Open-Prism-Plugin.ps1` 给最终用户安装：它把仓库目录注册成名为 `prism-windows` 的本地市场，仓库移动或删除后会让 `plugin marketplace list` 整体失败，正式安装器也会被卡住。该脚本只用于开发调试。

## 3. 启动与启用

- **推荐**：从开始菜单打开 **ChatGPT + Prism**。若当前 ChatGPT 进程没有调试端口，Prism 会请求它正常退出（Ctrl+Q）并以 `--remote-debugging-port=0` 重开——先提醒用户保存草稿。
- **备选**：打开 ChatGPT → Codex 插件管理 → **Prism Tavern Preview** 详情页 → **启用 Prism**。必须在前台 ChatGPT 窗口点击，请求 8 秒后过期；完全退出 ChatGPT 后需要重新启用。
- **关闭效果**：同一详情页点 **关闭 Prism 效果**，立即停止，无需重启 ChatGPT。

## 4. 告诉用户如何快速上手

1. 打开 **ChatGPT + Prism**（或点 **启用 Prism**）。
2. 在 Codex 左侧「探索」打开 **打开酒馆**。
3. 选主题（跟随宿主 / obsidian / warm / crystal / alabaster）、氛围光、波纹强度与触发方式（点击、打字）、桌宠阵容，保存后立即生效。

偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级与卸载都不会丢。不需要调整时不必进酒馆。

## 5. 只读验证与故障排查

验证安装（全部只读，`CODEX_HOME` 默认 `%USERPROFILE%\.codex`）：

```powershell
$codex = (Get-AppxPackage -Name OpenAI.Codex).InstallLocation + '\app\resources\codex.exe'
$psi = New-Object System.Diagnostics.ProcessStartInfo($codex)
$psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
$psi.Environment['CODEX_HOME'] = "$env:USERPROFILE\.codex"
$psi.Arguments = 'plugin marketplace list --json'
$p = [Diagnostics.Process]::Start($psi); $p.WaitForExit(45000) | Out-Null; $p.ExitCode
```

三条命令都应退出码 0：`plugin marketplace list --json`（含 `prism-windows-preview`）、`plugin list --marketplace prism-windows-preview --json`（installed/enabled）、`mcp list --json`（`prism_windows_preview` enabled）。

常见故障：

- **安装器中止，`install-error.txt` 写「plugin marketplace list 步骤失败（退出码 1）」**：真实原因在该命令的 stderr，形如 `failed to load marketplace(s): ... marketplace root does not contain a supported manifest`。说明 `~/.codex/config.toml` 里有 `[marketplaces.<name>]` 指向已删除的目录。修法：先备份 `config.toml`，删除失效的 `[marketplaces.<name>]` 段及其 `source_type`/`source` 行，保留仍在用的市场，然后复跑上面命令确认退出码 0。**不要读取或输出 `auth.json`、`.sandbox-secrets` 等凭据。**
- **酒馆能保存但聊天区没效果**：Prism 未启用；或 ChatGPT 窗口处于隐藏状态（`document.hidden` 时渲染器不绘制）。让用户把 ChatGPT 切到前台并保持可见。
- **「检测到多个 ChatGPT 实例」**：关闭多余的 ChatGPT 窗口或进程后重试。
- **「此次启用请求已过期」/「找不到可操作的 ChatGPT 窗口」**：在前台 ChatGPT 的插件详情页重新点 **启用 Prism**。
- **安装器报「Prism is still running」**：先运行 `"$env:LOCALAPPDATA\Programs\PrismChatGPTWindows\Prism.Windows.exe" --stop`。

## 6. 安装器不可用时的手动更新

只替换 `Prism.Windows.exe` 与 `Prism-Windows-Source.zip`；`marketplace/`、插件缓存与偏好不要动，除非插件清单确实有变化。

1. 校验新文件 SHA-256。
2. `Prism.Windows.exe --stop` 释放文件。
3. 复制到同目录临时名，用 `[IO.File]::Replace($tmp, $dest, $bak, $true)` 做同卷原子替换并保留回滚副本；PowerShell 5.1 的 `File.Move` 没有覆盖重载，备份参数不要传 `$null`。
4. 确认当前 ChatGPT 主进程已持有回环 CDP 监听后再无参数启动 Prism，避免触发客户端退出重开；随后核对哈希与渲染器挂载。

## 7. 卸载

在 Windows「已安装的应用」卸载 **ChatGPT + Prism (Preview)**（内部执行 `--uninstall`，移除市场、插件与快捷方式），然后退出并重新打开 ChatGPT。用户偏好保留。

## 约束

- 用 PowerShell 执行命令；临时文件放上级工作区 `ai_scratchpad/`，验证后立即清理。
- 运行 `dotnet` 时设置 `DOTNET_ADD_GLOBAL_TOOLS_TO_PATH=false` 与 `DOTNET_GENERATE_ASPNET_CERTIFICATE=false`，结束后恢复；不要改动证书。
- 从源码构建与隔离渲染测试（需要 `PRISM_CHROME`、`PRISM_RENDERER_BUNDLE`、`PRISM_TEST_TMP`）见项目 README。

## 资源

无捆绑脚本或参考文件；命令与路径均取自仓库源码（`windows/PluginSetup.cs`、`windows/Program.cs`、`windows/installer.nsi`、`plugins/prism/server/enable-windows.mjs`）。
