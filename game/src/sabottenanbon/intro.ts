import { loadGameModel } from '../battle-assets'
import {
  CanvasTexture, InstancedMesh, Mesh, MeshStandardMaterial, Object3D,
  PerspectiveCamera, Sprite, SpriteMaterial, Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { SoundCue } from '../battle-audio'
import type { IntroCues } from '../monster-intro'
import { ContactShadow } from '../contact'
import { clamp, mix, smooth } from '../math'
import type { MonsterIntro } from '../monster-intro'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'

const duration = 13.68
const notice = 3.75
const reveal = 4.35
const windup = 5.48
const hit = 6.58
const hero = 8.43
const volleyStart = 8.74
const roar = 10.48
const camelZ = -9
const hitX = -.81
const bossX = .38
const bossZ = -8.95
const stride = 1.26
const speed = .91
const modelBase = 'models/'
const up = new Vector3(0,1,0)
const volleys = [
  {time:9.47,node:'socket_hand_R',angle:-.79},
  {time:9.75,node:'socket_hand_L',angle:.79},
  {time:10.03,node:'socket_head',angle:0},
] as const

const cues: readonly [number, SoundCue, number][] = [
  [.14,'footstep',.91], [.38,'footstep',.61], [.77,'footstep',.91], [1.01,'footstep',.61],
  [1.4,'footstep',.91], [1.64,'footstep',.61], [2.03,'footstep',.91], [2.27,'footstep',.61],
  [2.66,'footstep',.91], [2.9,'footstep',.61], [3.29,'footstep',.91], [3.53,'footstep',.61],
  [4.83,'footstep',1.16], [5.27,'footstep',1.06], [6.1,'beast-swipe',.81],
  [hit,'hit-flesh',.93], [hit+.05,'earth-slam',1.01], [7.29,'earth-slam',.61],
  [volleyStart+.32,'magic-charge',.45],
  [volleys[0].time,'thorn-volley',.91], [volleys[1].time,'thorn-volley',1.02], [volleys[2].time,'thorn-volley',1.2],
  [roar+.31,'sabottenanbon-voice-5',1], [roar+.44,'air-pressure',.57],
]

function progress(t: number, from: number, to: number) {
  return clamp((t-from)/(to-from),0,1)
}

function dustTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const context = canvas.getContext('2d')!
  for (const [x,y,r] of [[26,33,24],[39,27,20],[40,40,19],[21,24,16]]) {
    const gradient = context.createRadialGradient(x,y,0,x,y,r)
    gradient.addColorStop(0,'#fff8')
    gradient.addColorStop(.5,'#fff4')
    gradient.addColorStop(1,'#fff0')
    context.fillStyle = gradient
    context.fillRect(0,0,64,64)
  }
  return new CanvasTexture(canvas)
}

interface Leg {
  upper: Object3D
  lower: Object3D
  foot: Object3D
  phase: number
  bend: number
}

interface Needle {
  released: number
  origin: Vector3
  velocity: Vector3
  size: number
}

export class SabottenanbonIntro implements MonsterIntro {
  readonly camera = new PerspectiveCamera(39,1,.05,165)
  readonly root = new Object3D()
  private readonly camelShadow = new ContactShadow(1.18,.6)
  private readonly bossShadow = new ContactShadow(1.55,.7)
  private readonly camel: Object3D
  private readonly body: Object3D
  private readonly neck: Object3D
  private readonly head: Object3D
  private readonly tail: Object3D
  private readonly legs: Leg[]
  private readonly thornMeshes: InstancedMesh[]
  private readonly needles: Needle[] = []
  private readonly aim = new Vector3()
  private readonly scratch = new Vector3()
  private readonly axis = new Vector3()
  private readonly pose = new Object3D()
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly dustMap = dustTexture()
  private readonly dust = Array.from({length:20},() => new Sprite(new SpriteMaterial({
    map:this.dustMap, color:0xc0a173, opacity:0, depthWrite:false, toneMapped:false,
  })))
  private time = 0
  private nextCue = 0
  private nextVolley = 0

  static async create() {
    const loader = new GLTFLoader()
    const [camel,thorn] = await Promise.all([
      loadGameModel(modelBase+'cutscenes/camel.glb',loader),
      loadGameModel(modelBase+'sabottenanbon/objects/cinder_thorn.glb',loader),
    ])
    return new SabottenanbonIntro(camel.scene,thorn.scene)
  }

  private constructor(camel: Object3D, thorn: Object3D) {
    const part = (name: string) => {
      const object = camel.getObjectByName(name)
      if (!object) throw new Error(`ラクダのパーツ「${name}」が見つからない`)
      return object
    }
    this.camel = part('Camel')
    this.body = part('CamelBody')
    this.neck = part('CamelNeck')
    this.head = part('CamelHead')
    this.tail = part('CamelTail')
    const legParts = [
      ['FrontL',0,1], ['FrontR',.5,1], ['HindL',.17,-1], ['HindR',.67,-1],
    ] as const
    this.legs = legParts.map(([name,phase,bend]) => ({
      upper:part(name+'Upper'), lower:part(name+'Lower'), foot:part(name+'Foot'),
      phase, bend,
    }))
    camel.traverse(node => {
      if (node instanceof Mesh) node.castShadow = true
    })
    this.thornMeshes = []
    thorn.traverse(node => {
      if (!(node instanceof Mesh)) return
      const mesh = new InstancedMesh(node.geometry,node.material,42)
      mesh.count = 0
      mesh.frustumCulled = false
      this.thornMeshes.push(mesh)
    })
    this.root.add(camel,this.camelShadow.mesh,this.bossShadow.mesh,...this.dust,...this.thornMeshes)
  }

  reset() {
    this.time = this.nextCue = this.nextVolley = 0
    this.needles.length = 0
    for (const mesh of this.thornMeshes) mesh.count = 0
  }

  advance(dt: number, arena: Arena, monster: MonsterModel, audio: IntroCues, overlay: HTMLElement) {
    const t = this.time = Math.min(duration,this.time+dt)
    this.poseCamel(t,arena)
    this.poseMonster(t,dt,arena,monster)
    this.releaseThorns(t,monster)
    this.moveThorns(t,arena)
    this.poseDust(t,arena)
    this.frameCamera(t)
    arena.updateCameraVisibility(dt,this.camera.position,this.aim)
    overlay.style.setProperty('--intro-title',String(smooth((t-(roar+.51))/.32)))
    overlay.style.setProperty('--intro-dark',String(Math.max(1-smooth(t/.48),smooth((t-(duration-.44))/.44))))
    while (this.nextCue<cues.length && cues[this.nextCue][0]<=t) {
      const [,cue,gain] = cues[this.nextCue++]
      audio.play(cue,undefined,gain)
    }
    return t>=duration
  }

  private poseCamel(t: number, arena: Arena) {
    const walk = Math.min(t,notice)
    const alert = smooth(progress(t,notice,notice+.45))
    const recoil = Math.sin(Math.PI*progress(t,hit,7.06))
    const slide = 1-(1-progress(t,hit,7.58))**3
    const fall = smooth(progress(t,hit+.11,7.46))
    const flail = smooth(progress(t,hit,hit+.12))*(1-fall)
    const lurch = smooth(progress(t,6.1,hit))
    const settle = 1-smooth(progress(t,notice-.24,notice+.12))
    const gait = walk/stride
    const x = hitX-(notice-walk)*speed+.19*lurch-.91*slide
    const z = camelZ+1.36*slide
    const floor = arena.height(x,z)
    this.camel.visible = this.camelShadow.mesh.visible = t<hero
    this.camel.position.set(x,floor+.31*recoil,z)
    this.camel.rotation.set(.14*recoil,-.09*alert+Math.PI/2-.79*slide,.06*flail)
    this.body.position.y = 1.35+.019*Math.cos(gait*Math.PI*4)*settle-.07*alert+.06*lurch-.34*fall
    this.body.rotation.set(.08*recoil-.21*fall,0,-1.17*fall-.24*flail)
    this.neck.rotation.set(-.067*Math.sin(gait*Math.PI*2)*settle-.21*alert-.12*flail+.43*fall,
      -.37*alert*(1-slide),-.26*fall)
    this.head.rotation.set(.042*Math.sin(gait*Math.PI*2)*settle+.11*alert-.29*lurch+.21*fall,-.23*alert,0)
    this.tail.rotation.set(.14*Math.cos(gait*Math.PI*2)*settle+.55*flail, .25*Math.sin(gait*Math.PI*2)*settle,0)
    for (const leg of this.legs) {
      const phase = (gait+leg.phase)%1
      const stance = .62
      const reach = speed*stride*stance
      const swing = progress(phase,stance,1)
      const step = phase<stance ? reach*(.5-phase/stance) : reach*(smooth(swing)-.5)
      const lift = Math.sin(swing*Math.PI)*.22*settle
      const targetZ = leg.upper.position.z+step*settle+.25*lurch*leg.bend+.19*flail*leg.bend
      const hoofX = x+Math.sin(this.camel.rotation.y)*targetZ+Math.cos(this.camel.rotation.y)*leg.upper.position.x
      const hoofZ = z+Math.cos(this.camel.rotation.y)*targetZ-Math.sin(this.camel.rotation.y)*leg.upper.position.x
      const targetY = arena.height(hoofX,hoofZ)-floor+.062+lift-this.body.position.y+.35*fall+.29*flail
      const down = leg.upper.position.y-targetY
      const forward = targetZ-leg.upper.position.z
      const thigh = .595, shin = .624
      const distance = clamp(Math.hypot(down,forward),.15,thigh+shin-.003)
      const knee = Math.PI-Math.acos(clamp((thigh**2+shin**2-distance**2)/(2*thigh*shin),-1,1))
      const hip = Math.atan2(-forward,down)-leg.bend*Math.acos(clamp((thigh**2+distance**2-shin**2)/(2*thigh*distance),-1,1))
      leg.upper.rotation.x = hip
      leg.lower.rotation.x = leg.bend*knee
      leg.foot.rotation.x = -hip-leg.lower.rotation.x-.23*lift/.22
    }
    this.camelShadow.follow(this.scratch.set(x,floor,z),.63-.28*recoil)
  }

  private poseMonster(t: number, dt: number, arena: Arena, monster: MonsterModel) {
    const rush = smooth(progress(t,reveal,windup))
    const strike = smooth(progress(t,windup+.66,hit))
    const step = smooth(progress(t,7.37,hero))
    const x = mix(2.35,bossX+.58,rush)-.58*strike+.41*step
    const z = mix(-10.52,bossZ-.34,rush)+.34*strike-.3*step
    const floor = arena.height(x,z)
    monster.root.visible = this.bossShadow.mesh.visible = t>=reveal
    monster.root.position.set(x,floor,z)
    monster.root.rotation.y = mix(-.95,.24,smooth(progress(t,7.2,hero+.1)))
    if (t<reveal) return
    if (t<windup) monster.animate('run',dt)
    else if (t<7.73) {
      const pose = t<hit ? progress(t,windup,hit)/2.8 : mix(1,1.66,progress(t,hit,7.73))/2.8
      monster.animate('swipe',dt,pose)
    } else if (t<volleyStart) monster.animate('idle',dt)
    else if (t<roar) monster.animate('attack_01',dt,progress(t,volleyStart,roar)*.925)
    else monster.animate('roar',dt,progress(t,roar,duration-.12))
    this.bossShadow.follow(this.scratch.set(x,floor,z),.74)
  }

  private releaseThorns(t: number, monster: MonsterModel) {
    while (this.nextVolley<volleys.length && volleys[this.nextVolley].time<=t) {
      const volley = volleys[this.nextVolley++]
      const origin = monster.root.getObjectByName(volley.node)!.getWorldPosition(new Vector3())
      for (let i=0; i<14; i++) {
        const angle = monster.root.rotation.y+volley.angle+(i%7-3)*.21+(i>=7?.11:0)
        const speed = 6.9+(i%5)*1.02
        this.needles.push({
          released:volley.time, origin,
          velocity:new Vector3(Math.sin(angle)*speed,(i<7?.95:3.3)+(i%3)*.39,Math.cos(angle)*speed),
          size:.61+(i%4)*.14,
        })
      }
    }
  }

  private moveThorns(t: number, arena: Arena) {
    let count = 0
    for (const needle of this.needles) {
      const air = t-needle.released
      if (air>1.52) continue
      const {origin,velocity} = needle
      this.pose.position.copy(origin).addScaledVector(velocity,air)
      this.pose.position.y -= 4.8*air**2
      const floor = arena.height(this.pose.position.x,this.pose.position.z)
      if (this.pose.position.y<floor+.07) continue
      this.axis.copy(velocity)
      this.axis.y -= 9.6*air
      this.pose.quaternion.setFromUnitVectors(up,this.axis.normalize())
      this.pose.scale.setScalar(needle.size*(1-smooth((air-1.3)/.22)))
      this.pose.updateMatrix()
      for (const mesh of this.thornMeshes) mesh.setMatrixAt(count,this.pose.matrix)
      count++
    }
    for (const mesh of this.thornMeshes) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  private poseDust(t: number, arena: Arena) {
    for (let i=0; i<this.dust.length; i++) {
      const cloud = this.dust[i]
      const air = t-(i<13?hit:7.23)
      cloud.visible = air>=0 && air<1.32
      if (!cloud.visible) continue
      const angle = i*2.39996
      const spread = (1-Math.exp(-air*3.2))*(.57+(i%6)*.27)
      const x = hitX+Math.cos(angle)*spread+(i<13?.2:-.69)
      const z = camelZ+Math.sin(angle)*spread+(i<13?0:1.27)
      cloud.position.set(x,arena.height(x,z)+.12+Math.sin(air/1.46*Math.PI)*(.2+(i%4)*.18),z)
      cloud.scale.setScalar(.28+air*(.78+(i%4)*.23))
      cloud.material.rotation = angle
      cloud.material.opacity = .73*smooth(air/.11)*(1-smooth((air-.17)/1.15))
    }
  }

  private frameCamera(t: number) {
    const camera = this.camera
    const shake = (at:number, strength:number) => this.reducedMotion || t<at ? 0 :
      Math.sin((t-at)*45)*strength*(1-progress(t,at,at+.38))
    if (t<2.12) {
      const {x,y,z} = this.camel.position
      camera.fov = 43
      camera.position.set(x+1.13,y+mix(.90,1.30,t/2.12),z+4.18)
      this.aim.set(x+.29,y+1.32,z)
    } else if (t<reveal) {
      const {x,y,z} = this.camel.position
      camera.fov = 34
      camera.position.set(x+2.77,y+1.78,z+2.68)
      this.aim.set(x+.42,y+1.7,z)
    } else if (t<hero) {
      const move = smooth(progress(t,reveal,hero))
      const shock = shake(hit,.14)+shake(7.29,.062)
      camera.fov = 42
      camera.position.set(mix(-1.36,-.5,move)+shock,1.49+shock,mix(-3.28,-4.20,move))
      this.aim.set(mix(.07,-.28,move),1.37,-9.04)
    } else {
      const move = smooth(progress(t,hero,12.57))
      const shock = shake(roar+.32,.065)
      camera.fov = 39
      camera.position.set(mix(2.92,2.62,move)+shock,1.17+shock,mix(-4.19,-4.72,move))
      this.aim.set(.02,1.53,-9.25)
    }
    camera.updateProjectionMatrix()
    camera.lookAt(this.aim)
  }
}
