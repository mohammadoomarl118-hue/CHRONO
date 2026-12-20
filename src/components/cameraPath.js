// One continuous camera and watch path through the four scenes. A monotone
// cubic spline carries velocity through each key (no stop-and-go) without
// overshooting. Keys that repeat a value make the move ease out and in, so
// each scene holds still for its text and the travel between scenes is quick.
//
// Everything here is plain numbers evaluated once per scroll change.

// Dial centre in world units, measured from the model's front crystal.
const DIAL = [-0.03, -0.04, 0.9]
const CENTER = [0, 0, 0]
const HERO_DISTANCE = Math.hypot(3.1, 1.5, 4.3)
const dial = (x = 0, y = 0, z = 0) => [DIAL[0] + x, DIAL[1] + y, DIAL[2] + z]

// Per key:
//   az / el     camera orbit around the target, degrees
//   fit         half-height of world to frame (close-ups), or
//   full        multiple of the hero distance
//   t           target, in the watch's own frame (it turns with the watch)
//   shift       room for text beside the watch (0 none, 1 full)
//   drop        move the picture down, to keep a big watch clear of the header
//   yaw/pitch/roll   how the watch itself is turned, radians
//   narrow      overrides on portrait screens
const KEYS = [
  // I. Signature: the whole watch, settling.
  { p: 0, az: 35.8, el: 15.8, full: 1, t: CENTER, shift: 0 },
  { p: 0.08, az: 31, el: 14, full: 0.95, t: CENTER, shift: 0, yaw: 0.05 },
  // Reveal the crown and the thickness of the case from the right.
  { p: 0.17, az: 64, el: 7, fit: 0.8, t: dial(0.32, 0, -0.1), shift: 0.5, yaw: 0.12, narrow: { fit: 0.95, az: 52 } },
  // II. Precision: look down onto the dial, then drift down it.
  { p: 0.28, az: 24, el: 25, fit: 0.92, t: dial(0, 0.1, 0), shift: 1, roll: -0.03 },
  { p: 0.34, az: 20, el: 23, fit: 0.88, t: dial(0, 0.06, 0), shift: 1, roll: -0.025 },
  { p: 0.43, az: 7, el: 17, fit: 0.66, t: dial(0, -0.08, 0), shift: 1, roll: 0.01 },
  // Slip round to a low raking view along the left of the case, well to the
  // right of the text column.
  { p: 0.525, az: -30, el: 5, fit: 0.95, t: dial(-0.2, -0.04, 0), shift: 1.4, yaw: 0.08, pitch: -0.03, narrow: { az: -24, fit: 1.1 } },
  // III. Mechanical soul: macro of the hands and the name on the dial.
  { p: 0.61, az: -14, el: 12, fit: 0.6, t: dial(0, 0.1, 0), shift: 1.1, drop: 0.05, roll: 0.02, narrow: { fit: 0.66 } },
  { p: 0.66, az: -8, el: 11, fit: 0.58, t: dial(0.02, 0.08, 0), shift: 1.1, drop: 0.05, narrow: { fit: 0.64 } },
  { p: 0.75, az: 24, el: 9.5, fit: 0.74, t: dial(0.12, 0.02, 0), shift: 1.2, drop: 0.07, yaw: 0.3, narrow: { fit: 0.7 } },
  { p: 0.8, az: 36, el: 9, fit: 0.68, t: dial(0.3, 0, 0), shift: 1.0, drop: 0.07, yaw: 0.12, narrow: { fit: 0.7 } },
  // No text here: the crown, large and alone.
  { p: 0.84, az: 48, el: 6, fit: 0.6, t: dial(0.5, -0.03, 0), shift: 0.7, drop: 0.07, yaw: -0.05, narrow: { fit: 0.55, az: 48, shift: 0.3 } },
  // Reveal the strap loop and the buckle from the side.
  { p: 0.89, az: 76, el: 14, full: 0.9, t: [0, 0, 0.18], shift: 0.1, yaw: -0.05, narrow: { full: 1.15, az: 66 } },
  // IV. The complete watch: back to a calm three-quarter view.
  { p: 0.95, az: 50, el: 13, full: 1.04, t: CENTER, shift: 0 },
  { p: 1, az: 30, el: 13, full: 1.12, t: CENTER, shift: 0, yaw: 0.04 },
]

export const CHANNELS = ['az', 'el', 'dist', 'x', 'y', 'z', 'shift', 'drop', 'yaw', 'pitch', 'roll']
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function distanceFor(key, aspect, tanHalfFov) {
  // Landscape close-ups must also clear the text column on the left.
  const usable = aspect > 1 ? aspect * 0.62 : aspect
  if (key.fit) return key.fit / (tanHalfFov * Math.min(1, usable))
  const d = aspect < 0.8 ? 1.75 : aspect < 1.2 ? 1.35 : aspect < 1.6 ? 1.15 : 1
  return HERO_DISTANCE * d * key.full
}

function values(key, aspect, tanHalfFov) {
  const v = (k) => [
    k.az,
    k.el,
    Math.log(distanceFor(k, aspect, tanHalfFov)),
    k.t[0],
    k.t[1],
    k.t[2],
    k.shift,
    k.drop ?? 0,
    k.yaw ?? 0,
    k.pitch ?? 0,
    k.roll ?? 0,
  ]
  const wide = v(key)
  if (!key.narrow) return wide
  // Portrait screens blend towards their own framing; in between, a mix.
  const w = smooth(1.1, 0.7, aspect)
  const narrow = v({ ...key, ...key.narrow })
  return wide.map((x, i) => x + (narrow[i] - x) * w)
}

// Tangents that keep each channel monotone between keys.
function tangents(column) {
  const n = KEYS.length
  const slope = (i) => (column[i + 1] - column[i]) / (KEYS[i + 1].p - KEYS[i].p)
  return column.map((_, i) => {
    if (i === 0) return slope(0)
    if (i === n - 1) return slope(i - 1) * 0.5
    const a = slope(i - 1)
    const b = slope(i)
    if (a * b <= 0) return 0
    const h0 = KEYS[i].p - KEYS[i - 1].p
    const h1 = KEYS[i + 1].p - KEYS[i].p
    const w0 = 2 * h1 + h0
    const w1 = h1 + 2 * h0
    return (w0 + w1) / (w0 / a + w1 / b)
  })
}

// Prepared once per screen shape; sample() then allocates nothing.
export function makePath(aspect, tanHalfFov) {
  const rows = KEYS.map((k) => values(k, aspect, tanHalfFov))
  const columns = CHANNELS.map((_, c) => rows.map((r) => r[c]))
  const slopes = columns.map(tangents)
  const out = {}

  return function sample(progress) {
    const p = Math.min(1, Math.max(0, progress))
    let i = 0
    while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++
    const h = KEYS[i + 1].p - KEYS[i].p
    const t = (p - KEYS[i].p) / h
    const t2 = t * t
    const t3 = t2 * t
    const h00 = 2 * t3 - 3 * t2 + 1
    const h10 = t3 - 2 * t2 + t
    const h01 = -2 * t3 + 3 * t2
    const h11 = t3 - t2
    for (let c = 0; c < CHANNELS.length; c++) {
      const y = columns[c]
      const m = slopes[c]
      out[CHANNELS[c]] =
        h00 * y[i] + h10 * h * m[i] + h01 * y[i + 1] + h11 * h * m[i + 1]
    }
    out.distance = Math.exp(out.dist)
    return out
  }
}
