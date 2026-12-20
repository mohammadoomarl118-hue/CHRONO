import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { boost, IDLE_FPS, pacing } from '../renderPacing.js'
import { motion, scrollState } from '../scrollStore.js'

// Owns the frame loop of a frameloop="never" canvas. Animation stays time-based,
// so drawing fewer idle frames does not change its speed.
export default function RenderDriver({ running }) {
  const get = useThree((state) => state.get)

  useEffect(() => {
    if (!running) return undefined
    // Continue the scene clock from where it stopped, without a jump.
    const origin = performance.now() - get().clock.elapsedTime * 1000
    const seen = {}
    let frame = 0
    let previous = 0
    let drawn = 0

    const tick = (now) => {
      frame = requestAnimationFrame(tick)
      const refresh = Math.min(now - previous, 34)
      previous = now

      const { size, advance } = get()
      if (
        seen.progress !== scrollState.progress ||
        seen.reduced !== motion.reduced ||
        seen.width !== size.width ||
        seen.height !== size.height
      ) {
        seen.progress = scrollState.progress
        seen.reduced = motion.reduced
        seen.width = size.width
        seen.height = size.height
        boost()
      }

      if (now >= pacing.busyUntil) {
        if (motion.reduced) return
        // Half a refresh of slack keeps the idle cadence even on any display.
        if (now - drawn < 1000 / IDLE_FPS - refresh / 2) return
      }
      drawn = now
      advance((now - origin) / 1000)
    }

    // Input wakes the loop before its effect reaches the scene.
    const wake = () => boost()
    const drag = (event) => event.buttons && boost()
    const restore = () => boost(1000)
    const canvas = get().gl.domElement
    const options = { capture: true, passive: true }
    addEventListener('scroll', wake, options)
    addEventListener('pointerdown', wake, options)
    addEventListener('pointerup', wake, options)
    addEventListener('pointermove', drag, options)
    document.addEventListener('visibilitychange', restore)
    canvas.addEventListener('webglcontextrestored', restore)

    boost()
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', wake, options)
      removeEventListener('pointerdown', wake, options)
      removeEventListener('pointerup', wake, options)
      removeEventListener('pointermove', drag, options)
      document.removeEventListener('visibilitychange', restore)
      canvas.removeEventListener('webglcontextrestored', restore)
    }
  }, [running, get])

  return null
}
