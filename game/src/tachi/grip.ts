import { Object3D, Quaternion, Vector3 } from 'three'

/** Two-link arm solver. The authored elbow sets the bend plane and the wrist follows the hilt. */
class Arm {
  private shoulder=new Vector3()
  private elbow=new Vector3()
  private wrist=new Vector3()
  private line=new Vector3()
  private pole=new Vector3()
  private goal=new Vector3()
  private a=new Vector3()
  private b=new Vector3()
  private local=new Quaternion()
  private delta=new Quaternion()
  constructor(private upper:Object3D,private fore:Object3D,readonly hand:Object3D){}
  private aim(joint:Object3D,child:Object3D,requested:Vector3){
    joint.getWorldPosition(this.wrist)
    child.getWorldPosition(this.a).sub(this.wrist).normalize()
    this.b.subVectors(requested,this.wrist).normalize()
    joint.parent!.getWorldQuaternion(this.local)
    this.delta.setFromUnitVectors(this.a,this.b).multiply(this.local)
    this.delta.premultiply(this.local.invert())
    joint.quaternion.premultiply(this.delta).normalize()
  }
  solve(target:Vector3){
    this.upper.getWorldPosition(this.shoulder);this.fore.getWorldPosition(this.elbow)
    this.hand.getWorldPosition(this.wrist)
    const upper=this.elbow.distanceTo(this.shoulder),fore=this.wrist.distanceTo(this.elbow)
    this.line.subVectors(target,this.shoulder)
    const distance=Math.max(Math.abs(upper-fore)+.001,Math.min(this.line.length(),upper+fore-.001))
    this.line.normalize()
    this.pole.subVectors(this.elbow,this.shoulder)
    this.pole.addScaledVector(this.line,-this.pole.dot(this.line)).normalize()
    const along=(upper*upper-fore*fore+distance*distance)/(2*distance)
    this.goal.copy(this.shoulder).addScaledVector(this.line,along).addScaledVector(this.pole,Math.sqrt(Math.max(0,upper*upper-along*along)))
    this.aim(this.upper,this.fore,this.goal)
    this.goal.copy(this.shoulder).addScaledVector(this.line,distance)
    this.aim(this.fore,this.hand,this.goal)
  }
}
export class TwoHandGrip {
  private chest:Object3D
  private right:Arm
  private left:Arm
  private center=new Vector3()
  private target=new Vector3()
  constructor(root:Object3D,private sword:Object3D){
    const node=(name:string)=>root.getObjectByName(name)!
    const arm=(side:string)=>new Arm(node('Upper'+side),node('Fore'+side),node('Hand'+side))
    this.chest=node('Chest');this.right=arm('R');this.left=arm('L')
  }
  guideRight(){
    this.chest.localToWorld(this.center.set(-.025,.025,.28))
    this.right.hand.getWorldPosition(this.target).lerp(this.center,.78)
    this.right.solve(this.target)
  }
  guideLeft(){
    this.sword.localToWorld(this.target.set(0,.014,-.082))
    this.left.solve(this.target)
  }
}
