import * as THREE from 'three'
import type { IslandModelName, IslandTheme } from './themes'

export type IslandModels = Partial<Record<IslandModelName, THREE.Object3D>>

export class IslandKit {
  constructor(readonly theme: IslandTheme, readonly models: IslandModels) {}

  mat(color: number, extra: THREE.MeshStandardMaterialParameters & { glowable?: boolean } = {}) {
    const { glowable, ...rest } = extra
    const glow = this.theme.glow && glowable
    return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...(glow ? { emissive: color, emissiveIntensity: 0.6 } : {}), ...rest })
  }

  mesh(geo: THREE.BufferGeometry, material: THREE.Material, shadow = true, outline = true) {
    const m = new THREE.Mesh(geo, material)
    m.castShadow = shadow
    m.receiveShadow = true
    if (outline && this.theme.outline !== undefined) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: this.theme.outline })))
    return m
  }

  at(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, castShadow = true) {
    const mesh = this.mesh(geometry, material, castShadow)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }

  neonEdges(geo: THREE.BufferGeometry, color: number) {
    return new THREE.LineSegments(new THREE.EdgesGeometry(geo, 20), new THREE.LineBasicMaterial({ color }))
  }

  glowMesh(geo: THREE.BufferGeometry, color: number) {
    // toneMapped off so bloom picks the colour up on night templates
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, toneMapped: false }))
  }

  model(name: IslandModelName, scale = 1) {
    const source = this.models[name]
    if (!source) return null
    const copy = source.clone(true)
    copy.scale.setScalar(scale)
    copy.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
    return copy
  }
}
