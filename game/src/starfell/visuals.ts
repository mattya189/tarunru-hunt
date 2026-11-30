import {
  BoxGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  OctahedronGeometry, PlaneGeometry, RingGeometry, SphereGeometry, Vector3,
} from 'three'
import { amber, cageRadius, impactRadius, pale, violet } from './config'

function luminous(color: number, opacity = 1) {
  return new MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: false, side: DoubleSide, toneMapped: false })
}

const openingHalfAngle = .48
export const cageOpening = openingHalfAngle
const cageHeight = 2.25

export class StarfellVisuals {
  readonly root = new Group()
  readonly focus = new Group()
  readonly orbs: Mesh[]
  readonly track = new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,.5), luminous(violet,.52))
  readonly beam = new Mesh(new CylinderGeometry(.57,.73,1,12).rotateX(Math.PI/2).translate(0,0,.5), luminous(violet,.65))
  readonly spin = new Mesh(new RingGeometry(.94,1,48).rotateX(-Math.PI/2), luminous(violet,.82))
  readonly cage = new Group()
  readonly weakSide = new Mesh(
    new CylinderGeometry(cageRadius,cageRadius,cageHeight,5,1,true,-openingHalfAngle,2*openingHalfAngle),
    luminous(amber,.57),
  )
  readonly seam = new Mesh(new OctahedronGeometry(.39), luminous(amber))
  readonly meteor = new Mesh(new IcosahedronGeometry(.91,1), luminous(violet))
  readonly impact = new Mesh(new RingGeometry(.78,1,32).rotateX(-Math.PI/2), luminous(amber,.93))

  constructor() {
    const orbGeometry=new SphereGeometry(.19,10,8)
    this.orbs=Array.from({length:3},()=>new Mesh(orbGeometry,luminous(pale)))
    const wall=new Mesh(new CylinderGeometry(cageRadius,cageRadius,cageHeight,42,1,true,openingHalfAngle,2*Math.PI-2*openingHalfAngle),luminous(violet,.29))
    const posts=new BoxGeometry(.068,cageHeight,.068)
    for(let i=0;i<=10;i++) {
      const angle=openingHalfAngle+i*(2*Math.PI-2*openingHalfAngle)/10
      const post=new Mesh(posts,luminous(pale,.66))
      post.position.set(Math.sin(angle)*cageRadius,0,Math.cos(angle)*cageRadius)
      this.cage.add(post)
    }
    const rims=new RingGeometry(cageRadius-.075,cageRadius+.07,42,1,Math.PI/2+openingHalfAngle,2*Math.PI-2*openingHalfAngle).rotateX(-Math.PI/2)
    for(const height of [-cageHeight*.5,cageHeight*.5]) {
      const rim=new Mesh(rims,luminous(violet,.86))
      rim.position.y=height
      this.cage.add(rim)
    }
    this.cage.add(wall,this.weakSide,this.seam)
    this.focus.add(...Array.from({length:3},()=>new Mesh(new OctahedronGeometry(.25),luminous(pale))))
    this.impact.scale.set(impactRadius,1,impactRadius)
    this.root.add(this.focus,...this.orbs,this.track,this.beam,this.spin,this.cage,this.meteor,this.impact)
    this.root.traverse(node=>{ node.renderOrder=3 })
    this.clear()
  }

  clear() {
    for(const node of this.root.children) node.visible=false
    this.weakSide.visible=this.seam.visible=true
  }

  placeFocus(point:Vector3,yaw:number,remaining:number) {
    this.focus.visible=remaining>0
    this.focus.position.copy(point)
    this.focus.rotation.y=yaw
    this.focus.children.forEach((orb,i)=>{
      orb.visible=i<remaining
      orb.position.set((i-1)*.56,.24+.14*(i%2),.21)
    })
  }

  line(origin:Vector3,yaw:number,range:number,width:number) {
    this.track.visible=true
    this.track.position.copy(origin).y+=.045
    this.track.rotation.y=yaw
    this.track.scale.set(width,1,range)
  }

  showCage(center: Vector3,yaw:number) {
    this.cage.position.copy(center).y+=cageHeight*.5
    this.cage.rotation.y=yaw
    this.cage.visible=this.weakSide.visible=this.seam.visible=this.impact.visible=true
    this.seam.position.set(0,-.07,cageRadius)
    this.impact.position.copy(center).y+=.065
  }
}
