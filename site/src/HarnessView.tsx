import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { LocateFixed } from 'lucide-react'
import assemblyUrl from '../../3dModels/Assembly/CSB_Assembly_with_arms.glb?url'
import { createViewport } from './scene.ts'
import { createCubeModel } from './cubeModel.ts'
import { turnSpec, type Face } from './cube.ts'
import { harnessTurnDuration } from './harnessMotion.ts'
import type { Turn } from './useSimulator.ts'

export function HarnessView({ state, turn, angles, showCube, onReady }: {
  state: string; turn: Turn | null; angles: Partial<Record<Face, number>>; showCube: boolean; onReady: (ready: boolean) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const input = useRef({ state, turn, angles, showCube })
  const ready = useRef(onReady)
  ready.current = onReady
  const reset = useRef<() => void>(undefined)
  const [status, setStatus] = useState('loading')
  useLayoutEffect(() => { input.current = { state, turn, angles, showCube } }, [state, turn, angles, showCube])
  useEffect(() => {
    if (!host.current) return
    let view: ReturnType<typeof createViewport>
    try { view = createViewport(host.current, new THREE.Vector3(5.2, 4, 6.1)) }
    catch { setStatus('error'); return }
    reset.current = view.reset
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(assemblyUrl, { signal: controller.signal })
        if (!response.ok) throw new Error('Model download failed')
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
        const model = (await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')).scene
        if (controller.signal.aborted) return
        const arms = new Map<Face, THREE.Object3D>()
        for (const face of ['U', 'R', 'F', 'D', 'L', 'B'] as Face[]) {
          const arm = model.getObjectByName(`Arm_${face}`)
          if (!arm) throw new Error('Missing arm')
          arms.set(face, arm)
        }
        const bounds = new THREE.Box3().setFromObject(model)
        const scale = 3.45 / Math.max(...bounds.getSize(new THREE.Vector3()).toArray())
        const material = new THREE.MeshStandardMaterial({ color: '#559f96', roughness: .66 })
        const originals = new Set<THREE.Material>()
        model.traverse(child => {
          if (child instanceof THREE.Mesh) {
            for (const old of Array.isArray(child.material) ? child.material : [child.material]) originals.add(old)
            child.material = material
          }
        })
        originals.forEach(old => old.dispose())
        const cube = createCubeModel()
        // CubeView's outer sticker surface is 1.530 units from its center.
        cube.root.scale.setScalar(.057 / 3.06)
        model.add(cube.root)
        model.scale.setScalar(scale)
        model.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-scale)
        view.scene.add(model)
        const rotation = (move: Turn['move'], fraction: number) => {
          const spec = turnSpec(move)
          return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().setComponent(spec.axis, 1), spec.quarters * Math.PI / 2 * fraction)
        }
        view.render(() => {
          const next = input.current
          arms.forEach((arm, face) => {
            const spec = turnSpec(face)
            arm.quaternion.setFromAxisAngle(new THREE.Vector3().setComponent(spec.axis, 1), next.angles[face] ?? 0)
          })
          const fraction = next.turn ? Math.min(1, Math.max(0, (performance.now() - next.turn.started) / harnessTurnDuration)) : 0
          const eased = fraction * fraction * (3 - 2 * fraction)
          if (next.turn) arms.get(next.turn.move[0] as Face)!.quaternion.premultiply(rotation(next.turn.move, eased))
          cube.root.visible = next.showCube
          cube.update(next.state, next.turn?.move ?? null, eased)
        })
        setStatus('ready'); ready.current(true)
      } catch {
        if (!controller.signal.aborted) { setStatus('error'); ready.current(false) }
      }
    }
    void load()
    return () => { controller.abort(); ready.current(false); reset.current = undefined; view.dispose() }
  }, [])
  return <div className="stage model-stage harness-stage" data-model-status={status} data-turn={turn?.move ?? ''} data-cube-state={state} data-cube-visible={showCube}>
    <div ref={host} className="scene" role="img" aria-label="Robot assembly with synchronized cube and arm turns" />
    {status !== 'ready' && <p className="scene-message">{status === 'loading' ? 'Loading robot…' : 'Robot view unavailable. Reload with WebGL enabled.'}</p>}
    <button className="icon-button view-reset" aria-label="Reset robot view" disabled={status !== 'ready'} onClick={() => reset.current?.()}><LocateFixed size={18} /></button>
    {status === 'ready' && <span className="stage-hint">Drag to orbit · Scroll or pinch to zoom</span>}
  </div>
}
