/* ==========================================================================
   React Bits, ported to vanilla JS
   Pointer layer for the components adapted from React Bits
   (https://github.com/DavidHDev/react-bits, MIT + Commons Clause,
   (c) David Haz): SpotlightCard, MagicBento, ChromaGrid, TiltedCard and
   ClickSpark. StarBorder, ShinyText and GlareHover are CSS only (see
   style.css, section 12e).

   No React and no build step: the site is server-rendered Django, so each
   effect is a few listeners that write CSS custom properties, at most once
   per animation frame. Everything here is decoration on top of markup that
   already works: touch input is ignored, and motion-heavy parts switch off
   under prefers-reduced-motion.
   ========================================================================== */
;(function () {
  'use strict'

  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel))
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const isTouch = (e) => e.pointerType === 'touch'

  // Coalesce a stream of pointer events into one callback per frame.
  function perFrame(fn) {
    let raf = 0
    let last = null
    const run = () => { raf = 0; fn(last) }
    const queue = (e) => {
      last = e
      if (!raf) raf = requestAnimationFrame(run)
    }
    queue.cancel = () => { if (raf) cancelAnimationFrame(raf); raf = 0 }
    return queue
  }

  const px = (n) => `${n.toFixed(1)}px`

  /* ------------------------------------------------------------------
     SpotlightCard: [data-spotlight]
     A light follows the pointer inside the card; CSS paints it from
     --sx / --sy and fades it in with .is-lit.
     ------------------------------------------------------------------ */
  ;(function spotlight() {
    if (!finePointer) return

    $$('[data-spotlight]').forEach((card) => {
      const paint = perFrame((e) => {
        const r = card.getBoundingClientRect()
        card.style.setProperty('--sx', px(e.clientX - r.left))
        card.style.setProperty('--sy', px(e.clientY - r.top))
      })
      card.addEventListener('pointerenter', (e) => {
        if (isTouch(e)) return
        paint(e)
        card.classList.add('is-lit')
      })
      card.addEventListener('pointermove', (e) => { if (!isTouch(e)) paint(e) }, { passive: true })
      card.addEventListener('pointerleave', () => card.classList.remove('is-lit'))
    })
  })()

  /* ------------------------------------------------------------------
     MagicBento: [data-bento]
     - one spotlight follows the pointer over the whole grid
     - every card's border glows by how close the pointer is (--near)
     - the hovered card leans toward the pointer and gives off particles
     The section is the listening zone, so the glow starts as the pointer
     approaches the grid, not only once it is over a card.
     ------------------------------------------------------------------ */
  ;(function bento() {
    if (!finePointer) return

    const PROXIMITY = 260 // px from a card's edge where its border starts to glow
    const PARTICLES = 10

    $$('[data-bento]').forEach((grid) => {
      const cards = $$('.bento__card', grid)
      const spot = grid.querySelector('.bento__spot')
      const zone = grid.closest('section') || grid

      const glow = perFrame((e) => {
        const g = grid.getBoundingClientRect()
        if (spot) {
          spot.style.setProperty('--gx', px(e.clientX - g.left))
          spot.style.setProperty('--gy', px(e.clientY - g.top))
        }
        cards.forEach((card) => {
          const r = card.getBoundingClientRect()
          // Distance from the pointer to the card's nearest edge (0 inside it)
          const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right)
          const dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom)
          const near = Math.max(0, 1 - Math.hypot(dx, dy) / PROXIMITY)
          card.style.setProperty('--mx', px(e.clientX - r.left))
          card.style.setProperty('--my', px(e.clientY - r.top))
          card.style.setProperty('--near', near.toFixed(3))
        })
        const inside = e.clientX >= g.left && e.clientX <= g.right && e.clientY >= g.top && e.clientY <= g.bottom
        grid.classList.toggle('is-active', inside)
      })

      zone.addEventListener('pointermove', (e) => { if (!isTouch(e)) glow(e) }, { passive: true })
      zone.addEventListener('pointerleave', () => {
        glow.cancel()
        grid.classList.remove('is-active')
        cards.forEach((card) => card.style.setProperty('--near', '0'))
      })

      cards.forEach((card) => {
        let hovering = false

        const lean = perFrame((e) => {
          if (!hovering) return
          const r = card.getBoundingClientRect()
          const x = (e.clientX - r.left) / r.width - 0.5
          const y = (e.clientY - r.top) / r.height - 0.5
          // A little magnetism plus a gentle tilt; small enough that text
          // never smears.
          card.style.setProperty('--tx', px(x * 8))
          card.style.setProperty('--ty', px(y * 8))
          card.style.setProperty('--rx', `${(-y * 4).toFixed(2)}deg`)
          card.style.setProperty('--ry', `${(x * 4).toFixed(2)}deg`)
        })

        const addParticles = () => {
          for (let i = 0; i < PARTICLES; i++) {
            const dot = document.createElement('span')
            dot.className = 'bento__particle'
            dot.setAttribute('aria-hidden', 'true')
            dot.style.setProperty('--x', `${(Math.random() * 100).toFixed(1)}%`)
            dot.style.setProperty('--y', `${(Math.random() * 100).toFixed(1)}%`)
            dot.style.setProperty('--dx', px((Math.random() - 0.5) * 90))
            dot.style.setProperty('--dy', px((Math.random() - 0.5) * 90))
            dot.style.setProperty('--d', `${(2.4 + Math.random() * 2.6).toFixed(2)}s`)
            dot.style.setProperty('--delay', `${Math.round(i * 60)}ms`)
            card.appendChild(dot)
          }
        }
        const clearParticles = () => {
          $$('.bento__particle', card).forEach((dot) => {
            dot.classList.add('is-out')
            setTimeout(() => dot.remove(), 360)
          })
        }

        card.addEventListener('pointerenter', (e) => {
          if (isTouch(e)) return
          hovering = true
          card.classList.add('is-hover')
          if (!reduce) { lean(e); addParticles() }
        })
        if (!reduce) card.addEventListener('pointermove', (e) => { if (!isTouch(e)) lean(e) }, { passive: true })
        card.addEventListener('pointerleave', () => {
          hovering = false
          lean.cancel()
          card.classList.remove('is-hover')
          ;['--tx', '--ty', '--rx', '--ry'].forEach((p) => card.style.removeProperty(p))
          clearParticles()
        })
      })
    })
  })()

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

  /* ------------------------------------------------------------------
     TiltedCard: [data-tilt] (optional value = max tilt in degrees)
     ------------------------------------------------------------------ */
  ;(function tilt() {
    if (!finePointer || reduce) return

    $$('[data-tilt]').forEach((el) => {
      const max = parseFloat(el.dataset.tilt) || 12
      let over = false

      const lean = perFrame((e) => {
        if (!over) return
        const r = el.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width
        const y = (e.clientY - r.top) / r.height
        el.style.setProperty('--ry', `${((x - 0.5) * max).toFixed(2)}deg`)
        el.style.setProperty('--rx', `${((0.5 - y) * max).toFixed(2)}deg`)
        el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
        el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
      })

      el.addEventListener('pointerenter', (e) => {
        if (isTouch(e)) return
        over = true
        el.classList.add('is-tilting')
        lean(e)
      })
      el.addEventListener('pointermove', (e) => { if (!isTouch(e)) lean(e) }, { passive: true })
      el.addEventListener('pointerleave', () => {
        over = false
        lean.cancel()
        el.classList.remove('is-tilting')
        el.style.removeProperty('--rx')
        el.style.removeProperty('--ry')
      })
    })
  })()

  /* ------------------------------------------------------------------
     ClickSpark: a burst of rays where a button or pill is clicked.
     Keyboard activation (event.detail === 0) has no pointer position,
     so it gets no burst.
     ------------------------------------------------------------------ */
  ;(function clickSpark() {
    if (reduce) return
    const HOSTS = '.btn, .pill, .icon-btn, .quick__btn, [data-spark]'
    const RAYS = 8

    document.addEventListener('click', (e) => {
      if (!e.detail || !e.target.closest(HOSTS)) return
      const burst = document.createElement('span')
      burst.className = 'spark'
      burst.setAttribute('aria-hidden', 'true')
      burst.style.left = `${e.clientX}px`
      burst.style.top = `${e.clientY}px`
      for (let i = 0; i < RAYS; i++) {
        const ray = document.createElement('i')
        ray.style.setProperty('--a', `${(360 / RAYS) * i}deg`)
        burst.appendChild(ray)
      }
      document.body.appendChild(burst)
      setTimeout(() => burst.remove(), 560)
    })
  })()
})()
