import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { createCubeModel } from './cubeModel.ts'
import { LocateFixed } from 'lucide-react'
import { turnDuration } from './cube.ts'
import { createViewport } from './scene.ts'
import type { Turn } from './useSimulator.ts'

export function CubeView({ state, turn }: { state: string; turn: Turn | null }) {
  const host = useRef<HTMLDivElement>(null)
  const input = useRef({ state, turn })
  const reset = useRef<() => void>(undefined)
  const [unavailable, setUnavailable] = useState(false)

  useLayoutEffect(() => {
    input.current = { state, turn }
  }, [state, turn])

  useEffect(() => {
    if (!host.current) return
    let view: ReturnType<typeof createViewport>
    try {
      view = createViewport(host.current, new THREE.Vector3(6.5, 5.0, 7.8))
    } catch {
      setUnavailable(true)
      return
    }

    const cube = createCubeModel()
    view.scene.add(cube.root)
    reset.current = view.reset
    view.render(() => {
      const { state, turn } = input.current
      const fraction = turn ? Math.min(1, Math.max(0, (performance.now() - turn.started) / turnDuration)) : 0
      cube.update(state, turn?.move ?? null, fraction * fraction * (3 - 2 * fraction))
    })
    return () => {
      reset.current = undefined
      view.dispose()
    }
  }, [])

  return (
    <div className="stage cube-stage">
      <div ref={host} className="scene" role="img" aria-label="Interactive model of the current cube" />
      {unavailable && <p className="scene-message">3D requires WebGL. You can still edit and solve the cube.</p>}
      <button className="icon-button view-reset" aria-label="Reset cube view" title="Reset cube view" disabled={unavailable} onClick={() => reset.current?.()}>
        <LocateFixed size={18} />
      </button>
      {!unavailable && <span className="stage-hint">Drag to orbit <span>·</span> Scroll or pinch to zoom</span>}
    </div>
  )
}
