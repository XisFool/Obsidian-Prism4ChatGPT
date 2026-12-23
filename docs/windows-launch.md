# Windows 启动方式与架构

适用于 Windows 商店版 ChatGPT。2026-12-13 在客户端 `26.1209.2770.0`、内置 Codex CLI `0.177.1` 上核对了启动方式。源码版 preview.18 的抽屉和聊天区底部波纹已在 `26.1212.2500.0` 的隔离副本中验证。2026-12-17 用本地 preview.18 安装包在 `26.1212.4238.0` 的隔离副本中复测了 ChatGPT 模式下带有 Windows 设置提示的会话，背景和点击波纹均覆盖聊天区底部。`preview.19` 已在 `26.1215.2850.0`（本机当前内置 CLI `0.179.0-alpha.5.1`）的隔离副本中验证 Codex 与 ChatGPT 工作模式的右上角棱镜、抽屉开合、六档配色读取与桌宠页切换。桌面插件接口和宿主界面可能随版本改变。

## 安装后，为什么有酒馆却没有聊天特效？

安装器注册酒馆插件，并创建 **ChatGPT + Prism** 快捷方式。酒馆可以保存阵容和配色。让这些设置出现在真实聊天区，还需要 Prism 启动器连接到 ChatGPT 主窗口。

| 入口 | 完全退出 ChatGPT 后首次打开 | 已有普通窗口时 |
| --- | --- | --- |
| 官方 ChatGPT 图标 | 可从侧栏打开已安装的酒馆。普通启动未提供完整效果所需的连接。 | 继续使用已有窗口。 |
| ChatGPT + Prism | 启动器带上本机调试参数启动 ChatGPT，连接后加载效果。 | 若已有可连接的实例，启动器会尝试复用。否则会请求正常退出再重开。 |
| 插件详情页的「启用 Prism（必要时重启 ChatGPT）」 | 需要先打开 ChatGPT 才能使用。 | 在前台窗口请求启用，必要时会重开。建议先保存草稿并等待进行中的任务结束。 |

**现阶段若要一次冷启动就有全部效果，请使用 ChatGPT + Prism。** 安装和升级步骤见[项目首页](../README.md#安装与升级)。添加 Git 仓库作为插件市场不会执行 Windows 打包脚本，源码树也不包含预构建的酒馆和运行时。

## Prism Dock（preview.19）

从 **ChatGPT + Prism** 启动并进入 Codex 或 ChatGPT 主聊天页，点击标题栏右侧的棱镜，或按 **Alt + Shift + P**。在「外观与波纹」调整配色和特效，在「桌宠」快速选角。要看完整动画舞台，请从侧边栏「更多」（部分版本为「探索」）或插件详情页选择「打开酒馆」。插件详情页的设置、启用与关闭入口保持原样。

抽屉默认覆盖聊天右侧。拖动左沿调宽（`380–560 px`），聚焦 `#resize` 后可用 `←` / `→` 按 `10 px` 微调，双击左沿恢复 `424 px`。点击图钉后，仅在窗口总宽满足工作区至少保留 `680 px` 且抽屉有 `380 px` 可用（即 `box.left + 680 + 380` px 以上）且没有冲突右侧面板时才分栏。取消固定后，点击外部可收起。在抽屉内按 Esc 可关闭。宽度和固定状态保存在本机窗口存储 `prism.windows.dock.v1` 中，重启后默认收起。

Prism 会跳过隐藏的标题栏，只在当前可见的标题栏放置棱镜。如果空间不足，可以按 **Alt + Shift + P** 打开抽屉。

在抽屉内切换两款深色或两款浅色配色时，聊天背景会立即预览新配色；跨深浅色切换时，渲染器会等待 ChatGPT 完成明暗模式同步后再刷新，减少闪色。

从 preview.19 起，ChatGPT 模式（部分界面显示为「ChatGPT 工作」或 ChatGPT Work）也支持抽屉和快捷键。Prism 通过主输入框识别聊天页，侧栏折叠不影响识别。若快捷键无效，请关掉弹窗并回到主聊天页，确认 Prism 已启用。

两种模式都可使用聊天背景、波纹和桌宠。开启 Prism 配色和聊天背景后，即使输入框上方显示「Windows 设置未完成」，背景也应延伸到聊天区底部。点击输入框旁边的空白处可检查波纹。请先确认波纹触发方式包含点击、波纹强度未设为「关闭」，并且未启用「减少动态效果」（或系统开启减少动态效果时已勾选「忽略系统减弱动画」）。

首次从插件详情打开酒馆时，客户端有时会在载入酒馆前报告沙箱超时。Prism 接入后会在识别到该弹窗的首次加载超时时尝试一次「重试」。仍未显示时，可手动重试或从侧边栏打开酒馆。侧边栏若提示「未能显示 打开酒馆」，请点击「重试」。

## Windows 通知与重复启动

旧版通过执行别名启动时，商店版客户端可能使用 `web\chatgpt-desktop`，而官方入口与桌面通知使用 `web\Codex`。两个浏览器目录分别持有实例锁，恢复同一条本地会话时可能出现写入冲突。

当前源码将插件重开和快捷方式冷启动统一到 [ActivateApplication](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication)，使用官方应用 ID 和仅本次生效的回环调试参数。启动器只发起一次激活，随后按 Windows 会话、包、程序路径和监听端口核对主进程。若 Windows 返回短暂转发进程的 PID，等待它退出后才连接唯一可用的主进程。冲突持续时停止，不自动关闭其他实例或改用执行别名。

已有旧版实例不会自动切换目录。升级时请先保存草稿、等待任务完成并完全退出 ChatGPT。保留原有数据目录和会话文件。

### 验证方式

在仓库根目录用 PowerShell 7 和 .NET 10 运行隔离进程测试。测试使用临时的模拟客户端，不会激活商店版。将下列命令放在单独的 PowerShell 进程内执行，结束后清理暂存目录。

```powershell
$env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'
$scratch = (New-Item -ItemType Directory -Path '../ai_scratchpad/prism-launch-tests' -ErrorAction Stop).FullName
$env:TEMP = $env:TMP = $scratch
$env:DOTNET_CLI_HOME = $scratch
dotnet build ./tests/windows-launch/LaunchTests.csproj --artifacts-path $scratch
if ($LASTEXITCODE) { throw 'Launch test build failed' }
& "$scratch/bin/LaunchTests/debug/LaunchTests.exe"
if ($LASTEXITCODE) { throw 'Launch tests failed' }
```

商店版验收另需独立的 Windows 测试账户。先从原图标启动，记录主进程和浏览器目录。分别用插件重开和快捷方式冷启动，确认与原图标使用相同目录、效果已挂载。每条路径各点击 5 次真实提问通知，再检查原图标、任务栏、托盘恢复和会话深链。允许短暂转发进程，要求原主进程 PID 不变、会话可继续输入、效果仍在。结束主进程后观察 60 秒，确认 Prism 退出且没有重开。隔离进程测试不能替代这项验收。

## 原图标自动加载的两条路线

### 宿主直接提供聊天区扩展

[OpenAI 插件扩展](https://developers.openai.com/plugins/build/extensions)支持侧栏应用、设置、会话面板和输入框提及等交互。[MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) 的界面运行在隔离视图中。插件内部可以绘制酒馆舞台，普通聊天页的输入框和背景属于宿主。

以下接口容易与 Prism 需要的能力混淆。

- [输入框遮挡区域](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#occluding-rects)让全屏插件知道浮动输入框遮住了视口的哪一部分。它可帮助酒馆避开遮挡，无法在用户离开酒馆后继续向普通聊天页绘图。
- [会话 Hooks](https://learn.chatgpt.com/docs/hooks#sessionstart)报告会话启动、恢复或消息提交等事件。点击和打字波纹需要聊天区的指针事件、输入和输入法组合结束事件。
- [外观设置](https://learn.chatgpt.com/docs/reference/settings#appearance)支持用户导入静态主题。[Windows Pets](https://learn.chatgpt.com/docs/pets)支持浮动宠物。Prism 还需要把多只桌宠贴到输入框上沿，并在变更配色时读取和恢复全局明暗模式。
- Codex 的 [UI plugin 运行环境](https://github.com/openai/codex/pull/57508)提供隔离执行和消息传递。在[同版加载器](https://github.com/openai/codex/blob/rust-v0.177.1/codex-rs/core-plugins/src/loader.rs)和公开插件接口中，尚未找到第三方把组件挂到普通聊天页的注册方式。

### 官方图标提供启动配置

Windows 应用列表中的 ChatGPT 入口是 `OpenAI.Codex_2p2nqsd0c76g0!App`。本次核对的主应用清单直接指向 `app/ChatGPT.exe`，没有为该入口声明启动参数。协议和网页链接的参数只用于相应的链接激活。

[微软应用列表说明](https://learn.microsoft.com/en-us/uwp/api/windows.applicationmodel.core.applistentry.launchasync#remarks)说明点击应用条目时不传参。[应用激活 API](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication)允许调用者为单次启动传参，无法将其保存到原图标。执行别名和登录启动也有各自的触发方式。

Prism 依赖[启动阶段的 Electron 参数](https://www.electronjs.org/docs/latest/api/command-line-switches/)。当前商店版未找到可持久配置这些参数的公开选项。ChatGPT 的[浏览器开发者模式](https://learn.chatgpt.com/docs/browser#developer-mode)面向连接的浏览器会话，无需为 Prism 打开。让酒馆服务自动调用当前 `enable_prism` MCP 工具，仍会遇到普通窗口需要重开的情况。

## 当前维护范围

| 组件 | 职责 |
| --- | --- |
| [Windows 构建脚本](../scripts/Build-WindowsRelease.ps1)和[项目文件](../windows/Prism.Windows.csproj) | 项目文件的 `Version` 是 Windows 版本来源。安装器、插件清单、酒馆服务和界面使用该版本。 |
| [酒馆服务](../plugins/prism/server/index.mjs)和[界面](../plugins/prism/ui/app.mjs) | 在侧栏展示酒馆、保存偏好，并接受用户发起的启用或关闭请求。 |
| [窗口选择](../windows/WindowsClient.cs)和[宿主启动](../native/LocalHost.cs) | 找到合适的窗口，必要时请求重开。激活商店版 ChatGPT 时统一传入 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` 仅限本机回环连接。 |
| [渲染桥](../windows/RendererBridge.cs)和[渲染器](../windows/renderer.mjs) | 将聊天背景、波纹、彩边和桌宠挂到真实页面，持续应用设置；同极性即时预览、跨极性等待宿主外观同步。宿主更新后要复查输入框定位和[外观联动](../windows/host-appearance.mjs)。 |
| [Dock](../windows/dock.mjs)和[偏好通信](../windows/DockPreferences.cs) | 通过 `Runtime.addBinding`（`__prismDockChanged`）唤醒渲染桥取回受限偏好请求，按需用随包 Node 调用安装目录下的本地 MCP 服务并复用进程（空闲 `30 s` 回收）。和酒馆共用[设置控件与保存队列](../plugins/prism/ui/preferences-ui.mjs)。 |

从源码版 `0.2.0-preview.15` 起，仅维护 Windows 发行入口。旧伴随程序、独立 Native 套件和各自的打包脚本可在[退役前的提交](https://github.com/XisFool/Obsidian-Prism4ChatGPT/tree/97ccda4e2d5a36bb1d09bcca6acf0c8117059755)查阅。`native/` 中保留 Windows 仍编译的三个 C# 文件和桌宠渲染组件。旧版酒馆用于兼容性验证，首次没有 Windows 偏好时仍可[迁移旧阵容](../plugins/prism/server/preferences.mjs)，其余设置使用 Windows 默认值。

## 如何复验

本次核对了商店应用清单、客户端随包插件、公开接口和酒馆握手。没有在该版本重新执行官方图标的冷启动实测。上面的判断限于当前公开接口和项目实现。

### 验证 Windows 包和两版酒馆

先按[源码构建说明](../README.md#从源码构建)生成安装包，暂时保留该次构建的暂存目录。以下命令在仓库根目录的新 PowerShell 会话中运行，使用同一份未安装的 Windows 包和独立测试目录。需要本机提供 Node.js 22 或更高版本和 Chrome。若浏览器安装位置不同，调整 `PRISM_CHROME`。

```powershell
$env:PRISM_TEST_TMP = (Resolve-Path '../ai_scratchpad/prism-preview-staging').Path
$env:PRISM_WINDOWS_PLUGIN = Join-Path $env:PRISM_TEST_TMP 'payload/marketplace/plugins/prism'
$env:PRISM_RENDERER_BUNDLE = Join-Path $env:PRISM_TEST_TMP 'renderer.js'
$env:PRISM_CHROME = Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'
$env:PRISM_LEGACY_TAVERN = Join-Path $PWD 'plugins/prism/dist/tavern.html'
npm --prefix plugins/prism test
if ($LASTEXITCODE) { throw '酒馆测试失败' }
node --test windows/renderer.test.mjs
if ($LASTEXITCODE) { throw '渲染测试失败' }
```

第一组重建旧版酒馆，检查偏好迁移、并发写入、MCP 握手及资源版本。第二组在隔离的 Chrome 页面检查 Dock、聊天渲染和两版酒馆。两组应分别通过 3 项、4 项且没有跳过。保持上述 `PRISM_WINDOWS_PLUGIN` 变量再运行前文的隔离启动测试，可同时检查 Dock 与随包 MCP 服务之间的通信、偏好锁等待和保存期间停止。不要把测试路径指向已安装的插件缓存。验证完按构建说明清理本次暂存目录及安装包。

### 验证官方图标

若将来出现聊天页挂载接口，或官方允许持久化启动参数并自动加载渲染桥，按以下步骤复查。

1. 在隔离的 Windows 账户安装正式客户端和待测包，记录版本。确认 ChatGPT 主进程已经退出。
2. 只点一次原来的官方 ChatGPT 图标，记录首个主进程的 PID 和启动时间。先不开酒馆，检查普通聊天页背景、点击和打字波纹、输入框彩边以及上沿桌宠。
3. 打开酒馆切换配色和阵容，核对原窗口立即更新，再检查宿主原色能否恢复原明暗模式。
4. 核对主进程未替换，完全退出后再做一轮。分别记录插件注册、界面效果与启动方式，排除后台预开、同名快捷方式和自动重启。
