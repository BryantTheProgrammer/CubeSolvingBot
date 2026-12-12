import { useEffect, useRef, useState } from 'react'
import { Cpu, Pencil, Plug, RotateCcw, Shuffle, Sparkles, Square } from 'lucide-react'
import { HarnessView } from './HarnessView.tsx'
import { useHarnessMotion } from './harnessMotion.ts'
import { StickerEditor } from './StickerEditor.tsx'
import { applyMove, faceDetails, faces, scrambleMoves, type Face, type Move } from './cube.ts'
import type { useSimulator } from './useSimulator.ts'

type Job = {
  id: number
  owned: boolean
  moves: Move[]
  completed: number
  state: 'running' | 'stopping' | 'complete' | 'stopped' | 'fault'
  error: string
}

type HarnessStatus = {
  mode: 'dry-run' | 'hardware'
  job: Job | null
  routes: Record<Face, { address: string; motor: number }>
  stepsPerQuarter: number
}

const endpoint = `${import.meta.env.BASE_URL}api/`
const buildGuide = 'https://github.com/BryantTheProgrammer/CubeSolvingBot#raspberry-pi-4-harness'

export function Harness({ bot }: { bot: ReturnType<typeof useSimulator> }) {
  const [simulation, setSimulation] = useState(true)
  const [showCube, setShowCube] = useState(true)
  const [viewReady, setViewReady] = useState(false)
  const motion = useHarnessMotion(bot.cube)
  const latestCube = useRef(bot.cube)
  latestCube.current = bot.cube
  const simRunning = useRef(false)
  const [simProgress, setSimProgress] = useState('')
  const [client] = useState(() => crypto.randomUUID())
  const [status, setStatus] = useState<HarnessStatus | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [offline, setOffline] = useState(false)
  const [alignedJob, setAlignedJob] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [editorVersion, setEditorVersion] = useState(0)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const requestSolution = useRef(false)
  const startCube = useRef<{ job: number; cube: string; applied: number } | null>(null)
  const latestJob = status?.job?.id ?? 0
  const active = status?.job?.state === 'running' || status?.job?.state === 'stopping'
  const confirmed = status !== null && alignedJob === latestJob
  const hardware = status?.mode === 'hardware'
  const blocked = Boolean(active || sending || bot.solving || bot.playing || bot.turn || motion.busy || !viewReady)
  const fault = status?.job?.state === 'fault'
  const prevJob = useRef<Job | null>(null)

  // The simulator shares this cube state and can finish a turn after navigation.
  useEffect(() => {
    if (!motion.busy && !simRunning.current && !startCube.current && bot.cube !== motion.cube) {
      motion.reset(bot.cube)
    }
  }, [bot.cube])

  function updateStatus(next: HarnessStatus) {
    const job = next.job
    const current = prevJob.current
    if (current && job && (job.id < current.id || (
      job.id === current.id && (
        job.completed < current.completed ||
        (current.state !== 'running' && job.state === 'running') ||
        (['complete', 'stopped', 'fault'].includes(current.state) && job.state === 'stopping')
      )
    ))) return
    prevJob.current = job
    setStatus(next)
  }

  useEffect(() => {
    if (simulation) return
    const controller = new AbortController()
    let timer: number | undefined
    async function poll() {
      try {
        const response = await fetch(endpoint + 'status', {
          cache: 'no-store', headers: { 'X-Harness-Client': client }, signal: controller.signal,
        })
        if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
          throw new Error('The harness is offline.')
        }
        const next: HarnessStatus = await response.json()
        if (controller.signal.aborted) return
        updateStatus(next)
        setOffline(false)
        timer = window.setTimeout(poll, 250)
      } catch {
        if (controller.signal.aborted) return
        motion.reset(latestCube.current)
        setError('Connection lost. Playback stopped; check the physical cube before reconnecting.')
        setOffline(true)
        setStatus(null)
        setAlignedJob(null)
        startCube.current = null
      }
    }
    void poll()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      const current = prevJob.current
      if (current?.owned && current.state === 'running') {
        void fetch(endpoint + 'stop', {
          method: 'POST', keepalive: true,
          headers: { 'X-Harness-Client': client, 'Content-Type': 'application/json' },
          body: JSON.stringify({ job: current.id }),
        }).catch(() => {})
      }
    }
  }, [attempt, client, simulation])

  useEffect(() => {
    if (simRunning.current) bot.changeCube(motion.cube)
    if (simRunning.current && !motion.busy) {
      simRunning.current = false
      setSimProgress('Simulation complete.')
    }
  }, [motion.busy, motion.cube])

  const { changeCube, solution, error: solveError, solving } = bot
  useEffect(() => {
    if (!requestSolution.current || solving) return
    if (solution) {
      setDraft(solution.join(' '))
      requestSolution.current = false
    } else if (solveError) {
      setError(solveError)
      requestSolution.current = false
    }
  }, [solution, solveError, solving])

  useEffect(() => {
    const run = startCube.current
    const job = status?.job
    if (!run || job?.id !== run.job || !job.owned) return
    if (job.completed > run.applied) {
      motion.enqueue(job.moves.slice(run.applied, job.completed))
      run.applied = job.completed
      changeCube(job.moves.slice(0, job.completed).reduce(applyMove, run.cube))
    }
    if (job.state === 'running' || job.state === 'stopping') return
    startCube.current = null
    if (job.state === 'stopped' || job.state === 'fault') {
      motion.reset(job.moves.slice(0, job.completed).reduce(applyMove, run.cube))
      setAlignedJob(null)
    }
    if (job.state === 'complete') {
      setAlignedJob(job.id)
      setEditorVersion((current) => current + 1)
    }
  }, [status, changeCube])

  async function send(action: 'run' | 'stop', moves?: Move[]) {
    if (action === 'run') {
      motion.reset(bot.cube)
      startCube.current = { job: latestJob + 1, cube: bot.cube, applied: 0 }
      setSending(true)
    }
    setError('')
    try {
      const response = await fetch(endpoint + action, {
        method: 'POST',
        headers: { 'X-Harness-Client': client, 'Content-Type': 'application/json' },
        body: JSON.stringify({ job: latestJob, moves }),
      })
      const next = await response.json()
      if (!response.ok) throw new Error(next.error)
      updateStatus(next)
    } catch (failure) {
      motion.reset(latestCube.current)
      setAlignedJob(null)
      startCube.current = null
      setError(failure instanceof Error ? failure.message : 'The harness request failed.')
    } finally {
      setSending(false)
    }
  }

  function editCube(state: string) {
    setAlignedJob(null)
    motion.reset(state)
    changeCube(state)
  }

  const moves = draft.trim().split(/\s+/).filter(Boolean)
  const valid = moves.length <= 100 && moves.every((move) => /^[URFDLB][2']?$/.test(move))
  const lastJob = status?.job
  const preview = (movesToPreview: Move[]) => movesToPreview.map((move, index) => {
    const face = move[0] as Face
    const route = status?.routes[face]
    if (simulation) return <li key={index}><code>{move}</code><span>{faceDetails[face].name} arm + cube face</span></li>
    const direction = move.endsWith("'") ? 'Counterclockwise' : 'Clockwise'
    const quarters = move.endsWith('2') ? 2 : 1
    return <li key={index}><code>{move}</code><span>{faceDetails[face].name} · {route?.address} M{route?.motor}</span><span>{direction} · {quarters * (status?.stepsPerQuarter ?? 0)} steps</span></li>
  })

  return (
    <div className="workbench harness-layout">
      <section className="panel workspace" aria-labelledby="attached-cube-title">
        <div className="panel-heading workspace-toolbar">
          <h2 id="attached-cube-title">Robot harness</h2>
          <div className="toolbar-actions">
            <label className="cube-toggle"><input type="checkbox" checked={showCube} onChange={event => setShowCube(event.target.checked)} />Show cube</label>
            <button className="button" disabled={blocked} aria-expanded={editing} onClick={() => setEditing(!editing)}>
              <Pencil size={15} />{editing ? 'Close editor' : 'Edit stickers'}
            </button>
            <button className="button" disabled={blocked} onClick={() => {
              motion.reset(faces.map(face => face.repeat(9)).join(''))
              bot.reset()
              setAlignedJob(null)
              setEditorVersion((current) => current + 1)
            }}><RotateCcw size={15} />Set solved</button>
          </div>
        </div>
        <HarnessView state={motion.cube} turn={motion.turn} angles={motion.angles} showCube={showCube} onReady={setViewReady} />
        <p className="harness-state-note">{simulation ? 'Simulation · 57 mm cube · No motor commands' : 'Expected cube state · Replays reported completed moves; camera verification is not connected.'}</p>
        {editing && <StickerEditor key={editorVersion} cube={bot.cube} disabled={blocked} onChange={editCube} />}
        {status && <div className="harness-confirm">
          <p>{confirmed
            ? 'Starting state acknowledged. After movement, the displayed state is expected, not camera-verified.'
            : 'Match the stickers to the attached cube before running commands. If a run stops early, check the physical cube again.'}</p>
          <button className="button" disabled={blocked || confirmed || fault} onClick={() => setAlignedJob(latestJob)}>
            {confirmed ? 'State confirmed' : 'Confirm attached cube state'}
          </button>
        </div>}
      </section>
      <section className="panel simulation" aria-labelledby="harness-title">
        <div className="panel-heading simulation-header">
          <span className="section-icon"><Cpu size={20} /></span>
          <h2 id="harness-title">Motor controls</h2>
          <span className="status" role="status"><i />{simulation ? 'Simulation' : status ? (hardware ? 'Hardware' : 'Dry run') : offline ? 'Offline' : 'Connecting'}</span>
        </div>
        <div className="simulation-body">
          <fieldset className="harness-mode"><legend>Control mode</legend>
            <label><input type="radio" name="harness-mode" checked={simulation} disabled={blocked} onChange={() => { setSimulation(true); setStatus(null); prevJob.current = null; setError(''); motion.reset(bot.cube) }} />Simulation</label>
            <label><input type="radio" name="harness-mode" checked={!simulation} disabled={blocked} onChange={() => { setSimulation(false); setOffline(false); setAlignedJob(null); setSimProgress(''); motion.reset(bot.cube) }} />Attached bot</label>
          </fieldset>
          {!simulation && offline && (
            <div className="harness-offline">
              <p className="empty-state">Open this site from the Raspberry Pi harness server to control the attached bot.</p>
              <a className="file-link" href={buildGuide}>Pi setup instructions</a>
              <button className="button" onClick={() => { setOffline(false); setAttempt((value) => value + 1) }}><Plug size={16} />Retry connection</button>
            </div>
          )}
          {(simulation || status) && <>
            <div className="harness-command">
              <label htmlFor="motor-moves">Move sequence</label>
              <textarea id="motor-moves" rows={3} spellCheck={false} disabled={blocked} value={draft}
                placeholder="R U R' U2" onChange={(event) => { setDraft(event.target.value); setError('') }} />
              <p className="empty-state">Enter moves separated by spaces, or add a clockwise turn below.</p>
              <div className="harness-face-actions" aria-label="Queue clockwise turns">
                {faces.map((face) => <button type="button" className="turn-button" key={face} disabled={blocked}
                  aria-label={`Queue ${faceDetails[face].name} turn`} onClick={() => {
                    setDraft([draft.trim(), face].filter(Boolean).join(' '))
                    setError('')
                  }}>{face}</button>)}
              </div>
              <div className="playback-actions">
                <button className="button" disabled={blocked} onClick={() => {
                  setError('')
                  setDraft(scrambleMoves().join(' '))
                }}><Shuffle size={16} />Queue scramble</button>
                <button className="button" disabled={blocked} onClick={() => {
                  setError('')
                  requestSolution.current = true
                  bot.requestSolve()
                }}><Sparkles size={16} />{solving ? 'Solving…' : 'Queue solution'}</button>
              </div>
              {solution?.length === 0 && <p className="empty-state">This cube is already solved.</p>}
              {!valid && <p className="error-banner" role="alert">Use up to 100 moves in standard notation, separated by spaces.</p>}
            </div>
            {valid && moves.length > 0 && <div>
              <div className="section-label"><h3>Command preview</h3><span>{moves.length} moves</span></div>
              <ol className="execution-list motor-plan" aria-label="Motor command preview">{preview(moves as Move[])}</ol>
            </div>}
            <div className="playback-actions">
              <button className="button primary" disabled={(!simulation && !confirmed) || blocked || !moves.length || !valid || fault}
                onClick={() => {
                  if (!simulation) { void send('run', moves as Move[]); return }
                  setError(''); setSimProgress('Playing sequence…'); simRunning.current = true
                  motion.enqueue(moves as Move[])
                }}>
                {simulation ? 'Run simulation' : hardware ? 'Run on attached bot' : 'Run dry test'}
              </button>
              <button className="button stop-button" disabled={simulation ? !motion.busy : !active} onClick={() => {
                if (!simulation) { void send('stop'); return }
                simRunning.current = false; bot.changeCube(motion.cube); motion.reset(motion.cube, false); setSimProgress('Simulation stopped at the last completed turn.')
              }}><Square size={14} />{simulation ? 'Stop simulation' : 'Stop motors'}</button>
            </div>
            {simulation && simProgress && <p className="empty-state" role="status">{simProgress}</p>}
            {!simulation && lastJob && <div>
              <div className="section-label"><h3>Last run</h3><span>{lastJob.completed} / {lastJob.moves.length} moves</span></div>
              <progress value={lastJob.completed} max={lastJob.moves.length} aria-label="Motor move progress" />
              <p className="empty-state" role="status">{lastJob.state === 'complete'
                ? (hardware ? 'Sequence complete. Motor coils released.' : 'Dry run complete.')
                : (
                lastJob.state === 'stopped' ? 'Run stopped. Check the cube state before continuing.' : lastJob.state
              )}</p>
              {lastJob.error && <p className="error-banner" role="alert">{lastJob.error}</p>}
              {lastJob.completed > 0 && <ol className="execution-list motor-plan" aria-label="Completed motor moves">
                {preview(lastJob.moves.slice(0, lastJob.completed))}
              </ol>}
            </div>}
          </>}
          {error && <p className="error-banner" role="alert">{error}</p>}
        </div>
      </section>
    </div>
  )
}
