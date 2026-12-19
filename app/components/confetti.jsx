import { useEffect, useRef } from 'react'

const palette = ['#ff702e', '#ffbe47', '#fff0c9', '#ff79a9', '#9f93ff', '#64e6c5', '#71caff']

// A shared seed keeps both cannons in sync on the stage and the capture.
function pieces(seed) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return Array.from({ length: 190 }, (_, i) => ({
    side: i % 2 ? 1 : -1,
    delay: random() * 0.2,
    speed: 160 + random() * 1190,
    lift: 1050 + random() * 1100,
    angle: random() * Math.PI,
    spin: (random() - 0.5) * 18,
    flutter: 5 + random() * 10,
    color: palette[Math.floor(random() * palette.length)],
    size: 7 + random() * 10,
  }))
}

export function Confetti({ receiver }) {
  const ref = useRef(null)
  useEffect(() => {
    const canvas = ref.current
    let frame
    receiver.current = (seed) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      cancelAnimationFrame(frame)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const scale = Math.min(
        2,
        (window.devicePixelRatio * canvas.parentElement.clientWidth) / 1280,
      )
      canvas.width = Math.ceil(1280 * scale)
      canvas.height = Math.ceil(720 * scale)
      const particles = pieces(seed)
      const start = performance.now()
      canvas.hidden = false
      function draw(now) {
        const elapsed = (now - start) / 1000
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        ctx.clearRect(0, 0, 1280, 720)
        if (elapsed >= 3.5) {
          canvas.hidden = true
          canvas.width = 1
          return
        }
        for (const p of particles) {
          const t = elapsed - p.delay
          if (t < 0) continue
          const drift = (1 - Math.exp(-1.45 * t)) / 1.45
          const x = 640 + p.side * (605 - p.speed * drift) + 13 * Math.sin(p.flutter * t)
          const y = 730 + 560 * t - (p.lift + 560) * drift
          if (y < -24 || y > 750) continue
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(p.angle + p.spin * t)
          ctx.scale(1, Math.cos(p.flutter * t + p.angle))
          ctx.fillStyle = p.color
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
          ctx.restore()
        }
        frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    }
    return () => {
      cancelAnimationFrame(frame)
      receiver.current = null
    }
  }, [receiver])
  return <canvas className="confetti" ref={ref} width="1" height="1" hidden aria-hidden="true" />
}
