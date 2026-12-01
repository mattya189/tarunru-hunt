import {
  BoxGeometry, BufferGeometry, DoubleSide, Group, LineBasicMaterial, LineSegments,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PointLight,
  RingGeometry, Vector3,
} from 'three'
import type { SoundCue } from '../battle-audio'
import { ContactShadow } from '../contact'
import { clamp, mix, smooth } from '../math'
import type { IntroCues, MonsterIntro } from '../monster-intro'
import type { MonsterModel } from '../monster-model'
import type { Arena } from '../world'
import { ganmelVoices } from './config'
import timeline from './intro-timeline.json'

const tau = Math.PI * 2
const progress = (t:number, a:number, b:number) => clamp((t-a)/(b-a),0,1)
const ease = (t:number, a:number, b:number) => smooth(progress(t,a,b))
const rollYaw = Math.atan2(5.05,1.75)
const origin = [0,-2] as const
const bursts = [
  { at:2.14, x:0, z:-2, radius:2.6, count:12, color:0xb682f4 },
  { at:5.34, x:4.15, z:-.3, radius:3.5, count:14, color:0xf5aa66 },
  { at:7.01, x:1.05, z:2.2, radius:5.9, count:25, color:0xffbb73 },
  { at:10.13, x:1.1, z:6.9, radius:4.3, count:12, color:0xf5aa66 },
]
const cues = timeline.cues as [number, SoundCue, number][]

function ring(radius:number, width:number, color:number) {
  return new Mesh(new RingGeometry(radius-width,radius,72).rotateX(-Math.PI/2),
    new MeshBasicMaterial({color,side:DoubleSide,transparent:true,opacity:0,depthWrite:false,toneMapped:false}))
}

function runeBand() {
  const points:Vector3[]=[]
  const link=(x:number,z:number,a:number,b:number)=>points.push(new Vector3(x,0,z),new Vector3(a,0,b))
  for(let i=0;i<24;i++) {
    const th=i*tau/24, s=Math.sin(th), c=Math.cos(th)
    const mark=(a:number,b:number,d:number,e:number)=>link(s*a+c*b,c*a-s*b,s*d+c*e,c*d-s*e)
    mark(2.43,-.095,2.7,.095)
    mark(2.43,.095,2.7,-.095)
    if(i%3===0) {
      mark(2.73,-.115,2.91,0)
      mark(2.73,.115,2.91,0)
    }
  }
  for(let i=0;i<12;i++) {
    const a=i*tau/12, b=(i+5)*tau/12
    link(Math.sin(a)*2.25,Math.cos(a)*2.25,Math.sin(b)*2.25,Math.cos(b)*2.25)
  }
  return new LineSegments(new BufferGeometry().setFromPoints(points),
    new LineBasicMaterial({color:0xdaacff,transparent:true,opacity:0,depthWrite:false,toneMapped:false}))
}

export class GanmelIntro implements MonsterIntro {
  readonly camera = new PerspectiveCamera(44,1,.05,125)
  readonly root = new Group()
  openingVoiceStarted = false
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  private readonly seal = new Group()
  private readonly runes = runeBand()
  private readonly rings = [ring(3.05,.061,0xe9b6ff),ring(2.37,.034,0xeabfff),ring(1.33,.045,0xa476ff)]
  private readonly glow = new PointLight(0xb875ff,0,9,2)
  private readonly shadow = new ContactShadow(1.64,.57)
  private readonly aim = new Vector3()
  private readonly ground = new Vector3()
  private readonly rubbleGeo = new BoxGeometry(1,1,1)
  private readonly rubbleMat = new MeshStandardMaterial({color:0x80715e,roughness:.92})
  private readonly bursts = bursts.map(({radius,count,color}) => ({
    wave:ring(1,.065,color), crest:ring(1,.025,color), radius,
    debris:Array.from({length:count},(_,i)=>{
      const mesh=new Mesh(this.rubbleGeo,this.rubbleMat)
      return {mesh,a:i*2.39996,speed:1.7+(i%7)*.38,lift:.95+(i%5)*.53,size:.055+(i%6)*.026}
    }),
  }))
  private readonly embers = Array.from({length:32},(_,i)=>{
    const mesh=new Mesh(this.rubbleGeo,new MeshBasicMaterial({color:i%3===0?0xffdbac:0xd4b1ff,toneMapped:false}))
    return {mesh,a:i*2.39996,r:1.1+(i%7)*.29,phase:(i*.382)%1}
  })
  private time = 0
  private nextCue = 0

  constructor() {
    this.seal.add(...this.rings,this.runes,this.glow)
    this.glow.position.y=.57
    this.runes.position.y=.008
    this.root.add(this.seal,this.shadow.mesh,...this.embers.map(p=>p.mesh))
    for(const burst of this.bursts) this.root.add(burst.wave,burst.crest,...burst.debris.map(p=>p.mesh))
  }

  reset() {
    this.time = this.nextCue = 0
    this.openingVoiceStarted = false
  }

  advance(dt:number, arena:Arena, monster:MonsterModel, audio:IntroCues, overlay:HTMLElement) {
    const t=this.time=Math.min(timeline.duration,this.time+dt)
    this.poseSummoning(t,arena)
    this.poseMonster(t,arena,monster)
    this.poseDebris(t,arena)
    this.frame(t)
    arena.updateCameraVisibility(dt,this.camera.position,this.aim)
    overlay.style.setProperty('--intro-title',String(ease(t,8.35,8.72)*(1-ease(t,10.3,10.73))))
    overlay.style.setProperty('--intro-dark',String(Math.max(1-ease(t,0,.38),ease(t,10.24,timeline.duration))))
    while(this.nextCue<cues.length && cues[this.nextCue][0]<=t) {
      const [,cue,gain]=cues[this.nextCue++]
      audio.play(cue,undefined,gain)
      if(cue===ganmelVoices.intro) this.openingVoiceStarted=audio.isPlaying(cue)
    }
    return t>=timeline.duration
  }

  private poseSummoning(t:number,arena:Arena) {
    const y=arena.height(...origin)
    const intensity=ease(t,.1,1.54)*(1-ease(t,2.22,3.35))
    this.seal.visible=intensity>.001
    this.seal.position.set(origin[0],y+.058,origin[1])
    this.seal.scale.setScalar(.32+.68*ease(t,.12,1.6))
    this.runes.rotation.y=t*.58
    this.runes.material.opacity=intensity*.94
    this.rings.forEach((r,i)=>r.material.opacity=intensity*(.79+.15*Math.cos(t*4+i*2)))
    this.glow.intensity=intensity*(16+24*Math.exp(-(((t-1.91)*6)**2)))
    for(const {mesh,a,r,phase} of this.embers) {
      const u=(t*.71+phase)%1, theta=a+t*(.68+phase)
      mesh.visible=intensity>.09 && (u<.86 || !this.reducedMotion)
      mesh.position.set(origin[0]+Math.cos(theta)*r*(1-.45*u),y+.12+u*(2.1+phase*1.4),origin[1]+Math.sin(theta)*r*(1-.45*u))
      mesh.rotation.set(a,t+phase,theta)
      mesh.scale.setScalar(.135*Math.sin(u*Math.PI)*intensity)
    }
  }

  private poseMonster(t:number,arena:Arena,monster:MonsterModel) {
    const shown=t>=1.88
    monster.root.visible=this.shadow.mesh.visible=shown
    if(!shown) return
    let x=0,z=-2,yaw=.31,pitch=0,bank=0,lift=0,pivot=1
    if(t<2.14) {
      const p=progress(t,1.88,2.14)
      lift=2.25*(1-p*p)
      pitch=mix(2.9,0,p)
      yaw=mix(-1.34,.31,p)
      bank=.52*(1-p)
    } else if(t<4.18) {
      const brace=ease(t,3.66,4.18)
      yaw=mix(.31,rollYaw,brace)
      pitch=-.26*Math.sin(progress(t,2.14,3.63)*Math.PI)+1.42*brace
      bank=.09*Math.sin((t-2.14)*8)*(1-brace)
      pivot=1-brace
    } else if(t<5.56) {
      const run=progress(t,4.18,5.47)
      x=5.05*run; z=-2+1.75*run
      yaw=rollYaw; pitch=1.42+run*2*tau; pivot=0
      lift=.14*Math.sin(Math.PI*run)
    } else if(t<6.15) {
      const p=ease(t,5.56,6.15)
      x=5.05; z=-.25
      yaw=mix(rollYaw,5.23,p); pitch=mix(1.42,-.72,p); pivot=p
    } else if(t<7.01) {
      const p=progress(t,6.15,7.01), path=smooth(p)
      x=mix(5.05,1.05,path); z=mix(-.25,2.2,path)
      yaw=5.23; pitch=mix(-.72,1.27,p)
      lift=3.4*Math.sin(Math.PI*p)
    } else if(t<9.56) {
      const recover=ease(t,7.01,8.23), brace=ease(t,8.88,9.56)
      x=1.05; z=2.2
      yaw=mix(5.23,tau,recover)
      pitch=1.27*(1-recover)+1.42*brace
      bank=.14*Math.sin((t-8.58)*22)*ease(t,8.58,9)*(1-brace)
      pivot=1-brace
    } else {
      const p=progress(t,9.56,10.38)
      x=1.05; z=mix(2.2,8.9,p)
      yaw=tau; pitch=1.42+p*1.55*tau; pivot=0
    }
    const y=arena.height(x,z)
    monster.root.position.set(x,y,z)
    monster.root.rotation.y=yaw
    monster.poseRigid(pitch,0,bank,lift,pivot)
    this.shadow.follow(this.ground.set(x,y,z),.70/(1+lift))
  }

  private poseDebris(t:number,arena:Arena) {
    for(let i=0;i<bursts.length;i++) {
      const {at,x,z}=bursts[i], {wave,crest,radius,debris}=this.bursts[i]
      const age=t-at, p=progress(age,0,.78)
      const floor=arena.height(x,z)
      wave.visible=crest.visible=age>=0 && p<1
      if(wave.visible) {
        wave.position.set(x,floor+.066,z)
        crest.position.set(x,floor+.074,z)
        wave.scale.setScalar(mix(.38,radius,p**.75))
        crest.scale.setScalar(mix(.14,radius*.84,p))
        wave.material.opacity=.83*(1-p)**1.65
        crest.material.opacity=.48*(1-p)**1.45
      }
      for(const {mesh,a,speed,lift,size} of debris) {
        mesh.visible=age>=0 && age<1.16
        if(!mesh.visible) continue
        const dx=x+Math.sin(a)*speed*age, dz=z+Math.cos(a)*speed*age
        mesh.position.set(dx,Math.max(arena.height(dx,dz)+size*.4,floor+.08+age*(lift-4.5*age)),dz)
        mesh.rotation.set(age*5+a,a,age*3)
        mesh.scale.setScalar(size*(1-ease(age,.55,1.16)))
      }
    }
  }

  private frame(t:number) {
    const shake=(at:number)=>t<at?0:Math.sin((t-at)*47)*Math.exp(-(t-at)*13)
    const jitter=this.reducedMotion?0:.22*(shake(2.14)+shake(5.34)+1.5*shake(7.01)+shake(10.13))
    if(t<1.90) {
      const p=ease(t,0,1.9)
      this.camera.position.set(mix(7.3,4.7,p),mix(5.6,3.15,p)+jitter,mix(7.8,4.7,p))
      this.aim.set(0,mix(.12,.67,p),-2)
    } else if(t<4.13) {
      const p=ease(t,1.90,4.13)
      this.camera.position.set(mix(4.7,3.8,p),mix(3.15,2.3,p)+jitter,mix(4.7,4.15,p))
      this.aim.set(mix(0,.56,p),mix(.67,1.65,p),-2)
    } else if(t<5.86) {
      const p=ease(t,4.13,5.86)
      this.camera.position.set(mix(1.0,5.5,p),3.65+jitter,mix(7.6,8.15,p))
      this.aim.set(mix(0,4.7,p),1.0,mix(-1.7,-.15,p))
    } else if(t<7.61) {
      const p=ease(t,5.86,7.02)
      this.camera.position.set(mix(-.8,-2.2,p),mix(4.25,3.6,p)+jitter,9.9)
      this.aim.set(mix(4.4,1.3,p),1.1+1.8*Math.sin(Math.PI*progress(t,6.15,7.01)),mix(-.1,2.25,p))
    } else {
      const p=ease(t,7.61,9.56)
      this.camera.position.set(mix(4.7,3.42,p),mix(2.25,1.43,p)+jitter,8.8)
      this.aim.set(0,1.36,2.2+3.4*ease(t,9.56,10.38))
    }
    this.camera.lookAt(this.aim)
  }
}
