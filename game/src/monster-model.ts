import { retainDrawPositions } from './minimum-monster-lod'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { autumnClips } from './momimomi/animation'
import { mr4Momimomi } from './momimomi/config'
import { GhostRig } from './mascute/rig'
import { isMascute } from './mascute/config'
import { MakuaRig, type MakuaPose } from './makua/rig'
import { isMakuaPenguin } from './makua/config'
import { isDarkFlare } from './dark-flare/config'
import { FlareModel, darkFlareMaterial } from './flare/model'
import { dosPou, isDosPou, pou } from './dos-pou/config'
import { PouRig, type PouBeat } from './dos-pou/rig'
import { WraithRig, type WraithPose } from './wraith/motion'
import { Box3, Float32BufferAttribute, AnimationAction, AnimationClip, AnimationMixer, Color, Euler, Group, LoopOnce, LoopRepeat, Mesh, MeshStandardMaterial, Object3D, Quaternion, QuaternionKeyframeTrack, Texture, Vector3, VectorKeyframeTrack, type SkinnedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { MonsterData, MonsterPose, Motion } from './config'
import { batchRigidMeshes } from './rigid-meshes'
import { isTarunruVariant } from './starfell/config'
import { prepareStarfellSkin } from './starfell/model'

import { isDokudoku } from './dokudoku/config'
import { prepareKokko, type KokkoPose } from './dokudoku/rig'
import { manbunwaldo } from './manbunwaldo/config'
import { prepareWyvern, type WyvernPose } from './manbunwaldo/rig'
import { ganmel, pivotHeight } from './ganmel/config'
import { prepareGanmel } from './ganmel/model'
import { kabamagia } from './kabamagia/config'
import { prepareKabamagia, type HippoPose } from './kabamagia/model'
import { prepareVeteranModel } from './revotenshi/veteran-model'
import { isRevotenshiVariant, veteran } from './revotenshi/config'
import { prepareVariant } from './revotenshi/variant-model'
import { kogobonEmperor } from './kogobon/emperor-config'
import { isGaldhand } from './galdhand/config'
import { prepareGaldhand, type HandPose } from './galdhand/model'
import { kogobonEmperorClips } from './kogobon/emperor-animation'
import { kogobonFundamentalsClips, usesKogobonFundamentals } from './kogobon/fundamentals'

type Parts = { config: MonsterData['parts'][number]; bone: Object3D; local: Vector3; center: Vector3 }
const ganmelGlow = new Color(0xd64032)
const emberGlow = new Color(0xd45414)
const monarchGlow = new Color(0xe82ca0)
const eyeGlow = new Color(0xe63a92)
const neutral: MonsterPose = [0,0,0,0,0,0,0]
const axes: number[][] = []
for (const x of [-1,0,1]) for (const y of [-1,0,1]) for (const z of [-1,0,1]) {
  if (x||y||z) axes.push([x,y,z])
}

function contactVertices(mesh: Mesh) {
  const positions=mesh.geometry.attributes.position
  const skin=mesh.geometry.attributes.skinIndex
  const weights=mesh.geometry.attributes.skinWeight
  const regions=new Map<number,{scores: number[]; indices: number[]}>()
  for (let i=0;i<positions.count;i++) {
    let joint=0
    if (skin && weights) {
      const values=[weights.getX(i),weights.getY(i),weights.getZ(i),weights.getW(i)]
      const slot=values.indexOf(Math.max(...values))
      joint=skin.getComponent(i,slot)
    }
    let region=regions.get(joint)
    if (!region) {
      region={scores:axes.map(()=>-Infinity),indices:axes.map(()=>i)}
      regions.set(joint,region)
    }
    const x=positions.getX(i), y=positions.getY(i), z=positions.getZ(i)
    axes.forEach(([dx,dy,dz],j) => {
      const score=x*dx+y*dy+z*dz
      if (score>region.scores[j]) { region.scores[j]=score; region.indices[j]=i }
    })
  }
  return [...new Set([...regions.values()].flatMap(region=>region.indices))]
}

export class MonsterModel {
  readonly root = new Group()
  readonly parts: Parts[]
  readonly details: { clips: string[]; bones: string[] }
  private readonly visual = new Group()
  private readonly mixer: AnimationMixer
  private readonly asset: Group
  private readonly actions = new Map<Motion, AnimationAction>()
  private current?: AnimationAction
  private readonly materials = new Map<MeshStandardMaterial, { color: Color; intensity: number; base:Color }>()
  private motion?: Motion
  private readonly emitters = new Map<string, Object3D>()
  private mantling = false
  private accentGlow = -1
  private flightOffset = 0
  private rigidIdle = 0
  private ghostRig?:GhostRig
  trackGhostHead(yaw:number){this.ghostRig?.track(yaw)}
  poseGhost(...args:Parameters<GhostRig['pose']>){this.ghostRig?.pose(...args);this.updateContact()}
  private wraithRig?: WraithRig
  private readonly makuaRig?:MakuaRig
  private readonly pouRig?:PouRig
  groundHeight?: (x:number,z:number)=>number
  private readonly kokko?: ReturnType<typeof prepareKokko>
  private readonly wyvern?: ReturnType<typeof prepareWyvern>
  private readonly hand?: ReturnType<typeof prepareGaldhand>
  private support: { mesh: Mesh; indices: number[] }[] = []
  private contact = new Vector3()

  static async loadAutumnPack(quality='high', data=mr4Momimomi) {
    const path=quality==='low'?'models/momimomi/autumn-mobile.glb':data.model
    const {scene}=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+path)
    const clips=autumnClips(scene)
    const motions=Object.fromEntries(clips.map(clip=>[clip.name,{clip:clip.name}]))
    // Clone before installing per-instance dissolve uniforms. SkeletonUtils shares vertex and texture storage.
    const instances=[scene,cloneSkeleton(scene) as Group,cloneSkeleton(scene) as Group]
    return instances.map((asset,i)=>{
      const reveal={value:1}, heat={value:0}, order={value:0}, tint=new Color(i===1?0xffbd58:i===2?0x9860c8:0xffffff)
      asset.traverse(node=>{
        if(!(node instanceof Mesh))return
        // Bake reveal order from the dominant weighted bone once on the shared geometry.
        const skin=node as SkinnedMesh
        if(skin.isSkinnedMesh&&!skin.geometry.hasAttribute('autumnOrder')){
          const joints=skin.geometry.getAttribute('skinIndex'),weights=skin.geometry.getAttribute('skinWeight')
          const position=skin.geometry.getAttribute('position'),stages=new Float32Array(joints.count*3)
          for(let v=0;v<joints.count;v++){
            let slot=0
            for(let k=1;k<4;k++)if(weights.getComponent(v,k)>weights.getComponent(v,slot))slot=k
            const name=skin.skeleton.bones[joints.getComponent(v,slot)].name
            const y=Math.max(0,Math.min(1,position.getY(v)/12.3)),arm=name.includes('Arm')
            const wing=name.startsWith('Wing'),head=name.startsWith('Head')||name.startsWith('Crown'),vortex=name.startsWith('Vortex')
            const hand=(name.startsWith('Lower')?2:0)+(name.includes('L',5)?1:0)
            stages[v*3]=(vortex?.02:wing?.8:arm?.57:head?.44:.25)+.15*y
            stages[v*3+1]=(vortex?.02:wing?.83:arm?.39+hand*.087:head?.75:.22)+.11*y
            stages[v*3+2]=(vortex?.02:wing?.82:arm?.65:head?.49:.29)+.12*y
          }
          skin.geometry.setAttribute('autumnOrder',new Float32BufferAttribute(stages,3))
        }
        const prepare=(base:MeshStandardMaterial)=>{
          const material=i?base.clone():base
          material.color.multiply(tint)
          if(i){material.transparent=true;material.opacity=.88;material.forceSinglePass=true}
          material.onBeforeCompile=shader=>{
            shader.uniforms.autumnReveal=reveal;shader.uniforms.autumnHeat=heat;shader.uniforms.autumnMode=order
            shader.vertexShader='attribute vec3 autumnOrder; uniform float autumnMode; varying float autumnY;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n autumnY=autumnMode<0.5?autumnOrder.x:autumnMode<1.5?autumnOrder.y:autumnMode<2.5?autumnOrder.z:1.0-position.y/12.3;')
            shader.fragmentShader='uniform float autumnReveal; uniform float autumnHeat; varying float autumnY;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
              float edge=autumnReveal-autumnY+0.022*sin(gl_FragCoord.x*.75)*sin(gl_FragCoord.y*.63);
              if(autumnReveal<1.0 && edge<0.0) discard;
              if(autumnReveal<1.0) diffuseColor.rgb+=vec3(.8,.21,.025)*(1.0-smoothstep(0.,.075,edge));
              diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.4,.43,.48),autumnHeat);`)
          }
          return material
        }
        node.material=Array.isArray(node.material)?node.material.map(prepare):prepare(node.material)
      })
      const model=new MonsterModel({...data,motions,name:i?'分身'+(i===1?'A':'B'):data.name},asset,clips)
      model.root.userData.autumn={reveal,heat,order}
      return model
    })
  }

  static async load(data: MonsterData) {
    if(isDarkFlare(data)) {
      const asset=await FlareModel.loadAsset()
      const bounds=new Box3().setFromObject(asset.scene)
      const rig=new Group()
      const height=bounds.max.y-bounds.min.y
      rig.scale.setScalar(2.45/height)
      asset.scene.position.y-=bounds.min.y
      rig.add(asset.scene)
      rig.traverse(node=>{
        if(!(node instanceof Mesh))return
        if(Array.isArray(node.material)) node.material=node.material.map(m=>m instanceof MeshStandardMaterial?darkFlareMaterial(m):m)
        else if(node.material instanceof MeshStandardMaterial) node.material=darkFlareMaterial(node.material)
      })
      return new MonsterModel(data,rig,asset.animations)
    }
    const loader = new GLTFLoader()
    if(data.meshopt) loader.setMeshoptDecoder(MeshoptDecoder)
    const asset = await loader.loadAsync(import.meta.env.BASE_URL + data.model)
    if(data.id==='utsumania-doll') asset.animations.push(new AnimationClip('idle',1,[]))
    if (data.id === kogobonEmperor.id) asset.animations.push(...kogobonEmperorClips())
    if (isTarunruVariant(data)) prepareStarfellSkin(asset.scene)
    if (isRevotenshiVariant(data)) prepareVariant(asset.scene,asset.animations)
    const drawMappings=new Map<Mesh['geometry'],{meshes?:number;primitives?:number}>()
    if(data.id===kabamagia.id)asset.scene.traverse(node=>{
      const map=asset.parser.associations.get(node)
      if(node instanceof Mesh&&map)drawMappings.set(node.geometry,map)
    })
    const rigidPivot = data.id === ganmel.id ? prepareGanmel(asset.scene) : undefined
    const hippo = data.id === kabamagia.id ? prepareKabamagia(asset.scene) : undefined
    const veteranScars=data.id===veteran.id?prepareVeteranModel(asset.scene,asset.animations):undefined
    const clips=usesKogobonFundamentals(data)?kogobonFundamentalsClips(asset.animations):asset.animations
    const model=new MonsterModel(data, asset.scene, clips, rigidPivot, hippo, veteranScars)
    // Kabamagia's stock rig creates skinned meshes around the same geometries.
    // Retain the original glTF mapping by geometry instead of by the replacement mesh name.
    model.drawDetail=retainDrawPositions(data.model,asset.scene,node=>{
      const original=drawMappings.get((node as Mesh).geometry)
      return original??asset.parser.associations.get(node)
    })
    return model
  }

  static async loadPouPack(data=dosPou) {
    const asset=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+dosPou.model)
    const boss=new MonsterModel(data,asset.scene.clone(),[])
    // Share the escorts’ geometry and textures. Only the parent can tint its face.
    const escorts=[new MonsterModel(pou,asset.scene,[])]
    for(let i=1;i<4;i++) escorts.push(new MonsterModel(pou,asset.scene.clone(),[]))
    return {boss,escorts}
  }

  private constructor(readonly data: MonsterData, asset: Group, clips: AnimationClip[], private readonly rigidPivot?: Group, private readonly hippo?: ReturnType<typeof prepareKabamagia>, readonly veteranScars?: (on:boolean)=>void) {
    this.asset=asset
    if(isMascute(data))this.ghostRig=new GhostRig(asset,clips)
    if(isMakuaPenguin(data))this.makuaRig=new MakuaRig(asset,clips)
    if(isDosPou(data) || data.id===pou.id) this.pouRig=new PouRig(asset,isDosPou(data))
    if (isGaldhand(data)) this.hand = prepareGaldhand(asset)
    if (isDokudoku(data)) this.kokko=prepareKokko(asset)
    if (data.id === manbunwaldo.id) this.wyvern = prepareWyvern(asset)
    this.root.add(this.visual)
    this.visual.add(asset)
    this.visual.scale.setScalar(data.scale)
    this.visual.position.y=data.footOffset*data.scale
    this.visual.rotation.y = data.yawOffset
    if(data.rigidMeshes && !data.meshopt) batchRigidMeshes(asset,clips,this.hand?.pivots)
    if(this.pouRig && data.id===pou.id && !asset.userData.pouBatched) {
      batchRigidMeshes(asset,[],this.pouRig.pivots)
      asset.userData.pouBatched=true
    }
    const bones: string[] = []
    asset.traverse(object => {
      if (object instanceof Mesh) {
        if(data.id!==mr4Momimomi.id && !this.ghostRig && !this.wyvern && (!data.rigidMeshes || data.groundRigid || data.flightFloorContact!==undefined)) this.support.push({mesh:object,indices:contactVertices(object)})
        object.castShadow = data.id!==mr4Momimomi.id && !this.kokko && !this.ghostRig && !data.id.startsWith('utsumania') && data.id!==pou.id && (!data.rigidMeshes || !!this.hand)
        object.receiveShadow = false
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          if (material instanceof MeshStandardMaterial && !this.materials.has(material)) {
            this.materials.set(material,{ color: material.emissive.clone(), intensity: material.emissiveIntensity, base:material.color.clone() })
          }
        }
        // Animated skin bounds may exceed the rest mesh.
        if ((object as SkinnedMesh).isSkinnedMesh) object.frustumCulled = false
      }
      if (object.type === 'Bone') bones.push(object.name)
      if (object.name==='MuzzleL' || object.name==='MuzzleR' || object.name==='Wing' || data.emitters?.includes(object.name)) this.emitters.set(object.name,object)
    })
    this.details = { clips: clips.map(c => c.name), bones }
    const bone = (name: string) => {
      const object = asset.getObjectByName(name)
      if (!object) throw new Error(`GLBにボーン「${name}」がありません`)
      return object
    }
    this.parts = data.parts.map(config => ({ config, bone: bone(config.bone), local: new Vector3(...config.offset), center: new Vector3() }))
    this.mixer = new AnimationMixer(asset)
    const create = (name: Motion, poses: readonly MonsterPose[]) => {
      const time = poses.map((_,i) => i/(poses.length-1))
      const rig = data.rig!
      const root = bone(rig.root)
      const q = new Quaternion(), e = new Euler()
      const rotate = (key: string, getEuler: (p: MonsterPose) => Euler) => new QuaternionKeyframeTrack(
        key+'.quaternion', time, poses.flatMap(p => q.setFromEuler(getEuler(p)).toArray()))
      return new AnimationClip(name, 1, [
        rotate(rig.root,p => e.set(p[0],p[1],p[2])),
        rotate(rig.head,p => e.set(-p[0]*.24,-p[1]*.25,0)),
        rotate(rig.leftArm,p => e.set(p[4],0,-.28*Math.abs(p[4]))),
        rotate(rig.rightArm,p => e.set(p[5],0,.28*Math.abs(p[5]))),
        rotate(rig.leftLeg,p => e.set(p[6],0,0)),
        rotate(rig.rightLeg,p => e.set(-p[6],0,0)),
        new VectorKeyframeTrack(rig.root+'.position',time,poses.flatMap(p => [root.position.x,root.position.y+p[3],root.position.z])),
      ])
    }
    const custom = data.rig ? {
      spinPrep: create('spinPrep',[neutral,[.06,-.24,.12,-.04,-.43,-.18,.24],[.15,-.72,.23,-.14,-.76,.25,.18]]),
      leapPrep: create('leapPrep',[neutral,[.14,0,0,-.10,.24,.24,.20],[.34,0,0,-.26,.42,.42,.40],[.30,0,0,-.21,.36,.36,.38]]),
      turn: create('turn',[neutral,[.03,.25,-.09,.05,-.15,.18,.22],[.03,-.17,.09,.04,.15,-.18,-.22],neutral]),
      hit: create('hit',[neutral,[-.29,0,.17,.05,.13,.18,0],neutral]),
      stagger: create('stagger',[neutral,[-.33,.19,-.19,.04,-.37,-.13,.24],[.28,-.21,.15,-.12,.26,.52,-.27],neutral]),
      fall: create('fall',[neutral,[.25,0,.36,-.08,-.23,.51,.14],[.22,0,1.44,-.14,-.38,.42,.26],[.19,0,1.43,-.14,-.36,.41,.24],[.20,0,1.43,-.14,-.37,.41,.26],[.16,0,.48,-.22,.25,-.23,.18],neutral]),
      special: create('special',[neutral,[.37,0,0,-.22,-.38,-.38,.3],[-.58,0,0,.28,-1.25,-1.25,0],[.58,0,0,-.24,-.55,-.55,0],[.27,0,.05,-.12,-.23,-.42,0],neutral]),
    } : {}
    for (const motion of Object.keys(data.motions) as Motion[]) {
      const entry = data.motions[motion]!
      const clip = AnimationClip.findByName(clips,entry.clip)
      if (!clip) throw new Error(`GLBにクリップ「${entry.clip}」がありません`)
      // Walk, run and rush can share source data but must remain distinct actions.
      this.actions.set(motion,this.mixer.clipAction(data.id===mr4Momimomi.id?clip:clip.clone()))
    }
    for (const [name,clip] of Object.entries(custom)) {
      if (!this.actions.has(name as Motion)) this.actions.set(name as Motion,this.mixer.clipAction(clip))
    }
    if (data.rig && data.extraPoses) {
      for (const [name,poses] of Object.entries(data.extraPoses)) {
        const motion=name as Motion
        this.actions.set(motion,this.mixer.clipAction(create(motion,poses)))
      }
    }
    this.animate('idle',0)
  }

  emitter(name: string, target: Vector3) {
    return (this.emitters.get(name) ?? this.root).getWorldPosition(target)
  }

  setFlightOffset(lift: number) {
    this.flightOffset=lift
    this.visual.position.y=this.data.footOffset*this.data.scale+lift
  }

  posePou(beat:PouBeat,phase:number,dt:number,time:number,travel:number,steer:number,hot=false) {
    this.pouRig?.pose(beat,phase,dt,time,travel,this.data.scale,steer,hot)
    this.updateContact(0)
  }

  poseWraith(dt:number, pose:WraithPose) {
    this.wraithRig??=new WraithRig(this.asset)
    this.wraithRig.restore()
    this.visual.rotation.set(pose[0],this.data.yawOffset+pose[3],pose[1],'YXZ')
    this.setFlightOffset(pose[2])
    this.animate('idle',dt)
    this.wraithRig.apply(pose)
    this.updateContact()
  }

  setAccentGlow(strength:number) {
    if(strength===this.accentGlow) return
    this.accentGlow=strength
    for(const [material,original] of this.materials) {
      if(!/^(Jade blade|Violet crown enamel|Crown cabochon|Sage feather keratin)/.test(material.name)) continue
      material.emissive.copy(original.color).lerp(monarchGlow,strength)
      material.emissiveIntensity=original.intensity+strength*.39
    }
  }

  setEmberGlow(strength: number) {
    for (const [material,original] of this.materials) {
      if (!/^(Oxidized crimson armor|Heat-tempered copper ridge|Coal and ember plumage)/.test(material.name)) continue
      material.emissive.copy(original.color).lerp(emberGlow,strength)
      material.emissiveIntensity=original.intensity+strength*.14
    }
  }

  setEyeGlow(strength: number, spread: boolean) {
    this.mantling=spread
    for (const [material,original] of this.materials) {
      if (!material.name.startsWith('Amber iris')) continue
      material.emissive.copy(original.color).lerp(eyeGlow,strength)
      material.emissiveIntensity=original.intensity
    }
  }

  private drawDetail?:ReturnType<typeof retainDrawPositions>
  setMinimumDetail(minimum:boolean) { this.drawDetail?.use(minimum) }

  dispose(sharedOwner=true,disposeMaterials=true) {
    this.drawDetail?.dispose()
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.asset)
    const textures=new Set<Texture>()
    const skeletons=new Set<SkinnedMesh['skeleton']>()
    const geometries=new Set<Mesh['geometry']>()
    this.asset.traverse(node=>{
      if(node instanceof Mesh) {
        geometries.add(node.geometry)
        if((node as SkinnedMesh).isSkinnedMesh)skeletons.add((node as SkinnedMesh).skeleton)
      }
    })
    for(const skeleton of skeletons)skeleton.dispose()
    if(sharedOwner) for(const geometry of geometries) geometry.dispose()
    for(const material of this.materials.keys()) {
      for(const property of Object.values(material)) if(property instanceof Texture) textures.add(property)
      if (material.userData.wyvernEmissive instanceof Texture) textures.add(material.userData.wyvernEmissive)
      if(disposeMaterials)material.dispose()
    }
    if(sharedOwner) for(const texture of textures) {
      if(typeof ImageBitmap!=='undefined' && texture.image instanceof ImageBitmap) texture.image.close()
      texture.dispose()
    }
  }

  motionClip(motion: Motion) { return this.actions.get(motion)?.getClip() }
  duration(motion: Motion) { return this.actions.get(motion)?.getClip().duration ?? 1 }

  setEnraged(value: boolean) {
    if(this.data.id==='utsumania') {
      for(const [material,original] of this.materials) {
        material.color.copy(original.base)
        material.emissive.copy(original.color)
        if(value) {
          material.color.multiply(new Color(0xff776a))
          material.emissive.lerp(new Color(0x8c1524),.38)
        }
      }
    }
    if (this.wyvern) {
      for (const [material, original] of this.materials) {
        const blade = material.name.startsWith('06 ')
        material.color.copy(original.base)
        material.emissive.copy(original.color)
        material.emissiveIntensity = original.intensity
        if (value) {
          material.color.lerp(new Color(0x90cdff), blade ? .86 : .64)
          material.emissive.setHex(blade ? 0xa9e7ff : 0x3d8ec8)
          material.emissiveIntensity = blade ? 1.8 : .37
          if (material.emissiveMap) {
            material.userData.wyvernEmissive = material.emissiveMap
            material.emissiveMap = null
            material.needsUpdate = true
          }
        } else if (material.userData.wyvernEmissive) {
          material.emissiveMap = material.userData.wyvernEmissive
          material.needsUpdate = true
        }
      }
    }
    if (this.rigidPivot) {
      for (const [material, original] of this.materials) {
        if (!material.name.startsWith('Head |')) continue
        material.color.copy(original.base)
        material.emissive.copy(original.color)
        material.emissiveIntensity = original.intensity
        if (value) {
          material.color.lerp(ganmelGlow, .45)
          material.emissive.lerp(ganmelGlow, .44)
          material.emissiveIntensity = .38
        }
      }
    }
    if(this.data.id==='kouper-toiper') {
      for(const [material,original] of this.materials) {
        if(!/tissue|paper|cellulose|kraft/i.test(material.name)) continue
        material.color.copy(original.base)
        material.emissive.copy(original.color)
        material.emissiveIntensity=original.intensity
        if(value) {
          material.color.multiply(new Color(0xff594d))
          material.emissive.setHex(0x921905)
          material.emissiveIntensity=.29
        }
      }
    }
    if (isRevotenshiVariant(this.data)) {
      for (const [material] of this.materials) if (material.name === 'Copper wing lining') material.emissive.set(value ? 0xde580c : 0x281005)
    }
    if (!this.data.rig) return
    for (const [material,original] of this.materials) {
      material.emissive.copy(original.color)
      if (value) material.emissive.lerp(new Color(0xa52c0b),.78)
      material.emissiveIntensity = value ? Math.max(.39,original.intensity*.85) : original.intensity
    }
  }

  poseGaldhand(pose: HandPose) {
    this.hand?.pose(pose)
    this.updateContact(pose.lift ?? 0)
  }

  glowGaldhand(signal: number, charge: number, cracks: number) { this.hand?.glow(signal,charge,cracks) }

  poseKabamagia(pose: HippoPose) {
    this.hippo?.pose(pose)
    this.updateContact(0)
  }

  glowKabamagia(power: number, enraged: boolean) { this.hippo?.glow(power, enraged) }

  setWyvernShadow(detailed: boolean) {
    if (!this.wyvern) return
    this.asset.traverse(node => {
      if (node instanceof Mesh) node.castShadow = detailed
    })
  }

  poseKokko(time:number, pose:KokkoPose, lift:number) {
    this.setFlightOffset(lift)
    this.kokko?.(time,pose)
    this.updateContact()
  }

  glowKokko(color:number, amount:number) {
    for(const [material,original] of this.materials) {
      if(!/mushroom|amethyst|dorsal|horn|plume/i.test(material.name)) continue
      material.emissive.setHex(color).lerp(original.color,1-amount)
      material.emissiveIntensity=original.intensity+amount*1.03
    }
  }

  poseWyvern(pose: WyvernPose) {
    this.wyvern?.(pose)
    this.updateContact()
  }

  poseMakua(pose:MakuaPose) {
    this.makuaRig?.pose(pose)
    this.setFlightOffset(pose.lift)
    this.updateContact()
  }

  animate(motion: Motion, dt: number, progress?: number, afterSample?:()=>void) {
    if(this.kokko){this.rigidIdle=dt===0?0:this.rigidIdle+dt;this.poseKokko(this.rigidIdle,{},0);return}
    if(this.ghostRig){this.poseGhost('idle',0,0,false,0,0,20,0);return}
    if(this.makuaRig){ this.poseMakua({motion:'idle',t:0,age:0,demon:0,lift:0});return }
    if(this.pouRig) { this.posePou('idle',0,dt,0,0,0); return }
    if (this.hand) {
      this.poseGaldhand({ lift: .36 })
      return
    }
    if (this.wyvern) {
      this.rigidIdle = dt === 0 ? 0 : this.rigidIdle + dt
      this.poseWyvern({ time: this.rigidIdle })
      return
    }
    if (this.hippo) {
      this.rigidIdle = dt === 0 ? 0 : this.rigidIdle + dt
      this.poseKabamagia({ crouch: Math.sin(this.rigidIdle * 3.4) * .031, head: .022 * Math.sin(this.rigidIdle * 2) })
      return
    }
    if (this.rigidPivot) {
      this.rigidIdle = dt === 0 ? 0 : this.rigidIdle + dt
      this.poseRigid(.035 * Math.sin(this.rigidIdle * 3.6), 0, 0, 0, 1)
      return
    }
    const action = this.actions.get(motion) ?? this.actions.get('idle')!
    if (this.motion !== motion) {
      const previous = this.current
      action.reset().setEffectiveWeight(1)
      action.setLoop(progress === undefined ? LoopRepeat : LoopOnce, progress === undefined ? Infinity : 1)
      action.clampWhenFinished = true
      action.play()
      if (previous && previous !== action) action.crossFadeFrom(previous, motion === 'defeat' ? .16 : .12, false)
      this.current = action
      this.motion = motion
    }
    action.paused = progress !== undefined
    if (progress !== undefined) action.time = Math.min(action.getClip().duration - .0001, progress * action.getClip().duration)
    else action.timeScale = this.data.motions[motion]?.speed ?? 1
    this.mixer.update(dt)
    afterSample?.()
    if(this.data.groundRigid) {
      const wing=this.emitters.get('Wing')!
      // Every clip supplies a wing track. Apply the rage stance to the sampled pose.
      if(this.mantling && motion!=='defeat') wing.rotateY(-.19)
    }
    this.updateContact()
  }

  poseRigid(pitch: number, yaw: number, bank: number, lift: number, footPivot: number) {
    const pivot = this.rigidPivot!
    pivot.rotation.set(pitch, yaw, bank, 'YXZ')
    pivot.position.set(0, pivotHeight * footPivot, 0).applyQuaternion(pivot.quaternion)
    this.updateContact(lift)
  }

  private updateContact(rigidLift?: number) {
    this.root.updateMatrixWorld(true)
    // Sparse extremal vertices give the floor contact of each animated stance,
    // including the original Defeat clip, whose unadjusted body crosses the floor.
    let lowest=Infinity
    const terrain=this.groundHeight
    if(this.data.flightFloorContact===undefined || this.flightOffset<this.data.flightFloorContact) {
      for (const {mesh,indices} of this.support) for (const index of indices) {
        const position=mesh.getVertexPosition(index,this.contact).applyMatrix4(mesh.matrixWorld)
        lowest=Math.min(lowest,position.y-(terrain?.(position.x,position.z)??this.root.position.y))
      }
    }
    const base=this.data.footOffset*this.data.scale+this.flightOffset
    const contact=this.visual.position.y-lowest
    const grounded=rigidLift!==undefined ? contact+rigidLift : this.data.groundRigid ? contact : Math.max(base,contact-.018)
    if (Math.abs(grounded-this.visual.position.y)>.0015) {
      this.visual.position.y=grounded
      this.root.updateMatrixWorld(true)
    }
    for (const part of this.parts) part.center.copy(part.local).applyMatrix4(part.bone.matrixWorld)
  }
}
