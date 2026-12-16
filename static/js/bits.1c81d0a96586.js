/* ==========================================================================
   ChromaGrid, ported to vanilla JS
   Pointer layer for the "More case studies" grid, adapted from React Bits
   (https://github.com/DavidHDev/react-bits, MIT + Commons Clause,
   (c) David Haz). Styles in style.css, section 12e.

   No React and no build step: the site is server-rendered Django, so the
   effect is a few listeners that write CSS custom properties. It sits on
   top of markup that already works: touch input is ignored, and it switches
   off under prefers-reduced-motion.
   ========================================================================== */
;(function () {
  'use strict'

  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel))
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const isTouch = (e) => e.pointerType === 'touch'

  const px = (n) => `${n.toFixed(1)}px`

  /* ------------------------------------------------------------------
     ChromaGrid: [data-chroma]
     Greyscale screenshots regain colour inside a circle that trails the
     pointer across the grid. The circle eases after the pointer and fades
     out when it leaves, the way the React component's damping does.
     ------------------------------------------------------------------ */
  ;(function chroma() {
    $$('[data-chroma]').forEach((grid) => {
      if (!finePointer) { grid.classList.add('is-static'); return }

      const media = $$('.chroma__media', grid)
      const s = { x: 0, y: 0, tx: 0, ty: 0, power: 0, target: 0 }
      let raf = 0
      let last = 0

      // Each image's offset inside the grid, so one pointer position can
      // be turned into a local mask centre per image.
      const measure = () => {
        const g = grid.getBoundingClientRect()
        media.forEach((m) => {
          const r = m.getBoundingClientRect()
          m.style.setProperty('--ox', px(r.left - g.left))
          m.style.setProperty('--oy', px(r.top - g.top))
        })
      }

      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
        last = now
        const follow = reduce ? 1 : 1 - Math.exp(-dt / 0.11)
        const fade = 1 - Math.exp(-dt / (s.target > s.power ? 0.08 : 0.22))
        s.x += (s.tx - s.x) * follow
        s.y += (s.ty - s.y) * follow
        s.power += (s.target - s.power) * fade
        grid.style.setProperty('--cx', px(s.x))
        grid.style.setProperty('--cy', px(s.y))
        grid.style.setProperty('--cp', s.power.toFixed(3))
        const settled = Math.abs(s.tx - s.x) < 0.3 && Math.abs(s.ty - s.y) < 0.3 && Math.abs(s.target - s.power) < 0.003
        raf = settled ? 0 : requestAnimationFrame(tick)
      }
      const wake = () => {
        if (raf) return
        last = performance.now()
        raf = requestAnimationFrame(tick)
      }

      grid.addEventListener('pointerenter', (e) => {
        if (isTouch(e)) return
        measure()
        const g = grid.getBoundingClientRect()
        // Start the circle under the pointer instead of sweeping in from 0,0.
        s.x = s.tx = e.clientX - g.left
        s.y = s.ty = e.clientY - g.top
        s.target = 1
        wake()
      })
      grid.addEventListener('pointermove', (e) => {
        if (isTouch(e)) return
        const g = grid.getBoundingClientRect()
        s.tx = e.clientX - g.left
        s.ty = e.clientY - g.top
        s.target = 1
        wake()
      }, { passive: true })
      grid.addEventListener('pointerleave', () => { s.target = 0; wake() })
      window.addEventListener('resize', measure, { passive: true })
    })
  })()
})()
