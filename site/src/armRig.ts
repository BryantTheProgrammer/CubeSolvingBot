import * as THREE from 'three'

export const armFaces = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type ArmFace = typeof armFaces[number]
export const armAxes: Record<ArmFace, [number, number, number]> = {
  U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
  D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
}

export function createArmRig(model: THREE.Object3D) {
  const arms = Object.fromEntries(armFaces.map(face => {
    const arm = model.getObjectByName(`Arm_${face}`)
    if (!arm) throw new Error(`Missing arm ${face}`)
    return [face, arm]
  })) as Record<ArmFace, THREE.Object3D>
  const angles = Object.fromEntries(armFaces.map(face => [face, 0])) as Record<ArmFace, number>
  let motion: { face: ArmFace; from: number; delta: number; start: number; done: () => void } | undefined
  const pose = (face: ArmFace, degrees: number) => {
    // Clockwise when looking at this cube face from outside the robot.
    arms[face].quaternion.setFromAxisAngle(new THREE.Vector3(...armAxes[face]), -degrees * Math.PI / 180)
  }
  return {
    angles,
    turn(face: ArmFace, delta: number, now: number, done: () => void) {
      if (motion) return false
      motion = { face, from: angles[face], delta, start: now, done }
      return true
    },
    update(now: number) {
      if (!motion) return
      const t = Math.max(0, Math.min(1, (now - motion.start) / 700))
      const eased = t * t * (3 - 2 * t)
      pose(motion.face, motion.from + motion.delta * eased)
      if (t === 1) {
        const finished = motion
        angles[finished.face] = ((finished.from + finished.delta) % 360 + 360) % 360
        pose(finished.face, angles[finished.face])
        motion = undefined
        finished.done()
      }
    },
    reset() {
      motion = undefined
      for (const face of armFaces) { angles[face] = 0; pose(face, 0) }
    },
  }
}
