import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { AssetFile, AssetKind, FileRole } from '../types'
import { fileUrl } from '../api/client'

export type PreviewShape = 'sphere' | 'cube' | 'plane'

export interface SceneStats {
  triangles: number
  vertices: number
  meshes: number
  loadMs: number
}

/**
 * Сцена предпросмотра ассета на three.js.
 * Класс не зависит от React: компонент создаёт его в эффекте и вызывает dispose при размонтировании.
 */
export class PreviewScene {
  readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000)
  private readonly controls: OrbitControls
  private readonly grid: THREE.GridHelper
  private content: THREE.Object3D | null = null
  private material: THREE.MeshStandardMaterial | null = null
  private textures: THREE.Texture[] = []
  private frame = 0
  private resizeObserver: ResizeObserver
  private readonly container: HTMLElement

  constructor(container: HTMLElement) {
    this.container = container
    // preserveDrawingBuffer нужен, чтобы снимок холста для миниатюры не оказался пустым.
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 0.9
    container.appendChild(this.renderer.domElement)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.7
    this.scene.background = new THREE.Color('#eef1f6')
    const sun = new THREE.DirectionalLight('#ffffff', 1.2)
    sun.position.set(3, 5, 4)
    this.scene.add(sun)

    this.grid = new THREE.GridHelper(10, 20, '#b8c0cc', '#d7dce4')
    this.scene.add(this.grid)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.loop()
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  async load(kind: AssetKind, files: AssetFile[], shape: PreviewShape): Promise<SceneStats> {
    const started = performance.now()
    this.clearContent()
    const byRole = (role: FileRole) => files.find((f) => f.role === role)
    const textures = await this.loadTextures(files)

    if (kind === 'Model') {
      const modelFile = byRole('Model')
      if (!modelFile) throw new Error('В версии нет файла модели')
      const object = await this.loadModel(modelFile)
      if (textures.map) {
        // Текстуры, загруженные вместе с моделью, назначаются всем её материалам.
        object.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            Object.assign(child.material, textures)
            child.material.needsUpdate = true
          }
        })
      }
      this.content = object
    } else {
      this.material = new THREE.MeshStandardMaterial({ ...textures, roughness: textures.roughnessMap ? 1 : 0.6 })
      if (textures.metalnessMap) this.material.metalness = 1
      this.content = new THREE.Mesh(this.geometryFor(shape), this.material)
    }

    this.scene.add(this.content)
    this.frameContent()
    return { ...this.countStats(), loadMs: Math.round(performance.now() - started) }
  }

  setShape(shape: PreviewShape) {
    if (this.content instanceof THREE.Mesh && this.material) {
      this.content.geometry.dispose()
      this.content.geometry = this.geometryFor(shape)
      this.frameContent()
    }
  }

  setWireframe(enabled: boolean) {
    this.content?.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.forEach((m) => ((m as THREE.MeshStandardMaterial).wireframe = enabled))
      }
    })
  }

  setAutoRotate(enabled: boolean) {
    this.controls.autoRotate = enabled
  }

  setGrid(visible: boolean) {
    this.grid.visible = visible
  }

  /** Квадратный PNG-снимок текущего вида для миниатюры каталога. */
  async capture(size = 512): Promise<Blob> {
    const gridVisible = this.grid.visible
    this.grid.visible = false
    this.renderer.render(this.scene, this.camera)
    const source = this.renderer.domElement
    const side = Math.min(source.width, source.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    canvas.getContext('2d')!.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, size, size)
    this.grid.visible = gridVisible
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('capture failed'))), 'image/png'))
  }

  resetCamera() {
    this.frameContent()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.clearContent()
    this.controls.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private geometryFor(shape: PreviewShape): THREE.BufferGeometry {
    if (shape === 'cube') return new THREE.BoxGeometry(1.4, 1.4, 1.4)
    if (shape === 'plane') return new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2)
    return new THREE.SphereGeometry(1, 128, 64)
  }

  private async loadModel(file: AssetFile): Promise<THREE.Object3D> {
    const url = fileUrl(file.id)
    if (file.fileName.toLowerCase().endsWith('.obj')) {
      const object = await new OBJLoader().loadAsync(url)
      object.traverse((c) => {
        if (c instanceof THREE.Mesh) c.material = new THREE.MeshStandardMaterial({ color: '#c8ccd4', roughness: 0.6 })
      })
      return object
    }
    return (await new GLTFLoader().loadAsync(url)).scene
  }

  private async loadTextures(files: AssetFile[]) {
    const loader = new THREE.TextureLoader()
    const load = async (role: FileRole, srgb = false) => {
      const file = files.find((f) => f.role === role)
      if (!file) return undefined
      const texture = await loader.loadAsync(fileUrl(file.id))
      texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      this.textures.push(texture)
      return texture
    }
    const [map, normalMap, roughnessMap, metalnessMap, aoMap] = await Promise.all([
      load('BaseColor', true),
      load('Normal'),
      load('Roughness'),
      load('Metallic'),
      load('AmbientOcclusion'),
    ])
    return Object.fromEntries(
      Object.entries({ map, normalMap, roughnessMap, metalnessMap, aoMap }).filter(([, t]) => t),
    ) as Partial<Record<'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap', THREE.Texture>>
  }

  /** Располагает камеру так, чтобы объект целиком помещался в кадр, и ставит его на сетку. */
  private frameContent() {
    if (!this.content) return
    this.content.position.set(0, 0, 0)
    const box = new THREE.Box3().setFromObject(this.content)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    this.content.position.set(-center.x, -box.min.y, -center.z)
    const radius = Math.max(size.length() / 2, 0.01)
    const distance = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2))
    this.controls.target.set(0, size.y / 2, 0)
    this.camera.position.set(distance * 0.6, size.y / 2 + distance * 0.45, distance * 0.65)
    this.camera.near = distance / 100
    this.camera.far = distance * 100
    this.camera.updateProjectionMatrix()
    this.grid.scale.setScalar(Math.max(radius, 0.5))
  }

  private countStats() {
    let triangles = 0
    let vertices = 0
    let meshes = 0
    this.content?.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const geometry = child.geometry as THREE.BufferGeometry
        meshes += 1
        vertices += geometry.attributes.position.count
        triangles += geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3
      }
    })
    return { triangles: Math.round(triangles), vertices, meshes }
  }

  private clearContent() {
    if (this.content) {
      this.scene.remove(this.content)
      this.content.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose()
          const materials = Array.isArray(child.material) ? child.material : [child.material]
          materials.forEach((m) => m.dispose())
        }
      })
    }
    this.textures.forEach((t) => t.dispose())
    this.textures = []
    this.content = null
    this.material = null
  }
}
