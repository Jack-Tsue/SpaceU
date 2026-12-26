# SpaceU · SpaceX 能做到。Can U?

打开 [dist/index.html](./dist/index.html) 即可游玩，不需要联网或安装开发工具。请使用支持 WebGL 2 和 DecompressionStream 的新版浏览器并开启硬件加速。手机建议用浏览器访问静态站点，横屏双手操作。系统的文件预览可能不执行脚本。也可以把该单文件作为静态网站首页。音效随游戏内置，可离线播放。

[![SpaceU 游戏预览，助推器、星舰猛禽发动机、星链部署和手机操控画面](./docs/SpaceU-Preview.jpg)](./docs/SpaceU-Preview.jpg)

## 桌面版

[Mac 构建和验收](tools/mac/README.md) · [Windows 和 SteamPipe](tools/steam/README.md) · [自动构建记录](https://github.com/Jack-Tsue/SpaceU/actions/workflows/ci.yml) · [发布说明](docs/RELEASE.md)

Mac 版仅支持搭载 Apple 芯片且运行 macOS 14 或更高版本的 Mac。在“画质”菜单选择自动、画质优先或性能优先，按 Control + Command + F 切换全屏。Windows x64 在“显示”菜单调节，快捷键为 Ctrl + 1 / 2 / 3，F11 切换全屏。Mac 和 Windows 都会保存画质偏好。

[第 16 飞逐关对照](docs/FLIGHT16.md) 收录了八关的实拍参考、机位和数据来源。按 C 切换视角，近看热分离、卫星部署、再入和塔架捕获。地面与轨道按任务时刻计算太阳方向，地影中的卫星由舱门两侧照亮。高空的金属蒙皮反射地球弧面，近地喷流跟随每一台工作中的发动机。轨迹、云层和气流经过简化。

支持浮点渲染的设备会在内部使用线性 HDR 合成高光、遮蔽和泛光，输出到普通屏幕。仪表独立绘制。画质会根据 GPU、帧耗时和温度调整，低电量时自动模式偏向节能。各平台存档分别保存在本机。

### 桌面版实景参考

- 以 [SpaceX 第 16 飞任务](https://www.spacex.com/launches/starship-flight-16/) 和 [Next Spaceflight 起飞记录](https://nextspaceflight.com/launches/details/8435/) 为时间基准。按发射场约北纬 26°、西经 97.16°，用 [NOAA 太阳位置近似算法](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) 估算 2026 年 12 月 21 日 21:13:57 UTC 的太阳高度约 26°、方位约 223°。次日星舰接塔时的高度约 37°、方位约 203°。不含大气折射。
- 对照 [SpaceX 升空照片](https://cdn.mos.cms.futurecdn.net/KsDnUAWxD79MoXCngpyjqc.jpg) 和 [助推器回收照片](https://cdn.mos.cms.futurecdn.net/a7FEyBPSVNfTpLccEo2MMo.jpg) 调校尾焰、空气透视和潟湖色彩。照片只作参考，未打入安装包。
- 桌面端 `geo/december.jpg` 使用 [NASA Earth Observatory，Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) 的 [2004 年 12 月地形与海底地形合成图](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg)，5400 × 2700 像素。轨道段用示意星下点和压缩时间，无法由这张底图还原飞行当日云图与精确航迹。

- 博卡奇卡地区、墨西哥湾和夜间地球使用 [Sentinel-2、NASA GIBS / Terra MODIS 和 NASA Black Marble 影像](docs/FLIGHT16.md#地理数据和署名)。Contains modified Copernicus Sentinel data (2026).

## 从同一份游戏代码生成四个平台版本

运行 `npm ci --ignore-scripts --no-audit --no-fund` 后，使用 `npm run check:all` 构建 Web、TapTap 和 Windows x64，执行 SteamPipe 离线演练。在装有 Xcode 的 Mac 上，该命令还会构建 macOS arm64 应用。只构建 Mac 版可用 `npm run build:mac`，随后执行 `npm run test:mac` 在本机验证。GitHub Actions 分别使用 Linux、Windows 和 macOS 运行器，不需要在同一台设备安装全部开发工具。

## 共享版本与通关进阶

首次进入即可选择难度，也可按 1、2、3 选择。TapTap 试玩时由系统演示，接手后在起飞教学中点选一档即可开飞，选择期间不计时。续飞会保留原来的难度和飞行状态。点右上角的难度或打开暂停页都能换档。选择其他档会退出当前飞行，三档已获得的成绩和证书分别保留。

| 难度 | 操作 | 毕业证 |
| --- | --- | --- |
| 1　有手就行 | 左右修正，飞控辅助减速 | 银质 · 启航飞行员，发射场照片和飞行票根 |
| 2　看我操作 | 自动点火，手动控制推力 | 金质 · 领航飞行员，飞翼和月桂 |
| 3　我就是飞控 | 手动点火，控制姿态和推力 | 黑金 · 飞行指挥官，双级火箭和星级仪表 |

通过八关后可先领证，也可直接挑战更高难度。下一档已有进度时会从未通过的关卡继续。专家档会引导补齐缺星关卡。各档集齐 24 星即可获得满星特别版。Web 版支持保存 PNG，TapTap 版可隐藏界面后截屏，轻点画面恢复操作。

[竖屏开局](./release/previews/SpaceU-Tutorial.png) · [横屏开局](./release/previews/SpaceU-Tutorial-Landscape.png) · [通关进阶](./release/previews/SpaceU-Graduation.png) · [中文毕业证预览](./release/previews/SpaceU-Diplomas-zh.png) · [English diplomas](./release/previews/SpaceU-Diplomas-en.png) · [多平台构建与发布](./docs/RELEASE.md)

## 第 16 飞与近景观察

首页的「热分离」直接进入双机位慢放，两个画面来自同一场景的外部跟拍和舰载相机。手机竖屏上下排列。按 C 或点机位按钮切换。首页「星链部署」可查看整个 24 颗卫星的部署过程，按空格暂停或继续，C 切换跟拍、舱口或队列远景。两处都不需要先解锁关卡，不影响成绩。进入「自由视角」可拖动和缩放模型，检查隔热瓦、单颗星链 V3 的正反面，或点 3 查看三片栅格舵并演示偏转。

画面铺满屏幕，仪表两侧从当前画面取样做局部模糊，中间保留视野。玻璃仪表上的 T+ 按 [SpaceX 第 16 飞任务时间表](https://www.spacex.com/launches/starship-flight-16) 在关卡关键节点间插值。时间跨度与游戏物理步长相互独立。起飞、热分离、助推器捕获、星链部署、再入、翻身和捕获由八个操作片段串联。部分飞行、在轨检查和离轨过程用时间跳转衔接。关卡里的燃料、速度和高度来自简化模型，并非实飞数据。

- [Super Heavy V3](https://www.spacex.com/updates/starship-2025) 使用三片外伸的栅格舵。游戏中舵面绕轴偏转，捕获支点与舵面分离。特写机位隐藏星舰和塔架以免遮挡。进入「自由视角」选「4 引擎」，点击「看星舰 · 6 台」或按 C 可在两级发动机之间切换。「5 仰望」查看助推器边条与发射台，「隔热瓦」可见捕获支点。
- 两侧小型楔形凸台是星舰捕获支点的外罩。第五关部署时保持可见。公开实拍、尺寸估计、飞行时序与游戏取舍见 [QA.md](QA.md)。
- 星舰的迎风面由 15,321 块带独立顶点的曲面瓦片拼成，襟翼另有隔热纹理。数量表示本游戏的模型规模。瓦缝、陶瓷反射、钢环、焊接痕迹、摇臂与轴承由程序生成，管线结合两份 Blender 文件制作。
- 第五关的 [侧舱逐颗部署方式](https://arstechnica.com/space/2026/07/rocket-developers-used-to-chase-satellite-trends-is-the-inverse-now-true/) 采用折叠运输构型。单颗模型含薄型星体、天线面、框架、折叠太阳翼和推进器细节。公开影像无法确定的尺寸、舱内机构和释放速度采用近似值。游戏将 T+00:34:47 至 T+01:15:10 压缩为 12.6 秒，前两颗慢速展示，随后加快。清舱后计数，最终合门。未模拟之后的太阳翼展开与升轨。

## 八次接管

| 关 | 任务 | 上手提示 |
| --- | --- | --- |
| 01 | 你还真上啊 · 升空 | 用短促反向修正抵消侧风。最高难度要先点火。 |
| 02 | 趁热分手 · 热分离 | 向右跟随目标俯仰角，注意动压，在窗口内按动作键。 |
| 03 | 前方请掉头 · 翻转返场 | 转到 180° 前松手。按动作键反推，等偏差接近零再按一次关机。 |
| 04 | 筷子别抖 · 助推器捕获 | 提前抵消横移。中高难度需要手动调节推力。 |
| 05 | 您的快递已送达 · 入轨部署 | 接近 7,800 m/s 时关机，转回 77° 附近开舱，观察 24 颗 Starlink V3 逐颗离舱。 |
| 06 | 问题不大 · 大气层再入 | 保持热盾迎风。中高难度还要修正滚转。 |
| 07 | 躺平也是技术活 · 腹降 | 调整襟翼控制预计落点，守住翻身区。 |
| 08 | 是时候翻身了 · 星舰回收 | 最高难度先点火，其余难度已点火。向左翻身，接近直立时松手，再向右靠塔、减速。 |

剧情采用八段可操作窗口，长时间滑行和两级的并行飞行已压缩。第 4 关结束后改为操控已分离的星舰。采用独立的游戏初始状态，部分后续关卡依据前一关最佳表现略微增加余量。全部为娱乐玩法，轨道、时间、载荷、燃料和姿控均作了简化。

## 操作

- 首页或暂停页点扬声器，或按 M，开关音效。浏览器在首次点击或按键后启用声音。静音偏好保存在当前浏览器，切至后台会停止发声。手机的静音模式和媒体音量也会影响播放。
- 轰鸣、喷流、风噪与热盾气流声随飞行状态变化。留意操作窗口的提示音和危险报警。第五关可听到舱门开合与 24 颗卫星逐一离舱，夹臂合拢和最终承重各有一次反馈。声音通过 Web Audio 实时合成，采用游戏化的机载听感。

- A / D 或左右键控制方向，W / S 控制前后，↑ / ↓ 控制推力或阻力。按空格点火、分离、关机或部署。连续两个动作之间需要松开空格。按键按本关和难度显示。
- 在左侧摇杆区按下即定位中心，小幅拖动微调。右手上下滑动油门，松手回中，点按两端可快速加减。分离、点火等动作键按关卡出现，进入窗口后高亮。摇杆、油门与动作键支持同时操作。转屏或切到后台会暂停飞行。设备支持振动时，暂停页可关闭反馈。
- C 换机位，Esc 暂停或返回，R 重飞。主页按 H 看指南，按 V 进入自由视角，拖动旋转、滚轮或双指缩放，1–9 切换预设，P 导出照片。支持浏览器全屏时可按 F。
- 飞行计划可选难度、重打已解锁关卡或观看演示。通常回放最后 6 秒，按半速播放。第 5 关成功回放包含整段部署，部署过程中可切换 1× 与 3×。失败后可以回退最多 4 秒练习。演示、回放和练习均不记分。
- 首次进入按浏览器偏好语言选择中英文，其余默认英语。可点首页右上角切换。署名、设置、成绩与结算缩略图仅保存在本浏览器，文件路径、站点或浏览器改变后可能无法读取原记录。浏览器阻止存储时仅在本次页面内保留成绩。
- 通关得一星，另两个技术目标各奖一星。按单次飞行的星数优先、分数其次保留最高纪录。有手就行、看我操作、我就是飞控三档分别记录。成就共 16 项。
- 通关任意关可领取关卡认证，完成某一难度的全部八关即可获得该难度毕业证。首页的“我的证书”可重领。证书支持自定义署名、单独切换语言和导出 1440 × 1800 PNG。支持原生文件分享时打开分享面板，否则下载图片。编号为本地游戏标识，没有联网核验功能。

## Quick start

Select Hot Staging on the title screen for two synchronized feeds. Select Starlink Deploy to watch all 24 flat-packed satellites exit in sequence. Space pauses the deployment. C changes the camera. Explore offers twelve viewpoints, including individual heat tiles, the stowed satellite, and movable grid fins. In view 4 use C or the engine switch to compare the 33 booster engines with the six ship engines.

Open dist/index.html in a recent WebGL 2 browser with hardware acceleration. Select EN at the top right. Choose a difficulty by tapping a flight patch or pressing 1, 2 or 3. Open the flight plan and watch a demo or take control. Go from liftoff through staging, boostback and booster catch. Switch to the ship for deployment, reentry, the belly flop and the final flip and catch. Clear all eight to claim your silver, gold or black gold diploma. Take on the next difficulty from the results or diploma screen. At Expert, fly the missions with missing stars to earn all 24.

Use A/D to steer, W/S for fore/aft or bank, ↑/↓ for throttle or drag, and Space for the current action. Release between presses. Touch down in the left pad to set its origin. Slide the right throttle or tap its ends. Press the highlighted action button on cue. On the hardest setting, ignite before attempting the last flip. C changes the camera, Esc pauses or goes back, R restarts. Toggle sound with M or the speaker on the home and pause screens. Web Audio starts on the first interaction and follows the engines, airspeed and stage events. Explore the launch site with V, keys 1–9 and P for a snapshot.

Earn one star to advance and two more for optional targets. Each difficulty has its own saves, scores and diploma. Rewind, demos and replays are unranked. Your scores and name are local to this browser. Certificates are in-game keepsakes. Long transfers and flight dynamics are simplified. No network or audio is required.


## 实景数据与精度

- Mac 和 Windows 版在博卡奇卡沿岸增加实测地势、灌木、港区建筑和高架桥。第 1 关起飞和第 7 关腹降时可按 C 换机位观察。详见[地表数据、署名和离线重建方法](docs/FLIGHT16.md#桌面版海岸地表)。
- 近景采用 [NOAA / NODD 2026 年 1 月博卡奇卡航片](https://commons.wikimedia.org/wiki/File:2026_Pre_Event-GC2601a_OB_N_RGB-raw-186534_0118261858396_092_RGB1.jpg)，公共领域。原图 14,204 × 10,652，经方向校正、区域裁取和重采样。全幅纹理 3,072 × 4,096，发射场局部 3,840 × 2,158，约覆盖 783 × 440 米。参考了[场区裁幅](https://commons.wikimedia.org/wiki/File:SpaceX_Starbase_Launch_Site_Early_2026.jpg)。
- 外围卫星图使用 [SpaceX’s Starbase – 2023-09-13](https://commons.wikimedia.org/wiki/File:SpaceX%27s_Starbase_-_2023-09-13_(53343662904).jpg)，© SpaceFrom.Space，[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)。本作使用缩小版，经过旋转、近似配准、裁切、着色并与其他影像混合。实机截图也使用了这些数据。分发时请保留上述署名和许可链接。
- 更远处采用 [NASA/JSC，ISS067-E-373247](https://science.nasa.gov/earth/earth-observatory/rio-grande-meet-the-gulf-of-mexico-150863/) 的空间站摄影缩小版，做颜色和轮廓过渡。天空、云层、近海波浪、烟尘和光照由游戏实时绘制。
- [USGS 3DEP 高程图幅](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/1m/Projects/TX_LowerRioGrande_D22/TIFF/USGS_1M_14_x68y288_TX_LowerRioGrande_D22.tif) 来自 TX Lower Rio Grande D22。裸地高程，UTM 14N，原始 10,012 × 10,012，采样间隔 1 米。以图幅第 4347 列、第 3363 行（从 0 计数）附近为参考，近区 2,049 × 2,049 保留原始采样间距，外围按 5 米间隔抽样。高程按 5 厘米步长压缩存储，该步长只描述编码精度。实时三角网按距离和设备降采样，触屏设备使用较低密度。
- 航片按发射场、道路、海岸等地物近似配准。受拍摄角度、成像时间、潮位与施工变化影响，无法逐点一致。发射场内采用局部平整面，海中缺测处补水下坡面，水位为演示值，未做海底测绘。双塔、机械臂、储罐、导流槽、车辆、管廊和远处厂房是参照影像搭建的近似模型。飞行参数、判定和演示针对游戏设计，未使用真实飞控与遥测。

## Blender 地形模型

解压后打开 geo/BocaChica.blend。使用 Blender 5.3.1 制作，内嵌近场两张 NOAA 纹理。切到材质预览或渲染模式查看。模型按米计量，X 向东、Y 向北、Z 向上，地形不夸张，约 3 米网格，326,960 个地形顶点。双塔为定位和比例示意。游戏在 Three.js 中另建完整互动塔架和箭体。另外提供 geo/Starbase.blend。打开后按 F12 可渲染星舰特写。它复用了游戏中的两级箭体、塔架、发射座、地面设施、蒙皮和隔热瓦，以及地形文件中的 NOAA 航片和 USGS 地形。使用 Cycles 独立布光，静态几何已合批。隐藏集合 A 可以单看助推器，集合 B 为三片栅格舵的 Super Heavy V3。第 6 台相机适合在隐藏 A 后检查舵面。G 集合中另有多台取景相机。相机 09 对准隔热瓦。集合 C 默认关闭，勾选后可用相机 10、11 检查单颗卫星的折叠太阳翼与天线面。相机 12 对准助推器下段。隐藏集合 B 后，相机 13 可查看星舰六台发动机。静态展示中侧舱门关闭，三片栅格舵可各自绕局部 X 轴旋转。

动态海浪、植被、水面反射和云影属于 Three.js 实时场景。高空地球、云层、太阳散射与再入等离子体使用程序化效果。shots 中的 8 张 JPEG 是实时场景离屏渲染后缩小的关卡简报图。飞行时采用实时三维渲染。

## 开发与复现

推荐 Node.js 24。运行 `npm ci --ignore-scripts` 和 `npm run ci`。只构建网页可运行 `npm run build:web`。压缩高程与裁切后的照片都已随包提供，构建无需再次访问地理数据源。产物 dist/index.html 可直接打开，亦可放入静态站点。Three.js 0.180.0 的 MIT 许可已包含在游戏内。

- src/flight.js 与 src/missions.js 以 120 Hz 更新飞行状态、目标和判定。src/game.js 管理输入和页面切换，src/ui.js 绘制两种布局，src/career.js 负责进度，src/diploma.js 负责证书。
- src/viewport.js、src/controls.js、src/mobileDeck.js 处理安全区域、触控输入与手机菜单。src/glass.js、src/instruments.js 处理玻璃和仪表。src/engineState.js 与 src/fx.js 控制分阶段喷焰。
- src/broadcast.js 和 src/clock.js 负责热分离双画面与任务时钟，src/tiles.js 和 src/boosterDetail.js 生成陶瓷瓦面与助推器前段。src/starlink.js 负责舱门、卫星及部署，flight16-test.mjs 验证逐颗出舱和任务时钟。
- src/audio.js 将关卡、操控和界面事件映射到声音，src/foley.js 生成并混合音效。audio-test.mjs 检查三档八关和中断恢复。
- src/orbit.js 负责高空关卡、热分离、星地视差、卫星、再入等离子体及高空相机。
- src/survey.js 解码 src/surveyData.js，并按地理位置插值高程、判断缺测、平整施工区。src/coast.js 生成三角面、投射影像、绘制水面与植被。
- src/site.js、tower.js、mount.js、rocket.js、starship.js 生成地面设备、塔架、活动机械臂、发射座、助推器及星舰。src/world.js、atmos.js、fx.js 管理相机、天空、光照、反射、尾焰和烟尘。
- check.mjs 检查塔架与箭体几何、原有接塔物理、海岸和高程。missions-test.mjs 用两种操作策略测试八关三档的星级、异常输入与双语。integration.mjs 在 Node 中向游戏发送按钮、键盘、触屏和时间事件，使用实际场景逻辑。DOM、GPU 与图片解码用替身。运行 node integration.mjs en 2 390 844 touch 可单独测英语竖屏困难档。最终测试见 QA.md。

可选的原始数据重建步骤仅用于更换或检验地形。用 GDAL 将上述单波段 GeoTIFF 导出为小端 Float32 行优先文件，再运行下列命令。FFmpeg 负责原始 NOAA 航片的方向、范围和尺度转换。Blender 脚本以 /tmp 为中间目录。

```sh
gdal_translate -of ENVI -ot Float32 USGS_1M_14_x68y288_TX_LowerRioGrande_D22.tif /tmp/boca_dem.f32
node geo/prepare.mjs /tmp/boca_dem.f32
sh geo/imagery.sh 2026_Pre_Event-GC2601a_OB_N_RGB-raw-186534_0118261858396_092_RGB1.jpg
blender -b --factory-startup -P geo/check_blender.py
```

输出的地形文件在 /tmp/BocaChica.blend。若只想重建含有两级箭体的场景，可以跳过上述地理数据步骤。先运行 `node geo/stack.mjs`，再运行 `blender -b geo/BocaChica.blend -P geo/stack.py`。新版场景输出到 /tmp/shipshow/Starbase.blend。重新生成网页请再执行 npm run build。


## 模型来源与重新导入

- 助推器取材于 Ijsz23 的 [SpaceX Starship Superheavy V3](https://sketchfab.com/3d-models/spacex-starship-superheavy-v3-12c91924d743465aac22f29ad8ba2e45)。
- 星舰取材于 Clarence365 的 [SpaceX Starship Block 3](https://sketchfab.com/3d-models/spacex-starship-block-3-6f6c6f88a3eb4b4d822fdca66733fbb2)。

两款模型均采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。为适配实时渲染，SpaceU 选取部分网格、减面、重新着色并调整了安装位置。仓库包含处理后的网格和导出脚本，未附两份原始模型文件。第 16 飞实拍和模型差异记录见 [QA.md](QA.md)。

星链模型由 src/starlink.js 生成，参考用户提供的两张 [MechLab3D 展示图](https://www.fab.com/listings/7c5fe8b0-13fd-491f-9b6f-30909d74c3cd) 和 [Starlink 技术说明](https://starlink.com/us/updates/starlink-version-3-satellites)。没有包含 Fab 商品文件。部署全程保持折叠构型。

运行游戏、编译或编辑包含在本包内的 geo/Starbase.blend 都无需两份原始文件。要重新抽取部件，可使用 Blender 5.3.1，在项目根目录按下列示例运行。随后执行 npm test 和 npm run build。若更新 Blender 展示场景，再执行上节中的 stack 脚本。两个版本的源模型使用各自独立的坐标转换和安装基准。

```sh
blender -b -Y "../spacex-starship-superheavy-v3/source/Superheavy-V3.blend" --python-exit-code 1 -P geo/import_superheavy.py -- "$PWD/src/superheavyData.js"
blender -b -Y "../spacex-starship-block-3/source/Starship Block 3 V4.blend" --python-exit-code 1 -P geo/import_block3.py -- "$PWD/src/block3data.js"
```

src/block3.js 解包紧凑的坐标、法线和顶点颜色。游戏近景和飞行使用不同精度的网格，保持安装位置不变。Blender 中 39 台发动机可独立选择和调整位置，同型发动机共享网格。若只打算修改其中一台的形状，请先将该对象的网格独立化。
