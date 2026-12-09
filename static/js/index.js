/* ==========================================================================
   Gagandeep Singh / Portfolio interactions
   Vanilla JS, no dependencies. Scroll state comes from IntersectionObserver,
   never from a scroll listener.
   ========================================================================== */
;(function () {
  'use strict'

  const $ = (sel, root) => (root || document).querySelector(sel)
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel))
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const hasIO = 'IntersectionObserver' in window

  /* ------------------------------------------------------------------
     Nav: shadow once the page has scrolled (sentinel at the very top)
     ------------------------------------------------------------------ */
  ;(function navState() {
    const nav = $('#siteNav')
    const sentinel = $('#top-sentinel')
    if (!nav || !sentinel || !hasIO) return
    const io = new IntersectionObserver(([entry]) => {
      nav.classList.toggle('nav--scrolled', !entry.isIntersecting)
    })
    io.observe(sentinel)
  })()

  /* ------------------------------------------------------------------
     Mobile menu
     ------------------------------------------------------------------ */
  ;(function mobileMenu() {
    const btn = $('.nav__toggle')
    const menu = $('#menu')
    if (!btn || !menu) return

    let isOpen = false

    function open() {
      if (isOpen) return
      isOpen = true
      menu.classList.add('is-open')
      menu.setAttribute('aria-hidden', 'false')
      btn.setAttribute('aria-expanded', 'true')
      document.body.classList.add('menu-open')
      const first = $('a, button', menu)
      if (first) first.focus({ preventScroll: true })
    }

    function close(returnFocus) {
      if (!isOpen) return
      isOpen = false
      menu.classList.remove('is-open')
      menu.setAttribute('aria-hidden', 'true')
      btn.setAttribute('aria-expanded', 'false')
      document.body.classList.remove('menu-open')
      if (returnFocus) btn.focus({ preventScroll: true })
    }

    btn.addEventListener('click', () => (isOpen ? close(true) : open()))
    $$('[data-menu-close]', menu).forEach((el) => el.addEventListener('click', () => close(true)))

    $$('a[href]', menu).forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href') || ''
        const hash = href.indexOf('#') > -1 ? href.slice(href.indexOf('#')) : ''
        const samePage = href.startsWith('#') || href.startsWith('/#') && location.pathname === '/'
        const target = samePage && hash.length > 1 ? document.getElementById(hash.slice(1)) : null
        close(false)
        if (target) {
          e.preventDefault()
          // Let the overlay fade before the page moves underneath it.
          setTimeout(() => {
            target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })
            history.replaceState(null, '', hash)
          }, 220)
        }
      })
    })

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) close(true)
    })

    window.matchMedia('(min-width: 961px)').addEventListener('change', (mq) => {
      if (mq.matches) close(false)
    })
  })()

  /* ------------------------------------------------------------------
     Scroll-spy for the desktop nav
     ------------------------------------------------------------------ */
  ;(function scrollSpy() {
    const links = $$('.nav__link[href*="#"]')
    if (!links.length || !hasIO) return

    const map = new Map()
    links.forEach((link) => {
      const id = (link.getAttribute('href') || '').split('#')[1]
      const section = id && document.getElementById(id)
      if (section) map.set(section, link)
    })
    if (!map.size) return

    // A pill slides behind the active link; it hides again at the top of the page.
    const indicator = $('.nav__indicator')
    function moveIndicator(link) {
      if (!indicator) return
      if (!link) { indicator.classList.remove('is-on'); return }
      indicator.style.width = `${link.offsetWidth}px`
      indicator.style.transform = `translateX(${link.offsetLeft}px)`
      indicator.classList.add('is-on')
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        links.forEach((l) => l.classList.remove('is-active'))
        const active = map.get(entry.target)
        if (active) active.classList.add('is-active')
        moveIndicator(active)
      })
    }, { rootMargin: '-40% 0px -55% 0px' })

    map.forEach((_, section) => io.observe(section))

    const hero = $('.hero')
    if (hero) {
      const heroIO = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          links.forEach((l) => l.classList.remove('is-active'))
          moveIndicator(null)
        }
      }, { rootMargin: '-40% 0px -55% 0px' })
      heroIO.observe(hero)
    }

    window.addEventListener('resize', () => moveIndicator($('.nav__link.is-active')))
  })()

  /* ------------------------------------------------------------------
     Terminal panel: types each command, prints its output, once, when
     the panel scrolls into view. Reduced motion shows the whole session.
     ------------------------------------------------------------------ */
  ;(function terminal() {
    const box = $('[data-term]')
    const out = box && $('#termOut', box)
    if (!box || !out) return

    let lines = []
    try { lines = JSON.parse(box.dataset.termLines || '[]') } catch (_) { lines = [] }
    if (!lines.length) return

    const span = (cls, text) => {
      const el = document.createElement('span')
      el.className = cls
      el.textContent = text
      return el
    }
    const prompt = () => out.appendChild(span('term__prompt', '$ '))
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

    function showAll() {
      lines.forEach((l) => {
        prompt()
        out.appendChild(span('term__cmd', `${l.cmd}\n`))
        l.out.forEach((o) => out.appendChild(span('term__out', `${o}\n`)))
      })
      prompt()
    }

    async function play() {
      for (const l of lines) {
        prompt()
        const cmd = out.appendChild(span('term__cmd', ''))
        for (const ch of l.cmd) {
          cmd.textContent += ch
          await sleep(26 + Math.random() * 44)
        }
        await sleep(280)
        cmd.textContent += '\n'
        for (const o of l.out) {
          out.appendChild(span('term__out', `${o}\n`))
          await sleep(80)
        }
        await sleep(520)
      }
      prompt()
    }

    if (prefersReduced || !hasIO) { showAll(); return }

    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      io.disconnect()
      play()
    }, { threshold: 0.35 })
    io.observe(box)
  })()

  /* ------------------------------------------------------------------
     Count-up for the facts row
     ------------------------------------------------------------------ */
  ;(function countUp() {
    const nums = $$('[data-count]')
    if (!nums.length) return
    const finish = (n) => { n.textContent = n.dataset.count }

    if (prefersReduced || !hasIO) { nums.forEach(finish); return }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        const el = entry.target
        io.unobserve(el)
        const target = parseFloat(el.dataset.count) || 0
        const duration = 1200
        const start = performance.now()
        const step = (now) => {
          const p = Math.min((now - start) / duration, 1)
          const eased = 1 - Math.pow(1 - p, 3)
          el.textContent = Math.round(target * eased)
          if (p < 1) requestAnimationFrame(step)
          else finish(el)
        }
        requestAnimationFrame(step)
      })
    }, { threshold: 0.5 })

    nums.forEach((n) => io.observe(n))
  })()

  /* ------------------------------------------------------------------
     Magnetic buttons (pointer devices only)
     ------------------------------------------------------------------ */
  ;(function magnetic() {
    if (prefersReduced) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    $$('[data-magnetic]').forEach((el) => {
      const strength = 0.22
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect()
        const dx = (e.clientX - (r.left + r.width / 2)) * strength
        const dy = (e.clientY - (r.top + r.height / 2)) * strength
        el.style.transform = `translate(${dx.toFixed(1)}px, ${(dy - 2).toFixed(1)}px)`
      }, { passive: true })
      el.addEventListener('mouseleave', () => { el.style.transform = '' })
    })
  })()

  /* ------------------------------------------------------------------
     Hero code layer: pieces lean away from the pointer, and their float
     loops pause while the hero is off screen.
     ------------------------------------------------------------------ */
  ;(function heroCode() {
    const layer = $('[data-hero-code]')
    if (!layer) return
    const hero = layer.closest('.hero') || layer.parentElement

    if (hasIO) {
      new IntersectionObserver(([entry]) => {
        layer.classList.toggle('is-paused', !entry.isIntersecting)
      }).observe(hero)
    }

    if (prefersReduced) return
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return

    let raf = 0
    let px = 0
    let py = 0
    const apply = () => {
      raf = 0
      layer.style.setProperty('--px', px.toFixed(3))
      layer.style.setProperty('--py', py.toFixed(3))
    }
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect()
      px = ((e.clientX - r.left) / r.width - 0.5) * 2
      py = ((e.clientY - r.top) / r.height - 0.5) * 2
      if (!raf) raf = requestAnimationFrame(apply)
    }, { passive: true })
    hero.addEventListener('pointerleave', () => {
      px = 0
      py = 0
      if (!raf) raf = requestAnimationFrame(apply)
    })
  })()

  /* ------------------------------------------------------------------
     Typewriter on the hero name, once on load. Each .tw is split into
     letter spans that are shown one by one behind an orange caret. The
     letters keep their final layout from the start (only visibility
     changes), so the diagonal colour split never shifts. Reduced motion
     or a background tab shows the name at once.
     ------------------------------------------------------------------ */
  ;(function heroTypewriter() {
    const title = $('[data-typewriter]')
    if (!title) return
    const boxes = $$('.tw', title)
    if (!boxes.length) return
    if (prefersReduced || document.hidden) { title.classList.add('tw-done'); return }

    title.classList.add('tw-run') // cancels the CSS fallback reveal
    const letters = []
    boxes.forEach((box) => {
      const text = box.textContent
      box.textContent = ''
      Array.from(text).forEach((ch) => {
        const span = document.createElement('span')
        span.className = 'tw__c'
        span.textContent = ch
        box.appendChild(span)
        letters.push(span)
      })
    })

    const caret = document.createElement('i')
    caret.className = 'tw-caret'
    caret.setAttribute('aria-hidden', 'true')
    const moveCaret = (letter, after) => {
      const line = letter.closest('.line')
      if (caret.parentNode !== line) line.appendChild(caret)
      const x = letter.offsetLeft + (after ? letter.offsetWidth : 0)
      caret.style.left = `${x}px`
    }

    let i = 0
    const finish = () => {
      title.classList.add('tw-done')
      caret.classList.add('is-done')
      setTimeout(() => caret.remove(), 3600)
    }
    const step = () => {
      const letter = letters[i]
      letter.classList.add('is-on')
      moveCaret(letter, true)
      i += 1
      if (i >= letters.length) { finish(); return }
      // A beat longer when the caret drops to the next line
      const lineBreak = letters[i].closest('.line') !== letter.closest('.line')
      setTimeout(step, 75 + Math.random() * 70 + (lineBreak ? 320 : 0))
    }

    moveCaret(letters[0], false)
    setTimeout(step, 450)
  })()

  /* ------------------------------------------------------------------
     Reveal on scroll
     ------------------------------------------------------------------ */
  ;(function reveal() {
    // data-reveal            fade and rise (data-reveal="mask" rises out of a clip)
    // data-reveal-stagger=N  reveal each child N ms after the previous one
    const singles = $$('[data-reveal]')
    const groups = $$('[data-reveal-stagger]')
    // Project cards stack and slide over each other only on large pointer
    // screens. On phones, tablets and touch screens they sit in a sideways
    // slider (style.css, section 8): the cards rise in together, one after
    // another, like the testimonials, since the ones off to the side never
    // scroll into view vertically.
    const workList = $('.work__list')
    if (workList && window.matchMedia('(max-width: 960px), (hover: none)').matches) {
      workList.dataset.revealStagger = workList.dataset.revealStagger || '90'
      groups.push(workList)
    }
    if (!singles.length && !groups.length) return

    const prep = (el, variant, delay) => {
      el.classList.add('reveal')
      if (variant) el.classList.add(`reveal--${variant}`)
      if (delay) el.style.setProperty('--delay', delay)
      // The mask slides an inner box; wrap the element's content in one.
      if (variant === 'mask' && !el.querySelector(':scope > .mask__inner')) {
        const inner = document.createElement('span')
        inner.className = 'mask__inner'
        while (el.firstChild) inner.appendChild(el.firstChild)
        el.appendChild(inner)
      }
    }

    const groupKids = new Map()
    groups.forEach((group) => {
      const step = parseInt(group.dataset.revealStagger, 10) || 70
      const kids = Array.from(group.children)
      kids.forEach((kid, i) => prep(kid, null, `${i * step}ms`))
      groupKids.set(group, kids)
    })
    singles.forEach((el) => prep(el, el.dataset.reveal || null, el.dataset.delay))

    const show = (el) => {
      const kids = groupKids.get(el)
      if (kids) kids.forEach((kid) => kid.classList.add('is-in'))
      else el.classList.add('is-in')
    }
    const all = singles.concat(groups)

    if (prefersReduced || !hasIO) {
      all.forEach(show)
      return
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        show(entry.target)
        io.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' })

    all.forEach((el) => io.observe(el))
  })()

  /* ------------------------------------------------------------------
     Floating quick-contact buttons: the whole stack hides over the footer
     (which has its own contact links); the Contact button also hides while
     the contact form itself is on screen.
     ------------------------------------------------------------------ */
  ;(function floatingButtons() {
    const quick = $('[data-quick]')
    if (!quick || !hasIO) return

    const footer = $('.footer')
    if (footer) {
      new IntersectionObserver(([entry]) => {
        quick.classList.toggle('is-hidden', entry.isIntersecting)
      }, { threshold: 0.05 }).observe(footer)
    }

    const contactBtn = $('[data-quick-contact]', quick)
    const contact = document.getElementById('contact')
    if (contactBtn && contact) {
      new IntersectionObserver(([entry]) => {
        contactBtn.classList.toggle('is-hidden', entry.isIntersecting)
      }, { threshold: 0.2 }).observe(contact)
    }
  })()

  /* ------------------------------------------------------------------
     Back to top
     ------------------------------------------------------------------ */
  $$('[data-to-top]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' })
    })
  })

  /* ------------------------------------------------------------------
     Success modal
     ------------------------------------------------------------------ */
  const modal = (function successModal() {
    const el = document.getElementById('myModal')
    if (!el) return null

    function open() {
      el.classList.add('is-open')
      el.setAttribute('aria-hidden', 'false')
      document.body.classList.add('modal-open')
      const cta = $('[data-modal-close]', el)
      if (cta) cta.focus()
    }
    function close() {
      el.classList.remove('is-open')
      el.setAttribute('aria-hidden', 'true')
      document.body.classList.remove('modal-open')
    }

    el.addEventListener('click', (e) => { if (e.target === el) close() })
    $$('[data-modal-close]', el).forEach((b) => b.addEventListener('click', (e) => {
      e.preventDefault()
      close()
    }))
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && el.classList.contains('is-open')) close()
    })

    return { open, close }
  })()

  /* ------------------------------------------------------------------
     Spam policy: a mirror of portfolio/spam_filter.py for instant
     feedback. The server re-checks everything, so this list only has
     to be good enough to catch honest mistakes; keep it roughly in
     sync with the Python tables, which are the source of truth.
     Shared by the contact form and the client feedback form.
     ------------------------------------------------------------------ */
  const spamPolicy = (function () {
    const MAX_MESSAGE_LENGTH = 4000

    const LINK_TLDS = new Set([
      'com', 'net', 'org', 'info', 'biz', 'edu', 'gov', 'io', 'co', 'ai',
      'app', 'dev', 'me', 'tv', 'cc', 'gg', 'to', 'ly', 'us', 'uk', 'in',
      'ca', 'au', 'de', 'fr', 'it', 'es', 'nl', 'ru', 'cn', 'jp', 'br',
      'sg', 'ae', 'eu', 'xyz', 'online', 'site', 'website', 'shop', 'store',
      'tech', 'top', 'club', 'live', 'pro', 'vip', 'work', 'space', 'fun',
      'icu', 'buzz', 'world', 'company', 'agency', 'digital', 'marketing',
      'services', 'solutions', 'media', 'email', 'link', 'click', 'expert',
      'guru', 'finance', 'life',
    ])

    const SPAM_TERMS = [
      'seo', 'search engine optimization', 'search engine optimisation',
      'seo services', 'seo expert', 'seo specialist', 'seo agency',
      'seo company', 'backlink', 'backlinks', 'link building', 'link exchange',
      'do follow', 'dofollow', 'off page', 'off-page', 'on page', 'on-page',
      'domain authority', 'domain rating', 'page rank', 'pagerank',
      'google ranking', 'rank on google', 'rank your website', 'rank higher',
      'ranking on google', 'first page of google', 'top of google',
      'number one on google', 'improve your ranking', 'improve your website',
      'boost your ranking', 'search ranking', 'increase traffic',
      'website traffic', 'web traffic', 'organic traffic', 'drive traffic',
      'increase sales', 'boost sales', 'increase your sales',
      'increase your revenue', 'grow your business online', 'digital marketing',
      'social media marketing', 'smm panel', 'lead generation',
      'generate leads', 'b2b leads', 'bulk email', 'cold email',
      'email marketing', 'mass email', 'ppc', 'pay per click', 'google ads',
      'meta ads', 'facebook ads', 'run ads for you', 'web design services',
      'web development services', 'website development company',
      'we noticed your website', 'i visited your website',
      'came across your website', 'found your website', 'your website ranking',
      'make money online', 'earn money online', 'work from home',
      'passive income', 'investment opportunity', 'guaranteed returns',
      'double your money', 'crypto', 'cryptocurrency', 'bitcoin', 'forex',
      'casino', 'betting', 'viagra', 'cialis', 'payday loan', 'loan offer',
      'limited time offer', 'special offer', 'act now', 'click here',
      'affordable price', 'cheapest price', 'best price guaranteed',
    ]

    // Canned contact-form spam sentences (matched as whole phrases, tolerant
    // of punctuation/spacing). Mirrors SPAM_PHRASES in spam_filter.py.
    const SPAM_PHRASES = [
      'i would like more information',
      'i would like to get more information',
      'i would like to know more',
      'contact me by email',
      'contact me by e mail',
      'contact me via email',
      'please get back to me by email',
      'reply to me by email',
      'get back to me as soon as possible',
    ]

    const LINK_MESSAGE =
      'Please remove any website links or URLs from your message. ' +
      'You can share links after we connect.'
    const SPAM_MESSAGE =
      "Your message looks like automated or promotional spam, which this " +
      "form doesn't accept. Please write a genuine enquiry in your own words."
    const TOO_LONG_MESSAGE =
      'Your message is too long. Please keep it under 4000 characters.'
    const NAME_LINK_MESSAGE =
      'Please enter a real name without any links or URLs.'

    const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const spamRe = new RegExp(
      '\\b(?:' +
        SPAM_TERMS.map((t) => t.split(' ').map(escapeRe).join('\\s+')).join('|') +
        ')\\b',
      'i'
    )
    // Phrases: reduce each to alphanumeric words joined by "any non-word run"
    // so "e-mail", "e mail" and "email" all match. \b (not lookbehind) keeps
    // this valid on older browsers; phrases start/end with word chars anyway.
    const phraseRe = new RegExp(
      '\\b(?:' +
        SPAM_PHRASES.map((p) =>
          (p.toLowerCase().match(/[a-z0-9]+/g) || []).join('[\\W_]+')
        ).join('|') +
        ')\\b',
      'i'
    )

    const schemeRe = /\b(?:h[a-z]{2,4}|ftp|ftps|sftp|mailto|tel)\s*:\s*\/*/i
    const wwwRe = /\bwww\d{0,3}\s*\./i
    const markupLinkRe = /\]\s*\(\s*\S+\s*\)|\[\s*(?:url|link)\b/i
    const emailRe = /[\w.+-]+@[\w-]+\.[\w.-]+/gi
    const domainRe = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,24})\b/gi
    const dotObfRe =
      /\s*(?:\[\s*\.?\s*\]|\(\s*(?:dot|\.)\s*\)|\{\s*dot\s*\}|\bd0t\b|\bdot\b)\s*/gi

    function containsLink(text) {
      if (!text) return false
      if (schemeRe.test(text) || wwwRe.test(text) || markupLinkRe.test(text)) {
        return true
      }
      const scrubbed = text.replace(emailRe, ' ').replace(dotObfRe, '.')
      domainRe.lastIndex = 0
      let m
      while ((m = domainRe.exec(scrubbed)) !== null) {
        if (LINK_TLDS.has(m[1].toLowerCase())) return true
      }
      return false
    }

    function containsSpamTerms(text) {
      return !!text && spamRe.test(text)
    }

    function containsSpamPhrase(text) {
      return !!text && phraseRe.test(text)
    }

    // Returns { field, message } for the first broken rule, or null.
    function screen(name, message) {
      if (containsLink(name)) return { field: 'name', message: NAME_LINK_MESSAGE }
      const msg = (message || '').trim()
      if (msg.length > MAX_MESSAGE_LENGTH) return { field: 'message', message: TOO_LONG_MESSAGE }
      if (containsLink(msg)) return { field: 'message', message: LINK_MESSAGE }
      if (containsSpamTerms(msg) || containsSpamPhrase(msg)) {
        return { field: 'message', message: SPAM_MESSAGE }
      }
      return null
    }

    return { screen, containsLink }
  })()

  /* ------------------------------------------------------------------
     Ajax form: posts FormData to Django and puts each error against the
     right input. The server answers {status, field, message}; `fields`
     lists the input ids it may name, anything else lands on #form-error.
     ------------------------------------------------------------------ */
  function bindAjaxForm(opts) {
    const form = document.getElementById(opts.formId)
    if (!form) return

    const btn = document.getElementById(opts.btnId)
    const btnLabel = btn ? btn.querySelector('.btn__label') : null
    const fields = opts.fields

    function setLabel(text) {
      if (btnLabel) btnLabel.textContent = text
      else if (btn) btn.textContent = text
    }

    function clearErrors() {
      fields.concat('form').forEach((f) => {
        const err = document.getElementById(`${f}-error`)
        if (err) { err.classList.add('d-none'); err.textContent = '' }
        const input = document.getElementById(f)
        if (input) input.classList.remove('has-error')
      })
    }

    function showError(field, message) {
      const err = document.getElementById(`${field}-error`)
      if (err) {
        err.textContent = message
        err.classList.remove('d-none')
      }
      const input = document.getElementById(field)
      if (input) {
        input.classList.add('has-error')
        input.focus({ preventScroll: true })
        input.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
      }
    }

    fields.forEach((f) => {
      const input = document.getElementById(f)
      if (!input) return
      input.addEventListener('input', () => {
        input.classList.remove('has-error')
        const err = document.getElementById(`${f}-error`)
        if (err) err.classList.add('d-none')
      })
    })

    const value = (id) => ((document.getElementById(id) || {}).value || '')

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      clearErrors()

      // Client-side checks first (spam policy etc.): no request is sent
      // for a submission the server would reject anyway.
      const violation = opts.screen ? opts.screen(value) : null
      if (violation) {
        showError(fields.includes(violation.field) ? violation.field : 'form', violation.message)
        return
      }

      if (btn) btn.disabled = true
      setLabel(opts.busyLabel)

      try {
        const res = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })

        let data = {}
        try { data = await res.json() } catch (_) { /* non-JSON response */ }

        if (res.ok) {
          form.reset()
          form.dispatchEvent(new Event('ajaxform:success'))
          if (modal) modal.open()
        } else {
          const field = data.field || 'form'
          const message = data.message || 'Something went wrong. Please try again.'
          showError(fields.includes(field) ? field : 'form', message)
        }
      } catch (_) {
        showError('form', 'Network error. Please check your connection and try again.')
      } finally {
        if (btn) btn.disabled = false
        setLabel(opts.idleLabel)
      }
    })
  }

  /* ------------------------------------------------------------------
     Lead form: the home page's three-step enquiry (#contactForm).
     One question per step under a progress bar that fills as each
     answer lands. Picking a card with a mouse or finger moves on by
     itself; keyboard users get Continue (or Enter) so arrowing through
     the options never skips ahead. The rules mirror
     portfolio/lead_form.py for instant feedback; the server re-checks
     everything. Without this script every step shows at once and the
     form posts normally.
     ------------------------------------------------------------------ */
  ;(function leadForm() {
    const form = document.getElementById('contactForm')
    if (!form || !form.hasAttribute('data-lead')) return

    const steps = $$('.lead__step', form)
    const TOTAL = steps.length
    const OTHER = 'other'
    const STEP_OF = { service: 1, service_other: 1, size: 2, name: 3, whatsapp: 3, form: 3 }
    const FIELDS = Object.keys(STEP_OF)
    const NAME_MAX = 100
    const OTHER_MAX = 120
    const PHONE_RAW_MAX = 30

    let countries = []
    try {
      countries = JSON.parse(($('#lead-countries', form) || {}).textContent || '[]')
    } catch (_) { /* no table: the server still checks the number */ }
    const byIso = {}
    const byDial = {}
    countries.forEach((c) => {
      byIso[c.iso] = c
      if (!(c.dial in byDial)) byDial[c.dial] = c
    })

    const el = {
      count: $('[data-lead-count]', form),
      pct: $('[data-lead-pct]', form),
      bar: $('[data-lead-bar]', form),
      fill: $('[data-lead-fill]', form),
      live: $('[data-lead-live]', form),
      stepsWrap: $('[data-lead-steps]', form),
      done: $('[data-lead-done]', form),
      doneTitle: $('[data-lead-done-title]', form),
      doneText: $('[data-lead-done-text]', form),
      restart: $('[data-lead-restart]', form),
      other: $('[data-lead-other]', form),
      otherInput: document.getElementById('service_other'),
      name: document.getElementById('name'),
      phone: document.getElementById('whatsapp'),
      country: document.getElementById('whatsapp_country'),
      face: $('[data-lead-code-face]', form),
      submit: document.getElementById('cbtn'),
      dots: $$('[data-lead-goto]', form),
    }
    const submitLabel = el.submit ? $('.btn__label', el.submit) : null
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches

    let current = 1
    let sending = false
    let finished = false

    /* ---- Rules (mirror lead_form.py) ---- */
    const squash = (v) => (v || '').trim().split(/\s+/).join(' ')
    let letterRe
    try { letterRe = new RegExp('\\p{L}', 'u') } catch (_) { letterRe = /[a-z\u00c0-\uffff]/i }

    function nameError(raw) {
      const name = squash(raw)
      if (!name) return 'Please enter your name.'
      if (name.length > NAME_MAX) return `Please keep your name under ${NAME_MAX} characters.`
      if (!letterRe.test(name)) return 'Please enter your name.'
      if (spamPolicy.containsLink(name)) return 'Please enter a real name without any links or URLs.'
      return null
    }

    function otherError(raw) {
      const note = squash(raw)
      if (!note) return 'Please tell me briefly what you need.'
      if (note.length > OTHER_MAX) {
        return `Please keep this under ${OTHER_MAX} characters. We can go into detail on WhatsApp.`
      }
      if (spamPolicy.containsLink(note)) {
        return 'Please describe it without links or URLs. You can share links after we connect.'
      }
      return null
    }

    const PHONE = {
      required: 'Please enter your WhatsApp number.',
      chars: 'Please use digits only. Spaces, dashes and a leading + are fine.',
      country: 'Please choose your country code.',
      short: 'That number looks too short. Please enter the full number.',
      long: 'That number looks too long. Please check it.',
      zero: 'Country codes never start with 0. Please check the number.',
    }
    const stripTrunk = (c, n) => (c.keepZero ? n : n.replace(/^0+/, ''))
    const fits = (c, n) => n.length >= c.min && n.length <= c.max

    function finishPhone(c, national) {
      if (c.min != null) {
        if (!fits(c, national)) {
          const expected = c.min === c.max ? `${c.min}` : `${c.min} to ${c.max}`
          return {
            error: `${c.name} numbers have ${expected} digits after +${c.dial}. ` +
              `You entered ${national.length}.`,
          }
        }
      } else if (national.length < 6) {
        return { error: PHONE.short }
      }
      if (c.dial.length + national.length > 15) return { error: PHONE.long }
      return { dial: c.dial, national: national }
    }

    // Returns { dial, national } or { error }.
    function parsePhone(iso, raw) {
      raw = (raw || '').trim()
      if (!raw) return { error: PHONE.required }
      if (raw.length > PHONE_RAW_MAX) return { error: PHONE.long }
      const compact = raw.replace(/[\s().\-/]/g, '')
      if (!/^\+?[0-9]+$/.test(compact)) return { error: PHONE.chars }

      let intl = null
      if (compact.charAt(0) === '+') intl = compact.slice(1)
      else if (compact.slice(0, 2) === '00') intl = compact.slice(2)

      if (intl !== null) {
        if (!intl) return { error: PHONE.short }
        if (intl.charAt(0) === '0') return { error: PHONE.zero }
        for (let size = 1; size <= 3; size++) {
          const c = byDial[intl.slice(0, size)]
          if (c) return finishPhone(c, stripTrunk(c, intl.slice(size)))
        }
        if (intl.length < 7) return { error: PHONE.short }
        if (intl.length > 15) return { error: PHONE.long }
        return { dial: '', national: intl }
      }

      const c = byIso[(iso || '').toUpperCase()]
      if (!c) return { error: PHONE.country }
      let national = stripTrunk(c, compact)
      if (c.min != null && national.indexOf(c.dial) === 0 && !fits(c, national)) {
        const rest = stripTrunk(c, national.slice(c.dial.length))
        if (fits(c, rest)) national = rest
      }
      return finishPhone(c, national)
    }

    const picked = (name) => {
      const r = $(`input[name="${name}"]:checked`, form)
      return r ? r.value : ''
    }

    function stepErrors(n) {
      const errs = {}
      if (n === 1) {
        const service = picked('service')
        if (!service) errs.service = 'Please choose what you need.'
        else if (service === OTHER) {
          const e = otherError(el.otherInput.value)
          if (e) errs.service_other = e
        }
      } else if (n === 2) {
        if (!picked('size')) errs.size = 'Please choose how big the project is.'
      } else {
        const ne = nameError(el.name.value)
        if (ne) errs.name = ne
        const phone = parsePhone(el.country.value, el.phone.value)
        if (phone.error) errs.whatsapp = phone.error
      }
      return errs
    }

    const stepComplete = (n) => Object.keys(stepErrors(n)).length === 0
    function canReach(n) {
      for (let k = 1; k < n; k++) if (!stepComplete(k)) return false
      return true
    }

    /* ---- Errors ---- */
    const isGroup = (field) => field === 'service' || field === 'size'

    function setError(field, message) {
      const err = document.getElementById(`${field}-error`)
      if (err) {
        err.textContent = message || ''
        err.classList.toggle('d-none', !message)
      }
      if (isGroup(field)) {
        const radio = $(`input[name="${field}"]`, form)
        const group = radio ? radio.closest('.choices') : null
        if (group) group.classList.toggle('has-error', !!message)
      } else {
        const input = document.getElementById(field)
        if (input && field !== 'form') input.classList.toggle('has-error', !!message)
      }
    }

    const clearErrors = (fields) => fields.forEach((f) => setError(f, ''))

    function focusField(field) {
      let target = null
      if (isGroup(field)) {
        target = $(`input[name="${field}"]:checked`, form) || $(`input[name="${field}"]`, form)
      } else if (field !== 'form') {
        target = document.getElementById(field)
      }
      if (target) target.focus({ preventScroll: true })
      const box = (target && target.closest('.field, .choices')) || el.submit
      if (box) {
        const r = box.getBoundingClientRect()
        const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 100
        if (r.top < pad || r.bottom > window.innerHeight) {
          box.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' })
        }
      }
    }

    // errs: { field: message } in step order. Unknown fields go to the form line.
    function showErrors(errs) {
      const clean = {}
      Object.keys(errs).forEach((f) => {
        const key = f in STEP_OF ? f : 'form'
        if (!(key in clean)) clean[key] = errs[f]
      })
      Object.keys(clean).forEach((f) => setError(f, clean[f]))
      const first = Object.keys(clean)[0]
      if (first) focusField(first)
    }

    /* ---- Progress ---- */
    function percent() {
      if (finished) return 100
      const service = picked('service')
      let p = 10 // a head start: people finish what they have already begun
      if (service && (service !== OTHER || !otherError(el.otherInput.value))) p += 30
      if (picked('size')) p += 30
      if (!nameError(el.name.value)) p += 10
      if (!parsePhone(el.country.value, el.phone.value).error) p += 10
      return p
    }

    // The number counts up (or down) to the new value with the bar.
    let pctShown = null   // what the label shows right now
    let pctTarget = null  // where it is heading
    let pctRaf = 0
    function showPercent(to) {
      if (to === pctTarget) return
      cancelAnimationFrame(pctRaf)
      pctTarget = to
      if (pctShown === null || prefersReduced) {
        pctShown = to
        el.pct.textContent = `${to}%`
        return
      }
      const from = pctShown
      const start = performance.now()
      const tick = (now) => {
        const k = Math.min(1, (now - start) / 650)
        pctShown = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))
        el.pct.textContent = `${pctShown}%`
        if (k < 1) pctRaf = requestAnimationFrame(tick)
      }
      pctRaf = requestAnimationFrame(tick)
    }

    function renderProgress() {
      const p = percent()
      el.fill.style.setProperty('--lead-p', `${p}%`)
      el.bar.setAttribute('aria-valuenow', String(p))
      el.bar.setAttribute(
        'aria-valuetext',
        finished ? 'Enquiry sent' : `Step ${current} of ${TOTAL}, ${p}% complete`
      )
      showPercent(p)
      el.count.textContent = finished
        ? 'Sent'
        : current === TOTAL ? `Step ${TOTAL} of ${TOTAL} · last one` : `Step ${current} of ${TOTAL}`
      form.classList.toggle('is-done', finished)

      el.dots.forEach((dot) => {
        const n = parseInt(dot.dataset.leadGoto, 10)
        const isCurrent = !finished && n === current
        dot.classList.toggle('is-current', isCurrent)
        dot.classList.toggle('is-done', finished || (!isCurrent && stepComplete(n)))
        dot.disabled = finished || isCurrent || !canReach(n)
        if (isCurrent) dot.setAttribute('aria-current', 'step')
        else dot.removeAttribute('aria-current')
      })
    }

    /* ---- Steps ---- */
    function goTo(n, opts) {
      opts = opts || {}
      n = Math.max(1, Math.min(TOTAL, n))
      clearTimeout(advanceTimer)
      const back = n < current
      const changed = n !== current
      steps.forEach((s) => {
        s.classList.toggle('is-current', parseInt(s.dataset.step, 10) === n)
        s.classList.remove('is-entering', 'is-back')
      })
      const step = steps[n - 1]
      if (changed && opts.animate !== false) {
        void step.offsetWidth // restart the entrance animation
        step.classList.add('is-entering')
        if (back) step.classList.add('is-back')
      }
      current = n
      renderProgress()
      if (opts.announce !== false) el.live.textContent = `Step ${n} of ${TOTAL}`
      if (opts.focus !== false) focusStep(step)
    }

    // After a step change the new question must not sit under the fixed nav
    // (the page's scroll-padding-top is exactly the nav's height).
    function keepFormInView() {
      const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 100
      if (form.getBoundingClientRect().top < pad - 4) {
        form.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })
      }
    }

    function focusStep(step) {
      keepFormInView()
      // On a desktop, step 3 starts with the cursor in the name box. On a
      // phone that would throw the keyboard over the question, so the
      // question itself takes focus instead.
      const target = parseInt(step.dataset.step, 10) === TOTAL && finePointer
        ? el.name
        : $('.lead__q', step)
      if (target) target.focus({ preventScroll: true })
    }

    function next() {
      const errs = stepErrors(current)
      clearErrors(FIELDS.filter((f) => STEP_OF[f] === current && f !== 'form'))
      if (Object.keys(errs).length) {
        showErrors(errs)
        return false
      }
      if (current < TOTAL) goTo(current + 1)
      return true
    }

    /* ---- Other, country picker ---- */
    function syncOther(focus) {
      const isOther = picked('service') === OTHER
      el.other.classList.toggle('is-open', isOther)
      if (!isOther) setError('service_other', '')
      if (isOther && focus) el.otherInput.focus({ preventScroll: true })
    }

    function syncCountry() {
      const c = byIso[el.country.value]
      el.face.textContent = ''
      if (c) {
        const iso = document.createElement('span')
        iso.className = 'phone__iso'
        iso.textContent = c.iso
        el.face.append(iso, `+${c.dial}`)
      } else {
        el.face.textContent = 'Code'
      }
      el.phone.placeholder = (c && c.example) || 'Phone number'
    }

    // A typed +44 / 0044 moves the picker to match, so the two never disagree.
    function followTypedCode() {
      const compact = el.phone.value.replace(/[\s().\-/]/g, '')
      let intl = null
      if (compact.charAt(0) === '+') intl = compact.slice(1)
      else if (compact.slice(0, 2) === '00') intl = compact.slice(2)
      if (!intl) return
      for (let size = 1; size <= 3; size++) {
        const c = byDial[intl.slice(0, size)]
        if (!c) continue
        const now = byIso[el.country.value]
        if (!now || now.dial !== c.dial) {
          el.country.value = c.iso
          syncCountry()
        }
        return
      }
    }

    // Start the picker on the visitor's own country when their time zone
    // says it plainly. Only on a fresh form: never over a choice they made.
    const TZ_COUNTRY = {
      'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Europe/London': 'GB',
      'Asia/Dubai': 'AE', 'America/New_York': 'US', 'America/Chicago': 'US',
      'America/Denver': 'US', 'America/Phoenix': 'US', 'America/Los_Angeles': 'US',
      'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US',
      'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA',
      'America/Winnipeg': 'CA', 'America/Halifax': 'CA', 'America/Regina': 'CA',
      'America/St_Johns': 'CA', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU',
      'Australia/Brisbane': 'AU', 'Australia/Perth': 'AU', 'Australia/Adelaide': 'AU',
      'Australia/Hobart': 'AU', 'Australia/Darwin': 'AU', 'Asia/Singapore': 'SG',
      'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA', 'Asia/Kuwait': 'KW', 'Asia/Muscat': 'OM',
      'Asia/Bahrain': 'BH', 'Asia/Karachi': 'PK', 'Asia/Dhaka': 'BD',
      'Asia/Kathmandu': 'NP', 'Asia/Katmandu': 'NP', 'Asia/Colombo': 'LK',
      'Europe/Berlin': 'DE', 'Europe/Paris': 'FR', 'Europe/Amsterdam': 'NL',
      'Europe/Dublin': 'IE', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT',
      'Europe/Zurich': 'CH', 'Europe/Stockholm': 'SE', 'Europe/Oslo': 'NO',
      'Europe/Copenhagen': 'DK', 'Europe/Warsaw': 'PL', 'Europe/Lisbon': 'PT',
      'Europe/Brussels': 'BE', 'Europe/Vienna': 'AT', 'Europe/Helsinki': 'FI',
      'Europe/Athens': 'GR', 'Europe/Prague': 'CZ', 'Europe/Bucharest': 'RO',
      'Europe/Kyiv': 'UA', 'Europe/Kiev': 'UA', 'Europe/Moscow': 'RU',
      'Europe/Istanbul': 'TR', 'Pacific/Auckland': 'NZ', 'Africa/Johannesburg': 'ZA',
      'Africa/Lagos': 'NG', 'Africa/Nairobi': 'KE', 'Africa/Cairo': 'EG',
      'Africa/Accra': 'GH', 'Asia/Jerusalem': 'IL', 'Asia/Tokyo': 'JP',
      'Asia/Hong_Kong': 'HK', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Manila': 'PH',
      'Asia/Bangkok': 'TH', 'Asia/Jakarta': 'ID', 'Asia/Seoul': 'KR',
      'Asia/Shanghai': 'CN', 'Asia/Taipei': 'TW', 'Asia/Ho_Chi_Minh': 'VN',
      'America/Sao_Paulo': 'BR', 'America/Mexico_City': 'MX',
      'America/Argentina/Buenos_Aires': 'AR', 'America/Santiago': 'CL',
      'America/Bogota': 'CO',
    }
    function guessCountry() {
      if (el.phone.value.trim() || form.querySelector('.field__error:not(.d-none)')) return
      const selected = el.country.querySelector('option[selected]')
      if (selected && selected.value !== el.country.value) return // browser-restored choice
      let tz = ''
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '' } catch (_) { return }
      const iso = TZ_COUNTRY[tz]
      if (iso && byIso[iso]) el.country.value = iso
    }

    /* ---- Events ---- */
    // Mouse and touch picks move on by themselves. Keyboard picks (Space,
    // arrow keys) also fire click events, but with no pointer just before.
    let lastPointer = 0
    let advanceTimer = 0
    const byPointer = () => Date.now() - lastPointer < 1200

    form.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.choice')) lastPointer = Date.now()
    }, true)

    form.addEventListener('click', (e) => {
      const choice = e.target.closest('.choice')
      if (!choice || finished || !byPointer()) return
      const input = $('.choice__input', choice)
      if (!input) return
      const from = current
      clearTimeout(advanceTimer)
      // A beat to see the tick land before the next question slides in.
      advanceTimer = setTimeout(() => {
        if (current !== from || !input.checked || input.value === OTHER) return
        next()
      }, 340)
    })

    form.addEventListener('change', (e) => {
      const t = e.target
      if (t.name === 'service') {
        setError('service', '')
        syncOther(byPointer())
      } else if (t.name === 'size') {
        setError('size', '')
      } else if (t === el.country) {
        syncCountry()
        setError('whatsapp', '')
      }
      renderProgress()
    })

    form.addEventListener('input', (e) => {
      const t = e.target
      if (t === el.name || t === el.phone || t === el.otherInput) {
        if (t.classList.contains('has-error')) setError(t.id, '')
        if (t === el.phone) followTypedCode()
        setError('form', '')
        renderProgress()
      }
    })

    $$('[data-lead-next]', form).forEach((b) => b.addEventListener('click', next))
    $$('[data-lead-back]', form).forEach((b) => b.addEventListener('click', () => goTo(current - 1)))
    el.dots.forEach((dot) => dot.addEventListener('click', () => {
      const n = parseInt(dot.dataset.leadGoto, 10)
      if (!finished && canReach(n)) goTo(n)
    }))

    /* ---- Send ---- */
    function setBusy(busy) {
      sending = busy
      el.submit.disabled = busy
      if (busy) el.submit.setAttribute('aria-busy', 'true')
      else el.submit.removeAttribute('aria-busy')
      if (submitLabel) submitLabel.textContent = busy ? 'Sending' : 'Send enquiry'
    }

    function showDone(data) {
      finished = true
      const first = (data && data.first_name) || ''
      el.doneTitle.textContent = first ? `Thanks, ${first}! Your enquiry is in.` : 'Thanks! Your enquiry is in.'
      el.doneText.textContent = ''
      if (data && data.whatsapp) {
        const strong = document.createElement('strong')
        strong.textContent = data.whatsapp
        el.doneText.append("I'll message you on WhatsApp at ", strong, ' soon.')
      } else {
        el.doneText.textContent = "I'll get back to you on WhatsApp soon."
      }
      el.stepsWrap.hidden = true
      el.done.hidden = false
      el.done.classList.remove('is-entering')
      void el.done.offsetWidth
      el.done.classList.add('is-entering')
      renderProgress()
      el.live.textContent = 'Enquiry sent.'
      keepFormInView()
      el.done.focus({ preventScroll: true })
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (sending || finished) return
      // Enter on steps 1-2 means "Continue", not "send half a form".
      if (current < TOTAL) {
        next()
        return
      }

      clearErrors(FIELDS)
      for (let n = 1; n <= TOTAL; n++) {
        const errs = stepErrors(n)
        if (Object.keys(errs).length) {
          if (n !== current) goTo(n, { focus: false })
          showErrors(errs)
          return
        }
      }

      setBusy(true)
      try {
        const res = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
          credentials: 'same-origin',
        })
        let data = {}
        try { data = await res.json() } catch (_) { /* not JSON */ }

        if (res.ok && data.status === 'success') {
          showDone(data)
          return
        }
        let errs = data.errors
        if (!errs || typeof errs !== 'object' || !Object.keys(errs).length) {
          const message = res.status === 403
            ? 'Your session has expired. Please refresh the page and try again.'
            : data.message || 'Something went wrong. Please try again.'
          errs = { [data.field || 'form']: message }
        }
        const step = Math.min.apply(null, Object.keys(errs).map((f) => STEP_OF[f] || TOTAL))
        if (step !== current) goTo(step, { focus: false })
        showErrors(errs)
      } catch (_) {
        showErrors({ form: 'Network error. Please check your connection and try again.' })
      } finally {
        setBusy(false)
      }
    })

    // "Send another": keep who they are, ask the project questions again.
    if (el.restart) {
      el.restart.addEventListener('click', (e) => {
        e.preventDefault()
        finished = false
        $$('.choice__input', form).forEach((r) => { r.checked = false })
        el.otherInput.value = ''
        clearErrors(FIELDS)
        syncOther(false)
        el.done.hidden = true
        el.done.classList.remove('is-entering')
        el.stepsWrap.hidden = false
        if (/[?&]sent=1/.test(window.location.search)) {
          history.replaceState(null, '', window.location.pathname + window.location.hash)
        }
        goTo(1, { animate: true })
      })
    }

    /* ---- Start ---- */
    form.classList.add('is-enhanced')
    guessCountry()
    syncCountry()
    syncOther(false)
    if (form.hasAttribute('data-lead-sent')) {
      finished = true
      steps.forEach((s) => s.classList.toggle('is-current', s.dataset.step === '1'))
      renderProgress()
    } else {
      goTo(parseInt(form.dataset.leadStep, 10) || 1, { focus: false, animate: false, announce: false })
    }
  })()

  /* Client feedback form: Django stores the testimonial. The server's
     policy also keeps links out of the designation/company fields. */
  bindAjaxForm({
    formId: 'feedbackForm',
    btnId: 'fbtn',
    fields: ['name', 'designation', 'company', 'feedback'],
    idleLabel: 'Submit feedback',
    busyLabel: 'Saving',
    screen: (v) => {
      const hit = spamPolicy.screen(v('name'), v('feedback'))
      if (!hit) return null
      return { field: hit.field === 'message' ? 'feedback' : hit.field, message: hit.message }
    },
  })

  /* ------------------------------------------------------------------
     Character counter: <span data-count-for="textareaId">0 / 1500</span>
     ------------------------------------------------------------------ */
  $$('[data-count-for]').forEach((out) => {
    const input = document.getElementById(out.dataset.countFor)
    if (!input) return
    const max = parseInt(input.getAttribute('maxlength'), 10) || 0
    const update = () => {
      const n = input.value.length
      out.textContent = max ? `${n} / ${max}` : String(n)
      out.classList.toggle('is-near', max > 0 && n >= max * 0.9 && n < max)
      out.classList.toggle('is-full', max > 0 && n >= max)
    }
    input.addEventListener('input', update)
    input.addEventListener('change', update) // programmatic fills, autofill
    input.form && input.form.addEventListener('ajaxform:success', update)
    update()
  })

  /* ------------------------------------------------------------------
     Sliders: the client testimonials, and the project cards on phones,
     tablets and touch screens. The track is a native scroll-snap row, so
     touch, trackpads and the keyboard already scroll it. This adds mouse
     dragging, keeps the active card, dots and counter in step, and
     autoplays.

     Markup: [data-slider] wraps [data-slider-track], whose [data-slide]
     children are the cards, plus optional [data-slider-dots],
     [data-slider-count], [data-slider-prev] and [data-slider-next].
       data-autoplay="5000"   ms per card (no autoplay without it)
       data-slider-label      names a card in the dot labels ("project")
       data-slider-media      a media query: the slider only runs while it
                              matches and is taken down again when it stops

     Autoplay never switches itself off. It pauses while the mouse rests
     on the cards, while a card is pressed or dragged, while keyboard
     focus is inside the slider, and while the slider or the tab is out
     of sight, then carries on from where it was. A manual move restarts
     the countdown from the new card. With reduced motion it still
     advances, as an instant cut instead of a glide.
     ------------------------------------------------------------------ */
  function initSlider(slider) {
    const track = $('[data-slider-track]', slider)
    const slides = track ? $$('[data-slide]', track) : []
    if (!track || !slides.length) return null

    const dotsWrap = $('[data-slider-dots]', slider)
    const counter = $('[data-slider-count]', slider)
    const prevBtn = $('[data-slider-prev]', slider)
    const nextBtn = $('[data-slider-next]', slider)
    const label = slider.dataset.sliderLabel || 'slide'
    const n = slides.length
    const autoMs = n > 1 ? (parseInt(slider.dataset.autoplay, 10) || 0) : 0
    const pad = (k) => String(k).padStart(2, '0')
    const wrap = (k) => ((k % n) + n) % n
    const clamp = (k) => Math.max(0, Math.min(n - 1, k))
    let index = -1

    // Everything below is undone by destroy(): listeners go with this
    // signal, observers and timers are tracked, and only the attributes
    // this script added are taken off again.
    const ctl = 'AbortController' in window ? new AbortController() : null
    const on = (target, type, fn, opts) =>
      target.addEventListener(type, fn, Object.assign({}, opts, ctl ? { signal: ctl.signal } : null))
    const observers = []
    const added = []
    const attr = (el, name, value) => {
      if (el.hasAttribute(name)) return
      el.setAttribute(name, value)
      added.push([el, name])
    }

    // Carousel semantics, unless the markup already has them.
    attr(track, 'tabindex', '0')
    attr(track, 'role', 'region')
    attr(track, 'aria-roledescription', 'carousel')
    attr(track, 'aria-label', label.charAt(0).toUpperCase() + label.slice(1) + 's')
    slides.forEach((s, i) => {
      attr(s, 'role', 'group')
      attr(s, 'aria-roledescription', 'slide')
      attr(s, 'aria-label', `${i + 1} of ${n}`)
    })

    /* Dots, one per card */
    const dots = !dotsWrap ? [] : slides.map((_, i) => {
      const dot = document.createElement('button')
      dot.type = 'button'
      dot.className = 'tslider__dot'
      dot.setAttribute('aria-label', `Show ${label} ${i + 1} of ${n}`)
      dot.appendChild(document.createElement('span'))
      dot.addEventListener('click', () => goTo(i))
      dotsWrap.appendChild(dot)
      return dot
    })

    function setActive(i) {
      if (i === index) return
      index = i
      slides.forEach((s, k) => s.classList.toggle('is-active', k === i))
      dots.forEach((d, k) => {
        d.classList.toggle('is-active', k === i)
        if (k === i) d.setAttribute('aria-current', 'true')
        else d.removeAttribute('aria-current')
      })
      if (counter) counter.textContent = `${pad(i + 1)} / ${pad(n)}`
    }

    /* Moving between cards */
    // Scroll position that puts card i in the middle of the track.
    const centreOf = (i) => slides[i].offsetLeft - (track.clientWidth - slides[i].offsetWidth) / 2
    function nearest() {
      const mid = track.scrollLeft + track.clientWidth / 2
      let best = 0
      let bestDist = Infinity
      slides.forEach((s, i) => {
        const d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid)
        if (d < bestDist) { bestDist = d; best = i }
      })
      return best
    }

    // While the slider glides itself, the centre observer below would report
    // every card it passes; it is ignored until the glide settles.
    let gliding = false
    let glideTimer = null
    function glideTo(i, instant) {
      gliding = true
      clearTimeout(glideTimer)
      glideTimer = setTimeout(() => { gliding = false }, instant ? 80 : 1200)
      track.scrollTo({ left: centreOf(i), behavior: instant || prefersReduced ? 'auto' : 'smooth' })
    }

    function goTo(i, instant) {
      i = wrap(i)
      glideTo(i, instant)
      setActive(i)
      restart()
    }

    /* Autoplay: a countdown that can be held for several reasons at once */
    const holds = new Set()
    let timer = null
    let remaining = autoMs
    let deadline = 0

    function sync() {
      if (!autoMs) return
      const run = holds.size === 0
      slider.classList.toggle('is-paused', !run)
      if (run && !timer) {
        deadline = performance.now() + remaining
        timer = setTimeout(() => { timer = null; goTo(index + 1) }, remaining)
      } else if (!run && timer) {
        clearTimeout(timer)
        timer = null
        remaining = Math.max(0, deadline - performance.now())
      }
    }

    function restart() {
      if (!autoMs) return
      clearTimeout(timer)
      timer = null
      remaining = autoMs
      // Restart the active dot's fill so it tracks the fresh countdown.
      const fill = dots[index] && dots[index].firstElementChild
      if (fill) { fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = '' }
      sync()
    }

    const hold = (reason, on) => {
      if (on) holds.add(reason)
      else holds.delete(reason)
      sync()
    }

    if (autoMs) {
      slider.style.setProperty('--auto-ms', `${autoMs}ms`)
      slider.classList.add('is-auto')
    }

    // Resting the mouse on the cards pauses, so a long one can be read.
    // Touch never pauses this way (a tap has no matching "leave").
    on(track, 'pointerenter', (e) => { if (e.pointerType === 'mouse') hold('hover', true) })
    on(track, 'pointerleave', (e) => { if (e.pointerType === 'mouse') hold('hover', false) })

    // Keyboard focus inside the slider pauses; a mouse click on an arrow
    // or dot leaves focus behind but must not.
    const keyboardFocus = (el) => { try { return el.matches(':focus-visible') } catch (_) { return false } }
    on(slider, 'focusin', (e) => hold('focus', keyboardFocus(e.target)))
    on(slider, 'focusout', (e) => { if (!slider.contains(e.relatedTarget)) hold('focus', false) })

    if (document.hidden) holds.add('tab')
    on(document, 'visibilitychange', () => hold('tab', document.hidden))

    /* Mouse drag. Touch and trackpads scroll the track natively. */
    let drag = null
    let dragging = false
    let swallowClick = false
    on(track, 'dragstart', (e) => e.preventDefault())
    on(track, 'pointerdown', (e) => {
      hold('press', true)
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      drag = { id: e.pointerId, x: e.clientX, left: track.scrollLeft, from: index }
    })
    on(track, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return
      const dx = e.clientX - drag.x
      if (!dragging) {
        if (Math.abs(dx) < 6) return
        dragging = true
        track.setPointerCapture(e.pointerId)
        track.classList.add('is-dragging')
        const sel = window.getSelection && window.getSelection()
        if (sel) sel.removeAllRanges()
      }
      track.scrollLeft = drag.left - dx
    })
    // On window, so a press released outside the track still lets go.
    function release(e) {
      hold('press', false)
      if (!drag || e.pointerId !== drag.id) return
      if (dragging) {
        const dx = e.type === 'pointerup' ? e.clientX - drag.x : 0
        let target = nearest()
        // A short flick still moves one card.
        if (target === drag.from && Math.abs(dx) > 50) target = clamp(drag.from + (dx < 0 ? 1 : -1))
        dragging = false
        swallowClick = true
        setTimeout(() => { swallowClick = false }, 0)
        goTo(target)
        // Snapping stays off until the glide lands, or it would jump first.
        setTimeout(() => { if (!dragging) track.classList.remove('is-dragging') }, prefersReduced ? 0 : 650)
      }
      drag = null
    }
    on(window, 'pointerup', release)
    on(window, 'pointercancel', release)
    // A drag that ends over a card's link must not follow it.
    on(track, 'click', (e) => {
      if (!swallowClick) return
      e.preventDefault()
      e.stopPropagation()
      swallowClick = false
    }, { capture: true })

    /* Buttons and keyboard */
    if (prevBtn) on(prevBtn, 'click', () => goTo(index - 1))
    if (nextBtn) on(nextBtn, 'click', () => goTo(index + 1))
    on(track, 'keydown', (e) => {
      const to = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: n - 1 }[e.key]
      if (to === undefined) return
      e.preventDefault()
      goTo(to)
    })

    /* Swipes and trackpad scrolls: the card under the track's centre line
       becomes active. The observer's root is shrunk to a thin strip down
       the middle, so a neighbour that is mostly visible never counts. */
    function adopt(i) {
      if (i === index) return
      setActive(i)
      restart()
    }
    if (hasIO) {
      const centre = new IntersectionObserver((entries) => {
        if (gliding || dragging) return
        entries.forEach((entry) => {
          if (entry.isIntersecting) adopt(slides.indexOf(entry.target))
        })
      }, { root: track, rootMargin: '0px -49% 0px -49%', threshold: 0 })
      slides.forEach((s) => centre.observe(s))

      // Count down only while at least a quarter of the slider is on screen.
      holds.add('offscreen')
      const seen = new IntersectionObserver(([entry]) => {
        hold('offscreen', entry.intersectionRatio < 0.25)
      }, { threshold: [0, 0.25] })
      seen.observe(slider)
      observers.push(centre, seen)
    }
    // Where scrollend exists, settle on whatever card a scroll ended on.
    on(track, 'scrollend', () => {
      gliding = false
      if (!dragging) adopt(nearest())
    })

    // Keep the active card centred when the width changes. Mobile browsers
    // fire resize as the address bar slides, so only a real width change
    // counts, and it never restarts the countdown.
    let lastWidth = track.clientWidth
    on(window, 'resize', () => {
      if (track.clientWidth === lastWidth) return
      lastWidth = track.clientWidth
      glideTo(index, true)
    })

    setActive(0)
    glideTo(0, true)
    restart()
    // The neighbours may now step back a little (scale only, never fade).
    slider.classList.add('is-ready')

    return function destroy() {
      if (ctl) ctl.abort()
      observers.forEach((o) => o.disconnect())
      clearTimeout(timer)
      clearTimeout(glideTimer)
      dots.forEach((d) => d.remove())
      slides.forEach((s) => s.classList.remove('is-active'))
      added.forEach(([el, name]) => el.removeAttribute(name))
      track.classList.remove('is-dragging')
      slider.classList.remove('is-ready', 'is-auto', 'is-paused')
      slider.style.removeProperty('--auto-ms')
      track.scrollLeft = 0
    }
  }

  ;(function sliders() {
    $$('[data-slider]').forEach((slider) => {
      const query = slider.dataset.sliderMedia
      if (!query) { initSlider(slider); return }
      // Only while the media query matches; built and taken down as the
      // window crosses it (a desktop window narrowed, a tablet rotated).
      const mq = window.matchMedia(query)
      let destroy = null
      const apply = () => {
        if (mq.matches && !destroy) destroy = initSlider(slider)
        else if (!mq.matches && destroy) { destroy(); destroy = null }
      }
      apply()
      if (mq.addEventListener) mq.addEventListener('change', apply)
      else if (mq.addListener) mq.addListener(apply)
    })
  })()

  /* ------------------------------------------------------------------
     Footer year
     ------------------------------------------------------------------ */
  ;(function footerYear() {
    const el = document.getElementById('year')
    if (el) el.textContent = new Date().getFullYear()
  })()
})()
