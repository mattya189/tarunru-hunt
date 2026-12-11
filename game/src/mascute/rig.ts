import { AnimationClip, AnimationMixer, Color, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { ease, envelope as env, phase, type Move } from './config'
export type Pose=Move|'idle'|'forward'|'back'|'turn'|'defeat'
const ids=['Float','Head','Mantle','Hand_L','Hand_R','Fingers_L','Fingers_R','Tail_Base','Tail_Tip'] as const
type Bone=typeof ids[number]
const vec=new Vector3(),origin=new Vector3()
const purple=new Color(0x6c4198),light=new Color(0xffb8ff)
export class GhostRig{
  private readonly mixer:AnimationMixer
  private readonly joints:Record<Bone,Object3D>
  private readonly rest: {obj:Object3D;p:Vector3;q:Quaternion;s:Vector3}[]
  private readonly rims:{mesh:SkinnedMesh;indices:number[]}[]=[]
  private readonly surfaces:{m:MeshStandardMaterial;glasses:boolean;hair:boolean;body:boolean;color:Color;emission:Color;opacity:number;cut:{value:number}}[]=[]
  private readonly idle
  private readonly surge
  private readonly recoil
  constructor(readonly asset:Group,clips:AnimationClip[]){
    this.mixer=new AnimationMixer(asset)
    const clip=(name:string)=>this.mixer.clipAction(AnimationClip.findByName(clips,name)!).play()
    this.idle=clip('Idle_Float');this.surge=clip('Haunt_Surge');this.recoil=clip('Hit_Recoil')
    this.joints=Object.fromEntries(ids.map(n=>[n,asset.getObjectByName(n)!])) as Record<Bone,Object3D>
    this.rest=Object.values(this.joints).map(obj=>({obj,p:obj.position.clone(),q:obj.quaternion.clone(),s:obj.scale.clone()}))
    const used=new Set<MeshStandardMaterial>()
    asset.traverse(obj=>{
      if(!(obj instanceof Mesh))return
      obj.castShadow=false
      if(obj instanceof SkinnedMesh&&obj.name.includes('Frames')){
        const points=obj.geometry.attributes.position
        const indices=Array.from({length:points.count},(_,i)=>i)
        indices.sort((a,b)=>points.getY(a)-points.getY(b))
        this.rims.push({mesh:obj,indices:indices.slice(0,20)})
      }
      for(const m of Array.isArray(obj.material)?obj.material:[obj.material]){
        if(!(m instanceof MeshStandardMaterial)||used.has(m))continue
        used.add(m)
        const cut={value:-100}
        // Use bind-pose height so the tail dissolves up through the face even as the rig falls.
        m.onBeforeCompile=shader=>{
          shader.uniforms.spiritCut=cut
          shader.vertexShader='varying vec3 spiritBind;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n spiritBind=position;')
          shader.fragmentShader='uniform float spiritCut; varying vec3 spiritBind;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
            float grain=fract(sin(dot(floor(spiritBind*34.0),vec3(12.9,78.2,36.4)))*4375.54);
            float rim=spiritBind.y+grain*.12-spiritCut;
            if(rim<0.)discard;
            if(rim<.09)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.62,1.),1.-rim/.09);`)
        }
        this.surfaces.push({m,cut,glasses:obj.name.includes('Glasses'),hair:obj.name.includes('Hair'),body:obj.name.includes('Body'),color:m.color.clone(),emission:m.emissive.clone(),opacity:m.opacity})
      }
    })
  }
  track(yaw:number){this.joints.Head.rotateY(yaw)}
  private shift(name:Bone,x:number,y:number,z:number){
    const o=this.joints[name],parent=o.parent!
    // Convert a model-space displacement through the rotated bind hierarchy.
    this.asset.updateWorldMatrix(true,false);parent.updateWorldMatrix(true,false)
    origin.set(0,0,0).applyMatrix4(this.asset.matrixWorld);vec.set(x,y,z).applyMatrix4(this.asset.matrixWorld)
    parent.worldToLocal(origin);parent.worldToLocal(vec);o.position.add(vec.sub(origin))
  }
  pose(id:Pose,t:number,age:number,rage:boolean,build:number,reach:number,hurt:number,steer:number,altered=false){
    for(const {obj,p,q,s} of this.rest){obj.position.copy(p);obj.quaternion.copy(q);obj.scale.copy(s)}
    const defeat=id==='defeat',move=id==='forward'||id==='back',hit=env(hurt,0,.055,.15,.62)
    this.idle.setEffectiveWeight(1);this.surge.setEffectiveWeight(move?.34:id==='head'?.45*env(t,.15,.45,.87,1.24):0)
    this.recoil.setEffectiveWeight(hit*.83)
    this.idle.time=age%3;this.surge.time=move?age%1.5:Math.min(1.49,t);this.recoil.time=Math.min(.799,hurt)
    this.mixer.update(0)
    const j=this.joints, swing=(delay:number)=>Math.sin((age-delay)*(rage?4.8:2.8))
    this.shift('Float',0,(rage?.22:.15)*swing(0),0)
    j.Head.rotateZ(.055*swing(.08)+(rage?.15*Math.sin(age*1.4)**9:0)+steer*.12)
    j.Tail_Base.rotateX(.19*swing(.12));j.Tail_Tip.rotateZ((rage?.36:.23)*swing(.20))
    const head=id==='head'?env(t,.10,.60,.61,.79):0, thrust=id==='head'?env(t,.60,.80,1.04,1.65):0
    j.Head.rotateX(-.55*head+.69*thrust+hit*.12)
    this.shift('Head',0,head*.08,thrust*.46-head*.32)
    j.Mantle.rotateX(.29*head-.42*thrust);j.Tail_Base.rotateX(-.55*head)
    const rise=id==='warp'?env(t,.68,1.18,1.25,1.55)*2.75:0
    const collapse=id==='break'?env(t,.83,1.2,4.7,5.3):id==='stagger'?env(t,0,.2,1.47,2):0
    const wake=id==='rage'?env(t,.35,.75,1.12,1.5):0
    this.shift('Float',0,rise-collapse*.47,0)
    j.Float.rotateZ(-.87*collapse);j.Head.rotateX(-.56*collapse-.38*wake)
    if(move){j.Float.rotateX((id==='back'?-.12:.27));j.Mantle.scale.y*=1.10}
    for(const side of [-1,1]){
      const left=side===1,n=left?'Hand_L':'Hand_R',delay=left?0:.10
      const u=t-delay;let x=0,y=.082*swing(delay+.13),z=0,twist=0,fold=.1
      if(id==='head'){x=.62*env(u,0,.22,.69,1.45);z=-.51*env(u,.65,.92,1.06,1.68)}
      if(id==='hands'){
        const send=env(u,.31,.89,1.37,2.27),clap=env(t,.90,1.05,1.4,2.03)
        x=-.48*env(u,0,.33,.34,.62)+1.02*send-1.35*clap
        z=send*Math.min(7,reach)/1.07;y+=.43*send+.37*Math.sin(Math.PI*phase(u,1.39,2.27))
        twist=side*(-.9*send+.5*clap);fold+=.68*clap
      }
      if(id==='shot'||id==='beam'){
        x=-.37*env(u,0,.32,.98,1.77);z=.95*env(u,.67,.90,1.02,1.30)-.41*env(u,1,1.20,1.32,1.84)
        y+=.46*env(u,0,.34,1.11,1.77);twist=side*.65
      }
      if(id==='absorb'||id==='rage'){
        const wide=env(u,id==='rage'?.71:0,id==='rage'?1.18:.40,1.7,2.20)
        x=.90*wide-.38*wake;y+=.30*wide+.80*wake;z=.36*wake
        j.Head.rotateX(-.18*wide)
      }
      if(id==='counter'||id==='warp'){
        const cross=env(u,0,.33,id==='warp'?.69:1.75,id==='warp'?1.08:2.10)
        x=-.82*cross;y+=.89*cross;z=.38*cross;twist=side*.97*cross
        if(id==='warp'){y+=1.05*env(u,.99,1.26,1.30,1.55)-.52*env(u,1.45,1.58,1.69,2.32);z+=.73*env(u,1.29,1.54,1.60,2.22)}
      }
      if(id==='sword'){const orbit=env(u,.20,.42,.79,1.03);x+=.81*orbit*Math.cos(t*13);z+=side*orbit*Math.sin(t*13);y+=t*.52*orbit}
      if(id==='gun'){z+=.96*env(u,0,.33,.65,1.08);x-=.39*build}
      if(id==='fist'){y+=1.72*env(u,0,.23,.55,.67);x-=.63*env(u,.16,.44,.56,.67)}
      if(id==='break'||id==='stagger'){x+=.66*collapse;y-=.46*collapse}
      if(move){z+=id==='back'?.41:-.52;y-=.09}
      if(defeat){y-=.53*ease(t,.78,1.39);twist+=side*.6*ease(t,.8,1.4)}
      if(altered && id==='shot'){
        const launch=env(t-(left?0:.52),.36,.86,1,1.48)
        z+=.65*launch;twist+=side*.48*launch;fold-=.4*launch
      }
      if(altered && id==='absorb' && left){
        const feed=env(t,0,.45,1.95,2.2)
        x+=.7*feed;y-=.32*feed;fold+=.24*feed*Math.sin(t*9)
      }
      if(altered && id==='fist'){
        const coil=env(t,.22,.65,3.76,4.35)
        fold+=.95*coil;twist+=side*.55*coil;j.Mantle.rotateY(side===1?.22*coil:0)
      }
      this.shift(n,side*x,y+(rage?.016*Math.sin(age*47+side):0),z)
      j[n].rotateZ(twist);j[left?'Fingers_L':'Fingers_R'].rotateX(fold)
    }
    if(defeat){
      j.Head.rotateX(-.49*env(t,0,.25,.45,1.12))
      const fall=ease(t,3.40,3.80)
      if(fall&&this.rims.length){
        this.asset.updateWorldMatrix(true,true)
        let low=Infinity
        for(const {mesh,indices} of this.rims)for(const i of indices)low=Math.min(low,mesh.localToWorld(mesh.getVertexPosition(i,vec)).y)
        this.asset.parent!.parent!.getWorldPosition(origin)
        this.shift('Head',0,(origin.y+.018-low)*fall/1.07,0)
      }
    }
    const warp=id==='warp'?env(t,.34,.65,1.01,1.25):0
    for(const s of this.surfaces){
      s.cut.value=-.2+3.42*Math.max(build,warp)
      if(defeat)s.cut.value=s.glasses?-.2+3.43*ease(t,3.96,4.5):s.body||s.hair?-.2+3.39*ease(t,1.38,3.40):-.2+3.42*ease(t,1.37,2.30)
      s.m.color.copy(s.color);s.m.emissive.copy(s.emission)
      if(altered)s.m.emissive.lerp(light,s.glasses?.82:.15+.08*Math.sin(t*7))
      if(rage||id==='rage'){s.m.color.lerp(purple,s.glasses?.12:.39);s.m.emissive.lerp(s.glasses?light:purple,s.glasses?.80:.14)}
    }
  }
}
