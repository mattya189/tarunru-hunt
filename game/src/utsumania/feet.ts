import { Object3D, Quaternion, Vector3 } from 'three'

// Keep the support foot on its last ground point as the motion clip advances.
// The authored knee supplies the bend plane, including on the asymmetric legs.
export class FootPlants {
  private distance=0
  private previous?:Vector3
  private hip=new Vector3()
  private knee=new Vector3()
  private ankle=new Vector3()
  private axis=new Vector3()
  private bend=new Vector3()
  private joint=new Vector3()
  private goal=new Vector3()
  private a=new Vector3()
  private b=new Vector3()
  private rotation=new Quaternion()
  private parent=new Quaternion()
  private inverse=new Quaternion()
  private legs
  constructor(private root:Object3D){
    this.legs=['L','R'].map(side=>({
      thigh:root.getObjectByName('Thigh'+side)!,shin:root.getObjectByName('Shin'+side)!,
      foot:root.getObjectByName('Foot'+side)!,anchor:new Vector3(),planted:false,
    }))
  }
  reset(){this.previous=undefined;this.distance=0;for(const leg of this.legs)leg.planted=false}
  private aim(bone:Object3D,origin:Vector3,current:Vector3,target:Vector3,weight:number){
    this.a.subVectors(current,origin).normalize();this.b.subVectors(target,origin).normalize()
    this.rotation.setFromUnitVectors(this.a,this.b)
    bone.parent!.getWorldQuaternion(this.parent)
    this.rotation.premultiply(this.inverse.copy(this.parent).invert()).multiply(this.parent)
    this.parent.identity().slerp(this.rotation,weight)
    bone.quaternion.premultiply(this.parent)
    bone.updateMatrixWorld(true)
  }
  update(){
    if(!this.previous)this.previous=this.root.position.clone()
    this.distance+=this.root.position.distanceTo(this.previous)
    this.previous.copy(this.root.position)
    this.legs.forEach((leg,i)=>{
      const phase=(this.distance/2.0+i*.5)%1
      if(phase>=.48){leg.planted=false;return}
      // The animation has already updated the skeleton, and aim() refreshes the changed subtree.
      this.hip.setFromMatrixPosition(leg.thigh.matrixWorld)
      this.knee.setFromMatrixPosition(leg.shin.matrixWorld)
      this.ankle.setFromMatrixPosition(leg.foot.matrixWorld)
      if(!leg.planted){
        leg.planted=true;leg.anchor.copy(this.ankle)
        leg.anchor.y=this.root.position.y+Math.min(.25,Math.max(.08,this.ankle.y-this.root.position.y))
      }
      const upper=this.hip.distanceTo(this.knee),lower=this.knee.distanceTo(this.ankle)
      this.axis.subVectors(leg.anchor,this.hip)
      const length=Math.max(Math.abs(upper-lower)+.001,Math.min(upper+lower-.001,this.axis.length()))
      this.axis.normalize()
      this.goal.copy(this.hip).addScaledVector(this.axis,length)
      this.bend.subVectors(this.knee,this.hip)
      this.bend.addScaledVector(this.axis,-this.bend.dot(this.axis))
      if(this.bend.lengthSq()<.000001)return
      const along=(upper*upper-lower*lower+length*length)/(2*length)
      this.joint.copy(this.hip).addScaledVector(this.axis,along)
        .addScaledVector(this.bend.normalize(),Math.sqrt(Math.max(0,upper*upper-along*along)))
      const weight=Math.min(1,phase/.07,(.48-phase)/.08)
      this.aim(leg.thigh,this.hip,this.knee,this.joint,weight)
      this.knee.setFromMatrixPosition(leg.shin.matrixWorld)
      this.ankle.setFromMatrixPosition(leg.foot.matrixWorld)
      this.aim(leg.shin,this.knee,this.ankle,this.goal,weight)
    })
  }
}
