import {
  CanvasTexture, DoubleSide, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
  PerspectiveCamera, Shape, ShapeGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { SoundCue } from '../battle-audio'
import type { IntroCues } from '../monster-intro'
import { ContactShadow } from '../contact'
import { clamp, mix, smooth } from '../math'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'

const duration = 10
const reveal = 3.32
const leap = 4.58
const impact = 5.62
const heroCut = 7.25
const roar = 7.88
const birdZ = -8
const landingX = 1.6
const landingZ = -8.5
const stride = .68
const swanUrl = import.meta.env.BASE_URL + 'models/cutscenes/swan.glb'

const cues: readonly [number, SoundCue, number][] = [
  [.37, 'footstep', .38], [.71, 'footstep', .38], [1.05, 'footstep', .38],
  [1.39, 'footstep', .38], [1.73, 'footstep', .38], [2.07, 'footstep', .38],
  [2.41, 'footstep', .38], [2.75, 'footstep', .38], [3.09, 'footstep', .38],
  [reveal + .18, 'earth-slam', .35],
  [leap, 'wing-dive', .72],
  [impact, 'elastic-slam', 1.04],
  [impact + .05, 'earth-slam', .66],
  [roar, 'kogobon-voice-1', 1],
  [roar + .14, 'air-pressure', .55],
]

function fraction(time: number, start: number, end: number) {
  return clamp((time - start) / (end - start), 0, 1)
}

function dustTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  for (const [x,y,r] of [[29,32,25],[39,28,21],[20,38,18],[43,42,16]]) {
    const gradient = context.createRadialGradient(x,y,0,x,y,r)
    gradient.addColorStop(0,'#fff9')
    gradient.addColorStop(.46,'#fff5')
    gradient.addColorStop(1,'#fff0')
    context.fillStyle = gradient
    context.fillRect(0,0,64,64)
  }
  return new CanvasTexture(canvas)
}

function featherGeometry() {
  const outline = new Shape()
  outline.moveTo(0,-.5)
  outline.quadraticCurveTo(-.45,-.28,-.43,.07)
  outline.quadraticCurveTo(-.35,.45,.22,.5)
  outline.quadraticCurveTo(.55,.22,.39,-.13)
  outline.quadraticCurveTo(.24,-.38,0,-.5)
  return new ShapeGeometry(outline, 5)
}

export class KogobonIntro {
  readonly camera = new PerspectiveCamera(36, 1, .05, 165)
  readonly root = new Object3D()
  private readonly birdShadow = new ContactShadow(.86,.7)
  private readonly monsterShadow = new ContactShadow(1.55,.72)
  private readonly actor: Object3D
  private readonly body: Object3D
  private readonly neck: Object3D
  private readonly head: Object3D
  private readonly legs: Object3D[]
  private readonly feet: Object3D[]
  private readonly wings: Object3D[]
  private readonly dustMap = dustTexture()
  private readonly dust = Array.from({length: 16}, () => new Sprite(new SpriteMaterial({
    map: this.dustMap, color: 0xb59b72, opacity: 0, depthWrite: false, toneMapped: false,
  })))
  private readonly feathers = new InstancedMesh(
    featherGeometry(), new MeshBasicMaterial({color:0xf4eee0,side:DoubleSide}), 21,
  )
  private readonly featherPose = new Object3D()
  private readonly aim = new Vector3()
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private time = 0
  private nextCue = 0

  static async create() {
    const asset = await new GLTFLoader().loadAsync(swanUrl)
    return new KogobonIntro(asset.scene)
  }

  private constructor(bird: Object3D) {
    const part = (name: string) => {
      const object = bird.getObjectByName(name)
      if (!object) throw new Error(`白鳥のパーツ「${name}」が見つからない`)
      return object
    }
    this.actor = part('Swan')
    this.body = part('Body')
    this.neck = part('Neck')
    this.head = part('Head')
    this.legs = [part('LegL'), part('LegR')]
    this.feet = [part('FootL'), part('FootR')]
    this.wings = [part('WingL'), part('WingR')]
    bird.traverse(node => { if (node instanceof Mesh) node.castShadow = true })
    this.root.add(bird, this.birdShadow.mesh, this.monsterShadow.mesh, this.feathers, ...this.dust)
    this.feathers.frustumCulled = false
    this.feathers.visible = false
  }

  reset() {
    this.time = 0
    this.nextCue = 0
  }

  advance(dt: number, arena: Arena, monster: MonsterModel, audio: IntroCues, overlay: HTMLElement) {
    const t = this.time = Math.min(duration, this.time + dt)
    this.poseBird(t, arena)
    this.poseMonster(t, dt, arena, monster)
    this.poseImpact(t, arena)
    this.frameCamera(t)
    arena.updateCameraVisibility(dt, this.camera.position, this.aim)
    const title = smooth((t - (roar + .02)) / .17)
    const dark = Math.max(1 - smooth(t / .38), smooth((t - 9.58) / .42))
    overlay.style.setProperty('--intro-title', String(title))
    overlay.style.setProperty('--intro-dark', String(dark))
    while (this.nextCue < cues.length && cues[this.nextCue][0] <= t) {
      const [, cue, gain] = cues[this.nextCue++]
      audio.play(cue, undefined, gain)
    }
    return t >= duration
  }

  private poseBird(t: number, arena: Arena) {
    const walk = Math.min(t,reveal)
    const turn = smooth(fraction(t,reveal,reveal+.55))
    const run = fraction(t,4.67,impact)
    const fall = fraction(t,impact,6.68)
    const gait = (walk/stride + run*2.55) * Math.PI * 2
    const walking = t < reveal || run > 0 && run < 1
    const flap = smooth(fraction(t,4.72,5.13)) * (1-smooth(fraction(t,6.34,6.68)))
    const x = -2.46 + walk*.85 + run*.74 - fall*.77
    const z = birdZ + run*.26 + fall*2.6
    const ground = arena.height(x,z)
    const airborne = Math.sin(fall*Math.PI)*.85
    this.actor.position.set(x,ground+airborne,z)
    this.actor.rotation.set(fall*1.42, Math.PI/2 - turn*.36 + run*.46 - fall*2.5, -fall*2.75)
    this.actor.visible = this.birdShadow.mesh.visible = t < 6.68
    this.body.position.y = .49 + (walking ? Math.cos(gait*2)*.018 : .022*turn) + airborne*.12
    this.neck.rotation.x = (walking ? Math.sin(gait*2)*.062 : 0) - turn*.19 + run*.5 + fall*.28
    this.neck.rotation.y = -turn*(1-run)*.84
    this.head.rotation.y = -turn*(1-run)*.34
    this.head.rotation.x = -this.neck.rotation.x*.6
    for (let i=0; i<2; i++) {
      const step = gait+i*Math.PI
      const lift = walking ? Math.max(0,Math.sin(step)) : 0
      this.legs[i].rotation.x = (walking ? Math.cos(step)*(.30+run*.19) : 0) - fall*.94
      this.legs[i].position.y = .392 + lift*.094
      this.feet[i].rotation.x = -this.legs[i].rotation.x + lift*.6
      const side = i===0 ? -1 : 1
      const beat = Math.sin((t-4.67)*26-i*.16)
      this.wings[i].rotation.set(-flap*(.37+beat*.28), -side*flap*(1.11+beat*.23), side*flap*(.48+beat*.44))
    }
    this.birdShadow.follow(this.aim.set(x,ground,z),.58*(1-fall))
  }

  private poseMonster(t: number, dt: number, arena: Arena, monster: MonsterModel) {
    const charge = fraction(t,reveal+.19,leap)
    const jump = fraction(t,leap,impact)
    const turn = smooth(fraction(t,6.96,roar))
    const x = mix(4.5,landingX,jump)
    const z = mix(-14.2,landingZ,jump)
    const floor = arena.height(x,z)
    monster.root.visible = t >= reveal
    monster.root.position.set(x,floor,z)
    monster.root.rotation.y = mix(-.46,.15,turn)
    if (t < leap) monster.animate('kogobonJumpCharge',dt,charge)
    else if (t < impact) monster.animate('kogobonJump',dt,jump)
    else if (t < heroCut) monster.animate('kogobonRecovery',dt,fraction(t,impact,heroCut))
    else if (t < roar) monster.animate('kogobonScreamCharge',dt,fraction(t,heroCut,roar))
    else monster.animate('kogobonScream',dt,fraction(t,roar,9.65))
    this.monsterShadow.mesh.visible = monster.root.visible
    this.monsterShadow.follow(this.aim.set(x,floor,z),.7-Math.sin(jump*Math.PI)*.42)
  }

  private poseImpact(t: number, arena: Arena) {
    const air = t-impact
    const active = air >= 0 && air < 1.62
    const floor = arena.height(landingX,landingZ)
    this.feathers.visible = active
    this.dust.forEach((cloud,i) => {
      cloud.visible = active
      if (!active) return
      const angle = i*2.39996
      const spread = (1-Math.exp(-air*3.1)) * (1.16+(i%6)*.24)
      const rise = Math.sin(Math.min(1,air/1.62)*Math.PI*.84)*(.18+(i%5)*.22)
      cloud.position.set(landingX+Math.cos(angle)*spread, floor+.13+rise, landingZ+Math.sin(angle)*spread)
      cloud.scale.setScalar(.62+air*(.89+(i%4)*.25))
      cloud.material.rotation = angle
      cloud.material.opacity = .69*smooth(air/.12)*(1-smooth((air-.19)/1.43))
    })
    if (!active) return
    for (let i=0; i<this.feathers.count; i++) {
      const angle = i*2.39996
      const distance = air*(.77+(i%8)*.28)
      const height = Math.max(.11,.4+air*(2.2+(i%5)*.46)-air*air*2.55)
      const size = (.08+(i%4)*.024) * (1-smooth((air-1.12)/.5))
      const pose = this.featherPose
      pose.position.set(landingX+Math.cos(angle)*distance-.37*air,
        floor+height, landingZ+Math.sin(angle)*distance+.52*air)
      pose.rotation.set(angle+air*7,angle*.4+air*9,angle+air*5)
      pose.scale.set(size,size*2.45,1)
      pose.updateMatrix()
      this.feathers.setMatrixAt(i,pose.matrix)
    }
    this.feathers.instanceMatrix.needsUpdate = true
  }

  private frameCamera(t: number) {
    const camera = this.camera
    if (t < reveal) {
      const {x,y,z} = this.actor.position
      camera.fov = 32
      camera.position.set(x+mix(2.15,1.48,t/reveal), y+.78+t*.105, z+3.05)
      this.aim.set(x+.24,y+.71,z+.02)
    } else if (t < heroCut) {
      const creep = smooth(fraction(t,reveal,impact))
      const shock = this.reducedMotion || t < impact ? 0 :
        Math.sin((t-impact)*55) * (1-fraction(t,impact,impact+.44)) * .105
      const airborne = t < leap || t > impact ? 0 : Math.sin(fraction(t,leap,impact)*Math.PI)
      camera.fov = 43+airborne*5
      camera.position.set(mix(-1.9,-.8,creep)+shock, 1.75+shock, mix(-2.85,-3.85,creep))
      this.aim.set(mix(1.82,1.54,creep),mix(1.18,.99,creep)+airborne*.66,mix(-10.55,-8.9,creep))
    } else {
      const push = smooth(fraction(t,heroCut,9.7))
      const shock = this.reducedMotion || t < roar ? 0 :
        Math.sin((t-roar)*48) * (1-fraction(t,roar,roar+.36)) * .052
      camera.fov = 39
      camera.position.set(2.18+shock,1.08+shock,mix(-3.07,-3.59,push))
      // Keep the monster to the right, with open sky behind the vertical name.
      this.aim.set(.62,1.59,-8.48)
    }
    camera.updateProjectionMatrix()
    camera.lookAt(this.aim)
  }
}
