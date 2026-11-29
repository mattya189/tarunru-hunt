import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three'
import type { Arena } from '../world'

export const fire = 0xff742f
export const frost = 0x7ee1ff
export const spreadRadius = 11

type Mark = Mesh<BufferGeometry, MeshBasicMaterial>

export class WyvernVisuals {
  readonly root = new Group()
  private readonly ground = new Group()
  private readonly circle = new RingGeometry(.94, 1, 60).rotateX(-Math.PI / 2)
  private readonly strip = new BoxGeometry(2, .025, 1).translate(0, 0, .5)
  private readonly spike = new ConeGeometry(.29, .92, 5)
  private readonly fans = new Map<number, BufferGeometry>()
  private readonly trails = new Float32Array(18 * 9)
  private readonly ribbon = this.make(new BufferGeometry(), this.root)
  private readonly frostSpines = Array.from({ length: 4 }, () => this.make(this.spike, this.root))
  private readonly marks = Array.from({ length: 24 }, () => this.make(this.circle, this.ground))
  private readonly oldBlade = new Vector3()
  private readonly oldEdge = new Vector3()
  private trailSegments = 0
  private shown = 0
  private ice = false

  constructor(private readonly arena: Arena) {
    this.root.add(this.ground)
    this.ribbon.geometry.setAttribute('position', new BufferAttribute(this.trails, 3))
    this.ribbon.renderOrder = 5
    this.hide()
  }

  begin(ice: boolean) {
    this.ice = ice
    this.shown = 0
    this.ground.visible = true
  }

  end() {
    for (let i = this.shown; i < this.marks.length; i++) this.marks[i].visible = false
  }

  hide() {
    this.ground.visible = this.ribbon.visible = false
    this.trailSegments = 0
    for (const mesh of this.frostSpines) mesh.visible = false
  }

  ring(center: Vector3, radius: number, alpha = .85, color?: number) {
    this.mark(this.circle, center, alpha, color)?.scale.setScalar(radius)
  }

  lane(origin: Vector3, yaw: number, length: number, halfWidth: number, opacity = .36, color?: number) {
    const mesh = this.mark(this.strip, origin, opacity, color)
    if (!mesh) return
    mesh.rotation.y = yaw
    mesh.scale.set(halfWidth, 1, length)
  }

  sector(center: Vector3, yaw: number, range: number, halfAngle: number) {
    let geometry = this.fans.get(halfAngle)
    if (!geometry) {
      const points: number[] = []
      for (let i = 0; i < 18; i++) {
        const a = halfAngle * (2 * i / 18 - 1)
        const b = a + halfAngle * 2 / 18
        points.push(0, 0, 0, Math.sin(a), 0, Math.cos(a), Math.sin(b), 0, Math.cos(b))
      }
      geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
      this.fans.set(halfAngle, geometry)
    }
    const fan = this.mark(geometry, center, .24)
    if (fan) {
      fan.rotation.y = yaw
      fan.scale.setScalar(range)
    }
  }

  crystal(center: Vector3, remaining: number, radius: number) {
    this.ring(center, radius, .63 + .25 * Math.sin(remaining * 17), frost)
    const crystal = this.mark(this.spike, center, .91, frost)
    if (crystal) {
      crystal.position.y += .32
      crystal.scale.set(1.2, 1.1 + radius * .2, 1.2)
      crystal.rotation.set(.22, radius, -.22)
    }
  }

  iceTail(a: Vector3, b: Vector3, ice: boolean, time: number) {
    this.frostSpines.forEach((mesh, i) => {
      mesh.visible = ice
      if (!ice) return
      mesh.position.copy(a).lerp(b, i / this.frostSpines.length)
      mesh.position.y += .18
      mesh.material.color.setHex(i % 2 ? 0x91dcff : 0xccf4ff)
      mesh.material.opacity = .65 + Math.sin(time * 7 + i) * .15
      mesh.scale.setScalar(.65 - i * .09)
      mesh.rotation.set(.3, time + i, -.32)
    })
  }

  trail(edge: Vector3, tip: Vector3, active: boolean, color: number) {
    if (!active) { this.trailSegments = 0; this.ribbon.visible = false; return }
    if (this.trailSegments) {
      this.trails.copyWithin(18, 0)
      this.trails.set([
        edge.x, edge.y, edge.z, tip.x, tip.y, tip.z, this.oldEdge.x, this.oldEdge.y, this.oldEdge.z,
        tip.x, tip.y, tip.z, this.oldBlade.x, this.oldBlade.y, this.oldBlade.z, this.oldEdge.x, this.oldEdge.y, this.oldEdge.z,
      ])
    }
    this.trailSegments = Math.min(this.trails.length / 18 + 1, this.trailSegments + 1)
    this.oldEdge.copy(edge)
    this.oldBlade.copy(tip)
    this.ribbon.geometry.setDrawRange(0, (this.trailSegments - 1) * 6)
    this.ribbon.geometry.attributes.position.needsUpdate = true
    this.ribbon.material.color.setHex(color)
    this.ribbon.material.opacity = .57
    this.ribbon.visible = this.trailSegments > 1
  }

  private mark(geometry: BufferGeometry, p: Vector3, opacity: number, color = this.ice ? frost : fire) {
    const mesh = this.marks[this.shown++]
    if (!mesh) return
    mesh.geometry = geometry
    mesh.material.color.setHex(color)
    mesh.material.opacity = opacity
    mesh.visible = true
    mesh.rotation.set(0, 0, 0)
    mesh.scale.setScalar(1)
    mesh.position.set(p.x, this.arena.height(p.x, p.z) + .065, p.z)
    return mesh
  }

  private make(geometry: BufferGeometry, owner: Group): Mark {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2,
    }))
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    owner.add(mesh)
    return mesh
  }
}
