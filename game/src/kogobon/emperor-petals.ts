import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Vector3 } from 'three'

export class EmperorPetals {
  readonly root = new Group()
  private readonly material = new MeshBasicMaterial({
    color: 0xffb8d2, opacity: .8, transparent: true, depthWrite: false, side: DoubleSide,
  })
  private readonly geometry = new PlaneGeometry(.19, .105)
  private readonly petals = Array.from({ length: 18 }, () => new Mesh(this.geometry, this.material))

  constructor() {
    this.root.visible = false
    this.root.add(...this.petals)
  }

  show(origin: Vector3, time: number, opacity: number) {
    this.root.visible = true
    this.root.position.copy(origin)
    this.material.opacity = opacity
    this.petals.forEach((petal, index) => {
      const angle = index * 2.4 + time * (1.5 + index % 3 * .2)
      const radius = .8 + index % 6 * .46 + time * .7
      petal.position.set(Math.cos(angle) * radius, .5 + index % 5 * .35 + Math.sin(angle * 2) * .23 + time * .48, Math.sin(angle) * radius)
      petal.rotation.set(angle, angle * .6, angle * 1.4)
    })
  }

  hide() { this.root.visible = false }
}
