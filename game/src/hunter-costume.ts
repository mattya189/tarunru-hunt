import { releaseRenderTrees } from './release-render-tree'
import { loadGameModel } from './battle-assets'
import { Bone, Group, Mesh, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Float32BufferAttribute, Vector3, type Object3D } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const size=.8
const torsoHeight=1.04
const helmetHeight=1.8
const up=new Vector3(0,1,0)

type Limb = {first:Bone; second:Bone}
type Arm = Limb & {restUpper:Quaternion; restLower:Quaternion}
type Rig = {
  posture:Group; torso:Group; head:Group; weapon:Group
  thighs:readonly Group[]; shins:readonly Group[]
  shoulders:readonly Group[]; arms:readonly Group[]
}

export class HunterCostume {
  private readonly body=new Group()
  private readonly helmet=new Group()
  private readonly sword=new Group()
  private readonly legs=new Group()
  private readonly sleeves=new Group()
  private readonly legBones:Limb[]
  private readonly armBones:Arm[]

  static async load(path:string) {
    const asset=await loadGameModel(path,new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))
    return new HunterCostume(asset.scene)
  }

  private constructor(asset:Group) {
    const section=(name:string)=>{
      const object=asset.getObjectByName(name)
      if(!object) throw new Error('スキンのパーツがありません '+name)
      object.traverse(child=>{ if(child instanceof Mesh) child.castShadow=true })
      return object
    }
    this.body.add(section('Body'),section('Cloth'))
    this.body.scale.setScalar(size)
    this.body.position.y=-torsoHeight
    this.helmet.add(section('Helmet'))
    this.helmet.scale.setScalar(size)
    this.helmet.position.y=-helmetHeight

    // The source model's blade points down and to the side. Align it to the animated sword's +Y axis.
    const pommel=new Vector3(.22,1.64,.81)
    const tip=new Vector3(-1.57,.045,.81)
    const blade=tip.clone().sub(pommel)
    this.sword.scale.setScalar(2.31/blade.length())
    this.sword.quaternion.setFromUnitVectors(blade.normalize(),up)
    this.sword.position.copy(pommel).multiplyScalar(-this.sword.scale.x).applyQuaternion(this.sword.quaternion)
    this.sword.position.y-=.25
    this.sword.add(section('Greatsword'))

    const sides=[-1,1]
    this.legBones=sides.map(side=>{
      const first=new Bone(), second=new Bone()
      first.position.set(side*.36,1.26,.015).multiplyScalar(size)
      second.position.set(side*.52,.71,.01).multiplyScalar(size).sub(first.position)
      first.add(second)
      this.legs.add(first)
      return {first,second}
    })
    skinSection(section('Leg_armor'),this.legs,this.legBones,0,(_z,y)=>blend(y,.54,.86))

    this.armBones=sides.map(side=>{
      const first=new Bone(), second=new Bone()
      const shoulder=new Vector3(side*.46,1.98,0).multiplyScalar(size).add(new Vector3(0,-torsoHeight,0))
      const elbow=new Vector3(side*.53,1.57,.32).multiplyScalar(size).add(new Vector3(0,-torsoHeight,0))
      const hand=new Vector3(side*.13,1.46,.84).multiplyScalar(size).add(new Vector3(0,-torsoHeight,0))
      first.position.copy(shoulder); second.position.copy(elbow)
      this.sleeves.add(first,second)
      const restUpper=new Quaternion().setFromUnitVectors(up,shoulder.sub(elbow).normalize()).invert()
      const restLower=new Quaternion().setFromUnitVectors(up,elbow.sub(hand).normalize()).invert()
      return {first,second,restUpper,restLower}
    })
    skinSection(section('Arm_armor'),this.sleeves,this.armBones,-torsoHeight,(z)=>1-blend(z,.2,.46))
  }

  attach(rig:Rig) {
    rig.torso.add(this.body,this.sleeves)
    rig.head.add(this.helmet)
    rig.weapon.add(this.sword)
    rig.posture.add(this.legs)
    this.pose(rig)
  }

  detach() {
    for(const part of [this.body,this.sleeves,this.helmet,this.sword,this.legs]) part.removeFromParent()
  }

  dispose(){
    const pieces=[this.body,this.helmet,this.sword,this.legs,this.sleeves]
    const skeletons=new Set<Skeleton>()
    for(const root of pieces)root.traverse(node=>{if(node instanceof SkinnedMesh)skeletons.add(node.skeleton)})
    for(const skeleton of skeletons)skeleton.dispose()
    releaseRenderTrees(pieces)
  }

  pose(rig:Rig) {
    for(const [index,leg] of this.legBones.entries()) {
      leg.first.quaternion.copy(rig.thighs[index].quaternion)
      leg.second.quaternion.copy(rig.shins[index].quaternion)
    }
    for(const [index,arm] of this.armBones.entries()) {
      arm.first.position.copy(rig.shoulders[index].position)
      arm.second.position.copy(rig.arms[index].position)
      arm.first.quaternion.copy(rig.shoulders[index].quaternion).multiply(arm.restUpper)
      arm.second.quaternion.copy(rig.arms[index].quaternion).multiply(arm.restLower)
    }
  }
}

function blend(value:number,low:number,high:number) {
  return Math.min(1,Math.max(0,(high-value)/(high-low)))
}

function skinSection(source:Object3D,container:Group,limbs:readonly Limb[],height:number,lowerWeight:(z:number,y:number)=>number) {
  const bones=limbs.flatMap(limb=>[limb.first,limb.second])
  container.updateMatrixWorld(true)
  const skeleton=new Skeleton(bones)
  source.traverse(child=>{
    if(!(child instanceof Mesh)) return
    const geometry=child.geometry.clone()
    const vertices=geometry.attributes.position
    const indices=new Uint16Array(vertices.count*4)
    const weights=new Float32Array(vertices.count*4)
    for(let index=0;index<vertices.count;index++) {
      const offset=index*4
      const side=vertices.getX(index)<0?0:2
      const lower=lowerWeight(vertices.getZ(index),vertices.getY(index))
      indices[offset]=side; indices[offset+1]=side+1
      weights[offset]=1-lower; weights[offset+1]=lower
    }
    geometry.scale(size,size,size).translate(0,height,0)
    geometry.setAttribute('skinIndex',new Uint16BufferAttribute(indices,4))
    geometry.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
    const mesh=new SkinnedMesh(geometry,child.material)
    mesh.castShadow=true
    mesh.frustumCulled=false
    container.add(mesh)
    mesh.bind(skeleton)
  })
}
