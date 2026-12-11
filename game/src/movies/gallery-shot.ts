import {
  Box3, DodecahedronGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  PerspectiveCamera, PointLight, RingGeometry, Vector3,
} from 'three'
import { ContactShadow } from '../contact'
import type { MonsterModel } from '../monster-model'
import type { IntroCues, MonsterIntro } from '../monster-intro'
import type { Arena } from '../world'
import type { MonsterGalleryEntry } from './monster-gallery'

type Profile=NonNullable<MonsterGalleryEntry['profile']>
const duration=8.6, impact=4.7
const range=(t:number,a:number,b:number)=>Math.min(1,Math.max(0,(t-a)/(b-a)))
const ease=(t:number,a:number,b:number)=>{const p=range(t,a,b);return p*p*(3-2*p)}

export class GalleryShot implements MonsterIntro {
  readonly root=new Group()
  readonly camera=new PerspectiveCamera(41,1,.06,160)
  private readonly look=new Vector3()
  private readonly center=new Vector3()
  private readonly rim:PointLight
  private readonly wave:Mesh<RingGeometry,MeshBasicMaterial>
  private readonly sparks:Mesh<DodecahedronGeometry,MeshBasicMaterial>[]
  private readonly shadow:ContactShadow
  private readonly size:number
  private readonly height:number
  private time=0
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private readonly profile:Profile, monster:MonsterModel) {
    const bounds=new Box3().setFromObject(monster.root,true)
    const size=bounds.getSize(new Vector3())
    this.height=Math.max(1,size.y)
    this.size=Math.max(size.x,size.y,size.z,2)
    this.rim=new PointLight(profile.accent,0,this.size*4,2)
    this.wave=new Mesh(new RingGeometry(.93,1,64).rotateX(-Math.PI/2),
      new MeshBasicMaterial({color:profile.accent,side:DoubleSide,transparent:true,depthWrite:false,toneMapped:false}))
    const sparkGeo=new DodecahedronGeometry(1,0)
    const sparkMat=new MeshBasicMaterial({color:profile.accent,toneMapped:false})
    this.sparks=Array.from({length:this.reduced?10:32},()=>new Mesh(sparkGeo,sparkMat))
    this.shadow=new ContactShadow(Math.max(1,Math.min(3.5,this.size*.34)),.45)
    this.root.add(this.rim,this.wave,this.shadow.mesh,...this.sparks)
  }

  reset(){ this.time=0 }

  advance(dt:number,arena:Arena,monster:MonsterModel,audio:IntroCues,overlay:HTMLElement) {
    const previous=this.time
    const t=this.time=Math.min(duration,this.time+dt)
    const {staging,motion,lift=0,direction=1,tempo=1}=this.profile
    const reveal=ease(t,.65,3.65), peak=ease(t,3.81,impact)*(1-ease(t,impact+.2,6.25))
    const airborne=staging==='descent', rising=staging==='emerge', coiling=staging==='uncoil'
    const x=(1-reveal)*(airborne?2.6:coiling?2.05:rising?.25:1.25)*direction
    const z=(1-reveal)*(airborne?-4.5:coiling?-1.9:rising?-.35:-3.3)
    const y=arena.height(x,z)
    const rise=rising?-.37*this.height*(1-reveal):0
    const entryLift=airborne?(1-reveal)*Math.min(4.7,this.size*.66):0
    monster.root.position.set(x,y+rise,z)
    monster.root.rotation.y=direction*((1-reveal)*(coiling?1.05:.57)+.26-.35*ease(t,5.7,7.8))
    monster.setFlightOffset(lift+entryLift)
    const acting=t>=3.75&&t<6.5
    if(monster.data.id==='kabamagia') {
      monster.poseKabamagia({gait:t*6,stride:.45*(1-reveal),crouch:.12*(1-reveal),head:-.25*peak,jaw:.87*peak,paw:peak*.35})
    } else if(monster.data.id==='manbunwaldo') {
      monster.poseWyvern({time:t,flap:.52*(1-reveal),spread:.15+.8*peak,jaw:.85*peak,tailLift:peak*.5,pitch:-.18*peak})
    } else {
      const approach=monster.data.motions.walk?'walk':'idle'
      monster.animate(acting?motion:t<3.15?approach:'idle',dt,acting?range(t,3.75,3.75+2.5*tempo):undefined)
    }

    if(previous<impact && t>=impact)audio.play(this.profile.cue)
    if(this.profile.voice && previous<3.65 && t>=3.65)audio.play(this.profile.voice)
    this.shadow.follow(this.center.set(x,y,z),.51-.26*(1-reveal))
    this.rim.position.set(x+direction*this.size*.32,y+this.height*.67+lift,z+this.size*.45)
    this.rim.intensity=this.size*(3.8+11*peak)

    const wave=range(t,impact,impact+1.4)
    this.wave.visible=wave>0&&wave<1
    this.wave.position.set(x,y+.09,z)
    this.wave.scale.setScalar(.25+wave*this.size*.99)
    this.wave.material.opacity=.7*(1-wave)**2
    this.sparks.forEach((spark,i)=>{
      const k=(i*.382)%1, a=i*2.39996+direction*t*(coiling?1.25:.32)
      const blast=range(t,impact,impact+1.9)
      const drift=(t*.38+k)%1
      const p=t>=impact?blast:drift
      spark.visible=t<impact?i%3===0:blast<1
      const r=(.13+k*.24+p*(t<impact?.26:.85))*this.size
      spark.position.set(x+Math.cos(a)*r,y+(Math.sin(p*Math.PI)*(.2+k*.48)+(airborne?.18:.02))*this.size,z+Math.sin(a)*r)
      spark.scale.setScalar((.012+.021*k)*this.size*Math.sin(Math.PI*p))
      spark.rotation.set(a,t+k,t*.8)
    })

    const flightHead=lift+entryLift
    const focal=this.height*(airborne?.47:.55)+flightHead
    this.center.set(x,y+rise+focal,z)
    this.look.copy(this.center)
    const wide=Math.max(.89,.93/this.camera.aspect)
    const angle=direction*(this.reduced?.44: t<2.6?.98-.56*ease(t,0,2.6):-.29+.57*ease(t,2.6,8.3))
    const dist=Math.max(4.6,this.size*1.68)*wide*(t<2.6?1.16-.23*reveal:1.03+.21*ease(t,4.25,5.6))
    this.camera.position.set(x+Math.sin(angle)*dist,y+rise+focal+this.size*(t<2.6?-.06:.065),z+Math.cos(angle)*dist)
    this.camera.lookAt(this.look)
    arena.updateCameraVisibility(dt,this.camera.position,this.look)
    overlay.style.setProperty('--intro-dark',String(Math.max(1-ease(t,0,.63),ease(t,7.9,duration))))
    return t>=duration
  }
}
