export type SupportResult = { ok: true } | { ok: false; message: string }

export function checkBrowserSupport(): SupportResult {
  if (typeof window === 'undefined') {
    return { ok: false, message: '当前环境无法运行这项体验。' }
  }

  const insecure =
    !window.isSecureContext &&
    location.hostname !== 'localhost' &&
    location.hostname !== '127.0.0.1'
  if (insecure) {
    return {
      ok: false,
      message: '摄像头需要在 HTTPS 或本机地址下才能使用。请改用安全链接后重试。',
    }
  }

  if (typeof WebAssembly === 'undefined') {
    return {
      ok: false,
      message: '当前浏览器不支持 WebAssembly，无法运行手部识别。请改用最新版 Chrome、Safari 或 Edge。',
    }
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      message: '当前浏览器不支持摄像头调用。请改用最新版 Chrome、Safari、Edge 或 Firefox，并在 HTTPS 页面中打开。',
    }
  }

  const canvas = document.createElement('canvas')
  const gl =
    canvas.getContext('webgl2') ||
    canvas.getContext('webgl') ||
    canvas.getContext('experimental-webgl')
  if (!gl) {
    return {
      ok: false,
      message: '当前浏览器或设备不支持 WebGL，无法绘制粒子烟花。请尝试更新浏览器，或关闭系统中限制硬件加速的选项。',
    }
  }

  return { ok: true }
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL
  const prefix = base.endsWith('/') ? base : `${base}/`
  return `${prefix}${path.replace(/^\//, '')}`
}
