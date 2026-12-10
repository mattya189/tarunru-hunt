import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Euler, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { GroundWarning } from '../raven/visuals'
import { clamp, flatDistance, mix, smooth, wrap, yawTo } from '../math'
import type { Arena } from '../world'

export const pressure = {
  beam: {wind:1.11, lock:.25, active:.44, recovery:1.70, range:12, near:1.12, width:.96, sweep:48*Math.PI/180},
  tornado: {wind:1.45, lock:.51, active:.48, recovery:1.32, speed:5.60, width:1.45, range:10.25, release:.22, reverse:2},
  spin: {wind:.94, lock:.12, active:.78, recovery:1.80, step:1.80, width:2.85},
} as const
export type PressureMove=keyof typeof pressure
export type PressurePlan={kind:PressureMove;origin:Vector3;end:Vector3;yaw:number;side:number;sweep:number;range:number}

export function gustAt(plan:PressurePlan,s:number,p:Vector3) {
  const x=Math.sin(plan.yaw),z=Math.cos(plan.yaw)
  const curve=plan.side*(.55+2.55*smooth((s-1.8)/5))
  return p.set(plan.origin.x+x*s+z*curve,plan.origin.y,plan.origin.z+z*s-x*curve)
}
export function spinAt(plan:PressurePlan,t:number,p:Vector3){
  return p.lerpVectors(plan.origin,plan.end,smooth((t-.040)/.45))
}
export function beamYaw(plan:PressurePlan,t:number) {
  return plan.yaw+plan.sweep*smooth(t/pressure.beam.active)
}
export function beamContact(plan:PressurePlan,at:Vector3,yaw:number,width:number=pressure.beam.width) {
  const x=at.x-plan.origin.x,z=at.z-plan.origin.z,a=Math.sin(yaw),b=Math.cos(yaw),d=x*a+z*b
  return d>=pressure.beam.near && d<=pressure.beam.range && Math.abs(x*b-z*a)<=width
}
export function groundSegmentSq(p:Vector3,a:Vector3,b:Vector3) {
  const x=b.x-a.x,z=b.z-a.z
  const t=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/Math.max(.00001,x*x+z*z),0,1)
  return (p.x-a.x-x*t)**2+(p.z-a.z-z*t)**2
}

export function pressurePlan(kind:PressureMove,origin:Vector3,yaw:number,side:number,raging:boolean,player:Vector3,arena:Arena,body:number):PressurePlan|undefined {
  const p:PressurePlan={kind,origin:origin.clone(),end:origin.clone(),yaw,side,sweep:0,range:0}
  const sample=new Vector3(),q=new Vector3(),exit=new Vector3()
  // The first ray faces the exact bearing of the player when the cue locks.
  // Subsequent heading is a fixed sweep, never sampled from live player movement.
  if(kind==='beam'&&raging)p.sweep=side*pressure.beam.sweep
  if(kind==='tornado'){
    for(let s=.85;s<=pressure.tornado.range;s+=.23){
      gustAt(p,s,sample)
      if(arena.blocksGround(sample.x,sample.z,pressure.tornado.width*.62))break
      p.range=s
    }
    if(p.range<4.2)return undefined
  }
  if(kind==='spin'){
    const sx=Math.sin(yaw),sz=Math.cos(yaw)
    for(let s=.15;s<=pressure.spin.step+.001;s+=.15) {
      const x=origin.x+sx*s,z=origin.z+sz*s
      if(arena.blocksGround(x,z,body+.13))break
      p.end.set(x,arena.height(x,z),z)
    }
  }
  const unsafe=(point:Vector3)=>{
    if(kind==='spin')return groundSegmentSq(point,p.origin,p.end)<(pressure.spin.width+.20)**2
    if(kind==='beam'){
      for(let i=0;i<=16;i++){
        if(beamContact(p,point,p.yaw+p.sweep*i/16,pressure.beam.width+.20))return true
      }
      return false
    }
    gustAt(p,.85,q)
    for(let i=1;i<=18;i++){
      gustAt(p,mix(.85,p.range,i/18),sample)
      if(groundSegmentSq(point,q,sample)<(pressure.tornado.width+.20)**2)return true
      q.copy(sample)
    }
    return false
  }
  // Time budget assumes a conservative lateral walk and a reaction allowance.
  // Require an actual route clear of map collision and the boss, not just an empty endpoint.
  const hasExit=()=>{
    if(!unsafe(player))return true
    const reach=(pressure[kind].wind-pressure[kind].lock-.18)*4.05
    const n=yawTo(origin,player)
    for(let i=0;i<16;i++){
      const heading=n+i*Math.PI/8,x=Math.sin(heading),z=Math.cos(heading)
      for(let d=.26;d<=reach+.015;d+=.26){
        exit.set(player.x+x*d,0,player.z+z*d)
        if(arena.blocksGround(exit.x,exit.z,.47) || flatDistance(origin,exit)<body+.45)break
        if(!unsafe(exit))return true
      }
    }
    return false
  }
  if(hasExit())return p
  if(kind==='beam'&&p.sweep){
    p.yaw=yaw;p.sweep=0
    if(hasExit())return p
  }
  if(kind==='spin'&&flatDistance(p.origin,p.end)>.10){
    const furthest=p.end.clone()
    for(const factor of [.62,.30,0]) {
      p.end.lerpVectors(p.origin,furthest,factor)
      if(hasExit())return p
    }
  }
  return undefined
}

export class PressureWarnings {
  readonly root=new Group()
  private readonly field:GroundWarning[]
  private readonly gust:Mesh<BufferGeometry,MeshBasicMaterial>
  private readonly positions=new BufferAttribute(new Float32Array(18*18),3).setUsage(DynamicDrawUsage)
  private readonly a=new Vector3()
  private readonly b=new Vector3()
  private readonly spot=new Vector3()
  constructor(private height:(x:number,z:number)=>number){
    this.field=Array.from({length:4},()=>new GroundWarning(height))
    const g=new BufferGeometry()
    g.setAttribute('position',this.positions)
    this.gust=new Mesh(g,new MeshBasicMaterial({color:0xf5b265,transparent:true,opacity:.42,side:DoubleSide,depthWrite:false,toneMapped:false}))
    this.gust.renderOrder=2;this.gust.frustumCulled=false
    this.root.add(this.gust,...this.field.map(r=>r.mesh))
    this.hide()
  }
  hide(){for(const r of this.field)r.hide();this.gust.visible=false}
  show(p:PressurePlan){
    this.hide()
    const {kind,origin,yaw}=p
    if(kind==='beam'){
      const {near,range,width}=pressure.beam
      if(p.sweep)this.field[0].sector(origin,yaw+p.sweep*.5,range,Math.abs(p.sweep)*.5,.45,near,0xff8fce)
      const line=(i:number,t:number,color:number)=>{
        this.spot.copy(origin)
        this.spot.x+=near*Math.sin(t);this.spot.z+=near*Math.cos(t)
        this.field[i].lane(this.spot,t,range-near,width*2,.74,color)
      }
      line(1,yaw,0xffe0ff)
      if(p.sweep){
        line(2,yaw+p.sweep,0xea8eca)
        // A bright directional accent on the outside arc, pointing toward the sweep end.
        this.spot.copy(origin)
        const mid=yaw+p.sweep*.61,d=range-.72
        this.spot.x+=Math.sin(mid)*d;this.spot.z+=Math.cos(mid)*d
        this.field[3].lane(this.spot,mid+Math.sign(p.sweep)*Math.PI*.5,1.55,.26,.77,0xffd3ad)
      }
    }else if(kind==='spin'){
      const width=pressure.spin.width,d=flatDistance(origin,p.end)
      this.field[0].sector(origin,yaw+Math.PI,width,Math.PI/2,.6,0,0xff8766)
      this.field[1].sector(p.end,yaw,width,Math.PI/2,.60,0,0xff8766)
      if(d>.01)this.field[2].lane(origin,yaw,d,width*2,.60,0xff8766)
      this.field[3].lane(origin,yaw,Math.max(.20,d),.20,.82,0xffd5a7)
    }else{
      let index=0
      const vertex=(v:Vector3,sign:number,theta:number)=>{
        const x=v.x+Math.cos(theta)*pressure.tornado.width*sign,z=v.z-Math.sin(theta)*pressure.tornado.width*sign
        this.positions.setXYZ(index++,x,this.height(x,z)+.074,z)
      }
      for(let i=0;i<18;i++){
        const a=gustAt(p,mix(.85,p.range,i/18),this.a)
        const b=gustAt(p,mix(.85,p.range,(i+1)/18),this.b)
        const theta=yawTo(a,b)
        vertex(a,-1,theta);vertex(a,1,theta);vertex(b,1,theta)
        vertex(a,-1,theta);vertex(b,1,theta);vertex(b,-1,theta)
      }
      this.positions.needsUpdate=true;this.gust.visible=true
      gustAt(p,.85,this.spot)
      this.field[2].sector(this.spot,yaw,pressure.tornado.width,Math.PI,.62,pressure.tornado.width-.14,0xffdc9b)
      gustAt(p,p.range,this.spot)
      this.field[0].sector(this.spot,yaw,pressure.tornado.width,Math.PI,.64,0,0xf5b265)
    }
  }
}

// Add weight transfer to the actual GLB joints before hurtbox and muzzle sampling.
// Restore the sampled quaternions before any other animation is played.
type Key=readonly [number,number,number,number,number,number] // time, body, lead wing, other wing, jaw, tail
const keys:Record<PressureMove,Record<'windup'|'attack'|'recovery',readonly Key[]>>={
  beam:{
    windup:[[0,0,0,0,0,0],[.25,-.08,.13,.08,.13,.05],[.57,-.14,.26,.16,.28,.11],[.83,-.16,.29,.22,.35,.13],[1,-.13,.32,.21,.42,.12]],
    attack:[[0,-.13,.32,.21,.42,.12],[.12,.20,.51,.28,.48,-.18],[.32,.06,.25,.39,.38,.16],[.73,.12,.33,.25,.31,.19],[1,.13,.19,.16,.12,.24]],
    recovery:[[0,.13,.19,.16,.12,.24],[.23,.23,.38,.32,.09,-.10],[.56,.15,.25,.21,.02,.15],[1,0,0,0,0,0]],
  },
  tornado:{
    windup:[[0,0,0,0,0,0],[.20,.13,.22,.09,.07,.19],[.43,-.09,.54,.19,.14,.23],[.75,-.12,.73,.21,.18,.32],[1,-.13,.71,.16,.13,.35]],
    attack:[[0,-.13,.71,.16,.13,.35],[.36,.07,.45,.13,.09,.15],[.46,.19,-.42,.37,.14,-.20],[.69,.11,-.27,.32,.04,-.19],[1,.07,.10,.24,.06,.10]],
    recovery:[[0,.07,.10,.24,.06,.10],[.28,.14,.21,.24,.08,.19],[.56,.07,.15,.13,.03,-.11],[1,0,0,0,0,0]],
  },
  spin:{
    windup:[[0,0,0,0,0,0],[.18,.12,.16,.14,.06,.09],[.44,.22,.36,.19,.12,.36],[.77,.30,.45,.31,.12,.49],[1,.25,.44,.23,.15,.45]],
    attack:[[0,.25,.44,.23,.15,.45],[.16,.28,.13,.12,.13,.39],[.33,-.09,-.26,-.17,.11,-.23],[.62,.18,-.20,-.13,.08,-.39],[.84,.27,.22,.24,.08,-.27],[1,.26,.34,.32,.08,.29]],
    recovery:[[0,.26,.34,.32,.08,.29],[.18,.33,.48,.40,.03,.25],[.43,.20,.39,.30,.06,-.13],[.65,.18,.24,.19,.08,.17],[1,0,0,0,0,0]],
  },
}

export class PressureRig {
  private readonly joints
  private readonly turn=new Quaternion()
  private readonly euler=new Euler()
  private applied=false
  constructor(root:Object3D){
    this.joints=['world','Wing_L_Pivot','Wing_R_Pivot','Jaw_Pivot','Tail_Pivot_0','Tail_Pivot_2','Tail_Pivot_4','Tail_Pivot_6']
      .map(name=>({node:root.getObjectByName(name),base:new Quaternion()}))
  }
  restore(){
    if(this.applied)for(const {node,base} of this.joints)node?.quaternion.copy(base)
    this.applied=false
  }
  apply(move:PressureMove,state:'windup'|'attack'|'recovery',t:number,side:number){
    const row=keys[move][state]
    let i=1;while(i<row.length-1&&t>row[i][0])i++
    const a=row[i-1],b=row[i],f=smooth((t-a[0])/(b[0]-a[0]))
    const k=(i:1|2|3|4|5)=>mix(a[i],b[i],f)
    const tremor=Math.sin(t*33)*Math.sin(t*Math.PI)*(state==='windup'?.027:.017)
    for(const {node,base} of this.joints)if(node)base.copy(node.quaternion)
    this.applied=true
    const bend=(i:number,x:number,y:number,z:number)=>this.joints[i].node?.quaternion.multiply(this.turn.setFromEuler(this.euler.set(x,y,z,'YXZ')))
    const left=side<0?k(2):k(3),right=side>=0?k(2):k(3)
    bend(0,k(1),0,k(1)*.37*side)
    bend(1,left*.36,-left*.15,-left+tremor)
    bend(2,right*.36,right*.15,right-tremor)
    bend(3,k(4)+tremor,k(1)*.27*side,0)
    for(let i=4;i<8;i++)bend(i,k(5)*(.22+(i-4)*.11),side*k(5)*(.30+(i-4)*.15)+tremor,side*k(5)*.26)
  }
}
