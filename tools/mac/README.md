# SpaceU for Mac

仅支持搭载 Apple 芯片的 Mac，系统需为 macOS 14 或更高版本。安装 Xcode 并选择 macOS SDK 后，在仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build:mac
npm run test:mac
```

在 Finder 打开 `build/mac/SpaceU.app` 即可游玩。另一份交付物 `build/mac/SpaceU-macOS-arm64.zip` 包含同一应用。发布前从 ZIP 解压检查签名与架构。构建采用本机临时签名，尚未使用 Developer ID 签名或公证。对外分发前请完成正式签名和公证。

## 显示与存档

Swift 和 AppKit 管理窗口、菜单、画质偏好、图片保存框与电源状态。应用通过 Metal 查询 GPU 系列和工作集预算，结合所在屏幕、低电量模式和热状态选择配置。WebKit 用 WebGL 2 绘制桌面场景，所有模型和贴图均在包内，无需联网。应用使用独立的持久化数据存储，原生保存框只接受游戏生成的有效 PNG 和 JPEG 图片。

应用在安装包中声明支持 [macOS 游戏模式](https://developer.apple.com/documentation/bundleresources/information-property-list/lssupportsgamemode)。实际启用状态由系统和用户设置决定。游戏不会修改低电量模式或系统刷新率。

按 Control + Command + F 切换全屏。演示和回放时按 `H` 隐藏或显示仪表，按 `C` 切换机位。通过“画质”菜单切换以下选项。

| 选项 | 行为 |
| --- | --- |
| 自动 | 按 GPU 能力和电源状态选择档位。低电量时主动节能 |
| 画质优先 | 对 Retina 三维场景按像素预算选择原生、1.0625 倍或 1.125 倍超采样，在线性颜色空间合成到原生像素画布。提高体积云采样、反射、近地细节和阴影精度。低电量时也可手动开启 |
| 性能优先 | 降低场景、阴影及云层预算，保留清晰仪表和同样的模拟步长 |

在飞行、演示和回放中，画质优先的目标为 60 FPS 时，由窗口所在屏幕的 [CADisplayLink](https://developer.apple.com/documentation/appkit/nsview/displaylink(target:selector:)) 通知游戏绘制下一帧。每次只等待一次回复，游戏以收到信号时的单调时钟推进。失焦、超时、低电量或热保护时自动回到 WebKit 调度。关闭窗口后释放刷新回调。在 ProMotion 屏幕上优先按较高频率接收显示回调，游戏只在下一帧到期时发起绘制。原生回调结束前调用 WebGL `flush()` 提交指令。

当画质优先的目标为 60 FPS 时，调节器按 30 帧的总用时判断是否有余量恢复画质。对于 3456 × 2168 的内置屏幕，满档三维场景为 3672 × 2303。轻微持续超时会先回到屏幕原生像素。若进一步变慢，仍能按负载继续降低分辨率。

高温或软件渲染会限制档位。帧时间连续超预算时分步下调 3D 分辨率，稳定后再逐步恢复。屏幕标称刷新率与实际绘制帧率应分别记录。GPU、场景、系统节能设置及显示缩放都会影响性能。测速时请保持游戏窗口可见。若系统暂停后台绘制，测速器将丢弃被打断的样本，重新采集连续五秒的画面。

## 验收

- `npm run test:mac` 在临时目录解压验收，确认仅包含 arm64 架构，校验签名与内容，并启动应用验证实际 WebGL 画面、画质切换、图片校验和存档隔离。
- `npm run benchmark:mac -- --quality` 或 `npm run benchmark:mac -- --performance` 运行首关演示并采样约五秒。可追加 `--capture /tmp/spaceu-flight.png` 输出画面。验收使用临时存档，不需要切换用户原先保存的画质。
- `npm run benchmark:mac -- --quality --campaign` 依次运行八关的完整演示。追加 `--alternate` 可以测试按一次 C 后的第二机位，追加 `--third` 测试按两次 C 后的第三机位。两个选项不能同时使用。加入 `--fullscreen` 可让验收窗口进入全屏，测试期间若退出全屏会报错。八关测试在独立临时存储里预置演示用进度，结束时输出 JSON。遮挡导致 WebKit 停绘时，该关从头重测，`restarts` 记录次数。超时、画质或电源模式变化、关卡未完成、机位异常、WebGL 错误会终止验收。
- 画质优先在低电量模式关闭、刷新率足够时以 60 帧为目标。对比测试请同时记录供电来源、`host.lowPower`、温度和每关的 `sizes` 与 `canvasSizes`。前者记录三维场景，后者记录合成画布，每行依次是帧序号、宽度和高度。第七关在显示任务简报时预先绘制高空俯视场景，避免开始飞行时首次切换海岸阴影。游戏加载阶段的资源准备耗时另列在 `prepareMs`，每关的 `firstFrame` 从按下演示计到第一帧绘制回调。
- `fps` 使用每关演示内相邻绘制回调的实际时间差。`displayTicks` 记录使用 macOS 显示回调的帧数。其余帧使用浏览器动画回调。`p95`、`p99`、`longest` 和 `intervals` 均为毫秒，`slowest60` 是任意连续 60 个间隔中最低的平均帧率。`drawFPS` 和 `drawIntervals` 另用提交绘制命令后的网页时钟计算，供交叉检查。`dispatch` 仅对浏览器调度的帧统计动画时间戳至进入回调的时间差，`submit` 统计进入回调到游戏提交场景和仪表的时间差，均为毫秒，受网页时钟精度影响。两者均不测量 GPU 完成时间或显示器逐帧扫描输出。平均接近 60 仍可能有个别长帧。
- `npm run check:all` 和 CI 校验构建清单及压缩包。无图形桌面的构建机只做静态验收。实机帧率、输入和多屏表现应在目标设备验证。
