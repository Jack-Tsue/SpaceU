# SpaceU 开发与发布

游戏逻辑、八关、操作、成绩和毕业证维护在 `src/`。TapTap 在打包时替换平台接口与资源加载器。Mac 和 Windows 使用独立的桌面渲染版本。四个平台共用根目录的版本号，无需复制或分别修改游戏代码。

## 日常开发

1. 执行 `git fetch origin main`，从最新 `origin/main` 创建短期功能分支，用 GitHub 隐私邮箱提交。使用 Node 24.5 或更新版本，Actions 固定使用 24.24.0。
2. 执行 `npm ci --ignore-scripts --no-audit --no-fund`。运行 `npm audit --audit-level=moderate` 检查依赖，云端也会执行。修改玩法后可执行 `npm run test:web` 或 `npm run test:taptap`。涉及地形和模型时先执行 `npm run build:taptap`，保留 `release/packed/` 下更新的压缩资源。
3. 需要升级版本时执行 `npm version patch --no-git-tag-version` 或 `npm version minor --no-git-tag-version`。已有目标版本时跳过。
4. 执行 `npm run ci` 和 `npm run verify`。如需同时生成 Windows 包并执行离线演练，可直接执行 `npm run check:all`。
5. 审查变更，提交源码、测试、同步的两个 package 文件，以及生成的 `dist/index.html`、`tools/deploy/target.json` 和需要更新的压缩资源。不要纳入账号配置、回执、开发机设置或私有资产。提交后执行 `npm run release:check`。先推送功能分支，待 [SpaceU 工作流](https://github.com/Jack-Tsue/SpaceU/actions/workflows/ci.yml) 通过再合入 `main`。

## GitHub Actions

| 事件 | 执行内容 |
| --- | --- |
| 功能分支、PR、版本标签 | 扫描提交，校验项目文件，构建 Web 和 TapTap，测试各档关卡、存档和启动恢复，在 Mac 上构建并验证 Apple 芯片版应用，在 Windows 上启动 x64 包并演练 SteamPipe |
| 推送到 main | 前述检查全部成功后，核对线上 TapTap 版本。已有相同的社区版和推荐版时记录结果并跳过上传。存在差异时用专用凭据发布社区版、请求推荐审核 |
| Actions 手动运行 | 对所选分支重新构建。同样仅允许当前 main 部署到 TapTap。重试前先核实线上状态 |

公开 CI 仅使用只读仓库权限。云端发布同时核对原仓库、main、工作流路径、所有者账号和 ID、触发人及重新运行人。仅仓库所有者本人可触发使用凭据，应用还会二次核验最新提交。其他贡献者的推送、拉取请求及重新运行不能使用生产环境。发布步骤不会执行下载的游戏脚本。工作流使用固定提交的 Actions、带校验值的构建依赖和固定摘要的官方 TapTap 工具。

| 输出 | 本地位置 | 核验方式 |
| --- | --- | --- |
| Web | `dist/index.html` | 离线网页版，按 web 摘要独立验收 |
| TapTap | `build/taptap/` | 文件摘要逐一匹配，快照与发布目标一致。仅本地的 `play/` 包含作品绑定 |
| 桌面渲染版本 | `build/desktop/index.html` | desktop 摘要必须与两款桌面应用一致，在打包与 Steam 演练时校验 |
| Mac 版（Apple 芯片） | `build/mac/SpaceU-macOS-arm64.zip` | 解压后验证仅含 arm64 架构、代码签名、图标和桌面载荷。实机启动和测速见 [Mac 验收](../tools/mac/README.md) |
| Windows 共享应用 | `build/steam-app/` | 用于跨平台比对，未含完整运行时 |
| Steam Windows x64 | `build/steam/content/SpaceU.exe` | 保留全部 content 文件。在 Windows 验证窗口初始化、程序入口及渲染器隔离 |
| 校验与演练 | `build/manifest.json`、`build/steam-preview.json` | 记录提交、版本、SHA-256、测试结果及离线演练状态 |

Actions 的 Artifacts 提供上述平台产物。用版本和提交编号区分归档。Windows 包只保留 7 天，下载后保留完整目录。仓库默认不提交 Windows 运行时。运行 `npm run build` 不能产生通过测试的发布凭据。

## 桌面渲染与线上版本隔离

桌面入口在 `tools/desktop/game.js`，导入宿主能力后启动共享游戏。渲染源码里的 `/*@desktop*/` 到 `/*@end*/` 只能包含可移除的扩展，不可嵌套。Web 和 TapTap 在临时目录中先剔除这些片段，再交给压缩器，避免桌面修改改变线上的缩名结果。保留 `src/` 中的原始测试源，不手工修改产物。

只有桌面变化时，核对 `git diff --exit-code origin/main -- dist/index.html tools/deploy/target.json` 和 `npm run verify:live`。若出现差异，先复核实际变更。GitHub 的 macOS 构建使用临时签名，未使用 Developer ID 或提交公证。Steam 维持 Windows 离线演练，Mac 包不会上传到 Windows Depot。

## TapTap 首次配置与续期

原作品为 [SpaceU](https://play.taptap.com/g/82dj5w-spaceu)。云端使用 GitHub 的 `taptap-production` 环境，分支策略仅允许 main。唯一密钥是环境级 `TAPTAP_PLAY_TOKEN`。只申请读取和发布游戏。不要上传个人登录文件或个人通用令牌。

在原作者电脑安装 GitHub CLI，登录仓库所有者，并保留官方 CLI 和本地作品绑定。通过 `npm run setup:delivery` 核实生产环境并完成一次设备授权。续期使用 `npm run setup:delivery -- --rotate`。此命令只配置环境，不推代码、不发布、不触发工作流。已上线的相同快照直接核对公开入口，无需下载 CLI。发布新内容前，工具摘要必须位于 `tools/deploy/plan.mjs` 的审核清单中。官方更新后先核对版本差异和校验结果，再更新清单。

工具会核对实际签发的设备名称、账号、权限及到期时间。若平台额外签发评论读取、回复、写入权限，默认拒绝保存。只有作者明确接受这三项附加权限后，才可在上述命令末尾增加 `--allow-bundled-comments`（首次配置为 `npm run setup:delivery -- --allow-bundled-comments`）。环境变量 `TAPTAP_ALLOW_BUNDLED_COMMENTS` 标明这项选择。即使开启，发布任务也不会调用评论接口。出现其他权限组合仍然停止。若不接受附加权限，可继续本机发布。

- `npm run verify:live` 读取社区和推荐两个公开入口。已批准的相同快照无需凭据即可复核。配置专用密钥后，云端还会以只读方式核对设备和原作品，并在回执标记 `publisherVerified`。云端发布新内容必须先配置专用密钥。
- 若需从原作者电脑直接发布，完成代码审查后使用 `npm run release:local`。它先运行本地验收、Windows 打包和 Steam 演练，再调用已登录的本地 TapTap 官方工具。仅需要单独发布已测试的 TapTap 包时，依次执行 `npm run prepare:taptap` 和 `npm run publish:taptap`。不要与云端任务同时上传。
- 生成下一版时优先使用已拉取的 `origin/main` 目标，无远端记录时才参考本地 `release/receipt.json`。云端以 `tools/deploy/target.json` 的上一快照为更新条件。遇到线上漂移、其他版本在审、平台优化或合并冲突会停止。先以官方状态核对实际社区快照和审核意见，再重新验收。不要强制覆盖、撤回推荐或伪造基线。
- 工作流回执只记录公开作品、快照、时间、提交及审核状态。进入队列不代表已通过。审核完成后再次运行公开入口检查。回滚应在新版本中恢复已验证内容，按正常流程发布。

## Steam

当前默认只执行打包和离线演练。不会登录 Steam，也不会把占位 ID 发送给平台。开通 Steamworks 后按 [Steam 部署说明](../tools/steam/README.md) 在受信任的构建机上使用真实应用与 Depot 配置。不要在公开仓库注册带有个人登录态的自托管运行器。
