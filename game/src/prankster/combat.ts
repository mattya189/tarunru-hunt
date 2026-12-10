import { Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { greatsword, type WeaponData } from '../config'
import type { MonsterModel } from '../monster-model'

export const pelletDamageScale = .69
export const pranksterRecovery = .06
export const scatterCooldown=4.5
export const pranksterFollowupGrace=.60
export const pranksterDodgeGrace=.65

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

export const linkedHeavyPellet = { ...heavyPellet, fullTime:.74 }
export const sidePlant = { ...{distanceRatio:.87,moveDuration:.235,cooldown:2.5,reach:1.47},
  windup:.30, activeUntil:.36, dodgeAfter:.40, duration:.48 }
export const shotMoves = {
  spread:{label:'ばら撒き弾', times:[.14], angles:[0,-12.5,12.5,-25,25], damage:12, range:6.5, duration:.44},
  burst:{label:'速射三連弾', times:[.12,.22,.32], angles:[0], damage:17, range:8, duration:.45},
  pass:{label:'すれ違い撃ち', times:[.10,.20], angles:[0], damage:22, range:7.5, duration:.32},
  retreat:{label:'即起爆散弾', times:[.18], angles:[0,-14,14], damage:12, range:6.5, duration:.42},
} as const
export type ShotMove = keyof typeof shotMoves
export type TrickPose = ShotMove | 'quickDraw' | 'quickRelease' | 'sidePlant'
export const firecrackerDamage = { normal:86, full:198 }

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
  private readonly touchPoint = new Vector3()
  private attachedAt = -1
  mark?:{target:MonsterModel; expires:number; power:number; quickCharge:boolean}
  perfectUntil = 0
  shotUntil = -1
  rollUntil = -1
  plantUntil = -1
  readyAt = 0
  action?:ShotMove
  quickDraw = false
  sidePlant = false
  rollSide = 0
  rollForward = 0
  plantSide = 0
  nextShot = 0
  chargeFlashed = false
  readonly hitCounts = new Map<MonsterModel,number>()
  readonly hitTargets = new Set<object>()
  readonly retreatDirection = new Vector3()
  readonly heading = new Vector3()
  readonly up = new Vector3(0,1,0)

  context(now:number) {
    if(this.mark && now<=this.plantUntil) return 'plant'
    if(now<=this.rollUntil) return 'roll'
    if(now<=this.shotUntil) return 'shot'
    return 'free'
  }

  third(now:number):ShotMove {
    const last=this.context(now)
    return last==='plant'?'retreat':last==='roll'?'pass':last==='shot'?'burst':'spread'
  }

  forget() {
    this.shotUntil=this.rollUntil=this.plantUntil=-1
  }

  constructor() {
    const casing = new Mesh(new SphereGeometry(.15,10,6),new MeshBasicMaterial({color:0xe93639}))
    casing.scale.set(1,.66,.65)
    this.spark.position.set(.13,.10,0)
    this.marker.add(casing,this.spark)
  }

  plant(target:MonsterModel, position:Vector3, elapsed:number, fromBehind:boolean,riskBonuses=false) {
    const perfect=this.perfectUntil>elapsed
    this.perfectUntil=0
    this.mark={target,expires:elapsed+(riskBonuses&&(fromBehind||perfect)?9.25:8),power:(fromBehind?1.4:1)*(perfect?1.45:1),quickCharge:fromBehind || perfect}
    // Transfer the same visible casing from the fingertips to the moving model.
    const fromHand=this.sidePlant && !!this.marker.parent
    if(fromHand) this.marker.getWorldPosition(this.touchPoint)
    this.attachedAt=fromHand?elapsed:-1
    this.offset.copy(position)
    this.offset.sub(target.root.position).setY(0)
    if(this.offset.lengthSq()<.01) this.offset.set(0,0,-1).applyAxisAngle(up,target.root.rotation.y)
    this.offset.normalize().multiplyScalar(Math.max(.56,target.data.radius))
    this.offset.add(target.root.position)
    this.offset.y=position.y+.32
    target.root.worldToLocal(this.offset)
    target.root.add(this.marker)
    if(fromHand) target.root.worldToLocal(this.touchPoint)
    this.marker.position.copy(fromHand?this.touchPoint:this.offset)
  }

  update(elapsed:number, living:readonly MonsterModel[]) {
    if(!this.mark) return
    if(this.mark.expires<=elapsed || !living.includes(this.mark.target)) this.clearMark()
    else {
      if(this.attachedAt>=0) {
        const t=Math.min(1,Math.max(0,(elapsed-this.attachedAt)/.075))
        this.marker.position.lerpVectors(this.touchPoint,this.offset,t*t*(3-2*t))
        if(t===1) this.attachedAt=-1
      }
      this.spark.scale.setScalar(1+Math.sin(elapsed*29)*.4)
    }
  }

  clearMark() {
    this.mark=undefined
    this.marker.removeFromParent()
  }

  reset() {
    this.clearMark()
    this.forget()
    this.readyAt=0
    this.action=undefined
    this.quickDraw=this.sidePlant=this.chargeFlashed=false
    this.perfectUntil=0
  }
}

const up=new Vector3(0,1,0)
