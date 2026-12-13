import {Group,Mesh,MeshBasicMaterial,RingGeometry,SphereGeometry,Vector3,DoubleSide,type Object3D} from 'three'
import type {Battle} from '../battle'
import type {Effects} from '../effects'
import {releaseRenderTrees} from '../release-render-tree'
export const q=(n:number)=>Math.round(n*100)/100
export const xyz=(v:Vector3)=>[q(v.x),q(v.y),q(v.z)]
export type Mark=[number[],number,number]  // negative radius is a projectile
type Call=[number,unknown[]]
type Method=(...args:any[])=>unknown
function pack(_key:string,value:unknown){
  if(value instanceof Vector3)return {v3:xyz(value)}
  if(value instanceof Set||typeof value==='function')return undefined
  if(typeof value==='number')return q(value)
  return value
}
function unpack(_key:string,value:any){
  if(value&&Array.isArray(value.v3))return new Vector3().fromArray(value.v3)
  return value
}
// Fixed, local allowlist of presentation methods. Never dispatch a member name received over RTC.
export class Stage{
  private calls=new Map<number,Call>()
  private undo:(()=>void)[]=[]
  private handlers:Method[]=[]
  private effects:Call[]=[]
  private poseOwner=new Map<number,Battle>()
  private renderStep=0
  private busy=false
  readonly root=new Group()
  private marks:Mesh<RingGeometry|SphereGeometry,MeshBasicMaterial>[]=[]
  private ball=new SphereGeometry(1,8,6)
  private ring=new RingGeometry(.89,1,42).rotateX(-Math.PI/2)
  constructor(readonly host:boolean,boss:Battle,seats:Battle[],fx:Effects){
    const watch=(target:object|undefined,names:string[],group:number)=>{
      for(const name of names){
        const object=target as Record<string,Method>|undefined
        const original=object?.[name]
        const index=this.handlers.length
        this.handlers.push((...args)=>original?.apply(object,args))
        if(!host||!object||typeof original!=='function')continue
        this.undo.push(()=>{object[name]=original})
        object[name]=(...args)=>{
          if(this.busy)return original.apply(object,args)
          this.busy=true
          try{
            if(group>=0||this.effects.length<18){
              try{
                const data=JSON.stringify(args,pack)
                if(data.length<2400){
                  const call:Call=[index,JSON.parse(data)]
                  if(group>=0)this.calls.set(group,call)
                  else this.effects.push(call)
                }
              }catch{/* Custom GPU objects never travel. */}
            }
            return original.apply(object,args)
          }finally{this.busy=false}
        }
      }
    }
    let group=0
    for(const seat of seats){
      const from=this.handlers.length
      watch(seat.hunter,['pose','poseNaganotama'],group)
      watch(seat.hunter.tachiModel,['pose'],group)
      watch(seat.clientModel,['pose'],group++)
      for(let i=from;i<this.handlers.length;i++)this.poseOwner.set(i,seat)
    }
    for(const model of boss.coopModels){
      watch(model,['animate','poseGhost','poseWraith','poseKokko','posePou','poseGaldhand','poseKabamagia','poseRigid','poseWyvern','poseMakua'],group++)
      watch(model,['setFlightOffset'],group++)
    }
    watch((boss as unknown as {rig?:object}).rig,['pose'],group++)
    watch((boss as unknown as {visuals?:object}).visuals,['draw'],group++)
    watch(fx,['sound','hit','heal','damageTick','ring','burst','pellet','spiralShot','miss'],-1)
  }
  capture(){return [...this.calls.values()]}
  drain(){return this.effects.splice(0)}
  replay(calls:Call[],view?:Battle){
    if(view)this.renderStep++

    for(const [id,args] of calls.slice(0,48)){
      if(!Number.isSafeInteger(id)||!Array.isArray(args))continue
      // Thin distant ally animation only. Positions and hit volumes remain authoritative.
      const ally=this.poseOwner.get(id)
      if(view&&ally&&ally!==view&&this.renderStep%2&&view.p.distanceToSquared(ally.p)>18*18)continue
      try{this.handlers[id]?.(...JSON.parse(JSON.stringify(args),unpack).map((a:unknown)=>a??undefined))}catch{/* Ignore one unsupported cosmetic event. */}
    }
  }
  paint(marks:Mark[]){
    let i=0
    for(const [point,size,color] of marks.slice(0,64)){
      let mesh=this.marks[i++]
      if(!mesh){
        mesh=new Mesh(this.ring,new MeshBasicMaterial({transparent:true,side:DoubleSide,depthWrite:false,toneMapped:false}))
        this.root.add(mesh);this.marks.push(mesh)
      }
      mesh.visible=true;mesh.geometry=size<0?this.ball:this.ring
      mesh.position.fromArray(point);mesh.position.y+=.075
      mesh.material.color.setHex(color);mesh.material.opacity=size<0?.75:.65
      mesh.scale.setScalar(Math.abs(size))
    }
    while(i<this.marks.length)this.marks[i++].visible=false
  }
  close(){
    this.undo.forEach(f=>f());this.undo=[]
    releaseRenderTrees([this.root]);this.ball.dispose();this.ring.dispose()
  }
}
export function transform(root:Object3D){return [...xyz(root.position),q(root.rotation.y),Number(root.visible)]}
export function blend(root:Object3D,data:number[],amount:number){
  const p=root.position
  if((p.x-data[0])**2+(p.z-data[2])**2>16)amount=1
  p.x+=(data[0]-p.x)*amount;p.y+=(data[1]-p.y)*amount;p.z+=(data[2]-p.z)*amount
  const diff=data[3]-root.rotation.y
  root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*amount
  root.visible=!!data[4]
}
