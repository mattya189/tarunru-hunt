import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { forward, yawTo } from '../math'

export const veteranMoves={
  beam:{label:'天裂光線',hint:'首を引いたら横へ',windup:.82,active:.55,recovery:1.4,cooldown:3.1},
  sweepBeam:{label:'天裂光線・横薙ぎ',hint:'首をひねった側から光線',windup:.83,active:.72,recovery:1.45,cooldown:4.8},
  spin:{label:'踏み込みスピン',hint:'横へ抜けろ',windup:.58,active:.79,recovery:1.35,cooldown:2.6},
  tornado:{label:'高速翼竜巻',hint:'上がった翼から二連発',windup:.55,active:.69,recovery:1.55,cooldown:4.7},
  riposte:{label:'裂翼返し',hint:'翼の振りを見て懐か外へ',windup:.62,active:.77,recovery:1.6,cooldown:4.1},
  mark:{label:'光線置き',hint:'光った線から離れろ',windup:.73,active:.90,recovery:1.5,cooldown:4.4},
  drop:{label:'風杭落とし',hint:'着地点の影を見て横へ',windup:.55,active:1.08,recovery:1.75,cooldown:5.8},
  judgment:{label:'断空光陣',hint:'光の線を外せ · 突進のあとに直進竜巻',windup:1.25,active:1.82,recovery:2.5,cooldown:0},
} as const

export type VeteranMove=keyof typeof veteranMoves
export const veteranGuardDamage=.60
export const veteranTornadoSpeed=1.8
export const barrierTime=8

export class VeteranWarnings {
  readonly root=new Group()
  private readonly geometry=new PlaneGeometry(1,1,1,12).rotateX(-Math.PI/2)
  private readonly stripes=Array.from({length:3},()=>{
    const stripe=new Mesh(this.geometry.clone(),new MeshBasicMaterial({
      color:0xae77ff,transparent:true,opacity:.38,depthWrite:false,side:DoubleSide,toneMapped:false,
    }))
    stripe.visible=false
    stripe.frustumCulled=false
    stripe.renderOrder=2
    this.root.add(stripe)
    return stripe
  })

  constructor(private readonly height:(x:number,z:number)=>number) {}

  line(index:number,start:Vector3,yaw:number,length:number,width:number,hot=false) {
    const stripe=this.stripes[index], source=this.geometry.attributes.position, vertices=stripe.geometry.attributes.position
    const s=Math.sin(yaw),c=Math.cos(yaw)
    for(let i=0;i<vertices.count;i++) {
      const u=source.getX(i)*width,v=(source.getZ(i)+.5)*length
      const x=start.x+u*c+v*s,z=start.z-u*s+v*c
      vertices.setXYZ(i,x,this.height(x,z)+.085,z)
    }
    vertices.needsUpdate=true
    stripe.material.color.setHex(hot?0xfbd1ff:0xae77ff)
    stripe.material.opacity=hot?.72:.43
    stripe.visible=true
  }

  clear() {
    for(const stripe of this.stripes) stripe.visible=false
  }
}

export function lineHits(player:Vector3,start:Vector3,angle:number,length:number,halfWidth:number) {
  const x=player.x-start.x,z=player.z-start.z,s=Math.sin(angle),c=Math.cos(angle)
  const along=x*s+z*c
  return along>=0 && along<=length && Math.abs(x*c-z*s)<=halfWidth+.29
}

export function dodgeTrend(boss:Vector3,player:Vector3,direction:Vector3) {
  const heading=forward(yawTo(boss,player),new Vector3())
  return direction.dot(heading)>.48?'back':'side'
}
