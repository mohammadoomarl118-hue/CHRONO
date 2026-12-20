// How often the 3D scene is drawn: every refresh while something is being driven
// (scroll, drag, intro, resize), IDLE_FPS while only the slow idle sway moves,
// and not at all when the picture cannot change (reduced motion, at rest).
export const IDLE_FPS = 30

export const pacing = { busyUntil: 0 }

export function boost(ms = 250) {
  pacing.busyUntil = Math.max(pacing.busyUntil, performance.now() + ms)
}
