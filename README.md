# LiquidSlide for WPS · macOS

在 WPS 演示里选中形状，把当前位置的背景折射进形状，保留可编辑的文字。也可以设置镜片的起点和终点，生成放映时播放的单程动画。

[下载安装包](https://github.com/mengyangnb/LiquidSlide-WPS/releases/latest/download/LiquidSlide-WPS-macOS.zip) · [操作指南](GUIDE.md) · [反馈问题](https://github.com/mengyangnb/LiquidSlide-WPS/issues)

An unofficial, local-first liquid glass add-in for WPS Presentation on macOS. Based on [LiquidSlide](https://github.com/ZiChen-Whisper/LiquidSlide) by ZiChen-Whisper.

## 安装

需要 macOS、WPS Office 演示和 Python 3.8 或更高版本。实测环境为 Mac 中文版 WPS，Windows 和 Linux 暂未验证。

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
