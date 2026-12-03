import { CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, type BufferGeometry, type Object3D, Vector3 } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GanmelWarnings } from '../ganmel/warnings'
import { WraithRig, type WraithPose } from './motion'
import { finish } from './geometry'

export const violet=0xb46cff, mistColor=0xa442ea, threat=0xffac69, red=0xff544e, safeColor=0xe0fff6
const sector = (r0:number,r1:number,a:number,c:number,alpha:number) =>
  new Mesh(new RingGeometry(r0,r1,64,1,0,a).rotateX(-Math.PI/2),
    new MeshBasicMaterial({color:c,opacity:alpha,transparent:true,side:DoubleSide,depthWrite:false,toneMapped:false}))

const beamShape=new CylinderGeometry(1,1,1,8,1,true)
const beamMesh=(color:number)=>new MeshBasicMaterial({color,transparent:true,opacity:.65,depthWrite:false,toneMapped:false,side:DoubleSide})

export class WraithVisuals {
  readonly root=new Group()
  readonly lanes=Array.from({length:3},()=>new GanmelWarnings())
  readonly mist=[new GanmelWarnings(),new GanmelWarnings()]
  readonly mistPuffs:Sprite[][]
  readonly charge=new GanmelWarnings()
  private readonly beams=Array.from({length:3},()=>new GanmelWarnings())
  private beamEnd=0
  private readonly beamBodies=Array.from({length:3},()=>new Mesh(beamShape,beamMesh(violet)))
  private readonly beamCores=Array.from({length:3},()=>new Mesh(beamShape,beamMesh(0xf7ddff)))
  private readonly slashWave=sector(3.65,4.66,1.72,0xeecaff,.8)
  private slashAt=-Infinity
  private slashYaw=0
  private slashBack=false
  private slashRange=1
  private readonly shock=sector(.86,1,Math.PI*2-finish.halfGap*2,violet,.88)
  private readonly pillars:Sprite[]
  private eruptionAt=-Infinity
  private readonly cloneRigs:WraithRig[]
  private readonly axis=new Vector3(0,1,0)
  private readonly beamDir=new Vector3()
  readonly landing=new GanmelWarnings()
  readonly counters=Array.from({length:3},()=>new GanmelWarnings())
  readonly clones: Object3D[]
  private readonly arc = new Group()
  private readonly final = new Group()
  private readonly gapPreview = sector(0,4.2,finish.halfGap*2,safeColor,.32)
  private readonly arcFill: Mesh<BufferGeometry,MeshBasicMaterial> = sector(0,1,2.56,threat,.29)
  private readonly arcRim = sector(.965,1,2.56,threat,.88)
  private readonly finalDanger:ReturnType<typeof sector>
  private readonly finalRim:ReturnType<typeof sector>
  private readonly finalSafe:ReturnType<typeof sector>
  private readonly finalSafeRim:ReturnType<typeof sector>

  constructor(model:Object3D,private readonly finishRadius=finish.radius) {
    this.finalDanger=sector(finish.inner,finishRadius,Math.PI*2-finish.halfGap*2,red,.28)
    this.finalRim=sector(finishRadius-.16,finishRadius,Math.PI*2-finish.halfGap*2,red,.78)
    this.finalSafe=sector(finish.inner,finishRadius,finish.halfGap*2,safeColor,.24)
    this.finalSafeRim=sector(finishRadius-.16,finishRadius,finish.halfGap*2,safeColor,.86)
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
    this.pillars=Array.from({length:8},()=>new Sprite(
      new SpriteMaterial({map:texture,color:0xa13cf3,opacity:.62,transparent:true,depthWrite:false,toneMapped:false})))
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
    this.cloneRigs=this.clones.map(ghost=>new WraithRig(ghost))
    this.root.add(...this.beamBodies,...this.beamCores,this.slashWave,this.shock,...this.pillars)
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
    this.slashAt=this.eruptionAt=-Infinity
    for(const mesh of [...this.beamBodies,...this.beamCores,this.slashWave,this.shock,...this.pillars]) mesh.visible=false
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
    const remaining=Math.max(0,Math.min(1,(this.beamEnd-t)/.21))
    for(const beam of this.beamBodies) if(beam.visible) {
      beam.visible=remaining>0
      beam.material.opacity=remaining*.75
    }
    for(const beam of this.beamCores) if(beam.visible) {
      beam.visible=remaining>0
      beam.material.opacity=remaining*.92
    }
    if(!remaining) for(const beam of this.beams) beam.hide()
    const slash=(t-this.slashAt)/.27
    this.slashWave.visible=slash>=0&&slash<1
    if(this.slashWave.visible) {
      this.slashWave.rotation.y=this.slashYaw+(this.slashBack?-1:1)*(.1+slash*.75)
      this.slashWave.material.opacity=.86*(1-slash)
      this.slashWave.scale.setScalar((.9+slash*.11)*this.slashRange)
    }
    const eruption=(t-this.eruptionAt)/.57
    const exploding=eruption>=0&&eruption<1
    this.shock.visible=exploding
    if(exploding) {
      this.shock.scale.setScalar(.6+(this.finishRadius-.6)*Math.min(1,eruption*1.75))
      this.shock.material.opacity=.86*(1-eruption)
    }
    for(const [i,pillar] of this.pillars.entries()) {
      const rise=Math.max(0,eruption-i*.018)
      pillar.visible=exploding&&rise>0
      if(!pillar.visible) continue
      const h=.8+4.8*Math.sin(Math.min(1,rise*1.12)*Math.PI)
      pillar.position.y=pillar.userData.floor+h*.51
      pillar.scale.set(1.2+h*.38,h,1)
      pillar.material.opacity=.8*(1-eruption)
    }
  }

  flash(origins:readonly {origin:Vector3;direction:Vector3;length:number;width:number}[],t:number,color:number) {
    this.beamEnd=t+.21
    for(const [i,beam] of this.beams.entries()) {
      const data=origins[i]
      const body=this.beamBodies[i],core=this.beamCores[i]
      if(!data) { beam.hide(); body.visible=core.visible=false; continue }
      for(const [j,part] of [body,core].entries()) {
        part.visible=true
        part.position.copy(data.origin).addScaledVector(data.direction,data.length*.5)
        part.position.y+=1.10
        part.quaternion.setFromUnitVectors(this.axis,this.beamDir.copy(data.direction))
        const radius=data.width*(j?.12:.42)
        part.scale.set(radius,data.length,radius)
        part.material.color.setHex(j?0xf6e4ff:color)
        part.material.opacity=j?.92:.75
      }
      beam.line(data.origin.clone().setY(data.origin.y+.15),data.direction,data.length,data.width,false)
      beam.styleLane(color,.92)
    }
  }

  poseClones(pose:WraithPose) {
    this.clones.forEach((ghost,i)=>{
      if(!ghost.visible) return
      const rig=this.cloneRigs[i]
      rig.restore()
      rig.apply(pose)
      const visual=ghost.children[0]
      visual.rotation.set(pose[0],pose[3],pose[1],'YXZ')
      visual.position.y=pose[2]
    })
  }

  slash(origin:Vector3,d:Vector3,t:number,back:boolean,range=1) {
    this.slashRange=range
    this.slashWave.scale.setScalar(.9*range)
    this.slashAt=t
    this.slashBack=back
    this.slashYaw=Math.atan2(-d.z,d.x)-.86
    this.slashWave.position.copy(origin).y+=1.02
    this.slashWave.rotation.y=this.slashYaw
    this.slashWave.material.opacity=.84
    this.slashWave.visible=true
  }

  erupt(origin:Vector3,d:Vector3,t:number) {
    const yaw=Math.atan2(-d.z,d.x)
    this.eruptionAt=t
    this.shock.position.copy(origin).y+=.24
    this.shock.rotation.y=yaw+finish.halfGap
    for(const [i,pillar] of this.pillars.entries()) {
      const a=yaw+finish.halfGap+(Math.PI*2-finish.halfGap*2)*(i+.5)/this.pillars.length
      const r=1.6+(i%3)*1.25
      pillar.position.set(origin.x+Math.cos(a)*r,origin.y,-Math.sin(a)*r+origin.z)
      pillar.userData.floor=origin.y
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
