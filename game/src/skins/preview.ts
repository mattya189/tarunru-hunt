import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type Object3D } from 'three'
import { HunterModel } from '../hunter'
import { hunterSkins } from '../hunter-skins'
import { releaseRenderTrees } from '../release-render-tree'
import { SkinAppearance } from './appearance'
import type { Appearance } from './catalog'

// Only the selected card owns a preview. A cancelled decode disposes its own scene.
export async function previewSkin(canvas:HTMLCanvasElement,owner:string,spec:Appearance,signal:AbortSignal){
  const hunter=new HunterModel(),root=hunter.root,scene=new Scene()
  let appearance:SkinAppearance|undefined,renderer:WebGLRenderer|undefined
  let disposePalette:(()=>void)|undefined
  function dispose(){
    appearance?.dispose();disposePalette?.()
    releaseRenderTrees([root]);renderer?.dispose();renderer?.forceContextLoss()
  }
  try{
    if(owner==='flare'){
      const {FlareModel}=await import('../flare/model')
      const model=await FlareModel.load(false)
      hunter.showSword(false);model.setDarkSkin(spec.legacy==='dark-flare');root.add(model.root)
      disposePalette=()=>model.disposePalette()
    }else if(owner==='reaper'){
      const {ReaperModel}=await import('../reaper/model')
      hunter.equipReaper(await ReaperModel.load())
    }else if(owner==='sniper'){await hunter.prepareSniper();hunter.equipSniper(true)}
    else if(owner==='tachi'){await hunter.prepareTachi();hunter.tachiModel!.root.visible=true;hunter.showSword(false)}
    else if(owner==='mimic'){hunter.equipMimic(true);hunter.showSword(false)}
    else if(owner==='prankster')hunter.equipPrankster(true)
    else if(owner==='naganotama'){hunter.equipNaganotama(true);hunter.showSword(false)}
    else if(spec.legacy==='moss_knight')await hunter.equipSkin(hunterSkins.find(s=>s.id===spec.legacy))
    signal.throwIfAborted()
    appearance=await SkinAppearance.attach(spec,name=>hunter.appearanceTarget(name),signal)
    hunter.pose('idle',0,0,0,0)
    scene.add(root,new AmbientLight(0xffffff,1.7))
    const light=new DirectionalLight(0xffffff,2.2);light.position.set(3,6,4);scene.add(light)
    const box=new Box3().setFromObject(root),point=box.getCenter(new Vector3()),size=box.getSize(new Vector3())
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight)
    const camera=new PerspectiveCamera(36,width/height,.01,200)
    const distance=Math.max(size.y,size.x/camera.aspect,1)*1.9
    camera.position.copy(point).add(new Vector3(.4,.15,1).multiplyScalar(distance));camera.lookAt(point)
    renderer=new WebGLRenderer({canvas,alpha:true,antialias:true})
    renderer.setPixelRatio(window.devicePixelRatio);renderer.setSize(width,height,false);renderer.render(scene,camera)
    signal.addEventListener('abort',dispose,{once:true})
  }catch(error){dispose();throw error}
}
