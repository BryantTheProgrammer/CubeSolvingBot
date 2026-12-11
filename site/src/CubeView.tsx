import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { LocateFixed } from 'lucide-react'
import { faceDetails, stickers, turnDuration, turnSpec, type Face } from './cube.ts'
import { createViewport } from './scene.ts'
import type { Turn } from './useSimulator.ts'

const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]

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

    const plastic = new THREE.MeshStandardMaterial({ color: 0x101615, roughness: 0.54 })
    const body = new RoundedBoxGeometry(0.978, 0.978, 0.978, 3, 0.09)
    const tile = new RoundedBoxGeometry(0.81, 0.81, 0.042, 3, 0.018)
    const pieces = new Map<string, { group: THREE.Group; grid: number[]; base: THREE.Vector3 }>()
    const outward = new THREE.Vector3(0, 0, 1)
    const tiles = stickers.map(({ position, normal }) => {
      const key = position.join(',')
      let piece = pieces.get(key)
      if (!piece) {
        const group = new THREE.Group()
        group.add(new THREE.Mesh(body, plastic))
        const base = new THREE.Vector3(...position).multiplyScalar(1.015)
        group.position.copy(base)
        piece = { group, grid: [...position], base }
        pieces.set(key, piece)
        view.scene.add(group)
      }
      const material = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, emissiveIntensity: 0.13 })
      const sticker = new THREE.Mesh(tile, material)
      const direction = new THREE.Vector3(...normal)
      sticker.position.copy(direction).multiplyScalar(0.494)
      sticker.quaternion.setFromUnitVectors(outward, direction)
      piece.group.add(sticker)
      return material
    })

    let displayed = ''
    let previousTurn: Turn | null = null
    const rotation = new THREE.Quaternion()
    reset.current = view.reset

    view.render(() => {
      const { state, turn } = input.current
      if (state !== displayed) {
        tiles.forEach((tile, index) => {
          tile.color.set(faceDetails[state[index] as Face].color)
          tile.emissive.copy(tile.color)
        })
        displayed = state
      }
      if (!turn && !previousTurn) return
      const spec = turn && turnSpec(turn.move)
      if (turn && spec) {
        const fraction = Math.min(1, Math.max(0, (performance.now() - turn.started) / turnDuration))
        const eased = fraction * fraction * (3 - 2 * fraction)
        rotation.setFromAxisAngle(axes[spec.axis], spec.quarters * Math.PI / 2 * eased)
      }
      for (const { group, grid, base } of pieces.values()) {
        if (spec && grid[spec.axis] === spec.layer) {
          group.position.copy(base).applyQuaternion(rotation)
          group.quaternion.copy(rotation)
        } else {
          group.position.copy(base)
          group.quaternion.identity()
        }
      }
      previousTurn = turn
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
