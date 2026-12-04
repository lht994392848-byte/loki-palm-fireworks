# 掌心烟花（恶作剧之火）

平放一只手，五指自然张开。金色火花会从掌心正中升起，到半空再绽放成五彩粒子火花，并连续升起几朵。这是一个可在手机和电脑浏览器里打开的网页原型：点击「开始体验」后才申请摄像头，识别与渲染都在本地完成，画面不会上传。

视觉主线是 **MediaPipe Hand Landmarker + Three.js + UnrealBloom**。每一发都是独立的上升炮弹：掌心绿色光环 → 珠串状金色拖尾向上升 → 在手掌上方较高处球状绽放。没有使用漫威官方模型、贴图、角色立绘或电影音效。

## 使用说明

1. 用最新版 Chrome、Edge 或 Safari 打开页面（需 HTTPS 或 `localhost`）。
2. 点击「开始体验」，并允许摄像头。
3. 站在光线充足的位置，伸出一只手平放，五指自然张开，掌心向上或朝向镜头，尽量放在画面中下部。
4. 识别到平掌后，掌心会出现柔和的绿色光环；烟花从光环正中升起，在空中绽放，大约每秒一发，空中可同时有几朵。
5. 握拳、把手转到侧面、或把手移出画面后，光环消失，不再发射新的一发；已经升空的会继续飞完并绽放。再次平放手掌即可继续。
6. 右上角可以「重新开始」或「关闭摄像头」。

## 手势说明

- **燃放：** 五指自然张开，手掌平放（掌心向上或朝向镜头均可）。系统会挡住明显的侧手，并用多帧确认，避免闪烁开关。
- **熄灭：** 握拳、侧手或手离开画面后停止新发射。
- **第一版范围：** 单手、手在画面中部偏下。若出现双手，会优先选择更清晰、更靠近画面中心的一只。

## 隐私

摄像头画面只在你的浏览器里处理，用于手部识别和合成烟花，不会上传到服务器。关闭页面或点击「关闭摄像头」即停止采集。

## 浏览器兼容

- 需要：`getUserMedia`、WebGL、WebAssembly，以及 HTTPS / 本机地址。
- 建议：最新版 Chrome、Edge、Safari；桌面和手机都可以。
- Firefox 一般可用，但手部模型或 WebGL 表现可能因版本而异。
- 光线不足、强逆光、手离镜头过近或过远时，识别会不稳定。
- 中低端手机会自动降低绽放粒子数量，优先保证流畅。

## 本地运行

需要较新的 Node.js（建议 20+）：

```bash
npm install
npm run dev
```

终端会给出本地地址（通常是 `http://localhost:5173`）。

```bash
npm run build
npm run preview
```

`npm run build` 会自动准备 MediaPipe 的 WASM 与手部模型文件。

## 素材来源

绽放火花使用了 [Kenney Particle Pack](https://www.kenney.nl/assets/particle-pack) 中的 `spark_05`、`spark_06`、`star_08` 贴图（竖向闪电火花与锐利四角星），经仓库内 `public/textures/kenney/` 随页面一起部署，运行时不依赖外链下载。许可为 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，作者 Kenney Vleugels（[Kenney.nl](https://kenney.nl)）。本次使用的 GitHub 副本为 [Calinou/kenney-particle-pack](https://github.com/Calinou/kenney-particle-pack)。

没有使用漫威或洛基影视资产、官方模型或电影音效。
