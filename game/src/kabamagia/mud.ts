import { Color, DodecahedronGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, Vector3 } from 'three'

export class SeekingMud {
  readonly mesh: InstancedMesh
  readonly items: { active: boolean; x: number; z: number; radius: number }[]
  count = 0
  private readonly transform = new Object3D()

  private readonly tint=new Color()

  constructor(capacity: number, private readonly wetProfile=false) {
    this.items = Array.from({ length: capacity }, () => ({ active: false, x: 0, z: 0, radius: 0 }))
    this.mesh = new InstancedMesh(new DodecahedronGeometry(1, 1),
      new MeshStandardMaterial({ color: wetProfile?0xffffff:0x4d2b1f, roughness: wetProfile?.31:.43 }), capacity * (wetProfile?5:3))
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

  take(test:(x:number,z:number,r:number)=>boolean,onTake:(x:number,z:number)=>void) {
    for (const item of this.items) {
      if (!item.active || !test(item.x,item.z,item.radius)) continue
      item.active=false
      this.count--
      onTake(item.x,item.z)
    }
  }

  reset() {
    for (const item of this.items) item.active = false
    this.mesh.count = this.count = 0
  }

  step(dt: number, time: number, target: Vector3, player: Vector3, speed: number,
    height: (x: number, z: number) => number, contact: () => void, absorb: (x: number, z: number) => void, hold?: (x:number,z:number)=>boolean) {
    let written = 0
    const transform = this.transform
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i]
      if (!item.active) continue
      const dx = target.x - item.x, dz = target.z - item.z
      const distance = Math.hypot(dx, dz)
      const frozen=hold?.(item.x,item.z) ?? false
      const step = frozen ? 0 : Math.min(speed * dt, distance)
      if (distance > .0001) {
        item.x += dx / distance * step
        item.z += dz / distance * step
      }
      if ((player.x - item.x) ** 2 + (player.z - item.z) ** 2 <= (item.radius + .22) ** 2) contact()
      if (!frozen && distance - step < 1.24) {
        item.active = false
        this.count--
        absorb(item.x, item.z)
        continue
      }
      const angle = Math.atan2(dx, dz)
      if(this.wetProfile) {
        // A low connected slick, a thicker advancing lip, and irregular torn edges.
        for(let j=0;j<5;j++) {
          const w=Math.sin(time*7+i*4+j*2), a=angle+j*2.39996
          const r=item.radius*(j<1?0:j===1?.26:.42+.06*w)
          const x=item.x+Math.sin(a)*r,z=item.z+Math.cos(a)*r
          transform.position.set(x,height(x,z)+(j===1?.066:.039),z)
          transform.rotation.set(0,a+.22*w,0)
          const s=item.radius*(j===0?.76:j===1?.56:.27+.05*w)
          transform.scale.set(s*(.86+Math.abs(w)*.14),j===1?.11+.029*w:.055+.018*w,s*1.07)
          transform.updateMatrix()
          this.mesh.setMatrixAt(written,transform.matrix)
          this.mesh.setColorAt(written++,this.tint.setHex(j===1?0x62412e:j===0?0x563622:j===2?0x785039:0x533822))
        }
        continue
      }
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
    if(written && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate=true
  }
}
