import {BufferGeometry,Float32BufferAttribute,Color,Group,InstancedMesh,MeshBasicMaterial,MeshLambertMaterial,Object3D,DoubleSide,RingGeometry,CylinderGeometry,Vector3,type Material} from 'three'
import type {LeafField} from './fields'
const autumnColors=[0xff8e23,0xda2527,0xad3214,0xf3bd42]
export const crimson=0xda2527, ember=0xff8e23, wine=0x71102d, ivory=0xffef9b, safe=0x8cf6ce
function maple(){
  const shape=[[0,1],[.13,.46],[.43,.73],[.38,.32],[.79,.47],[.63,.16],[.94,.20],[.73,-.03],[.83,-.14],[.35,-.31],[.44,-.44],[.09,-.39],[.03,-.83],[-.035,-.85],[-.07,-.39],[-.45,-.45],[-.35,-.30],[-.82,-.16],[-.73,-.02],[-.94,.19],[-.63,.16],[-.79,.47],[-.38,.32],[-.43,.73],[-.13,.46]]
  const pos:number[]=[],col:number[]=[]
  shape.forEach(([x,y],i)=>{const [u,v]=shape[(i+1)%shape.length];pos.push(0,.16,-.08,x,.03*Math.sin(i*1.7),y,u,.03*Math.sin((i+1)*1.7),v);const light=i%2?.87:1;col.push(.9,.69,.39,light,light,.86,1,.94,.85)})
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(pos,3));g.setAttribute('color',new Float32BufferAttribute(col,3));g.computeVertexNormals();return g
}
class Batch{
  mesh:InstancedMesh; used=0
  constructor(g:BufferGeometry,m:Material,limit:number,root:Group){this.mesh=new InstancedMesh(g,m,limit);this.mesh.frustumCulled=false;this.mesh.count=0;root.add(this.mesh)}
  add(o:Object3D,c:Color){if(this.used>=this.mesh.instanceMatrix.count)return;o.updateMatrix();this.mesh.setMatrixAt(this.used,o.matrix);this.mesh.setColorAt(this.used++,c)}
  flush(){
    this.mesh.count=this.used
    if(!this.used)return
    for(const attribute of [this.mesh.instanceMatrix,this.mesh.instanceColor]){
      if(!attribute)continue
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0,this.used*attribute.itemSize)
      attribute.needsUpdate=true
    }
  }
}
export class AutumnVisuals{
  root=new Group(); quality='high';private obj=new Object3D();private colors=new Map<number,Color>();private tmp=new Vector3()
  private leaves=new Batch(maple(),new MeshLambertMaterial({side:DoubleSide,vertexColors:true}),3500,this.root)
  private rings=new Batch(new RingGeometry(.94,1,64).rotateX(-Math.PI/2),new MeshBasicMaterial({side:DoubleSide,transparent:true,opacity:.86,depthWrite:false}),180,this.root)
  private strokes=new Batch(new CylinderGeometry(1,1,1,8),new MeshBasicMaterial({transparent:true,opacity:.86,depthWrite:false}),400,this.root)
  private marks=new Batch(new RingGeometry(.015,1,48).rotateX(-Math.PI/2),new MeshBasicMaterial({transparent:true,opacity:.18,depthWrite:false}),70,this.root)
  private batches=[this.leaves,this.rings,this.strokes,this.marks]
  begin(){this.root.visible=true;for(const b of this.batches)b.used=0}
  finish(){for(const b of this.batches)b.flush()}
  private tint(hex:number){
    let color=this.colors.get(hex)
    if(!color){color=new Color(hex);this.colors.set(hex,color)}
    return color
  }
  private put(b:Batch,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx:number,ry:number,rz:number,c:number){
    const o=this.obj;o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.rotation.set(rx,ry,rz);b.add(o,this.tint(c))
  }
  leaf(x:number,y:number,z:number,size:number,angle:number,tilt:number,c:number){
    this.put(this.leaves,x,y,z,size,size,size,tilt,angle,.25*Math.sin(angle),c)
  }
  ring(p:Vector3,r:number,c:number,h=.034){this.put(this.rings,p.x,h+p.y,p.z,r,1,r,0,0,0,c)}
  disc(p:Vector3,r:number,c:number){this.put(this.marks,p.x,p.y+.022,p.z,r,1,r,0,0,0,c)}
  line(a:Vector3,b:Vector3,width:number,c:number,h=.10){
    const o=this.obj;o.position.copy(a).lerp(b,.5);o.position.y+=h
    this.tmp.subVectors(b,a);const l=this.tmp.length();if(l<.001)return
    o.quaternion.setFromUnitVectors(up,this.tmp.multiplyScalar(1/l));o.scale.set(width,l,width);this.strokes.add(o,this.tint(c))
  }
  stream(a:Vector3,b:Vector3,t:number,width:number,c:number,count=15,helix=.28){
    this.line(a,b,width,c);const angle=Math.atan2(b.x-a.x,b.z-a.z)
    for(let i=0;i<count;i++){const f=(i/count+t*1.8)%1,q=f*22-t*9
      this.leaf(a.x+(b.x-a.x)*f+Math.cos(angle)*Math.cos(q)*helix,a.y+(b.y-a.y)*f+.23+Math.sin(q)*helix,a.z+(b.z-a.z)*f-Math.sin(angle)*Math.cos(q)*helix,.13+width*.7,q,1.1,c===ivory?crimson:ember)}
  }
  vortex(p:Vector3,t:number,r:number,height:number,count:number,c:number){
    for(let i=0;i<count;i++){const f=((i*.618+t*.48)%1+1)%1,a=t*6+i*2.40+f*4,d=r*(.32+.68*f)
      this.leaf(p.x+Math.sin(a)*d,p.y+f*height,p.z+Math.cos(a)*d,.12+.17*f,a,1.1,f<.36?wine:c)}
  }
  field(f:LeafField,time:number,rage:boolean,strength:number,player:Vector3){
    if(f.echo||strength<=0)return
    const p=f.p,r=f.r*strength,wake=f.flare,excited=f.reserved.size>0,h=f.safe?2.5:wake*1.9+(excited?.5:.15)
    this.disc(p,r,f.safe?safe:rage?wine:0x9c4819)
    this.ring(p,r,f.safe?safe:excited?crimson:0xb86524)
    const dx=p.x-player.x,dz=p.z-player.z
    const distant=dx*dx+dz*dz>144 && !f.safe && !excited && !wake
    const n=this.quality==='low'?(distant?27:54):this.quality==='medium'?80:112
    for(let i=0;i<n;i++){
      const u=(i*.61803398875+f.id*.193)%1,theta=time*(.28+.6*u+(excited?.74:0))*(i%7===0?-1:1)+i*2.399+f.id
      const d=r*Math.sqrt(u),y=.055+h*(.3+.7*Math.sin(theta+i)**2)*(f.safe?Math.sqrt(1-u):u)
      this.leaf(p.x+Math.cos(theta)*d-f.drift.x*u*.19,p.y+y,p.z+Math.sin(theta)*d-f.drift.z*u*.19,.13+.19*((i*17%23)/23),theta+i,.22+.7*wake+u*.35,f.safe?(i%4===0?safe:ivory):rage?(i%3?wine:crimson):autumnColors[i%4])
    }
    if(f.safe){for(let i=0;i<5;i++)this.ring(p,r*Math.cos(i*.28),i%2?safe:ivory,.06+Math.sin(i*.28)*2.5)}
  }
  dispose(){this.root.removeFromParent();for(const b of this.batches){b.mesh.dispose();b.mesh.geometry.dispose();(b.mesh.material as Material).dispose()}}
}
const up=new Vector3(0,1,0)
