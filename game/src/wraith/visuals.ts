import { CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, type BufferGeometry, type Object3D, type Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GanmelWarnings } from '../ganmel/warnings'
import { finish } from './geometry'

export const violet=0xb46cff, mistColor=0xa442ea, threat=0xffac69, red=0xff544e, safeColor=0xe0fff6
const sector = (r0:number,r1:number,a:number,c:number,alpha:number) =>
  new Mesh(new RingGeometry(r0,r1,64,1,0,a).rotateX(-Math.PI/2),
    new MeshBasicMaterial({color:c,opacity:alpha,transparent:true,side:DoubleSide,depthWrite:false,toneMapped:false}))

export class WraithVisuals {
  readonly root=new Group()
  readonly lanes=Array.from({length:3},()=>new GanmelWarnings())
  readonly mist=[new GanmelWarnings(),new GanmelWarnings()]
  readonly mistPuffs:Sprite[][]
  readonly charge=new GanmelWarnings()
  private readonly beams=Array.from({length:3},()=>new GanmelWarnings())
  private beamEnd=0
  readonly landing=new GanmelWarnings()
  readonly counters=Array.from({length:3},()=>new GanmelWarnings())
  readonly clones: Object3D[]
  private readonly arc = new Group()
  private readonly final = new Group()
  private readonly gapPreview = sector(0,4.2,finish.halfGap*2,safeColor,.32)
  private readonly arcFill: Mesh<BufferGeometry,MeshBasicMaterial> = sector(0,1,2.56,threat,.29)
  private readonly arcRim = sector(.965,1,2.56,threat,.88)
  private readonly finalDanger = sector(finish.inner,finish.radius,Math.PI*2-finish.halfGap*2,red,.28)
  private readonly finalRim = sector(finish.radius-.16,finish.radius,Math.PI*2-finish.halfGap*2,red,.78)
  private readonly finalSafe = sector(finish.inner,finish.radius,finish.halfGap*2,safeColor,.24)
  private readonly finalSafeRim = sector(finish.radius-.16,finish.radius,finish.halfGap*2,safeColor,.86)

  constructor(model:Object3D) {
    const textureCanvas=document.createElement('canvas')
    textureCanvas.width=textureCanvas.height=64
    const ctx=textureCanvas.getContext('2d')!
    const gradient=ctx.createRadialGradient(32,32,2,32,32,32)
    gradient.addColorStop(0,'rgba(255,255,255,0.8)')
    gradient.addColorStop(.5,'rgba(255,255,255,0.34)')
    gradient.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=gradient
    ctx.fillRect(0,0,64,64)
    const texture=new CanvasTexture(textureCanvas)
    this.mistPuffs=Array.from({length:2},()=>Array.from({length:5},()=>new Sprite(
      new SpriteMaterial({map:texture,color:0xbd77f0,opacity:.55,transparent:true,depthWrite:false,toneMapped:false}))))
    const materials=new Map<object,MeshBasicMaterial>()
    this.clones=Array.from({length:2},()=>{
      const ghost=clone(model)
      ghost.traverse(o=>{
        if(o instanceof Mesh) {
          o.castShadow=false
          const make=(original:object)=>{
            const prior=materials.get(original)
            if(prior) return prior
            const material=new MeshBasicMaterial({color:0xa879da,opacity:.42,transparent:true,depthWrite:false,toneMapped:false})
            materials.set(original,material)
            return material
          }
          o.material=Array.isArray(o.material) ? o.material.map(make) : make(o.material)
        }
      })
      return ghost
    })
    this.arc.add(this.arcFill,this.arcRim)
    this.final.add(this.finalDanger,this.finalRim,this.finalSafe,this.finalSafeRim)
    this.root.add(this.arc,this.final,this.gapPreview,...this.clones,...this.mistPuffs.flat(),
      ...[...this.lanes,...this.beams,...this.mist,...this.counters,this.charge,this.landing].map(v=>v.root))
    this.clear()
  }

  resetAttack() {
    this.clearLanes()
    this.charge.hide()
    this.landing.hide()
    this.arc.visible=this.final.visible=this.gapPreview.visible=false
    for(const ring of this.counters) ring.hide()
  }

  clearLanes() {
    for(const lane of this.lanes) lane.hide()
    for(const ghost of this.clones) ghost.visible=false
  }

  clear() {
    this.resetAttack()
    this.beamEnd=0
    for(const beam of this.beams) beam.hide()
    for(let i=0;i<this.mist.length;i++) this.clearMist(i)
  }

  clearMist(i:number) {
    this.mist[i].hide()
    for(const puff of this.mistPuffs[i]) puff.visible=false
  }

  sweep(origin:Vector3,d:Vector3,radius:number) {
    this.arc.visible=true
    this.arc.position.copy(origin).y+=.068
    this.arc.rotation.y=Math.atan2(-d.z,d.x)-1.28
    this.arc.scale.set(radius,1,radius)
  }

  tick(t:number) {
    for(const [i,group] of this.mistPuffs.entries()) for(const [j,puff] of group.entries()) {
      if(!puff.visible) continue
      puff.position.y=puff.userData.floor+.29+.17*Math.sin(t*2.6+i*2+j*1.72)
      puff.material.opacity=.45+.12*Math.sin(t*2+j)
    }
    if(t>=this.beamEnd) for(const beam of this.beams) beam.hide()
  }

  flash(origins:readonly {origin:Vector3;direction:Vector3;length:number;width:number}[],t:number,color:number) {
    this.beamEnd=t+.14
    for(const [i,beam] of this.beams.entries()) {
      const data=origins[i]
      if(!data) { beam.hide(); continue }
      beam.line(data.origin.clone().setY(data.origin.y+.15),data.direction,data.length,data.width,false)
      beam.styleLane(color,.92)
    }
  }

  hideSweep() { this.arc.visible=false }

  previewGap(origin:Vector3,d:Vector3) {
    this.gapPreview.visible=true
    this.gapPreview.position.copy(origin).y+=.078
    this.gapPreview.rotation.y=Math.atan2(-d.z,d.x)-finish.halfGap
  }

  burst(origin:Vector3,d:Vector3) {
    this.gapPreview.visible=false
    this.final.visible=true
    this.final.position.copy(origin).y+=.074
    const start=Math.atan2(-d.z,d.x)
    this.finalDanger.rotation.y=this.finalRim.rotation.y=start+finish.halfGap
    this.finalSafe.rotation.y=this.finalSafeRim.rotation.y=start-finish.halfGap
  }
}
