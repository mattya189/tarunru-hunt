import { assetBase } from '../content/asset-url'
import { loadGameModel } from '../battle-assets'
import { Color, Mesh, MeshStandardMaterial, AnimationClip, AnimationMixer, Box3, Group, LoopOnce, Quaternion, QuaternionKeyframeTrack, Vector3, type AnimationAction, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { gunzip } from 'three/addons/libs/fflate.module.js'
import { createPotionBottle, healingPotion, posePotion, potionSip } from '../potion'

import { flareMotions } from './motion'

const modelParts=9
export function darkFlareMaterial(original:MeshStandardMaterial){
  const m=original.clone()
  m.color.multiply(new Color(0x7471a0))
  m.emissive.setHex(0x330b65)
  m.emissiveIntensity=.48
  return m
}

export class FlareModel {
  readonly root = new Group()
  readonly otherHand:Object3D
  readonly hand: Object3D
  private mixer: AnimationMixer
  private actions = new Map<string,AnimationAction>()
  private current?: AnimationAction
  private linkingWalk=false
  private afterShot:AnimationAction
  private potion = createPotionBottle()
  private potionHand = new Vector3()
  private potionMouth = new Vector3()
  private wrist: Object3D
  private mouth: Object3D
  private darkPalette=new Map<import('three').Material,import('three').Material>()
  private darkSkin=false
  private skinMaterials: {mesh:Mesh;normal:Mesh['material'];dark?:Mesh['material']}[]=[]

  static async load(mobile=false) {
    if(mobile){
      const path='models/flare/mobile.glb'
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      return new FlareModel(await loadGameModel(path,loader))
    }
    return new FlareModel(await this.loadAsset())
  }

  static async loadAsset() {
    const base=assetBase+'models/flare/'
    const parts=await Promise.all(Array.from({length:modelParts},async (_,i)=>{
      const file=await fetch(base+'v12.gz.'+String(i).padStart(2,'0'))
      if(!file.ok) throw new Error('フレアの3Dモデルを読み込めなかった。')
      return new Uint8Array(await file.arrayBuffer())
    }))
    const compressed=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0))
    let offset=0
    for(const part of parts) {
      compressed.set(part,offset)
      offset+=part.length
    }
    const buffer=await new Promise<ArrayBuffer>((resolve,reject)=>{
      gunzip(compressed,(error,data)=>{
        if(error) reject(error)
        else resolve(data.buffer as ArrayBuffer)
      })
    })
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    return loader.parseAsync(buffer,base)
  }

  private constructor(asset: Awaited<ReturnType<GLTFLoader['loadAsync']>>) {
    const bounds=new Box3().setFromObject(asset.scene)
    const height=bounds.max.y-bounds.min.y
    this.root.add(asset.scene)
    asset.scene.traverse(mesh=>{if(mesh instanceof Mesh)this.skinMaterials.push({mesh,normal:mesh.material})})
    this.root.scale.setScalar(2.1/height)
    asset.scene.position.y=-bounds.min.y
    this.hand=asset.scene.getObjectByName('hand1') ?? asset.scene
    this.otherHand=asset.scene.getObjectByName('hand-1') ?? this.hand
    this.wrist=asset.scene.getObjectByName('Wrist_1')!
    this.mouth=asset.scene.getObjectByName('mouth')!
    this.root.add(this.potion)
    this.mixer=new AnimationMixer(asset.scene)
    for(const clip of [...asset.animations,...flareMotions(asset.scene)]) this.actions.set(clip.name,this.mixer.clipAction(clip))
    const bolt=this.actions.get('EnergyShot')!.getClip()
    const upper=bolt.tracks.filter(track=>/^(torso|head|arm|forearm|Wrist_)/.test(track.name))
    this.afterShot=this.mixer.clipAction(new AnimationClip('BoltFollowThrough',bolt.duration,upper))
    const drink=this.drinkClip(asset.scene)
    this.actions.set(drink.name,this.mixer.clipAction(drink))
  }

  private drinkClip(scene:Object3D) {
    const arm=scene.getObjectByName('arm1')!
    const forearm=scene.getObjectByName('forearm1')!
    const head=scene.getObjectByName('head')!
    // The elbow points forward while the wrist comes up and in toward the mouth.
    const armUp=new Quaternion().setFromUnitVectors(forearm.position.clone().normalize(),new Vector3(.046,-.06,.195).normalize())
    const wristDirection=new Vector3(-.11,.17,.048).normalize().applyQuaternion(armUp.clone().invert())
    const elbowUp=new Quaternion().setFromUnitVectors(this.wrist.position.clone().normalize(),wristDirection)
    const palmUp=new Quaternion().setFromUnitVectors(new Vector3(0,-1,0),new Vector3(-.37,.85,.38).normalize())
    const wristUp=armUp.clone().multiply(elbowUp).invert().multiply(palmUp)
    const headUp=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-.22)
    const {duration,raiseTime,lowerTime}=healingPotion
    const times=[0,raiseTime,lowerTime,duration]
    const track=(node:Object3D,raised:Quaternion)=>new QuaternionKeyframeTrack(
      node.name+'.quaternion',times,[...node.quaternion.toArray(),...raised.toArray(),...raised.toArray(),...node.quaternion.toArray()],
    )
    return new AnimationClip('Drink',duration,[track(arm,armUp),track(forearm,elbowUp),track(this.wrist,wristUp),track(head,headUp)])
  }

  setDarkSkin(active:boolean){
    if(active===this.darkSkin)return
    this.darkSkin=active
    const tint=(m:import('three').Material)=>{
      if(!(m instanceof MeshStandardMaterial))return m
      let dark=this.darkPalette.get(m)
      if(!dark){dark=darkFlareMaterial(m);this.darkPalette.set(m,dark)}
      return dark
    }
    for(const entry of this.skinMaterials){
      if(active&&!entry.dark)entry.dark=Array.isArray(entry.normal)?entry.normal.map(tint):tint(entry.normal)
      entry.mesh.material=active?entry.dark!:entry.normal
    }
  }

  disposePalette(){
    this.setDarkSkin(false)
    for(const material of this.darkPalette.values())material.dispose()
    this.darkPalette.clear()
  }

  reset() {
    this.linkingWalk=false;this.mixer.stopAllAction()
    this.current=undefined
    this.pose('Idle',0)
  }

  hidePotion() { this.potion.visible=false }

  drink(time:number) {
    this.pose('Drink',0,time)
    this.potion.visible=true
    this.wrist.localToWorld(this.potionHand.set(0,-.061,.025))
    this.root.worldToLocal(this.potionHand)
    this.root.worldToLocal(this.mouth.getWorldPosition(this.potionMouth))
    posePotion(this.potion,this.potionHand,this.potionMouth,potionSip(time))
  }

  followBolt(walking:boolean,dt:number) {
    if(!walking){this.pose('EnergyShot',dt,.50);return false}
    if(!this.linkingWalk)this.afterShot.reset().setEffectiveWeight(.64).play()
    this.linkingWalk=true
    this.afterShot.paused=true;this.afterShot.time=.44
    return this.pose('Run',dt,undefined,true)
  }
  pose(name:string,dt:number,time?:number,follow=false) {
    if(!follow && this.linkingWalk){this.afterShot.fadeOut(.085);this.linkingWalk=false}
    if(name!=='Drink') this.hidePotion()
    const next=this.actions.get(name)!
    if(next!==this.current || time===0 && next.time>0) {
      const previous=this.current
      this.current=next.reset().setEffectiveWeight(1).play()
      if(previous && previous!==next) {
        if(dt>0){
          previous.paused=true
          previous.crossFadeTo(next,.085,false)
        }else{
          // Absolute-time poses (especially potion recovery) have no blend clock.
          // Leaving one weighted would pull the next shot away from its muzzle.
          previous.stop()
        }
      }
      if(name!=='Idle' && name!=='Run' && name!=='Guard') {
        next.setLoop(LoopOnce,1)
        next.clampWhenFinished=true
      }
    }
    next.paused=time!==undefined
    if(time!==undefined) next.time=Math.min(time,next.getClip().duration)
    const before=next.time
    this.mixer.update(dt)
    const duration=next.getClip().duration
    return name==='Run' && Math.floor(before * 2 / duration + .18) !== Math.floor(next.time * 2 / duration + .18)
  }
}
