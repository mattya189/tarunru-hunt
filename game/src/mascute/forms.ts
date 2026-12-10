import { BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DoubleSide, Euler, ExtrudeGeometry, Group, IcosahedronGeometry, Material, Matrix4, Mesh, MeshStandardMaterial, OctahedronGeometry, Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ease, phase, type Royal } from './config'

const mat=(color:number,glow:number,intensity:number,opacity=1)=>new MeshStandardMaterial({color,emissive:glow,emissiveIntensity:intensity,metalness:.48,roughness:.32,transparent:opacity<1,opacity,side:DoubleSide})
const whiteHot=new Color(0xefbcff)
const transform=new Matrix4(), rot=new Quaternion(), angles=new Euler(), pos=new Vector3(), scale=new Vector3()
type V=[number,number,number]
const unit:V=[1,1,1],zero:V=[0,0,0]
class Layer {
  readonly byMaterial=new Map<Material,BufferGeometry[]>()
  add(geo:BufferGeometry,material:Material,p:V=zero,s:V=unit,r:V=zero){
    const g=geo.index?geo.toNonIndexed():geo
    if(g!==geo)geo.dispose()
    g.deleteAttribute('uv')
    g.applyMatrix4(transform.compose(pos.fromArray(p),rot.setFromEuler(angles.set(...r)),scale.fromArray(s)))
    const batch=this.byMaterial.get(material)??[]
    batch.push(g);this.byMaterial.set(material,batch)
  }
  finish(){
    const group=new Group()
    for(const [material,pieces] of this.byMaterial){
      group.add(new Mesh(mergeGeometries(pieces)!,material));pieces.forEach(g=>g.dispose())
    }
    return group
  }
}
function plate(points:number[][],depth:number){
  const shape=new Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath()
  return new ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.035,bevelThickness:.035})
}
const ring=(radius:number,tube=.045)=>new TorusGeometry(radius,tube,6,32)
const orb=()=>new IcosahedronGeometry(1,1)
function blade(){
  const dark=mat(0x30203e,0x34204d,.45),edge=mat(0xffe9ac,0xffaa22,1.15),soul=mat(0x8462cf,0x7837ff,.83), white=mat(0xfffaed,0xfada81,1.55)
  const h=new Layer(),b=new Layer(),inlay=new Layer()
  h.add(new CylinderGeometry(.11,.15,.94,10),dark,[0,-.43,0])
  for(let i=0;i<6;i++)h.add(ring(.136,.022),edge,[0,-.8+i*.14,0],unit,[Math.PI/2,0,.15])
  h.add(new OctahedronGeometry(.24),soul,[0,-.99,0],[.85,1.3,.85])
  for(const side of [-1,1]){
    h.add(plate([[0,0],[.38,.12],[.90,.64],[.81,.08],[.49,-.15],[.16,-.1]],.12),edge,[0,.02,-.06],[side,1,1])
    h.add(ring(.19),soul,[side*.22,.13,.13],[1,.68,1])
  }
  const outline=[[0,.1],[.31,.42],[.48,1.02],[.32,2.03],[.51,2.37],[.27,2.48],[.20,3.54],[0,4.65],[-.23,3.44],[-.42,2.93],[-.32,2.51],[-.45,1.51],[-.34,.58]]
  b.add(plate(outline,.16),edge,[0,.07,-.08])
  b.add(plate(outline,.19),soul,[0,.16,-.10],[.72,.94,1])
  for(const z of [-.145,.13]){
    inlay.add(plate([[0,.35],[.09,1.07],[-.06,1.35],[.13,1.94],[.04,2.08],[.16,2.58],[0,2.35],[.01,2.04],[-.14,1.40],[-.06,1.15]],.015),white,[0,0,z])
    for(let i=0;i<5;i++)inlay.add(new OctahedronGeometry(.08),white,[0,2.62+i*.26,z],[.53,1.7,.35])
  }
  return [h.finish(),b.finish(),inlay.finish()]
}
function cannon(){
  const shell=mat(0x432548,0x461451,.58),brass=mat(0xbb4265,0xa82349,.67),hot=mat(0xff9f59,0xf23a31,1.9),soul=mat(0xbf74fa,0xa341ff,1.02)
  const core=new Layer(),shells=new Layer(),muzzle=new Layer()
  core.add(orb(),hot,[0,0,0],[.60,.68,.95])
  core.add(new CylinderGeometry(.46,.37,2.9,12,1,true),shell,[0,0,.83],unit,[Math.PI/2,0,0])
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,x=Math.cos(a),y=Math.sin(a)
    shells.add(plate([[-.12,-1.4],[.27,-1.04],[.24,-.45],[.08,.85],[-.1,1.48],[-.25,.62]],.18),brass,[x*.53,y*.53,.47],unit,[Math.PI/2,Math.PI/2-a,0])
    muzzle.add(new OctahedronGeometry(1),soul,[x*.47,y*.47,2.22],[.13,.13,.48])
  }
  for(const z of [-.98,-.53,.36,1.15,1.74,2.13])muzzle.add(ring(z<0?.77:.51,z===2.13?.095:.043),z===2.13?hot:brass,[0,0,z])
  core.add(new OctahedronGeometry(.68),soul,[0,0,-1.25],[.7,.77,1.6])
  return [core.finish(),shells.finish(),muzzle.finish()]
}
function gauntlet(){
  const skin=mat(0x855baf,0x6735ac,.72,.87),shell=mat(0x3f304f,0x4f1b7e,.52),core=mat(0xf1bbff,0xdf88ff,1.3),vein=mat(0xd2abff,0xbb70ff,1.05)
  const wrist=new Layer(),palm=new Layer(),digits=new Layer()
  wrist.add(new CylinderGeometry(.98,.46,1.45,12),shell,[0,-.59,0])
  for(let i=0;i<4;i++)wrist.add(ring(.57+i*.105,.05),vein,[0,-1.15+i*.25,0],unit,[Math.PI/2,0,0])
  palm.add(new SphereGeometry(1,14,10),skin,[0,.45,-.05],[1.07,1.06,.6])
  palm.add(orb(),core,[0,.45,-.55],[.45,.50,.22])
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.48,y=1.10+.19*Math.sin((i+.25)*.88)
    digits.add(new CapsuleGeometry(.27,.37,4,10),skin,[x,y,.02],[1,1,.98],[-.46,0,(1.5-i)*.07])
    digits.add(new CapsuleGeometry(.244,.36,4,10),skin,[x,y-.06,.42],unit,[-1.65,0,0])
    digits.add(new CapsuleGeometry(.22,.27,3,10),shell,[x,y-.32,.59],unit,[-.36,0,0])
    digits.add(ring(.211,.027),vein,[x,y+.14,.34],[1,.72,1],[-.7,0,0])
    palm.add(new OctahedronGeometry(1),vein,[x*.8,.65,-.57],[.041,.54,.073],[0,0,-x*.19])
  }
  digits.add(new CapsuleGeometry(.27,.71,4,10),skin,[-.48,.34,.70],unit,[0,0,-1.13])
  return [wrist.finish(),palm.finish(),digits.finish()]
}
export function swordPose(t:number,g:Group){
  const a=ease(t,1.10,1.45),s=ease(t,1.45,1.65),up=ease(t,1.68,2.0),down=ease(t,2,2.30),pull=ease(t,2.31,2.65),wave=ease(t,3,3.2)
  g.position.set(0,1.22+.85*up-.94*down+.37*pull,.12+.32*down)
  g.rotation.order='YXZ'
  g.rotation.set(.05+1.38*a-1.68*up+2.14*down-.9*pull+.51*wave,-1.45*a+2.90*s-1.45*up-.69*pull+1.36*wave,.12*Math.sin(t*9),'YXZ')
}
export class Forms{
  readonly root=new Group()
  readonly models={sword:new Group(),gun:new Group(),fist:new Group()}
  readonly tip=new Vector3();readonly grip=new Vector3()
  private readonly color=new Color()
  constructor(){
    for(const [key,layers] of [['sword',blade()],['gun',cannon()],['fist',gauntlet()]] as const){
      const g=this.models[key];g.add(...layers);g.visible=false;this.root.add(g)
    }
  }
  private readonly probe=new Group()
  segmentAt(t:number,a:Vector3,b:Vector3){
    swordPose(t,this.probe);this.probe.updateMatrix()
    a.set(0,.12,0).applyMatrix4(this.probe.matrix).applyMatrix4(this.root.matrixWorld)
    b.set(0,4.62,0).applyMatrix4(this.probe.matrix).applyMatrix4(this.root.matrixWorld)
  }
  pose(id:Royal|undefined,t:number,build:number,broken=false,cracked=false){
    for(const [key,g] of Object.entries(this.models))g.visible=key===id&&build>.001
    if(!id)return
    const g=this.models[id]
    g.scale.setScalar(id==='fist'?1.39+.20*phase(t,.65,4.05):1)
    g.children.forEach((l,i)=>{
      const p=ease(build,0+i*.16,.66+i*.17)
      l.visible=p>.001;l.scale.setScalar(.001+.999*p);l.rotation.y=(1-p)*(i-1)*2.3
      l.position.y=(1-p)*(i-1)*.83
    })
    if(id==='sword')swordPose(t,g)
    if(id==='gun'){
      const age=t-1.4, kick=age<0||age>1.75?0:Math.exp(-(age%.25)*24)
      g.position.set(0,1.65,-.20*kick);g.rotation.set(-.12*kick,0,.04*Math.sin(t*7))
      g.children[2].rotation.z=t*1.8
    }
    if(id==='fist'){
      const charge=phase(t,.65,4.05),shiver=charge**2*.065
      const height=2.05+.22*charge+1.9*ease(t,3.45,4.05)-2.42*ease(t,4.05,4.20)
      g.position.set(Math.sin(t*86)*shiver,height,.25)
      g.rotation.set(-.17-.21*charge+.61*ease(t,4.05,4.20),.27*Math.sin(t*1.6),.09*Math.cos(t*4))
      if(cracked){g.rotation.z+=.09*Math.sin(t*9);g.position.y-=.13;g.scale.multiplyScalar(.92)}
      g.children[1].rotation.z=cracked?.15*Math.sin(t*17):broken?.14*Math.sin(t*98):0
      this.color.setHex(0x6735ac).lerp(whiteHot,charge)
      const skin=(g.children[1].children[0] as Mesh).material as MeshStandardMaterial
      skin.emissive.copy(this.color);skin.emissiveIntensity=cracked?.78+charge*.22:.62+charge*.8
    }
    g.updateWorldMatrix(true,false)
    this.grip.set(0,.10,0).applyMatrix4(g.matrixWorld)
    this.tip.set(0,4.6,0).applyMatrix4(g.matrixWorld)
  }
}
