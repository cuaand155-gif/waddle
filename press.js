// Apple-style press for buttons, chips, tabs and icon buttons (v2).
// While a finger, mouse button or Space/Enter is held, the control grows a little;
// on release it springs back. Drives the CSS `scale` property with the Web Animations API,
// so it never changes the app's own CSS transitions or `transform`.
// Import once at app start: import './press/press.js'
const SELECTOR = 'button, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [data-press]'
const NOT = '.no-press, [data-no-press], [aria-disabled="true"]'
const GROW_MS = 120          // press: quick, ease-out
const RELEASE_MS = 380       // release: soft spring (overshoot curve)
const RELEASE_EASE = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
const MAX_GROW = 0.03        // up to 3%, less on wide controls
const SLACK = 8              // px: finger may sit this far outside before the press lets go
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')

function control(target) {
  if (!(target instanceof Element)) return null
  const el = target.closest(SELECTOR)
  if (!el || el.closest(NOT) || el.disabled) return null
  // Card-like <button>s (block content or very tall) are left out; mark them .no-press to be explicit.
  if (el.tagName === 'BUTTON' && !el.hasAttribute('data-press')) {
    if (el.querySelector('div, p, ul, ol, section, article, h1, h2, h3, h4') || el.offsetHeight > 120) return null
  }
  return el
}

const anims = new WeakMap()   // element -> its running grow animation
const base = new WeakMap()    // element -> { rect, target } captured at press start

function grow(el) {
  if (reduce.matches) return
  const w = el.getBoundingClientRect().width || 1
  const target = 1 + Math.min(MAX_GROW, 4 / w)   // about 2px growth per side at most
  base.set(el, { rect: el.getBoundingClientRect(), target })
  anims.get(el)?.cancel()
  const a = el.animate([{ scale: '1' }, { scale: String(target) }],
    { duration: GROW_MS, easing: 'ease-out', fill: 'forwards' })
  anims.set(el, a)
}

function shrink(el) {
  if (reduce.matches) return
  const prev = anims.get(el)
  const from = base.get(el)?.target ?? 1
  const run = () => {
    prev?.cancel()
    el.animate([{ scale: String(from) }, { scale: '1' }],
      { duration: RELEASE_MS, easing: RELEASE_EASE, fill: 'none' })
    anims.delete(el)
  }
  // A quick tap: let the growth finish first, so the press is always visible. The click itself is not delayed.
  if (prev && prev.playState === 'running') prev.finished.then(run, run)
  else run()
}

let held = null            // element being pressed
let inside = true
let keyHeld = null

function release() {
  if (held) shrink(held)
  held = null
}

document.addEventListener('pointerdown', (e) => {
  if (e.button > 0 || !e.isPrimary) return
  const el = control(e.target)
  if (!el) return
  release()
  held = el
  inside = true
  grow(el)
}, { capture: true, passive: true })

document.addEventListener('pointermove', (e) => {
  if (!held) return
  const b = base.get(held)?.rect
  if (!b) return
  const near = e.clientX >= b.left - SLACK && e.clientX <= b.right + SLACK
    && e.clientY >= b.top - SLACK && e.clientY <= b.bottom + SLACK
  if (near && !inside) { inside = true; grow(held) }
  else if (!near && inside) { inside = false; shrink(held) }
}, { capture: true, passive: true })

document.addEventListener('pointerup', release, { capture: true, passive: true })
document.addEventListener('pointercancel', release, { capture: true, passive: true })
document.addEventListener('dragstart', release, { capture: true, passive: true })
window.addEventListener('blur', () => { release(); if (keyHeld) { shrink(keyHeld); keyHeld = null } })

// Keyboard: Space or Enter on a focused control shows the same press.
document.addEventListener('keydown', (e) => {
  if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return
  const el = control(e.target)
  if (!el || keyHeld) return
  keyHeld = el
  grow(el)
}, { capture: true, passive: true })

document.addEventListener('keyup', (e) => {
  if (!keyHeld || (e.key !== ' ' && e.key !== 'Enter')) return
  shrink(keyHeld)
  keyHeld = null
}, { capture: true, passive: true })
