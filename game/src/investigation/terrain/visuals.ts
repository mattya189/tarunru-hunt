import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  OctahedronGeometry, type Scene,
} from 'three'
import type { Arena } from '../../world'

class Batch {
  readonly geometry=new BufferGeometry()
  private readonly positions=new Float32Array(12000*3)
  private readonly colors=new Float32Array(this.positions.length)
  private readonly position=new BufferAttribute(this.positions,3).setUsage(DynamicDrawUsage)
  private readonly color=new BufferAttribute(this.colors,3).setUsage(DynamicDrawUsage)
  private offset=0

  constructor(){
    this.geometry.setAttribute('position',this.position)
    this.geometry.setAttribute('color',this.color)
  }
  start(){this.offset=0}
  vertex(x:number,y:number,z:number,c:Color){
    if(this.offset>=this.positions.length)return
    this.positions[this.offset]=x
    this.colors[this.offset++]=c.r
    this.positions[this.offset]=y
    this.colors[this.offset++]=c.g
    this.positions[this.offset]=z
    this.colors[this.offset++]=c.b
  }
  end(){
    this.geometry.setDrawRange(0,this.offset/3)
    if(!this.offset)return
    this.position.clearUpdateRanges();this.position.addUpdateRange(0,this.offset);this.position.needsUpdate=true
    this.color.clearUpdateRanges();this.color.addUpdateRange(0,this.offset);this.color.needsUpdate=true
  }
}

export class TerrainVisuals {
  readonly root=new Group()
  private readonly paint=new Color()
  private readonly outline=new Batch()
  private readonly ground=new Batch()
  private readonly object=new Object3D()
  private readonly facet=new OctahedronGeometry(1,0)
  private readonly fillMaterial=new MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.37,depthWrite:false,side:DoubleSide,forceSinglePass:true})
  private readonly outlineMaterial=new LineBasicMaterial({vertexColors:true,transparent:true,opacity:.98,depthWrite:false})
  private readonly shardMaterial=new MeshStandardMaterial({roughness:.37,metalness:.28,emissive:0x1a343c})
  private readonly outlineMesh=new LineSegments(this.outline.geometry,this.outlineMaterial)
  private readonly groundMesh=new Mesh(this.ground.geometry,this.fillMaterial)
  private readonly shards=new InstancedMesh(this.facet,this.shardMaterial,128)
  private instances=0
  private particleLimit=48

  constructor(scene:Scene,private readonly arena:Arena){
    this.root.name='investigation-terrain'
    for(const mesh of [this.outlineMesh,this.groundMesh,this.shards]){
      mesh.frustumCulled=false
      this.root.add(mesh)
    }
    this.groundMesh.renderOrder=4
    this.outlineMesh.renderOrder=5
    this.shards.instanceMatrix.setUsage(DynamicDrawUsage)
    this.shards.count=0
    scene.add(this.root)
  }
  quality(low:boolean){this.particleLimit=low?20:48}
  begin(){this.outline.start();this.ground.start();this.instances=0}
  end(){
    this.outline.end();this.ground.end()
    this.shards.count=this.instances
    if(this.instances){this.shards.instanceMatrix.needsUpdate=true;if(this.shards.instanceColor)this.shards.instanceColor.needsUpdate=true}
  }
  dispose(){
    this.root.removeFromParent();this.root.clear()
    this.outline.geometry.dispose();this.ground.geometry.dispose()
    this.shards.dispose();this.facet.dispose()
    this.fillMaterial.dispose();this.outlineMaterial.dispose();this.shardMaterial.dispose()
  }
  private vertex(b:Batch,x:number,z:number,lift=.045){
    b.vertex(x,this.arena.height(x,z)+lift,z,this.paint)
  }
  line(ax:number,az:number,bx:number,bz:number,color:number,ay=.07,by=ay){
    this.paint.setHex(color)
    this.vertex(this.outline,ax,az,ay);this.vertex(this.outline,bx,bz,by)
  }
  arrow(x:number,z:number,dx:number,dz:number,size:number,color:number){
    const fx=x+dx*size,fz=z+dz*size
    this.line(x,z,fx,fz,color)
    this.line(fx,fz,fx-dx*size*.55+dz*size*.36,fz-dz*size*.55-dx*size*.36,color)
    this.line(fx,fz,fx-dx*size*.55-dz*size*.36,fz-dz*size*.55+dx*size*.36,color)
  }
  band(ax:number,az:number,bx:number,bz:number,half:number,color:number,paint:boolean){
    const length=Math.hypot(bx-ax,bz-az)
    if(length<.001)return
    const nx=(bz-az)*half/length,nz=(ax-bx)*half/length,steps=Math.ceil(length/1.1)
    for(let i=0;i<steps;i++){
      const x=ax+(bx-ax)*i/steps,z=az+(bz-az)*i/steps
      const u=ax+(bx-ax)*(i+1)/steps,v=az+(bz-az)*(i+1)/steps
      this.line(x+nx,z+nz,u+nx,v+nz,color)
      this.line(x-nx,z-nz,u-nx,v-nz,color)
      if(i===0 || i===steps-1)this.line(x+nx,z+nz,x-nx,z-nz,color)
      if(i===steps-1)this.line(u+nx,v+nz,u-nx,v-nz,color)
      if(paint){
        this.paint.setHex(color)
        const b=this.ground
        this.vertex(b,x+nx,z+nz);this.vertex(b,x-nx,z-nz);this.vertex(b,u+nx,v+nz)
        this.vertex(b,u+nx,v+nz);this.vertex(b,x-nx,z-nz);this.vertex(b,u-nx,v-nz)
      }
    }
  }
  /** Quad with independently clipped left/right endpoints. Terrain follows all four corners. */
  strip(ax:number,az:number,bx:number,bz:number,cx:number,cz:number,dx:number,dz:number,color:number,fill:boolean,cap=false){
    this.line(ax,az,cx,cz,color);this.line(bx,bz,dx,dz,color)
    if(cap){this.line(ax,az,bx,bz,color);this.line(cx,cz,dx,dz,color)}
    if(fill){
      this.paint.setHex(color);const g=this.ground
      this.vertex(g,ax,az);this.vertex(g,bx,bz);this.vertex(g,cx,cz)
      this.vertex(g,cx,cz);this.vertex(g,bx,bz);this.vertex(g,dx,dz)
    }
  }
  ring(x:number,z:number,inside:number,outside:number,color:number,fill:boolean,dashed=false,wall=0,square=false){
    if(outside<=0)return
    const sides=square?64:48
    for(let i=0;i<sides;i++){
      const a=i*2*Math.PI/sides,b=(i+1)*2*Math.PI/sides
      let ax=Math.cos(a),az=Math.sin(a),bx=Math.cos(b),bz=Math.sin(b)
      if(square){
        const u=Math.max(Math.abs(ax),Math.abs(az)),v=Math.max(Math.abs(bx),Math.abs(bz))
        ax/=u;az/=u;bx/=v;bz/=v
      }
      const ox=x+ax*outside,oz=z+az*outside,px=x+bx*outside,pz=z+bz*outside
      const ix=x+ax*inside,iz=z+az*inside,jx=x+bx*inside,jz=z+bz*inside
      if(!dashed||i%2===0){
        this.line(ox,oz,px,pz,color)
        if(inside>0&&fill)this.line(ix,iz,jx,jz,color)
      }
      if(!fill&&!wall)continue
      this.paint.setHex(color)
      const g=this.ground
      this.vertex(g,ox,oz);this.vertex(g,px,pz);this.vertex(g,ix,iz,wall||.045)
      this.vertex(g,px,pz);this.vertex(g,jx,jz,wall||.045);this.vertex(g,ix,iz,wall||.045)
    }
  }
  stone(x:number,z:number,height:number,radius:number,tall:number,color:number,yaw:number,shift=0){
    this.object.position.set(x,this.arena.height(x,z)+height,z)
    this.object.scale.set(radius,tall,radius)
    this.object.rotation.set(shift,yaw,shift*.65)
    this.object.updateMatrix()
    this.shards.setMatrixAt(this.instances,this.object.matrix)
    this.shards.setColorAt(this.instances++,this.paint.setHex(color))
  }
  particles(x:number,z:number,radius:number,age:number,color:number,mode:'burst'|'float'|'restore',seed=0){
    const count=this.particleLimit<=20?5:11
    for(let i=0;i<count&&this.instances<128;i++){
      const a=i*2.39996+seed, phase=(i*.103+age*.85)%1
      const t=mode==='burst'?Math.min(1,Math.max(0,age)):phase
      const path=mode==='restore'?1-t:t
      const r=radius*(.18+.85*path)
      const y=mode==='burst'?.15+Math.sin(t*Math.PI)*(1.15+(i%4)*.16):.17+phase*(.9+i%3*.2)
      const size=(.12+(i%4)*.04)*(mode==='burst'?1-t*.96:1)
      this.stone(x+Math.cos(a)*r,z+Math.sin(a)*r,y,size,size*1.35,color,a+age,age)
    }
  }
}
