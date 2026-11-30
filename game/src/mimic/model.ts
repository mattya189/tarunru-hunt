import { BoxGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'
import type { HunterPose } from '../hunter'

export class MimicModel {
  readonly root=new Group()
  private readonly chest=new Group()
  private readonly lid=new Group()
  private readonly feet=[new Group(),new Group()]
  private stride=0

  constructor() {
    const wood=new MeshStandardMaterial({color:0x57293a,roughness:.84})
    const panels=new MeshStandardMaterial({color:0x844255,roughness:.79})
    const metal=new MeshStandardMaterial({color:0xbd944c,metalness:.67,roughness:.44})
    const dark=new MeshStandardMaterial({color:0x180e24,roughness:.89})
    const tooth=new MeshStandardMaterial({color:0xefddae,roughness:.57})
    const eyes=new MeshStandardMaterial({color:0x97ffe2,emissive:0x35c9aa,emissiveIntensity:1.45})
    const box=(parent:Group,material:MeshStandardMaterial,w:number,h:number,d:number,x:number,y:number,z:number)=>{
      const mesh=new Mesh(new BoxGeometry(w,h,d),material)
      mesh.position.set(x,y,z)
      parent.add(mesh)
    }
    this.root.add(this.chest,...this.feet)
    this.chest.add(this.lid)
    this.lid.position.set(0,.94,-.43)
    box(this.chest,wood,1.36,.64,.94,0,.58,0)
    box(this.chest,dark,1.25,.10,.91,0,.89,0)
    box(this.lid,wood,1.43,.27,1.02,0,.13,.45)
    box(this.lid,panels,1.32,.13,.77,0,.29,.43)
    for(const x of [-.50,.50]) {
      box(this.chest,metal,.12,.65,.98,x,.58,0)
      box(this.lid,metal,.13,.28,1.05,x,.14,.44)
      box(this.lid,metal,.13,.15,.81,x,.29,.43)
    }
    box(this.chest,metal,1.42,.10,1,0,.27,0)
    box(this.lid,metal,.28,.25,.11,0,.095,.96)
    box(this.lid,dark,.055,.10,.115,0,.075,.98)
    for(const x of [-.29,.29]) {
      const eye=new Mesh(new SphereGeometry(.087,10,6),eyes)
      eye.scale.set(1.22,.64,.58)
      eye.position.set(x,.76,.483)
      this.chest.add(eye)
    }
    for(let i=0;i<7;i++) {
      const x=(i-3)*.153
      const fang=new Mesh(new ConeGeometry(.065,i%2===0?.20:.14,5),tooth)
      const lower=new Mesh(fang.geometry,tooth)
      fang.position.set(x,-.048,.912)
      fang.rotation.z=Math.PI
      lower.position.set(x+.035,.925,.447)
      this.lid.add(fang)
      this.chest.add(lower)
    }
    this.feet.forEach((foot,i)=>{
      foot.position.set(i?.47:-.47,.27,0)
      box(foot,dark,.26,.24,.41,0,-.12,.07)
      for(const x of [-.077,0,.077]) box(foot,tooth,.054,.075,.11,x,-.195,.304)
    })
  }

  pose(state:HunterPose,phase:number,dt:number,moving:number) {
    this.stride+=dt*15
    const gait=state==='run'?Math.sin(this.stride)*moving:0
    this.feet[0].rotation.x=gait*.85
    this.feet[1].rotation.x=-gait*.85
    this.chest.position.y=Math.abs(gait)*.10
    this.chest.rotation.x=state==='dodge'?-Math.PI*2*phase:state==='hit'?-.29*Math.sin(phase*Math.PI):state==='down'?-1.24:state==='rise'?-1.24*(1-phase):0
    this.lid.rotation.x=state==='guard'?0:state==='charge'?-.92*phase:state==='drink'?-.48:
      state==='swing'?-.97*Math.max(0,1-Math.abs(phase-.82)*1.35):-.13
    return false
  }
}
