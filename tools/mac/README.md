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

按 Control + Command + F 切换全屏。通过“画质”菜单切换以下选项。

| 选项 | 行为 |
| --- | --- |
| 自动 | 按 GPU 能力和电源状态选择档位。低电量时主动节能 |
| 画质优先 | 在像素预算允许时对 Retina 画面按宽高各 1.125 倍超采样，并提高体积云采样、反射、近地细节和阴影精度。低电量时也可手动开启 |
| 性能优先 | 降低场景、阴影及云层预算，保留清晰仪表和同样的模拟步长 |

高温或软件渲染会限制档位。帧时间连续超预算时分步下调 3D 分辨率，稳定后再逐步恢复。屏幕标称刷新率与实际绘制帧率应分别记录。GPU、场景、系统节能设置及显示缩放都会影响性能。测速时请保持游戏窗口可见。若系统暂停后台绘制，测速器将丢弃被打断的样本，重新采集连续五秒的画面。

## 验收

- `npm run test:mac` 在临时目录解压验收，确认仅包含 arm64 架构，校验签名与内容，并启动应用验证实际 WebGL 画面、画质切换、图片校验和存档隔离。
- `npm run benchmark:mac -- --quality` 或 `npm run benchmark:mac -- --performance` 运行首关演示并采样约五秒。可追加 `--capture /tmp/spaceu-flight.png` 输出画面。验收使用临时存档，不需要切换用户原先保存的画质。
- `npm run check:all` 和 CI 校验构建清单及压缩包。无图形桌面的构建机只做静态验收。实机帧率、输入和多屏表现应在目标设备验证。
