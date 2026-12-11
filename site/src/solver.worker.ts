import { solveCube, type SolveResult } from './solver.ts'

self.onmessage = (event: MessageEvent<string>) => {
  let result: SolveResult
  try {
    result = { moves: solveCube(event.data) }
  } catch (error) {
    result = { error: error instanceof Error ? error.message : 'The solver could not complete this request.' }
  }
  self.postMessage(result)
}
