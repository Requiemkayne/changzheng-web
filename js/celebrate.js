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
  const FISH_SVG =
    '<svg viewBox="0 0 150 168" xmlns="http://www.w3.org/2000/svg">' +
    '<defs>' +
      '<linearGradient id="czHair" x1="0.2" y1="0" x2="0.8" y2="1">' +
        '<stop offset="0%" stop-color="#6E8FD8"/>' +
        '<stop offset="50%" stop-color="#3D5FA8"/>' +
        '<stop offset="100%" stop-color="#1B2E63"/>' +
      '</linearGradient>' +
      '<linearGradient id="czDress" x1="0" y1="0" x2="0.4" y2="1">' +
        '<stop offset="0%" stop-color="#2B2F5E"/>' +
        '<stop offset="100%" stop-color="#141634"/>' +
      '</linearGradient>' +
      '<linearGradient id="czSkirt" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#232752"/>' +
        '<stop offset="100%" stop-color="#0E1029"/>' +
      '</linearGradient>' +
      '<radialGradient id="czOrb" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0%" stop-color="#FFFFFF"/>' +
        '<stop offset="45%" stop-color="#FFF3C4"/>' +
        '<stop offset="100%" stop-color="#FFD36B" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="czBlush" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0%" stop-color="#FF9FB4" stop-opacity="0.9"/>' +
        '<stop offset="100%" stop-color="#FF9FB4" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="czTail" cx="0.3" cy="0.3" r="0.8">' +
        '<stop offset="0%" stop-color="#6E9BE0"/>' +
        '<stop offset="100%" stop-color="#2A4A8C"/>' +
      '</radialGradient>' +
    '</defs>' +

    // ---- 鲸鱼尾巴（左下，暗示「大肥鱼」）----
    '<path d="M40 146 q-16 4 -22 18 q16 0 25 -10 z" fill="url(#czTail)"/>' +
    '<path d="M46 150 q-12 8 -15 20 q13 -4 20 -13 z" fill="#4E79C4" opacity="0.9"/>' +

    // ---- 后层长发：一大团 + 两侧垂到裙摆 ----
    '<ellipse cx="75" cy="74" rx="47" ry="54" fill="url(#czHair)"/>' +
    '<path d="M28 78 q-10 34 2 66 q-14 -10 -16 -34 q-4 -24 14 -32 z" fill="url(#czHair)"/>' +
    '<path d="M122 78 q10 34 -2 66 q14 -10 16 -34 q4 -24 -14 -32 z" fill="url(#czHair)"/>' +
    '<path d="M30 96 q-4 28 4 50 q-10 -12 -11 -30 z" fill="#2A4884" opacity="0.55"/>' +
    '<path d="M120 96 q4 28 -4 50 q10 -12 11 -30 z" fill="#2A4884" opacity="0.55"/>' +

    // ---- 连衣裙 ----
    '<path d="M52 96 h46 q6 24 10 48 h-66 q4 -24 10 -48 z" fill="url(#czDress)"/>' +
    '<path d="M52 96 h46 l3 10 h-52 z" fill="#3A3F72"/>' +
    // 领口小蝴蝶结
    '<path d="M72 100 l3 -4 l3 4 l-3 4 z" fill="#C9A227"/>' +

    // ---- 白色荷叶边围裙（两层）----
    '<path d="M58 110 h34 q3 16 5 30 h-44 q2 -14 5 -30 z" fill="#FFFFFF"/>' +
    '<path d="M56 138 q19 8 38 0 q-2 6 -4 8 q-15 5 -30 0 q-2 -2 -4 -8 z" fill="#F3F7FB"/>' +
    '<path d="M58 110 h34" stroke="#D9E4EF" stroke-width="1.4" fill="none"/>' +
    // 围裙上的小褶
    '<path d="M66 116 v22 M75 116 v24 M84 116 v22" stroke="#E3EBF3" stroke-width="1.2" fill="none"/>' +

    // ---- 双手（捧着光球）----
    '<circle cx="58" cy="118" r="6.2" fill="#FAE6D8"/>' +
    '<circle cx="92" cy="118" r="6.2" fill="#FAE6D8"/>' +

    // ---- 礼花光球（双手之间）----
    '<circle cx="75" cy="114" r="19" fill="url(#czOrb)"/>' +
    '<circle cx="75" cy="114" r="8.5" fill="#FFFFFF" opacity="0.95"/>' +
    '<g stroke="#FFE9A8" stroke-width="1.6" stroke-linecap="round" opacity="0.95">' +
      '<path d="M75 96 v-7"/>' +
      '<path d="M75 132 v7"/>' +
      '<path d="M60 114 h-7"/>' +
      '<path d="M90 114 h7"/>' +
      '<path d="M64 103 l-5 -5"/>' +
      '<path d="M86 103 l5 -5"/>' +
      '<path d="M64 125 l-5 5"/>' +
      '<path d="M86 125 l5 5"/>' +
    '</g>' +

    // ---- 头发前帘（盖住额头）----
    '<path d="M46 62 q4 -34 29 -34 q25 0 29 34 q-9 -16 -29 -16 q-20 0 -29 16 z" fill="url(#czHair)"/>' +
    '<path d="M52 56 q10 -16 23 -16 q13 0 23 16 q-12 -8 -23 -8 q-11 0 -23 8 z" fill="#5C7FCC" opacity="0.55"/>' +
    // 两侧鬓发
    '<path d="M46 58 q-6 22 -2 40 q-8 -14 -6 -32 q1 -12 8 -8 z" fill="url(#czHair)"/>' +
    '<path d="M104 58 q6 22 2 40 q8 -14 6 -32 q-1 -12 -8 -8 z" fill="url(#czHair)"/>' +

    // ---- 脸 ----
    '<circle cx="75" cy="70" r="26" fill="#FBEADE"/>' +

    // ---- 大眼睛 ----
    '<ellipse cx="64" cy="72" rx="7.4" ry="9.2" fill="#2E5FB0"/>' +
    '<ellipse cx="86" cy="72" rx="7.4" ry="9.2" fill="#2E5FB0"/>' +
    '<ellipse cx="64" cy="74" rx="5" ry="6.2" fill="#1B3E7E"/>' +
    '<ellipse cx="86" cy="74" rx="5" ry="6.2" fill="#1B3E7E"/>' +
    '<circle cx="61.5" cy="68" r="2.6" fill="#FFFFFF"/>' +
    '<circle cx="83.5" cy="68" r="2.6" fill="#FFFFFF"/>' +
    '<circle cx="66.5" cy="77" r="1.3" fill="#FFFFFF" opacity="0.8"/>' +
    '<circle cx="88.5" cy="77" r="1.3" fill="#FFFFFF" opacity="0.8"/>' +
    // 睫毛
    '<path d="M56 66 q4 -4 8 -3" stroke="#1B2E63" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
    '<path d="M94 66 q-4 -4 -8 -3" stroke="#1B2E63" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +

    // ---- 腮红 + 嘴 ----
    '<ellipse cx="54" cy="81" rx="6.5" ry="4.2" fill="url(#czBlush)"/>' +
    '<ellipse cx="96" cy="81" rx="6.5" ry="4.2" fill="url(#czBlush)"/>' +
    '<path d="M71 82 q4 4 8 0" stroke="#B4626A" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +

    // ---- 女仆头饰：白色荷叶边 + 蓝色蝴蝶结 ----
    '<g fill="#FFFFFF" stroke="#DCE7F2" stroke-width="1">' +
      '<circle cx="50" cy="40" r="7"/>' +
      '<circle cx="62" cy="33" r="8"/>' +
      '<circle cx="75" cy="30" r="8.5"/>' +
      '<circle cx="88" cy="33" r="8"/>' +
      '<circle cx="100" cy="40" r="7"/>' +
      '<path d="M42 46 q33 -22 66 0 q-33 12 -66 0 z"/>' +
    '</g>' +
    '<path d="M46 43 q29 -16 58 0" fill="none" stroke="#C3D5E6" stroke-width="2" stroke-linecap="round"/>' +
    // 蝴蝶结（右耳侧）
    '<path d="M104 40 q8 -7 9 2 q-1 9 -9 2 z" fill="#3D5FA8"/>' +
    '<path d="M104 40 q-8 -7 -9 2 q1 9 9 2 z" fill="#3D5FA8"/>' +
    '<circle cx="104" cy="42" r="2.4" fill="#8FB4EA"/>' +
    // 头顶呆毛
    '<path d="M75 20 q-3 -10 4 -14 q-1 8 3 12" fill="none" stroke="#3D5FA8" stroke-width="2.6" stroke-linecap="round"/>' +
    '</svg>'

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
    fish.innerHTML = FISH_SVG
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
