import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { ArrowUpRight, Box, ChevronRight, LocateFixed } from 'lucide-react'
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

function PartModel({ url, name }: { url: string; name: string }) {
  const host = useRef<HTMLDivElement>(null)
  const reset = useRef<() => void>(undefined)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'unavailable'>('loading')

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
    view.render()
    const controller = new AbortController()
    const load = async () => {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`Cannot load model (${response.status})`)
        const source = await response.text()
        if (controller.signal.aborted) return
        const model = new OBJLoader().parse(source)
        const bounds = new THREE.Box3().setFromObject(model)
        const size = bounds.getSize(new THREE.Vector3())
        const maxDimension = Math.max(size.x, size.y, size.z)
        if (!maxDimension) throw new Error('Model has no geometry')
        const scale = 3.45 / maxDimension
        model.scale.setScalar(scale)
        model.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-scale)
        const material = new THREE.MeshStandardMaterial({ color: '#559f96', roughness: 0.56, metalness: 0.12 })
        const defaults = new Set<THREE.Material>()
        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const materials = Array.isArray(child.material) ? child.material : [child.material]
            materials.forEach((unused) => defaults.add(unused))
            child.material = material
          }
        })
        defaults.forEach((unused) => unused.dispose())
        view.scene.add(model)
        setStatus('ready')
      } catch {
        if (!controller.signal.aborted) setStatus('error')
      }
    }
    void load()
    return () => {
      controller.abort()
      reset.current = undefined
      view.dispose()
    }
  }, [url])

  const message = {
    loading: 'Loading model…', ready: '', error: 'This model could not be loaded.',
    unavailable: 'This viewer requires WebGL. You can download the OBJ below.',
  }[status]

  return (
    <div className="stage model-stage" data-model-status={status}>
      <div ref={host} className="scene" role="img" aria-label={`Interactive model of ${name}`} />
      {message && <p className="scene-message" role="status">{message}</p>}
      <button className="icon-button view-reset" aria-label="Reset part view" title="Reset part view" disabled={status !== 'ready'} onClick={() => reset.current?.()}>
        <LocateFixed size={18} />
      </button>
      {status === 'ready' && <span className="stage-hint">Drag to orbit <span>·</span> Scroll or pinch to zoom</span>}
    </div>
  )
}

export function Gallery() {
  const [selected, setSelected] = useState(0)
  const part = parts[selected]
  return (
    <div className="gallery-layout">
      <aside className="panel part-list" aria-label="CAD parts">
        <div className="panel-heading"><Box size={19} /><h2>Parts</h2><span>{parts.length}</span></div>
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
          <a href={part.url} download={part.filename} className="file-link">Download OBJ <ArrowUpRight size={15} /></a>
        </div>
        <PartModel key={part.url} url={part.url} name={part.name} />
        <div className="model-footer"><code>{part.filename}</code></div>
      </section>
    </div>
  )
}
