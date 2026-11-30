import { Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { greatsword, type WeaponData } from '../config'
import type { MonsterModel } from '../monster-model'

export const pelletDamageScale = .55
export const pranksterRecovery = .06

export const pranksterWeapon: WeaponData = {
  name:'スケベなガキ', hp:greatsword.hp, stamina:100, walk:7.55, roll:10.4,
  swings:[
    {windup:.12,active:.07,recovery:.18+pranksterRecovery,damage:29,lunge:0},
    {windup:.105,active:.07,recovery:.18+pranksterRecovery,damage:30,lunge:0},
    {windup:.14,active:.07,recovery:.24+pranksterRecovery,damage:46,lunge:0},
  ],
  charge:{windup:.12,active:.09,recovery:.38+pranksterRecovery,damage:57,lunge:0},
}

export const heavyPellet = {
  partialTime:.42, fullTime:.88, autoReleaseTime:1.68, partialPower:1.35, fullPower:1.85,
}

export const quickHeavyPellet = { ...heavyPellet, partialTime:.25, fullTime:.50 }

export const firecrackerDamage = { normal:80, full:205 }

export const firecrackerDash = {
  distanceRatio:.87, moveDuration:.235, windup:.20, activeUntil:.36,
  dodgeAfter:.37, duration:.42, cooldown:2.5, reach:1.47,
}

export class PranksterCombat {
  readonly marker = new Group()
  private readonly spark = new Mesh(new SphereGeometry(.092,8,6),new MeshBasicMaterial({color:0xffdc6b}))
  readonly shotStart = new Vector3()
  readonly shotEnd = new Vector3()
  readonly shotDirection = new Vector3()
  private readonly offset = new Vector3()
  mark?:{target:MonsterModel; expires:number; power:number; quickCharge:boolean}
  perfectUntil = 0

  constructor() {
    const casing = new Mesh(new SphereGeometry(.15,10,6),new MeshBasicMaterial({color:0xe93639}))
    casing.scale.set(1,.66,.65)
    this.spark.position.set(.13,.10,0)
    this.marker.add(casing,this.spark)
  }

  plant(target:MonsterModel, position:Vector3, elapsed:number, fromBehind:boolean) {
    const perfect=this.perfectUntil>elapsed
    this.perfectUntil=0
    this.mark={target,expires:elapsed+8,power:(fromBehind?1.4:1)*(perfect?1.45:1),quickCharge:fromBehind || perfect}
    this.offset.copy(position)
    this.offset.sub(target.root.position).setY(0)
    if(this.offset.lengthSq()<.01) this.offset.set(0,0,-1).applyAxisAngle(up,target.root.rotation.y)
    this.offset.normalize().multiplyScalar(Math.max(.56,target.data.radius))
    this.offset.add(target.root.position)
    this.offset.y=position.y+.32
    target.root.worldToLocal(this.offset)
    target.root.add(this.marker)
    this.marker.position.copy(this.offset)
  }

  update(elapsed:number, living:readonly MonsterModel[]) {
    if(!this.mark) return
    if(this.mark.expires<=elapsed || !living.includes(this.mark.target)) this.clearMark()
    else this.spark.scale.setScalar(1+Math.sin(elapsed*29)*.4)
  }

  clearMark() {
    this.mark=undefined
    this.marker.removeFromParent()
  }

  reset() {
    this.clearMark()
    this.perfectUntil=0
  }
}

const up=new Vector3(0,1,0)
