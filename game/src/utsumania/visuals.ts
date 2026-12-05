import { BoxGeometry, Object3D, PlaneGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three'
import { GanmelWarnings } from '../ganmel/warnings'
import type { MonsterModel } from '../monster-model'

export const violet=0xb363ff, teal=0x46ffda, red=0xff3745
function solid(color:number) { return new MeshBasicMaterial({color,toneMapped:false}) }
function sector(angle:number,inner=0,opacity=.26) {
  const geo=new RingGeometry(inner,1,48,1,-Math.PI/2-angle/2,angle).rotateX(-Math.PI/2)
  return new Mesh(geo,new MeshBasicMaterial({color:red,transparent:true,opacity,side:DoubleSide,depthWrite:false}))
}
export class CurseVisuals {
  readonly root=new Group()
  readonly shield=new Mesh(new SphereGeometry(1,20,12),new MeshBasicMaterial({color:0x8467ff,wireframe:true,transparent:true,opacity:.16,depthWrite:false}))
  readonly core=new Mesh(new SphereGeometry(.16,10,8),solid(0xefe1ff))
  readonly book=new Group()
  readonly page=new Group()
  private readonly floor=new Mesh(new PlaneGeometry(2,2).rotateX(-Math.PI/2),new MeshBasicMaterial({color:red,opacity:.12,transparent:true,depthWrite:false}))
  private readonly slash=new Mesh(new RingGeometry(.89,1,20,1,0,1.3),new MeshBasicMaterial({color:0xeab9ff,side:DoubleSide,transparent:true,opacity:.74,depthWrite:false}))
  readonly warning=new GanmelWarnings()
  readonly clock=new GanmelWarnings()
  readonly fields=[new GanmelWarnings(),new GanmelWarnings()]
  readonly safes=Array.from({length:6},()=>new GanmelWarnings())
  private readonly orb=new Mesh(new SphereGeometry(.24,10,7),solid(0xd677ff))
  readonly orbs=Array.from({length:8},()=>this.orb.clone())
  readonly arcs={sweep:sector(Math.PI),repel:sector(Math.PI*2/3),wave:sector(Math.PI/3),front:sector(Math.PI/3,.89,.8)}
  readonly hpBars=[this.bar(),this.bar()]
  private glyphs:Sprite[]=[]
  constructor() {
    this.root.add(this.floor,this.slash,this.shield,this.core,this.book,...this.orbs,...Object.values(this.arcs),...this.hpBars)
    for(const item of [this.warning,this.clock,...this.fields,...this.safes]) this.root.add(item.root)
    const cover=new Mesh(new BoxGeometry(.36,.04,.52),solid(0x522036))
    const paper=new Mesh(new BoxGeometry(.34,.05,.49),solid(0xe9c59e))
    paper.position.y=.042;cover.add(paper)
    cover.position.x=-.18;this.book.add(cover,this.page)
    const right=cover.clone();right.position.x=.18;this.page.add(right)
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#ff4774';ctx.font='bold 49px serif';ctx.fillText('呪',4,49)
    const material=new SpriteMaterial({map:new CanvasTexture(canvas),depthWrite:false})
    for(let i=0;i<8;i++) {const glyph=new Sprite(material);this.glyphs.push(glyph);this.root.add(glyph)}
    this.clear()
  }
  private bar(){
    const frame=new Group(),back=new Sprite(new SpriteMaterial({color:0x291b38})),fill=new Sprite(new SpriteMaterial({color:0xe9a6ff}))
    back.scale.set(1.12,.13,1);fill.scale.set(1.04,.077,1);fill.renderOrder=5;fill.material.depthTest=false
    frame.add(back,fill);return frame
  }
  health(i:number,p:Vector3,fraction:number) {
    const bar=this.hpBars[i];bar.visible=fraction>0
    bar.position.copy(p);bar.position.y+=1.7
    bar.children[1].scale.x=1.04*fraction
  }
  diary(point:Vector3,progress:number) {
    this.glyphs.forEach((s,i)=>{
      const a=i*Math.PI/4+progress*2, r=2.3-1.75*progress
      s.visible=true;s.scale.setScalar(.36+.22*progress)
      s.position.set(point.x+r*Math.cos(a),point.y+.48+(i%3)*.48,point.z+r*Math.sin(a))
    })
  }
  body(model:MonsterModel,open:boolean,rage:boolean,t:number) {
    this.shield.visible=!open;this.shield.scale.set(1.26,1.63,1.16)
    this.shield.position.copy(model.root.position);this.shield.position.y+=1.57
    this.shield.rotation.y=t*.22;this.shield.material.color.setHex(rage?0xe64864:0x8467ff)
    this.core.visible=true;this.core.position.copy(model.parts[0].center)
    this.core.scale.setScalar(open?1.3+.12*Math.sin(t*12):.7)
    this.core.material.color.setHex(open?0xffedb3:violet)
  }
  arc(kind:keyof CurseVisuals['arcs'],p:Vector3,yaw:number,r:number) {
    const mesh=this.arcs[kind];mesh.visible=true;mesh.position.copy(p);mesh.position.y+=.07
    mesh.rotation.y=yaw;mesh.scale.set(r,1,r)
  }
  dangerFloor(radius:number){
    this.floor.visible=true;this.floor.position.y=.032;this.floor.scale.set(radius,1,radius)
  }
  blade(hand:Object3D,t:number){
    this.slash.visible=true;hand.getWorldPosition(this.slash.position);hand.getWorldQuaternion(this.slash.quaternion)
    this.slash.rotateX(.8);this.slash.rotateZ(-.65+t*.9);this.slash.scale.setScalar(1.25)
    this.slash.material.opacity=.68*Math.sin(Math.PI*Math.min(1,t))
  }
  clearAttack() {
    this.floor.visible=this.slash.visible=false
    for(const item of [this.warning,this.clock,...this.safes])item.hide()
    for(const mesh of [...Object.values(this.arcs),this.book,...this.glyphs])mesh.visible=false
  }
  clear() {
    this.clearAttack()
    for(const f of this.fields)f.hide()
    for(const mesh of [...this.orbs,...this.hpBars,this.core,this.shield])mesh.visible=false
  }
  dispose() {
    this.root.removeFromParent()
    const geometry=new Set<Mesh['geometry']>(),materials=new Set<MeshBasicMaterial|SpriteMaterial>()
    this.root.traverse(node=>{
      if(node instanceof Mesh)geometry.add(node.geometry)
      if(node instanceof Mesh||node instanceof Sprite)materials.add(node.material)
    })
    geometry.forEach(g=>g.dispose());materials.forEach(m=>{m.map?.dispose();m.dispose()})
  }
}
