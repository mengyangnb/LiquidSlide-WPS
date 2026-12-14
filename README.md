# LiquidSlide for WPS · Windows / macOS

在 WPS 演示里选中形状，把当前位置的背景折射进形状，保留可编辑的文字。也可以设置镜片的起点和终点，生成放映时播放的单程动画。

[Windows 测试版](https://github.com/mengyangnb/LiquidSlide-WPS/releases/download/v1.1.0-beta.1/LiquidSlide-WPS-Windows.zip) · [macOS 稳定版](https://github.com/mengyangnb/LiquidSlide-WPS/releases/download/v1.0.0/LiquidSlide-WPS-macOS.zip) · [操作指南](GUIDE.md) · [反馈问题](https://github.com/mengyangnb/LiquidSlide-WPS/issues)

An unofficial, local-first liquid glass add-in for WPS Presentation on Windows and macOS. Based on [LiquidSlide](https://github.com/ZiChen-Whisper/LiquidSlide) by ZiChen-Whisper.

[![9 秒动态演示：四种玻璃材质、论文首页放大、单程折射](docs/media/preview.webp)](https://raw.githubusercontent.com/mengyangnb/LiquidSlide-WPS/main/docs/media/LiquidSlide.mp4)

**[观看 9 秒高清演示 ↗](https://raw.githubusercontent.com/mengyangnb/LiquidSlide-WPS/main/docs/media/LiquidSlide.mp4)**　·　1280 × 720　·　30 fps　·　静音

开场展示通透、珍珠、曜黑和磨砂四种材质。放大镜从 Vaswani 等人的《Attention Is All You Need》（NIPS 2017）首页标题移到摘要。镜片效果使用插件的光学渲染代码合成。网页循环展示，幻灯片中的移动镜片默认单程。实际 GIF 的颜色和帧率会受文稿及 WPS 版本影响。

## 插件面板与效果

<table>
<tr><td width="32%" valign="top"><img src="docs/media/panel.png" alt="LiquidSlide 插件侧栏，含材质、折射和移动镜片设置"></td>
<td width="68%" valign="top"><img src="docs/media/focus.jpg" alt="放大镜聚焦 Attention Is All You Need 首页摘要"><br><strong>放大镜</strong> · 聚焦摘要中介绍 Transformer 的两行文字。<br><br>
<img src="docs/media/lens.jpg" alt="圆形晶体镜片经过 LiquidSlide 标题"><br><strong>晶体水滴</strong> · 让镜片从标题一侧移动到另一侧。</td></tr>
</table>

[查看玻璃卡片原图](docs/media/cards.jpg) · [查看侧栏完整截图](docs/media/panel.png)

## Windows 安装（测试版）

适用于支持 JS 加载项的 Windows 桌面版 WPS 演示。需要 [Python 3.8+](https://www.python.org/downloads/windows/) 和可用的 `py -3` 或 `python` 命令。建议使用 Python 3.12 或更新版本。

1. 先打开一次 WPS 演示，保存文档，再退出所有 WPS 窗口及托盘中的 WPS。
2. 完整解压 Windows ZIP 到本地目录，以普通用户双击 **Install.cmd**。无需管理员权限。安装器将插件放在当前用户的 `%APPDATA%\kingsoft\wps\jsaddons`，更新 `publish.xml` 前会备份已有配置。
3. 重新打开 PPTX，进入 **LiquidSlide → 打开动态玻璃**。如果入口没有显示，检查 **工具 → WPS 加载项 → LiquidSlideWPS**，启用后完全退出再重开。若单位策略限制本地加载项，请联系管理员。
4. 在副本中用图片覆盖背景，插入圆角矩形并应用玻璃。再用空白椭圆生成移动镜片，放映检查终点、保存并重启复查。
5. 卸载时彻底退出 WPS，双击 **Uninstall.cmd**。

Windows 自动测试覆盖安装器和路径处理，未在 Windows 版 WPS 内实测渲染、动画及重启加载。[WPS 加载项文档](https://open.wps.cn/documents/app-integration-dev/wps365/client/wpsoffice/wps-integration-mode/wps-addin-development/wps-addin-development-instructions)

## macOS 安装

需要 macOS、WPS Office 演示和 Python 3.8 或更高版本。实测环境为 Mac 中文版 WPS，Linux 暂不支持。

1. 首次使用先打开一次 WPS，保存文稿后按 **⌘Q** 完全退出。
2. 下载并解压安装包。保留目录结构，双击 **Install.command**。安装器会替换这个安装器管理的同名插件目录，修改注册文件前会备份已有配置。
3. 启动 WPS，打开一份 **.pptx**，在顶部 **LiquidSlide → 打开动态玻璃** 进入侧栏。若提示加载项有修改，确认来源和名称后再决定是否加载。

**首页没有插件入口。** 如果在 PPT 编辑窗口也找不到，到 **工具 → WPS 加载项 → LiquidSlideWPS** 查看状态。若已禁用，点 **启用 → 确定**，按 ⌘Q 完全退出后重新打开 PPT。重复安装不会自动更改 WPS 保存的禁用状态。

卸载前先退出 WPS，然后运行同目录的 **Uninstall.command**。安装器不需要管理员权限。

## 先试一次

打开一份副本，插入一张照片，再在照片上画一个圆角矩形。选中矩形，选择「晶体水滴」或「棱镜色散」，点击 **应用玻璃到选中形状**。如果移动了形状或改了背景，请重新应用。

| 功能 | 操作 |
| --- | --- |
| 静态玻璃 | 矩形、圆角矩形或椭圆，可多选。支持通透、珍珠、曜黑、磨砂 |
| 放大镜 | 把文字或照片放在镜片下方，调节放大倍率和背景压暗 |
| 渐变磨砂 | 在玻璃质感与边光中调整方向 |
| 移动镜片 | 选无文字、未旋转的形状 → 设置起点 → 移动同一形状 → 设置终点 → 生成动画 → 当页放映 |

移动镜片是预渲染 GIF，无法实时跟踪视频。默认单程，末帧保持约 120 分钟以应对 WPS 强制重播，之后可能再次播放。「流动动画」是独立的原地循环效果。暂不支持组合、翻转和自由曲线。

## 开发

直接修改 `addin/` 后重新安装，无需 npm 构建。入口为 `ribbon.xml` 和 `wps.js`，侧栏及光学渲染逻辑见 `panel.html`、`panel.js`，动画见 `playback.js` 和 `motion-gif.js`。仓库保留运行时依赖的打包文件，详见 [第三方说明](NOTICE.md)。

运行 `python3 test_install.py` 在临时目录检查安装、重复安装、卸载和其他加载项保留情况。此测试不启动 WPS。提交问题请附系统和 WPS 版本、复现步骤及脱敏截图。

[MIT](LICENSE) · 非 WPS 官方产品。请勿在公开 issue 上传含个人信息的演示文稿。
