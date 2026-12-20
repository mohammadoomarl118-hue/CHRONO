import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Euler, MathUtils, Vector3 } from 'three'
import { CHANNELS, makePath } from './cameraPath.js'
import { boost } from '../renderPacing.js'
import { FOLLOW, motion, scrollState } from '../scrollStore.js'

const { degToRad } = MathUtils

// How quickly the shot catches up with the scroll position: a critically damped
// spring on the shot's own numbers (angles, log distance, framing), never on
// scroll progress. A long or sudden scroll is then one eased move straight to
// the new shot instead of a rush through every scene on the way; slow
// scrolling tracks the path as before, and at rest the shot is exact.
// The rate is FOLLOW, shared with the text overlays so both arrive together.
// p, the followed progress, only sets how much the watch breathes.
const FOLLOWED = [...CHANNELS, 'p']

// Owns the watch's pose as well as the camera, so both come from the same
// numbers in the same frame: the target turns with the watch exactly.
export default function CameraRig() {
  const last = useRef({})
  const turn = useRef({ euler: new Euler(0, 0, 0, 'YXZ'), target: new Vector3() })
  const follow = useRef({ shot: { distance: 1 }, speed: {}, moving: false, ready: false })

  useFrame(({ camera, size, clock }, delta) => {
    const { target: aim } = scrollState
    const { width, height } = size
    const aspect = width / height
    const cache = last.current
    // The path only changes with the screen shape; the sample only with scroll.
    if (cache.width !== width || cache.height !== height) {
      cache.sample = makePath(aspect, Math.tan(degToRad(camera.fov / 2)))
      cache.width = width
      cache.height = height
      cache.aim = undefined
      follow.current.ready = false // a new screen shape is framed at once
    }
    const f = follow.current
    if (cache.aim !== aim) {
      cache.goal = cache.sample(aim)
      cache.goal.p = aim
      cache.aim = aim
      f.moving = true
    }
    const { goal } = cache
    const { shot, speed } = f
    const changed = f.moving
    if (changed) {
      if (!f.ready || performance.now() < motion.cutUntil) {
        for (const c of FOLLOWED) (shot[c] = goal[c]), (speed[c] = 0)
        f.ready = true
        f.moving = false
      } else {
        // Exact critically damped step, stable for any frame time. Reduced
        // motion draws no idle frames, so its first delta can span seconds.
        const dt = Math.min(delta, motion.reduced ? 1 / 30 : 0.1)
        const decay = Math.exp(-FOLLOW * dt)
        let rest = true
        for (const c of FOLLOWED) {
          const off = shot[c] - goal[c]
          const kick = (speed[c] + FOLLOW * off) * dt
          speed[c] = (speed[c] - FOLLOW * kick) * decay
          shot[c] = goal[c] + (off + kick) * decay
          if (Math.abs(shot[c] - goal[c]) > 1e-4 || Math.abs(speed[c]) > 1e-3) rest = false
        }
        if (rest) for (const c of FOLLOWED) (shot[c] = goal[c]), (speed[c] = 0)
        f.moving = !rest
        boost() // keep the full frame rate until the shot has arrived
      }
      shot.distance = Math.exp(shot.dist)
    }

    // Gentle breathing that never stops (quieter in close-up), on top of the
    // keyed turn. Reduced motion keeps the keyed pose and drops the sway.
    const live = motion.reduced ? 0 : 1
    const t = clock.elapsedTime
    const close =
      MathUtils.smoothstep(shot.p, 0, 0.3) *
      (1 - MathUtils.smoothstep(shot.p, 0.75, 1))
    const sway = Math.sin(t * 0.35) * MathUtils.lerp(0.18, 0.06, close)
    const intro = scrollState.intro
    scrollState.yaw = MathUtils.lerp(-0.9, 0, intro) + shot.yaw + sway * live
    scrollState.pitch = shot.pitch
    scrollState.roll = shot.roll

    // Orbiting the target (not lerping positions) never cuts through the watch.
    const az = degToRad(shot.az)
    const el = degToRad(shot.el)
    const { euler, target } = turn.current
    euler.set(scrollState.pitch, scrollState.yaw, scrollState.roll)
    target.set(shot.x, shot.y, shot.z).applyEuler(euler)

    camera.position.set(
      target.x + shot.distance * Math.cos(el) * Math.sin(az),
      target.y + shot.distance * Math.sin(el),
      target.z + shot.distance * Math.cos(el) * Math.cos(az),
    )
    camera.lookAt(target)

    if (!changed) return
    // Landscape: move the watch right. Portrait: move it up.
    const side = aspect > 1 ? shot.shift * 0.19 : 0
    const lift = (aspect > 1 ? 0 : shot.shift * 0.12) - shot.drop * 0.5
    camera.setViewOffset(width, height, -side * width, lift * height, width, height)
  })
  return null
}
