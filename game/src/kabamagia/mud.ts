import { DodecahedronGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'

export class SeekingMud {
  readonly mesh: InstancedMesh
  readonly items: { active: boolean; x: number; z: number; radius: number }[]
  count = 0
  private readonly transform = new Object3D()

  constructor(capacity: number) {
    this.items = Array.from({ length: capacity }, () => ({ active: false, x: 0, z: 0, radius: 0 }))
    this.mesh = new InstancedMesh(new DodecahedronGeometry(1, 1),
      new MeshStandardMaterial({ color: 0x4d2b1f, roughness: .43 }), capacity * 3)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }

  spawn(x: number, z: number, radius: number) {
    const slot = this.items.find(item => !item.active)
    if (!slot) return false
    slot.active = true
    slot.x = x
    slot.z = z
    slot.radius = radius
    this.count++
    return true
  }

  reset() {
    for (const item of this.items) item.active = false
    this.mesh.count = this.count = 0
  }

  step(dt: number, time: number, target: Vector3, player: Vector3, speed: number,
    height: (x: number, z: number) => number, contact: () => void, absorb: (x: number, z: number) => void) {
    let written = 0
    const transform = this.transform
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i]
      if (!item.active) continue
      const dx = target.x - item.x, dz = target.z - item.z
      const distance = Math.hypot(dx, dz)
      const step = Math.min(speed * dt, distance)
      if (distance > .0001) {
        item.x += dx / distance * step
        item.z += dz / distance * step
      }
      if ((player.x - item.x) ** 2 + (player.z - item.z) ** 2 <= (item.radius + .22) ** 2) contact()
      if (distance - step < 1.24) {
        item.active = false
        this.count--
        absorb(item.x, item.z)
        continue
      }
      const angle = Math.atan2(dx, dz)
      for (let lobe = 0; lobe < 3; lobe++) {
        const taper = lobe ? .54 - lobe * .08 : .81
        const wobble = Math.sin(time * 8 + i * 3 + lobe * 2)
        const offset = (lobe === 1 ? -.53 : lobe === 2 ? .40 : 0) * item.radius
        transform.position.set(item.x + Math.sin(angle) * offset, height(item.x, item.z) + .068,
          item.z + Math.cos(angle) * offset)
        transform.rotation.y = angle + wobble * .19
        transform.scale.set(item.radius * taper * (.84 + wobble * .08), .12 + taper * .15 + wobble * .04,
          item.radius * taper * 1.18)
        transform.updateMatrix()
        this.mesh.setMatrixAt(written++, transform.matrix)
      }
    }
    this.mesh.count = written
    this.mesh.instanceMatrix.needsUpdate = written > 0
  }
}
