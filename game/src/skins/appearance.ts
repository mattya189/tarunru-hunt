import { AnimationMixer, Color, LoopOnce, Mesh, MeshStandardMaterial, SRGBColorSpace, TextureLoader, type Group, type Object3D, type AnimationAction, type AnimationClip, type Texture, type SkinnedMesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadGameModel } from '../battle-assets'
import { assetUrl } from '../content/asset-url'
import { releaseRenderTrees } from '../release-render-tree'
import type { Appearance } from './catalog'

type Target=(name?:string)=>Object3D|undefined
// Only render objects belong here. The actor's hit volumes, movement and timers are private to Battle.
export class SkinAppearance{
  private cleanup:Array<()=>void>=[]
  private actions=new Map<string,AnimationAction>()
  private events=new Map<string,Array<(volume:number)=>void>>()
  private effects:Array<{root:Object3D;event:string}>=[]
  private last=''
  private lastProgress=0
  private constructor(){}
  static async attach(spec:Appearance,target:Target,signal?:AbortSignal){
    const instance=new SkinAppearance()
    try{
      // Snapshot the base meshes before attaching replacement parts.
      const original=new Set<Mesh>()
      target()?.traverse(node=>{if(node instanceof Mesh)original.add(node)})
      const materialCopies=new Map<MeshStandardMaterial,MeshStandardMaterial>()
      let visualRoot:Group|undefined
      const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      for(const layer of spec.layers){
        signal?.throwIfAborted()
        const mount=target(layer.target??(layer.slot==='weapon'?'weapon':undefined))
        if(!mount)throw Error('Unknown skin attachment '+layer.target)
        const path=layer.path
        if(layer.slot==='palette'||layer.slot==='material'||layer.slot==='texture'){
          let texture:Texture|undefined
          if(layer.slot==='texture'){
            texture=await new TextureLoader().loadAsync(assetUrl(path!))
            texture.colorSpace=SRGBColorSpace;texture.flipY=false
            instance.cleanup.push(()=>texture!.dispose())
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
          const event=layer.event??'swing'
          const callbacks=instance.events.get(event)??[]
          callbacks.push(volume=>{media.volume=volume;media.currentTime=0;void media.play().catch(error=>console.warn('Skin audio',path,error))})
          instance.events.set(event,callbacks)
          instance.cleanup.push(()=>{media.pause();media.removeAttribute('src');media.load()})
        }else{
          const asset=await loadGameModel(path!,loader),root=asset.scene
          instance.cleanup.push(()=>{
            const skeletons=new Set<SkinnedMesh['skeleton']>()
            root.traverse(node=>{const mesh=node as SkinnedMesh;if(mesh.isSkinnedMesh)skeletons.add(mesh.skeleton)})
            for(const skeleton of skeletons)skeleton.dispose()
            releaseRenderTrees([root])
          })
          if(layer.slot==='motion'){
            const clip=asset.animations.find(a=>a.name===layer.clip)
            if(!clip)throw Error('Missing skin clip '+layer.clip)
            // Bind only to an independent visual model. Gameplay bones may drive hit tests.
            if(!visualRoot)throw Error('A visual model must precede the motion layer')
            instance.addClip(visualRoot,clip,layer.event!)
            continue
          }
          if(['model','outfit','weapon'].includes(layer.slot)){
            mount.traverse(node=>{
              if(!(node instanceof Mesh)||!original.has(node))return
              const mask=node.layers.mask;node.layers.disable(0)
              instance.cleanup.push(()=>{node.layers.mask=mask})
            })
            visualRoot=root
          }else{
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
  private addClip(root:Group,clip:AnimationClip,event:string){
    const mixer=new AnimationMixer(root),action=mixer.clipAction(clip)
    action.setLoop(LoopOnce,1);action.clampWhenFinished=true
    this.actions.set(event,action)
    this.cleanup.push(()=>{mixer.stopAllAction();mixer.uncacheRoot(root)})
  }
  sample(event:string,phase:number,volume=1){
    const start=event!==this.last||phase+.05<this.lastProgress
    if(start){
      this.actions.get(this.last)?.stop()
      this.actions.get(event)?.reset().play()
      for(const callback of this.events.get(event)??[])callback(volume)
      for(const fx of this.effects)fx.root.visible=fx.event===event
    }
    const action=this.actions.get(event)
    if(action){
      action.time=Math.max(0,Math.min(action.getClip().duration,phase))
      action.getMixer().update(0)
    }
    this.last=event;this.lastProgress=phase
  }
  dispose(){for(const undo of this.cleanup.reverse())undo();this.cleanup=[];this.events.clear();this.actions.clear();this.effects=[]}
}
