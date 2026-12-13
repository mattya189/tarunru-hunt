import { BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, RingGeometry, Vector3 } from 'three'
import { clamp, forward } from '../math'
import type { Cast } from './cast'

const ink=0x1a092e, violet=0xca65ff
function mesh(g:BufferGeometry,color:number,opacity:number){
  return new Mesh(g,new MeshBasicMaterial({color,transparent:true,opacity,side:DoubleSide,depthWrite:false}))
}
export class BirdEffects {
  root=new Group()
  private slash=mesh(new RingGeometry(.77,1,30,1,Math.PI/2-1.25,2.5),0xf8adff,.85)
  private outer=mesh(new RingGeometry(.962,1,80),violet,.91)
  private inner=mesh(new RingGeometry(.975,1,64),0x98ffec,.96)
  private seal=mesh(new RingGeometry(.86,1,6),0xfaadff,.85)
  private disc=mesh(new RingGeometry(0,1,64),0x6d00b0,.25)
  private column=mesh(new CylinderGeometry(.55,1,10,12,1,true),0xcc8cff,.78)
  private lane=mesh(new BoxGeometry(1,.035,1),violet,.39)
  private ghost=new Group()
  private feather=new InstancedMesh(new BufferGeometry().setAttribute('position',new Float32BufferAttribute([
    0,0,1,-.24,.11,.22,0,.05,-1,0,0,1,0,.05,-1,.21,.09,.38,
    0,0,1,0,.05,-1,.02,-.1,.1],3)),new MeshBasicMaterial({color:ink,side:DoubleSide}),32)
  private temp=new Object3D()
  private direction=new Vector3()
  constructor(){
    this.root.add(this.slash,this.outer,this.inner,this.seal,this.disc,this.column,this.lane,this.ghost,this.feather)
    for(const shape of [this.slash,this.outer,this.inner,this.seal,this.disc])shape.rotation.x=-Math.PI/2
    this.feather.frustumCulled=false
    for(let i=-4;i<=4;i++){
      const wing=mesh(this.feather.geometry,0x9a36ff,.6)
      wing.position.set(i*.54,2.6-Math.abs(i)*.19,-.17*Math.abs(i))
      wing.rotation.set(.44,0,i*.16)
      wing.scale.set(.98,2,1.7)
      this.ghost.add(wing)
    }
    this.clear()
  }
  clear(){
    this.root.visible=true
    for(const obj of this.root.children)obj.visible=false
    this.feather.count=0
  }
  private circle(obj:Mesh,p:Vector3,r:number){
    obj.visible=true;obj.position.copy(p).y+=.085;obj.scale.setScalar(r)
  }
  private plume(x:number,y:number,z:number,yaw:number,roll:number,size:number){
    const o=this.temp
    o.position.set(x,y,z);o.rotation.set(.12,yaw,roll,'YXZ');o.scale.setScalar(size)
    o.updateMatrix()
    this.feather.setMatrixAt(this.feather.count++,o.matrix)
  }
  draw(c:Cast|undefined,time:number,m:Vector3,awake:number,quality:number){
    for(const obj of this.root.children)obj.visible=false
    this.feather.count=0
    if(c && c.time<c.wind+c.active){
      const {id,origin,yaw,travel,target,counter}=c,t=c.time-c.wind
      const u=clamp(t/travel,0,1)
      const ring=id==='ring',final=id==='ruin'&&c.events>=3
      const point=id==='mark'||id==='dive'||id==='ruin'?target:origin
      const radius=ring?25-21*u:final?28:id==='mark'||id==='ruin'?3:id==='dive'?4.5:id==='sweep'?5:id==='purge'?12:0
      if(id==='claw'||id==='triple'){
        this.circle(this.slash,m,3.5)
        this.slash.rotation.z=yaw+Math.PI
        this.slash.material.opacity=t<0?.38:.92
      }
      if(radius){
        this.circle(this.outer,point,radius)
        if(ring||final)this.circle(this.inner,origin,4)
        else {
          this.circle(this.disc,point,radius)
          this.circle(this.seal,point,radius*.79)
          this.seal.rotation.z=time*2.5
        }
      }
      if(id==='ruin'&&c.events>0&&c.events<=3&&t-(c.events-1)*.67<.32)this.column.visible=true
      else if(id==='ruin'){this.column.position.copy(point).y+=5;this.column.scale.set(3,1,3)}
      if((c.length&&t<=0)||counter&&counter.at>c.time){
        const a=counter?.yaw??yaw,len=counter?24:c.length
        this.lane.visible=true
        this.lane.position.copy(origin).addScaledVector(forward(a,this.direction),len*.5).y+=.09
        this.lane.scale.set(counter?1.35:3,.8,len);this.lane.rotation.y=a
      }
      if(id==='fan'||id==='bind'||counter){
        const age=counter?c.time-counter.at:t
        const d=Math.max(0,age)*(id==='bind'?20:24)/(counter?.6:travel)
        for(let i=id==='fan'?-3:0;i<=(id==='fan'?3:0);i++){
          if(d>c.ranges[i+3])continue
          const a=(counter?.yaw??yaw)+i*.17
          this.plume(origin.x+Math.sin(a)*(d||1),origin.y+1.3,origin.z+Math.cos(a)*(d||1),a,time*9,counter?1.3:.86)
        }
      }
      if(id==='echo'&&t>=.65){
        this.ghost.visible=true;this.ghost.rotation.y=yaw
        this.ghost.position.copy(origin).addScaledVector(forward(yaw,this.direction),c.length*clamp((t-.65)/travel,0,1))
      }
      if(c.length&&t>0&&t<travel){
        for(let i=1;i<=9;i++){
          const d=Math.max(0,c.length*u-i*.42)
          this.plume(origin.x+Math.sin(yaw)*d+Math.cos(i),m.y+1.9+Math.sin(i),origin.z+Math.cos(yaw)*d+Math.sin(i),yaw,i,1.6-i*.1)
        }
      }
    }
    if(awake||c&&c.time<c.wind+c.active){
      const count=quality<12?6:13
      for(let i=0;i<count;i++){
        const a=2*Math.PI*i/count+time*2.4,h=(time+i*.61)%1
        const r=c?.id==='absorb'?(1-h)*3:1.6+h
        this.plume(m.x+Math.sin(a)*r,m.y+1+3*h,m.z+Math.cos(a)*r,a+1.4,a,.17+.19*h)
      }
    }
    if(this.feather.count){this.feather.visible=true;this.feather.instanceMatrix.needsUpdate=true}
  }
}
