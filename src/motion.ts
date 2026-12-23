// Motion: blocks rise into place as they scroll into view, and the header gains a shadow once the page scrolls.
// Everything here is progressive: the prerendered HTML is fully visible without JavaScript, and nothing moves for
// readers who ask for reduced motion. Only blocks still below the fold are hidden, so nothing on screen flickers.

import type { Router } from 'vue-router'

// The blocks that reveal: section headings and the items of lists and grids, so a grid fills in one card at a time.
const SELECTOR = [
  'main section .h-head',
  'main section .h-label',
  'main section .h-split-title',
  'main section .h-questions > li',
  'main section .h-grid3 > *',
  'main section .h-grid2 > *',
  'main section .h-rows > div',
  'main section .h-cta .wrap > *',
  'main .h-latest > .wrap',
  'main .post-list > li',
  'main .post-body img',
  'main section .section-head',
  'main section .section-mark',
  // Post headings are scroll targets. Moving them would offset jumps from the contents.
  'main section h2:not(.post-body h2)',
  'main section .lede',
  'main section .card',
  'main section article',
  'main section li.folio',
  'main section figure',
  'main section .series > *',
  'main section .principles > *',
].join(',')

let observer: IntersectionObserver | null = null

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function scan() {
  observer?.disconnect()
  if (reducedMotion() || !('IntersectionObserver' in window)) return

  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        observer?.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  )

  const fold = window.innerHeight
  const seen = new Set<Element>()
  // Siblings that enter together are staggered, so a row of cards arrives left to right.
  const stagger = new Map<Element | null, number>()

  for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
    // A block inside another revealing block moves with its parent.
    if ([...seen].some((s) => s.contains(el))) continue
    if (el.closest('.h-hero, .page-hero, .hero')) continue
    seen.add(el)
    if (el.classList.contains('is-in')) continue
    const rect = el.getBoundingClientRect()
    // A block taller than the screen, such as the whitepaper, may never have enough of itself in view to
    // pass the observer's threshold, so it is never hidden.
    if (rect.top < fold || rect.height > fold) {
      // A language switch can reuse a block that was previously below the fold.
      if (el.classList.contains('reveal')) el.classList.add('is-in')
      continue
    }

    const index = stagger.get(el.parentElement) ?? 0
    stagger.set(el.parentElement, index + 1)
    el.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 70}ms`)
    el.classList.add('reveal')
    observer.observe(el)
  }
}

function watchHeader() {
  const header = document.querySelector('.site-header')
  if (!header) return
  let ticking = false
  const update = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 8)
    ticking = false
  }
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) requestAnimationFrame(update)
      ticking = true
    },
    { passive: true },
  )
  update()
}

export function installMotion(router: Router) {
  watchHeader()
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', scan)
  // After the first paint, then after every navigation once the new page is in the DOM.
  requestAnimationFrame(scan)
  router.afterEach((to, from) => {
    if (to.path === from.path) return
    requestAnimationFrame(() => requestAnimationFrame(scan))
  })
}
