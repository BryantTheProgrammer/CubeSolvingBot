import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { faceDetails, stickers, turnSpec, type Face, type Move } from './cube.ts'

export function createCubeModel() {
  const root = new THREE.Group()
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
        root.add(group)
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
  return { root, update(state: string, move: Move | null, fraction: number) {
    if (state !== displayed) tiles.forEach((tile, index) => {
      tile.color.set(faceDetails[state[index] as Face].color)
      tile.emissive.copy(tile.color)
    })
    displayed = state
    const spec = move && turnSpec(move)
    const rotation = new THREE.Quaternion()
    if (spec) {
      const axis = new THREE.Vector3().setComponent(spec.axis, 1)
      rotation.setFromAxisAngle(axis, spec.quarters * Math.PI / 2 * fraction)
    }
    for (const { group, grid, base } of pieces.values()) {
      if (spec && grid[spec.axis] === spec.layer) {
        group.position.copy(base).applyQuaternion(rotation)
        group.quaternion.copy(rotation)
      } else { group.position.copy(base); group.quaternion.identity() }
    }
  } }
}
