import { Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, Vector3, type Group } from 'three'
import type { Arena } from '../../world'
import type { Point } from './types'

/** Pooled tapered wood, posed as a wave of interlocking roots with branching tips. */
export class BurrowingRoot {
  private readonly geometry=new CylinderGeometry(.59,1,1,7,1)
  private readonly material=new MeshStandardMaterial({roughness:.91,metalness:0})
  private readonly pool=new InstancedMesh(this.geometry,this.material,128)
  private readonly pose=new Object3D()
  private readonly direction=new Vector3()
  private readonly up=new Vector3(0,1,0)
  private readonly color=new Color()
  private n=0
  constructor(group:Group,private readonly arena:Arena) {
    this.pool.frustumCulled=false;this.pool.instanceMatrix.setUsage(DynamicDrawUsage)
    group.add(this.pool);this.pool.count=0
  }
  begin(){this.n=0}
  end(){this.pool.count=this.n;if(this.n){this.pool.instanceMatrix.needsUpdate=true;if(this.pool.instanceColor)this.pool.instanceColor.needsUpdate=true}}
  dispose(){this.pool.removeFromParent();this.pool.dispose();this.geometry.dispose();this.material.dispose()}
  private limb(x:number,y:number,z:number,x2:number,y2:number,z2:number,r:number,tone:number){
    if(this.n>=128||r<.012)return
    this.direction.set(x2-x,y2-y,z2-z)
    const length=this.direction.length();if(length<.015)return
    this.pose.position.set((x+x2)*.5,(y+y2)*.5,(z+z2)*.5)
    this.pose.quaternion.setFromUnitVectors(this.up,this.direction.multiplyScalar(1/length))
    this.pose.scale.set(r,length+.023,r*.87);this.pose.updateMatrix()
    this.pool.setMatrixAt(this.n,this.pose.matrix);this.pool.setColorAt(this.n++,this.color.setHex(tone))
  }
  wave(origin:Point,dx:number,dz:number,lo:number,hi:number,head:number,depth:number,width:number,low:boolean,seed:number){
    if(hi-lo<.025)return
    const n=low?7:12,amp=width*.36
    for(const strand of low?[0,1]:[0,1,2]){
      let px=0,py=0,pz=0
      for(let i=0;i<=n;i++){
        const f=i/n,d=lo+(hi-lo)*f,u=(head-d)/depth,arch=Math.sin(Math.PI*Math.max(0,Math.min(1,u)))
        const bend=(strand-1)*amp*.72+Math.sin(d*2.2+strand*2.34+seed)*amp*.23
        const x=origin.x+dx*d-dz*bend,z=origin.z+dz*d+dx*bend
        const y=this.arena.height(x,z)-.10+arch*(strand===1?.92:.54)*(1+.12*Math.sin(d*3.2+seed))
        if(i>0){
          const bulge=Math.max(0,arch)
          this.limb(px,py,pz,x,y,z,(strand===1?.24:.16)*(.55+bulge*.58),strand===1?0x795333:0x58351c)
          if(i%4===2&&bulge>.3){
            const sign=(strand+i+seed)%2===0?-1:1
            const reach=Math.min(width*.25,width*.49-Math.abs(bend))
            const bx=x-dz*sign*reach-dx*.10,bz=z+dx*sign*reach-dz*.10
            const ex=x-dz*sign*reach*.60+dx*.18,ez=z+dx*sign*reach*.60+dz*.18
            const by=this.arena.height(bx,bz)+.09
            this.limb(x,y,z,ex,y*.68+by*.32,ez,.095*bulge,0x936639)
            this.limb(ex,y*.68+by*.32,ez,bx,by,bz,.061*bulge,0xa37547)
          }
        }
        px=x;py=y;pz=z
      }
    }
  }
}
