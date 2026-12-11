import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import assemblyWithArmsUrl from '../../3dModels/Assembly/CSB_Assembly_with_arms.glb?url'
import assemblyWithLegsUrl from '../../3dModels/Assembly/CSB_Assembly_with_legs.glb?url'
import assemblyUrl from '../../3dModels/Assembly/CSB_Assembly.glb?url'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { ArrowUpRight, Box, ChevronRight, LocateFixed } from 'lucide-react'
import { armFaces, createArmRig, type ArmFace } from './armRig.ts'
import { createViewport } from './scene.ts'

const urls = import.meta.glob<string>('../../3dModels/**/*.obj', { eager: true, query: '?url&no-inline', import: 'default' })
const names: Record<string, string> = {
  'ArmHousing.obj': 'Arm housing',
  'ArmV2.obj': 'Camera mount arm',
  'CameraBasev1.obj': 'Camera mount base',
  'CenterClawV4.obj': 'Center claw',
  'ArmCylinder.obj': 'Arm cylinder',
  'Joint+Leg in one.obj': 'Joint and leg',
  'JointV2.1.obj': 'Joint',
  'Leg.obj': 'Leg',
  'LegWithText2024.obj': 'Leg with 2024 text',
  'LegWithTextEOU.obj': 'Leg with EOU text',
  'CSB_Motor_Mount_v2.1.obj': 'Motor mount',
  'SquareCap.obj': 'Square cap',
}
const parts = Object.entries(urls).map(([path, url]) => {
  const filename = path.split('/').at(-1)!
  return { url, filename, name: names[filename] ?? filename }
}).sort((a, b) => a.name.localeCompare(b.name))

parts.unshift({ url: assemblyUrl, filename: 'CSB_Assembly.glb', name: 'Full assembly' })

parts.splice(1, 0, { url: assemblyWithLegsUrl, filename: 'CSB_Assembly_with_legs.glb', name: 'Assembly with legs' })

parts.splice(2, 0, { url: assemblyWithArmsUrl, filename: 'CSB_Assembly_with_arms.glb', name: 'Assembly with arms' })

const filamentColors = {
  Teal: '#559f96',
  Black: '#24272b',
  White: '#eeeee8',
  Gray: '#828890',
  Blue: '#2366ce',
  Red: '#c7363e',
  Orange: '#e27030',
  Green: '#357750',
  Purple: '#7347a7',
}
type Filament = keyof typeof filamentColors

function PartModel({ url, name, color, assembly }: { url: string; name: string; color: string; assembly: boolean }) {
  const rig = useRef<ReturnType<typeof createArmRig>>(undefined)
  const [face, setFace] = useState<ArmFace>('F')
  const [busy, setBusy] = useState(false)
  const [angles, setAngles] = useState<Record<string, number>>({})
  const animated = url === assemblyWithArmsUrl
  const turn = (degrees: number) => {
    if (rig.current?.turn(face, degrees, performance.now(), () => {
      setAngles({ ...rig.current!.angles })
      setBusy(false)
    })) setBusy(true)
  }
  const align = () => { rig.current?.reset(); setAngles({}); setBusy(false) }
  const host = useRef<HTMLDivElement>(null)
  const reset = useRef<() => void>(undefined)
  const selectedColor = useRef(color)
  const partMaterial = useRef<THREE.MeshStandardMaterial>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'unavailable'>('loading')

  useEffect(() => {
    selectedColor.current = color
    partMaterial.current?.color.set(color)
  }, [color])

  useEffect(() => {
    if (!host.current) return
    let view: ReturnType<typeof createViewport>
    try {
      view = createViewport(host.current, new THREE.Vector3(5.2, 4, 6.1))
    } catch {
      setStatus('unavailable')
      return
    }

    reset.current = view.reset
    view.render(() => rig.current?.update(performance.now()))
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`Cannot load model (${response.status})`)
        let model: THREE.Group
        if (assembly) {
          const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
          model = (await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')).scene
        } else {
          model = new OBJLoader().parse(await response.text())
        }
        if (controller.signal.aborted) return
        const bounds = new THREE.Box3().setFromObject(model)
        const size = bounds.getSize(new THREE.Vector3())
        const maxDimension = Math.max(size.x, size.y, size.z)
        if (!maxDimension) throw new Error('Model has no geometry')
        const scale = 3.45 / maxDimension
        model.scale.setScalar(scale)
        model.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-scale)
        const material = new THREE.MeshStandardMaterial({ color: selectedColor.current, roughness: 0.66 })
        const defaults = new Set<THREE.Material>()
        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const materials = Array.isArray(child.material) ? child.material : [child.material]
            materials.forEach((unused) => defaults.add(unused))
            child.material = material
          }
        })
        defaults.forEach((unused) => unused.dispose())
        partMaterial.current = material
        if (animated) rig.current = createArmRig(model)
        view.scene.add(model)
        setStatus('ready')
      } catch {
        if (!controller.signal.aborted) setStatus('error')
      }
    }
    void load()
    return () => {
      controller.abort()
      rig.current = undefined
      reset.current = undefined
      partMaterial.current = null
      view.dispose()
    }
  }, [url, assembly, animated])

  const message = {
    loading: 'Loading model…', ready: '', error: 'This model could not be loaded.',
    unavailable: 'This viewer requires WebGL. You can download the model above.',
  }[status]

  return (
    <>
    <div className="stage model-stage" data-model-status={status}>
      <div ref={host} className="scene" role="img" aria-label={`Interactive model of ${name}`} />
      {message && <p className="scene-message" role="status">{message}</p>}
      <button className="icon-button view-reset" aria-label="Reset part view" title="Reset part view" disabled={status !== 'ready'} onClick={() => reset.current?.()}>
        <LocateFixed size={18} />
      </button>
      {status === 'ready' && <span className="stage-hint">Drag to orbit <span>·</span> Scroll or pinch to zoom</span>}
    </div>
    {animated && <div className="arm-controls" aria-label="Arm rotation preview">
      <label>Arm <select aria-label="Arm to rotate" value={face} disabled={busy} onChange={event => setFace(event.target.value as ArmFace)}>
        {armFaces.map(value => <option key={value} value={value}>{({ U: 'Top', R: 'Right', F: 'Front', D: 'Bottom', L: 'Left', B: 'Back' })[value]} ({value})</option>)}
      </select></label>
      <button disabled={status !== 'ready' || busy} onClick={() => turn(-90)}>−90°</button>
      <button disabled={status !== 'ready' || busy} onClick={() => turn(90)}>+90°</button>
      <button disabled={status !== 'ready' || busy} onClick={() => turn(180)}>180°</button>
      <button disabled={status !== 'ready'} onClick={align}>Align all arms</button>
      <output aria-live="polite">{busy ? `Turning ${face}…` : `${face}: ${angles[face] ?? 0}° from aligned`}</output>
      <p>0° is square to the cube. Positive turns are clockwise viewed from outside that face. Animation only.</p>
    </div>}
    </>
  )
}

export function Gallery() {
  const [selected, setSelected] = useState(3)
  const [filament, setFilament] = useState<Filament>('Teal')
  const part = parts[selected]
  const withLegs = part.url === assemblyWithLegsUrl
  const withArms = part.url === assemblyWithArmsUrl
  const assembly = withArms || withLegs || part.url === assemblyUrl
  return (
    <div className="gallery-layout">
      <aside className="panel part-list" aria-label="CAD parts">
        <div className="panel-heading"><Box size={19} /><h2>Models</h2><span>{parts.length}</span></div>
        <ul>
          {parts.map((item, index) => (
            <li key={item.url}>
              <button aria-pressed={index === selected} onClick={() => setSelected(index)}>
                {item.name}<ChevronRight size={15} />
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="panel model-panel" aria-labelledby="part-title">
        <div className="panel-heading">
          <h2 id="part-title">{part.name}</h2>
          <a href={part.url} download={part.filename} className="file-link">Download {assembly ? 'GLB' : 'OBJ'} <ArrowUpRight size={15} /></a>
        </div>
        <fieldset className="filament-picker">
          <legend>Filament color</legend>
          <div className="filament-options">
            {(Object.keys(filamentColors) as Filament[]).map((option) => (
              <label key={option} className="filament-option" style={{ '--filament': filamentColors[option] } as CSSProperties}>
                <input type="radio" name="filament" checked={filament === option} onChange={() => setFilament(option)} />
                <span>{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <PartModel key={part.url} url={part.url} name={part.name} color={filamentColors[filament]} assembly={assembly} />
        <div className="model-footer">{withArms ? 'Fit preview · Six arm sets · Assumed 57 mm cube · Clearances and travel unverified' : withLegs ? 'Fit preview · Four bottom joints replaced with joint-and-leg parts' : assembly ? 'Recovered from the Inventor display mesh · 222.5 mm between opposing mount faces' : <code>{part.filename}</code>}</div>
      </section>
    </div>
  )
}
