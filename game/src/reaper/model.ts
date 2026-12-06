import { Mesh, MeshStandardMaterial, Vector3, type Group, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

type ReaperRig = {
  torso:Group; head:Group; weapon:Group
  thighs:readonly Group[]; shins:readonly Group[]
  shoulders:readonly Group[]; arms:readonly Group[]
}

export class ReaperModel {
  private readonly parts: Record<string,Object3D>
  private readonly cape: Object3D[]
  private readonly blood: MeshStandardMaterial[]
  private phase=0
  private twist=0
  private lag=0

  static async load() {
    const {scene}=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/reaper/reaper.glb')
    return new ReaperModel(scene)
  }

  private constructor(scene:Group) {
    const names=['Mantle','Mask','Scythe',...['L','R'].flatMap(side=>
      ['UpperArm','Forearm','Thigh','Shin'].map(part=>part+side))]
    this.parts=Object.fromEntries(names.map(name=>{
      const part=scene.getObjectByName(name)
      if(!part) throw new Error('死神の3Dモデルにパーツがありません '+name)
      part.position.set(0,0,0)
      part.quaternion.identity()
      part.scale.setScalar(1)
      return [name,part]
    }))
    this.cape=[-2,-1,0,1,2].map(index=>{
      const panel=scene.getObjectByName('Cape'+index)
      if(!panel) throw new Error('死神のマントのパーツがありません')
      return panel
    })
    const lit=new Set<MeshStandardMaterial>()
    scene.traverse(node=>{
      if(!(node instanceof Mesh)) return
      node.castShadow=true
      for(const material of Array.isArray(node.material)?node.material:[node.material]) {
        if(material instanceof MeshStandardMaterial && material.name==='Bloodstone') lit.add(material)
      }
    })
    this.blood=[...lit]
  }

  attach(rig:ReaperRig) {
    rig.torso.add(this.parts.Mantle)
    rig.head.add(this.parts.Mask)
    rig.weapon.add(this.parts.Scythe)
    for(const [index,side] of ['L','R'].entries()) {
      rig.shoulders[index].add(this.parts['UpperArm'+side])
      rig.arms[index].add(this.parts['Forearm'+side])
      rig.thighs[index].add(this.parts['Thigh'+side])
      rig.shins[index].add(this.parts['Shin'+side])
    }
  }

  detach() {
    for(const part of Object.values(this.parts)) part.removeFromParent()
  }

  pose(dt:number,moving:number,swing:number,blood:boolean,twist:number,dashing:boolean) {
    this.phase=(this.phase+dt*(3+moving*4))%(2*Math.PI)
    const impulse=Math.max(-.75,Math.min(.75,twist-this.twist))
    this.twist=twist
    this.lag=(this.lag-impulse*.72)*Math.exp(-dt*9)
    for(let index=0;index<this.cape.length;index++) {
      const panel=this.cape[index]
      panel.rotation.y=this.lag*(1+.12*Math.abs(index-2))
      panel.rotation.x=.09+moving*.42+(dashing?.35:0)+swing*.24+Math.abs(this.lag)*.2+Math.sin(this.phase-index*.38)*.12
      panel.rotation.z=Math.sin(this.phase*.95+index*.4)*(.04+.08*moving)
    }
    for(const material of this.blood) material.emissiveIntensity=blood?2.8:1
  }
}

export const scytheHeel = new Vector3(.04,1.48,0)
export const scytheTip = new Vector3(-1.24,1.17,0)
