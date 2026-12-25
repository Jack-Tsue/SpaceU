# SpaceU Windows x64 和 SteamPipe

## 无账号打包与演练

在游戏根目录运行 `npm ci --ignore-scripts --no-audit --no-fund`，再执行 `npm run check:all`。在干净提交上运行，避免验收清单指向旧提交。Windows 运行时使用 `runtime.json` 固定的 Electron 官方 ZIP 和 SHA-256。下载源为 [Electron 官方发布页](https://github.com/electron/electron/releases/tag/v45.8.2)。默认在线下载，已有 ZIP 时可把 `SPACEU_ELECTRON_ARCHIVE` 设为其绝对路径，仍会校验摘要。

- `npm run ci` 分别生成网页版 `dist/index.html` 和桌面版 `build/desktop/index.html`，并将 SHA-256 记入 `build/manifest.json` 的 `web` 和 `desktop`。桌面版带有 `spaceu-desktop` 标记。`build/steam-app/` 供跨平台比较，`npm run verify` 核对受测文件。
- `npm run build:windows` 核对两份 HTML 与清单后，只将桌面版打进 Windows 运行时，生成 `build/steam/`。在 Windows 上启动隐藏窗口验证游戏初始化、设备信息、Node 隔离和沙箱。其他平台仅检测文件和 PE 架构。
- `npm run test:steam` 在临时目录检查所有文件、应用版本、提交、HTML、Windows 入口、共享文件与 SHA-256 清单，生成 Preview 模式的 VDF。演练只写入 `build/steam-preview.json`，不会调用 SteamCMD，不会请求或使用账号，也不验证服务器端授权。

## Windows 显示设置

请完整解压 Windows 产物，在 `content/` 运行 `SpaceU.exe`。窗口顶部的“显示”菜单提供以下操作。全屏时可以继续使用快捷键。

| 快捷键 | 功能 |
| --- | --- |
| F11 | 切换全屏和窗口 |
| Ctrl+1 | 自动 |
| Ctrl+2 | 画质优先 |
| Ctrl+3 | 性能优先 |

全屏和画质偏好保存在当前用户的 Electron 应用数据目录 `display.json`，首次启动使用窗口模式和自动画质。存档与 TapTap 分开。应用未接入 Steam 云同步或成就。

宿主在页面加载后通过 `window.__SPACEU_HOST__` 和 `spaceu-host` 事件单向提供画质模式、GPU 能力估计、屏幕刷新率、缩放比例、供电和限频状态。切换屏幕、插拔电源或调整设置时会更新。显卡型号留在主进程，读取失败时使用均衡档，刷新率和缩放缺省值为 60 Hz 和 1 倍。Windows 根据 [Electron 报告的 CPU 速度上限](https://www.electronjs.org/docs/latest/api/power-monitor#event-speed-limit-change-macos-windows) 估计限频程度，无法据此测量实际温度。页面不开放 Node 或 IPC。

运行 `node --test tools/steam/host-test.mjs tools/steam/deploy-test.mjs` 可离线检查偏好存取、设备信号和部署校验。无 GPU 的 Windows 环境只检查宿主和页面初始化。发布前仍需实机检查切换全屏、双屏缩放、电池供电、帧率、操作、升级、离线运行、毕业证导出和存档。

## 开通 Steamworks 后

在 Steamworks 建立应用和 Windows Depot，配置启动文件 `SpaceU.exe`。使用专用构建账号，在仓库外安装 SteamCMD 并在受信任的电脑上完成首次登录和 Steam Guard。保留 SteamCMD 自己的登录状态。不要在脚本参数、仓库或公开日志中放密码、一次性验证码、账号配置文件。

选用同一提交的受测游戏、发布清单和 Windows 候选。可从对应的 GitHub Actions 运行下载 Windows 包到 `build/steam/`、manifest 到 `build/`、桌面 HTML 到 `build/desktop/`，并使用该提交的 `dist/index.html`。候选与回执中的 `htmlSha256` 对应桌面版，`webSha256` 对应网页版。从同次受信任的 SteamPipe-preview 回执读取 `sumsSha256`，不要从未经核对的候选重新推算可信摘要。

| 仅在受信任构建机设置 | 用途 |
| --- | --- |
| `STEAM_APP_ID`、`STEAM_DEPOT_ID` | 本作品的真实数字编号 |
| `STEAMCMD_PATH` | 仓库外的 SteamCMD 绝对路径 |
| `STEAM_BUILD_ACCOUNT` | 已登录的专用构建账号 |
| `STEAM_SUMS_SHA256` | 同次可信验收记录的 Windows 清单摘要 |
| `STEAM_BRANCH` | 可选的已建测试分支，留空仅上传 |

执行 `npm run deploy:steam` 才会调用 SteamCMD。仅在进程成功、日志没有失败信号、且唯一 BuildID 与 AppID 对应时生成 `build/steam-receipt.json`。工具拒绝演练编号和默认公开分支。若响应不确定，先在 Steamworks 核实上传结果，避免重复上传。测试分支的实际切换需在后台核实。公开默认分支和首次商店发行按 [SteamPipe 官方说明](https://partner.steamgames.com/doc/sdk/uploading) 和 [发行流程](https://partner.steamgames.com/doc/store/releasing) 在 Steamworks 处理。
