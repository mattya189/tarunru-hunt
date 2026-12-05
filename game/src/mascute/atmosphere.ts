import { Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

function spiritShell(ghost:Object3D){
  const pieces:ConvexGeometry[]=[]
  ghost.updateWorldMatrix(true,true)
  ghost.traverse(o=>{
    if(!(o instanceof Mesh)||!/(Spirit_Body|Ghost_Hand)/.test(o.name))return
    const position=o.geometry.attributes.position,points:Vector3[]=[]
    const step=Math.max(1,Math.floor(position.count/120))
    for(let i=0;i<position.count;i+=step){
      const p=new Vector3().fromBufferAttribute(position,i)
      o.localToWorld(p);ghost.worldToLocal(p);points.push(p)
    }
    if(points.length>=4)pieces.push(new ConvexGeometry(points))
  })
  const shape=pieces.length?mergeGeometries(pieces)!:new SphereGeometry(.75,9,5)
  pieces.forEach(p=>p.dispose())
  return shape
}
export class GhostAtmosphere{
  readonly root=new Group()
  private readonly lens=new Mesh(new TorusGeometry(1,.048,6,48),new MeshPhysicalMaterial({
    color:0xdac7ff,roughness:.12,metalness:0,transmission:.95,thickness:.5,ior:1.32,transparent:true,opacity:.43,depthWrite:false
  }))
  private readonly traces:Mesh<ReturnType<typeof spiritShell>,MeshBasicMaterial>[]=[]
  private readonly vitality=new Float32Array(4)
  private next=0
  constructor(ghost:Object3D){
    this.root.add(this.lens);this.lens.visible=false
    const hull=spiritShell(ghost)
    for(let i=0;i<this.vitality.length;i++){
      const mesh=new Mesh(hull,new MeshBasicMaterial({color:0x392043,transparent:true,depthWrite:false}))
      mesh.visible=false;this.root.add(mesh);this.traces.push(mesh)
    }
  }
  reset(){
    this.lens.visible=false;this.vitality.fill(0);this.traces.forEach(mesh=>mesh.visible=false);this.next=0
  }
  frame(dt:number){
    this.lens.visible=false
    for(let i=0;i<this.traces.length;i++){
      const t=Math.max(0,this.vitality[i]-dt);this.vitality[i]=t
      const mesh=this.traces[i];mesh.visible=t>0
      if(t){mesh.material.opacity=.32*t/.39;mesh.position.y+=dt*.23}
    }
  }
  echo(position:Vector3,yaw:number){
    const i=this.next++%this.traces.length,mesh=this.traces[i]
    this.vitality[i]=.39;mesh.visible=true;mesh.position.copy(position);mesh.rotation.y=yaw
  }
  refract(position:Vector3,radius:number,yaw?:number){
    this.lens.visible=true;this.lens.position.copy(position);this.lens.position.y+=.085
    this.lens.rotation.set(yaw===undefined?-Math.PI/2:.56,yaw??0,yaw===undefined?0:.48,'YXZ')
    this.lens.scale.set(radius,radius*(yaw===undefined?1:.23),Math.min(3,radius))
  }
}
