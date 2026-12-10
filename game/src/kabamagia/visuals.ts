import { BoxGeometry, DodecahedronGeometry, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three'
import type { Arena } from '../world'

export const mudColor = 0x854f30
export const splashColor = 0xb57542

export class MudVisuals {
  readonly root = new Group()
  private readonly stone = new DodecahedronGeometry(1, 0)
  private readonly wet = new MeshStandardMaterial({ color: mudColor, roughness: .53 })
  private readonly dark = new MeshStandardMaterial({ color: 0x483021, roughness: .66 })
  private readonly ring = new RingGeometry(.94, 1, 56)
  private readonly box = new BoxGeometry(1, .025, 1)
  private readonly warning = new MeshBasicMaterial({ color: 0xf2bc73, transparent: true, opacity: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  private readonly waveInk = new MeshBasicMaterial({ color: 0xd0813f, transparent: true, opacity: .79, depthWrite: false })
  private readonly markers = Array.from({ length: 8 }, () => new Mesh(this.ring, this.warning))
  private readonly lane = new Mesh(this.box, this.warning)
  private readonly waveRing = new Mesh(this.ring, this.waveInk)
  private readonly waveClods = new InstancedMesh(this.stone, this.wet, 36)
  private readonly cracks = new InstancedMesh(this.box, new MeshBasicMaterial({ color: 0x3f2318 }), 16)
  private readonly instance = new Object3D()
  private readonly playerDirt = Array.from({ length: 7 }, () => new Mesh(this.stone, this.dark))
  private readonly bossDirt = Array.from({ length: 9 }, () => new Mesh(this.stone, this.dark))
  readonly shots = Array.from({ length: 3 }, () => ({
    mesh: new Mesh(this.stone, this.wet), start: new Vector3(), end: new Vector3(), age: 0, flight: 0, active: false, launched:false,
  }))

  constructor() {
    for (const mesh of [...this.markers, this.waveRing]) mesh.rotation.x = -Math.PI / 2
    for (const mesh of [this.waveClods,this.cracks]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
    }
    this.root.add(...this.markers, this.lane, this.waveRing, this.waveClods, this.cracks, ...this.playerDirt, ...this.bossDirt,
      ...this.shots.map(shot => shot.mesh))
    this.reset()
  }

  clearWarnings() {
    for (const marker of this.markers) marker.visible = false
    this.lane.visible = false
  }

  circle(i: number, x: number, y: number, z: number, radius: number) {
    const marker = this.markers[i]
    marker.position.set(x, y + .05, z)
    marker.scale.setScalar(radius)
    marker.visible = true
  }

  hideCircle(i: number) { this.markers[i].visible = false }

  path(x: number, y: number, z: number, yaw: number, length: number, width: number) {
    this.lane.position.set(x + Math.sin(yaw) * length / 2, y + .045, z + Math.cos(yaw) * length / 2)
    this.lane.rotation.y = yaw
    this.lane.scale.set(width, 1, length)
    this.lane.visible = true
  }

  wave(origin: Vector3, radius: number, arena: Arena) {
    this.waveRing.visible = radius > 0
    this.waveRing.position.set(origin.x, origin.y + .075, origin.z)
    this.waveRing.scale.setScalar(Math.max(radius, .001))
    this.waveClods.count = this.cracks.count = 0
    if (radius <= 0) return
    const part = this.instance
    for (let i=0; i<36; i++) {
      const angle = i / 36 * Math.PI * 2
      const x = origin.x + Math.cos(angle) * radius, z = origin.z + Math.sin(angle) * radius
      if (arena.edgeDistance(x,z) <= 0) continue
      const crest = .61 + .42 * Math.sin(i * 17 + radius * 1.4)
      part.position.set(x, arena.height(x,z) + crest * .46, z)
      part.rotation.set(i, angle, Math.sin(radius+i)*.6)
      part.scale.set(.43+radius*.024, crest, .44)
      part.updateMatrix()
      this.waveClods.setMatrixAt(this.waveClods.count++,part.matrix)
    }
    this.waveClods.instanceMatrix.needsUpdate = true
    for (let i=0; i<16; i++) {
      const angle = i * 2.39996
      const length = Math.min(radius, 1.3 + i % 5 * .88)
      const x = origin.x + Math.sin(angle) * length * .58, z = origin.z + Math.cos(angle) * length * .58
      if (arena.edgeDistance(x,z) <= .5) continue
      part.position.set(x, arena.height(x,z)+.038, z)
      part.rotation.set(0,angle+.15*Math.sin(i*16),0)
      part.scale.set(.022+i%3*.024, .18, length)
      part.updateMatrix()
      this.cracks.setMatrixAt(this.cracks.count++,part.matrix)
    }
    this.cracks.instanceMatrix.needsUpdate = true
  }

  coat(player: Vector3, playerYaw: number, muddy: boolean, boss: Vector3, bossYaw: number, power: number) {
    for (let i=0; i<this.playerDirt.length; i++) {
      const mesh = this.playerDirt[i]
      mesh.visible = muddy
      if (!muddy) continue
      const angle = i * 2.4 + playerYaw
      mesh.position.set(player.x + Math.cos(angle) * .3, player.y + .24 + (i % 4) * .31, player.z + Math.sin(angle) * .27)
      mesh.scale.set(.16, .11, .13)
    }
    for (let i=0; i<this.bossDirt.length; i++) {
      const mesh = this.bossDirt[i]
      mesh.visible = power >= 30 && i < Math.floor(power / 10)
      if (!mesh.visible) continue
      const angle = i * 1.74
      const x = Math.cos(angle) * (1.05 + i % 2 * .21), z = -.75 + Math.sin(angle) * 1.22
      mesh.position.set(boss.x + x * Math.cos(bossYaw) + z * Math.sin(bossYaw), boss.y + .82 + i % 3 * .58,
        boss.z - x * Math.sin(bossYaw) + z * Math.cos(bossYaw))
      mesh.scale.set(.36, .24, .40)
    }
  }

  reset() {
    this.clearWarnings()
    this.waveClods.count = this.cracks.count = 0
    for (const mesh of [this.waveRing, ...this.playerDirt, ...this.bossDirt]) mesh.visible = false
    for (const shot of this.shots) shot.launched = shot.active = shot.mesh.visible = false
  }
}
