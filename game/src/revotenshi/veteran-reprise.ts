import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Euler, Group, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three'
import { clamp, flatDistance, mix, smooth, yawTo } from '../math'
import { GroundWarning } from '../raven/visuals'
import type { Arena } from '../world'

export type RepriseMove='tornado'|'sweepBeam'
export const reprise={
  tornado:{name:'風の折り返し',hint:'一発目が通った側へ戻れ',wind:1.30,lock:.34,rest:1.8},
  sweepBeam:{name:'天裂・残光返し',hint:'薙いだ先のひびから離れろ',wind:1.31,lock:.32,rest:2.0},
} as const
export const gust={speed:9.4,width:1.35,start:1.08,limit:11.7,lead:.09,second:.37,safeGap:.52} as const
export const glare={near:1.12,range:12,width:.92,sweep:.87,active:.51,firstDelay:.46,delay:.90,residual:.14,residualWidth:.90} as const

export type ReprisePlan={move:RepriseMove;origin:Vector3;yaw:number;side:number;lengths:[number,number];gap:number;arc:number;second:boolean;initialEcho:boolean;span:number;finish:number}

export function gustLine(plan:ReprisePlan,leg:number,s:number,out:Vector3){
  const x=Math.sin(plan.yaw),z=Math.cos(plan.yaw)
  const xOffset=plan.side*(leg===0 ? 1.4-2.06*smooth((s-1.5)/4.3) : -1.4+4.55*smooth((s-1.2)/6.1))
  return out.set(plan.origin.x+x*s+z*xOffset,plan.origin.y,plan.origin.z+z*s-x*xOffset)
}
export const gustAge=(p:ReprisePlan,leg:number,t:number)=>t-gust.lead-(leg===0?0:p.gap)

export function gustPoseProgress(p:ReprisePlan,t:number) {
  // Place both strongest wing poses just after their gust leaves, even after retiming.
  const first=gust.lead+.045, second=gust.lead+p.gap+.045
  if(t<first)return .08*smooth(t/first)
  if(t<second)return mix(.08,.41,smooth((t-first)/(second-first)))
  return mix(.41,1,smooth((t-second)/Math.max(.15,p.finish-second)))
}
export const sweepYaw=(p:ReprisePlan,t:number)=>p.yaw+p.arc*smooth(t/glare.active)

export function inLight(p:ReprisePlan,at:Vector3,yaw:number,width:number,margin=0) {
  const x=at.x-p.origin.x,z=at.z-p.origin.z,a=Math.sin(yaw),b=Math.cos(yaw),d=x*a+z*b
  return d>=glare.near-margin && d<=p.span+margin && Math.abs(x*b-z*a)<=width+margin
}

function pointLineSq(p:Vector3,a:Vector3,b:Vector3) {
  const x=b.x-a.x,z=b.z-a.z,f=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/Math.max(.00001,x*x+z*z),0,1)
  return (p.x-a.x-x*f)**2+(p.z-a.z-z*f)**2
}

export function gustHit(p:ReprisePlan,leg:number,oldTime:number,t:number,at:Vector3,a:Vector3,b:Vector3,margin=0){
  const age=gustAge(p,leg,t),last=p.lengths[leg]
  if(age<0 || last<gust.start || age>(last-gust.start)/gust.speed+1e-5)return false
  gustLine(p,leg,Math.max(gust.start,gust.start+gustAge(p,leg,oldTime)*gust.speed),a)
  gustLine(p,leg,Math.min(last,gust.start+age*gust.speed),b)
  return pointLineSq(at,a,b)<=(gust.width+margin)**2
}

export const firstEchoTime=glare.active+glare.firstDelay
export const echoTime=glare.active+glare.delay
function intervalUnsafe(p:ReprisePlan,at:Vector3,t0:number,t1:number,a:Vector3,b:Vector3) {
  if(p.move==='tornado'){
    for(let i=0;i<2;i++){
      if(i===1&&!p.second)break
      const first=gust.lead+(i?p.gap:0),last=first+(p.lengths[i]-gust.start)/gust.speed
      if(t1<first||t0>last)continue
      const lo=Math.max(first,t0),hi=Math.min(t1,last)
      for(let atTime=lo;atTime<=hi;atTime+=.155) {
        if(gustHit(p,i,atTime,Math.min(atTime+.155,hi),at,a,b,.27))return true
      }
    }
    return false
  }
  if(t1>=0&&t0<=glare.active){
    const a=Math.max(0,t0),b=Math.min(t1,glare.active)
    for(let i=0;i<=8;i++){
      if(inLight(p,at,sweepYaw(p,mix(a,b,i/8)),glare.width,.32))return true
    }
  }
  if(p.initialEcho&&t1>=firstEchoTime&&t0<=firstEchoTime+glare.residual&&inLight(p,at,p.yaw,glare.residualWidth,.27))return true
  return p.second&&t1>=echoTime&&t0<=echoTime+glare.residual&&inLight(p,at,p.yaw+p.arc,glare.residualWidth,.27)
}

// Small time-expanded walk search. Test holding first; if unsafe, verify a legal
// sequence of straight movement steps while hazards move. No dodge/guard assumed.
function hasEscape(p:ReprisePlan,player:Vector3,arena:Arena,body:number) {
  const dt=.115, cell=.45, half=14, width=2*half+1, length=width*width, root=half*width+half
  const prep=reprise[p.move].wind-reprise[p.move].lock
  const a=new Vector3(),b=new Vector3(),v=new Vector3()
  if(!intervalUnsafe(p,player,0,p.finish,a,b))return true
  const blocked=new Int8Array(length), checked=new Int8Array(length)
  let from=new Int32Array(length), next=new Int32Array(length), count=1
  from[0]=root
  const pass=(index:number)=>{
    if(blocked[index])return blocked[index]===1
    const x=player.x+(index%width-half)*cell,z=player.z+(Math.floor(index/width)-half)*cell
    const yes=!arena.blocksGround(x,z,.46)&&Math.hypot(x-p.origin.x,z-p.origin.z)>body+.40
    blocked[index]=yes?1:2
    return yes
  }
  for(let t=-prep;t<p.finish;t+=dt){
    checked.fill(0)
    let found=0
    for(let i=0;i<count;i++){
      const idx=from[i]
      const x=idx%width,z=Math.floor(idx/width)
      for(const n of [idx,x?idx-1:-1,x<width-1?idx+1:-1,z?idx-width:-1,z<width-1?idx+width:-1]){
        if(n<0 || checked[n] || n!==root&&!pass(n) || t<-.72&&n!==idx)continue
        v.set(player.x+(n%width-half)*cell,0,player.z+(Math.floor(n/width)-half)*cell)
        // Endpoint plus hazard radius margin covers the small movement within this tick.
        if(intervalUnsafe(p,v,t,t+dt,a,b)){checked[n]=-1;continue}
        // If the candidate can stop here for all remaining hazards, the route is complete.
        if(!intervalUnsafe(p,v,t+dt,p.finish,a,b))return true
        checked[n]=1
        next[found++]=n
      }
    }
    if(!found)return false
    count=found
    const hold=from;from=next;next=hold
  }
  return count>0
}

export function planReprise(move:RepriseMove,origin:Vector3,player:Vector3,side:number,arena:Arena,body:number) {
  const p:ReprisePlan={move,origin:origin.clone(),yaw:yawTo(origin,player),side,lengths:[0,0],gap:gust.second,
    arc:move==='sweepBeam'?side*glare.sweep:0,second:true,initialEcho:move==='sweepBeam',span:glare.range,finish:0}
  if(move==='tornado'){
    const point=new Vector3()
    for(let i=0;i<2;i++){
      for(let s=gust.start;s<=gust.limit;s+=.17){
        gustLine(p,i,s,point)
        if(arena.blocksGround(point.x,point.z,.80))break
        p.lengths[i]=s
      }
    }
    if(p.lengths[0]<4.4)return undefined
    p.second=p.lengths[1]>=5.15
    const end=(i:number)=>(p.lengths[i]-gust.start)/gust.speed
    const duration=()=>gust.lead+Math.max(end(0),p.second?end(1)+p.gap:0)+.07
    p.finish=duration()
    if(hasEscape(p,player,arena,body))return p
    if(p.second){
      p.gap=gust.safeGap;p.finish=duration()
      if(hasEscape(p,player,arena,body))return p
    }
    p.second=false;p.finish=duration()
  } else {
    p.finish=echoTime+glare.residual
    if(hasEscape(p,player,arena,body))return p
    p.initialEcho=false
    if(hasEscape(p,player,arena,body))return p
    p.second=false;p.arc=0;p.finish=glare.active
  }
  return hasEscape(p,player,arena,body)?p:undefined
}

class WindRibbon {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>
  private readonly positions=new BufferAttribute(new Float32Array(24*18),3).setUsage(DynamicDrawUsage)
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  constructor(color:number,private height:(x:number,z:number)=>number){
    const g=new BufferGeometry();g.setAttribute('position',this.positions)
    this.mesh=new Mesh(g,new MeshBasicMaterial({color,transparent:true,opacity:.35,depthWrite:false,side:DoubleSide,toneMapped:false}))
    this.mesh.renderOrder=2;this.mesh.frustumCulled=false;this.mesh.visible=false
  }
  show(plan:ReprisePlan,i:number,trim:number,opacity:number){
    let idx=0
    const at=(v:Vector3,sign:number,yaw:number)=>{
      const x=v.x+sign*Math.cos(yaw)*gust.width,z=v.z-sign*Math.sin(yaw)*gust.width
      this.positions.setXYZ(idx++,x,this.height(x,z)+.074+.012*i,z)
    }
    for(let j=0;j<24;j++){
      const a=gustLine(plan,i,mix(trim,plan.lengths[i],j/24),this.a)
      const b=gustLine(plan,i,mix(trim,plan.lengths[i],(j+1)/24),this.b)
      const yaw=yawTo(a,b)
      at(a,-1,yaw);at(a,1,yaw);at(b,1,yaw);at(a,-1,yaw);at(b,1,yaw);at(b,-1,yaw)
    }
    this.positions.needsUpdate=true;this.mesh.material.opacity=opacity;this.mesh.visible=true
  }
}

export class RepriseTells {
  readonly root=new Group()
  private readonly gusts:WindRibbon[]
  private readonly marks:GroundWarning[]
  private readonly point=new Vector3()
  constructor(height:(x:number,z:number)=>number){
    this.gusts=[new WindRibbon(0xffb875,height),new WindRibbon(0xc481ec,height)]
    this.marks=Array.from({length:7},()=>new GroundWarning(height))
    this.root.add(...this.gusts.map(x=>x.mesh),...this.marks.map(x=>x.mesh))
  }
  hide(){for(const g of this.gusts)g.mesh.visible=false;for(const x of this.marks)x.hide()}
  wind(p:ReprisePlan,t:number) {
    for(let i=0;i<2;i++){
      const age=gustAge(p,i,t),s=gust.start+Math.max(0,age)*gust.speed
      const active=(i===0||p.second)&&s<p.lengths[i]
      this.gusts[i].mesh.visible=active
      if(!active){this.marks[i*2].hide();this.marks[i*2+1].hide();continue}
      this.gusts[i].show(p,i,s,i===0?.39:.32)
      gustLine(p,i,s,this.point)
      this.marks[i*2].sector(this.point,p.yaw,gust.width,Math.PI,.74,gust.width-.12,i===0?0xffd4a2:0xeec1ff)
      if(i===1)this.marks[3].sector(this.point,p.yaw,gust.width-.27,Math.PI,.70,gust.width-.36,0xeec1ff)
    }
  }
  light(p:ReprisePlan,t:number) {
    const line=(i:number,yaw:number,w:number,color:number,h:number)=>{
      this.point.set(p.origin.x+Math.sin(yaw)*glare.near,p.origin.y,p.origin.z+Math.cos(yaw)*glare.near)
      this.marks[i].lane(this.point,yaw,p.span-glare.near,w*2,h,color)
    }
    if(t<glare.active) {
      if(p.arc)this.marks[0].sector(p.origin,p.yaw+p.arc*.5,p.span,Math.abs(p.arc)*.5,.62,glare.near,0xdd73ad)
      line(1,t<0?p.yaw:sweepYaw(p,t),glare.width,0xffc9f2,.78)
    } else {this.marks[0].hide();this.marks[1].hide()}
    if(p.initialEcho&&t<=firstEchoTime+glare.residual){
      const anticipation=clamp((t-glare.active)/glare.firstDelay,0,1)
      line(5,p.yaw,glare.residualWidth,0xf3aa6c,.23+anticipation*.69)
      line(6,p.yaw,.08+.08*anticipation,t<firstEchoTime?0xffc27f:0xfff2dd,t<firstEchoTime?.44+anticipation*.52:1)
    }else {this.marks[5].hide();this.marks[6].hide()}
    if(p.second){
      const anticipation=clamp((t-glare.active)/glare.delay,0,1)
      line(2,p.yaw+p.arc,glare.residualWidth,0xd898f9,anticipation*.60)
      line(3,p.yaw+p.arc,.09+.14*anticipation,t<echoTime?0xffc68d:0xfff2dd,t<echoTime?.40+.58*anticipation:1)
      if(anticipation>.50 && t<echoTime){
        const yaw=p.yaw+p.arc,d=mix(p.span-1.45,glare.near,smooth((anticipation-.5)*2))
        this.point.set(p.origin.x+Math.sin(yaw)*d,p.origin.y,p.origin.z+Math.cos(yaw)*d)
        this.marks[4].lane(this.point,yaw,1.36,.55,.95,0xffefc0)
      } else this.marks[4].hide()
    }
  }
}

// Time, spine pitch, lead wing, other wing, jaw, counterweight (tail), roll.
type K=readonly [number,number,number,number,number,number,number]
const still:K=[0,0,0,0,0,0,0]
const returnTo:K=[1,0,0,0,0,0,0]
const track:Record<RepriseMove,Record<'wind'|'release'|'rest',readonly K[]>>={
  tornado:{
    wind:[still,[.20,.16,.28,.02,.08,.20,.07],[.39,-.10,.53,.10,.15,.36,.135],[.72,-.24,.81,.28,.19,.44,.18],[1,-.29,.91,.14,.24,.48,.22]],
    release:[[0,-.29,.91,.14,.24,.48,.22],[.08,.38,-.52,.44,.16,-.32,-.29],[.22,.17,-.20,.70,.10,-.47,-.18],[.32,-.11,.12,.86,.11,-.40,-.19],[.41,.30,.26,-.62,.20,.35,.31],[.54,.17,.29,-.22,.15,.58,.22],[.75,.15,.46,.25,.04,.22,.12],[1,.18,.26,.26,.02,.18,.03]],
    rest:[[0,.18,.26,.26,.02,.18,.03],[.18,.31,.40,.25,.06,-.13,-.09],[.46,.14,.26,.19,.14,.12,.05],[.70,.10,.16,.13,.05,-.08,.01],returnTo],
  },
  sweepBeam:{
    wind:[still,[.17,-.06,.15,.10,.12,.18,.07],[.40,-.20,.37,.20,.21,.29,.19],[.67,-.32,.62,.32,.29,.38,.22],[.84,-.38,.73,.32,.40,.45,.25],[1,-.30,.74,.53,.49,.52,.24]],
    release:[[0,-.30,.74,.53,.49,.52,.24],[.045,.30,-.17,.42,.64,-.39,-.24],[.14,.18,.28,.53,.55,-.30,-.18],[.28,.15,.26,.17,.11,.37,-.03],[.52,.27,.59,.37,.13,.23,.13],[.83,.10,.48,.35,.24,.24,.11],[.92,.34,.22,.21,.58,-.20,-.08],[1,.20,.19,.14,.16,.22,.06]],
    rest:[[0,.20,.19,.14,.16,.22,.06],[.14,.35,.47,.42,.07,-.15,-.10],[.43,.18,.29,.20,.14,.13,.07],[.70,.09,.18,.10,.07,.11,0],returnTo],
  },
}

export class RepriseRig {
  private readonly joints
  readonly wakes
  private readonly q=new Quaternion()
  private readonly angles=new Euler()
  private applied=false
  constructor(root:Object3D){
    this.joints=['world','Wing_L_Pivot','Wing_R_Pivot','Jaw_Pivot','Tail_Pivot_0','Tail_Pivot_1','Tail_Pivot_2','Tail_Pivot_3','Tail_Pivot_4','Tail_Pivot_5','Tail_Pivot_6']
      .map(name=>({obj:root.getObjectByName(name),before:new Quaternion()}))
    this.wakes=[-1,1].map(side=>{
      const emitter=new Object3D()
      emitter.name=side===1?'Veteran_OuterFeather_R':'Veteran_OuterFeather_L'
      emitter.position.set(side*1.16,.52,.09)
      this.joints[side<0?1:2].obj?.add(emitter)
      return emitter
    })
  }
  restore(){
    if(this.applied)for(const j of this.joints)j.obj?.quaternion.copy(j.before)
    this.applied=false
  }
  apply(move:RepriseMove,state:'wind'|'release'|'rest',t:number,side:number){
    const row=track[move][state]
    let i=1;while(i<row.length-1&&t>row[i][0])i++
    const a=row[i-1],b=row[i],f=smooth((t-a[0])/(b[0]-a[0]))
    const k=(j:1|2|3|4|5|6)=>mix(a[j],b[j],f)
    for(const j of this.joints)if(j.obj)j.before.copy(j.obj.quaternion)
    this.applied=true
    const bend=(n:number,x:number,y:number,z:number)=>this.joints[n].obj?.quaternion.multiply(this.q.setFromEuler(this.angles.set(x,y,z,'YXZ')))
    const lead=k(2),other=k(3),shake=Math.sin(t*34)*Math.sin(t*Math.PI)*.029
    const l=side<0?lead:other,r=side>0?lead:other
    bend(0,k(1),k(6)*.24,k(6)*side)
    bend(1,l*.34,-l*.23,-l+shake);bend(2,r*.34,r*.23,r-shake)
    bend(3,k(4),side*k(6)*.33,shake*.3)
    for(let j=4;j<this.joints.length;j++){
      const n=j-4,lag=Math.sin(t*11-n*.55)*Math.sin(t*Math.PI)*.10
      bend(j,k(5)*(.35+.05*n),side*(k(5)*(.47+.06*n)+lag),side*k(6)*.43)
    }
  }
}
