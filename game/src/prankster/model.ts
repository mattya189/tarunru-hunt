import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three'

type HunterRig = {
  torso:Group; head:Group; weapon:Group
  thighs:Group[]; shins:Group[]; shoulders:Group[]; arms:Group[]
}

export class PranksterModel {
  private readonly pieces = new Map<Group,Group>()
  private readonly bands: Mesh[] = []
  private readonly bandEnds = [new Vector3(-.165,.31,0),new Vector3(.165,.31,0)]
  private readonly pouch = new Vector3()
  private readonly axis = new Vector3(0,1,0)
  private readonly span = new Vector3()

  constructor(rig:HunterRig) {
    const material=(color:number,roughness=.82)=>new MeshStandardMaterial({color,roughness})
    const skin=material(0xcd916d), hair=material(0x312219), green=material(0x417954)
    const dark=material(0x232e31), cloth=material(0x55606f), cream=material(0xf5e2b3)
    const red=material(0xa53432), seams=material(0x5c2528), brass=material(0xe1ab49,.45)
    const wood=material(0x7d4226), elastic=material(0xf4bb51)
    const rounded = new SphereGeometry(1,14,10)
    const box = new BoxGeometry(1,1,1)
    const tube = new CylinderGeometry(1,1,1,9)
    const item=(parent:Group,shape:typeof rounded|typeof box|typeof tube,mat:MeshStandardMaterial,
      x:number,y:number,z:number,sx:number,sy:number,sz:number) => {
      const mesh=new Mesh(shape,mat)
      mesh.position.set(x,y,z)
      mesh.scale.set(sx,sy,sz)
      mesh.castShadow=true
      parent.add(mesh)
      return mesh
    }
    const piece=(parent:Group)=>{
      const group=new Group()
      this.pieces.set(parent,group)
      return group
    }
    const torso=piece(rig.torso)
    item(torso,rounded,green,0,.25,0,.345,.44,.24)
    item(torso,rounded,dark,0,.55,-.045,.29,.20,.24)
    item(torso,box,cloth,0,-.058,0,.51,.19,.38)
    item(torso,rounded,seams,0,.29,-.29,.33,.42,.21)
    item(torso,rounded,red,0,.33,-.368,.30,.36,.20)
    item(torso,box,seams,0,.43,-.504,.44,.055,.11)
    item(torso,box,brass,0,.27,-.563,.098,.085,.036)
    item(torso,box,cream,0,.14,.236,.10,.13,.023).rotation.z=-.23
    const head=piece(rig.head)
    item(head,rounded,skin,0,.12,.035,.29,.29,.255)
    item(head,rounded,hair,0,.252,-.04,.303,.23,.247)
    item(head,rounded,green,0,.315,-.028,.309,.189,.27)
    item(head,rounded,green,0,.297,.167,.281,.04,.23)
    item(head,rounded,skin,0,.092,.276,.068,.058,.058)
    item(head,box,seams,0,-.002,.262,.135,.024,.025).rotation.z=.12
    for(let i=0;i<2;i++) {
      const side=i===0?-1:1
      item(head,rounded,skin,.28*side,.09,.045,.057,.092,.05)
      item(head,rounded,cream,.104*side,.151,.252,.063,.032,.025)
      item(head,rounded,dark,.101*side,.15,.272,.025,.029,.012)
      item(torso,box,seams,.205*side,.30,.187,.063,.50,.039).rotation.z=side*.16
      item(piece(rig.thighs[i]),rounded,cloth,0,-.18,0,.15,.29,.15)
      const shin=piece(rig.shins[i])
      item(shin,rounded,skin,0,-.11,0,.11,.23,.11)
      item(shin,box,cream,0,-.30,0,.21,.17,.22)
      item(shin,rounded,dark,0,-.421,.082,.136,.113,.229)
      item(shin,box,cream,0,-.47,.095,.213,.052,.32)
      item(piece(rig.shoulders[i]),rounded,green,0,-.12,0,.141,.244,.133)
      const arm=piece(rig.arms[i])
      item(arm,rounded,skin,0,-.15,0,.093,.23,.091)
      item(arm,rounded,skin,0,-.322,0,.106,.103,.093)
    }
    const fork=piece(rig.weapon)
    item(fork,tube,wood,0,.043,0,.063,.33,.053)
    item(fork,tube,seams,0,-.045,0,.071,.14,.06)
    for(const side of [-1,1]) {
      item(fork,tube,wood,.083*side,.18,0,.041,.29,.039).rotation.z=-.58*side
      item(fork,rounded,brass,.165*side,.31,0,.042,.051,.042)
      this.bands.push(item(fork,tube,elastic,0,0,0,.014,1,.014))
    }
  }

  show(on:boolean) {
    for(const [parent,piece] of this.pieces) {
      if(on) parent.add(piece)
      else piece.removeFromParent()
    }
  }

  draw(amount:number) {
    this.pouch.set(0,.29,-.027-.41*amount)
    this.bands.forEach((band,i)=>{
      const tip=this.bandEnds[i]
      this.span.subVectors(tip,this.pouch)
      band.position.copy(tip).lerp(this.pouch,.5)
      band.scale.y=this.span.length()
      band.quaternion.setFromUnitVectors(this.axis,this.span.normalize())
    })
    return this.pouch
  }
}
