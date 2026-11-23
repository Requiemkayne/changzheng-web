/**
 * 特别鸣谢 · 礼花特效
 *
 * 点开「特别鸣谢」时，一只穿女仆装的胖鲸鱼从屏幕下方弹出来，两侧喷礼花，
 * 约 3 秒后自行淡出并清理（不常驻 DOM，不挡操作 —— 整个层 pointer-events:none）。
 *
 * 约束：
 *   · 零依赖，纯 SVG + Canvas；不引图片、不联网
 *   · 全站禁 emoji，形象一律自绘 SVG
 *   · 尊重 prefers-reduced-motion：只出现不抖动、礼花数量减半
 *   · 同一时刻只允许一个实例，重复点开直接忽略
 */
;(function (root) {
  'use strict'

  /**
   * Q 版「大肥鱼女仆」：蓝发女仆少女 + 鲸鱼尾巴 + 捧着的礼花光球。
   * 全手绘 SVG 路径 —— 不引图片、不用 emoji（守全站禁 emoji 的约定）。
   * 配色取自参考稿：深蓝长发 / 白色荷叶边 / 深蓝裙 / 暖白光球。
   */
  // 形象用原图：DeepSeek 娘（蓝色大肥鱼 / 鲸鱼娘）Q 版女仆立绘
  // 原角色 上善无形 · 女仆形象 ZipZipPipe · CC BY-NC-SA 4.0
  // 白底已抠成透明（scripts/make-thanks-figure.py），尺寸缩到 360px 宽并存 WebP
  const FISH_SRC = 'assets/thanks/deepseek-maid.webp'


  let active = false

  function reduced() {
    return typeof root.matchMedia === 'function' &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  /**
   * 播放一次「女仆鲸鱼撒礼花」。
   * @param {{duration?:number}} [opts] duration 毫秒，默认 3200
   */
  function play(opts) {
    if (active) return
    const o = opts || {}
    const DURATION = Math.max(1200, Number(o.duration) || 3200)
    const less = reduced()

    const layer = document.createElement('div')
    layer.className = 'celebrate-layer'
    layer.setAttribute('aria-hidden', 'true')

    const canvas = document.createElement('canvas')
    layer.appendChild(canvas)

    const fish = document.createElement('div')
    fish.className = 'celebrate-fish'
    fish.innerHTML = '<img src="' + FISH_SRC + '" alt="" decoding="async">'
    layer.appendChild(fish)

    document.body.appendChild(layer)
    active = true

    const ctx = canvas.getContext('2d')
    let W = 0
    let H = 0
    let dpr = Math.min(2, root.devicePixelRatio || 1)

    function resize() {
      W = layer.clientWidth
      H = layer.clientHeight
      canvas.width = Math.floor(W * dpr)
      canvas.height = Math.floor(H * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    // 站点配色：金 / 红 / 浅蓝 / 米白
    const COLORS = ['#C9A227', '#E8CE86', '#A8182C', '#D95C6A', '#4A9FD8', '#FFF4D6', '#FFD86B']
    const parts = []
    const COUNT = less ? 70 : 230

    /** 从鱼身两侧斜向上喷出（坐标跟随视口，鱼在底部上方约 300px） */
    function spawn(burst) {
      const cx = W / 2
      const cy = H - 300
      for (let i = 0; i < burst; i++) {
        const side = Math.random() < 0.5 ? -1 : 1
        // 斜向上 35°~75°，左右对称
        const spread = 0.62 + Math.random() * 0.72
        const speed = 6 + Math.random() * 9
        parts.push({
          x: cx + side * (30 + Math.random() * 34),
          y: cy + 40 + Math.random() * 46,
          vx: Math.cos(spread) * speed * side,
          vy: -Math.sin(spread) * speed,
          life: 1,
          decay: 0.006 + Math.random() * 0.009,
          size: 2.6 + Math.random() * 3.8,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          spin: (Math.random() - 0.5) * 0.34,
          rot: Math.random() * Math.PI,
          square: Math.random() < 0.45
        })
      }
    }

    let raf = 0
    let last = 0
    let spawned = 0

    function frame(t) {
      if (!last) last = t
      const dt = Math.min(48, t - last)
      last = t

      // 前 55% 时间内持续补充礼花，营造「一直撒」的感觉
      if (!less && spawned < 8 && t < DURATION * 0.55 && Math.random() < 0.14) {
        spawn(26)
        spawned++
      }

      ctx.clearRect(0, 0, W, H)
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.vy += 0.085 * (dt / 16.7)      // 重力
        p.vx *= 0.991
        p.x += p.vx * (dt / 16.7)
        p.y += p.vy * (dt / 16.7)
        p.rot += p.spin
        p.life -= p.decay * (dt / 16.7)
        if (p.life <= 0 || p.y > H + 40) { parts.splice(i, 1); continue }

        ctx.save()
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life))
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.square) {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.8)
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
      raf = root.requestAnimationFrame(frame)
    }

    // 首发两轮，随后交给 frame 里的随机补发
    spawn(less ? 30 : 90)
    root.setTimeout(() => spawn(less ? 24 : 70), 240)
    root.setTimeout(() => spawn(less ? 0 : 60), 520)
    raf = root.requestAnimationFrame(frame)

    function cleanup() {
      active = false
      if (raf) root.cancelAnimationFrame(raf)
      root.removeEventListener('resize', resize)
      if (layer.parentNode) layer.parentNode.removeChild(layer)
    }
    root.addEventListener('resize', resize)

    // 提前淡出：最后 500ms 整体透明
    root.setTimeout(() => {
      layer.style.transition = 'opacity 0.5s ease'
      layer.style.opacity = '0'
    }, Math.max(0, DURATION - 500))
    root.setTimeout(cleanup, DURATION)
  }

  root.CZ_CELEBRATE = { play }
})(typeof self !== 'undefined' ? self : this)
