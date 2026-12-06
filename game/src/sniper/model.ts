import { Group, Mesh, MeshBasicMaterial, BoxGeometry, SphereGeometry, TorusGeometry, Quaternion, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

import { clamp, damp, smooth } from '../math'
import type { SniperSkill } from './combat'
export type RifleMotion = SniperSkill | 'focus' | 'linked' | 'reaim' | 'idle' | 'fire' | 'reload'

type Rig = {
  torso: Group; head: Group; weapon: Group
  thighs: readonly Group[]; shins: readonly Group[]
  shoulders: readonly Group[]; arms: readonly Group[]
}

let cached: Promise<Group> | undefined
const load = () => cached ??= new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/sniper/hood-sniper.glb')
  .then(asset=>asset.scene)
  .catch(error=>{ cached=undefined; throw error })

/** The authored geometry rides the same joints as the procedural equipment. */
export class SniperModel {
  private readonly attachments: {part:Object3D; anchor:Group}[]
  private readonly mantle = new Group()
  private readonly light = new MeshBasicMaterial({color:0xa9f6ff,toneMapped:false})
  private readonly glow = new Mesh(new SphereGeometry(.06,8,6),this.light)
  private readonly rings = [0,1,2].map(()=>new Mesh(new TorusGeometry(.11,.009,4,18),this.light))
  private readonly cell = new Mesh(new BoxGeometry(.083,.10,.10),this.light)
  private readonly ankles:Group[]=[]
  private readonly wrists:Group[]=[]
  private readonly neck=new Group()
  private capeVelocity=0
  private capeAngle=0
  private readonly previousRotation=new Quaternion()
  private readonly previousPosition=new Vector3()
  private initialized=false
  private readonly bodyChannels:{joint:Group;last:Quaternion}[]
  blendBody(dt:number,rate:number) {
    const weight=dt>0 && this.initialized?damp(rate,dt):1
    for(const {joint,last} of this.bodyChannels)joint.quaternion.copy(last.slerp(joint.quaternion,weight))
  }

  // Split existing authored triangles at the cuff/boot seam once, keeping vertex colors and materials.
  private joint(part:Object3D,pivot:number,cut:number) {
    const joint=new Group()
    joint.position.y=pivot
    const meshes:Mesh[]=[]
    part.traverse(n=>{if(n instanceof Mesh)meshes.push(n)})
    for(const mesh of meshes){
      const source=mesh.geometry, pos=source.getAttribute('position'), idx=source.index
      if(!idx)continue
      const upper:number[]=[],lower:number[]=[]
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
        const list=(pos.getY(a)+pos.getY(b)+pos.getY(c))/3<cut?lower:upper
        list.push(a,b,c)
      }
      if(!lower.length)continue
      const distal=new Mesh(source.clone(),mesh.material)
      distal.geometry.setIndex(lower); distal.position.y=-pivot; distal.castShadow=mesh.castShadow
      joint.add(distal)
      mesh.geometry=source.clone();mesh.geometry.setIndex(upper)
    }
    part.add(joint)
    return joint
  }
  blendWeapon(weapon:Group,dt:number,rate:number) {
    const weight=dt>0 && this.initialized?damp(rate,dt):1
    weapon.quaternion.copy(this.previousRotation.slerp(weapon.quaternion,weight))
    weapon.position.copy(this.previousPosition.lerp(weapon.position,weight))
    this.initialized=true
  }

  static async load(rig:Rig) { return new SniperModel((await load()).clone(true),rig) }
  private constructor(asset:Group,rig:Rig) {
    this.bodyChannels=[rig.torso,rig.head,...rig.thighs,...rig.shins].map(joint=>({joint,last:new Quaternion()}))
    const section=(name:string)=>{
      const node=asset.getObjectByName(name)
      if(!node) throw new Error('スナイパーのモデルパーツを読み込めない: '+name)
      node.traverse(part=>{ if(part instanceof Mesh) part.castShadow=true })
      return node
    }
    for(let i=0;i<2;i++) {
      this.wrists.push(this.joint(section('Lower'+i),-.285,-.274))
      this.ankles.push(this.joint(section('Shin'+i),-.29,-.29))
    }
    this.neck.add(section('Head'))
    const rifle=section('Weapon')
    this.glow.position.set(0,.024,1.063)
    for(const ring of this.rings)rifle.add(ring)
    rifle.add(this.glow,this.cell)
    this.mantle.position.set(.18,.54,0)
    this.mantle.add(section('Cape'))
    this.attachments=[
      {part:section('Body'),anchor:rig.torso},
      {part:this.neck,anchor:rig.head},
      {part:section('Weapon'),anchor:rig.weapon},
      {part:this.mantle,anchor:rig.torso},
      ...rig.shoulders.map((anchor,index)=>({part:section('Upper'+index),anchor})),
      ...rig.arms.map((anchor,index)=>({part:section('Lower'+index),anchor})),
      ...rig.thighs.map((anchor,index)=>({part:section('Thigh'+index),anchor})),
      ...rig.shins.map((anchor,index)=>({part:section('Shin'+index),anchor})),
    ]
  }
  show(active:boolean) {
    this.initialized=false
    for(const {part,anchor} of this.attachments) {
      if(active && part.parent!==anchor) anchor.add(part)
      else if(!active && part.parent===anchor) part.removeFromParent()
    }
  }

  pose(stride:number,run:number,motion:RifleMotion,t:number,charge:number,dt:number,kick:number,legs:readonly Group[],knees:readonly Group[],grounded:boolean) {
    const focus=motion==='focus'||motion==='reaim'||motion==='linked'
    const scan=motion==='scan'||motion==='evadeScan'||motion==='observe'
    const travel=motion==='step'||motion==='escape'||motion==='recoil'
    this.glow.visible=focus || scan || kick>.06
    this.glow.position.set(0,scan?.146:.024,scan?.282:1.063)
    this.glow.scale.setScalar(scan?.8:focus?.42+charge*1.2+(charge===1?.34:0):kick*2)
    this.light.color.setHex(motion==='observe'?0xc69cff:0x9cefff)
    for(const [i,ring] of this.rings.entries()){
      ring.visible=focus && (charge>.24 || motion!=='focus') || scan
      if(!ring.visible)continue
      const flow=(t*(.8+charge)+i/3)%1
      ring.position.set(0,scan?.146:.024,scan?.28+flow*.16:.25+flow*.76)
      ring.scale.setScalar(scan?.65+flow*.25:1.4-charge*.85+(1-flow)*.32)
    }
    const reload=motion==='reload'
    this.cell.visible=reload
    if(reload) {
      const out=smooth((t-.15)/.12),insert=smooth((t-.35)/.18)
      this.cell.position.set(-.12*out*(1-insert),-.14-.22*out*(1-insert),.195)
      this.cell.rotation.z=-.65*out*(1-insert)
    }
    const desired=-run*.15+Math.sin(stride)*.046*run-kick*.42-(travel?.45:0)
    // Damped spring in fixed simulation time, integrated even through linked poses.
    const h=Math.min(dt,.035)
    this.capeVelocity+=((desired-this.capeAngle)*135-this.capeVelocity*18)*h
    this.capeAngle+=this.capeVelocity*h
    this.mantle.rotation.set(this.capeAngle,.06*Math.sin(stride*.52)*(1-charge),.10*kick+Math.cos(stride)*.03*run)
    this.neck.rotation.x=(focus?-.07:0)+kick*.12
    for(let i=0;i<2;i++){
      this.wrists[i].rotation.z=(i?-.13:.14)*(focus||scan?1:.32)+(i?.12:-.10)*kick
      this.ankles[i].rotation.x=grounded?-(legs[i].rotation.x+knees[i].rotation.x):0
    }
  }
}
