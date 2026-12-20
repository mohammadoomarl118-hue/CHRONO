// Closes the asset's flat, straight strap into a buckled oval behind the case.
// Leather is wrapped along a path by arc length, so it is not stretched along
// its length. Buckle, pin and keepers are moved as rigid pieces. Vertex
// positions change in memory only: no geometry is added and the file is as is.

// All lengths are model units (the case is about 4 across).
const LUG = 2.4 // where the strap leaves the lugs
const MID = 0.3 // mid height of the leather
const HALF_HEIGHT = 3.3 // oval: half its height on screen
const WIDEST = 2.5 // oval: how far behind the lugs it is widest
// Where the buckle pin and the tail hole it goes through sit on the flat model.
const PIN = 10.2
const HOLE = 9.6
const LAYER = 0.23 // the tail rides this far outside the buckle half
const KEEPER_TOP = 0.54 // outer face of a keeper around one layer of leather

// Path length from lug to lug: the pin and the hole must land on each other.
const TOTAL = PIN - LUG + (HOLE - LUG)

// Half the oval, lug to the back: two elliptical quarters, measured by length.
function halfPath(depth) {
  const a = HALF_HEIGHT - LUG
  const points = []
  const add = (u, v) => {
    const last = points.at(-1)
    const s = last ? last.s + Math.hypot(u - last.u, v - last.v) : 0
    points.push({ s, u, v })
  }
  for (let i = 0; i <= 200; i++) {
    const t = (i / 200) * (Math.PI / 2)
    add(LUG + a * Math.sin(t), -WIDEST * (1 - Math.cos(t)))
  }
  for (let i = 1; i <= 300; i++) {
    const t = (i / 300) * (Math.PI / 2)
    add(HALF_HEIGHT * Math.cos(t), -WIDEST - (depth - WIDEST) * Math.sin(t))
  }
  return points
}

// Pick the oval's depth so half of it is exactly half the strap path.
function solve() {
  let lo = WIDEST + 0.1
  let hi = WIDEST + 8
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (halfPath(mid).at(-1).s > TOTAL / 2) hi = mid
    else lo = mid
  }
  return halfPath(lo)
}

const path = solve()

// Point and direction at length s from one lug; past the back it mirrors.
function frame(s) {
  const mirrored = s > TOTAL / 2
  const q = Math.max(0, mirrored ? TOTAL - s : s)
  let lo = 0
  let hi = path.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (path[mid].s > q) hi = mid
    else lo = mid
  }
  const p = path[lo]
  const n = path[hi]
  const length = n.s - p.s || 1
  const t = (q - p.s) / length
  const tu = (n.u - p.u) / length
  const tv = (n.v - p.v) / length
  return {
    u: (p.u + (n.u - p.u) * t) * (mirrored ? -1 : 1),
    v: p.v + (n.v - p.v) * t,
    tu,
    tv: mirrored ? -tv : tv,
  }
}

// Which connected piece each vertex belongs to (UV seams welded by position).
function pieces(geometry) {
  const { position } = geometry.attributes
  const index = geometry.index
  const ids = new Map()
  const of = new Int32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`
    if (!ids.has(key)) ids.set(key, ids.size)
    of[i] = ids.get(key)
  }
  const parent = Int32Array.from({ length: ids.size }, (_, i) => i)
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]]
    return x
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = find(of[index.getX(i)])
    parent[find(of[index.getX(i + 1)])] = a
    parent[find(of[index.getX(i + 2)])] = a
  }
  return of.map(find)
}

const smooth = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

export function closeStrap(geometry, cx) {
  const { position, normal, tangent } = geometry.attributes
  const piece = pieces(geometry)
  // Each piece's extent along the strap (x) and in height (y).
  const ranges = new Map()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) - cx
    const y = position.getY(i)
    const r = ranges.get(piece[i]) ?? [x, x, y, y]
    ranges.set(piece[i], [
      Math.min(r[0], x),
      Math.max(r[1], x),
      Math.min(r[2], y),
      Math.max(r[3], y),
    ])
  }
  for (let i = 0; i < position.count; i++) {
    const dx = position.getX(i) - cx
    const d = Math.abs(dx)
    if (d <= LUG) continue
    const side = Math.sign(dx)
    const [from, to, low, high] = ranges.get(piece[i])
    // Short pieces out on the buckle half are hardware and keepers.
    const rigid = from > 8 && to - from < 2
    // Buckle and pin (the long pieces near the end) share one anchor.
    const anchor = !rigid ? d : to > 10 ? PIN : (from + to) / 2
    // The tail lies over the buckle half. A keeper's outer face moves out past
    // it, so the ring opens to hold both layers.
    const lift =
      side < 0
        ? LAYER * smooth(4.2, 6.2, d - LUG)
        : rigid && to < 10 && position.getY(i) > (low + high) / 2
          ? KEEPER_TOP + LAYER - high
          : 0
    const f = frame(anchor - LUG)
    const nu = -f.tv // outward normal of the path
    const nv = f.tu
    const along = d - anchor
    const height = position.getY(i) - MID + lift
    position.setX(i, cx + side * (f.u + f.tu * along + nu * height))
    position.setY(i, MID + f.v + f.tv * along + nv * height)
    for (const attribute of [normal, tangent]) {
      if (!attribute) continue
      const a = attribute.getX(i) * side
      const b = attribute.getY(i)
      attribute.setX(i, side * (a * f.tu + b * nu))
      attribute.setY(i, a * f.tv + b * nv)
    }
  }
  position.needsUpdate = true
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
}
