# Prism ChatGPT for Windows

Prism 酒馆是 ChatGPT 桌面插件。选中的像素伙伴由独立 Windows 伴随程序绘制在输入卡上沿。插件与伴随程序共享当前用户的 `%LOCALAPPDATA%\PrismChatGPT\preferences.json`。

## 安装与使用

1. 在 Windows 11 x64 安装 ChatGPT 统一桌面版，并让 `node --version` 在 PowerShell 返回 Node.js 22 或更新版本。
2. 运行 `Prism-ChatGPT-0.1.0-win-x64.exe`。安装完成后，从 Windows 开始菜单打开 **Prism ChatGPT**。托盘图标提供暂停和退出。
3. 将 `Prism-Plugin-0.1.0.zip` 解压到固定位置，在 PowerShell 运行其中的 `Open-Prism-Plugin.ps1`。在桌面打开的详情页点击「安装插件」。
4. 在带有本地执行器的 Codex 或 Work 会话中打开 **Prism Tavern**。也可以在 PowerShell 运行下方命令打开酒馆入口。选角色或点下方名牌，保存后回到输入框查看阵容。

```powershell
Start-Process -FilePath 'codex://plugins/prism@prism-windows/app/open_prism_tavern' -WindowStyle Normal
```

酒馆提供四套主题、随系统主题和减少动态效果。浮层保留桌宠自己的颜色，并随当前窗口的物理屏幕坐标调整位置。店内的「启动浮层」要求伴随程序安装在默认位置。Windows 的托盘隐藏菜单中也能找到 Prism。

安装程序按当前用户安装。首次运行时，Windows 可能显示「未知发布者」。

## 回退

在 ChatGPT 的插件管理页面禁用或卸载 **Prism Tavern**，从托盘退出 **Prism ChatGPT**。需要卸载伴随程序时，在 Windows 的「已安装的应用」中选择 **Prism ChatGPT**。偏好文件可留作下次安装时恢复阵容。

## 构建与验证

构建需要 Node.js 22 或更新版本、.NET 10 SDK 和 PowerShell。源码目录在 `plugins/prism`、`companion`、`shared` 和 `vendor/prism`。在仓库根目录运行：

```powershell
./scripts/Build-Release.ps1 -Destination 'D:/Temp/Prism-Release'
```

脚本构建 MCP 插件及自包含的 UI Automation 定位器，运行偏好并发、错误配置恢复和浮层定位测试，然后构建 Windows x64 安装程序。开发阶段可以在 `companion/desktop` 执行 `npm start`。已编译的 `PrismLocator.exe --once` 可输出前台输入卡的物理坐标和 DPI。

酒馆与桌宠源自 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 和 [Obsidian Prism4DSH](https://github.com/Xintao-H/Obsidian-Prism4DSH)。完整对应源码、GPL-3.0-only 许可、第三方声明与构建入口随发行文件提供。酒馆背景使用上游程序化素材。
