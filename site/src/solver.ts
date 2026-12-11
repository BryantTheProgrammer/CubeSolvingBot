import Cube from '@cubesolvingbot/solver-engine'
import { faces, solved, type Move } from './cube.ts'

function parity(pieces: number[]) {
  return pieces.reduce(
    (count, piece, index) => count + pieces.slice(index + 1).filter((other) => other < piece).length,
    0,
  ) % 2
}

export function validateCube(state: string): Cube {
  if (state.length !== 54 || /[^URFDLB]/.test(state)) {
    throw new Error('Enter 54 facelets using only U, R, F, D, L, and B.')
  }
  for (const [index, face] of faces.entries()) {
    if (state[9 * index + 4] !== face) {
      throw new Error('Keep the centers in URFDLB order. Each center identifies its face.')
    }
    if (state.split(face).length !== 10) {
      throw new Error('Use exactly nine stickers of each color.')
    }
  }

  const cube = Cube.fromString(state)
  // cubejs leaves unmatched pieces at their default values. A round trip exposes
  // unmatched and mirrored pieces that might otherwise pass the permutation checks.
  if (new Set(cube.cp).size !== 8 || new Set(cube.ep).size !== 12 || cube.asString() !== state) {
    throw new Error('This state needs each of the eight corners and twelve edges exactly once.')
  }
  if (cube.co.reduce((sum, value) => sum + value, 0) % 3) {
    throw new Error('The corner twists are impossible on a physical cube.')
  }
  if (cube.eo.reduce((sum, value) => sum + value, 0) % 2) {
    throw new Error('The edge flips are impossible on a physical cube.')
  }
  if (parity(cube.cp) !== parity(cube.ep)) {
    throw new Error('The edges and corners have incompatible permutation parity.')
  }
  return cube
}

let initialized = false

export type SolveResult =
  | { moves: Move[] }
  | { error: string }

export function solveCube(state: string): Move[] {
  const cube = validateCube(state)
  if (state === solved) return []
  if (!initialized) {
    Cube.initSolver()
    initialized = true
  }
  const solution = cube.solve().trim()
  if (!/^([URFDLB][2']?)( [URFDLB][2']?)*$/.test(solution)) {
    throw new Error('The solver could not produce a move sequence. Try another state.')
  }
  return solution.split(' ') as Move[]
}
