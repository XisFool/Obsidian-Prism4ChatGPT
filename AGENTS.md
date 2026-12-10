# Prism ChatGPT for Windows

## 交付方向

- 交付一个可由 ChatGPT Windows 客户端直接导入或安装、由宿主加载的原生 Prism 插件包，目标是扩展客户端原生界面，安装方式对标 Antigravity 上的 Obsidian Prism 和 DeepSeek Harness 上的 Prism4DSH。
- 独立伴随程序、Windows 浮层和 MCP 面板属于已有技术验证。原生插件验收以宿主直接加载并提供目标功能为准。调研优先核实宿主是否提供原生界面挂载与会话联动接口，确认无法满足时记录具体缺口，由用户决定是否修改交付范围。
- 功能保真基准为 DeepSeek Harness 0.2.2-rc.5 上的 Prism4DSH 0.3.4（`31fd0c3`）。查阅 [功能核对表](../.agent_reports/prism-chatgpt-windows-fidelity-20261203.md) 和 [接手记录](../.agent_reports/prism-chatgpt-windows-handoff-20261203.md) 了解功能和既有验证。
- 风格设计严格以 [Obsidian Prism 原项目](https://github.com/RMvdesi/obsidian-prism) 为首要参考，对照其配色、明暗主题、布局、控件与动效；适配方式或参考依据不明确时先询问用户，以保持视觉一致性。

## 原生宿主能力核查

- 当前公开插件清单的 `composerIcon` 只配置图标。自定义界面走 MCP Extensions，浏览器扩展面向网页。第一个里程碑需要确认可由纯插件包挂载的原生输入区组件入口。[插件打包](https://developers.openai.com/plugins/build/plugins#add-openai-specific-metadata) · [界面扩展](https://developers.openai.com/plugins/build/extensions) · [浏览器扩展](https://learn.chatgpt.com/docs/chrome-extension)
- 已核对 Windows 客户端 `26.1123.12889.0`、内置 CLI `0.173.0-alpha.4.1` 和随包的 9 份插件清单。对应版本的公开 Codex 加载器未暴露插件渲染入口。复查以新宿主版本的公开接口和实机为准。[同版本清单解析](https://github.com/openai/codex/blob/rust-v0.173.0-alpha.4.1/codex-rs/core-plugins/src/manifest.rs#L40-L107) · [同版本插件加载](https://github.com/openai/codex/blob/rust-v0.173.0-alpha.4.1/codex-rs/core-plugins/src/loader.rs#L839-L902)
- `PostModelRequest` 可报告单次请求的用量，`SessionEnd` 在切走会话时不会立即触发。自动跟随需要宿主提供当前选中会话的技术 ID 及切换信号。复查时，用两条已加载会话来回切换，以深链对照技术 ID。[Hooks](https://learn.chatgpt.com/docs/hooks) · [App Server 已加载会话](https://learn.chatgpt.com/docs/app-server#list-loaded-threads)

## 改动与验证

- 在 `prism-chatgpt-windows` 中执行 Git 操作，先用 `git rev-parse --show-toplevel` 核对仓库根目录。上一级工作区用于存放验收材料和构建暂存。
- 保留工作区已有改动。使用 [从源码构建](docs/README.zh-CN.md#从源码构建) 或 [Building from Source](README.md#building-from-source) 中的入口实际运行受影响的构建或测试，原生插件能力须在真实 Windows 客户端验证并记录版本。
- 涉及多文件、架构或接口时，先给出简短方案并等待用户确认。用 PowerShell 执行终端命令，临时文件放到上级工作区的 `ai_scratchpad/`，验证后清理。正式报告放到 `.agent_reports/`。
- 在 Windows 上直接运行 `dotnet` 命令前，在启动它的 PowerShell 进程中设置 `$env:DOTNET_ADD_GLOBAL_TOOLS_TO_PATH = 'false'`，防止 SDK 首次初始化时把临时全局工具目录写入用户 PATH。同一进程继续使用时，通过 `finally` 恢复原值。

## Windows 酒馆

- 改设置页时，视觉设计遵循 Obsidian Prism 原项目，参考 Prism4DSH 的功能分组和适配。布局变更沿用现有偏好字段、保存队列和失败回滚，按 Windows 版与旧版分别验证共享模板。
- 改入口或舞台尺寸时，对照 Store 版实测基线：`26.1123.13983.0` 的侧边栏舞台为 864 × 486 CSS px，插件详情弹窗为 403 × 227 CSS px；`26.1201.5006.0` 的侧边栏视口为 1100 × 762 / 1388 × 762 CSS px（fullscreen，底部留白 24 px），详情弹窗视口为 420 × 480 CSS px（inline，底部留白 16 px，顶栏右侧预留 46 px）。在同一缩放下核对正式客户端的入口可见性、宿主视图宽度和舞台宽高，能取得握手数据时一并记录显示模式。把模拟宿主结果和实机结果分别记在验收记录中。

## Codex 会话与上下文用量

- 日常会话跟随应保持窗口焦点、输入和剪贴板原样。通过可核对的技术 ID 关联当前会话。身份不明确时，清除上一会话的读数，试管显示未关联。
- 只读已关联会话的本地用量事件。试管按最近一次上下文用量与该事件报告的窗口上限计算，读数缺失时显示未知。仅传递显示所需的测量值，保护会话正文。
- 双会话实机验收走 A→B→A，逐次核对技术 ID 和用量归属。在同一会话运行任务时确认新事件能更新读数，并核对编辑器焦点和剪贴板保持原样。
