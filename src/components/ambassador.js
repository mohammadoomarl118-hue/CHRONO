import { Box3, Vector3 } from 'three'
import { closeStrap } from './strap.js'

// The asset is a watch lying flat (dial up, strap stretched out along X).
// These adapt it to CHRONO's existing shots without touching the file.

// The camera path aims its close-ups here (DIAL in cameraPath.js).
const DIAL = [-0.03, -0.04, 0.9]
// World width of the numeral ring, set by eye.
const NUMERALS = 0.8

// Authored as blended without depth writes; a cut-out draws it correctly.
function setMaterial(m) {
  m.transparent = false
  m.depthWrite = true
  m.alphaTest = 0.5
  m.needsUpdate = true
}

export function prepare(scene) {
  if (!scene.userData.fit) {
    scene.updateMatrixWorld(true)
    const meshes = []
    scene.traverse((o) => o.isMesh && meshes.push(o))
    const letters = meshes.find((o) => /Letters/i.test(o.name))
    letters.geometry.computeBoundingBox()
    const centre = letters.geometry.boundingBox.getCenter(new Vector3())
    for (const o of meshes) {
      if (o !== letters) closeStrap(o.geometry, centre.x)
    }
    meshes.forEach((o) => setMaterial(o.material))
    const box = new Box3().setFromObject(letters)
    const size = box.getSize(new Vector3())
    const scale = NUMERALS / Math.max(size.x, size.z)
    // Dial up -> dial forward, strap axis -> vertical (see the group nesting).
    const dial = box.getCenter(new Vector3())
    const turned = new Vector3(dial.z, dial.x, dial.y).multiplyScalar(scale)
    const offset = new Vector3(...DIAL).sub(turned)
    scene.userData.fit = { scale, offset: offset.toArray() }
  }
  return scene.userData.fit
}
