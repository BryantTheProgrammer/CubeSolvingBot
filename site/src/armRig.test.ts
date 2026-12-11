import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { armFaces, armAxes, createArmRig } from './armRig.ts'

test('exported arms stay on shaft axes while the frame stays fixed', async () => {
  const bytes = await readFile(new URL('../../3dModels/Assembly/CSB_Assembly_with_arms.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const rig = createArmRig(scene)
  const frame = scene.getObjectByName('Frame')!
  scene.updateMatrixWorld(true)
  const frameMatrix = frame.matrixWorld.clone()
  for (const face of armFaces) {
    const arm = scene.getObjectByName(`Arm_${face}`)! as THREE.Mesh
    const axis = new THREE.Vector3(...armAxes[face])
    assert(arm.position.distanceTo(axis.clone().multiplyScalar(.11325)) < 1e-7)
    // Every claw ends at the matching imaginary 57 mm cube face.
    const positions = arm.geometry.getAttribute('position')
    let nearest = Infinity
    const sample = new THREE.Vector3().fromBufferAttribute(positions, 0)
    for (let i = 0; i < positions.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(positions, i).add(arm.position)
      nearest = Math.min(nearest, v.dot(axis))
    }
    assert(Math.abs(nearest - .0285) < 2e-6)
    let done = 0
    assert(rig.turn(face, 90, 0, () => done++))
    assert.equal(rig.turn(face, 90, 1, () => {}), false)
    rig.update(350)
    const moved = sample.clone().applyQuaternion(arm.quaternion)
    assert(Math.abs(moved.dot(axis) - sample.dot(axis)) < 1e-8)
    assert(Math.abs(moved.length() - sample.length()) < 1e-8)
    rig.update(700)
    assert.equal(done, 1)
    assert.equal(rig.angles[face], 90)
    const expected = new THREE.Quaternion().setFromAxisAngle(axis, -Math.PI / 2)
    assert(arm.quaternion.angleTo(expected) < 1e-7)
    for (let i = 0; i < 3; i++) { rig.turn(face, 90, 0, () => {}); rig.update(700) }
    assert.equal(rig.angles[face], 0)
    assert(arm.quaternion.angleTo(new THREE.Quaternion()) < 1e-7)
  }
  rig.turn('F', 180, 0, () => assert.fail('cancelled callback'))
  rig.update(350)
  rig.reset()
  rig.update(900)
  scene.updateMatrixWorld(true)
  assert.deepEqual(frame.matrixWorld.elements, frameMatrix.elements)
  for (const face of armFaces) assert.equal(rig.angles[face], 0)
})
