import { makuaTuning, verdictWall } from './config'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group,
  IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry,
  SphereGeometry, TorusGeometry, Vector3, type Material,
} from 'three'

export const ice=0x81ddff, white=0xe4faff, violet=0x8e62ff, gold=0xffdc58, red=0xff303c
const Y=new Vector3(0,1,0), Z=new Vector3(0,0,1), d=new Vector3(), color=new Color()
const nWarning=8, nChips=96, nSolid=3*makuaTuning.spikeLimit, nDragon=24, nWave=72
const basic=(c:number,opacity=1)=>new MeshBasicMaterial({color:c,transparent:opacity<1,opacity,
  depthWrite:opacity===1, toneMapped:false,side:DoubleSide})
const glow=(c:number,alpha:number)=>new MeshBasicMaterial({color:c,opacity:alpha,
  transparent:true,blending:AdditiveBlending,depthWrite:false,toneMapped:false})
const frost=new MeshStandardMaterial({color:0xc7eaff,emissive:0x297fb4,emissiveIntensity:.55,roughness:.31,metalness:.2,flatShading:true})
const frostShadow=new MeshStandardMaterial({color:0x4cb0ed,emissive:0x184674,emissiveIntensity:.6,roughness:.36,metalness:.32,flatShading:true})
const shell=new IcosahedronGeometry(1,1), fine=new IcosahedronGeometry(1,0), iceShard=new CylinderGeometry(.07,.58,2,5,1)
const unitSphere=new SphereGeometry(1,13,9), cylinder=new CylinderGeometry(1,1,1,12), fang=new ConeGeometry(1,1,6)
const matrix=new Object3D(), f=new Vector3()
let noiseState=1893
const noise=()=>((noiseState=(Math.imul(1664525,noiseState)+1013904223)>>>0)/4294967296)
type Chip={p:Vector3; v:Vector3; end:number; life:number; size:number; spin:number; color:number; gravity:number}
type Warning={mesh:Mesh<BufferGeometry,MeshBasicMaterial>; data:Float32Array}
type Solid={position:Vector3;wall:boolean;hp:number;max:number;born:number}
type Wave={positions:Float32Array;mesh:Mesh;foam:InstancedMesh}
const ray=(a:Vector3,b:Vector3,m:Mesh,r:number)=>{
  d.subVectors(b,a)
  m.position.copy(a).addScaledVector(d,.5)
  m.quaternion.setFromUnitVectors(Y,f.copy(d).normalize())
  m.scale.set(r,d.length(),r)
  m.visible=true
}
const ringVertices=Array.from({length:48*6},(_,i)=>{
  const corner=i%6
  const angle=(Math.floor(i/6)+(corner===2||corner>=4?1:0))*Math.PI/24
  return {x:Math.sin(angle),z:Math.cos(angle),outer:corner===1||corner===2||corner===4}
})
export class MakuaVisuals {
  readonly root=new Group()
  private warnings:Warning[]=Array.from({length:nWarning},()=>{
    const g=new BufferGeometry(), data=new Float32Array(48*6*3)
    g.setAttribute('position',new BufferAttribute(data,3));g.setDrawRange(0,0)
    const mesh=new Mesh(g,basic(red,.39));mesh.frustumCulled=false;mesh.renderOrder=3
    this.root.add(mesh);return {mesh,data}
  })
  private chipIndex=0
  private chips:Chip[]=Array.from({length:nChips},()=>({p:new Vector3(),v:new Vector3(),end:0,life:1,size:0,spin:0,color:ice,gravity:0}))
  private snow=new InstancedMesh(fine,basic(0xffffff),nChips)
  private solids=new InstancedMesh(iceShard,frost,nSolid)
  private walls=new InstancedMesh(
    new CylinderGeometry(.82,1,1,6,1,false,Math.PI/6),
    frost.clone(),verdictWall.segments,
  )
  private beam=new Group()
  private core=new Mesh(cylinder,glow(0xbcecff,.96))
  private halo=new Mesh(cylinder,glow(0x3797ff,.29))
  private pulse=new Mesh(cylinder,glow(0xbdb4ff,.28))
  private orb=new Group()
  private pearl=new Mesh(unitSphere,glow(0xffffff,.85))
  private orbSkin=new Mesh(shell,glow(0x70c8ff,.52))
  private orbit=new Mesh(new TorusGeometry(.85,.052,6,32),glow(0xb1e4ff,.75))
  private meteor=new Group()
  private rock=new Mesh(shell,frostShadow)
  private meteorChips=new InstancedMesh(iceShard,frost,13)
  private sea=this.newWave(0x398cfb)
  private shock=this.newWave(0x98cbff)
  private dragon=new Group()
  private spine=new InstancedMesh(shell,frost,nDragon)
  private crests=new InstancedMesh(fang,frostShadow,nDragon)
  private dragonHead=new Group()
  private mirrors:Group[]=[]
  private ghosts=new InstancedMesh(fine,glow(0x8e88ff,.30),16)
  private aura=new Mesh(new TorusGeometry(1,.055,6,40),glow(gold,.70))
  private rune=new Group()
  private fallingSpikes=Array.from({length:3},()=>new Mesh(iceShard,frost))
  private iceShell=new Mesh(shell,glow(0x83cbff,.31))
  private iceShellCore=new Mesh(fine,glow(0xa9dfff,.33))
  private flashPop=new Mesh(shell,glow(0xffed88,.64))
  private warningsUsed=0

  constructor(){
    this.root.name='Makua combat effects'
    this.walls.name='Verdict ice wall ring'
    this.walls.material.transparent=true
    this.walls.material.opacity=.76
    this.beam.add(this.core,this.halo,this.pulse)
    this.orb.add(this.pearl,this.orbSkin,this.orbit)
    this.meteor.add(this.rock,this.meteorChips)
    for(const [i,az] of Array.from({length:13},(_,i)=>[i,i*2.4] as const)){
      matrix.position.set(Math.sin(az)*.83,Math.sin(i*.89)*.83,Math.cos(az)*.83)
      matrix.scale.set(.33,.33+noise()*.27,.33);matrix.quaternion.setFromUnitVectors(Y,f.copy(matrix.position).normalize())
      matrix.updateMatrix();this.meteorChips.setMatrixAt(i,matrix.matrix)
    }
    const skull=new Mesh(shell,frost);skull.scale.set(.56,.45,1.01)
    const nose=new Mesh(shell,frostShadow);nose.scale.set(.34,.25,.65);nose.position.set(0,-.11,.78)
    this.dragonHead.add(skull,nose)
    for(const side of [-1,1]){
      const horn=new Mesh(fang,frost)
      horn.position.set(side*.40,.42,-.39);horn.scale.set(.16,.91,.16);horn.rotation.set(-.61,0,-side*.47)
      const eye=new Mesh(shell,glow(0xfff3cc,1));eye.position.set(side*.40,.11,.50);eye.scale.set(.15,.095,.21)
      const tusk=new Mesh(fang,frostShadow);tusk.position.set(side*.27,-.26,1.04);tusk.scale.set(.11,.38,.11);tusk.rotation.z=Math.PI
      this.dragonHead.add(horn,eye,tusk)
    }
    this.dragon.add(this.spine,this.crests,this.dragonHead)
    const panel=new CylinderGeometry(1,1,1,6)
    for(let i=0;i<4;i++){
      const mirror=new Group(), back=new Mesh(panel,basic(0x84cdf8,.55)), clear=new Mesh(panel,glow(0xc4edff,.46))
      const frame=new Mesh(new RingGeometry(.86,1,6),glow(0x88dfff,.89))
      back.rotation.x=clear.rotation.x=Math.PI*.5;back.scale.set(.93,.14,1.47);clear.scale.set(.86,.03,1.40)
      frame.scale.set(.99,1.54,1);frame.position.z=.105
      mirror.add(back,clear,frame)
      const silhouette=new Group()
      const head=new Mesh(shell,basic(0x23154b,.74));head.position.y=.68;head.scale.set(.24,.32,.04);silhouette.add(head)
      const trunk=new Mesh(fine,basic(0x33235a,.7));trunk.position.y=.15;trunk.scale.set(.32,.64,.05);silhouette.add(trunk)
      for(const side of [-1,1]){const limb=new Mesh(fine,basic(0x392868,.7));limb.position.set(side*.39,-.06,0);limb.rotation.z=side*.36;limb.scale.set(.09,.65,.04);silhouette.add(limb)}
      silhouette.position.z=.16
      const cracks=new Group();for(let j=0;j<7;j++){
        const line=new Mesh(cylinder,glow(red,.95)), a=new Vector3(Math.sin(j*1.7)*.35,Math.cos(j*1.8)*.45,.19)
        ray(a,a.clone().add(new Vector3(Math.sin(j*3)*.43,-.47+Math.cos(j*3)*.46,0)),line,.023);cracks.add(line)
      }
      mirror.add(silhouette,cracks);this.mirrors.push(mirror);this.root.add(mirror)
    }
    for(let i=0;i<3;i++){
      const band=new Mesh(new RingGeometry(.97,1, i===0?6:i===1?18:42),glow(0x97d3ff,.66))
      band.rotation.x=-Math.PI/2;band.rotation.z=i*.52;band.scale.setScalar(1+i*.21);this.rune.add(band)
    }
    this.root.add(this.snow,this.solids,this.walls,this.beam,this.orb,this.meteor,this.dragon,this.ghosts,this.aura,this.rune,...this.fallingSpikes,this.iceShell,this.iceShellCore,this.flashPop)
    for(const mesh of [this.snow,this.solids,this.walls,this.spine,this.crests,this.ghosts,this.sea.foam,this.shock.foam])mesh.frustumCulled=false
    this.aura.rotation.x=Math.PI/2
    this.clear()
  }
  private newWave(value:number):Wave{
    const positions=new Float32Array(nWave*6*3), geometry=new BufferGeometry()
    geometry.setAttribute('position',new BufferAttribute(positions,3))
    const mesh=new Mesh(geometry,basic(value,.55));mesh.frustumCulled=false;mesh.renderOrder=1
    const foam=new InstancedMesh(fine,glow(white,.70),nWave)
    this.root.add(mesh,foam)
    return {positions,mesh,foam}
  }
  beginFrame(){
    this.warningsUsed=0
    for(const s of this.fallingSpikes)s.visible=false
    this.iceShell.visible=this.iceShellCore.visible=this.flashPop.visible=false
    for(const w of this.warnings)w.mesh.visible=false
    this.beam.visible=this.orb.visible=this.meteor.visible=this.dragon.visible=this.ghosts.visible=this.aura.visible=this.rune.visible=false
    this.sea.mesh.visible=this.sea.foam.visible=this.shock.mesh.visible=this.shock.foam.visible=false
    for(const m of this.mirrors)m.visible=false
  }
  clear(){
    this.beginFrame()
    this.snow.visible=this.solids.visible=this.walls.visible=false
    for(const p of this.chips)p.end=0
  }
  waveRing(center:Vector3,radius:number){
    const w=this.warnings[this.warningsUsed++];if(!w)return
    let idx=0
    const inner=Math.max(0,radius-.65),outer=radius+.65
    for(const vertex of ringVertices){
      const r=vertex.outer?outer:inner
      w.data[idx++]=center.x+vertex.x*r;w.data[idx++]=center.y+.07;w.data[idx++]=center.z+vertex.z*r
    }
    this.warn(w,idx,1,gold)
  }
  warningsCircle(center:Vector3,r:number,pulse:number,half=Math.PI,yaw=0){
    const w=this.warnings[this.warningsUsed++];if(!w)return
    let idx=0
    for(let i=0;i<48;i++){
      const a=yaw-half+2*half*i/48, b=a+2*half/48
      for(const [x,z] of [[0,0],[Math.sin(a)*r,Math.cos(a)*r],[Math.sin(b)*r,Math.cos(b)*r]]){
        w.data[idx++]=center.x+x;w.data[idx++]=center.y+.050;w.data[idx++]=center.z+z
      }
    }
    this.warn(w,idx,pulse)
  }
  warningsLane(origin:Vector3,dir:Vector3,length:number,width:number,pulse:number,tint=red){
    const w=this.warnings[this.warningsUsed++];if(!w)return
    let idx=0
    for(const [s,a] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){
      w.data[idx++]=origin.x+dir.x*length*a+dir.z*width*.5*s;w.data[idx++]=origin.y+.055
      w.data[idx++]=origin.z+dir.z*length*a-dir.x*width*.5*s
    }
    this.warn(w,idx,pulse,tint)
  }
  private warn(w:Warning,idx:number,pulse:number,tint=red){
    w.mesh.material.color.setHex(tint)
    w.mesh.geometry.setDrawRange(0,idx/3);w.mesh.geometry.attributes.position.needsUpdate=true
    w.mesh.material.opacity=.29+.26*pulse;w.mesh.visible=true
  }
  jet(a:Vector3,b:Vector3,r:number,t:number,evil=false){
    this.beam.visible=true
    this.core.material.color.setHex(evil?0xc6b8ff:0xd2faff)
    this.halo.material.color.setHex(evil?0x7943ff:0x21a6ff)
    ray(a,b,this.core,r*.26);ray(a,b,this.halo,r*(.77+.18*Math.sin(t*51)));ray(a,b,this.pulse,r*.57)
  }
  sphere(at:Vector3,r:number,t:number,c:number){
    this.orb.visible=true;this.orb.position.copy(at);this.orb.scale.setScalar(r)
    this.pearl.scale.setScalar(.55+.04*Math.sin(t*42));this.orbSkin.material.color.setHex(c)
    this.orbSkin.rotation.set(t*3,t*2,.32);this.orbit.rotation.set(t*4,t*3,t)
  }
  falling(at:Vector3,size:number,t:number){
    this.meteor.visible=true;this.meteor.position.copy(at);this.meteor.scale.setScalar(size)
    this.meteor.rotation.set(.4+t*.6,t*.9,.32);this.rock.scale.set(1,.96,1.18)
  }
  sheet(o:Vector3,r:number,t:number,water:boolean){
    if(r<.03)return
    const w=water?this.sea:this.shock, top=water?1.70:.90
    w.mesh.visible=w.foam.visible=true
    let j=0
    const pt=(i:number,crest:boolean)=>{
      const a=(i%nWave)*Math.PI*2/nWave, h=top*(.77+.14*Math.sin(i*7*Math.PI*2/nWave+t*12)+.09*Math.sin(i*Math.PI/2))
      const rr=crest?r:Math.max(.02,r-(water?2.1:1.28))
      w.positions[j++]=o.x+Math.sin(a)*rr;w.positions[j++]=o.y+(crest?h:.08);w.positions[j++]=o.z+Math.cos(a)*rr
    }
    for(let i=0;i<nWave;i++){
      pt(i,false);pt(i,true);pt(i+1,true);pt(i,false);pt(i+1,true);pt(i+1,false)
      const angle=i*Math.PI*2/nWave
      matrix.rotation.set(t*5+angle,angle,t*2)
      matrix.scale.set(water?.35:.22,.095+(i%4)*.05,.33)
      matrix.position.set(o.x+Math.sin(angle)*r,o.y+top*(.79+.14*Math.sin(i*7*Math.PI*2/nWave+t*12)),o.z+Math.cos(angle)*r)
      matrix.updateMatrix();w.foam.setMatrixAt(i,matrix.matrix)
    }
    w.mesh.geometry.attributes.position.needsUpdate=true;w.foam.instanceMatrix.needsUpdate=true
  }
  wyrm(o:Vector3,r:number,t:number){
    this.dragon.visible=true
    const wave=(i:number)=>{
      const a=t*9-i*.153, radius=r*(.89-.18*(i/nDragon)**2)
      return new Vector3(o.x+Math.sin(a)*radius,o.y+.30+Math.sin(Math.PI*Math.min(1,t/.89))*1.86+.32*Math.sin(a*2.9),o.z+Math.cos(a)*radius)
    }
    const h=wave(0)
    this.dragonHead.position.copy(h)
    this.dragonHead.quaternion.setFromUnitVectors(Z,d.subVectors(h,wave(1)).normalize())
    this.dragonHead.scale.setScalar(1.03)
    for(let i=0;i<nDragon;i++){
      const p=wave(i+1), e=wave(i+.05), rad=.51*(1-i/(nDragon+3))+.07
      matrix.position.copy(p).lerp(e,.49);matrix.quaternion.setFromUnitVectors(Z,d.subVectors(e,p).normalize())
      matrix.scale.set(rad,rad*.89,.46+rad*.35);matrix.updateMatrix();this.spine.setMatrixAt(i,matrix.matrix)
      matrix.position.y+=rad*.66;matrix.rotation.z=.52;matrix.scale.set(rad*.25,rad*.95,rad*.24)
      matrix.updateMatrix();this.crests.setMatrixAt(i,matrix.matrix)
    }
    this.spine.instanceMatrix.needsUpdate=this.crests.instanceMatrix.needsUpdate=true
  }
  sigil(at:Vector3,r:number,t:number){
    this.rune.visible=true;this.rune.position.copy(at).y+=.085;this.rune.scale.setScalar(r*.75);this.rune.rotation.y=t
  }
  mirror(points:Vector3[],center:Vector3,real:number,t:number,reveal:boolean){
    points.forEach((p,i)=>{
      const m=this.mirrors[i];if(!m)return
      m.visible=true;m.position.copy(p).y+=1.47
      m.rotation.y=Math.atan2(center.x-p.x,center.z-p.z)
      m.scale.setScalar(Math.max(.01,Math.min(1,t*5)))
      const rim=m.children[2] as Mesh<RingGeometry,MeshBasicMaterial>
      rim.material.color.setHex(reveal&&i===real?red:ice)
      m.children[4].visible=reveal&&i===real
    })
  }
  afterimage(at:Vector3,dir:Vector3,t:number,big:boolean){
    this.ghosts.visible=true
    for(let i=0;i<16;i++){
      const k=i/16, s=(1-k)*(big?.61:.37)
      matrix.position.copy(at).addScaledVector(dir,-k*(big?8.3:4.8));matrix.position.y+=.55+(i%3)*.30
      matrix.scale.set(s,s*1.67,s*2.3);matrix.rotation.set(.22*t,k*6+t,t*.4)
      matrix.updateMatrix();this.ghosts.setMatrixAt(i,matrix.matrix)
    }
    this.ghosts.instanceMatrix.needsUpdate=true
  }
  haloAt(at:Vector3,time:number,c:number){
    this.aura.visible=true;this.aura.position.copy(at).y+=.34+.12*Math.sin(time*6)
    this.aura.material.color.setHex(c);this.aura.scale.setScalar(1.20+.17*Math.sin(time*8));this.aura.rotation.z=time*4
  }
  spray(at:Vector3,dir:Vector3,count:number,time:number,value=ice,speed=5,gravity=9){
    for(let i=0;i<count;i++){
      const p=this.chips[this.chipIndex++%nChips]
      p.p.copy(at);p.v.set((noise()-.5)*1.3,.14+noise()*.67,(noise()-.5)*1.3).addScaledVector(dir,.95).multiplyScalar(speed*(.44+.64*noise()))
      p.end=time+(p.life=.40+noise()*.65);p.size=.055+noise()*.145;p.color=value;p.spin=noise()*6.28;p.gravity=gravity
    }
  }
  dropSpike(index:number,at:Vector3,p:number){
    const s=this.fallingSpikes[index]
    s.visible=true;s.position.copy(at).y+=1.49+8.8*(1-p*p)
    s.rotation.set(.06*Math.sin(index),index*1.7,Math.PI-.1)
    s.scale.set(.72,1.43,.77)
  }
  encased(at:Vector3,t:number,fracture:number){
    this.iceShell.visible=this.iceShellCore.visible=true
    this.iceShell.position.copy(at).y+=.94
    this.iceShellCore.position.copy(at).y+=.86
    this.iceShell.scale.set(.80,1.24,.77).multiplyScalar(1+.017*Math.sin(t*31))
    this.iceShell.rotation.y=.21+fracture*.4
    this.iceShellCore.scale.set(.66,1.17,.65)
    this.iceShellCore.rotation.y=t*.47
    this.iceShell.material.opacity=.45-fracture*.22
  }
  dazzle(at:Vector3,t:number){
    const p=Math.max(0,1-t/.32)
    this.flashPop.visible=true;this.flashPop.position.copy(at).y+=1.53
    this.flashPop.scale.setScalar(.38+1.6*(1-p));this.flashPop.material.opacity=.66*p
  }
  solidMeshes(obstacles:readonly Solid[],t:number){
    let i=0,j=0
    for(const o of obstacles){
      const grow=Math.min(1,.20+(t-o.born)*9)
      if(o.wall){
        const angle=Math.atan2(o.position.x,o.position.z)
        const h=(verdictWall.height+.43*Math.cos(angle*19)+.25*Math.sin(angle*29))*grow
        matrix.position.copy(o.position).y+=h*.5-.08
        matrix.rotation.set(.025*Math.sin(angle*13),angle,.04*Math.cos(angle*17))
        matrix.scale.set(verdictWall.width*.5,h,.53)
        matrix.updateMatrix();this.walls.setMatrixAt(j,matrix.matrix)
        this.walls.setColorAt(j++,color.setHex(o.hp/o.max<.4?0x5197c5:Math.sin(angle*11)>0?0xb1e6ff:0x88c8f1))
        continue
      }
      for(let k=0;k<3;k++){
        const angle=k*2.4+o.position.x, h=.76*(1-(k%3)*.18)*grow
        matrix.position.copy(o.position);matrix.position.x+=Math.sin(angle)*k*.23;matrix.position.z+=Math.cos(angle)*k*.23
        matrix.position.y+=h-.13
        matrix.rotation.set(.14*Math.cos(angle),angle,.20*Math.sin(angle))
        matrix.scale.set(.68,h,.68)
        matrix.updateMatrix();this.solids.setMatrixAt(i,matrix.matrix)
        this.solids.setColorAt(i++,color.setHex(o.hp/o.max<.4?0x7dc4f2:0xd6eeff))
      }
    }
    for(const [mesh,count] of [[this.solids,i],[this.walls,j]] as const){
      mesh.count=count;mesh.visible=count>0;mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
  update(dt:number,t:number){
    let i=0
    for(const p of this.chips){
      const remaining=p.end-t
      if(remaining<=0)continue
      p.p.addScaledVector(p.v,dt);p.v.y-=dt*p.gravity
      matrix.position.copy(p.p);matrix.position.y=Math.max(.07,p.p.y)
      matrix.rotation.set(t*8+p.spin,t*4,p.spin-t*5)
      matrix.scale.set(p.size,p.size*(1+Math.sin(p.spin)**2),p.size*.7).multiplyScalar(Math.min(1,remaining*5))
      matrix.updateMatrix();this.snow.setMatrixAt(i,matrix.matrix);this.snow.setColorAt(i++,color.setHex(p.color))
    }
    this.snow.count=i;this.snow.visible=i>0;this.snow.instanceMatrix.needsUpdate=true
    if(this.snow.instanceColor)this.snow.instanceColor.needsUpdate=true
  }
  dispose(){
    const geometries=new Set<BufferGeometry>(), materials=new Set<Material>()
    this.root.traverse(o=>{
      if(o instanceof Mesh){geometries.add(o.geometry);if(Array.isArray(o.material))o.material.forEach(m=>materials.add(m));else materials.add(o.material)}
      if(o instanceof InstancedMesh)o.dispose()
    })
    for(const g of [shell,fine,iceShard,unitSphere,cylinder,fang])geometries.delete(g)
    materials.delete(frost);materials.delete(frostShadow)
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.root.removeFromParent()
  }
}
