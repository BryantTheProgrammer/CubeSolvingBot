import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function createViewport(host: HTMLDivElement, position: THREE.Vector3) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 200)
  camera.position.copy(position)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.35
  host.appendChild(renderer.domElement)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.enablePan = false
  controls.minDistance = 5
  controls.maxDistance = 24
  controls.saveState()

  scene.add(new THREE.HemisphereLight(0xe8f3ff, 0x52636d, 2.6))
  const key = new THREE.DirectionalLight(0xfff4dc, 3.4)
  key.position.set(4, 8, 7)
  scene.add(key)
  const rim = new THREE.DirectionalLight(0xc3fff7, 2.3)
  rim.position.set(-5, 2, -6)
  scene.add(rim)

  const observer = new ResizeObserver(() => {
    const { width, height } = host.getBoundingClientRect()
    if (width && height) {
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
  })
  observer.observe(host)

  return {
    scene,
    reset: () => controls.reset(),
    render: (update?: () => void) => renderer.setAnimationLoop(() => {
      update?.()
      controls.update()
      renderer.render(scene, camera)
    }),
    dispose: () => {
      observer.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      const resources = new Set<THREE.BufferGeometry | THREE.Material>()
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          resources.add(object.geometry)
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((material) => resources.add(material))
        }
      })
      resources.forEach((resource) => resource.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
