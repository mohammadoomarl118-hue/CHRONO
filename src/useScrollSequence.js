import { useEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { FOLLOW, motion, scrollState } from './scrollStore.js'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true }) // mobile URL bar

const ramp = gsap.utils.clamp(0, 1)
const fade = (p, from, to) => ramp((p - from) / (to - from))

// What each overlay shows when the page rests at scroll position p.
const LAYERS = ['intro', 'second', 'third', 'last', 'top']
const TEXTS = ['intro', 'second', 'third', 'last']
function goals(p, out) {
  out.intro = 1 - fade(p, 0.02, 0.13)
  out.second = fade(p, 0.22, 0.3) * (1 - fade(p, 0.42, 0.49))
  out.third = fade(p, 0.53, 0.6) * (1 - fade(p, 0.75, 0.82))
  out.last = fade(p, 0.88, 0.95)
  out.top = fade(p, 0.08, 0.2) * (1 - fade(p, 0.88, 0.94))
  return out
}

// Drives the camera and the text overlays from page scroll. The overlays ease
// towards what the scroll position shows with the same critically damped
// follow as the camera, so they arrive together: a chapter the camera skips on
// a long jump is never shown on the way, while slow scrolling fades exactly as
// the scroll position says. All writes go straight to the DOM or a plain
// object, so React never re-renders.
export default function useScrollSequence(ref) {
  useEffect(() => {
    const root = ref.current
    const q = gsap.utils.selector(root)
    const [intro] = q('.intro-layer')
    const [stage] = q('.hero__stage')
    const [topVeil] = q('.veil--top')
    const [textVeil] = q('.veil--text')
    const chapters = q('.chapter')

    const show = (el, v) => {
      el.style.opacity = v
      el.style.transform = `translateY(${motion.reduced ? 0 : (1 - v) * 16}px)`
    }
    // Texts give way to each other: each is dimmed by how much the others
    // show, so after a quick reversal one chapter fades out before the next
    // fades in rather than both overlapping. In normal scrolling no two texts
    // are ever visible together, and this changes nothing.
    const seen = {}
    const draw = (s) => {
      for (const k of TEXTS) seen[k] = ramp(s[k]) // the follow may overshoot a hair
      const v = (k) => {
        let x = seen[k]
        for (const j of TEXTS) if (j !== k) x *= (1 - seen[j]) ** 4
        return x
      }
      const second = v('second')
      const third = v('third')
      intro.style.opacity = v('intro')
      show(chapters[0], second)
      show(chapters[1], third)
      show(chapters[2], v('last'))
      topVeil.style.opacity = ramp(s.top)
      textVeil.style.opacity = Math.max(second, third) * 0.92
    }

    const goal = {}
    const shown = {}
    const speed = {}
    let ready = false
    let moving = false

    const step = (time, deltaTime) => {
      const dt = Math.min(deltaTime / 1000, 0.1)
      const decay = Math.exp(-FOLLOW * dt)
      let rest = true
      for (const k of LAYERS) {
        const off = shown[k] - goal[k]
        const kick = (speed[k] + FOLLOW * off) * dt
        speed[k] = (speed[k] - FOLLOW * kick) * decay
        shown[k] = goal[k] + (off + kick) * decay
        if (Math.abs(shown[k] - goal[k]) > 1e-3 || Math.abs(speed[k]) > 1e-2) rest = false
      }
      if (rest) {
        for (const k of LAYERS) (shown[k] = goal[k]), (speed[k] = 0)
        gsap.ticker.remove(step)
        moving = false
      }
      draw(shown)
    }

    const update = (p) => {
      scrollState.progress = p
      scrollState.target = p
      stage.classList.toggle('is-locked', p > 0.03 && p < 0.95)
      goals(p, goal)
      if (!ready || performance.now() < motion.cutUntil) {
        for (const k of LAYERS) (shown[k] = goal[k]), (speed[k] = 0)
        ready = true
        if (moving) gsap.ticker.remove(step)
        moving = false
        draw(shown)
      } else if (!moving) {
        moving = true
        gsap.ticker.add(step)
      }
    }

    const ctx = gsap.context(() => {
      const trigger = { trigger: root, start: 'top top', end: 'bottom bottom' }
      ScrollTrigger.create({
        ...trigger,
        onUpdate: (self) => update(self.progress),
        onRefresh: (self) => update(self.progress),
      })
    }, root)

    // Re-measure once the new layout is in place: the window resize event alone
    // can leave the scroll range based on the previous section height.
    const observer = new ResizeObserver(() => ScrollTrigger.refresh())
    observer.observe(root)

    return () => {
      observer.disconnect()
      gsap.ticker.remove(step)
      ctx.revert()
    }
  }, [ref])
}
