// Shared between the DOM (written by ScrollTrigger) and the 3D scene (read every
// frame). A plain object, so scrolling never causes a React re-render.
// How quickly the camera and the text overlays catch up with the scroll
// position: the rate, in rad/s, of one shared critically damped follow.
export const FOLLOW = 10

export const scrollState = {
  // The scroll position (0..1); target is the same value, read by the camera.
  progress: 0,
  target: 0,
  // The watch's pose, written by the camera rig and applied by the watch.
  yaw: 0,
  pitch: 0,
  roll: 0,
  // Eased 0..1 progress of the opening turn, written by the watch.
  intro: 0,
}

// Reduced motion follows the system setting (prefers-reduced-motion). The camera
// still follows scrolling; what stops is motion nobody asked for: the idle sway,
// the opening turn, sliding text and CSS animations.
const preference = window.matchMedia('(prefers-reduced-motion: reduce)')

export const motion = { reduced: preference.matches, cutUntil: 0 }

preference.addEventListener('change', (event) => {
  motion.reduced = event.matches
})

// With reduced motion, a header link cuts straight to its shot instead of
// flying there. The scroll it causes arrives within the next few frames.
export function cut() {
  if (motion.reduced) motion.cutUntil = performance.now() + 250
}

// A reduced-motion visitor starts with the opening turn already done.
scrollState.intro = motion.reduced ? 1 : 0
