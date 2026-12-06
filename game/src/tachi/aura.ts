import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3 } from 'three'

// Snapshot bone segments into a fixed pool. No second skeleton or per-frame geometry allocation.
const pairs=[['Head','Neck',.095],['Chest','Pelvis',.125],['UpperL','ForeL',.044],['ForeL','HandL',.036],['UpperR','ForeR',.044],['ForeR','HandR',.036],['ThighL','ShinL',.072],['ShinL','FootL',.048],['ThighR','ShinR',.072],['ShinR','FootR',.048]] as const
const up=new Vector3(0,1,0)
function spiral(length:number,width:number,blade:boolean){
  const v:number[]=[],ix:number[]=[]
  for(let i=0;i<=28;i++){
    const t=i/28,a=t*Math.PI*(blade?2.4:3.25),w=width*Math.sin(t*Math.PI),rad=blade?.046+.014*Math.sin(a):.42+.11*Math.sin(t*Math.PI)
    for(const s of [-1,1])v.push(Math.cos(a)*rad,blade?Math.sin(a)*rad+s*w:t*length+s*w,blade?.13+t*length:Math.sin(a)*rad)
    if(i){const j=i*2;ix.push(j-2,j-1,j,j-1,j+1,j)}
  }
  const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(v,3));geo.setIndex(ix)
  return new Mesh(geo,new MeshBasicMaterial({color:blade?0xe052bd:0xbe326d,blending:AdditiveBlending,side:DoubleSide,transparent:true,opacity:.32,depthWrite:false}))
}
export class RoseAura {
  private blade=spiral(1.16,.014,true)
  private body=spiral(1.99,.031,false)
  private ghost=new InstancedMesh(new SphereGeometry(1,7,4),new MeshBasicMaterial({color:0xc5439a,transparent:true,opacity:.18,depthWrite:false}),pairs.length*3)
  private ends: [Object3D,Object3D,number][]
  private snapshots:Matrix4[][]
  private head=0
  private samples=0
  private clock=0
  private age=1
  private a=new Vector3()
  private b=new Vector3()
  private dir=new Vector3()
  private inv=new Matrix4()
  private local=new Matrix4()
  private pivot=new Object3D()
  constructor(private root:Group,sword:Object3D){
    root.add(this.body,this.ghost);sword.add(this.blade)
    this.ghost.count=0;this.ghost.frustumCulled=false
    this.ends=pairs.map(([a,b,r])=>[root.getObjectByName(a)!,root.getObjectByName(b)!,r])
    this.snapshots=Array.from({length:3},()=>this.ends.map(()=>new Matrix4()))
  }
  tick(dt:number,ki:number,quality:number,fast:boolean){
    this.clock+=dt;this.age+=dt
    this.blade.visible=ki>=30;this.body.visible=ki===100
    this.blade.rotation.z=this.clock*4;this.body.rotation.y=this.clock*1.7
    this.blade.material.opacity=(quality<=10?.21:.32)+(ki===100?.18:0)
    if(fast && this.age>.052){
      this.head=(this.head+2)%3
      const sample=this.snapshots[this.head]
      this.ends.forEach(([from,to,r],i)=>{
        from.getWorldPosition(this.a);to.getWorldPosition(this.b)
        this.dir.subVectors(this.b,this.a);const distance=this.dir.length()
        this.pivot.position.copy(this.a).lerp(this.b,.5)
        this.pivot.scale.set(r*1.2,distance*.62,r)
        this.pivot.quaternion.setFromUnitVectors(up,this.dir.normalize())
        this.pivot.updateMatrix();sample[i].copy(this.pivot.matrix)
      })
      this.samples=Math.min(3,this.samples+1);this.age=0
    }
    if(this.age>.16)this.samples=0
    this.inv.copy(this.root.matrixWorld).invert()
    const count=Math.min(quality<=10?1:quality<=14?2:3,this.samples)
    for(let j=0;j<count;j++)for(let i=0;i<this.ends.length;i++)this.ghost.setMatrixAt(j*this.ends.length+i,this.local.multiplyMatrices(this.inv,this.snapshots[(this.head+j)%3][i]))
    this.ghost.count=count*this.ends.length;this.ghost.instanceMatrix.needsUpdate=true
  }
}
