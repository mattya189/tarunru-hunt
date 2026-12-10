import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3, type Group } from 'three'
import { flatDistance, smooth, wrap } from '../math'
import type { Arena } from '../world'
import { GroundWarning } from '../raven/visuals'

export const birdTrial={
  diveDamage:42,diveLock:.40,diveRecover:2.35,
  gateName:'双翼炎門',gateWind:1.70,gateLock:.60,gateActive:.31,gateRecovery:2.20,gateCooldown:20,
  gateRange:5,gateAngle:Math.PI*75/180,gateDamage:48,
  waveDamage:58,
} as const

type Keys = readonly [at:number,body:number,roll:number,head:number,fold:number,spread:number,tips:number,jaw:number,feet:number]
export type BirdTrialBeat = 'diveTell'|'diveRush'|'diveRest'|'gateTell'|'gateStrike'|'gateRest'|'waveTell'|'waveStrike'|'waveRest'
const keys:Record<BirdTrialBeat,readonly Keys[]> ={
  diveTell:[[0,0,0,0,0,0,0,0,0],[.18,-.11,-.11,.14,-.22,.07,.20,.02,.15],[.40,.15,-.18,-.11,.25,.23,-.24,.04,-.24],[.56,.26,-.19,-.19,.31,.27,-.32,.15,-.21],[.83,.19,-.16,-.15,.26,.28,-.30,.22,-.22],[1,.30,-.12,-.16,.31,.28,-.34,.06,-.30]],
  diveRush:[[0,.30,-.12,-.16,.31,.28,-.34,.06,-.30],[.22,.42,-.01,-.17,.34,.42,-.36,.24,-.37],[.65,.22,.10,-.08,.20,.29,.14,.15,-.18],[1,-.07,.20,-.07,-.13,-.11,.32,0,.27]],
  diveRest:[[0,-.07,.20,-.07,-.13,-.11,.32,0,.27],[.18,-.13,-.12,-.18,-.31,-.23,-.32,.24,.44],[.44,-.10,.05,-.28,-.45,-.36,-.36,.17,.21],[.73,-.07,.01,-.22,-.25,-.22,-.21,.07,.08],[1,0,0,0,0,0,0,0,0]],
  gateTell:[[0,0,0,0,0,0,0,0,0],[.19,-.10,.05,.09,-.15,.20,.20,.02,.24],[.36,-.28,.01,.17,-.46,.72,.48,.18,-.08],[.54,-.37,0,.22,-.53,.90,.55,.31,-.25],[.82,-.34,0,.16,-.61,.95,.42,.38,-.15],[1,-.27,0,.13,-.52,.94,.46,.40,-.14]],
  gateStrike:[[0,-.27,0,.13,-.52,.94,.46,.40,-.14],[.29,.18,0,-.13,.38,-.16,-.44,.52,.37],[.57,.32,-.10,-.21,.58,-.53,-.60,.14,.52],[1,.13,.10,-.25,.21,-.32,-.25,.04,.34]],
  gateRest:[[0,.13,.10,-.25,.21,-.32,-.25,.04,.34],[.16,-.08,-.12,-.29,-.23,-.39,-.32,.20,.46],[.37,-.18,.04,-.37,-.40,-.50,-.48,.21,.31],[.69,-.13,.02,-.26,-.25,-.28,-.27,.08,.11],[1,0,0,0,0,0,0,0,0]],
  waveTell:[[0,0,0,0,0,0,0,.03,0],[.22,-.12,0,.19,-.17,.15,-.12,.50,.13],[.49,-.27,.02,.32,-.36,.40,.24,.48,-.08],[.73,-.35,-.02,.31,-.43,.53,.36,.19,-.18],[.91,-.30,0,.30,-.47,.62,.44,.04,-.26],[1,-.25,0,.29,-.43,.63,.43,.02,-.25]],
  waveStrike:[[0,-.25,0,.29,-.43,.63,.43,.02,-.25],[.23,-.30,-.02,.18,-.53,.76,.46,.31,-.19],[.47,.30,.07,-.32,.64,-.32,-.58,.57,.48],[.70,.10,-.09,-.23,.20,-.21,-.39,.18,.22],[1,-.10,.03,-.12,-.16,-.15,-.18,.10,.12]],
  waveRest:[[0,-.10,.03,-.12,-.16,-.15,-.18,.10,.12],[.18,-.18,-.05,-.34,-.49,-.43,-.43,.19,.26],[.43,-.16,.03,-.26,-.35,-.35,-.31,.11,.14],[.72,-.07,-.02,-.20,-.22,-.23,-.16,.09,.07],[1,0,0,0,0,0,0,0,0]],
}

export class BirdTrialRig {
  private readonly joints
  private readonly turn=new Quaternion()
  private readonly euler=new Euler()
  private applied=false
  constructor(root:Object3D){
    this.joints=['Body','Head','WingL','WingR','PrimaryL','PrimaryR','Jaw','FootL','FootR'].map(name=>({
      node:root.getObjectByName(name),base:new Quaternion(),
    }))
  }
  restore(){
    if(!this.applied)return
    this.applied=false
    for(const {node,base} of this.joints)node?.quaternion.copy(base)
  }
  private bend(i:number,x:number,y:number,z:number){
    const {node}=this.joints[i]
    if(node)node.quaternion.multiply(this.turn.setFromEuler(this.euler.set(x,y,z,'YXZ')))
  }
  apply(beat:BirdTrialBeat,progress:number,time:number){
    if(this.applied)this.restore()
    const row=keys[beat]
    let i=1
    while(i<row.length-1&&progress>row[i][0])i++
    const a=row[i-1],b=row[i],f=smooth((progress-a[0])/(b[0]-a[0]))
    const v=(j:1|2|3|4|5|6|7|8)=>a[j]+(b[j]-a[j])*f
    const tremor=(beat.endsWith('Tell')?.045:.022)*Math.sin(time*29)*Math.sin(Math.PI*progress)
    for(const {node,base} of this.joints)if(node)base.copy(node.quaternion)
    this.bend(0,v(1),tremor*.42,v(2))
    this.bend(1,v(3),-tremor,-v(2)*.57)
    this.bend(2,v(4)+tremor,v(5)*.86,v(5))
    this.bend(3,v(4)-tremor,-v(5)*.86,-v(5))
    this.bend(4,v(6)*.68,v(6)*.26,v(6))
    this.bend(5,v(6)*.68,-v(6)*.26,-v(6))
    this.bend(6,-v(7),0,0)
    this.bend(7,v(8),0,-v(2)*.28);this.bend(8,v(8)*.91,0,-v(2)*.25)
    this.applied=true
  }
}

export function insideBirdGate(center:Vector3,yaw:number,p:Vector3){
  return flatDistance(center,p)<=birdTrial.gateRange&&Math.abs(wrap(Math.atan2(p.x-center.x,p.z-center.z)-yaw))<=birdTrial.gateAngle
}

/** Find a clear tangent to the back, or a walkable outward route, without crossing the boss. */
export function birdGateExit(arena:Arena,center:Vector3,yaw:number,player:Vector3,meters:number){
  const direct=Math.atan2(player.x-center.x,player.z-center.z)
  const initial=flatDistance(player,center)
  const sample=new Vector3(),step=new Vector3()
  const valid=(bearing:number,r:number,count:number)=>{
    for(let j=1;j<=count;j++){
      const t=j/count
      const d=initial+(r-initial)*t,theta=direct+wrap(bearing-direct)*t
      sample.set(center.x+Math.sin(theta)*d,0,center.z+Math.cos(theta)*d)
      if(d<1.66||arena.blocksGround(sample.x,sample.z,.48))return false
    }
    return true
  }
  // Angular routes have a stricter distance estimate than their straight chord.
  for(const turn of [-1,1]){
    const a=yaw+turn*(birdTrial.gateAngle+.24),r=Math.max(2,Math.min(4.4,initial))
    if(Math.abs(wrap(a-direct))*Math.max(r,initial)+Math.abs(r-initial)>meters||!valid(a,r,14))continue
    return step.set(center.x+Math.sin(a)*r,0,center.z+Math.cos(a)*r)
  }
  const far=birdTrial.gateRange+.52
  if(far-initial<=meters&&valid(direct,far,14))return step.set(center.x+Math.sin(direct)*far,0,center.z+Math.cos(direct)*far)
}

export class BirdTrialTells {
  private readonly rails:GroundWarning[]
  private readonly rim:GroundWarning
  private readonly ribbons:Mesh<BufferGeometry,MeshBasicMaterial>[]
  private readonly pivot=new Vector3()
  private readonly ground=new Vector3()
  constructor(private arena:Arena,root:Group){
    this.rails=Array.from({length:6},()=>new GroundWarning(arena.height))
    this.rim=new GroundWarning(arena.height)
    const tint=new Color(),index:number[]=[]
    for(let i=0;i<18;i++)index.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2)
    this.ribbons=Array.from({length:2},()=>{
      const geo=new BufferGeometry(),colors=new Float32Array(38*3)
      for(let i=0;i<=18;i++){
        tint.setHex(i<6?0xfff18c:i<13?0xffa125:0xff4c1c)
        tint.toArray(colors,6*i);tint.toArray(colors,6*i+3)
      }
      geo.setAttribute('position',new BufferAttribute(new Float32Array(38*3),3).setUsage(DynamicDrawUsage))
      geo.setAttribute('color',new BufferAttribute(colors,3));geo.setIndex(index)
      const mesh=new Mesh(geo,new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.52,
        side:DoubleSide,depthWrite:false,blending:AdditiveBlending,toneMapped:false}))
      mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=4;root.add(mesh)
      return mesh
    })
    for(const x of [...this.rails,this.rim]){x.mesh.renderOrder=3;root.add(x.mesh)}
  }
  clear(){for(const x of this.rails)x.hide();this.rim.hide();for(const m of this.ribbons)m.visible=false}
  lane(center:Vector3,yaw:number,length:number,width:number,pulse:number){
    const a=Math.cos(yaw)*(width-.13)/2,b=-Math.sin(yaw)*(width-.13)/2
    for(let i=0;i<2;i++){
      const s=i*2-1;this.pivot.set(center.x+s*a,center.y,center.z+s*b)
      this.rails[i].lane(this.pivot,yaw,length,.115,pulse,0xffcf7b)
    }
    for(let i=2;i<6;i++){
      const d=length*(.22+(i-2)*.22)
      this.pivot.set(center.x+Math.sin(yaw)*d,center.y,center.z+Math.cos(yaw)*d)
      this.rails[i].lane(this.pivot,yaw-.95,.36,width*.58,pulse*.46,0xff8f49)
    }
  }
  gate(center:Vector3,yaw:number,pulse:number){
    const {gateAngle,gateRange}=birdTrial
    this.rim.sector(center,yaw,gateRange,gateAngle,pulse,gateRange-.16,0xffd1a0)
    for(let i=0;i<6;i++){
      const a=yaw+(i<3?-1:1)*(gateAngle-.09-(i%3)*.28)
      this.ground.set(center.x+Math.sin(a)*3.15,0,center.z+Math.cos(a)*3.15)
      this.rails[i].lane(this.ground,a+.33,1.48,.16,pulse,0xffb58a)
    }
  }
  ribbon(side:number,from:Vector3,to:Vector3,progress:number,time:number){
    const mesh=this.ribbons[side===1?1:0],positions=mesh.geometry.attributes.position
    const dx=to.x-from.x,dz=to.z-from.z,d=Math.max(.01,Math.hypot(dx,dz))
    const stretch=Math.sin(progress*Math.PI)
    for(let i=0;i<=18;i++){
      const t=i/18,bend=Math.sin(Math.PI*t)*(.25+.38*stretch)*side
      const x=from.x+dx*t+dz/d*bend,z=from.z+dz*t-dx/d*bend
      const y=from.y+(to.y-from.y)*t+(.22+.34*stretch)*Math.sin(Math.PI*t)
      const ripple=.065*Math.sin(time*15-i*.72)*Math.sin(t*Math.PI)
      const width=(.08+.30*stretch)*Math.sin(Math.PI*t)**.58
      positions.setXYZ(i*2,x+dz/d*width,y+ripple,z-dx/d*width)
      positions.setXYZ(i*2+1,x-dz/d*width,y-width*.84+ripple,z+dx/d*width)
    }
    positions.needsUpdate=true;mesh.material.opacity=.18+.53*stretch;mesh.visible=true
  }

  wave(center:Vector3,radius:number,pulse:number){
    this.rim.sector(center,0,radius+.09,Math.PI,pulse,Math.max(0,radius-.06),0xffefd0)
  }
}
