import { useCallback, useEffect, useRef, useState } from 'react'
import { applyMove, scrambleMoves, solved, turnDuration, type Move } from './cube.ts'
import type { SolveResult } from './solver.ts'

export type Turn = { move: Move; started: number; playback: boolean }

export function useSimulator() {
  const [cube, setCube] = useState(solved)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [solution, setSolution] = useState<Move[] | null>(null)
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [solving, setSolving] = useState(false)
  const [error, setError] = useState('')
  const worker = useRef<Worker | null>(null)

  useEffect(() => () => worker.current?.terminate(), [])

  const clearSolution = () => {
    setError('')
    setSolution(null)
    setPlaying(false)
    setProgress(0)
  }

  const changeCube = (state: string) => {
    clearSolution()
    setCube(state)
  }

  const startTurn = useCallback((move: Move, playback: boolean) => {
    setTurn({ move, playback, started: performance.now() })
  }, [])

  useEffect(() => {
    if (!turn) return
    const timeout = window.setTimeout(() => {
      setCube((current) => applyMove(current, turn.move))
      if (turn.playback) setProgress((current) => current + 1)
      setTurn(null)
    }, Math.max(0, turn.started + turnDuration - performance.now()))
    return () => window.clearTimeout(timeout)
  }, [turn])

  const isComplete = Boolean(solution?.length && progress === solution.length)
  const nextMove = solution?.[progress]

  useEffect(() => {
    if (!playing || turn) return
    const timeout = window.setTimeout(
      () => nextMove ? startTurn(nextMove, true) : setPlaying(false),
      nextMove ? 95 : 0,
    )
    return () => window.clearTimeout(timeout)
  }, [playing, turn, nextMove, startTurn])

  const requestSolve = () => {
    clearSolution()
    setSolving(true)
    try {
      if (!worker.current) {
        const instance = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' })
        instance.onmessage = (event: MessageEvent<SolveResult>) => {
          setSolving(false)
          if ('error' in event.data) setError(event.data.error)
          else setSolution(event.data.moves)
        }
        instance.onerror = () => {
          instance.terminate()
          worker.current = null
          setSolving(false)
          setError('The browser could not start the solver. Try again or reload the page.')
        }
        worker.current = instance
      }
      worker.current.postMessage(cube)
    } catch {
      setSolving(false)
      setError('The browser could not start the solver. Try again or reload the page.')
    }
  }

  const manualTurn = (move: Move) => {
    clearSolution()
    startTurn(move, false)
  }

  return {
    cube, turn, solution, progress, playing, solving, error, isComplete, nextMove,
    changeCube, manualTurn, requestSolve, setPlaying,
    scramble: () => changeCube(scrambleMoves().reduce(applyMove, solved)),
    reset: () => changeCube(solved),
    step: () => { if (nextMove) startTurn(nextMove, true) },
  }
}
