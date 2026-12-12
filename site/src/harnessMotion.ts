import { useEffect, useRef, useState } from 'react'
import { applyMove, turnSpec, type Face, type Move } from './cube.ts'
import type { Turn } from './useSimulator.ts'

export const harnessTurnDuration = 700
export function useHarnessMotion(initial: string) {
  const [angles, setAngles] = useState<Partial<Record<Face, number>>>({})
  const [cube, setCube] = useState(initial)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [pending, setPending] = useState<Move[]>([])
  const current = useRef(initial)
  useEffect(() => {
    if (turn || !pending.length) return
    setTurn({ move: pending[0], started: performance.now(), playback: false })
    setPending(moves => moves.slice(1))
  }, [turn, pending])
  useEffect(() => {
    if (!turn) return
    const timer = window.setTimeout(() => {
      current.current = applyMove(current.current, turn.move)
      const spec = turnSpec(turn.move)
      const face = turn.move[0] as Face
      setAngles(values => ({ ...values, [face]: (values[face] ?? 0) + spec.quarters * Math.PI / 2 }))
      setCube(current.current)
      setTurn(null)
    }, Math.max(0, turn.started + harnessTurnDuration - performance.now()))
    return () => window.clearTimeout(timer)
  }, [turn])
  function reset(state: string, align = true) {
    current.current = state
    if (align) setAngles({})
    setCube(state); setTurn(null); setPending([])
  }
  return { cube, turn, angles, busy: !!turn || pending.length > 0,
    enqueue: (moves: Move[]) => setPending(queue => [...queue, ...moves]), reset }
}
