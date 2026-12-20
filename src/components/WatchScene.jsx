import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Lightformer,
  PresentationControls,
  useGLTF,
} from '@react-three/drei'
import { MathUtils, Mesh, MeshBasicMaterial } from 'three'
import CameraRig from './CameraRig.jsx'
import RenderDriver from './RenderDriver.jsx'
import { boost } from '../renderPacing.js'
import { motion, scrollState } from '../scrollStore.js'
import { prepare } from './ambassador.js'

const MODEL_URL = '/models/ambassador-heritage-1863.glb'
// Half-size of the invisible box that takes drag and hover.
const BOUNDS = [1.3, 1.9, 1.9]

function Watch({ onReady }) {
  const { scene } = useGLTF(MODEL_URL)
  const group = useRef()
  useLayoutEffect(() => {
    group.current.rotation.order = 'YXZ'
  }, [])
  const intro = useRef(motion.reduced ? 1 : 0)
  const dragged = useRef({ x: 0, y: 0 })

  // Orientation, strap loop, scale and material mode for this asset.
  const { scale, offset } = useMemo(() => prepare(scene), [scene])

  useEffect(() => {
    scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false
        o.receiveShadow = false
        // Pointer tests use the box below, not every triangle per mouse move.
        o.raycast = () => {}
        const m = o.material
        if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.15
      }
    })
    // Depth-only twin of every opaque mesh, drawn first. Hidden surfaces (back
    // faces, parts behind the dial) then fail the depth test instead of
    // being fully shaded, in the screen pass and in the glass's refraction pass.
    // It writes no colour, so the picture is unchanged; the small depth offset
    // keeps the real draw in front of it on any GPU.
    const depthMaterials = new Map()
    const twins = []
    scene.traverse((o) => {
      const m = o.material
      if (o.isMesh && m && !Array.isArray(m) && !m.transmission && !m.transparent && !m.alphaTest) twins.push(o)
    })
    for (const o of twins) {
      const { side } = o.material
      if (!depthMaterials.has(side)) {
        depthMaterials.set(
          side,
          new MeshBasicMaterial({
            colorWrite: false,
            side,
            polygonOffset: true,
            polygonOffsetFactor: 1,
            polygonOffsetUnits: 1,
          }),
        )
      }
      const twin = new Mesh(o.geometry, depthMaterials.get(side))
      twin.renderOrder = -1
      twin.frustumCulled = o.frustumCulled
      twin.raycast = () => {}
      o.add(twin)
      o.userData.depthTwin = twin
    }
    // Draw the loaded model, baked shadow and material settings.
    boost(1000)
    onReady?.()
    return () => {
      for (const o of twins) {
        o.remove(o.userData.depthTwin)
        delete o.userData.depthTwin
      }
      depthMaterials.forEach((material) => material.dispose())
    }
  }, [scene, onReady])

  // Subtle, frame-driven motion: no React state, no re-renders.
  useFrame((state, delta) => {
    const g = group.current
    if (!g) return
    intro.current = Math.min(1, intro.current + delta * 0.45)
    const e = 1 - Math.pow(1 - intro.current, 3)
    const t = state.clock.elapsedTime
    scrollState.intro = e
    // The turn, tilt and roll come from the camera rig, which also aims the
    // camera at the dial; only the breathing bob lives here.
    const live = motion.reduced ? 0 : 1
    g.rotation.set(scrollState.pitch, scrollState.yaw, scrollState.roll)
    g.position.y = -0.18 + Math.sin(t * 0.8) * 0.02 * live
    g.scale.setScalar(MathUtils.lerp(0.92, 1, e))

    // Full frame rate during the intro and while drag or snap-back moves the
    // PresentationControls group.
    const { x, y } = g.parent.rotation
    const moved = Math.abs(x - dragged.current.x) + Math.abs(y - dragged.current.y)
    if (intro.current < 1 || moved > 1e-5) boost()
    dragged.current.x = x
    dragged.current.y = y
  })

  return (
    <group ref={group}>
      {/* raw X -> world up, raw Y (dial) -> world forward */}
      <group position={offset} scale={scale} rotation={[Math.PI / 2, 0, 0]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <primitive object={scene} />
        </group>
      </group>
      <mesh visible={false}>
        <boxGeometry args={BOUNDS} />
      </mesh>
    </group>
  )
}

function StudioLighting() {
  return (
    <>
      <ambientLight intensity={0.35} color="#fff6ea" />
      <directionalLight position={[3, 5, 4]} intensity={1.6} color="#fff3e2" />
      {/* Baked, low-res studio environment: soft boxes for clean metal reflections */}
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#6e655b']} />
        <Lightformer form="rect" intensity={3} color="#fffaf2" position={[0, 5, -2]} scale={[10, 2, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[-5, 1, 1]} scale={[2, 6, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.6} color="#f3dcc0" position={[5, 1, 0]} scale={[2, 6, 1]} rotation-y={-Math.PI / 2} />
        <Lightformer form="ring" intensity={1.2} color="#ffffff" position={[0, 0.5, 6]} scale={3} />
      </Environment>
    </>
  )
}

// Stop rendering while the canvas is scrolled out of view.
function useOnScreen(ref) {
  const [onScreen, setOnScreen] = useState(true)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      setOnScreen(entry.isIntersecting),
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])
  return onScreen
}

export default function WatchScene({ onReady }) {
  const canvas = useRef(null)
  const onScreen = useOnScreen(canvas)

  return (
    <Canvas
      ref={canvas}
      frameloop="never"
      className="hero__canvas"
      dpr={[1, 1.75]}
      camera={{ position: [3.1, 1.5, 4.3], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
    >
      <RenderDriver running={onScreen} />
      <CameraRig />
      <Suspense fallback={null}>
      <StudioLighting />
      <PresentationControls
        global={false}
        cursor
        snap
        speed={1.2}
        zoom={1}
        rotation={[0, 0, 0]}
        polar={[-0.25, 0.25]}
        azimuth={[-0.6, 0.6]}
        config={{ mass: 1, tension: 170, friction: 26 }}
      >
        <Watch onReady={onReady} />
      </PresentationControls>
      <ContactShadows
        position={[0, -1.3, 0]}
        scale={6}
        blur={2.6}
        opacity={0.32}
        far={3}
        resolution={256}
        frames={1}
        color="#4a3a2c"
      />
      </Suspense>
    </Canvas>
  )
}

useGLTF.preload(MODEL_URL)
