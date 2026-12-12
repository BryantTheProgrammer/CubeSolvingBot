import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCubeModel } from './cubeModel.ts'
import { faces, solved, turnSpec, type Move } from './cube.ts'

test('harness cube fits 57 mm and every animated layer follows its arm axis', () => {
  const cube = createCubeModel()
  const size = new THREE.Box3().setFromObject(cube.root).getSize(new THREE.Vector3()).multiplyScalar(.057 / 3.06)
  for (const value of size.toArray()) assert(Math.abs(value - .057) < 1e-6)
  for (const face of faces) for (const suffix of ['', "'", '2']) {
    const move = (face + suffix) as Move
    cube.update(solved, null, 0)
    const original = cube.root.children.map(piece => piece.position.clone())
    const spec = turnSpec(move)
    const axis = new THREE.Vector3().setComponent(spec.axis, 1)
    const armRotation = new THREE.Quaternion().setFromAxisAngle(axis, spec.quarters * Math.PI / 4)
    cube.update(solved, move, .5)
    cube.root.children.forEach((piece, index) => {
      const selected = Math.abs(original[index].getComponent(spec.axis) - spec.layer * 1.015) < 1e-6
      const expected = selected ? original[index].clone().applyQuaternion(armRotation) : original[index]
      assert(piece.position.distanceTo(expected) < 1e-7)
      assert(piece.quaternion.angleTo(selected ? armRotation : new THREE.Quaternion()) < 1e-7)
    })
  }
})
