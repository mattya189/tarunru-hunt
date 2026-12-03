import { Group, Mesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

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

  static async load(rig:Rig) { return new SniperModel((await load()).clone(true),rig) }
  private constructor(asset:Group,rig:Rig) {
    const section=(name:string)=>{
      const node=asset.getObjectByName(name)
      if(!node) throw new Error('スナイパーのモデルパーツを読み込めない: '+name)
      node.traverse(part=>{ if(part instanceof Mesh) part.castShadow=true })
      return node
    }
    this.mantle.position.set(.18,.54,0)
    this.mantle.add(section('Cape'))
    this.attachments=[
      {part:section('Body'),anchor:rig.torso},
      {part:section('Head'),anchor:rig.head},
      {part:section('Weapon'),anchor:rig.weapon},
      {part:this.mantle,anchor:rig.torso},
      ...rig.shoulders.map((anchor,index)=>({part:section('Upper'+index),anchor})),
      ...rig.arms.map((anchor,index)=>({part:section('Lower'+index),anchor})),
      ...rig.thighs.map((anchor,index)=>({part:section('Thigh'+index),anchor})),
      ...rig.shins.map((anchor,index)=>({part:section('Shin'+index),anchor})),
    ]
  }
  show(active:boolean) {
    for(const {part,anchor} of this.attachments) {
      if(active && part.parent!==anchor) anchor.add(part)
      else if(!active && part.parent===anchor) part.removeFromParent()
    }
  }
  pose(stride:number,run:number,motion:number) {
    this.mantle.rotation.set(-.13*run+Math.sin(stride)*.035*run,.10*motion,.08*motion+Math.cos(stride)*.045*run)
  }
}
