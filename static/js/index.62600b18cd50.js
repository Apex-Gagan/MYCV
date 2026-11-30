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
     Reveal on scroll
     ------------------------------------------------------------------ */
  ;(function reveal() {
    // data-reveal            fade and rise (data-reveal="mask" rises out of a clip)
    // data-reveal-stagger=N  reveal each child N ms after the previous one
    const singles = $$('[data-reveal]')
    const groups = $$('[data-reveal-stagger]')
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

    return { screen }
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

  /* Contact form (home page): Django emails the lead, nothing is stored. */
  bindAjaxForm({
    formId: 'contactForm',
    btnId: 'cbtn',
    fields: ['name', 'email', 'message'],
    idleLabel: 'Send message',
    busyLabel: 'Sending',
    screen: (v) => spamPolicy.screen(v('name'), v('message')),
  })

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
     Testimonial slider. The track is a native scroll-snap row, so touch,
     wheel and trackpad already work; this syncs the active card, the
     dots and the counter from an IntersectionObserver, drives the arrow
     buttons and keyboard, and autoplays until the visitor takes over.
     ------------------------------------------------------------------ */
  ;(function testimonialSlider() {
    const slider = $('[data-slider]')
    if (!slider) return
    const track = $('[data-slider-track]', slider)
    const slides = track ? $$('[data-slide]', track) : []
    if (!track || !slides.length) return

    const dotsWrap = $('[data-slider-dots]', slider)
    const counter = $('[data-slider-count]', slider)
    const prevBtn = $('[data-slider-prev]', slider)
    const nextBtn = $('[data-slider-next]', slider)
    const autoMs = prefersReduced ? 0 : (parseInt(slider.dataset.autoplay, 10) || 0)
    if (autoMs) slider.style.setProperty('--auto-ms', `${autoMs}ms`)

    const pad = (n) => String(n).padStart(2, '0')
    let index = 0
    let timer = null
    let userTookOver = false
    let inView = false

    const dots = slides.map((_, i) => {
      if (!dotsWrap) return null
      const dot = document.createElement('button')
      dot.type = 'button'
      dot.className = 'tslider__dot'
      dot.setAttribute('role', 'tab')
      dot.setAttribute('aria-label', `Go to testimonial ${i + 1} of ${slides.length}`)
      dot.appendChild(document.createElement('span'))
      dot.addEventListener('click', () => { takeOver(); goTo(i) })
      dotsWrap.appendChild(dot)
      return dot
    })

    function setActive(i) {
      index = i
      slides.forEach((s, k) => s.classList.toggle('is-active', k === i))
      dots.forEach((d, k) => {
        if (!d) return
        d.classList.toggle('is-active', k === i)
        d.setAttribute('aria-selected', k === i ? 'true' : 'false')
        // Restart the fill animation on the newly active dot.
        const fill = d.firstElementChild
        if (fill && k === i) { fill.style.animation = 'none'; void fill.offsetWidth; fill.style.animation = '' }
      })
      if (counter) counter.textContent = `${pad(i + 1)} / ${pad(slides.length)}`
    }

    function goTo(i, instant) {
      const n = slides.length
      i = ((i % n) + n) % n
      const slide = slides[i]
      const left = slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2
      track.scrollTo({ left, behavior: instant || prefersReduced ? 'auto' : 'smooth' })
      setActive(i)
    }

    /* Autoplay */
    function start() {
      if (!autoMs || userTookOver || !inView || slides.length < 2 || timer) return
      timer = setInterval(() => { if (!document.hidden) goTo(index + 1) }, autoMs)
      slider.classList.add('is-auto')
      setActive(index)
    }
    function stop() {
      if (timer) clearInterval(timer)
      timer = null
      slider.classList.remove('is-auto')
    }
    function takeOver() { userTookOver = true; stop() }

    slider.addEventListener('mouseenter', stop)
    slider.addEventListener('mouseleave', start)
    slider.addEventListener('focusin', stop)
    slider.addEventListener('focusout', (e) => { if (!slider.contains(e.relatedTarget)) start() })
    // A finger or wheel on the track means the visitor is driving now.
    track.addEventListener('pointerdown', takeOver, { passive: true })
    track.addEventListener('wheel', takeOver, { passive: true })
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start() })

    /* Buttons and keyboard */
    if (prevBtn) prevBtn.addEventListener('click', () => { takeOver(); goTo(index - 1) })
    if (nextBtn) nextBtn.addEventListener('click', () => { takeOver(); goTo(index + 1) })
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); takeOver(); goTo(index + 1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); takeOver(); goTo(index - 1) }
      if (e.key === 'Home') { e.preventDefault(); takeOver(); goTo(0) }
      if (e.key === 'End') { e.preventDefault(); takeOver(); goTo(slides.length - 1) }
    })

    /* Whichever card is centred in the track is the active one. */
    if (hasIO) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const i = slides.indexOf(entry.target)
            if (i > -1 && i !== index) setActive(i)
          }
        })
      }, { root: track, threshold: [0.6] })
      slides.forEach((s) => io.observe(s))

      // Only autoplay while the slider itself is on screen.
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting
        if (inView) start(); else stop()
      }, { threshold: 0.3 }).observe(slider)
    } else {
      inView = true
      start()
    }

    // Some browsers restore scroll positions; make the state match the DOM.
    goTo(0, true)
    window.addEventListener('resize', () => goTo(index, true))
    // From here on the CSS may dim the cards that are not active.
    slider.classList.add('is-ready')
  })()

  /* ------------------------------------------------------------------
     Footer year
     ------------------------------------------------------------------ */
  ;(function footerYear() {
    const el = document.getElementById('year')
    if (el) el.textContent = new Date().getFullYear()
  })()
})()
