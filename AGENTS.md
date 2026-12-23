# Prism ChatGPT for Windows

## 交付范围与现状

- 当前发行形态为 Windows NSIS 安装包（`Prism.Windows.exe` + 本机回环 CDP 渲染桥 + 右侧 Prism 抽屉 + MCP 酒馆插件 `Prism Tavern Preview`），面向微软商店版 ChatGPT x64 的 Codex 与 ChatGPT（含 ChatGPT Work）模式。详见 [启动方式与架构说明](./docs/windows-launch.md)。
- 旧版独立浮层、`Prism.Native.csproj` 与上下文用量试管（`vial-core.js` / `model-crystal.js` / `UsageReader.cs`）已在 `61aa3c7` 退役；后续如重新评估“宿主直接挂载的纯原生插件包”，须先核实新宿主版本的公开接口，确认无法满足时记录缺口由用户决定是否调整范围。
- 风格设计以 [Obsidian Prism 原项目](https://github.com/RMvdesi/obsidian-prism) 为首要参考，功能分组与酒馆舞台参考 [LumaTide · 光汐](https://github.com/Xintao-H/dsh-lumatide)（原名 `Obsidian-Prism4DSH`）；适配依据不明确时先询问用户，以保持视觉一致性。
- 近期交接与验证记录：[双模式验证（2026-12-21）](../.agent_reports/prism-both-modes-20261221.md) · [主题与延迟（2026-12-19）](../.agent_reports/prism-codex-theme-20261219.md) · 历史基线：[功能核对表（2026-12-03）](../.agent_reports/prism-chatgpt-windows-fidelity-20261203.md)。

## 原生宿主能力核查

- 当前公开插件清单的 `composerIcon` 只配置图标。自定义界面走 MCP Extensions，浏览器扩展面向网页。截至 2026-12，公开 Codex 插件加载器仍未暴露向普通聊天页挂载第三方组件的入口。[插件打包](https://developers.openai.com/plugins/build/plugins#add-openai-specific-metadata) · [界面扩展](https://developers.openai.com/plugins/build/extensions) · [浏览器扩展](https://learn.chatgpt.com/docs/chrome-extension)
- 本机当前已核对微软商店版 ChatGPT `26.1215.2850.0`（X64）、内置 CLI `0.179.0-alpha.5.1` 和随包的 `10` 份 `plugin.json` 清单（9 份位于 `app\resources\plugins\openai-bundled\plugins\*`，1 份位于 `cua-repl` 插件目录）。历史基线：`26.1209.2770.0` / CLI `0.177.1`（见 [windows-launch.md](./docs/windows-launch.md)）及 `26.1123.12889.0` / CLI `0.173.0-alpha.4.1`。复查以新宿主版本的公开接口和实机为准。
- 官方图标冷启动自动加载的限制与复验步骤见 [docs/windows-launch.md](./docs/windows-launch.md#原图标自动加载的两条路线)。

## 改动与验证

- 在 `prism-chatgpt-windows` 中执行 Git 操作，先用 `git rev-parse --show-toplevel` 核对仓库根目录。上一级工作区用于存放验收材料和构建暂存。
- 保留工作区已有改动。使用 [从源码构建](README.md#从源码构建) 或 [Building from Source](docs/README.en.md#building-from-source) 中的入口实际运行受影响的构建或测试；涉及界面或启动行为时在真实 Windows 客户端或隔离测试中验证并记录宿主版本。
- 涉及多文件、架构或接口时，先给出简短方案并等待用户确认。用 PowerShell 执行终端命令，临时文件放到上级工作区的 `ai_scratchpad/`，验证后清理。正式报告放到 `.agent_reports/`。
- 在 Windows 上直接运行 `dotnet` 命令前，在启动它的 PowerShell 进程中设置 `$env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'`，防止 SDK 首次初始化时把临时全局工具目录写入用户 PATH。同一进程继续使用时，通过 `finally` 恢复原值。

## Windows 酒馆与 Prism 抽屉

- 改设置页或抽屉时，视觉设计遵循 Obsidian Prism 原项目，参考 LumaTide（原 Prism4DSH）的功能分组和适配。布局变更沿用现有偏好字段、`plugins/prism/ui/preferences-ui.mjs` 的共享控件/保存队列和失败回滚，按 Windows 版与旧版分别验证共享模板。
- **Prism 抽屉（`windows/dock.mjs`）基线**：默认宽 `424 px`（范围 `380–560 px`），分栏固定需工作区至少保留 `680 px` 且抽屉有 `380 px` 可用，无冲突右侧面板；Codex 与 ChatGPT（含 ChatGPT Work）共用。
- **酒馆舞台实测基线**：`26.1123.13983.0` 侧边栏舞台 `864 × 486 CSS px`、插件详情弹窗 `403 × 227 CSS px`；`26.1201.5006.0` 侧边栏视口 `1100 × 762 / 1388 × 762 CSS px`（fullscreen，底部留白 `24 px`）、详情弹窗视口 `420 × 480 CSS px`（inline，底部留白 `16 px`，顶栏右侧预留 `46 px`）。改动入口或舞台尺寸时在同一缩放下核对正式客户端，把模拟宿主结果与实机结果分开记录。
