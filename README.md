<div align="center">

# Obsidian-Prism4ChatGPT

**为 Windows 版 ChatGPT 带来动态聊天背景、字符波纹、光学彩边与像素桌宠。**

六档配色联动明暗 · 极光与字符波纹 · 右侧 Prism 抽屉 · 酒馆选角舞台 · Codex & ChatGPT 双模式共用

[**下载安装包**](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe) · [发行说明与校验](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/tag/v0.2.0-preview.19) · [安装与升级](#安装与升级) · [快速上手](#快速上手) · [启动与架构](./docs/windows-launch.md) · [常见问题](#常见问题)

<p>
  <img src="https://img.shields.io/badge/release-preview-blue?style=flat-square" alt="预览版">
  <img src="https://img.shields.io/badge/version-0.2.0--preview.19-0f172a?style=flat-square" alt="版本 0.2.0-preview.19">
  <img src="https://img.shields.io/badge/platform-Windows%2011%20x64-1e293b?style=flat-square" alt="Windows 11 x64">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-2563eb?style=flat-square" alt="GPL-3.0-only"></a>
  <a href="./NOTICE"><img src="https://img.shields.io/badge/attribution-NOTICE-8b5cf6?style=flat-square" alt="Attribution NOTICE"></a>
</p>

**简体中文** | [English](./docs/README.en.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/screenshots/preview14/full-optics-obsidian.webp">
  <source media="(prefers-color-scheme: light)" srcset="./assets/screenshots/preview14/full-optics-crystal.webp">
  <img src="./assets/screenshots/preview14/full-optics-obsidian.webp" alt="全效光学预设下带有极光、彩色字符波纹和四只像素桌宠的 Windows Codex 空白聊天页" width="100%">
</picture>

<sub>实拍自 Windows 版 Codex 空白聊天页（全效光学预设、100% 氛围光）。随系统深浅外观自动切换黑曜 / 冷晶首图。</sub>

</div>

> **非官方社区项目声明**
>
> 本项目独立维护，与 OpenAI、[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 及 [LumaTide · 光汐](https://github.com/Xintao-H/dsh-lumatide)（原名 `Obsidian-Prism4DSH`）无隶属或官方背书关系。项目基于上游开源代码适配 Windows 版 ChatGPT 的 Codex 与 ChatGPT 模式，感谢原作者及所有上游贡献者。

## preview.19 亮点

- **Codex 与 ChatGPT 共用右侧快捷抽屉**（含部分版本中的「ChatGPT 工作」模式）：在主聊天页点击右上角棱镜或按 **Alt + Shift + P** 即可调色、切桌宠。Prism 会跳过隐藏标题栏，避免切换页面后棱镜消失。
- **同极性配色即时预览**：在抽屉内切换两款深色或两款浅色时，聊天背景立即刷新；酒馆保存后同步通知聊天页。跨深浅色切换时，Prism 会等待 ChatGPT 同步明暗模式以减少闪色。

---

## 01 · 六档配色与宿主明暗联动

<p align="center">
  <img src="./assets/screenshots/palettes.webp" alt="深空黑曜、白昼冷晶、暖炭玄岩和暖白画册四款固定配色的同尺寸 Codex 空白页对比" width="100%">
</p>

四款固定配色会同步切换 ChatGPT 的全局明暗；`随系统` 跟随宿主当前明暗；`宿主原色` 恢复第一次联动前的模式（包括「系统」）。

| 主题配色 | 配置键 | ChatGPT 明暗联动 | 视觉观感 |
| --- | --- | --- | --- |
| **深空黑曜** | `obsidian` | 切至深色 | 冷调黑灰底色，极光与字符波纹对比锐利 |
| **暖炭玄岩** | `warm` | 切至深色 | 偏暖的炭黑底色，夜间长时间阅读更柔和 |
| **白昼冷晶** | `crystal` | 切至浅色 | 清冷浅蓝灰底色，白天办公通透干净 |
| **暖白画册** | `alabaster` | 切至浅色 | 米色调暖白纸感底色，温润不刺眼 |
| **随系统**（默认） | `auto` | 保持宿主当前设置 | Prism 背景自动匹配 ChatGPT 当前明暗 |
| **宿主原色** | `host` | 恢复联动前模式（含「系统」） | 保留 ChatGPT 原有底色，按需叠加波纹与桌宠 |

<details>
<summary>查看「随系统」「宿主原色」与「全效光学」单张原图</summary>

| 随系统（图中宿主为深色） | 宿主原色（图中恢复为深色） |
| --- | --- |
| ![随系统](./assets/screenshots/preview14/auto.webp) | ![宿主原色](./assets/screenshots/preview14/host.webp) |

| 深空黑曜 · 全效光学（100% 氛围光） | 白昼冷晶 · 全效光学（100% 氛围光） |
| --- | --- |
| ![深空黑曜全效光学](./assets/screenshots/preview14/full-optics-obsidian.webp) | ![白昼冷晶全效光学](./assets/screenshots/preview14/full-optics-crystal.webp) |

</details>

---

## 02 · 极光、波纹与输入区光效

<p align="center">
  <img src="./assets/screenshots/ripples.webp" alt="聊天区点击、打字与鼠标划过时的动态字符波纹演示" width="100%">
</p>

- **三档场景预设与细致光效**：内置 `全效光学`、`专注阅读`（默认，35% 氛围光 + 微光波纹）与 `静谧节能`。支持 `聊天背景` 开关、`氛围光亮度`（关闭 / 35% / 70% / 100%）、五档 `波纹光谱色调`（随主题 / 钴蓝 / 虹彩 / 琥珀 / 单色）、深色 `极光风格`（极夜琉纱 / 幽邃光晕）与 `光晕范围`（窄 / 标准 / 宽，浅色下也可提前预设），以及目标帧率（60 / 120 / 180 / 原生）与 `忽略系统减弱动画`。
- **多源动态波纹**：支持 `点击与打字`、`仅点击`、`仅打字` 三种触发，可选开启 `光标微澜与光斑`（鼠标划过空白区产生轻掠尾迹）。代码已监听 `compositionend` 以适配输入法组合结束；真实中文输入法下的表现尚待专项实机确认。
- **输入框彩边、桌宠反光与消息气泡**：开启 `聊天背景` 且氛围光大于 0 时，指针沿输入框内沿移动会唤起跟随圆角的彩虹高光（单行展开为多行时自动贴合），靠近桌宠时会在角色身上映出相应色调；在非 `宿主原色` 且氛围光大于 0 时，鼠标悬停自己已发送的消息还会显示描边与光泽，选字与链接不受影响。
- **脚底基准对齐**：主宠与迷你小蟹角在普通 Codex 输入框共用上沿作为基准线，WebGL 上下文丢失时自动回退至 2D 绘制。

---

## 03 · Prism 抽屉与酒馆舞台

<p align="center">
  <img src="./assets/screenshots/prism-dock.webp" alt="Prism 右侧抽屉三联展示：深色外观与波纹、深色桌宠快捷选角、浅色外观与波纹" width="100%">
</p>

<sub>由本仓库 `windows/dock.mjs` 渲染源码在无头浏览器中实拍：左侧为深色外观页，中间为深色桌宠页，右侧为浅色外观页。</sub>

想要完整的像素酒馆动画舞台与全部外观滑块？从 Codex 侧边栏「更多」（部分版本为「探索」）或插件详情页打开 **打开酒馆**。

<table>
  <tr>
    <td align="center" width="58%"><img src="./assets/screenshots/tavern-stage.png" alt="Prism 酒馆桌宠选角舞台" width="100%"><br><sub>酒馆选角舞台（聚光灯与视差动画，支持四档阵容预设）</sub></td>
    <td align="center" width="42%"><img src="./assets/screenshots/tavern-settings.png" alt="Prism 酒馆外观与波纹完整设置页" width="260"><br><sub>酒馆「外观与波纹」完整设置（与抽屉实时共用偏好）</sub></td>
  </tr>
</table>

### 常用操作速查

| 位置 / 快捷键 | 操作 |
| --- | --- |
| **右上角棱镜 / `Alt + Shift + P`** | 在 Codex 或 ChatGPT（含 ChatGPT Work）主聊天页展开 / 收起 Prism 抽屉；标题栏空间不足棱镜隐藏时仍可用快捷键呼出 |
| **抽屉左沿** | 拖拽调宽（`380–560 px`），聚焦后可用 `←` / `→` 按 `10 px` 微调；双击恢复默认 `424 px` |
| **图钉 / `Esc`** | 窗口足够宽（工作区可保留 `≥ 680 px`）且无冲突右侧面板时可并排固定，否则覆盖聊天区；按 `Esc` 收起，未固定时点击外部也会收起 |
| **桌宠选角** | 可开关 `显示输入卡桌宠`，单独切换 `Claude 蟹`、`Gemini 猫`、`GPT 白龙`、`DeepSeek 蓝鲸` 与 `迷你小蟹角`（× 3），或一键选 `双宠经典` / `四宠同台` / `全员上场` / `全员休息` |
| **插件详情页** | 提供 `启用 Prism（必要时重启 ChatGPT）`、`关闭 Prism 效果` 与 `打开酒馆`，改动均自动保存至本地 |

---

## 04 · 与上游项目的关系和功能范围

[Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 是面向 Google Antigravity 的光学界面与工作流套件；[LumaTide · 光汐](https://github.com/Xintao-H/dsh-lumatide)（原名 `Obsidian-Prism4DSH`）将其移植适配到 DeepSeek Harness。本项目复用了上游部分视觉、波纹与桌宠组件及酒馆舞台，针对 Windows 版 ChatGPT 的双模式进行独立适配。

下表仅对照本项目 **`0.2.0-preview.19`** 与原项目 **`v1.1.1`** README 中的主要功能差异：

| 功能 | 上游 Obsidian Prism (`v1.1.1`) | 本预览版 (`0.2.0-preview.19`) |
| --- | --- | --- |
| 主题与明暗联动 | Classic 四套主题 + Borealis 4×2 陶瓷主题包与封面画廊 | 借鉴四套经典配色并增加 `随系统` / `宿主原色`，联动 ChatGPT 全局明暗；不含 Borealis 与完整宿主工作区换肤 |
| 右侧控制坞 | Prism Dock（4 核心页签 + 3 可隐藏模块，快捷键 `1–7`） | 轻量化 Prism 抽屉（`外观与波纹` / `桌宠` 两页签，`Alt + Shift + P`），与酒馆共用偏好 |
| 极光、波纹与光效 | WebGL2 地平线极光、字符波纹、边框高光与流式淡入 | 复用波纹核心与彩边思路，适配聊天区点击/打字/光标波纹、输入框彩边、桌宠反光与消息气泡 |
| 像素桌宠与酒馆 | 输入区桌宠堆叠互动与酒馆舞台 | 复用桌宠组件与经 LumaTide（原 Prism4DSH）适配的酒馆舞台；交互细节不保证与上游一致 |
| 上下文用量与配额 | 512K 上下文试管、5h/周双池配额与实时遥测 | **未包含**试管与用量详情 |
| 模型选择与推理强度 | 周期表选模器（含可选 3D 键盘）与推理滑块 | **未包含**这些控件 |
| 思考翻译 / 壁纸 / 工作台增强 | 思考与标题翻译、图片/视频/场景壁纸、Omni 检视台、行内 Diff 等 | **未包含**这些功能 |

---

## 安装与升级

### 安装前检查

- **Windows 11 x64**，已安装微软商店版 ChatGPT x64（包族 `OpenAI.Codex_2p2nqsd0c76g0`）。
- 可在 PowerShell 确认安装信息：

```powershell
Get-AppxPackage -Name OpenAI.Codex | Select-Object Version, Architecture, InstallLocation
```

### 安装步骤

1. [下载 `.exe` 安装包](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe)（请勿下载源码压缩包）。
2. 运行安装包并按提示完成安装。程序会自动注册 **Prism Tavern Preview** 酒馆插件并创建开始菜单快捷方式 **ChatGPT + Prism**，无需手动导入插件。可加 `/S` 静默安装，但静默模式不显示失败弹窗，请检查退出码及安装目录下的 `install-error.txt`。
3. 从开始菜单打开 **ChatGPT + Prism**，聊天背景、波纹与桌宠会自动加载。若 ChatGPT 已在运行且没有调试端口，Prism 会请求其正常退出并重开，请先保存草稿。

默认安装路径为 `%LOCALAPPDATA%\Programs\PrismChatGPTWindows`；自定义安装目录会在升级时自动沿用注册表记录的位置。升级前请保存草稿、等待任务结束并退出 ChatGPT。若升级时提示 `Codex 已注册另一份 Prism Local 市场。请先在 ChatGPT 插件管理中处理现有的 Prism 安装。` 或 `Codex 已启用来自另一安装目录的 Prism Tavern`，请先在插件管理中移除旧条目后重跑安装包。

<details>
<summary>SHA-256 下载校验（点击展开）</summary>

将 [SHA-256 校验文件](https://github.com/XisFool/Obsidian-Prism4ChatGPT/releases/download/v0.2.0-preview.19/Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256) 与安装包放在同一目录，运行以下命令比对两行哈希值是否一致（`Get-FileHash` 在 Windows PowerShell 5.1 和 PowerShell 7 中均可用）：

```powershell
(Get-FileHash -Algorithm SHA256 .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe).Hash
Get-Content .\Prism-for-ChatGPT-0.2.0-preview.19-win-x64.exe.sha256
```

</details>

---

## 快速上手

| 入口 | 适用场景 | 行为说明 |
| --- | --- | --- |
| **ChatGPT + Prism**（推荐） | 冷启动即带全套效果 | 自动通过回环调试参数拉起商店版 ChatGPT 并挂载效果 |
| **原 ChatGPT 图标 + 插件详情页** | 习惯使用官方快捷方式 | 在 Codex 插件管理打开 **Prism Tavern Preview**，点击 **启用 Prism（必要时重启 ChatGPT）**；握手仅几秒，期间请保持主窗口在前台。完全退出后需重新启用 |
| **关闭 Prism 效果** | 临时恢复原生界面 | 在同一插件详情页点击即可立即生效，无需重启 ChatGPT |

1. 启动后在 Codex 或 ChatGPT 主聊天页点击右上角棱镜或按 **Alt + Shift + P**，即可随时切换预设、配色、光晕、波纹与桌宠阵容。
2. 需要查看动画选角舞台或全部细项时，从侧边栏「更多」（部分版本为「探索」）或插件详情页点击 **打开酒馆**。
3. 偏好保存在 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`，升级和卸载均会保留。

**卸载**：在 Windows「已安装的应用」中卸载 **ChatGPT + Prism (Preview)**，随后退出并重开 ChatGPT。如果插件列表中仍残留旧版 **Prism Tavern**，请在插件管理中手动移除；若卸载提示 `Could not remove Prism Tavern or the launcher.`，请查看安装目录 `install-error.txt` 并对照下方[常见问题](#常见问题)排查。

关于官方图标为何暂无法免重开自动加载、双开通知冲突与隔离验证流程，详见 [**Windows 启动方式与架构说明**](./docs/windows-launch.md)。

---

## 常见问题

<details>
<summary>展开排查清单（酒馆加载超时 / 安装中止 / 启用过期 / 多实例冲突）</summary>

- **首次打开酒馆提示「未能显示 打开酒馆」**：点击 **重试** 即可；若只想调配色或桌宠，可直接回到主聊天页按 **Alt + Shift + P**。
- **安装中止，`install-error.txt` 写「Prism 的 plugin marketplace list 步骤失败（退出码 1）。」**：安装器只记录步骤名与退出码，不含命令 stderr；文件也可能是上次失败留下的，请先看修改时间（更早阶段如提示 Prism 仍在运行时不会更新它）。请用商店版内置 `codex.exe` 手动运行 `plugin marketplace list --json` 查看完整报错，并确保使用的 `CODEX_HOME` 与安装时一致。若指向已删除的市场目录，备份该目录下的 `config.toml`（默认为 `%USERPROFILE%\.codex\config.toml`）后移除失效注册，再重跑安装包。
- **酒馆设置能保存，但聊天区没有效果**：确认已在插件详情页点击 **启用 Prism（必要时重启 ChatGPT）**，且 ChatGPT 窗口未最小化或隐藏。仍无效时，完全退出 ChatGPT 后改从 **ChatGPT + Prism** 启动。
- **酒馆提示「配色已保存。应用 ChatGPT 外观失败，请重试。」或「请确认 Prism 已启用，然后重新点选配色以应用 ChatGPT 外观。」**：确认 Prism 已启用且主窗口可见，再重新点选配色。
- **提示「检测到多个 ChatGPT 实例」或会话已在另一个窗口打开**：保留能正常输入的窗口，等任务结束、保存草稿后，在多余窗口按 `Ctrl+Q` 正常退出；从旧版升级后请完全退出全部实例再从 **ChatGPT + Prism** 启动。无需删除会话或锁文件。
- **提示「此次启用请求已过期」或「请在前台 ChatGPT 主窗口的插件详情页重新点击启用 Prism」**：握手只有几秒，期间主窗口需保持前台可见，点完勿切走窗口。
- **提示 `Prism is still running. Close it and try again.`**：完全退出 **ChatGPT + Prism**（确认任务管理器无 `Prism.Windows.exe`）后重跑安装包。
- **提示「ChatGPT 尚未退出」或「ChatGPT 已通过另一个入口启动」**：按提示完成退出确认，或回到 **ChatGPT + Prism** 重新启动。

</details>

---

## 给 AI 助手

仓库内置 [`skill/prism-chatgpt-setup/`](./skill/prism-chatgpt-setup/SKILL.md) Agent Skill，完整记录安装、只读验证、故障排查与上手指引。AI 助手可直接阅读该文件；如需自动加载，将其目录复制到所用助手的 skills 目录（位置以各工具文档为准）。

<a id="building-from-source"></a>

## 从源码构建

<details>
<summary>构建命令与前置依赖（PowerShell 7 / .NET 10 SDK / NSIS / npm）</summary>

从仓库根目录运行，暂存目录必须尚不存在：

```powershell
./scripts/Build-WindowsRelease.ps1 `
  -Destination '../ai_scratchpad/prism-preview-build' `
  -Staging '../ai_scratchpad/prism-preview-staging'
```

脚本会自动下载并校验 Node.js `24.23.0` x64 运行时，打包 `Prism-Windows-Source.zip` 对应源码，生成安装包与 `.sha256` 校验文件。可通过 `-Dotnet`、`-MakeNsis` 指定工具路径，或通过 `-NodeArchive` 传入符合固定校验值的本地压缩包。安装包属于临时产物，验证后请及时清理。

更多验证方法（隔离启动测试、渲染与酒馆测试、官方图标复验清单）见 [Windows 启动方式与架构说明](./docs/windows-launch.md#如何复验)。

</details>

---

## 兼容性、安全边界与许可

### 兼容性验证

面向 Windows 11 x64 的微软商店版 ChatGPT：

- **`26.1215.2850.0`（隔离副本，`preview.19`）**：已验证 Codex 与 ChatGPT 工作模式的右上角棱镜、抽屉开合、六档配色读取与桌宠页切换。
- **`26.1212.2500.0` / `26.1212.4238.0`（隔离副本，`preview.18`）**：已验证 Codex 抽屉以及 ChatGPT 聊天区底部背景与点击波纹（含显示「Windows 设置未完成」提示时）。
- **`26.1209.2770.0` / `26.1209.4107.0`**：已验证 Codex 与 ChatGPT 模式新/旧会话的输入框彩边、桌宠与消息气泡。
- **`26.1201.5006.0` / `26.1123.13983.0`**：早期预览版核对过启动器、聊天效果及首次明暗联动。

### 安全与边界

- **仅作界面增强**：不修改商店版 `app.asar` 或二进制文件，不读取会话凭据或令牌，不提供 API 代理、中转或多账号切换。
- **本机回环通信**：启动器通过官方 `ActivateApplication` 仅在本次启动传递 `--remote-debugging-port=0 --remote-debugging-address=127.0.0.1`，所有渲染桥与偏好通信均限于本机回环与本地 `%LOCALAPPDATA%\PrismChatGPTWindows\preferences.json`。
- **无担保声明**：软件按 `GPL-3.0-only` 以“现状（AS IS）”提供，宿主客户端更新可能暂时影响界面效果，请以实际版本验证为准。

### 上游致谢与开源协议

本项目基于 [**RMvdesi/obsidian-prism**](https://github.com/RMvdesi/obsidian-prism) 与 [**Xintao-H/dsh-lumatide**](https://github.com/Xintao-H/dsh-lumatide)（原名 `Obsidian-Prism4DSH`），以 **`GPL-3.0-only`** 分发。版权、修改说明、上游署名与第三方依赖许可详见 [LICENSE](./LICENSE)、[NOTICE](./NOTICE) 和 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。

```markdown
> Built upon [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) by [@RMvdesi](https://github.com/RMvdesi) and [LumaTide](https://github.com/Xintao-H/dsh-lumatide) (formerly `Obsidian-Prism4DSH`), adapted for Windows ChatGPT in [Obsidian-Prism4ChatGPT](https://github.com/XisFool/Obsidian-Prism4ChatGPT). Licensed under [GPL-3.0-only](https://www.gnu.org/licenses/gpl-3.0.html).
```
