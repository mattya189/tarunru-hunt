import { AmbientLight, Box3, DirectionalLight, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { HunterModel } from '../hunter'
import { releaseRenderTrees } from '../release-render-tree'
import { SkinAppearance } from './appearance'
import type { Appearance } from './catalog'

export type PreparePreview=(hunter:HunterModel,appearance:Appearance)=>Promise<void|(()=>void)>
const rigs=import.meta.glob<{preparePreview:PreparePreview}>('../hunters/*/preview.ts')

// Only the selected card owns a preview. A cancelled decode disposes its own scene.
export async function previewSkin(canvas:HTMLCanvasElement,owner:string,spec:Appearance,signal:AbortSignal){
  const hunter=new HunterModel(),root=hunter.root,scene=new Scene()
  let appearance:SkinAppearance|undefined,renderer:WebGLRenderer|undefined
  let disposeRig:(()=>void)|void
  function dispose(){
    appearance?.dispose();disposeRig?.()
    releaseRenderTrees([root]);renderer?.dispose();renderer?.forceContextLoss()
  }
  try{
    const load=rigs['../hunters/'+owner+'/preview.ts']
    if(load)disposeRig=await (await load()).preparePreview(hunter,spec)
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
