import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownToLine, ArrowUpRight, AudioLines, Box, CircleHelp, Cpu, GitBranch,
  Pause, Pencil, Play, RotateCcw, Shuffle, SkipForward, Sparkles,
} from 'lucide-react'
import { CubeView } from './CubeView.tsx'
import { Gallery } from './Gallery.tsx'
import { Harness } from './Harness.tsx'
import { StickerEditor } from './StickerEditor.tsx'
import { faces, type Move } from './cube.ts'
import { useSimulator } from './useSimulator.ts'
import './style.css'

const repository = 'https://github.com/BryantTheProgrammer/CubeSolvingBot'

function currentPage(): 'cube' | 'gallery' | 'harness' {
  if (window.location.hash === '#harness') return 'harness'
  return window.location.hash === '#gallery' ? 'gallery' : 'cube'
}

function Simulation({ bot }: { bot: ReturnType<typeof useSimulator> }) {
  const { turn, solution, progress, playing, solving, error, isComplete, nextMove } = bot
  const total = solution?.length ?? 0
  const busy = Boolean(turn || playing || solving)
  const status = solving ? 'Solving' : isComplete || solution?.length === 0 ? 'Solved'
    : playing || turn?.playback ? 'Running' : progress > 0 ? 'Paused'
      : nextMove ? 'Solution ready' : error ? 'Check cube' : 'Ready'

  return (
    <section className="panel simulation" aria-labelledby="simulation-title">
      <div className="panel-heading simulation-header">
        <span className="section-icon"><Cpu size={20} /></span>
        <h2 id="simulation-title">Simulation</h2>
        <span className="status" role="status"><i />{status}</span>
      </div>
      <div className="simulation-body">
        <button className="button primary solve-button" disabled={busy} onClick={bot.requestSolve}>
          <Sparkles size={17} />{solving ? 'Finding solution…' : 'Solve cube'}
        </button>
        {error && <p className="error-banner" role="alert">{error}</p>}
        <div className="solution">
          <div className="section-label"><h3>Solution</h3>{total > 0 && <span>{total} moves</span>}</div>
          {total > 0 && (
            <ol className="moves" aria-label="Solution moves">
              {solution?.map((move, index) => (
                <li key={index} data-complete={index < progress} aria-current={index === progress ? 'step' : undefined}>
                  {move}
                </li>
              ))}
            </ol>
          )}
          {solution?.length === 0 && <p className="empty-state">This cube is already solved.</p>}
          {solution === null && !error && <p className="empty-state">Solve the current cube to see its moves here.</p>}
          {error && <p className="empty-state">Edit the stickers and try again.</p>}
        </div>
        <div className="playback">
          <div className="section-label"><h3>Playback</h3><span>{progress} / {total} moves</span></div>
          <progress value={progress} max={total || 1} aria-label="Move progress" />
          <div className="playback-actions">
            {playing ? (
              <button className="button" onClick={() => bot.setPlaying(false)}><Pause size={16} />Pause</button>
            ) : (
              <button className="button" disabled={!nextMove || Boolean(turn)} onClick={() => bot.setPlaying(true)}><Play size={16} />Play</button>
            )}
            <button className="button" disabled={!nextMove || Boolean(turn) || playing} onClick={bot.step}><SkipForward size={17} />Step</button>
          </div>
        </div>
        <div className="execution">
          <div className="section-label"><AudioLines size={16} /><h3>Execution log</h3></div>
          {!progress ? <p className="empty-state">Completed moves will appear here.</p> : (
            <ol className="execution-list" aria-label="Completed moves">
              {solution?.slice(0, progress).map((move, index) => (
                <li key={index}><span>{String(index + 1).padStart(2, '0')}</span>Turn <code>{move}</code><span>Complete</span></li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  )
}

function App() {
  const [page, setPage] = useState(currentPage)
  const [editing, setEditing] = useState(false)
  const [editorVersion, setEditorVersion] = useState(0)
  const bot = useSimulator()
  const busy = Boolean(bot.turn || bot.playing || bot.solving)

  useEffect(() => {
    const navigate = () => setPage(currentPage())
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  const changeBoard = (change: () => void) => {
    change()
    setEditorVersion((current) => current + 1)
  }
  const heading = {
    cube: ['Cube simulator', 'Turn, scramble, and solve a 3×3 cube in your browser.'],
    gallery: ['CAD gallery', 'Explore the individual parts used to build the original robot.'],
    harness: ['Robot harness', 'Preview synchronized robot turns or control the attached Raspberry Pi 4.'],
  }[page]

  return (
    <>
      <header className="site-header">
        <div className="frame header-inner">
          <a href="#cube" className="wordmark"><span><Box size={22} strokeWidth={1.9} /></span>CubeSolvingBot</a>
          <nav aria-label="Project sections">
            <a href="#cube" aria-current={page === 'cube' ? 'page' : undefined}>Simulator</a>
            <a href="#gallery" aria-current={page === 'gallery' ? 'page' : undefined}>CAD gallery</a>
            <a href="#harness" aria-current={page === 'harness' ? 'page' : undefined}>Harness</a>
          </nav>
          <a href={repository} className="github-link" aria-label="Source on GitHub"><GitBranch size={19} /><span>GitHub</span><ArrowUpRight size={13} className="external-icon" /></a>
        </div>
      </header>
      <main className="frame">
        <div className="page-heading">
          <div>
            <h1>{heading[0]}</h1>
            <p>{heading[1]}</p>
          </div>
          {page === 'cube' && <a className="demo-link" href="https://github.com/user-attachments/assets/9bcec84c-aa8d-4b4f-8178-a393e17350c7"><Play size={15} />Robot demo<ArrowUpRight size={14} /></a>}
        </div>
        {page === 'cube' ? (
          <div className="workbench">
            <section className="panel workspace" aria-labelledby="cube-title">
              <div className="panel-heading workspace-toolbar">
                <h2 id="cube-title">Interactive cube</h2>
                <div className="toolbar-actions">
                  <button className="button" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil size={15} />{editing ? 'Close editor' : 'Edit stickers'}</button>
                  <button className="button" disabled={busy} onClick={() => changeBoard(bot.scramble)}><Shuffle size={16} />Scramble</button>
                  <button className="button" disabled={busy} onClick={() => changeBoard(bot.reset)}><RotateCcw size={15} />Reset</button>
                </div>
              </div>
              <CubeView state={bot.cube} turn={bot.turn} />
              {editing && <StickerEditor key={editorVersion} cube={bot.cube} disabled={busy} onChange={bot.changeCube} />}
              <section className="face-controls" aria-labelledby="face-title">
                <div className="section-label">
                  <h3 id="face-title">Face turns</h3>
                  <details className="notation">
                    <summary aria-label="Move notation"><CircleHelp size={17} /></summary>
                    <p>Letters name the faces in URFDLB order. A plain letter turns clockwise as you face that side, an apostrophe turns counterclockwise, and 2 makes a half turn.</p>
                  </details>
                </div>
                <div className="face-buttons">
                  {faces.map((face) => (
                    <div className="face-button-group" key={face}>
                      {(['', "'", '2'] as const).map((suffix) => {
                        const move: Move = `${face}${suffix}`
                        return (
                          <button key={move} className="turn-button" disabled={busy} aria-label={`Turn ${move}`} onClick={() => changeBoard(() => bot.manualTurn(move))}>
                            {move}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </section>
            </section>
            <Simulation bot={bot} />
          </div>
        ) : page === 'gallery' ? <Gallery /> : <Harness bot={bot} />}
      </main>
      <footer className="frame site-footer">
        <span>Senior project · Eastern Oregon University</span>
        <a href={`${repository}#how-the-robot-works`}><ArrowDownToLine size={15} />Build files and documentation</a>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
