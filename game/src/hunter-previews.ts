import {
  Box3, DirectionalLight, Group, HemisphereLight, Mesh, Object3D,
  OrthographicCamera, Scene, Vector3, WebGLRenderer,
} from 'three'
import { FlareModel } from './flare/model'
import { HunterModel } from './hunter'
import { hunterSkins } from './hunter-skins'
import { NaganotamaModel } from './naganotama/visuals'
import type { HunterId } from './rankings'
import { ReaperModel } from './reaper/model'
import { TachiModel } from './tachi/model'

const edge=192
type Actor={root:Object3D; pose:(dt:number)=>void}
type Preview={pivot:Group; extent:number; clock:number; revision:number}
type Tile={canvas:HTMLCanvasElement; context:CanvasRenderingContext2D; active:boolean; shown?:number; preview?:Preview}

async function makeActor(id:HunterId, skinId:string, refresh:()=>void):Promise<Actor> {
  if(id==='flare'){
    const actor=await FlareModel.load(true)
    actor.setDarkSkin(skinId==='dark-flare')
    return {root:actor.root,pose:dt=>actor.pose('Idle',dt)}
  }
  if(id==='tachi'){
    const actor=await TachiModel.load()
    return {root:actor.root,pose:dt=>actor.pose('Select',dt,0,10)}
  }
  if(id==='naganotama'){
    const actor=new NaganotamaModel(refresh)
    return {root:actor.root,pose:dt=>actor.pose(dt,'float',0,0)}
  }
  const actor=new HunterModel()
  if(id==='greatsword') await actor.equipSkin(hunterSkins.find(s=>s.hunterId===id && s.id===skinId))
  if(id==='reaper') actor.equipReaper(await ReaperModel.load())
  if(id==='prankster') actor.equipPrankster(true)
  if(id==='mimic'){actor.equipMimic(true);actor.showSword(false)}
  if(id==='sniper'){await actor.prepareSniper();actor.equipSniper(true)}
  return {root:actor.root,pose:dt=>actor.pose('idle',0,dt,0,0)}
}

async function makePreview(id:HunterId,skin:string){
  const preview:Preview={pivot:new Group(),extent:1,clock:0,revision:0}
  const actor=await makeActor(id,skin,()=>preview.revision++)
  actor.pose(0)
  actor.root.updateMatrixWorld(true)
  const bounds=new Box3()
  actor.root.traverseVisible(node=>{
    if(node instanceof Mesh && !('count' in node && node.count===0))
      bounds.union(new Box3().setFromObject(node))
  })
  const center=bounds.getCenter(new Vector3())
  actor.root.position.sub(center)
  preview.pivot.add(actor.root)
  const size=bounds.getSize(new Vector3())
  const angle=.30
  const width=size.x*Math.cos(angle)+size.z*Math.sin(angle)
  preview.extent=.57*Math.max(width,size.y+size.z*.13,.1)
  return preview
}

// Keep one small GL surface for the entire roster, with normal DOM buttons for
// focus, scrolling and touch. Only the highlighted model needs continuous draws.
export class HunterPreviews {
  private renderer?:WebGLRenderer
  private scene?:Scene
  private camera?:OrthographicCamera
  private readonly cache=new Map<string,Promise<Preview>>()
  private tiles:Tile[]=[]
  private frame=0
  private last=0
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)')

  show(roster:HTMLElement){
    this.close()
    try {
      if(!this.renderer){
        const renderer=new WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})
        renderer.setSize(edge,edge,false)
        renderer.domElement.addEventListener('webglcontextrestored',()=>{
          for(const tile of this.tiles)tile.shown=undefined
        })
        const scene=new Scene()
        scene.add(new HemisphereLight(0xfff5e6,0x7b897d,2))
        const key=new DirectionalLight(0xffefd8,2.4)
        key.position.set(-3,4,5)
        const rim=new DirectionalLight(0xc7e2ff,1.35)
        rim.position.set(3,1,-3)
        scene.add(key,rim)
        const camera=new OrthographicCamera(-1,1,1,-1,.1,30)
        camera.position.set(0,1.1,8)
        camera.lookAt(0,0,0)
        this.scene=scene;this.camera=camera;this.renderer=renderer
      }
    } catch {
      for(const canvas of roster.querySelectorAll('canvas'))canvas.dataset.modelState='error'
      return
    }
    for(const card of roster.querySelectorAll<HTMLButtonElement>('[data-hunter]')){
      const canvas=card.querySelector('canvas')!
      const context=canvas.getContext('2d')!
      const tile:Tile={canvas,context,active:card.getAttribute('aria-pressed')==='true'}
      this.tiles.push(tile)
      const id=card.dataset.hunter as HunterId
      const skin=canvas.dataset.modelSkin!
      const key=id+'/'+skin
      let pending=this.cache.get(key)
      if(!pending){
        pending=makePreview(id,skin).catch(error=>{this.cache.delete(key);throw error})
        this.cache.set(key,pending)
      }
      void pending.then(preview=>{tile.preview=preview},()=>{
        canvas.dataset.modelState='error'
      })
    }
    this.frame=requestAnimationFrame(this.tick)
  }

  close(){
    cancelAnimationFrame(this.frame)
    this.tiles=[]
    this.last=0
  }

  private tick=(now:number)=>{
    this.frame=requestAnimationFrame(this.tick)
    if(document.hidden || now-this.last<48)return
    const dt=Math.min(.05,(now-this.last)/1000)
    this.last=now
    const renderer=this.renderer!,scene=this.scene!,camera=this.camera!
    if(renderer.getContext().isContextLost())return
    for(const tile of this.tiles){
      const p=tile.preview
      if(!p)continue
      const animate=tile.active && !this.reduced.matches
      if(!animate && tile.shown===p.revision)continue
      if(animate)p.clock+=dt
      p.pivot.rotation.y=.16+Math.sin(p.clock*1.35)*.14
      camera.zoom=1/p.extent
      camera.updateProjectionMatrix()
      scene.add(p.pivot)
      renderer.render(scene,camera)
      scene.remove(p.pivot)
      tile.context.clearRect(0,0,edge,edge)
      tile.context.drawImage(renderer.domElement,0,0)
      tile.shown=p.revision
      tile.canvas.dataset.modelState='ready'
    }
  }
}
