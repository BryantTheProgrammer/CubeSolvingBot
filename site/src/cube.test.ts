import assert from 'node:assert/strict'
import { test } from 'node:test'
import Cube from 'cubejs'
import { applyMove, faces, solved } from './cube.ts'
import { solveCube, validateCube } from './solver.ts'

test('rendered layer turns use the same orientation as the solver', () => {
  const state = new Cube().move("R U F2 L B'").asString()
  for (const face of faces) {
    for (const suffix of ['', "'", '2'] as const) {
      const move = `${face}${suffix}` as const
      assert.equal(applyMove(state, move), Cube.fromString(state).move(move).asString(), move)
    }
  }
})

test('solutions return known scrambles and valid facelet input to the solved state', () => {
  const states = [
    new Cube().move("R U R' U' F2 D L B'").asString(),
    'DUUBULDBFRBFRRULLLBRDFFFBLURDBFDFDRFRULBLUFDURRBLBDUDL',
  ]
  for (const state of states) {
    assert.equal(solveCube(state).reduce(applyMove, state), solved)
  }
  assert.deepEqual(solveCube(solved), [])
})

function swap(state: string, a: number, b: number) {
  const stickers = state.split('')
  const first = stickers[a]
  stickers[a] = stickers[b]
  stickers[b] = first
  return stickers.join('')
}

test('physically impossible states fail with a specific reason', () => {
  assert.throws(() => validateCube('F' + solved.slice(1)), /nine stickers/)
  assert.throws(() => validateCube(swap(solved, 9, 20)), /exactly once/)
  assert.throws(() => validateCube(swap(swap(solved, 8, 9), 9, 20)), /corner twists/)
  assert.throws(() => validateCube(swap(solved, 5, 10)), /edge flips/)
  assert.throws(() => validateCube(swap(solved, 10, 19)), /permutation parity/)
})
