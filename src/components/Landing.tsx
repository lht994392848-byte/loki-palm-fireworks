type LandingProps = {
  supportMessage?: string
  onStart: () => void
}

export function Landing({ supportMessage, onStart }: LandingProps) {
  return (
    <main className="page landing">
      <div className="veil" />
      <section className="hero">
        <p className="eyebrow">Palm Fireworks</p>
        <h1>掌心烟花</h1>
        <p className="tagline">恶作剧之火</p>
        <p className="lead">
          平放手掌，五指自然张开。金色火花会从掌心正中升起，在空中绽放，并连续升起几朵。点击开始后再申请摄像头，画面只在你的设备上处理，不会上传。
        </p>
        {supportMessage ? (
          <p className="error">{supportMessage}</p>
        ) : (
          <button type="button" className="cta" onClick={onStart}>
            开始体验
          </button>
        )}
        <ul className="hints">
          <li>光线充足时伸出一只手平放，五指张开，掌心向上或朝向镜头，尽量放在画面中下部。</li>
          <li>握拳、手侧过去或移出画面后，不再升起新的烟花；已升空的会飞完并绽放。</li>
          <li>建议使用最新版 Chrome、Edge、Safari，并在 HTTPS 或本机地址打开。</li>
        </ul>
      </section>
    </main>
  )
}
