import { Camera, Frustum, Matrix4, Sphere, AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial, DoubleSide, InstancedMesh, IcosahedronGeometry, Object3D, Vector3 } from 'three'
import { clamp } from '../math'
import { colors, moves, vetoRadius, tau } from './config'
import { footprint, type Cast, type Visit } from './geometry'

// One buffer for all ground paint and energy surfaces. Warning geometry has a fixed budget
// independent of the level of secondary detail. Blade and ring interiors stay readable.
export class TreatyEffects {
  readonly root=new Group()
  private geom=new BufferGeometry()
  private positions=new Float32Array(18000*3)
  private tint=new Float32Array(this.positions.length)
  private material=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.84,depthWrite:false,side:DoubleSide,blending:AdditiveBlending,toneMapped:false})
  view?:()=>Camera|undefined
  private frustum=new Frustum()
  private viewMatrix=new Matrix4()
  private bounds=new Sphere()
  private slowDisplay=16.7
  private lastDisplay=0
  private paint=new Mesh(this.geom,this.material)
  private ink=new Color()
  private pulse=0
  private ground=0
  private vertices=0
  private active=false
  private dustColor=new Color()
  private seal=false
  private motes=new InstancedMesh(new IcosahedronGeometry(1,0),new MeshBasicMaterial({color:0xffffff}),72)
  private debris=Array.from({length:72},()=>({p:new Vector3(),v:new Vector3(),life:0,size:0}))
  private cursor=0
  private dummy=new Object3D()
  constructor(){
    this.geom.setAttribute('position',new BufferAttribute(this.positions,3).setUsage(DynamicDrawUsage))
    this.geom.setAttribute('color',new BufferAttribute(this.tint,3).setUsage(DynamicDrawUsage))
    this.geom.boundingSphere=new Sphere()
    this.motes.frustumCulled=false
    this.paint.onAfterRender=()=>{
      const now=performance.now(),delta=now-this.lastDisplay
      if(delta>4&&delta<150)this.slowDisplay+=(delta-this.slowDisplay)*.08
      this.lastDisplay=now
    }
    this.paint.renderOrder=3;this.root.add(this.paint,this.motes)
    this.clear()
  }
  clear(){this.geom.setDrawRange(0,0);this.motes.count=0;for(const p of this.debris)p.life=0}
  private vertex(x:number,y:number,z:number,f:number){
    const k=this.vertices++*3
    this.positions[k]=x;this.positions[k+1]=y+this.ground;this.positions[k+2]=z
    this.tint[k]=this.ink.r*f;this.tint[k+1]=this.ink.g*f;this.tint[k+2]=this.ink.b*f
  }
  private band(x:number,z:number,inner:number,outer:number,yaw:number,arc:number,f:number,y=.065,h=0){
    const n=Math.max(3,Math.ceil(arc*(outer<.9?3:9)))
    for(let i=0;i<n;i++){
      const a=yaw-arc/2+arc*i/n,b=a+arc/n
      const s=Math.sin(a),c=Math.cos(a),u=Math.sin(b),v=Math.cos(b)
      const point=(side:boolean,r:number,k:number)=>this.vertex(x+(side?u:s)*r,y+(r===outer?h:0),z+(side?v:c)*r,k)
      point(false,inner,f);point(false,outer,f);point(true,outer,f)
      point(false,inner,f);point(true,outer,f);point(true,inner,f)
    }
  }
  private strip(x:number,z:number,yaw:number,len:number,w:number,side:number,f:number,y=.07,endY=y){
    const s=Math.sin(yaw),c=Math.cos(yaw)
    const point=(d:number,k:number)=>this.vertex(x+s*d+c*(side+k),d===0?y:endY,z+c*d-s*(side+k),f)
    point(0,-w/2);point(len,-w/2);point(len,w/2);point(0,-w/2);point(len,w/2);point(0,w/2)
  }
  private drawShape:Visit=(x,z,i,r,yaw,arc,len,width)=>{
    const bright=this.active?1:.48+.42*this.pulse
    if(len){
      this.strip(x,z,yaw,len,width,0,this.active?.37:.14)
      for(const sign of [-1,1])this.strip(x,z,yaw,len,.085,sign*(width/2-.043),bright)
      this.strip(x,z,yaw,len,.12,0,bright*.7)
    }else{
      this.band(x,z,i,r,yaw,arc,this.active?.40:.14)
      this.band(x,z,Math.max(i,r-.10),r,yaw,arc,bright)
      if(i)this.band(x,z,i,Math.min(r,i+.10),yaw,arc,bright)
      if(arc<tau)for(const sign of [-1,1]){
        const a=yaw+sign*arc/2
        this.strip(x+i*Math.sin(a),z+i*Math.cos(a),a,r-i,.09,0,bright)
      }
      if(this.seal && !this.active){
        this.band(x,z,r*.65,r*.68,yaw,tau,bright)
        for(let j=0;j<3;j++){
          const a=j*tau/3+this.pulse*.4
          this.strip(x+Math.sin(a)*r*.82,z+Math.cos(a)*r*.82,a+5*Math.PI/6,r*1.42,.08,0,bright)
        }
      }
    }
  }
  private cracks(x:number,z:number,r:number,yaw:number,fade:number){
    for(let j=0;j<7;j++){
      const a=yaw+j*2.39996, d=r*(.29+.04*(j%3)), bend=a+Math.sin(j*7)*.59
      this.strip(x,z,a,d,.085,0,.70*fade)
      const bx=x+Math.sin(a)*d,bz=z+Math.cos(a)*d
      this.strip(bx,bz,bend,r*.40,.059,0,.47*fade)
      this.strip(bx,bz,bend-.72,r*.18,.034,0,.39*fade)
    }
  }
  impact(p:Vector3,color:number,heavy:boolean,detail:number){
    const camera=this.view?.()
    if(camera && !this.frustum.intersectsSphere(this.bounds.set(p,6)))return
    const n=Math.min(detail,this.slowDisplay>28?6:heavy?36:17)
    for(let i=0;i<n;i++){
      const b=this.debris[this.cursor++%this.debris.length],a=i*2.39996+this.cursor*.084
      const speed=1.5+(i%7)*.64
      b.p.copy(p);b.p.y+=.15;b.v.set(Math.cos(a)*speed,1.6+(i%5)*1.05,Math.sin(a)*speed)
      b.life=.38+(i%5)*.095;b.size=.04+(i%4)*.045
      this.motes.setColorAt((this.cursor-1)%this.debris.length,this.dustColor.setHex(i%3===0?color:i%3===1?0x766451:0xd6be95))
    }
  }
  update(c:Cast|undefined,face:number,dt:number,detail:number){
    this.vertices=0
    const camera=this.view?.()
    if(camera)this.frustum.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    detail=Math.min(detail,this.slowDisplay>28?6:32)
    if(c){
      const radius=c.id==='rush'?c.length+2:c.id==='beam'||c.id==='orbs'||c.id==='seals'?26:c.id==='fans'?17:12
      this.geom.boundingSphere!.set(c.origin,radius)
      if(camera&&!this.frustum.intersectsSphere(this.geom.boundingSphere!))c=undefined
    }
    if(c){
      const spec=moves[c.id],t=c.time,after=t-spec.wind
      this.active=after>=0;this.seal=c.id==='seals';this.ground=c.origin.y+.02
      this.pulse=(1+Math.sin(t*(5+11*clamp(t/spec.wind,0,1))))*.5
      this.ink.setHex(colors[spec.face<0?face:spec.face])
      if(c.id==='treaty')this.ink.setHex(after>=0?0xffe9bc:colors[Math.floor(t*4)%3])
      if(c.id==='stomp'||c.id==='march'){
        const n=c.id==='march'?3:1,r=n===3?3.2:2.8
        for(let j=0;j<n;j++){
          const p=c.feet[c.order[j]],beat=after-j*.5
          if(t>=j*.18 && beat<.13){this.active=beat>=0;this.drawShape(p.x,p.z,0,r,c.yaw,tau,0,0)}
          if(beat>=0&&beat<.64)this.cracks(p.x,p.z,r,c.yaw+j,1-beat/.64)
        }
      }else if(after<spec.active)footprint(c,t,t,this.drawShape)
      if(c.id==='veto'){
        const {x,z}=c.origin
        if(after<0){
          const radius=vetoRadius*(1-t/spec.wind)
          for(let j=0;j<3;j++){
            this.ink.setHex(colors[j])
            const a=tau*j/3+t*1.8
            this.band(x,z,radius*.88,radius,a,1.62,.96,.09)
            this.band(x,z,.12,.24,a,1.75,.72,-after*3.6,.45)
          }
        }else if(after<.55){
          const fade=1-after/.55
          this.cracks(x,z,vetoRadius,c.yaw,fade)
          this.band(x,z,.16,.48,c.yaw,tau,.95*fade,.1,3.7*fade)
          this.band(x,z,vetoRadius-.2,vetoRadius,c.yaw,tau,.63*fade,.08,.8*fade)
        }
      }
      if(c.id==='rush'&&after>=0&&after<spec.active+.65){
        const n=Math.min(10,Math.ceil(10*after/spec.active))
        for(let j=0;j<n;j++){
          const sign=j%2?1:-1,d=j*c.length/10
          const x=c.origin.x+Math.sin(c.yaw)*d+Math.cos(c.yaw)*sign
          const z=c.origin.z+Math.cos(c.yaw)*d-Math.sin(c.yaw)*sign
          for(let k=0;k<3;k++)this.strip(x,z,c.yaw+.05*sign,1.3,.047,(k-1)*.14,.72)
        }
      }
      if(c.id==='beam' && after>=spec.active && after<spec.active+.9){
        for(let i=0;i<(detail>10?7:3);i++){
          const v=(after-spec.active+i*.13)%1
          this.band(c.origin.x+Math.sin(i*5+v)*.8,c.origin.z+Math.cos(i*5)*.8,.16+v*.3,.20+v*.3,i*.73,3,.37*(1-v),4.6+v*1.8,.14)
        }
      }
      if(c.id==='spin' && after>=0 && after<spec.active && detail>8)for(let i=1;i<=3;i++)
        this.band(c.origin.x,c.origin.z,3.1,6.4,c.yaw+tau*after/spec.active-i*.115,.13,.32/i,1.5,-.55)
      if(c.id==='treaty' && after>=0 && after<1.2)this.cracks(c.origin.x,c.origin.z,10,c.yaw,1-after/1.2)
      if(c.id==='wave' && after>=0 && after<spec.active){
        const r=3.8+6.2*after/spec.active
        this.band(c.origin.x,c.origin.z,r-1.18,r,c.yaw,tau,.34,.16,.62)
      }
      if(c.id==='beam' && after>=0 && after<spec.active){
        for(let i=0;i<3;i++)this.strip(c.origin.x,c.origin.z,c.yaw,24,2.4-i*.89,0,.30+i*.28,4.58-i*.12,.6+i*.12)
      }
      if(c.id==='orbs' && after<spec.active){
        const rad=2.8+Math.max(0,after)*9
        for(let i=0;i<12;i++){
          const a=c.yaw+tau*i/12,x=c.origin.x+rad*Math.sin(a),z=c.origin.z+rad*Math.cos(a)
          this.band(x,z,0,.33,a,tau,.95,.7,.23)
          if(after>0)this.strip(x,z,a+Math.PI,.88,.22,0,.44,.8,.7)
        }
      }
      if(c.id==='spin'&&after>=0&&after<spec.active)this.band(c.origin.x,c.origin.z,2.65,6.5,c.yaw+tau*after/spec.active,.16,1,1.5,-.55)
      if(c.id==='seals'&&after>=0&&after<.42)for(const p of c.seals)this.band(p.x,p.z,2.8,2.48,c.yaw,tau,.55*(1-after/.42),.1,4*(1-after/.42))
      if(c.id==='treaty'&&after<0 && detail>8)for(let j=0;j<3;j++){
        this.ink.setHex(colors[j]);const r=1+(1-t/spec.wind)*7
        this.band(c.origin.x,c.origin.z,r,r+.2,t*3+j*tau/3,1.7,.8,1+t/spec.wind*2,.4)
      }
      if(c.id==='treaty'&&after>=0&&after<.8)for(let i=0;i<3;i++){
        const r=Math.min(10,.6+after*(29-i*5))
        this.band(c.origin.x,c.origin.z,r-.45,r,0,tau,(1-after/.8)*.72,.1,.65+i*.65)
      }
    }
    this.geom.setDrawRange(0,this.vertices)
    if(this.vertices)for(const a of Object.values(this.geom.attributes)){
      const attr=a as BufferAttribute;attr.clearUpdateRanges();attr.addUpdateRange(0,this.vertices*3);attr.needsUpdate=true
    }
    let count=0
    for(let i=0;i<Math.min(this.cursor,this.debris.length);i++){
      const b=this.debris[i];if(b.life>0){b.life-=dt;b.v.y-=11*dt;b.p.addScaledVector(b.v,dt);count=i+1}
      this.dummy.position.copy(b.p);this.dummy.scale.setScalar(b.life<=0?0:b.size*Math.min(1,b.life*6))
      this.dummy.rotation.set(i+b.life*6,i*2+b.life*3,0);this.dummy.updateMatrix();this.motes.setMatrixAt(i,this.dummy.matrix)
    }
    this.motes.count=count;this.motes.instanceMatrix.needsUpdate=true
    if(this.motes.instanceColor)this.motes.instanceColor.needsUpdate=true
  }
  dispose(){this.root.removeFromParent();this.geom.dispose();this.material.dispose();this.motes.geometry.dispose();this.motes.material.dispose();this.motes.dispose()}
}
