import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, type Vector3 } from 'three'

import type { KogobonAttack } from './config'

const radialSteps = 6
const angularSteps = 60

export class KogobonTelegraph {
  private readonly positions = new Float32Array(radialSteps * angularSteps * 18)
  private lesson=false
  private readonly colors=new Float32Array(this.positions.length).fill(1)
  private readonly geometry = new BufferGeometry()
  readonly mesh = new Mesh(this.geometry, new MeshBasicMaterial({
    color: 0xff783e, vertexColors:true, opacity: .32, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
  }))

  constructor(private readonly height: (x: number, z: number) => number) {
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('color',new BufferAttribute(this.colors,3))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.hide()
  }

  show(center: Vector3, yaw: number, radius: number, halfAngle: number, kind?:KogobonAttack) {
    this.lesson=kind!==undefined
    this.mesh.material.color.setHex(kind==='scream'?0xffbf70:kind==='slam'?0xff805d:kind==='jump'?0xff7252:0xff783e)
    let offset = 0
    const radii = [0, .19, .38, .57, .76, .94, 1]
    const vertex = (radial: number, angular: number) => {
      const angle = yaw + halfAngle * (2 * angular / angularSteps - 1)
      const distance = radii[radial] * radius
      const x = center.x + Math.sin(angle) * distance
      const z = center.z + Math.cos(angle) * distance
      const edge=radial>=5 || kind==='scream' && (angular<3||angular>angularSteps-3)
      const band=kind==='jump' && (radial===2 || radial===4)
      const tint=!kind||edge ? 1 : band ? .82 : .57
      this.colors[offset]=tint;this.colors[offset+1]=tint;this.colors[offset+2]=tint
      this.positions[offset++] = x
      this.positions[offset++] = this.height(x, z) + .085
      this.positions[offset++] = z
    }
    for (let r = 0; r < radialSteps; r++) for (let a = 0; a < angularSteps; a++) {
      vertex(r,a); vertex(r+1,a); vertex(r+1,a+1)
      vertex(r,a); vertex(r+1,a+1); vertex(r,a+1)
    }
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.color.needsUpdate = true
    this.mesh.visible = true
    this.pulse(0)
  }

  pulse(progress: number) { this.mesh.material.opacity = this.lesson ? .38 + .19*progress : .27 + .23*progress }
  hide() { this.mesh.visible = false }
}
