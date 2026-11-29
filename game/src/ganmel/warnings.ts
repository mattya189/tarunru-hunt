import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Vector3 } from 'three'

export class GanmelWarnings {
  readonly root = new Group()
  private readonly lane = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xff843b, transparent: true, opacity: .30, depthWrite: false, toneMapped: false }))
  private readonly ring = new Mesh(new RingGeometry(.92, 1, 44).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffaa50, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }))
  private readonly fill = new Mesh(new RingGeometry(0, .92, 44).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffaa50, transparent: true, opacity: .16, depthWrite: false, toneMapped: false }))

  constructor() {
    this.root.add(this.lane, this.ring, this.fill)
    this.root.renderOrder = 2
    this.hide()
  }

  styleLane(color: number, opacity: number) {
    this.lane.material.color.setHex(color)
    this.lane.material.opacity = opacity
  }

  hide() { this.root.visible = false }

  circle(center: Vector3, radius: number, color: number) {
    this.root.visible = this.ring.visible = this.fill.visible = true
    this.lane.visible = false
    this.ring.material.color.setHex(color)
    this.fill.material.color.setHex(color)
    this.ring.position.set(center.x, center.y + .057, center.z)
    this.fill.position.copy(this.ring.position)
    this.ring.scale.setScalar(radius)
    this.fill.scale.setScalar(radius)
  }

  line(origin: Vector3, direction: Vector3, length: number, width: number, berserk: boolean) {
    this.root.visible = this.lane.visible = true
    this.ring.visible = this.fill.visible = false
    this.lane.material.color.setHex(berserk ? 0xff573c : 0xff9c50)
    this.lane.position.copy(origin).addScaledVector(direction, length / 2)
    this.lane.position.y += .055
    this.lane.rotation.y = Math.atan2(direction.x, direction.z)
    this.lane.scale.set(width, 1, length)
  }
}
