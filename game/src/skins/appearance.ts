import { AnimationMixer, Color, LoopOnce, Mesh, MeshStandardMaterial, type Object3D, type AnimationAction, type AnimationClip, type Texture, type SkinnedMesh } from 'three'
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadGameModel } from '../battle-assets'
import { acquireSkinTexture } from './texture'
import { assetUrl } from '../content/asset-url'
import { releaseRenderTrees } from '../release-render-tree'
import type { Appearance } from './catalog'

type Target=(name?:string)=>Object3D|undefined
// Only render objects belong here. The actor's hit volumes, movement and timers are private to Battle.
export class SkinAppearance{
  private cleanup:Array<()=>void>=[]
  private actions=new Map<string,AnimationAction[]>()
  private events=new Map<string,Array<(volume:number)=>void>>()
  private effects:Array<{root:Object3D;event:string}>=[]
  private motionDisplays=new Map<Object3D,{active:Set<string>;masks:Array<[Mesh,number]>}>()
  private last=''
  private lastProgress=0
  private constructor(){}
  static async attach(spec:Appearance,target:Target,signal?:AbortSignal){
    const instance=new SkinAppearance()
    try{
      // Snapshot the base meshes before attaching replacement parts.
      const original=new Set<Mesh>()
      target()?.traverse(node=>{if(node instanceof Mesh)original.add(node)})
      const visuals=new Map<Object3D,Object3D>()
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      for(const layer of spec.layers){
        signal?.throwIfAborted()
        const mount=target(layer.target??(layer.slot==='weapon'?'weapon':undefined))
        if(!mount)throw Error('Unknown skin attachment '+layer.target)
        const path=layer.path
        if(layer.slot==='palette'||layer.slot==='material'||layer.slot==='texture'){
          const materialCopies=new Map<MeshStandardMaterial,MeshStandardMaterial>()
          let texture:Texture|undefined
          if(layer.slot==='texture'){
            const lease=await acquireSkinTexture(path!)
            texture=lease.texture
            instance.cleanup.push(lease.release)
            signal?.throwIfAborted()
          }
          mount.traverse(node=>{
            if(!(node instanceof Mesh))return
            const previous=node.material
            const copy=(material:MeshStandardMaterial)=>{
              if(!material.isMeshStandardMaterial)return material
              let clone=materialCopies.get(material)
              if(!clone){
                clone=material.clone()
                materialCopies.set(material,clone);materialCopies.set(clone,clone)
                const owned=clone
                instance.cleanup.push(()=>owned.dispose())
              }
              if(texture)clone.map=texture
              if(layer.color)clone.color.copy(new Color(layer.color))
              clone.needsUpdate=true
              return clone
            }
            node.material=Array.isArray(previous)?previous.map(copy):copy(previous)
            instance.cleanup.push(()=>{node.material=previous})
          })
        }else if(layer.slot==='voice'||layer.slot==='sound'){
          const media=new Audio(assetUrl(path!));media.preload='auto'
          let retried=false
          const retry=()=>{
            console.warn('Skin audio load',path,media.error?.code)
            if(!retried){retried=true;media.load()}
          }
          media.addEventListener('error',retry)
          const event=layer.event??'swing'
          const callbacks=instance.events.get(event)??[]
          callbacks.push(volume=>{media.volume=volume;media.currentTime=0;void media.play().catch(error=>console.warn('Skin audio',path,error))})
          instance.events.set(event,callbacks)
          instance.cleanup.push(()=>{media.removeEventListener('error',retry);media.pause();media.removeAttribute('src');media.load()})
        }else{
          const asset=await loadGameModel(path!,loader),root=asset.scene
          instance.cleanup.push(()=>releaseRenderTrees([root]))
          if(layer.slot==='motion'){
            const clip=asset.animations.find(a=>a.name===layer.clip)
            if(!clip)throw Error('Missing skin clip '+layer.clip)
            // Bind only to an independent visual model. Gameplay bones may drive hit tests.
            let visual=visuals.get(mount)
            if(!visual){
              visual=cloneRig(mount)
              visual.position.set(0,0,0);visual.quaternion.identity();visual.scale.setScalar(1)
              const clone=visual
              const masks:Array<[Mesh,number]>=[]
              mount.traverse(node=>{if(node instanceof Mesh)masks.push([node,node.layers.mask])})
              clone.visible=false
              mount.add(clone);visuals.set(mount,clone)
              const active=new Set<string>()
              instance.motionDisplays.set(clone,{active,masks})
              instance.cleanup.push(()=>{
                clone.removeFromParent()
                for(const [mesh,mask] of masks)mesh.layers.mask=mask
                clone.traverse(node=>{const mesh=node as SkinnedMesh;if(mesh.isSkinnedMesh)mesh.skeleton.dispose()})
              })
            }
            instance.motionDisplays.get(visual)?.active.add(layer.event!)
            instance.addClip(visual,clip,layer.event!)
            continue
          }
          if(['model','outfit','weapon'].includes(layer.slot)){
            mount.traverse(node=>{
              if(!(node instanceof Mesh)||!original.has(node))return
              const mask=node.layers.mask;node.layers.disable(0)
              instance.cleanup.push(()=>{node.layers.mask=mask})
            })
            visuals.set(mount,root)
          }else{
            // Draw decorative passes before gameplay warnings, without writing to their depth buffer.
            root.traverse(node=>{
              if(!(node instanceof Mesh))return
              node.renderOrder=-1
              for(const material of Array.isArray(node.material)?node.material:[node.material]){
                material.transparent=true;material.depthWrite=false
              }
            })
            root.visible=false
            const event=layer.event??(layer.slot==='effect'?'swing':layer.slot)
            instance.effects.push({root,event})
            if(asset.animations[0])instance.addClip(root,asset.animations[0],event)
          }
          mount.add(root)
        }
      }
      signal?.throwIfAborted()
      return instance
    }catch(error){instance.dispose();throw error}
  }
  private addClip(root:Object3D,clip:AnimationClip,event:string){
    const mixer=new AnimationMixer(root),action=mixer.clipAction(clip)
    action.setLoop(LoopOnce,1);action.clampWhenFinished=true
    const actions=this.actions.get(event)??[]
    actions.push(action);this.actions.set(event,actions)
    this.cleanup.push(()=>{mixer.stopAllAction();mixer.uncacheRoot(root)})
  }
  sample(event:string,phase:number,volume=1){
    const start=event!==this.last||phase+.05<this.lastProgress
    if(start){
      for(const [clone,{active,masks}] of this.motionDisplays){
        clone.visible=active.has(event)
        for(const [mesh,mask] of masks)mesh.layers.mask=clone.visible?mask&~1:mask
      }
      for(const action of this.actions.get(this.last)??[])action.stop()
      for(const action of this.actions.get(event)??[])action.reset().play()
      for(const callback of this.events.get(event)??[])callback(volume)
      for(const fx of this.effects)fx.root.visible=fx.event===event
    }
    for(const action of this.actions.get(event)??[]){
      action.time=Math.max(0,Math.min(action.getClip().duration,phase))
      action.getMixer().update(0)
    }
    this.last=event;this.lastProgress=phase
  }
  dispose(){for(const undo of this.cleanup.reverse())undo();this.cleanup=[];this.events.clear();this.actions.clear();this.motionDisplays.clear();this.effects=[]}
}
