import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import { smooth } from './math'

export const healingPotion = { uses:5, hp:40, duration:1.5, raiseTime:.36, lowerTime:1.13 } as const

export function potionSip(time:number) {
  return smooth(time/healingPotion.raiseTime)*smooth((healingPotion.duration-time)/(healingPotion.duration-healingPotion.lowerTime))
}

export function createPotionBottle(color=0x2cc991) {
  const bottle=new Group()
  bottle.name='HealingPotion'
  bottle.visible=false
  const glass=new MeshStandardMaterial({color,roughness:.27,emissive:0x0e5036,emissiveIntensity:.4})
  const rim=new MeshStandardMaterial({color:0xe7c175,metalness:.42,roughness:.33})
  const body=new Mesh(new CylinderGeometry(.065,.082,.15,10),glass)
  const shoulder=new Mesh(new CylinderGeometry(.036,.065,.046,10),glass)
  const mouth=new Mesh(new CylinderGeometry(.043,.04,.034,10),rim)
  shoulder.position.y=.097
  mouth.position.y=.136
  bottle.add(body,shoulder,mouth)
  return bottle
}

const upright=new Quaternion()
const up=new Vector3(0,1,0)
const direction=new Vector3()

export function posePotion(bottle:Group, hand:Vector3, mouth:Vector3, sip:number) {
  bottle.position.copy(hand)
  direction.subVectors(mouth,hand).normalize()
  bottle.quaternion.setFromUnitVectors(up,direction).slerp(upright,1-sip)
}
